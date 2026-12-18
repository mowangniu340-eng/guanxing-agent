// Space 版前端接口适配层：POST /api/actions {action,args}
// 返回结构与 Muse Space 版 actions 一致，前端同一套代码零改视觉。
// 复用 CF 现有 cast/graph/analyze + D1 紫微星图 + Workers AI；不写 D1。
import { castChart } from './cast.js';
import { evidenceFor, chartEntities } from './graph.js';
import { DISCLAIMER, SIHUA_TABLE, timeIntent, flowFor, flowEntities, dailyFortune,
  topicOf, isUnrelated, hemingFacts, hemingEntities, templateTimeAnswer,
  templateGenericAnswer, templateHemingAnswer, unrelatedAnswer, normalizeKeyPoints,
  sanitizeHistory, buildPrompt, parseAiResponse, parseDate, todayShanghai, addDays } from './analyze.js';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});
const emptyEvidence = () => ({ placements: [], patterns: [], duanyu: [], heming: [],
  ancient: [], classNotes: [], searchHits: [], counts: {} });

async function getEvidence(env, priority, chart, question) {
  if (!env.DB) return emptyEvidence();
  const entities = [...new Set([...priority, ...chartEntities(chart, question)])];
  try { return await evidenceFor(env.DB, entities, question); }
  catch { return emptyEvidence(); }
}

async function aiAnswer(env, promptArgs, template) {
  if (!env.AI) return null;
  const model = env.AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
  let parsed = null, lastErr = null;
  for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
    try {
      const r = await env.AI.run(model, {
        messages: [{ role: 'user', content: buildPrompt(promptArgs) }],
        max_tokens: 2048, temperature: 0.3 });
      parsed = parseAiResponse(r);
    } catch (e) { lastErr = e; }
  }
  if (!parsed) { if (lastErr) throw lastErr; return null; }
  return { mode: 'ai', conclusion: String(parsed.conclusion),
    plain: String(parsed.plain || template.plain),
    keyPoints: normalizeKeyPoints(parsed.keyPoints, template.keyPoints) };
}

const cite = (items, prefix) => (items || []).map((e, i) => ({
  label: `${prefix}${i + 1}·${e.label}`, text: e.text || '', source: e.source || '', license: e.license || '',
}));

function toReasoning({ title, answer, evidence, chart, facts }) {
  const ev = evidence || emptyEvidence();
  const citations = [
    ...cite(ev.placements, '依据'), ...cite(ev.duanyu, '断语'),
    ...cite(ev.patterns, '格局'), ...cite(ev.heming, '合盘'), ...cite(ev.searchHits, '检索'),
  ].slice(0, 24);
  const nodes = [...(ev.placements || []), ...(ev.duanyu || []), ...(ev.patterns || []),
    ...(ev.heming || []), ...(ev.ancient || []), ...(ev.classNotes || [])]
    .slice(0, 40).map((e, i) => ({ id: `${e.type}-${i}-${e.label}`, label: e.label,
      type: e.type, desc: e.text || '', source: e.source || '', license: e.license || '',
      commercial: true }));
  const ming = chart?.palaces?.find(p => p.name === '命宫');
  return {
    found: true, title,
    facts: chart ? [
      `命宫${ming?.majorStars?.map(s => s.name).join('、') || '无主星'}，${chart.fiveElementsClass || ''}`,
      `生年四化：${(chart.sihua || []).map(s => `${s.star}${s.mutagen}入${s.palace}`).join('；')}`,
      ...(chart.patterns?.length ? [`格局：${chart.patterns.map(p => p.name).join('、')}`] : []),
      ...(facts?.echo || []),
    ] : [],
    steps: ['确定性排盘（iztro+真太阳时）', '紫微星图图谱检索依据',
      answer.mode === 'ai' ? 'Workers AI 综合三方四正/四化/格局成文' : '模板综合成文（AI 不可用回退）'],
    conclusion: answer.conclusion,
    mode: answer.mode, aiNote: answer.note || null,
    summary: answer.conclusion,
    summaryPlain: String(answer.plain || '').replace(/^说人话[:：]\s*/, ''),
    sections: (answer.keyPoints || []).map(k => ({
      heading: k.title, verdict: k.verdict, tone: k.tag, body: k.detail,
      evidence: citations.filter(c => (k.palaces || []).some(p => c.label.includes(p) || c.text.includes(p)))
        .slice(0, 3).map(c => c.label),
    })),
    cautions: ['健康、投资、婚嫁不作确定性断言，只作传统文化参考。'],
    followUps: [],
    citations, nodes, connections: [], path: [],
    ancient: { total: (ev.ancient || []).length, items: cite(ev.ancient, '古籍') },
    classNotes: { total: (ev.classNotes || []).length, items: cite(ev.classNotes, '笔记') },
    disclaimer: DISCLAIMER,
  };
}

async function analyze(env, { chart, chartB, question, mode, history, baseDate }) {
  const hist = sanitizeHistory(history);
  const unrelated = mode !== 'heming' && isUnrelated(question);
  let flow = null, facts = null, daily = null, topic = null, priority = [];
  if (mode === 'heming') {
    facts = hemingFacts(chart, chartB);
    priority = hemingEntities(facts);
  } else if (!unrelated) {
    const intent = timeIntent(question);
    if (intent) {
      flow = flowFor(chart, baseDate, intent);
      priority = flowEntities(flow);
      const focusDate = intent.scope === 'week' ? baseDate : addDays(baseDate, intent.offsetDays || 0);
      daily = dailyFortune(focusDate, chart);
    } else {
      topic = topicOf(question);
      priority = topic.palaces.flatMap(p => [p,
        ...((chart.palaces.find(x => x.name === p)?.majorStars) || []).map(s => `${s.name}在${p}`)]);
    }
  }
  const evidence = unrelated ? emptyEvidence() : await getEvidence(env, priority, chart, question);
  const template = unrelated ? unrelatedAnswer(question)
    : mode === 'heming' ? templateHemingAnswer(facts, evidence)
    : flow ? templateTimeAnswer(chart, evidence, flow, daily)
    : templateGenericAnswer(chart, evidence, question, topic);
  let ai = null;
  if (!unrelated) {
    ai = await aiAnswer(env,
      { question, mode, chart, chartB, evidence, flow, facts, topic, history: hist }, template)
      .catch(() => null);
  }
  const answer = ai || { mode: 'template', ...template,
    note: unrelated ? null : 'Workers AI 未绑定或调用失败，已回退模板回答（依据仍来自紫微星图图谱）。' };
  return { answer, evidence, facts };
}

const TOPIC_ASK = {
  overview: '命盘分析', yearly: '流年分析', career: '事业财运', love: '感情婚姻',
  health: '健康提醒', decadal: '大限运势', pattern: '格局解读',
};
const TOPIC_TITLE = {
  overview: '命盘分析', yearly: '流年分析', career: '事业财运', love: '感情婚姻',
  health: '健康提醒', decadal: '大限运势', pattern: '格局解读',
};

function timeline(chart, birth) {
  const birthYear = Number(String(birth.date).slice(0, 4));
  const currentYear = todayShanghai().getUTCFullYear();
  const decades = chart.palaces
    .map((p, i) => ({ p, i })).filter(({ p }) => p.decadal)
    .sort((a, b) => a.p.decadal.range[0] - b.p.decadal.range[0])
    .map(({ p, i }) => ({
      palace: p.name, palaceIndex: i, range: p.decadal.range,
      stemBranch: p.decadal.stemBranch,
      mutagen: SIHUA_TABLE[p.decadal.stemBranch[0]] || [],
      startYear: birthYear + p.decadal.range[0] - 1,
      endYear: birthYear + p.decadal.range[1] - 1,
    }));
  const STEMS = '甲乙丙丁戊己庚辛壬癸', BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
  const years = Array.from({ length: 121 }, (_, k) => {
    const year = birthYear + k;
    const stemBranch = STEMS[((year - 4) % 10 + 10) % 10] + BRANCHES[((year - 4) % 12 + 12) % 12];
    const di = decades.findIndex(d => year >= d.startYear && year <= d.endYear);
    return { year, age: k + 1, stemBranch, mutagen: SIHUA_TABLE[stemBranch[0]] || [],
      decadalIndex: di >= 0 ? di : null,
      decadalStemBranch: di >= 0 ? decades[di].stemBranch : null };
  });
  return { birthYear, currentYear, decades, years };
}

export async function handleActions(req, env) {
  const { action, args = {} } = await req.json();
  const birth = args.date ? args : null;
  switch (action) {
    case 'castChart':
      return json({ chart: castChart(args) });
    case 'fortuneTimeline':
      return json(timeline(castChart(args), args));
    case 'dailyFortune': {
      const chart = castChart(args);
      const date = parseDate(args.atDate) || todayShanghai();
      const d = dailyFortune(date, chart);
      const palace = chart.palaces.find(p => p.branch === d.branch)?.name || '命宫';
      return json({ date: d.date, stemBranch: d.ganzhi, palace,
        mutagen: d.sihua.map(s => ({ star: s.star, mutagen: s.mutagen.replace(/^化/, ''), palace: s.palace })),
        monthlyStemBranch: d.monthGanzhi, yearlyStemBranch: d.yearGanzhi });
    }
    case 'analyzeTopic': {
      const chart = castChart(birth);
      const baseDate = args.year ? parseDate(`${args.year}-06-15`) : todayShanghai();
      const question = args.topic === 'yearly' && args.year
        ? `分析我${args.year}年运势` : (TOPIC_ASK[args.topic] || '命盘分析');
      const { answer, evidence } = await analyze(env,
        { chart, question, mode: 'single', history: args.history, baseDate });
      return json({ reasoning: toReasoning({
        title: TOPIC_TITLE[args.topic] || '命盘分析', answer, evidence, chart }) });
    }
    case 'explainPalace': {
      const chart = castChart(birth);
      const { answer, evidence } = await analyze(env,
        { chart, question: `讲讲我的${args.palace}`, mode: 'single',
          history: args.history, baseDate: todayShanghai() });
      return json({ reasoning: toReasoning({
        title: `${args.palace}讲解`, answer, evidence, chart }) });
    }
    case 'askAgent': {
      if (!args.date || !args.gender) {
        const answer = unrelatedAnswer(args.question);
        return json({ reasoning: toReasoning({ title: '追问', answer, evidence: emptyEvidence(), chart: null }) });
      }
      const chart = castChart(args);
      const { answer, evidence } = await analyze(env,
        { chart, question: args.question, mode: 'single', history: args.history,
          baseDate: parseDate(args.today) || todayShanghai() });
      return json({ reasoning: toReasoning({ title: '追问', answer, evidence, chart }) });
    }
    case 'analyzeHeming': {
      const chartA = castChart(args.a), chartB = castChart(args.b);
      const focusAsk = { overview: '合盘总览', love: '感情契合', communication: '沟通方式',
        wealth: '财运互助', yearly: '婚嫁时机与流年' }[args.focus] || '合盘总览';
      const { answer, evidence, facts } = await analyze(env,
        { chart: chartA, chartB, question: args.question || `帮我们做一次${focusAsk}`,
          mode: 'heming', history: args.history, baseDate: todayShanghai() });
      return json({ chartA, chartB, reasoning: toReasoning({
        title: '合盘分析', answer, evidence, chart: chartA, facts }) });
    }
    default:
      return json({ ok: false, error: `unknown action ${action}` }, 400);
  }
}
