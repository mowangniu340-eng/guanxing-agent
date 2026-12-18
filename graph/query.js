// 图谱查询：优先查 SQLite 图谱数据库 graph.db，不存在时回退 graph.json。
// 环境变量 ZIWEI_GRAPH_DB 可指定 DB 路径，设为 "none" 强制走 JSON。
// 接口：explainNode / pathBetween / queryGraph / chartSubgraph（与 MCP 五工具对应）
const fs = require('fs'); const path = require('path');
const { openDb } = require('./db');

let _db; // undefined=未尝试, null=无DB
function db() {
  if (_db === undefined) { try { _db = openDb(); } catch { _db = null; } }
  return _db;
}
function backend() { return db() ? 'sqlite' : 'json'; }

// ---------- JSON 回退实现 ----------
let _g = null;
function load() { if (!_g) _g = JSON.parse(fs.readFileSync(path.join(__dirname, 'graph.json'), 'utf8')); return _g; }
function findNode(g, name) { return g.nodes.find(n => n.label === name) || g.nodes.find(n => n.label.includes(name)); }
function jNeighbors(g, id) { const out = [];
  for (const e of g.edges) {
    if (e.source === id) out.push({ dir: '->', relation: e.relation, confidence: e.confidence, node: g.nodes.find(n => n.id === e.target) });
    if (e.target === id) out.push({ dir: '<-', relation: e.relation, confidence: e.confidence, node: g.nodes.find(n => n.id === e.source) }); }
  return out.filter(x => x.node); }

// ---------- 对外接口（DB 优先） ----------
function explainNode(name) {
  const d = db();
  if (d) { const r = d.neighbors(name, 1);
    if (!r.found) return { found: false, note: r.note, backend: 'sqlite' };
    return { found: true, node: r.node, connections: r.connections, connections_total: r.connections_total, backend: 'sqlite' }; }
  const g = load(); const n = findNode(g, name);
  if (!n) return { found: false, note: `图谱中无「${name}」，依据不足，不编造。`, backend: 'json' };
  return { found: true, node: n, backend: 'json',
    connections: jNeighbors(g, n.id).map(c => ({ dir: c.dir, relation: c.relation,
      confidence: c.confidence, label: c.node.label, type: c.node.type, desc: c.node.desc })) };
}
function pathBetween(a, b) {
  const d = db(); if (d) return { ...d.pathBetween(a, b), backend: 'sqlite' };
  const g = load(); const A = findNode(g, a), B = findNode(g, b);
  if (!A || !B) return { found: false, note: '起点或终点不在图谱中', backend: 'json' };
  const prev = new Map([[A.id, null]]); const q = [A.id];
  while (q.length) { const cur = q.shift(); if (cur === B.id) break;
    for (const c of jNeighbors(g, cur)) if (!prev.has(c.node.id)) {
      prev.set(c.node.id, { from: cur, relation: c.relation }); q.push(c.node.id); } }
  if (!prev.has(B.id)) return { found: false, note: '无连接路径', backend: 'json' };
  const arr = []; let cur = B.id;
  while (cur) { const n = g.nodes.find(x => x.id === cur); const p = prev.get(cur);
    arr.unshift({ label: n.label, via: p ? p.relation : null }); cur = p ? p.from : null; }
  return { found: true, hops: arr.length - 1, path: arr, backend: 'json' };
}
function queryGraph(question) {
  const d = db();
  if (d) {
    const labels = d.allLabels().filter(l => l.length >= 2 && question.includes(l));
    if (!labels.length) {
      const kw = d.queryByKeyword(question, 20);
      if (!kw.length) return { found: false, note: '问题未命中图谱节点，依据不足。', nodes: [], backend: 'sqlite' };
      return { found: true, matched: kw.map(n => n.label), nodes: kw, edges: [], backend: 'sqlite' };
    }
    const ids = new Map(); const edges = [];
    for (const l of labels) { const r = d.neighbors(l, 1, 300);
      r.nodes.forEach(n => ids.set(n.id, n)); edges.push(...r.edges); }
    const seenE = new Set();
    return { found: true, matched: labels, nodes: [...ids.values()], backend: 'sqlite',
      edges: edges.filter(e => { const k = `${e.source}|${e.target}|${e.relation}`;
        if (seenE.has(k)) return false; seenE.add(k); return true; }) };
  }
  const g = load();
  const hits = g.nodes.filter(n => n.label.length >= 2 && question.includes(n.label));
  if (!hits.length) return { found: false, note: '问题未命中图谱节点，依据不足。', nodes: [], backend: 'json' };
  const ids = new Set(); hits.forEach(h => { ids.add(h.id); jNeighbors(g, h.id).forEach(c => ids.add(c.node.id)); });
  return { found: true, matched: hits.map(h => h.label), backend: 'json',
    nodes: g.nodes.filter(n => ids.has(n.id)),
    edges: g.edges.filter(e => ids.has(e.source) && ids.has(e.target)) };
}
/** 命盘实例子图：命中的星曜/宫位/四化/格局 + 落宫断语 + 相关断语。出生信息不落库。 */
function chartSubgraph(chart) {
  const d = db(); if (d) return { ...d.chartSubgraph(chart), backend: 'sqlite' };
  const g = load(); const labels = new Set();
  chart.palaces.forEach(p => { labels.add(p.name);
    [...p.majorStars, ...p.minorStars].forEach(s => labels.add(s.name));
    (p.adjectiveStars || []).forEach(n => labels.add(n));
    p.majorStars.forEach(s => labels.add(`${s.name}在${p.name}`)); });
  chart.sihua.forEach(s => { labels.add(s.mutagen); labels.add(s.star);
    labels.add(`${s.mutagen}入${s.palace}`); });
  chart.patterns.forEach(p => labels.add(p.name));
  if (chart.fiveElementsClass) labels.add(chart.fiveElementsClass);
  const nodes = g.nodes.filter(n => labels.has(n.label));
  const ids = new Set(nodes.map(n => n.id));
  const byId = Object.fromEntries(g.nodes.map(n => [n.id, n]));
  const duanyu = g.nodes.filter(n => {
    if (n.type !== 'duanyu') return false;
    const hit = g.edges.filter(e => e.source === n.id && ids.has(e.target))
      .map(e => byId[e.target]).filter(Boolean);
    return hit.some(t => t.type !== 'palace') || hit.length >= 2;
  });
  duanyu.forEach(n => ids.add(n.id));
  const placements = nodes.filter(n => n.type === 'star_palace' || n.type === 'sihua_palace');
  return { nodes: g.nodes.filter(n => ids.has(n.id)), backend: 'json',
    edges: g.edges.filter(e => ids.has(e.source) && ids.has(e.target)),
    placements: placements.map(n => ({ label: n.label, text: n.desc, source: n.source, license: n.license })),
    duanyu: duanyu.map(n => ({ text: n.desc, source: n.source, license: n.license })) };
}
module.exports = { load, backend, explainNode, pathBetween, queryGraph, chartSubgraph };
