// CF 接口层垫片：Space 服务端逻辑（cast/graph/ai/phase4-9）原样转译复用，
// 只把运行时接口换成 Cloudflare：ctx.db -> D1、ctx.inference -> Workers AI、
// z schema -> 结构描述（拼进提示词要求模型输出同构 JSON）。
// D1 图谱表为 nodes/edges/nodes_fts（不重导图谱），SQL 在此映射表名/列名。

export function sql(strings, ...values) {
  let text = "", params = [];
  strings.forEach((s, i) => {
    text += s;
    if (i < values.length) {
      const v = values[i];
      if (v && v.__sql) { text += v.text; params.push(...v.params); }
      else { text += "?"; params.push(v); }
    }
  });
  return { __sql: true, text, params };
}
sql.join = (parts, sep) => {
  let text = "", params = [];
  parts.forEach((p, i) => {
    if (i) { text += sep.text; params.push(...sep.params); }
    text += p.text; params.push(...p.params);
  });
  return { __sql: true, text, params };
};

function mapSql(text) {
  return text
    .replace(/\bgraph_nodes_fts\b/g, "nodes_fts")
    .replace(/\bgraph_nodes\b/g, "nodes")
    .replace(/\bgraph_edges\b/g, "edges")
    .replace(/\bsource_id\b/g, "source")
    .replace(/\btarget_id\b/g, "target")
    .replace(/JOIN nodes n ON n\.id = f\.id/g, "JOIN nodes n ON n.rowid = f.rowid")
    .replace(/bm25\(nodes_fts\)/g, "rank");
}

export const remainingMs = (deadlineAt) => deadlineAt ? deadlineAt - Date.now() : Infinity;
export function throwIfExpired(signal, deadlineAt) {
  if (signal?.aborted || remainingMs(deadlineAt) <= 0) {
    const e = new Error('请求预算已用完，已回退模板');
    e.name = 'TimeoutError';
    throw e;
  }
}
export function combinedSignal(signal, deadlineAt, capMs) {
  const ms = Math.max(1, Math.min(capMs ?? Infinity, remainingMs(deadlineAt)));
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

// 图谱查询走独立图谱服务（service binding，内存索引，不读 D1）；
// 未绑定 GRAPH 时回退 D1（本地 dev）。D1 只留账号/用户数据。
const graphCache = new Map();
let graphQueue = [], graphTimer = null;
export function graphQuery(env, text, params, signal, deadlineAt) {
  const key = text + '\u0000' + JSON.stringify(params);
  if (graphCache.has(key)) return Promise.resolve(graphCache.get(key));
  return new Promise((resolve, reject) => {
    graphQueue.push({ env, text, params, key, resolve, reject, signal, deadlineAt });
    if (!graphTimer) graphTimer = setTimeout(async () => {
      const batch = graphQueue; graphQueue = []; graphTimer = null;
      try {
        // 图谱查询带超时 signal（单批上限 15s，且不超过调用方 deadline），
        // 避免图谱服务慢尾无上限挂住整卡；超时由调用方隔离回退。
        const batchDeadline = Math.min(...batch.map((q) => q.deadlineAt || Infinity));
        const fetchSignal = combinedSignal(batch[0].signal,
          Number.isFinite(batchDeadline) ? batchDeadline : undefined, 15000);
        const res = await batch[0].env.GRAPH.fetch('https://graph.internal/batch', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          signal: fetchSignal,
          body: JSON.stringify({ queries: batch.map((q) => ({ text: q.text, params: q.params })) }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || ('图谱服务 ' + res.status));
        batch.forEach((q, i) => {
          const r = data.results?.[i];
          if (r && !Array.isArray(r) && r.__error) q.reject(new Error(r.__error));
          else { if (graphCache.size > 800) graphCache.clear(); graphCache.set(q.key, r || []); q.resolve(r || []); }
        });
      } catch (e) { batch.forEach((q) => q.reject(e)); }
    }, 8);
  });
}
export function dbOf(ctx) {
  const DB = ctx.DB;
  return {
    async all(q) {
      throwIfExpired(ctx.signal, ctx.deadlineAt);
      if (ctx.GRAPH) return graphQuery(ctx, q.text, q.params, ctx.signal, ctx.deadlineAt);
      const stmt = DB.prepare(mapSql(q.text));
      const bound = q.params.length ? stmt.bind(...q.params) : stmt;
      const r = await bound.all();
      return r.results || [];
    },
    select() { return { from: async () => [] }; },
  };
}

// ---- z 结构垫片：记录字段/描述，供提示词生成 JSON 结构说明 ----
function makeSchema(kind, extra = {}) {
  const s = { __z: true, kind, ...extra, desc: "" };
  const chain = () => s;
  s.min = chain; s.max = chain; s.length = chain; s.optional = chain;
  s.default = chain; s.regex = chain; s.trim = chain; s.nullable = chain;
  s.describe = (d) => { s.desc = d; return s; };
  s.extend = (more) => makeSchema("object", { shape: { ...s.shape, ...more } });
  return s;
}
export const z = {
  object: (shape) => makeSchema("object", { shape }),
  array: (item) => makeSchema("array", { item }),
  string: () => makeSchema("string"),
  number: () => makeSchema("number"),
  boolean: () => makeSchema("boolean"),
  enum: (vals) => makeSchema("enum", { vals }),
  literal: (v) => makeSchema("literal", { vals: [v] }),
  tuple: (items) => makeSchema("array", { item: items[0] }),
  union: (items) => items[0],
};

function describeSchema(s, indent = "") {
  if (!s || !s.__z) return "任意 JSON";
  const d = s.desc ? ` // ${s.desc}` : "";
  if (s.kind === "object") {
    const lines = Object.entries(s.shape).filter(([k]) => k !== 'selfCheck').map(([k, v]) =>
      `${indent}  "${k}": ${describeSchema(v, indent + "  ")}`);
    return `{\n${lines.join(",\n")}\n${indent}}${d}`;
  }
  if (s.kind === "array") return `[ ${describeSchema(s.item, indent)} ]${d}`;
  if (s.kind === "enum" || s.kind === "literal")
    return `${s.vals.map((v) => JSON.stringify(v)).join("|")}${d}`;
  return `${s.kind === "number" ? "数字" : s.kind === "boolean" ? "布尔" : "字符串"}${d}`;
}

// ---- JSON Schema 转换：Workers AI JSON Mode（llama-3.3-70b 支持）----
// 描述截断压缩，避免 schema 本身吃掉上下文。
function toJsonSchema(s) {
  if (!s || !s.__z) return { type: "object" };
  const out = {};
  if (s.desc) out.description = s.desc.slice(0, 80);
  if (s.kind === "object") {
    out.type = "object";
    out.properties = {};
    for (const [k, v] of Object.entries(s.shape)) out.properties[k] = toJsonSchema(v);
    out.required = Object.keys(s.shape);
  } else if (s.kind === "array") {
    out.type = "array";
    out.items = toJsonSchema(s.item);
  } else if (s.kind === "enum" || s.kind === "literal") {
    out.type = "string";
    out.enum = s.vals;
  } else if (s.kind === "number") out.type = "number";
  else if (s.kind === "boolean") out.type = "boolean";
  else out.type = "string";
  return out;
}

// 提示压缩：模型上下文 24k，中文提示过长会截断输出导致 JSON 损坏。
// 保首（命盘事实）保尾（问题与指令），中间依据按比例裁剪。
function compressPrompt(prompt, limit) {
  const t = String(prompt || "");
  if (t.length <= limit) return t;
  const head = Math.floor(limit * 0.45), tail = limit - head - 30;
  return t.slice(0, head) + "\n…（中间依据已压缩）…\n" + t.slice(t.length - tail);
}

// 字符串内裸控制字符转义（模型常在 JSON 字符串里直接换行）
function escapeControls(t) {
  let out = "", inStr = false, esc = false;
  for (const ch of t) {
    if (inStr && !esc && (ch === "\n" || ch === "\r" || ch === "\t")) {
      out += ch === "\n" ? "\\n" : ch === "\r" ? "\\r" : "\\t";
      continue;
    }
    out += ch;
    if (esc) esc = false;
    else if (ch === "\\" && inStr) esc = true;
    else if (ch === '"') inStr = !inStr;
  }
  return out;
}

// 截断修复：补齐未闭合的字符串与括号，处理尾逗号/悬空冒号
function closeTruncated(t) {
  let inStr = false, esc = false;
  const stack = [];
  for (const ch of t) {
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") stack.pop();
  }
  let out = t.replace(/,\s*$/, "");
  if (inStr) out += '"';
  if (/:\s*$/.test(out)) out += "null";
  out = out.replace(/,\s*$/, "");
  while (stack.length) out += stack.pop() === "{" ? "}" : "]";
  return out;
}

function parseJsonLoose(text) {
  if (!text) return null;
  if (typeof text === "object") return text;
  let t = String(text).trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0) return null;
  t = b > a ? t.slice(a, b + 1) : t.slice(a);
  const variants = [
    t,
    t.replace(/,\s*([}\]])/g, "$1"),
    escapeControls(t).replace(/,\s*([}\]])/g, "$1"),
    closeTruncated(escapeControls(t)),
    closeTruncated(escapeControls(t.replace(/[“”]/g, '"').replace(/[‘’]/g, "'"))),
  ];
  for (const v of variants) {
    try { const r = JSON.parse(v); if (r && typeof r === "object") return r; } catch { /* 下一变体 */ }
  }
  return null;
}

// 按 schema 归一：缺字段补默认值、类型强转、枚举纠偏，避免上层 .map 抛错回退模板
function normalize(parsed, s) {
  if (!s || !s.__z) return parsed;
  if (s.kind === "object") {
    const src = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    const out = { ...src };
    for (const [k, v] of Object.entries(s.shape)) out[k] = normalize(src[k], v);
    return out;
  }
  if (s.kind === "array") {
    const arr = Array.isArray(parsed) ? parsed : parsed == null ? [] : [parsed];
    return arr.map((x) => normalize(x, s.item));
  }
  if (s.kind === "enum" || s.kind === "literal")
    return s.vals.includes(parsed) ? parsed : s.vals[0];
  if (s.kind === "number") {
    const n = Number(parsed);
    return Number.isFinite(n) ? n : 0;
  }
  if (s.kind === "boolean") return Boolean(parsed);
  return parsed == null ? "" : String(parsed);
}

// 结构校验：核心字符串字段为空或大面积缺失视为失败，触发重试而非回退模板
function looksValid(parsed, s) {
  if (!parsed || typeof parsed !== "object") return false;
  if (!s || s.kind !== "object") return true;
  const keys = Object.keys(s.shape);
  const present = keys.filter((k) => {
    const v = parsed[k];
    return v != null && v !== "" && !(Array.isArray(v) && v.length === 0 && k !== "cautions");
  });
  const firstStrings = keys.filter((k) => s.shape[k].kind === "string").slice(0, 2);
  if (firstStrings.some((k) => !String(parsed[k] || "").trim())) return false;
  // 要点/轮次等对象数组为空 = 答案残缺（JSON Mode 偶发只给摘要），重试
  const objArrays = keys.filter((k) => s.shape[k].kind === "array" && s.shape[k].item?.kind === "object");
  if (objArrays.some((k) => !Array.isArray(parsed[k]) || parsed[k].length === 0)) return false;
  return present.length >= Math.ceil(keys.length * 0.6);
}


// ---- jarvisai Responses 接口（优先成文，失败回退 Workers AI）----
// 密钥只经 Worker secret JARVIS_API_KEY 注入，不入仓库。
export async function jarvisComplete(env, system, prompt, opts = {}) {
  if (!env.JARVIS_API_KEY) throw new Error("JARVIS_API_KEY 未配置");
  const base = (env.JARVIS_BASE_URL || "https://jarvisai.to/v1").replace(/\/$/, "");
  const model = env.JARVIS_MODEL || "gpt-6.1-sol";
  let r = null, lastErr = null;
  for (let i = 0; i < 2; i++) {
    throwIfExpired(opts.signal, opts.deadlineAt);
    try {
      r = await fetch(base + "/responses", {
    signal: combinedSignal(opts.signal, opts.deadlineAt, opts.capMs || 105000),
    method: "POST",
    headers: {
      "authorization": "Bearer " + env.JARVIS_API_KEY,
      "content-type": "application/json",
      "x-openai-actor-authorization": "local-image-extension",
      "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 codex_cli_rs/0.1.0",
      "accept": "text/event-stream",
    },
    body: JSON.stringify({
      model, stream: true, store: false, reasoning: { effort: "low" },
      ...(system ? { instructions: system } : {}),
      input: [{ role: "user", content: [{ type: "input_text", text: prompt }] }],
    }),
      });
      if (r.ok) break;
      lastErr = new Error("jarvisai HTTP " + r.status + " " + (await r.text()).slice(0,200));
      if (r.status < 500 || remainingMs(opts.deadlineAt) < 15000) throw lastErr;
    } catch (e) { lastErr = e; if (i === 1 || e?.name === "TimeoutError" || e?.name === "AbortError" || remainingMs(opts.deadlineAt) < 15000) throw e; }
    await new Promise((res) => setTimeout(res, 500));
  }
  if (!r || !r.ok) throw lastErr || new Error("jarvisai 调用失败");
  const text = await r.text();
  let out = "", done = "";
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;
    try {
      const ev = JSON.parse(data);
      if (ev.type === "response.output_text.delta") out += ev.delta || "";
      else if (ev.type === "response.output_text.done") done = ev.text || done;
      else if (ev.type === "response.completed" && ev.response?.output) {
        for (const item of ev.response.output)
          for (const c of item.content || [])
            if (c.type === "output_text" && c.text) done = c.text;
      } else if (ev.type === "error" || ev.type === "response.failed")
        throw new Error("jarvisai 流式错误");
    } catch (e) { if (e.message === "jarvisai 流式错误") throw e; }
  }
  const result = done || out;
  if (!result.trim()) throw new Error("jarvisai 无文本输出");
  return result;
}

// ---- SenseNova 成文（OpenAI 兼容；与 jarvis/Workers AI 竞速）----
// 密钥只经 Worker secret SENSENOVA_API_KEY 注入，不入仓库；无 key 时
// 本路直接失败，竞速自动落到其余模型，不影响现有链。
const SENSENOVA_MODELS = ["sensenova-6.9-flash", "sensenova-6.8-flash-lite"];
export async function sensenovaComplete(env, system, prompt, opts = {}) {
  if (!env.SENSENOVA_API_KEY) throw new Error("SENSENOVA_API_KEY 未配置");
  const base = (env.SENSENOVA_BASE_URL || "https://token.sensenova.cn/v1").replace(/\/$/, "");
  let lastErr = null;
  for (const model of SENSENOVA_MODELS) {
    throwIfExpired(opts.signal, opts.deadlineAt);
    try {
      const r = await fetch(base + "/chat/completions", {
        signal: combinedSignal(opts.signal, opts.deadlineAt, opts.capMs || 60000),
        method: "POST",
        headers: {
          "authorization": "Bearer " + env.SENSENOVA_API_KEY,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [
            ...(system ? [{ role: "system", content: system }] : []),
            { role: "user", content: prompt },
          ],
          response_format: { type: "json_object" },
          reasoning_effort: "none",
          temperature: 0.6,
          max_tokens: 8192,
        }),
      });
      if (!r.ok) throw new Error("sensenova " + model + " HTTP " + r.status);
      const payload = await r.json();
      const content = payload?.choices?.[0]?.message?.content ?? "";
      if (!String(content).trim()) throw new Error("sensenova " + model + " 无文本输出");
      return content;
    } catch (e) {
      lastErr = e;
      if (opts.signal?.aborted) throw e;
    }
  }
  throw lastErr || new Error("sensenova 调用失败");
}

export function makeCtx(env, opts = {}) {
  const ctxDeadlineAt = opts.deadlineAt;
  return {
    DB: env.DB,
    GRAPH: env.GRAPH,
    env,
    signal: opts.signal,
    deadlineAt: opts.deadlineAt,
    inference: {
      async complete(prompt, opts = {}) {
        const deadlineAt = opts.deadlineAt || ctxDeadlineAt || Date.now() + 150000;
        throwIfExpired(opts.signal, deadlineAt);
        const schemaHint = opts.schema
          ? `\n\n只输出一个 JSON 对象，不要解释、不要代码块，结构严格如下（注释是字段要求，不要写进 JSON）：\n${describeSchema(opts.schema)}`
          : "";
        const raceCtrl = new AbortController();
        const signal = opts.signal ? AbortSignal.any([opts.signal, raceCtrl.signal]) : raceCtrl.signal;
        const jarvisAttempt = async () => {
          if (!env.JARVIS_API_KEY) throw new Error("JARVIS_API_KEY 未配置");
          const raw = await jarvisComplete(env,
            opts.system ? compressPrompt(opts.system, 3000) : "",
            compressPrompt(prompt, 8000) + schemaHint,
            { signal, deadlineAt, capMs: 120000 });
          const parsed = parseJsonLoose(raw);
          if (parsed && looksValid(parsed, opts.schema))
            return { out: normalize(parsed, opts.schema), source: "jarvis" };
          throw new Error("jarvis JSON 结构不完整");
        };
        const sensenovaAttempt = async () => {
          if (!env.SENSENOVA_API_KEY) throw new Error("SENSENOVA_API_KEY 未配置");
          const raw = await sensenovaComplete(env,
            opts.system ? compressPrompt(opts.system, 3000) : "",
            compressPrompt(prompt, 8000) + schemaHint,
            { signal, deadlineAt, capMs: 60000 });
          const parsed = parseJsonLoose(raw);
          if (parsed && looksValid(parsed, opts.schema))
            return { out: normalize(parsed, opts.schema), source: "sensenova" };
          throw new Error("sensenova JSON 结构不完整");
        };
        const workersAttempt = async () => {
          if (!env.AI) throw new Error("Workers AI 未绑定");
          const model = env.AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
          let lastErr = null;
          for (const att of [
            { limit: 7000, temperature: 0.3 },
            { limit: 6000, temperature: 0.1 },
          ]) {
            throwIfExpired(signal, deadlineAt);
            try {
              const r = await env.AI.run(model, {
                messages: [
                  ...(opts.system ? [{ role: "system", content: compressPrompt(opts.system, 2600) }] : []),
                  { role: "user", content: compressPrompt(prompt, att.limit) + schemaHint },
                ],
                max_tokens: 3072, temperature: att.temperature, reasoning_effort: "low",
              }, { signal: combinedSignal(signal, deadlineAt, 60000) });
              const raw = typeof r === "string" ? r
                : (r?.response ?? r?.result?.response ?? r?.choices?.[0]?.message?.content ?? "");
              const parsed = parseJsonLoose(raw);
              if (parsed && looksValid(parsed, opts.schema))
                return { out: normalize(parsed, opts.schema), source: "workers-ai-llama" };
              lastErr = new Error(parsed ? "模型 JSON 结构不完整" : "模型未输出可解析 JSON");
            } catch (e) { lastErr = e; if (signal.aborted) throw e; }
          }
          throw lastErr || new Error("Workers AI 调用失败");
        };
        // 三模型竞速（SenseNova / jarvis / Workers AI）：先出有效 JSON 者胜，取消其余路；避免单模型慢尾拖到模板
        try {
          const { out, source } = await Promise.any([sensenovaAttempt(), jarvisAttempt(), workersAttempt()]);
          raceCtrl.abort();
          // 模型来源标识（sensenova / jarvis / workers-ai-llama），供 reasoning 与埋点分桶；
          // 只记来源类别，不暴露密钥与内部端点
          this.lastSource = source;
          return out;
        } catch (e) {
          const errs = e?.errors || [e];
          console.error("ai race failed", errs.map((x) => String(x?.message || x).slice(0, 160)).join(" | "));
          throw errs[0] || new Error("AI 调用失败");
        }
      },
    },
  };
}
