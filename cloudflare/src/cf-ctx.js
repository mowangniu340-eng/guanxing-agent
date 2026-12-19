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

export function dbOf(ctx) {
  const DB = ctx.DB;
  return {
    async all(q) {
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
    const lines = Object.entries(s.shape).map(([k, v]) =>
      `${indent}  "${k}": ${describeSchema(v, indent + "  ")}`);
    return `{\n${lines.join(",\n")}\n${indent}}${d}`;
  }
  if (s.kind === "array") return `[ ${describeSchema(s.item, indent)} ]${d}`;
  if (s.kind === "enum" || s.kind === "literal")
    return `${s.vals.map((v) => JSON.stringify(v)).join("|")}${d}`;
  return `${s.kind === "number" ? "数字" : s.kind === "boolean" ? "布尔" : "字符串"}${d}`;
}

function parseJsonLoose(text) {
  if (!text) return null;
  let t = String(text).trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  t = t.slice(a, b + 1);
  try { return JSON.parse(t); } catch { /* 修尾逗号再试 */ }
  try { return JSON.parse(t.replace(/,\s*([}\]])/g, "$1")); } catch { return null; }
}

export function makeCtx(env) {
  return {
    DB: env.DB,
    env,
    inference: {
      async complete(prompt, opts = {}) {
        if (!env.AI) throw new Error("Workers AI 未绑定");
        const model = env.AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
        const schemaHint = opts.schema
          ? `\n\n只输出一个 JSON 对象，不要解释、不要代码块，结构严格如下（注释是字段要求，不要写进 JSON）：\n${describeSchema(opts.schema)}`
          : "";
        let lastErr = null;
        for (let attempt = 0; attempt < 1; attempt++) {
          try {
            const r = await env.AI.run(model, {
              messages: [
                ...(opts.system ? [{ role: "system", content: opts.system }] : []),
                { role: "user", content: prompt + schemaHint },
              ],
              max_tokens: 2048, temperature: 0.3,
            });
            const text = typeof r === "string" ? r : (r?.response ?? r?.result?.response ?? "");
            const parsed = parseJsonLoose(text);
            if (parsed) return parsed;
            lastErr = new Error("模型未输出可解析 JSON");
          } catch (e) { lastErr = e; }
        }
        throw lastErr || new Error("AI 调用失败");
      },
    },
  };
}
