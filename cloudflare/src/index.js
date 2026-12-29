// 观星阁 Guanxing — Cloudflare Worker 单服务
// 静态前端（assets）+ /api/cast 排盘 + /api/graph/search|explain 图谱
// + /api/analyze AI 分析（单盘/时间运势/合盘，多轮 history）+ /api/daily 每日运势
// 出生信息仅在请求内存处理，不落库。
import { castChart } from './cast.js';
import { searchGraph, explainGraph, evidenceFor, chartEntities, graphStats } from './graph.js';
import { DISCLAIMER, timeIntent, flowFor, flowEntities, dailyFortune, topicOf, isUnrelated,
  hemingFacts, hemingEntities, templateTimeAnswer, templateGenericAnswer, templateHemingAnswer,
  unrelatedAnswer, normalizeKeyPoints, sanitizeHistory, buildPrompt, parseAiResponse,
  parseDate, todayShanghai, addDays } from './analyze.js';
import { handleActions } from './actions.js';
import { combinedSignal, jarvisComplete, sensenovaComplete, remainingMs, graphQuery } from './cf-ctx.js';
import { ASSETS } from './assets.js';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

// 安全头：全站响应统一加（HSTS/CSP/防嗅探/Referrer/防嵌入）
const SECURITY_HEADERS = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; media-src 'self' blob: data:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
};
const withSecurity = (res) => {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) h.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
};

const emptyEvidence = () => ({ placements: [], patterns: [], duanyu: [], heming: [],
  ancient: [], classNotes: [], searchHits: [], counts: {} });

// 图谱 DB 垫片：优先独立图谱服务（不读 D1），未绑定时回退 D1
function graphDb(env) {
  if (!env.GRAPH) return env.DB;
  return { prepare(text) { let params = []; return {
    bind(...p) { params = p; return this; },
    async all() { return { results: await graphQuery(env, text, params) }; },
    async first() { return (await graphQuery(env, text, params))[0] || null; },
  }; } };
}
async function getEvidence(env, priorityEntities, chart, question) {
  if (!env.GRAPH && !env.DB) return { ...emptyEvidence(), error: '图谱服务未绑定' };
  const entities = [...new Set([...priorityEntities, ...chartEntities(chart, question)])];
  try { return await evidenceFor(graphDb(env), entities, question); }
  catch (e) { return { ...emptyEvidence(), error: String(e.message || e) }; }
}

async function aiAnswer(env, promptArgs, template) {
  const deadlineAt = Date.now() + 35000;
  let model = env.AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
  let parsed = null, lastErr = null;
  let source = null;
  if (env.SENSENOVA_API_KEY) {
    try {
      const raw = await sensenovaComplete(env, '', buildPrompt(promptArgs), { deadlineAt });
      parsed = parseAiResponse({ response: raw });
      if (parsed) { model = 'sensenova-6.9-flash'; source = 'sensenova'; }
    } catch (e) { lastErr = e; }
  }
  if (!parsed && env.JARVIS_API_KEY) {
    try {
      const raw = await jarvisComplete(env, '', buildPrompt(promptArgs), { deadlineAt });
      parsed = parseAiResponse({ response: raw });
      if (parsed) { model = env.JARVIS_MODEL || 'gpt-6.1-sol'; source = 'jarvis'; }
    } catch (e) { lastErr = e; }
  }
  if (!parsed && (!env.AI || remainingMs(deadlineAt) < 10000)) { if (lastErr) throw lastErr; return null; }
  for (let attempt = 0; attempt < 2 && !parsed && remainingMs(deadlineAt) >= 10000; attempt++) {
    try {
      const r = await env.AI.run(model, {
        messages: [{ role: 'user', content: buildPrompt(promptArgs) }],
        max_tokens: 3072, temperature: attempt ? 0.1 : 0.3, reasoning_effort: 'low' },
        { signal: combinedSignal(null, deadlineAt, 20000) });
      parsed = parseAiResponse(r);
    } catch (e) { lastErr = lastErr ? new Error(String(lastErr.message||lastErr)+' | '+String(e.message||e)) : e; }
  }
  if (!parsed) { if (lastErr) throw lastErr; return null; }
  return { mode: 'ai', model, modelSource: source || 'workers-ai-llama', conclusion: String(parsed.conclusion),
    plain: String(parsed.plain || template.plain),
    // AI 缺 tag/palaces/arrows 时用模板同位要点回填，保证前端盘面标注完整
    keyPoints: normalizeKeyPoints(parsed.keyPoints, template.keyPoints) };
}

async function handleAnalyze(req, env) {
  const body = await req.json();
  const { chart: given, birth, chartB: givenB, birthB,
    question = '命盘分析', mode = 'single', history } = body || {};
  const chart = given || (birth ? castChart(birth) : null);
  if (!chart) return json({ ok: false, error: '需要 chart 或 birth' }, 400);
  const baseDate = parseDate(body.date || body.atDate) || todayShanghai();
  const hist = sanitizeHistory(history);
  const unrelated = mode !== 'heming' && isUnrelated(question);

  let chartB = null, flow = null, facts = null, daily = null, topic = null, priority = [];
  if (mode === 'heming') {
    chartB = givenB || (birthB ? castChart(birthB) : null);
    if (!chartB) return json({ ok: false, error: '合盘模式需要 chartB 或 birthB' }, 400);
    facts = hemingFacts(chart, chartB);
    priority = hemingEntities(facts);
  } else if (!unrelated) {
    const intent = timeIntent(question);
    if (intent) {
      flow = flowFor(chart, baseDate, intent);
      priority = flowEntities(flow);
      const focusDate = intent.scope === 'week' ? baseDate
        : addDays(baseDate, intent.offsetDays || 0);
      daily = dailyFortune(focusDate, chart); // 与 /api/daily 同一计算
    } else {
      topic = topicOf(question);
      priority = topic.palaces.flatMap(p => [p,
        ...((chart.palaces.find(x => x.name === p)?.majorStars) || []).map(s => `${s.name}在${p}`)]);
    }
  }

  const evidence = unrelated ? emptyEvidence()
    : await getEvidence(env, priority, chart, question);
  const template = unrelated ? unrelatedAnswer(question)
    : mode === 'heming' ? templateHemingAnswer(facts, evidence)
    : flow ? templateTimeAnswer(chart, evidence, flow, daily)
    : templateGenericAnswer(chart, evidence, question, topic);

  let aiError = null, ai = null;
  if (!unrelated) {
    ai = await aiAnswer(env,
      { question, mode, chart, chartB, evidence, flow, facts, topic, history: hist }, template)
      .catch(e => { aiError = String(e.message || e); return null; });
  }
  const answer = { ...(ai || { mode: 'template', ...template }), evidence, disclaimer: DISCLAIMER,
    intent: flow?.intent || null, flow, daily, week: flow?.week || null,
    facts, topic: topic?.name || null, heming: mode === 'heming' };
  if (!ai && !unrelated)
    answer.note = 'Workers AI 未绑定或调用失败，已回退模板回答（依据仍来自紫微星图图谱）。';
  if (aiError) answer.aiError = aiError;
  return json({ ok: true, mode, chart, ...(chartB ? { chartB } : {}),
    flow, daily, week: flow?.week || null, facts, answer });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    // http 明文一律 301 到 https（手机浏览器安全提示主因之一）
    if (url.protocol === 'http:') {
      url.protocol = 'https:';
      return withSecurity(new Response(null, { status: 301, headers: { location: url.toString() } }));
    }
    return withSecurity(await handle(req, env, url));
  },
};

async function handle(req, env, url) {
    try {
      if (url.pathname === '/api/health') {
        return json({ ok: true, app: '观星阁 Guanxing',
          graph: await graphStats(graphDb(env)).catch(e => ({ error: String(e.message || e) })),
          ai: !!env.AI,
          endpoints: ['POST /api/cast', 'POST /api/analyze', 'GET /api/daily?date=',
            'GET /api/graph/search?q=', 'GET /api/graph/explain?q='] });
      }
      if (url.pathname === '/api/cast' && req.method === 'POST') {
        return json({ ok: true, chart: castChart(await req.json()) });
      }
      if (url.pathname === '/api/daily' && (req.method === 'GET' || req.method === 'POST')) {
        let dateStr = url.searchParams.get('date'), chart = null;
        if (req.method === 'POST') {
          const body = await req.json().catch(() => ({}));
          dateStr = body.date || dateStr;
          chart = body.chart || (body.birth ? castChart(body.birth) : null);
        }
        const date = dateStr ? parseDate(dateStr) : todayShanghai();
        if (!date) return json({ ok: false, error: 'date 格式应为 YYYY-MM-DD' }, 400);
        return json({ ok: true, daily: dailyFortune(date, chart) });
      }
      if (url.pathname === '/api/graph/search' || url.pathname === '/api/graph/explain') {
        if (!env.GRAPH && !env.DB) return json({ ok: false, error: '图谱服务未绑定' }, 503);
        const q = url.searchParams.get('q') || '';
        const limit = Math.min(60, Number(url.searchParams.get('limit') || 20));
        const fn = url.pathname.endsWith('explain') ? explainGraph : searchGraph;
        return json({ ok: true, ...(await fn(graphDb(env), q, limit)) });
      }
      if (url.pathname === '/api/actions' && req.method === 'POST') {
        return await handleActions(req, env);
      }
      if (url.pathname === '/api/analyze' && req.method === 'POST') {
        return await handleAnalyze(req, env);
      }
      if (url.pathname.startsWith('/api/')) return json({ ok: false, error: 'not found' }, 404);
      const asset = ASSETS[url.pathname];
      if (asset) return new Response(asset[1], { headers: { 'content-type': asset[0], 'cache-control': 'no-cache' } });
      if (env.ASSETS) return env.ASSETS.fetch(req);
      return new Response('not found', { status: 404 });
    } catch (e) {
      return json({ ok: false, error: String(e.message || e) }, 400);
    }
}
