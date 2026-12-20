// 紫微星图 D1 检索：实体精确命中 + FTS5(trigram) 全文 + 边挂载精选。
// 倪师原话（type='quote' / commercial=0）默认隔离，永不返回。
const SAFE = "n.type <> 'quote' AND COALESCE(n.commercial,1) <> 0";
const COLS = 'n.id,n.label,n.type,n.desc,n.source,n.license';

// 图谱规模为导入时固定值：health 每次打开页面都会调，COUNT(*) 全表扫描
// 一次约 64,000 行读，约 78 次即耗尽 D1 免费日读额度（2026-12-20 告警根因）。
// 改为常量缓存（重导图谱时同步更新此处），health 读取降为 0 行。
const GRAPH_STATS = { nodes: 28758, edges: 35242, backend: 'graph-service' };
export async function graphStats(db) {
  return { ...GRAPH_STATS };
}

/** 关键词检索：标签精确/前缀优先，FTS 全文补充。 */
export async function searchGraph(db, q, limit = 20) {
  q = String(q || '').trim();
  if (!q) return { found: false, note: '缺少查询词', results: [] };
  const seen = new Map();
  const add = rows => rows.forEach(r => { if (!seen.has(r.id)) seen.set(r.id, r); });
  add((await db.prepare(
    `SELECT ${COLS} FROM nodes n WHERE ${SAFE} AND (n.label=? OR n.label LIKE ?)
     ORDER BY (n.label=?) DESC, length(n.label) LIMIT ?`)
    .bind(q, q + '%', q, limit).all()).results);
  if (seen.size < limit) {
    try {
      const match = q.length >= 3 ? `"${q.replace(/"/g, '')}"` : null;
      const rows = match
        ? (await db.prepare(
            `SELECT ${COLS} FROM nodes_fts f JOIN nodes n ON n.rowid=f.rowid
             WHERE nodes_fts MATCH ? AND ${SAFE} ORDER BY rank LIMIT ?`)
            .bind(match, limit).all()).results
        : (await db.prepare(
            `SELECT ${COLS} FROM nodes n WHERE ${SAFE} AND n.label LIKE ? LIMIT ?`)
            .bind('%' + q + '%', limit).all()).results;
      add(rows);
    } catch { /* FTS 不可用时仅返回标签命中 */ }
  }
  const results = [...seen.values()].slice(0, limit);
  return { found: results.length > 0, query: q, results,
    note: results.length ? undefined : '图谱中无相关依据，依据不足，不编造。' };
}

/** 按命盘实体精选依据：落宫断语/格局/断语/古籍/课堂笔记（限量）。 */
export async function evidenceFor(db, entities, question = '') {
  const labels = [...new Set(entities.filter(Boolean))].slice(0, 80);
  const ph = labels.map(() => '?').join(',');
  const core = labels.length ? (await db.prepare(
    `SELECT ${COLS} FROM nodes n WHERE ${SAFE} AND n.label IN (${ph})
     AND n.type IN ('star_palace','sihua_palace','pattern','duanyu','major_star','palace','sihua','heming')
     LIMIT 60`).bind(...labels).all()).results : [];
  // 古籍/课堂笔记：经边挂载到实体（class_note/ancient_text -论及-> 实体）
  const mountedOf = async (type, lim) => labels.length ? (await db.prepare(
    `SELECT ${COLS}, t.label AS via FROM edges e
     JOIN nodes n ON n.id=e.source JOIN nodes t ON t.id=e.target
     WHERE t.label IN (${ph}) AND n.type=? AND ${SAFE} LIMIT ?`)
    .bind(...labels, type, lim).all()).results : [];
  const mounted = [...await mountedOf('ancient_text', 12), ...await mountedOf('class_note', 16)];
  let extra = [];
  // 长句问题不做整句 LIKE/FTS（D1 会报 pattern too complex），依据已由实体精选覆盖
  if (question && String(question).trim().length <= 24) {
    try {
      const s = await searchGraph(db, question, 10);
      extra = s.results.filter(r => !core.some(c => c.id === r.id));
    } catch { extra = []; }
  }
  const pick = (rows, n) => rows.slice(0, n).map(r => ({
    label: r.label, type: r.type, text: r.desc, source: r.source, license: r.license,
    ...(r.via ? { via: r.via } : {}) }));
  return {
    placements: pick(core.filter(r => r.type === 'star_palace' || r.type === 'sihua_palace'), 18),
    patterns: pick(core.filter(r => r.type === 'pattern'), 8),
    duanyu: pick(core.filter(r => r.type === 'duanyu'), 12),
    heming: pick(core.filter(r => r.type === 'heming'), 8),
    ancient: pick(mounted.filter(r => r.type === 'ancient_text'), 8),
    classNotes: pick(mounted.filter(r => r.type === 'class_note'), 10),
    searchHits: pick(extra, 6),
    counts: { core: core.length, mounted: mounted.length },
  };
}

/** 从命盘+问题提取实体标签 */
export function chartEntities(chart, question = '') {
  const set = new Set();
  (chart?.palaces || []).forEach(p => {
    set.add(p.name);
    [...(p.majorStars || []), ...(p.minorStars || [])].forEach(s => set.add(s.name));
    (p.majorStars || []).forEach(s => set.add(`${s.name}在${p.name}`));
  });
  (chart?.sihua || []).forEach(s => { set.add(s.star); set.add(s.mutagen); set.add(`${s.mutagen}入${s.palace}`); });
  (chart?.patterns || []).forEach(p => set.add(p.name));
  if (chart?.fiveElementsClass) set.add(chart.fiveElementsClass);
  return [...set];
}

/** 节点解释：精确/前缀命中节点 + edges 双向邻居（原话隔离同 search）。 */
export async function explainGraph(db, q, limit = 30) {
  q = String(q || '').trim();
  if (!q) return { found: false, note: '缺少查询词', node: null, neighbors: [] };
  const lim = Math.min(60, Math.max(1, limit));
  let node = await db.prepare(
    `SELECT ${COLS} FROM nodes n WHERE ${SAFE} AND n.label=? LIMIT 1`).bind(q).first();
  if (!node) {
    const s = await searchGraph(db, q, 1);
    node = s.results[0] || null;
  }
  if (!node) return { found: false, query: q, node: null, neighbors: [],
    note: '图谱中无相关依据，依据不足，不编造。' };
  const rows = (await db.prepare(
    `SELECT ${COLS}, e.relation AS relation, e.confidence AS confidence,
       CASE WHEN e.source=? THEN 'out' ELSE 'in' END AS direction
     FROM edges e JOIN nodes n ON n.id = CASE WHEN e.source=? THEN e.target ELSE e.source END
     WHERE (e.source=? OR e.target=?) AND ${SAFE} LIMIT ?`)
    .bind(node.id, node.id, node.id, node.id, lim).all()).results;
  const seen = new Set();
  const neighbors = rows.filter(r => !seen.has(r.id + r.direction) && seen.add(r.id + r.direction))
    .map(r => ({ id: r.id, label: r.label, type: r.type, text: r.desc,
      relation: r.relation, confidence: r.confidence, direction: r.direction,
      source: r.source, license: r.license }));
  return { found: true, query: q,
    node: { id: node.id, label: node.label, type: node.type, text: node.desc,
      source: node.source, license: node.license },
    neighbors };
}
