// 由 Space 版 server/src/graph.ts 同源转译（逻辑不变），接口层见 cf-ctx.js。
import { periodFortune} from "./cast-space.js";
import {
detectTimingQuestion, scanTiming, trineOf} from "./timing.js";
import { sql, dbOf } from "./cf-ctx.js";
const rowToNode = (r) => ({
  id: r.id,
  label: r.label,
  type: r.type,
  desc: r.desc,
  source: r.source,
  license: r.license,
  commercial: r.commercial !== 0
});
const VISIBLE = sql`commercial = 1`;
async function ensureGraphSeeded(_ctx) {
}
async function getNode(ctx, nameOrId) {
  if (!nameOrId) return null;
  const db = dbOf(ctx);
  const byId = await db.all(sql`
    SELECT * FROM graph_nodes WHERE id = ${nameOrId} AND ${VISIBLE} LIMIT 1`);
  if (byId[0]) return rowToNode(byId[0]);
  const byLabel = await db.all(sql`
    SELECT * FROM graph_nodes WHERE label = ${nameOrId} AND ${VISIBLE}
    ORDER BY length(label) LIMIT 1`);
  if (byLabel[0]) return rowToNode(byLabel[0]);
  const like = `%${nameOrId.replace(/[%_\\]/g, "\\$&")}%`;
  const fuzzy = await db.all(sql`
    SELECT * FROM graph_nodes WHERE label LIKE ${like} ESCAPE '\\' AND ${VISIBLE}
    ORDER BY length(label) LIMIT 1`);
  return fuzzy[0] ? rowToNode(fuzzy[0]) : null;
}
const TYPE_PRIORITY = {
  major_star: 0,
  palace: 0,
  sihua: 0,
  pattern: 1,
  minor_star: 1,
  theme: 1,
  star_palace: 2,
  sihua_palace: 2,
  ancient_text: 3,
  ancient_book: 3,
  duanyu: 3,
  heming: 3,
  famous_person: 3,
  class_note: 4,
  quote: 5
};
async function directNeighbors(ctx, id) {
  const db = dbOf(ctx);
  const rows = await db.all(sql`
    SELECT '->' AS dir, e.relation AS relation, e.confidence AS confidence, n.*
    FROM graph_edges e JOIN graph_nodes n ON n.id = e.target_id
    WHERE e.source_id = ${id} AND n.commercial = 1
    UNION ALL
    SELECT '<-' AS dir, e.relation AS relation, e.confidence AS confidence, n.*
    FROM graph_edges e JOIN graph_nodes n ON n.id = e.source_id
    WHERE e.target_id = ${id} AND n.commercial = 1`);
  return rows.map((r) => ({
    dir: r.dir,
    relation: r.relation,
    confidence: r.confidence,
    id: r.id,
    label: r.label,
    type: r.type,
    desc: r.desc,
    source: r.source,
    license: r.license
  })).sort((a, b) => (TYPE_PRIORITY[a.type] ?? 3) - (TYPE_PRIORITY[b.type] ?? 3));
}
async function explainNode(ctx, name) {
  const node = await getNode(ctx, name);
  if (!node) {
    return { found: false, note: `\u56FE\u8C31\u4E2D\u65E0\u300C${name}\u300D\uFF08\u502A\u5E08\u539F\u8BDD\u8282\u70B9\u9ED8\u8BA4\u4E0D\u5C55\u793A\uFF09\uFF0C\u4F9D\u636E\u4E0D\u8DB3\uFF0C\u4E0D\u7F16\u9020\u3002` };
  }
  const conns = await directNeighbors(ctx, node.id);
  return {
    found: true,
    node,
    connections: conns.slice(0, 200),
    connectionsTotal: conns.length
  };
}
async function pathBetween(ctx, a, b) {
  const A = await getNode(ctx, a);
  const B = await getNode(ctx, b);
  if (!A || !B) return { found: false, note: "\u8D77\u70B9\u6216\u7EC8\u70B9\u4E0D\u5728\u56FE\u8C31\u4E2D" };
  const db = dbOf(ctx);
  const prev = /* @__PURE__ */ new Map([
    [A.id, null]
  ]);
  const labels = /* @__PURE__ */ new Map([[A.id, A.label], [B.id, B.label]]);
  let frontier = [A.id];
  const MAX_VISITED = 2e4;
  while (frontier.length && !prev.has(B.id) && prev.size < MAX_VISITED) {
    const next = [];
    for (let i = 0; i < frontier.length; i += 400) {
      const chunk = frontier.slice(i, i + 400);
      const ph = sql.join(chunk.map((id) => sql`${id}`), sql`, `);
      const rows = await db.all(sql`
        SELECT e.source_id AS from_id, e.target_id AS to_id, e.relation AS relation, n.label AS label
        FROM graph_edges e JOIN graph_nodes n ON n.id = e.target_id
        WHERE e.source_id IN (${ph}) AND n.commercial = 1
        UNION ALL
        SELECT e.target_id AS from_id, e.source_id AS to_id, e.relation AS relation, n.label AS label
        FROM graph_edges e JOIN graph_nodes n ON n.id = e.source_id
        WHERE e.target_id IN (${ph}) AND n.commercial = 1`);
      for (const r of rows) {
        if (!prev.has(r.to_id)) {
          prev.set(r.to_id, { from: r.from_id, relation: r.relation, label: r.label });
          labels.set(r.to_id, r.label);
          next.push(r.to_id);
          if (r.to_id === B.id) break;
        }
      }
      if (prev.has(B.id)) break;
    }
    frontier = next;
  }
  if (!prev.has(B.id)) return { found: false, note: "\u65E0\u8FDE\u63A5\u8DEF\u5F84" };
  const arr = [];
  let cur = B.id;
  while (cur) {
    const p = prev.get(cur);
    arr.unshift({ label: labels.get(cur) ?? cur, via: p ? p.relation : null });
    cur = p ? p.from : null;
  }
  return { found: true, hops: arr.length - 1, path: arr };
}
async function queryByKeyword(ctx, keyword, limit = 30, offset = 0) {
  const k = String(keyword).trim();
  if (!k) return [];
  const db = dbOf(ctx);
  if (k.length >= 3) {
    try {
      const rows2 = await db.all(sql`
        SELECT n.* FROM graph_nodes_fts f JOIN graph_nodes n ON n.id = f.id
        WHERE graph_nodes_fts MATCH ${`"${k.replace(/"/g, '""')}"`} AND n.commercial = 1
        ORDER BY bm25(graph_nodes_fts) LIMIT ${limit} OFFSET ${offset}`);
      if (rows2.length) return rows2.map(rowToNode);
    } catch {
    }
  }
  const kw = `%${k.replace(/[%_\\]/g, "\\$&")}%`;
  const rows = await db.all(sql`
    SELECT * FROM graph_nodes
    WHERE (label LIKE ${kw} ESCAPE '\\' OR desc LIKE ${kw} ESCAPE '\\') AND commercial = 1
    ORDER BY (label LIKE ${kw} ESCAPE '\\') DESC, length(label)
    LIMIT ${limit} OFFSET ${offset}`);
  return rows.map(rowToNode);
}
const CORE_TYPES = [
  "major_star",
  "minor_star",
  "palace",
  "sihua",
  "pattern",
  "theme",
  "star_palace",
  "sihua_palace",
  "heming",
  "ancient_book"
];
async function queryGraph(ctx, question) {
  const db = dbOf(ctx);
  const ph = sql.join(CORE_TYPES.map((t) => sql`${t}`), sql`, `);
  const core = await db.all(sql`
    SELECT id, label FROM graph_nodes WHERE type IN (${ph}) AND commercial = 1`);
  const matched = core.filter((n) => n.label.length >= 2 && question.includes(n.label)).sort((x, y) => y.label.length - x.label.length).slice(0, 12);
  if (!matched.length) {
    const kw = await queryByKeyword(ctx, question, 20);
    if (!kw.length) {
      return { found: false, note: "\u95EE\u9898\u672A\u547D\u4E2D\u56FE\u8C31\u8282\u70B9\uFF0C\u4F9D\u636E\u4E0D\u8DB3\u3002", matched: [], nodes: [] };
    }
    return { found: true, matched: kw.map((n) => n.label), nodes: kw };
  }
  const nodes = /* @__PURE__ */ new Map();
  for (const m of matched) {
    const node = await getNode(ctx, m.id);
    if (node) nodes.set(node.id, node);
  }
  for (const m of matched) {
    const conns = await directNeighbors(ctx, m.id);
    for (const c of conns) {
      if (nodes.size >= 60) break;
      if (c.type === "class_note") continue;
      if (!nodes.has(c.id)) {
        nodes.set(c.id, {
          id: c.id,
          label: c.label,
          type: c.type,
          desc: c.desc,
          source: c.source,
          license: c.license,
          commercial: true
        });
      }
    }
    if (nodes.size >= 60) break;
  }
  return { found: true, matched: matched.map((m) => m.label), nodes: [...nodes.values()] };
}
async function chartSubgraph(ctx, chart) {
  const db = dbOf(ctx);
  const labels = /* @__PURE__ */ new Set();
  const placementLabels = /* @__PURE__ */ new Set();
  chart.palaces.forEach((p) => {
    labels.add(p.name);
    [...p.majorStars, ...p.minorStars].forEach((s) => labels.add(s.name));
    (p.adjectiveStars || []).forEach((n) => labels.add(n));
    p.majorStars.forEach((s) => placementLabels.add(`${s.name}\u5728${p.name}`));
  });
  chart.sihua.forEach((s) => {
    labels.add(s.mutagen);
    labels.add(s.star);
    placementLabels.add(`${s.mutagen}\u5165${s.palace}`);
  });
  chart.patterns.forEach((p) => labels.add(p.name));
  if (chart.fiveElementsClass) labels.add(chart.fiveElementsClass);
  const wanted = [...labels, ...placementLabels];
  const ph = sql.join(wanted.map((w) => sql`${w}`), sql`, `);
  const nodeRows = await db.all(sql`
    SELECT * FROM graph_nodes WHERE label IN (${ph}) AND commercial = 1`);
  const nodes = nodeRows.map(rowToNode);
  const ids = new Set(nodes.map((n) => n.id));
  const attachRows = await db.all(sql`
    SELECT e.source_id AS duanyu_id, t.label AS label, t.type AS type
    FROM graph_edges e
    JOIN graph_nodes d ON d.id = e.source_id
    JOIN graph_nodes t ON t.id = e.target_id
    WHERE d.type = 'duanyu' AND e.relation = '断语依据'`);
  const byDuanyu = /* @__PURE__ */ new Map();
  for (const r of attachRows) {
    const arr = byDuanyu.get(r.duanyu_id) ?? [];
    arr.push(r);
    byDuanyu.set(r.duanyu_id, arr);
  }
  const labelSet = new Set(wanted);
  const duanyuIds = [...byDuanyu.entries()].filter(([, atts]) => {
    const hit = atts.filter((a) => labelSet.has(a.label));
    const specific = hit.filter((a) => a.type !== "palace").length;
    return specific >= 1 || hit.length >= 2;
  }).map(([id]) => id);
  const duanyuRows = duanyuIds.length ? await db.all(sql`
        SELECT * FROM graph_nodes
        WHERE id IN (${sql.join(duanyuIds.map((id) => sql`${id}`), sql`, `)})`) : [];
  duanyuRows.forEach((n) => ids.add(n.id));
  const allIds = [...ids];
  const phIds = sql.join(allIds.map((id) => sql`${id}`), sql`, `);
  const edgeRows = allIds.length ? await db.all(sql`
        SELECT COUNT(*) AS c FROM graph_edges
        WHERE source_id IN (${phIds}) AND target_id IN (${phIds})`) : [{ c: 0 }];
  const placements = nodes.filter((n) => n.type === "star_palace" || n.type === "sihua_palace").map((n) => ({ label: n.label, text: n.desc, source: n.source, license: n.license }));
  const keyPalaces = ["\u547D\u5BAB", "\u8D22\u5E1B\u5BAB", "\u5B98\u7984\u5BAB", "\u592B\u59BB\u5BAB"];
  const keyStars = new Set(chart.palaces.filter((p) => keyPalaces.includes(p.name)).flatMap((p) => p.majorStars.map((s) => s.name)));
  chart.sihua.forEach((s) => keyStars.add(s.star));
  const coreIds = nodes.filter((n) => n.type === "major_star" && keyStars.has(n.label) || n.type === "pattern").map((n) => n.id);
  async function extra(type, lim) {
    if (!coreIds.length) return { total: 0, items: [] };
    const phx = sql.join(coreIds.map((id) => sql`${id}`), sql`, `);
    const totalRows = await db.all(sql`
      SELECT COUNT(DISTINCT e.source_id) AS c
      FROM graph_edges e JOIN graph_nodes d ON d.id = e.source_id
      WHERE d.type = ${type} AND d.commercial = 1 AND e.target_id IN (${phx})`);
    const itemRows = await db.all(sql`
      SELECT DISTINCT d.* FROM graph_edges e JOIN graph_nodes d ON d.id = e.source_id
      WHERE d.type = ${type} AND d.commercial = 1 AND e.target_id IN (${phx})
      LIMIT ${lim}`);
    return {
      total: totalRows[0]?.c ?? 0,
      items: itemRows.map((n) => ({ label: n.label, text: n.desc, source: n.source, license: n.license }))
    };
  }
  const ancient = await extra("ancient_text", 30);
  const classNotes = await extra("class_note", 30);
  return {
    placements,
    duanyu: duanyuRows.map((n) => ({ text: n.desc, source: n.source, license: n.license })),
    ancient,
    classNotes,
    nodeCount: ids.size,
    edgeCount: edgeRows[0]?.c ?? 0
  };
}
async function graphStats(ctx) {
  const db = dbOf(ctx);
  const [nodeRows, edgeRows, typeRows, metaRows] = await Promise.all([
    db.all(sql`SELECT COUNT(*) AS c FROM graph_nodes`),
    db.all(sql`SELECT COUNT(*) AS c FROM graph_edges`),
    db.all(sql`
      SELECT type, COUNT(*) AS c FROM graph_nodes GROUP BY type`),
    db.select().from(null)
  ]);
  return {
    nodeCount: nodeRows[0]?.c ?? 0,
    edgeCount: edgeRows[0]?.c ?? 0,
    byType: Object.fromEntries(typeRows.map((r) => [r.type, r.c])),
    meta: Object.fromEntries(metaRows.map((r) => [r.key, r.value]))
  };
}
async function attachedEvidence(ctx, coreIds, type, lim) {
  const db = dbOf(ctx);
  if (!coreIds.length) return { total: 0, items: [] };
  const phx = sql.join(coreIds.map((id) => sql`${id}`), sql`, `);
  const [totalRows, itemRows] = await Promise.all([
    db.all(sql`
      SELECT COUNT(DISTINCT e.source_id) AS c
      FROM graph_edges e JOIN graph_nodes d ON d.id = e.source_id
      WHERE d.type = ${type} AND d.commercial = 1 AND e.target_id IN (${phx})`),
    db.all(sql`
      SELECT DISTINCT d.* FROM graph_edges e JOIN graph_nodes d ON d.id = e.source_id
      WHERE d.type = ${type} AND d.commercial = 1 AND e.target_id IN (${phx})
      LIMIT ${lim}`)
  ]);
  return {
    total: totalRows[0]?.c ?? 0,
    items: itemRows.map((n) => ({ label: n.label, text: n.desc, source: n.source, license: n.license }))
  };
}
const starLine = (s) => s.name + (s.brightness ? `(${s.brightness})` : "") + (s.mutagen ? `\u5316${s.mutagen}` : "");
async function palaceReasoning(ctx, chart, palaceName) {
  const p = chart.palaces.find((x) => x.name === palaceName);
  const empty = { total: 0, items: [] };
  if (!p) {
    return {
      found: false,
      title: palaceName,
      facts: [],
      steps: [`\u547D\u76D8\u4E2D\u65E0\u300C${palaceName}\u300D`],
      conclusion: "\u4F9D\u636E\u4E0D\u8DB3\uFF1A\u547D\u76D8\u4E2D\u6CA1\u6709\u8FD9\u4E2A\u5BAB\u4F4D\u3002",
      citations: [],
      nodes: [],
      connections: [],
      path: [],
      ancient: empty,
      classNotes: empty
    };
  }
  const facts = [
    `${p.name}\uFF08${p.stemBranch}\uFF09${p.isBodyPalace ? "\uFF0C\u8EAB\u5BAB\u6240\u5728" : ""}\uFF1A\u4E3B\u661F ${p.majorStars.map(starLine).join("\u3001") || "\u65E0\uFF08\u501F\u5BF9\u5BAB\u8BBA\uFF09"}${p.minorStars.length ? `\uFF1B\u8F85\u715E ${p.minorStars.map((s) => s.name).join("\u3001")}` : ""}${p.decadal ? `\uFF1B\u5927\u9650 ${p.decadal.range[0]}\u2013${p.decadal.range[1]} \u5C81` : ""}\u3002`,
    ...chart.sihua.filter((s) => s.palace === p.name).map((s) => `\u751F\u5E74\u56DB\u5316\uFF1A${s.star}${s.mutagen}\u5165${p.name}\u3002`)
  ];
  const steps = [`\u547D\u76D8\u4E8B\u5B9E\u5B9A\u4F4D\uFF1A${p.name}\u4E3B\u661F ${p.majorStars.map((s) => s.name).join("\u3001") || "\u65E0"}`];
  const citations = [];
  const nodes = [];
  const palaceNode = await getNode(ctx, p.name);
  if (palaceNode) {
    nodes.push(palaceNode);
    citations.push({ label: palaceNode.label, text: palaceNode.desc, source: palaceNode.source, license: palaceNode.license });
    steps.push(`\u56FE\u8C31\u8282\u70B9\u547D\u4E2D\uFF1A\u300C${palaceNode.label}\u300D\uFF08${palaceNode.type}\uFF09`);
  }
  for (const s of p.majorStars) {
    const placement = await getNode(ctx, `${s.name}\u5728${p.name}`);
    if (placement) {
      nodes.push(placement);
      citations.push({ label: placement.label, text: placement.desc, source: placement.source, license: placement.license });
      steps.push(`\u843D\u5BAB\u65AD\u8BED\u547D\u4E2D\uFF1A\u300C${placement.label}\u300D`);
    }
    const star = await getNode(ctx, s.name);
    if (star) nodes.push(star);
    if (s.mutagen) {
      const sp = await getNode(ctx, `${s.mutagen}\u5165${p.name}`);
      if (sp) {
        nodes.push(sp);
        citations.push({ label: sp.label, text: sp.desc, source: sp.source, license: sp.license });
        steps.push(`\u56DB\u5316\u843D\u5BAB\u547D\u4E2D\uFF1A\u300C${sp.label}\u300D`);
      }
    }
  }
  const rawConns = palaceNode ? (await directNeighbors(ctx, palaceNode.id)).filter((c) => c.relation === "\u5BF9\u5BAB" || c.relation === "\u4E09\u65B9") : [];
  const seenConn = /* @__PURE__ */ new Set();
  const connections = rawConns.filter((c) => {
    const key = `${c.relation}|${c.label}`;
    if (seenConn.has(key)) return false;
    seenConn.add(key);
    return true;
  });
  if (connections.length) {
    steps.push(`\u6CBF\u8FB9\u904D\u5386\u4E09\u65B9\u56DB\u6B63\uFF1A${connections.map((c) => `${c.relation}\u2192${c.label}`).join("\uFF1B")}`);
  }
  const coreIds = nodes.filter((n) => n.type === "major_star").map((n) => n.id);
  const [ancient, classNotes] = await Promise.all([
    attachedEvidence(ctx, coreIds, "ancient_text", 10),
    attachedEvidence(ctx, coreIds, "class_note", 10)
  ]);
  steps.push(`\u53E4\u7C4D\u6302\u8F7D\u547D\u4E2D ${ancient.total} \u6BB5\u3001\u8BFE\u5802\u7B14\u8BB0\u6302\u8F7D\u547D\u4E2D ${classNotes.total} \u6761\uFF08\u5404\u53D6\u524D 10\uFF09`);
  const conclusion = citations.length > 1 ? citations.slice(1).map((c) => c.text).join(" ") : palaceNode ? `${palaceNode.desc}\u672C\u5BAB\u65E0\u4E3B\u661F\uFF0C\u4F20\u7EDF\u4E0A\u501F\u5BF9\u5BAB\u661F\u66DC\u540C\u770B\uFF1B\u56FE\u8C31\u4E2D\u6682\u65E0\u66F4\u5177\u4F53\u7684\u843D\u5BAB\u65AD\u8BED\u3002` : "\u4F9D\u636E\u4E0D\u8DB3\uFF1A\u56FE\u8C31\u4E2D\u672A\u547D\u4E2D\u8BE5\u5BAB\u65AD\u8BED\uFF0C\u4E0D\u7F16\u9020\u3002";
  return {
    found: citations.length > 0,
    title: `${p.name}\u8BB2\u89E3`,
    facts,
    steps,
    conclusion,
    citations,
    nodes,
    connections,
    path: [],
    ancient,
    classNotes
  };
}
function detectTimeIntent(question) {
  const daily = [
    [/后天/, 2, "\u540E\u5929"],
    [/明天|明日/, 1, "\u660E\u65E5"],
    [/前天/, -2, "\u524D\u5929"],
    [/昨天|昨日/, -1, "\u6628\u65E5"],
    [/今天|今日|今儿|今晚|今早|今晨|每日|流日|当天/, 0, "\u4ECA\u65E5"]
  ];
  for (const [re, offset, label] of daily) {
    if (re.test(question)) return { layer: "daily", offset, label };
  }
  if (/下周|下个星期/.test(question)) return { layer: "weekly", offset: 1, label: "\u4E0B\u5468" };
  if (/上周|上个星期/.test(question)) return { layer: "weekly", offset: -1, label: "\u4E0A\u5468" };
  if (/本周|这周|这一周|这个星期|周末/.test(question)) return { layer: "weekly", offset: 0, label: "\u672C\u5468" };
  if (/下个月|下月/.test(question)) return { layer: "monthly", offset: 1, label: "\u4E0B\u6708" };
  if (/上个月|上月/.test(question)) return { layer: "monthly", offset: -1, label: "\u4E0A\u6708" };
  if (/本月|这个月|当月|流月/.test(question)) return { layer: "monthly", offset: 0, label: "\u672C\u6708" };
  if (/明年|来年/.test(question)) return { layer: "yearly", offset: 1, label: "\u660E\u5E74" };
  if (/去年/.test(question)) return { layer: "yearly", offset: -1, label: "\u53BB\u5E74" };
  if (/今年|本年|流年/.test(question)) return { layer: "yearly", offset: 0, label: "\u4ECA\u5E74" };
  return null;
}
const PALACE_THEME = {
  "\u547D\u5BAB": "\u81EA\u8EAB\u72B6\u6001",
  "\u5144\u5F1F\u5BAB": "\u624B\u8DB3\u5408\u4F19",
  "\u592B\u59BB\u5BAB": "\u611F\u60C5\u5A5A\u59FB",
  "\u5B50\u5973\u5BAB": "\u5B50\u5973\u7F18\u5206",
  "\u8D22\u5E1B\u5BAB": "\u8D22\u8FD0",
  "\u75BE\u5384\u5BAB": "\u5065\u5EB7\u4F53\u8D28",
  "\u8FC1\u79FB\u5BAB": "\u5916\u51FA\u53D1\u5C55",
  "\u4EC6\u5F79\u5BAB": "\u4EBA\u9645\u56E2\u961F",
  "\u5B98\u7984\u5BAB": "\u4E8B\u4E1A",
  "\u7530\u5B85\u5BAB": "\u5BB6\u5EAD\u8D44\u4EA7",
  "\u798F\u5FB7\u5BAB": "\u7CBE\u795E\u4EAB\u53D7",
  "\u7236\u6BCD\u5BAB": "\u957F\u8F88\u6587\u4E66"
};
const BRANCHES = ["\u5B50", "\u4E11", "\u5BC5", "\u536F", "\u8FB0", "\u5DF3", "\u5348", "\u672A", "\u7533", "\u9149", "\u620C", "\u4EA5"];
function palaceRelations(chart, name) {
  const p = chart.palaces.find((x) => x.name === name);
  if (!p) return { opposite: "", trines: [] };
  const idx = BRANCHES.indexOf(p.branch);
  const at = (off) => chart.palaces.find((x) => x.branch === BRANCHES[(idx + off + 12) % 12])?.name ?? "";
  return { opposite: at(6), trines: [at(4), at(8)].filter(Boolean) };
}
const pad2 = (n) => String(n).padStart(2, "0");
const fmtDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
async function periodReasoning(ctx, chart, intent, today) {
  const base = today ? /* @__PURE__ */ new Date(`${today}T12:00:00`) : /* @__PURE__ */ new Date();
  const target = new Date(base);
  if (intent.layer === "daily") target.setDate(target.getDate() + intent.offset);
  if (intent.layer === "weekly") target.setDate(target.getDate() + intent.offset * 7);
  if (intent.layer === "monthly" && intent.offset !== 0) {
    target.setDate(1);
    target.setMonth(target.getMonth() + intent.offset);
    target.setDate(15);
  }
  if (intent.layer === "yearly" && intent.offset !== 0) {
    target.setFullYear(target.getFullYear() + intent.offset, 5, 15);
  }
  const dateStr = fmtDate(target);
  const input = {
    date: chart.input.date,
    time: chart.input.time,
    gender: chart.input.gender,
    city: chart.input.city ?? void 0
  };
  const period = periodFortune(input, dateStr);
  const layerName = intent.layer === "monthly" ? "\u6D41\u6708" : intent.layer === "yearly" ? "\u6D41\u5E74" : "\u6D41\u65E5";
  const main = intent.layer === "monthly" ? period.monthly : intent.layer === "yearly" ? period.yearly : period.daily;
  const title = intent.layer === "daily" && intent.offset === 0 ? "\u4ECA\u65E5\u8FD0\u52BF" : `${intent.label}\u8FD0\u52BF`;
  const steps = [
    `\u610F\u56FE\u8BC6\u522B\uFF1A\u95EE\u9898\u542B\u65F6\u95F4\u8BCD\u300C${intent.label}\u300D\u2192 \u6309${layerName}\u8FD0\u52BF\u5206\u6790\uFF08\u4E0D\u8D70\u901A\u7528\u5173\u952E\u8BCD\u68C0\u7D22\uFF09`
  ];
  const empty = { total: 0, items: [] };
  if (!main || !main.palace) {
    return {
      found: false,
      title,
      facts: [],
      steps,
      conclusion: `${intent.label}\u7684${layerName}\u8FD0\u9650\u63A8\u7B97\u4E0D\u53EF\u7528\uFF0C\u4F9D\u636E\u4E0D\u8DB3\uFF0C\u6211\u4E0D\u7F16\u9020\u3002`,
      citations: [],
      nodes: [],
      connections: [],
      path: [],
      ancient: empty,
      classNotes: empty
    };
  }
  steps.push(
    `\u786E\u5B9A\u6027\u8BA1\u7B97\uFF1A${dateStr} ${layerName}\u5E72\u652F${main.stemBranch}\uFF0C${layerName}\u547D\u5BAB\u843D\u5165\u672C\u547D${main.palace}\uFF0C${layerName}\u56DB\u5316 ${main.mutagen.map((m) => `${m.star}\u5316${m.mutagen}\u5165${m.palace}`).join("\uFF1B")}`
  );
  const palaceOf2 = (name) => chart.palaces.find((p) => p.name === name);
  const majorLine = (name) => palaceOf2(name)?.majorStars.map(starLine).join("\u3001") || "\u65E0\u4E3B\u661F\uFF08\u501F\u5BF9\u5BAB\u8BBA\uFF09";
  const rel = palaceRelations(chart, main.palace);
  const facts = [
    `${intent.label}\uFF08${dateStr}\uFF09${layerName}\u5E72\u652F${main.stemBranch}\uFF0C${layerName}\u547D\u5BAB\u843D\u5165\u672C\u547D${main.palace}\uFF08${PALACE_THEME[main.palace] ?? ""}\uFF0C\u4E3B\u661F${majorLine(main.palace)}\uFF09\uFF0C\u4E09\u65B9\u56DB\u6B63\u4F1A\u7167${[...rel.trines, rel.opposite].filter(Boolean).join("\u3001")}\u3002`
  ];
  const backgrounds = [
    ["\u5927\u9650", period.decadal],
    ["\u6D41\u5E74", period.yearly],
    ["\u6D41\u6708", period.monthly],
    ["\u6D41\u65E5", period.daily]
  ];
  const bgLines = backgrounds.filter(([name, l]) => l && name !== layerName).map(([name, l]) => `${name}${l.stemBranch}\uFF08\u547D\u5BAB\u843D\u672C\u547D${l.palace}\uFF09`);
  if (bgLines.length) facts.push(`\u65F6\u95F4\u5C42\u80CC\u666F\uFF1A${bgLines.join("\uFF1B")}\uFF0C${layerName}\u5728\u5176\u80CC\u666F\u4E0B\u770B\u3002`);
  for (const m of main.mutagen) {
    const opp = palaceRelations(chart, m.palace).opposite;
    let line = `${layerName}\u56DB\u5316\uFF1A${m.star}\u5316${m.mutagen}\u5165\u672C\u547D${m.palace}\uFF08${PALACE_THEME[m.palace] ?? ""}\uFF0C\u8BE5\u5BAB\u4E3B\u661F${majorLine(m.palace)}\uFF09\uFF0C\u51B2\u5BF9\u5BAB${opp}\u3002`;
    const natalSameStar = chart.sihua.find((s) => s.star === m.star);
    if (natalSameStar) {
      line += `\u4E0E\u751F\u5E74${natalSameStar.star}${natalSameStar.mutagen}\uFF08\u5165${natalSameStar.palace}\uFF09\u540C\u661F\u53E0\u52A0\uFF0C\u8BE5\u661F${intent.label}\u88AB\u518D\u6B21\u89E6\u53D1\u3002`;
    }
    const natalSamePalace = chart.sihua.filter(
      (s) => s.palace === m.palace && s.star !== m.star
    );
    for (const s of natalSamePalace) {
      line += `\u4E0E\u751F\u5E74${s.star}${s.mutagen}\u540C\u843D${m.palace}${m.mutagen === "\u5FCC" !== (s.mutagen === "\u5316\u5FCC") ? "\uFF0C\u7984\u5FCC\u540C\u5BAB\u3001\u5409\u51F6\u4EA4\u6218" : "\uFF0C\u540C\u5BAB\u53E0\u52A0"}\u3002`;
    }
    for (const [name, l] of backgrounds) {
      if (!l || name === layerName) continue;
      const hit = l.mutagen.find((x) => x.star === m.star);
      if (hit) line += `\u4E0E${name}${hit.star}\u5316${hit.mutagen}\u540C\u661F\u53E0\u52A0\u3002`;
    }
    facts.push(line);
  }
  const ming = palaceOf2("\u547D\u5BAB");
  if (ming) {
    facts.push(`\u672C\u547D\u547D\u5BAB\u4E3B\u661F${ming.majorStars.map(starLine).join("\u3001") || "\u65E0\uFF08\u501F\u5BF9\u5BAB\uFF09"}\uFF0C\u751F\u5E74\u56DB\u5316\uFF1A${chart.sihua.map((s) => `${s.star}${s.mutagen}\u5165${s.palace}`).join("\uFF1B")}\u3002`);
  }
  if (intent.layer === "weekly") {
    const monday = new Date(target);
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    const weekNames = ["\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D", "\u5468\u65E5"];
    const lines = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(d.getDate() + i);
      const day = periodFortune(input, fmtDate(d)).daily;
      if (!day) continue;
      const lu2 = day.mutagen.find((m) => m.mutagen === "\u7984");
      const ji2 = day.mutagen.find((m) => m.mutagen === "\u5FCC");
      lines.push(`${weekNames[i]}${fmtDate(d).slice(5)}\u6D41\u65E5${day.stemBranch}\u547D\u5BAB\u843D${day.palace}${lu2 ? `\u3001${lu2.star}\u5316\u7984\u5165${lu2.palace}` : ""}${ji2 ? `\u3001${ji2.star}\u5316\u5FCC\u5165${ji2.palace}` : ""}`);
    }
    if (lines.length) facts.push(`${intent.label}\u9010\u65E5\u6D41\u65E5\uFF1A${lines.join("\uFF1B")}\u3002`);
    steps.push("\u672C\u5468\u9010\u65E5\u63A8\u7B97\u6D41\u65E5\u5E72\u652F\u4E0E\u5316\u7984/\u5316\u5FCC\u843D\u5BAB\uFF08\u5468\u4E00\u81F3\u5468\u65E5\uFF09");
  }
  const citations = [];
  const nodes = [];
  const addNode = async (label, citationLabel) => {
    const node = await getNode(ctx, label);
    if (!node) return null;
    if (!nodes.some((n) => n.id === node.id)) nodes.push(node);
    const cl = citationLabel ?? node.label;
    if (!citations.some((c) => c.label === cl)) {
      citations.push({ label: cl, text: node.desc, source: node.source, license: node.license });
    }
    return node;
  };
  await addNode(layerName);
  for (const m of main.mutagen) {
    const node = await addNode(
      `\u5316${m.mutagen}\u5165${m.palace}`,
      `${m.star}\u5316${m.mutagen}\u5165${m.palace}\uFF08${layerName}\uFF09`
    );
    if (node) steps.push(`\u5B9E\u4F53\u68C0\u7D22\u547D\u4E2D\uFF1A\u300C${node.label}\u300D\u56DB\u5316\u843D\u5BAB\u65AD\u8BED`);
    const star = await getNode(ctx, m.star);
    if (star && !nodes.some((n) => n.id === star.id)) nodes.push(star);
  }
  const mainPalaceNode = await addNode(main.palace);
  for (const s of palaceOf2(main.palace)?.majorStars ?? []) {
    await addNode(`${s.name}\u5728${main.palace}`);
    const star = await getNode(ctx, s.name);
    if (star && !nodes.some((n) => n.id === star.id)) nodes.push(star);
  }
  if (main.palace !== "\u547D\u5BAB") {
    for (const s of ming?.majorStars ?? []) await addNode(`${s.name}\u5728\u547D\u5BAB`);
  }
  const rawConns = mainPalaceNode ? (await directNeighbors(ctx, mainPalaceNode.id)).filter((c) => c.relation === "\u5BF9\u5BAB" || c.relation === "\u4E09\u65B9") : [];
  const seenConn = /* @__PURE__ */ new Set();
  const connections = rawConns.filter((c) => {
    const key = `${c.relation}|${c.label}`;
    if (seenConn.has(key)) return false;
    seenConn.add(key);
    return true;
  });
  if (connections.length) {
    steps.push(`\u6CBF\u8FB9\u904D\u5386${layerName}\u547D\u5BAB\u4E09\u65B9\u56DB\u6B63\uFF1A${connections.map((c) => `${c.relation}\u2192${c.label}`).join("\uFF1B")}`);
  }
  const coreIds = nodes.filter((n) => n.type === "major_star").map((n) => n.id);
  const [ancient, classNotes] = await Promise.all([
    attachedEvidence(ctx, coreIds, "ancient_text", 10),
    attachedEvidence(ctx, coreIds, "class_note", 10)
  ]);
  steps.push(
    `\u5B9E\u4F53\u68C0\u7D22\u6C47\u603B\uFF1A\u65AD\u8BED ${citations.length} \u6761\u3001\u53E4\u7C4D\u6302\u8F7D ${ancient.total} \u6BB5\u3001\u8BFE\u5802\u7B14\u8BB0\u6302\u8F7D ${classNotes.total} \u6761\uFF08\u5404\u53D6\u524D 10\uFF09`
  );
  const byMutagen = (m) => main.mutagen.find((x) => x.mutagen === m);
  const lu = byMutagen("\u7984"), quan = byMutagen("\u6743"), ke = byMutagen("\u79D1"), ji = byMutagen("\u5FCC");
  const yiParts = [lu, ke, quan].filter(Boolean).map((m) => `${m.star}\u5316${m.mutagen}\u5165${m.palace}\uFF08${PALACE_THEME[m.palace] ?? ""}\uFF09`);
  const conclusion = [
    `${intent.label}${layerName}${main.stemBranch}\uFF0C${layerName}\u547D\u5BAB\u843D\u672C\u547D${main.palace}\uFF08${PALACE_THEME[main.palace] ?? ""}\uFF09\uFF0C${intent.label}\u7684\u89E6\u53D1\u70B9\u4E3B\u8981\u5728\u8FD9\u91CC\u3002`,
    yiParts.length ? `\u5B9C\uFF1A${yiParts.join("\uFF1B")}\u2014\u2014\u987A\u52BF\u63A8\u8FDB\u8FD9\u4E9B\u9886\u57DF\u7684\u4E8B\u3002` : "",
    ji ? `\u614E\uFF1A${ji.star}\u5316\u5FCC\u5165${ji.palace}\uFF08${PALACE_THEME[ji.palace] ?? ""}\uFF09\uFF0C\u51B2\u5BF9\u5BAB${palaceRelations(chart, ji.palace).opposite}\uFF0C\u8BE5\u9886\u57DF\u5B9C\u7559\u4F59\u5730\u3001\u5FCC\u786C\u78B0\u786C\u4E0E\u94BB\u725B\u89D2\u5C16\u3002` : "",
    "\u4EE5\u4E0A\u4E3A\u6D41\u65E5\u89E6\u53D1\u7684\u503E\u5411\u53C2\u8003\uFF0C\u4E0D\u9884\u6D4B\u5177\u4F53\u4E8B\u4EF6\uFF1B\u5C55\u5F00\u4F9D\u636E\u53EF\u6838\u5BF9\u56FE\u8C31\u539F\u6587\u3002"
  ].filter(Boolean).join("\n\n");
  return {
    found: citations.length > 0,
    title,
    facts,
    steps,
    conclusion,
    citations,
    nodes: nodes.slice(0, 40),
    connections,
    path: [],
    ancient,
    classNotes
  };
}
function timingFacts(scan) {
  const byYear = new Map(scan.years.map((y) => [y.year, y]));
  const fmt = (year) => {
    const y = byYear.get(year);
    return y ? `${year}\u5E74\uFF08${y.score}\u5206\xB7${y.grade}\uFF09` : `${year}\u5E74`;
  };
  return [
    `\u6D41\u5E74\u9010\u5E74\u626B\u63CF\uFF08${scan.startYear}\u2013${scan.endYear}\uFF0C\u4EE5${scan.palace}\u4E09\u65B9\u56DB\u6B63\u4E3A\u9776\uFF0C\u53C2\u8003\u5206\u57FA\u51C650\uFF09\uFF1A`,
    ...scan.years.map((y) => `${y.year}\u5E74${y.stemBranch}\uFF08\u865A\u5C81${y.age}\uFF09\u6D41\u5E74\u547D\u843D${y.yearlyMingPalace || "\u2014"}${y.decadalPalace ? `\u3001\u5927\u9650\u884C${y.decadalPalace}` : ""}\uFF0C\u6D41\u5E74\u56DB\u5316 ${y.mutagen.map((m) => `${m.star}\u5316${m.mutagen}\u5165${m.palace}`).join("\u3001")}\uFF1B\u53C2\u8003\u5206${y.score}\xB7${y.grade}\uFF08\u7B2C${y.rank}\u540D\uFF09${y.reasons.length ? `\uFF0C\u4E3B\u8981\u4FE1\u53F7\uFF1A${y.reasons.join("\uFF1B")}` : "\uFF0C\u4E3B\u9898\u5BAB\u4E09\u65B9\u56DB\u6B63\u65E0\u660E\u663E\u89E6\u53D1"}`),
    `\u6392\u5E8F\u7ED3\u8BBA\uFF1A\u4F18\u9009\u7A97\u53E3 ${scan.bestYears.map(fmt).join("\u3001")}\uFF1B\u76F8\u5BF9\u8C28\u614E ${scan.cautiousYears.map(fmt).join("\u3001")}\u3002\u5E74\u4EFD\u4E0E\u5206\u6570\u53EA\u80FD\u5F15\u7528\u4EE5\u4E0A\u626B\u63CF\u7ED3\u679C\uFF0C\u4E0D\u5F97\u81EA\u521B\u5E74\u4EFD\u6216\u5206\u6570\u3002`
  ];
}
async function timingReasoning(ctx, chart, topic, today) {
  const startYear = today ? Number.parseInt(today.slice(0, 4), 10) || (/* @__PURE__ */ new Date()).getFullYear() : (/* @__PURE__ */ new Date()).getFullYear();
  const scan = scanTiming(chart, topic, startYear, 10);
  const palaceOf2 = (name) => chart.palaces.find((p) => p.name === name);
  const majorLine = (name) => palaceOf2(name)?.majorStars.map(starLine).join("\u3001") || "\u65E0\u4E3B\u661F\uFF08\u501F\u5BF9\u5BAB\u8BBA\uFF09";
  const rel = trineOf(chart, topic.palace);
  const steps = [
    `\u610F\u56FE\u8BC6\u522B\uFF1A\u65F6\u673A\u7C7B\u95EE\u9898 \u2192 \u4E13\u9898\u300C${topic.label}\u300D\u8DEF\u7531\u5230${topic.palace}\uFF08\u8F85\u770B${topic.related.join("\u3001")}\uFF09\uFF0C\u505A\u672A\u6765 10 \u5E74\u9010\u5E74\u626B\u63CF\uFF0C\u4E0D\u53EA\u7B54\u5F53\u524D\u4E00\u5E74`,
    `\u9010\u5E74\u626B\u63CF\uFF1A${scan.method}`
  ];
  const facts = [];
  const natalIn = chart.sihua.filter((s) => s.palace === topic.palace);
  facts.push(
    `\u672C\u547D\u5C42\uFF1A${topic.palace}\u4E3B\u661F${majorLine(topic.palace)}${palaceOf2(topic.palace)?.minorStars.length ? `\uFF0C\u8F85\u715E${palaceOf2(topic.palace).minorStars.map((s) => s.name).join("\u3001")}` : ""}\uFF1B\u4E09\u65B9\u56DB\u6B63\u4F1A\u7167${[...rel.trines, rel.opposite].filter(Boolean).map((n) => `${n}\uFF08${majorLine(n)}\uFF09`).join("\u3001")}${natalIn.length ? `\uFF1B\u751F\u5E74${natalIn.map((s) => `${s.star}${s.mutagen}`).join("\u3001")}\u5165${topic.palace}` : `\uFF1B\u751F\u5E74\u56DB\u5316\u672A\u76F4\u63A5\u5165${topic.palace}\uFF08${chart.sihua.map((s) => `${s.star}${s.mutagen}\u5165${s.palace}`).join("\uFF1B")}\uFF09`}\u3002`
  );
  for (const name of topic.related) {
    const inPalace = chart.sihua.filter((s) => s.palace === name);
    facts.push(
      `\u8F85\u770B${name}\uFF08${PALACE_THEME[name] ?? ""}\uFF09\uFF1A\u4E3B\u661F${majorLine(name)}${inPalace.length ? `\uFF0C\u751F\u5E74${inPalace.map((s) => `${s.star}${s.mutagen}`).join("\u3001")}\u5165\u6B64\u5BAB` : ""}\u3002`
    );
  }
  const decadeLines = [];
  let prevDecade = "";
  for (const y of scan.years) {
    const key = `${y.decadalPalace}${y.decadalStemBranch}`;
    if (key && key !== prevDecade) {
      decadeLines.push(`${y.year}\u5E74\u8D77\u5927\u9650\u884C${y.decadalPalace}\uFF08${y.decadalStemBranch}\uFF09`);
      prevDecade = key;
    }
  }
  if (decadeLines.length)
    facts.push(`\u5927\u9650\u5C42\u80CC\u666F\uFF1A${decadeLines.join("\uFF1B")}\uFF0C\u6D41\u5E74\u5728\u6240\u5904\u5927\u9650\u80CC\u666F\u4E0B\u770B\u3002`);
  facts.push(...timingFacts(scan));
  const base = await palaceReasoning(ctx, chart, topic.palace);
  const citations = [...base.citations];
  const nodes = [...base.nodes];
  const addNode = async (label, citationLabel) => {
    const node = await getNode(ctx, label);
    if (!node) return;
    if (!nodes.some((n) => n.id === node.id)) nodes.push(node);
    const cl = citationLabel ?? node.label;
    if (!citations.some((c) => c.label === cl))
      citations.push({ label: cl, text: node.desc, source: node.source, license: node.license });
  };
  await addNode("\u6D41\u5E74");
  const sanfang = new Set([topic.palace, rel.opposite, ...rel.trines].filter(Boolean));
  for (const year of scan.bestYears.slice(0, 2)) {
    const y = scan.years.find((v) => v.year === year);
    for (const m of y?.mutagen ?? []) {
      if (!sanfang.has(m.palace)) continue;
      await addNode(
        `\u5316${m.mutagen}\u5165${m.palace}`,
        `${year}\u6D41\u5E74\xB7${m.star}\u5316${m.mutagen}\u5165${m.palace}`
      );
    }
  }
  steps.push(
    `${topic.palace}\u5B50\u56FE\u65AD\u8BED ${base.citations.length} \u6761\u3001\u4F18\u9009\u5E74\u4EFD\u56DB\u5316\u843D\u5BAB\u65AD\u8BED\u8865\u5165\uFF0C\u53E4\u7C4D\u6302\u8F7D ${base.ancient.total} \u6BB5\u3001\u8BFE\u5802\u7B14\u8BB0\u6302\u8F7D ${base.classNotes.total} \u6761`
  );
  const byYear = new Map(scan.years.map((y) => [y.year, y]));
  const best = scan.bestYears.map((year) => byYear.get(year)).filter(Boolean);
  const conclusion = [
    `\u672A\u6765 10 \u5E74\uFF08${scan.startYear}\u2013${scan.endYear}\uFF09\u9010\u5E74\u626B\u63CF${topic.label}\u65F6\u673A\uFF1A\u4F18\u9009\u7A97\u53E3 ${best.map((y) => `${y.year}\u5E74\uFF08${y.score}\u5206\xB7${y.grade}\uFF09`).join("\u3001")}\uFF1B\u76F8\u5BF9\u8C28\u614E ${scan.cautiousYears.join("\u3001")}\u5E74\u3002`,
    ...best.slice(0, 2).map((y) => `${y.year}\u5E74${y.stemBranch}\uFF1A\u6D41\u5E74\u547D\u843D${y.yearlyMingPalace}${y.reasons.length ? `\uFF0C${y.reasons.join("\uFF1B")}` : ""}\u3002`),
    `\u672C\u547D${topic.palace}\u4E3B\u661F${majorLine(topic.palace)}\uFF0C\u662F\u8FD9\u4EF6\u4E8B\u7684\u5E95\u5B50\uFF1B\u7A97\u53E3\u987A\u4E0D\u987A\u770B\u6D41\u5E74\u89E6\u53D1\u4E0E\u5927\u9650\u80CC\u666F\u53E0\u52A0\uFF0C\u5206\u6570\u53EA\u662F\u4F20\u7EDF\u89C6\u89D2\u7684\u503E\u5411\u6392\u5E8F\u3002`,
    topic.caution
  ].join("\n\n");
  return {
    found: citations.length > 0,
    title: `${topic.label}\u65F6\u673A \xB7 \u672A\u676510\u5E74\u626B\u63CF`,
    facts,
    steps,
    conclusion,
    citations,
    nodes: nodes.slice(0, 40),
    connections: base.connections,
    path: [],
    ancient: base.ancient,
    classNotes: base.classNotes,
    timing: scan
  };
}
const DOMAIN_TOPICS = [
  [/事业|工作|职场|升职|跳槽|创业|财运|赚钱|收入|投资|生意|老板|同事/, "career"],
  [/感情|婚姻|恋爱|桃花|对象|伴侣|结婚|夫妻|相亲/, "love"],
  [/健康|身体|睡眠|压力|情绪|养生/, "health"],
  [/大限|这十年|十年运/, "decadal"],
  [/格局|命格/, "pattern"]
];
const VAGUE_FORTUNE = /运势|运气|最近|近期|近来|这段时间|接下来|未来|怎么样|如何|好不好|顺利|命盘|命运|人生|发展|机会|风险|注意|建议|适合|贵人|家庭|学业|考试|性格|整体|综合/;
async function genericChartReasoning(ctx, chart, question) {
  const domain = DOMAIN_TOPICS.find(([re]) => re.test(question));
  if (!domain && !VAGUE_FORTUNE.test(question)) return null;
  const topic = domain ? domain[1] : /最近|近期|近来|接下来|未来|运势|运气/.test(question) ? "yearly" : "overview";
  const r = await topicReasoning(ctx, chart, topic);
  if (!r.found) return null;
  return {
    ...r,
    title: domain ? r.title : "\u7EFC\u5408\u5206\u6790",
    steps: [
      `\u610F\u56FE\u8BC6\u522B\uFF1A\u6CDB\u95EE\u9898\u672A\u5E26\u661F\u66DC\u5BAB\u4F4D\u540D \u2192 \u7ED3\u5408\u547D\u76D8\u5B9E\u4F53\uFF08${r.title}\u76F8\u5173\u5BAB\u4F4D+\u56DB\u5316\u843D\u70B9\uFF09\u68C0\u7D22\u5206\u6790`,
      ...r.steps
    ]
  };
}
async function askReasoning(ctx, question, chart, today) {
  const empty = { total: 0, items: [] };
  if (chart) {
    const timingTopic = detectTimingQuestion(question);
    if (timingTopic) return timingReasoning(ctx, chart, timingTopic, today);
    const intent = detectTimeIntent(question);
    if (intent) return periodReasoning(ctx, chart, intent, today);
  }
  const r = await queryGraph(ctx, question);
  if (!r.found) {
    if (chart) {
      const fallback = await genericChartReasoning(ctx, chart, question);
      if (fallback) return fallback;
    }
    return {
      found: false,
      title: "\u8FFD\u95EE",
      facts: [],
      steps: [`\u67E5\u56FE\uFF1A\u95EE\u9898\u300C${question}\u300D\u672A\u547D\u4E2D\u6838\u5FC3\u8282\u70B9\uFF0C\u5168\u6587\u68C0\u7D22\u4EA6\u65E0\u7ED3\u679C`],
      conclusion: chart ? "\u8FD9\u4E2A\u95EE\u9898\u548C\u547D\u76D8\u3001\u56FE\u8C31\u90FD\u5BF9\u4E0D\u4E0A\uFF0C\u4F9D\u636E\u4E0D\u8DB3\uFF0C\u6211\u4E0D\u7F16\u9020\u3002\u53EF\u4EE5\u95EE\u6211\u8FD0\u52BF\u3001\u4E8B\u4E1A\u3001\u611F\u60C5\uFF0C\u6216\u5E26\u4E0A\u661F\u66DC\u3001\u5BAB\u4F4D\u3001\u683C\u5C40\u540D\uFF0C\u5982\u300C\u4ECA\u5929\u8FD0\u52BF\u5982\u4F55\u300D\u300C\u5929\u673A\u5316\u7984\u662F\u4EC0\u4E48\u610F\u601D\u300D\u3002" : "\u56FE\u8C31\u4E2D\u6CA1\u6709\u76F8\u5173\u4F9D\u636E\uFF0C\u4F9D\u636E\u4E0D\u8DB3\uFF0C\u6211\u4E0D\u7F16\u9020\u3002\u53EF\u4EE5\u6362\u4E2A\u95EE\u6CD5\uFF0C\u5E26\u4E0A\u661F\u66DC\u3001\u5BAB\u4F4D\u6216\u683C\u5C40\u540D\uFF0C\u5982\u300C\u5929\u673A\u5316\u7984\u662F\u4EC0\u4E48\u610F\u601D\u300D\u300C\u673A\u6708\u540C\u6881\u683C\u5982\u4F55\u300D\u3002",
      citations: [],
      nodes: [],
      connections: [],
      path: [],
      ancient: empty,
      classNotes: empty
    };
  }
  const steps = [`\u67E5\u56FE\u547D\u4E2D\u8282\u70B9\uFF1A${r.matched.join("\u3001")}`];
  const matchedNodes = [];
  for (const label of r.matched.slice(0, 6)) {
    const n = await getNode(ctx, label);
    if (n && !matchedNodes.some((m) => m.id === n.id)) matchedNodes.push(n);
  }
  const facts = [];
  if (chart) {
    for (const n of matchedNodes) {
      if (n.type === "major_star" || n.type === "minor_star") {
        const palace = chart.palaces.find((p) => [...p.majorStars, ...p.minorStars].some((s) => s.name === n.label));
        if (palace) {
          const star = [...palace.majorStars, ...palace.minorStars].find((s) => s.name === n.label);
          facts.push(`\u672C\u76D8\u4E8B\u5B9E\uFF1A${star ? starLine(star) : n.label} \u5728${palace.name}\uFF08${palace.stemBranch}\uFF09\u3002`);
        }
      } else if (n.type === "palace") {
        const palace = chart.palaces.find((p) => p.name === n.label);
        if (palace) facts.push(`\u672C\u76D8\u4E8B\u5B9E\uFF1A${palace.name}\uFF08${palace.stemBranch}\uFF09\u4E3B\u661F ${palace.majorStars.map(starLine).join("\u3001") || "\u65E0"}\u3002`);
      } else if (n.type === "pattern") {
        const hit = chart.patterns.some((p) => p.name === n.label);
        facts.push(`\u672C\u76D8\u4E8B\u5B9E\uFF1A\u683C\u5C40\u300C${n.label}\u300D${hit ? "\u5DF2\u547D\u4E2D" : "\u672A\u547D\u4E2D"}\u3002`);
      }
    }
    if (facts.length) steps.push("\u5DF2\u628A\u547D\u4E2D\u8282\u70B9\u5B9A\u4F4D\u56DE\u672C\u547D\u76D8\uFF08\u89C1\u547D\u76D8\u4E8B\u5B9E\uFF09");
  }
  let path = [];
  if (matchedNodes.length >= 2 && matchedNodes[0] && matchedNodes[1]) {
    const pr = await pathBetween(ctx, matchedNodes[0].id, matchedNodes[1].id);
    if (pr.found) {
      path = pr.path;
      steps.push(`\u6CBF\u8FB9\u904D\u5386\u8DEF\u5F84\uFF1A${pr.path.map((s) => s.label).join(" \u2192 ")}\uFF08${pr.hops} \u8DF3\uFF09`);
    }
  }
  const connections = matchedNodes[0] ? (await directNeighbors(ctx, matchedNodes[0].id)).filter((c) => c.type !== "class_note").slice(0, 30) : [];
  if (connections.length) steps.push(`\u300C${matchedNodes[0]?.label}\u300D\u76F4\u63A5\u5173\u7CFB ${connections.length} \u6761\uFF08\u5DF2\u6309\u7C7B\u578B\u4F18\u5148\u7EA7\u622A\u53D6\uFF09`);
  const coreIds = matchedNodes.filter((n) => ["major_star", "pattern", "palace"].includes(n.type)).map((n) => n.id);
  const [ancient, classNotes] = await Promise.all([
    attachedEvidence(ctx, coreIds, "ancient_text", 10),
    attachedEvidence(ctx, coreIds, "class_note", 10)
  ]);
  steps.push(`\u53E4\u7C4D\u6302\u8F7D\u547D\u4E2D ${ancient.total} \u6BB5\u3001\u8BFE\u5802\u7B14\u8BB0\u6302\u8F7D\u547D\u4E2D ${classNotes.total} \u6761\uFF08\u5404\u53D6\u524D 10\uFF09`);
  const citations = matchedNodes.map((n) => ({
    label: n.label,
    text: n.desc,
    source: n.source,
    license: n.license
  }));
  const conclusion = matchedNodes.map((n) => `\u300C${n.label}\u300D${n.desc}`).join(" ");
  return {
    found: true,
    title: "\u8FFD\u95EE\u56DE\u7B54",
    facts,
    steps,
    conclusion,
    citations,
    nodes: r.nodes.slice(0, 40),
    connections,
    path,
    ancient,
    classNotes
  };
}
const TOPIC_META = {
  overview: { title: "\u547D\u76D8\u5206\u6790", palaces: ["\u547D\u5BAB", "\u798F\u5FB7\u5BAB", "\u8FC1\u79FB\u5BAB"] },
  yearly: { title: "\u6D41\u5E74\u5206\u6790", palaces: ["\u547D\u5BAB", "\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB"] },
  career: { title: "\u4E8B\u4E1A\u8D22\u8FD0", palaces: ["\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB", "\u7530\u5B85\u5BAB"], tip: "\u4E8B\u4E1A\u8D22\u8FD0\u4E3A\u4F20\u7EDF\u89C6\u89D2\u89E3\u8BFB\uFF0C\u4E0D\u6784\u6210\u6295\u8D44\u5EFA\u8BAE\u3002" },
  love: { title: "\u611F\u60C5\u5A5A\u59FB", palaces: ["\u592B\u59BB\u5BAB", "\u798F\u5FB7\u5BAB"], tip: "\u611F\u60C5\u5A5A\u59FB\u91CD\u5728\u73B0\u5B9E\u76F8\u5904\uFF0C\u547D\u76D8\u4EC5\u4F9B\u53C2\u8003\u3002" },
  health: { title: "\u5065\u5EB7\u63D0\u9192", palaces: ["\u75BE\u5384\u5BAB"], tip: "\u75BE\u5384\u5BAB\u4EC5\u4F5C\u4F53\u8D28\u503E\u5411\u7684\u4F20\u7EDF\u53C2\u8003\uFF0C\u4E0D\u80FD\u66FF\u4EE3\u533B\u5B66\u8BCA\u65AD\uFF1B\u5982\u6709\u4E0D\u9002\u8BF7\u5C31\u533B\u3002" },
  decadal: { title: "\u5927\u9650\u8FD0\u52BF", palaces: ["\u547D\u5BAB"] },
  pattern: { title: "\u683C\u5C40\u89E3\u8BFB", palaces: ["\u547D\u5BAB"] }
};
const MUTAGEN_ORDER = ["\u7984", "\u6743", "\u79D1", "\u5FCC"];
function locateStar(chart, star) {
  const p = chart.palaces.find((x) => [...x.majorStars, ...x.minorStars].some((s) => s.name === star));
  return p ? p.name : null;
}
async function topicReasoning(ctx, chart, topic) {
  const meta = TOPIC_META[topic];
  const facts = [];
  const steps = [`\u4E3B\u9898\u8DEF\u7531\uFF1A\u300C${meta.title}\u300D\u2192 \u67E5\u76F8\u5173\u5BAB\u4F4D\u5B50\u56FE\uFF08${meta.palaces.join("\u3001")}\uFF09`];
  const extraCitations = [];
  const extraNodes = [];
  let palaceNames = [...meta.palaces];
  const h = chart.horoscope && !("error" in chart.horoscope) ? chart.horoscope : null;
  if (topic === "overview") {
    facts.push(
      `\u519C\u5386 ${chart.lunarDate}\uFF0C${chart.chineseDate}\uFF0C${chart.trueSolar.hourName}\uFF08\u771F\u592A\u9633\u65F6\u6821\u6B63 ${chart.trueSolar.offsetMinutes} \u5206\u949F\uFF09\uFF0C${chart.fiveElementsClass}\uFF0C\u547D\u5BAB\u5728${chart.soulPalaceBranch}\u3001\u8EAB\u5BAB\u5728${chart.bodyPalaceBranch}\u3002`
    );
    if (chart.sihua.length) facts.push(`\u751F\u5E74\u56DB\u5316\uFF1A${chart.sihua.map((s) => `${s.star}${s.mutagen}\u5165${s.palace}`).join("\uFF1B")}\u3002`);
    facts.push(chart.patterns.length ? `\u683C\u5C40\u547D\u4E2D\uFF1A${chart.patterns.map((p) => p.name).join("\u3001")}\u3002` : "\u672A\u547D\u4E2D\u5DF2\u6536\u5F55\u7684\u683C\u5C40\u5224\u5B9A\u89C4\u5219\u3002");
  }
  if ((topic === "yearly" || topic === "decadal") && h) {
    const scope = topic === "yearly" ? h.yearly : h.decadal;
    const atYear = h.atDate.slice(0, 4);
    const label = topic === "yearly" ? `\u6D41\u5E74\uFF08${atYear} \u5E74\uFF09` : Number(atYear) === (/* @__PURE__ */ new Date()).getFullYear() ? "\u5F53\u524D\u5927\u9650" : `${atYear} \u5E74\u6240\u5904\u5927\u9650`;
    if (scope) {
      const mutagenLines = scope.mutagen.map((star, i) => {
        const m = MUTAGEN_ORDER[i] ?? "";
        const palace = locateStar(chart, star);
        return `${star}\u5316${m}${palace ? `\u5165\u672C\u547D${palace}` : ""}`;
      });
      facts.push(`${label}\u5E72\u652F ${scope.stemBranch}\uFF0C\u56DB\u5316\uFF1A${mutagenLines.join("\uFF1B")}\u3002`);
      steps.push(`\u8FD0\u9650\u56DB\u5316\u5B9A\u4F4D\u56DE\u672C\u547D\u76D8\uFF1A${mutagenLines.join("\uFF1B")}`);
      for (let i = 0; i < scope.mutagen.length; i++) {
        const star = scope.mutagen[i];
        const palace = locateStar(chart, star);
        if (!palace) continue;
        const node = await getNode(ctx, `${MUTAGEN_ORDER[i]}\u5165${palace}`);
        if (node) {
          extraNodes.push(node);
          extraCitations.push({ label: `${label}\xB7${star}\u5316${MUTAGEN_ORDER[i]}\u5165${palace}`, text: node.desc, source: node.source, license: node.license });
          steps.push(`\u56DB\u5316\u843D\u5BAB\u8282\u70B9\u547D\u4E2D\uFF1A\u300C${node.label}\u300D`);
        }
      }
    }
    if (topic === "decadal" && h.decadal) {
      const p = chart.palaces[h.decadal.index];
      if (p) {
        facts.push(`${label}\u884C\u81F3\u672C\u547D${p.name}\uFF08${p.stemBranch}\uFF09${p.decadal ? `\uFF0C${p.decadal.range[0]}\u2013${p.decadal.range[1]} \u5C81` : ""}\uFF0C\u4E3B\u661F ${p.majorStars.map(starLine).join("\u3001") || "\u65E0"}\u3002`);
        palaceNames = [.../* @__PURE__ */ new Set([p.name, "\u547D\u5BAB"])];
        steps.push(`\u5927\u9650\u5BAB\u5B9A\u4F4D\uFF1A\u672C\u547D${p.name}\uFF0C\u5408\u5E76\u8BE5\u5BAB\u4E0E\u547D\u5BAB\u5B50\u56FE`);
      }
    }
    if (topic === "yearly" && h.decadal) {
      facts.push(`\u6240\u5904\u5927\u9650\u5E72\u652F ${h.decadal.stemBranch}\uFF0C\u6D41\u5E74\u5728\u5176\u80CC\u666F\u4E0B\u770B\u3002`);
    }
  }
  if ((topic === "yearly" || topic === "decadal") && !h) {
    facts.push("\u8FD0\u9650\u8BA1\u7B97\u4E0D\u53EF\u7528\uFF0C\u672C\u8F6E\u53EA\u6309\u672C\u547D\u76F8\u5173\u5BAB\u4F4D\u89E3\u8BFB\u3002");
  }
  if (topic === "pattern") {
    if (chart.patterns.length) {
      facts.push(`\u672C\u76D8\u683C\u5C40\u547D\u4E2D\uFF1A${chart.patterns.map((p) => `${p.name}\uFF08${p.desc}\uFF09`).join("\uFF1B")}\u3002`);
      for (const p of chart.patterns) {
        const node = await getNode(ctx, p.name);
        if (node) {
          extraNodes.push(node);
          extraCitations.push({ label: node.label, text: node.desc, source: node.source, license: node.license });
          steps.push(`\u683C\u5C40\u8282\u70B9\u547D\u4E2D\uFF1A\u300C${node.label}\u300D`);
        } else {
          steps.push(`\u683C\u5C40\u300C${p.name}\u300D\u5728\u56FE\u8C31\u4E2D\u65E0\u5BF9\u5E94\u8282\u70B9\uFF0C\u4EC5\u4FDD\u7559\u5224\u5B9A\u8BF4\u660E`);
        }
      }
    } else {
      facts.push("\u672C\u76D8\u672A\u547D\u4E2D\u5DF2\u6536\u5F55\u7684\u683C\u5C40\u5224\u5B9A\u89C4\u5219\uFF08\u53EF\u6267\u884C\u7B80\u5316\u5224\u5B9A\uFF09\u3002");
    }
  }
  const parts = await Promise.all(
    palaceNames.map((name) => palaceReasoning(ctx, chart, name))
  );
  const dedupe = (items, key) => {
    const seen = /* @__PURE__ */ new Set();
    return items.filter((x) => {
      const k = key(x);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };
  const citations = dedupe([...extraCitations, ...parts.flatMap((r) => r.citations)], (c) => `${c.label}|${c.text}`);
  const nodes = dedupe([...extraNodes, ...parts.flatMap((r) => r.nodes)], (n) => n.id).slice(0, 40);
  const connections = dedupe(parts.flatMap((r) => r.connections), (c) => `${c.relation}|${c.id}`).slice(0, 30);
  const mergeEvidence = (pick) => ({
    total: parts.reduce((sum, r) => sum + pick(r).total, 0),
    items: dedupe(parts.flatMap((r) => pick(r).items), (c) => `${c.label}|${c.text}`).slice(0, 12)
  });
  const ancient = mergeEvidence((r) => r.ancient);
  const classNotes = mergeEvidence((r) => r.classNotes);
  steps.push(...parts.flatMap((r) => r.steps));
  steps.push(`\u5408\u5E76\u4F9D\u636E\uFF1A\u65AD\u8BED ${citations.length} \u6761\u3001\u53E4\u7C4D\u6302\u8F7D ${ancient.total} \u6BB5\u3001\u8BFE\u5802\u7B14\u8BB0\u6302\u8F7D ${classNotes.total} \u6761`);
  const paragraphs = [];
  if (topic === "pattern" && !chart.patterns.length) {
    paragraphs.push("\u8FD9\u5F20\u76D8\u6CA1\u6709\u547D\u4E2D\u5DF2\u6536\u5F55\u7684\u683C\u5C40\u3002\u683C\u5C40\u53EA\u662F\u547D\u76D8\u7684\u4E00\u79CD\u8BFB\u6CD5\uFF0C\u6CA1\u6709\u683C\u5C40\u4E0D\u7B49\u4E8E\u547D\u5DEE\u2014\u2014\u4E0B\u9762\u7ED3\u5408\u547D\u5BAB\u672C\u8EAB\u770B\u3002");
  }
  if (extraCitations.length && topic !== "pattern") {
    paragraphs.push(extraCitations.map((c) => c.label + "\uFF1A" + c.text).join("\n"));
  }
  if (topic === "pattern" && extraCitations.length) {
    paragraphs.push(extraCitations.map((c) => c.label + "\uFF1A" + c.text).join("\n"));
  }
  for (const r of parts) paragraphs.push(r.title.replace(/讲解$/, "") + "\uFF1A" + r.conclusion);
  if (meta.tip) paragraphs.push(`\u63D0\u793A\uFF1A${meta.tip}`);
  return {
    found: citations.length > 0,
    title: meta.title,
    facts: [...facts, ...parts.flatMap((r) => r.facts)],
    steps,
    conclusion: paragraphs.join("\n\n") || "\u4F9D\u636E\u4E0D\u8DB3\uFF1A\u56FE\u8C31\u4E2D\u672A\u547D\u4E2D\u76F8\u5173\u65AD\u8BED\uFF0C\u4E0D\u7F16\u9020\u3002",
    citations,
    nodes,
    connections,
    path: [],
    ancient,
    classNotes
  };
}
const HEMING_TITLES = {
  overview: "\u5408\u76D8\u5206\u6790",
  love: "\u5408\u76D8\u611F\u60C5",
  communication: "\u5408\u76D8\u6C9F\u901A",
  wealth: "\u5408\u76D8\u8D22\u8FD0\u751F\u6D3B",
  yearly: "\u5408\u76D8\u4ECA\u5E74\u76F8\u5904"
};
const palaceOf = (chart, name) => chart.palaces.find((p) => p.name === name);
const majorNames = (chart, name) => palaceOf(chart, name)?.majorStars.map((s) => s.name) ?? [];
async function hemingReasoning(ctx, a, b, focus) {
  const steps = [
    "\u5408\u76D8\u8DEF\u7531\uFF1A\u53CC\u5BAB\u8054\u53C2\u2014\u2014\u53CC\u65B9\u547D\u5BAB\u3001\u592B\u59BB\u5BAB\u3001\u798F\u5FB7\u5BAB\u5B50\u56FE + \u5408\u76D8\u77E5\u8BC6\u8282\u70B9"
  ];
  const facts = [];
  const describe = (label, chart) => {
    const ming = palaceOf(chart, "\u547D\u5BAB");
    const spouse = palaceOf(chart, "\u592B\u59BB\u5BAB");
    const fude = palaceOf(chart, "\u798F\u5FB7\u5BAB");
    facts.push(
      `${label}\uFF1A${chart.fiveElementsClass}\uFF0C\u547D\u5BAB\u4E3B\u661F ${ming?.majorStars.map(starLine).join("\u3001") || "\u65E0\uFF08\u501F\u5BF9\u5BAB\uFF09"}\uFF1B\u592B\u59BB\u5BAB\u4E3B\u661F ${spouse?.majorStars.map(starLine).join("\u3001") || "\u65E0\uFF08\u501F\u5BF9\u5BAB\uFF09"}\uFF1B\u798F\u5FB7\u5BAB\u4E3B\u661F ${fude?.majorStars.map(starLine).join("\u3001") || "\u65E0"}\uFF1B\u683C\u5C40 ${chart.patterns.map((p) => p.name).join("\u3001") || "\u672A\u547D\u4E2D\u663E\u6027\u683C\u5C40"}\u3002`
    );
  };
  describe("\u7532\u65B9", a);
  describe("\u4E59\u65B9", b);
  const cross = (from, to, fromLabel, toLabel) => {
    const spouseStars = majorNames(from, "\u592B\u59BB\u5BAB");
    const mingStars = majorNames(to, "\u547D\u5BAB");
    const hit = spouseStars.filter((s) => mingStars.includes(s));
    if (hit.length) {
      facts.push(`\u592B\u59BB\u5BAB\u4E92\u7167\uFF1A${fromLabel}\u592B\u59BB\u5BAB\u4E3B\u661F${hit.join("\u3001")}\u6B63\u662F${toLabel}\u547D\u5BAB\u4E3B\u661F\uFF0C\u661F\u6027\u5BF9\u5E94\u3002`);
      steps.push(`\u4E92\u7167\u547D\u4E2D\uFF1A${fromLabel}\u592B\u59BB\u5BAB \u2192 ${toLabel}\u547D\u5BAB\uFF08${hit.join("\u3001")}\uFF09`);
    } else {
      facts.push(`\u592B\u59BB\u5BAB\u4E92\u7167\uFF1A${fromLabel}\u592B\u59BB\u5BAB\u4E3B\u661F\uFF08${spouseStars.join("\u3001") || "\u65E0"}\uFF09\u4E0E${toLabel}\u547D\u5BAB\u4E3B\u661F\uFF08${mingStars.join("\u3001") || "\u65E0"}\uFF09\u65E0\u76F4\u63A5\u5BF9\u5E94\u3002`);
    }
    return hit.length > 0;
  };
  const hitAB = cross(a, b, "\u7532\u65B9", "\u4E59\u65B9");
  const hitBA = cross(b, a, "\u4E59\u65B9", "\u7532\u65B9");
  if (hitAB && hitBA) facts.push("\u53CC\u65B9\u592B\u59BB\u5BAB\u4E0E\u5BF9\u65B9\u547D\u5BAB\u53CC\u5411\u5BF9\u5E94\uFF0C\u5408\u76D8\u6846\u67B6\u79F0\u4E4B\u4E3A\u661F\u6027\u9AD8\u5EA6\u5BF9\u5E94\uFF08\u53EA\u8C08\u503E\u5411\uFF09\u3002");
  const flyIn = (from, to, fromLabel, toLabel) => {
    const lines = from.sihua.map((s) => {
      const palace = locateStar(to, s.star);
      return `${s.star}${s.mutagen}\u5165${toLabel}${palace ?? "\uFF08\u672A\u5B9A\u4F4D\uFF09"}`;
    });
    if (lines.length) {
      facts.push(`\u56DB\u5316\u4E92\u5165\uFF1A${fromLabel}\u751F\u5E74\u56DB\u5316\u98DE\u5165${toLabel}\u547D\u76D8\u2014\u2014${lines.join("\uFF1B")}\u3002`);
      steps.push(`\u98DE\u5316\u4E92\u53C2\u5B9A\u4F4D\uFF1A${fromLabel}\u2192${toLabel} ${lines.join("\uFF1B")}`);
    }
  };
  flyIn(a, b, "\u7532\u65B9", "\u4E59\u65B9");
  flyIn(b, a, "\u4E59\u65B9", "\u7532\u65B9");
  const citations = [];
  const nodes = [];
  const clipText = (s, n) => s.length > n ? s.slice(0, n) + "\u2026" : s;
  const spouseStarSet = [.../* @__PURE__ */ new Set([...majorNames(a, "\u592B\u59BB\u5BAB"), ...majorNames(b, "\u592B\u59BB\u5BAB")])];
  for (const star of spouseStarSet) {
    const node = await getNode(ctx, `${star}\u5728\u592B\u59BB\u5BAB\uFF08\u5408\u76D8\uFF09`);
    if (node && node.type === "heming") {
      nodes.push(node);
      citations.push({ label: node.label, text: clipText(node.desc, 700), source: node.source, license: node.license });
      steps.push(`\u5408\u76D8\u77E5\u8BC6\u8282\u70B9\u547D\u4E2D\uFF1A\u300C${node.label}\u300D`);
    }
  }
  const framework = await getNode(ctx, "\u5408\u76D8\u5206\u6790\u6838\u5FC3\u6846\u67B6");
  if (framework && framework.type === "heming") {
    nodes.push(framework);
    citations.push({ label: framework.label, text: clipText(framework.desc, 1200), source: framework.source, license: framework.license });
    steps.push("\u5408\u76D8\u77E5\u8BC6\u8282\u70B9\u547D\u4E2D\uFF1A\u300C\u5408\u76D8\u5206\u6790\u6838\u5FC3\u6846\u67B6\u300D\uFF08\u53CC\u5BAB\u8054\u53C2/\u4E92\u7167/\u98DE\u5316\u4E92\u53C2\u5224\u636E\uFF09");
  }
  const palacePlan = [
    ["\u7532\u65B9", a, "\u592B\u59BB\u5BAB"],
    ["\u7532\u65B9", a, "\u798F\u5FB7\u5BAB"],
    ["\u4E59\u65B9", b, "\u592B\u59BB\u5BAB"],
    ["\u4E59\u65B9", b, "\u798F\u5FB7\u5BAB"]
  ];
  if (focus === "wealth") {
    palacePlan.push(["\u7532\u65B9", a, "\u8D22\u5E1B\u5BAB"], ["\u4E59\u65B9", b, "\u8D22\u5E1B\u5BAB"], ["\u7532\u65B9", a, "\u7530\u5B85\u5BAB"], ["\u4E59\u65B9", b, "\u7530\u5B85\u5BAB"]);
  }
  if (focus === "communication") {
    palacePlan.push(["\u7532\u65B9", a, "\u547D\u5BAB"], ["\u4E59\u65B9", b, "\u547D\u5BAB"]);
  }
  const parts = [];
  for (const [label, chart, palace] of palacePlan) {
    const r = await palaceReasoning(ctx, chart, palace);
    parts.push(r);
    steps.push(`${label}${palace}\u5B50\u56FE\uFF1A\u65AD\u8BED ${r.citations.length} \u6761\u3001\u53E4\u7C4D ${r.ancient.total} \u6BB5\u3001\u7B14\u8BB0 ${r.classNotes.total} \u6761`);
  }
  const dedupe = (items, key) => {
    const seen = /* @__PURE__ */ new Set();
    return items.filter((x) => {
      const k = key(x);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };
  const allCitations = dedupe(
    [...citations, ...parts.flatMap((r) => r.citations)],
    (c) => `${c.label}|${c.text}`
  );
  const allNodes = dedupe(
    [...nodes, ...parts.flatMap((r) => r.nodes)],
    (n) => n.id
  ).slice(0, 40);
  const connections = dedupe(
    parts.flatMap((r) => r.connections),
    (c) => `${c.relation}|${c.id}`
  ).slice(0, 30);
  const mergeEvidence = (pick) => ({
    total: parts.reduce((sum, r) => sum + pick(r).total, 0),
    items: dedupe(parts.flatMap((r) => pick(r).items), (c) => `${c.label}|${c.text}`).slice(0, 12)
  });
  steps.push(`\u5408\u5E76\u4F9D\u636E\uFF1A\u5408\u76D8\u8282\u70B9 ${citations.length} \u6761\u3001\u65AD\u8BED\u5171 ${allCitations.length} \u6761`);
  const conclusion = [
    facts.join("\n"),
    "\u5408\u76D8\u53EA\u770B\u661F\u6027\u4E92\u52A8\u4E0E\u76F8\u5904\u503E\u5411\uFF0C\u4E0D\u4F5C\u5A5A\u5AC1\u6210\u8D25\u7684\u786E\u5B9A\u6027\u65AD\u8A00\uFF1B\u5173\u7CFB\u8D28\u91CF\u7EC8\u7A76\u53D6\u51B3\u4E8E\u73B0\u5B9E\u4E2D\u7684\u6C9F\u901A\u4E0E\u7ECF\u8425\u3002"
  ].join("\n\n");
  return {
    found: allCitations.length > 0,
    title: HEMING_TITLES[focus],
    facts,
    steps,
    conclusion,
    citations: allCitations,
    nodes: allNodes,
    connections,
    path: [],
    ancient: mergeEvidence((r) => r.ancient),
    classNotes: mergeEvidence((r) => r.classNotes)
  };
}
export {
  askReasoning,
  chartSubgraph,
  detectTimeIntent,
  explainNode,
  getNode,
  graphStats,
  hemingReasoning,
  palaceReasoning,
  pathBetween,
  periodReasoning,
  queryByKeyword,
  queryGraph,
  timingFacts,
  timingReasoning,
  topicReasoning
};
