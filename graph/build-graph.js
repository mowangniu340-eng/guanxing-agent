// 程序化生成种子知识图谱 graph.json + graph.html，并同步重建 SQLite 图谱数据库 graph.db
// （确定性构建，零 LLM）。graph.json 为开源交换格式（Graphify 兼容 links），graph.db 为查询数据库。
// schema: {meta, nodes:[{id,label,type,desc,source,license}],
//          edges:[{source,target,relation,confidence,source_ref,license}]}
const fs = require('fs'); const path = require('path');
const S = require('./seed-data');
const PALACE_ORDER = Object.keys(S.PALACES); // 相对关系对所有宫位成立，实际宫位地支以排盘为准

function buildGraphData() {
  const nodes = [], edges = []; const seen = new Set(); const edgeSeen = new Set();
  const src = '紫微星图 seed-data.js（本项目整理）', lic = 'MIT';
  const addNode = (label, type, desc) => { const id = `${type}:${label}`;
    if (!seen.has(id)) { seen.add(id); nodes.push({ id, label, type, desc, source: src, license: lic }); } return id; };
  const addEdge = (s, t, relation, confidence = 'EXTRACTED') => {
    const k = `${s}|${t}|${relation}`; if (edgeSeen.has(k) || !s || !t) return; edgeSeen.add(k);
    edges.push({ source: s, target: t, relation, confidence, source_ref: src, license: lic }); };

  const starId = {}, palaceId = {}, sihuaId = {}, themeId = {}, patternId = {}, miscId = {};
  for (const [n, d] of Object.entries(S.MAJOR_STARS)) starId[n] = addNode(n, 'major_star', d);
  for (const [n, v] of Object.entries(S.MINOR_STARS)) starId[n] = addNode(n, 'minor_star', v.desc);
  for (const [n, d] of Object.entries(S.PALACES)) palaceId[n] = addNode(n, 'palace', d);
  for (const [n, d] of Object.entries(S.SIHUA)) sihuaId[n] = addNode(n, 'sihua', d);
  for (const n of Object.keys(S.THEMES)) themeId[n] = addNode(n, 'theme', '解读主题');
  for (const [n, d] of Object.entries(S.PATTERNS)) patternId[n] = addNode(n, 'pattern', d);
  for (const [n, d] of Object.entries(S.WUXINGJU)) miscId[n] = addNode(n, 'wuxingju', d);
  for (const [n, d] of Object.entries(S.BRIGHTNESS)) miscId[n] = addNode(n, 'brightness', d);
  for (const [n, d] of Object.entries(S.TIME_LAYERS)) miscId[n] = addNode(n, 'time_layer', d);
  const resolve = (label) => starId[label] || palaceId[label] || sihuaId[label] ||
    themeId[label] || patternId[label] || miscId[label];

  // 宫位结构关系：对宫（相隔6）、三方（相隔4、8）
  PALACE_ORDER.forEach((p, i) => {
    addEdge(palaceId[p], palaceId[PALACE_ORDER[(i + 6) % 12]], '对宫');
    addEdge(palaceId[p], palaceId[PALACE_ORDER[(i + 4) % 12]], '三方');
    addEdge(palaceId[p], palaceId[PALACE_ORDER[(i + 8) % 12]], '三方');
  });
  // 主题关联
  for (const [theme, ps] of Object.entries(S.THEMES))
    ps.forEach(p => addEdge(themeId[theme], palaceId[p], '主题关联'));
  // 辅星/煞星/杂曜与最相关宫位的关联（通识整理）
  for (const [n, v] of Object.entries(S.MINOR_STARS))
    addEdge(starId[n], palaceId[v.link], '星曜关联', 'INFERRED');
  // 14 主星 × 12 宫落宫断语要点（星曜性情 × 宫位主事，通识整理 INFERRED）
  for (const [star, tr] of Object.entries(S.MAJOR_TRAITS)) {
    for (const [palace, pf] of Object.entries(S.PALACE_FOCUS)) {
      const label = `${star}在${palace}`;
      const desc = `${label}：以${tr.kw}之性主${pf.domain}，看${pf.ask}；${tr.good}；${tr.care}。须合三方四正、四化与亮度同看。`;
      const id = addNode(label, 'star_palace', desc);
      addEdge(id, starId[star], '星曜落宫', 'INFERRED');
      addEdge(id, palaceId[palace], '落入宫位', 'INFERRED');
    }
  }
  // 生年四化 × 12 宫落宫效应（通识整理 INFERRED）
  for (const [hua, tr] of Object.entries(S.SIHUA_TRAITS)) {
    for (const [palace, pf] of Object.entries(S.PALACE_FOCUS)) {
      const label = `${hua}入${palace}`;
      const desc = `${label}：${tr.kw}汇聚于${pf.domain}，${tr.good}；${tr.care}。`;
      const id = addNode(label, 'sihua_palace', desc);
      addEdge(id, sihuaId[hua], '四化落宫', 'INFERRED');
      addEdge(id, palaceId[palace], '落入宫位', 'INFERRED');
    }
  }
  // 格局条件
  for (const [pat, conds] of Object.entries(S.PATTERN_CONDITIONS))
    conds.forEach(c => addEdge(patternId[pat], resolve(c), '格局条件'));
  // 五行局 / 亮度 / 运限层级关系
  for (const n of Object.keys(S.WUXINGJU)) addEdge(miscId[n], miscId['大限'], '大限起运');
  for (const n of Object.keys(S.BRIGHTNESS)) addEdge(miscId[n], palaceId['命宫'], '星曜亮度', 'INFERRED');
  addEdge(miscId['大限'], miscId['本命盘'], '叠宫论断');
  addEdge(miscId['流年'], miscId['大限'], '叠宫论断');
  addEdge(miscId['流月'], miscId['流年'], '叠宫论断');
  addEdge(miscId['流日'], miscId['流月'], '叠宫论断');
  addEdge(themeId['大限流年'], miscId['大限'], '主题关联');
  addEdge(themeId['大限流年'], miscId['流年'], '主题关联');
  // 断语挂载
  S.DUANYU.forEach((d, i) => {
    const id = addNode(`断语${i + 1}`, 'duanyu', d.text);
    d.attach.forEach(a => addEdge(id, resolve(a), '断语依据', 'INFERRED'));
  });

  return { directed: false, multigraph: false,
    graph: { schema_version: 1, name: 'ziwei-xingtu', version: '0.2.0' },
    meta: { name: 'ziwei-xingtu', version: '0.2.0', built: 'deterministic seed build',
      note: '古籍/课堂笔记经 Graphify 摄入后以同一 schema 增量挂载；倪师原话节点须标 license=CC-BY-NC-SA-4.0 且商用构建剔除',
      nodeCount: nodes.length, edgeCount: edges.length },
    nodes, edges,
    links: edges.map(e => ({ source: e.source, target: e.target, relation: e.relation, confidence: e.confidence })) };
}

function build() {
  const graph = buildGraphData();
  fs.writeFileSync(path.join(__dirname, 'graph.json'), JSON.stringify(graph, null, 1));
  fs.writeFileSync(path.join(__dirname, 'graph.html'), renderHtml(graph));
  // 同步重建 SQLite 图谱数据库（graph.json 为交换格式，graph.db 为查询库）
  const { buildDb } = require('./db');
  buildDb(path.join(__dirname, 'graph.json'), path.join(__dirname, 'graph.db'));
  return graph;
}
function renderHtml(g) {
  const keep=new Set(['major_star','minor_star','palace','sihua','theme','pattern','duanyu','star_palace','sihua_palace','wuxingju','brightness','time_layer','ancient_book']);
  const nodes=g.nodes.filter(n=>keep.has(n.type)); const ids=new Set(nodes.map(n=>n.id));
  const data = JSON.stringify({nodes, edges:g.edges.filter(e=>ids.has(e.source)&&ids.has(e.target))});
  return `<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8"><title>紫微斗数知识图谱</title>
<style>body{font-family:system-ui;margin:0;background:#14101f;color:#eee}header{padding:12px 16px}
#q{padding:6px 10px;border-radius:6px;border:1px solid #555;background:#221a38;color:#eee}
svg{width:100vw;height:calc(100vh - 110px)}text{fill:#ddd;font-size:11px}.dim{opacity:.15}</style></head>
<body><header><b>紫微斗数知识图谱</b> 节点 ${g.meta.nodeCount} · 边 ${g.meta.edgeCount}
<input id="q" placeholder="搜索节点，如 天机 / 命宫 / 化忌"></header><svg id="s"></svg>
<script>const G=${data};const svg=document.getElementById('s');const W=innerWidth,H=innerHeight-110;
const color={major_star:'#f6c453',minor_star:'#9db2ff',palace:'#7ee0a3',sihua:'#ff8fa3',theme:'#c39bff',pattern:'#ffb26b',duanyu:'#8fd3ff',star_palace:'#5b7a99',sihua_palace:'#995b6b',wuxingju:'#a3e07e',brightness:'#e0d37e',time_layer:'#7ee0d3'};
const labelTypes=new Set(['major_star','palace','sihua','theme','pattern']);
const pos={};G.nodes.forEach((n,i)=>{const a=i/G.nodes.length*2*Math.PI;const r=Math.min(W,H)*0.42;
pos[n.id]=[W/2+r*Math.cos(a),H/2+r*Math.sin(a)];});
const NS='http://www.w3.org/2000/svg';
G.edges.forEach(e=>{const l=document.createElementNS(NS,'line');const[a,b]=[pos[e.source],pos[e.target]];
l.setAttribute('x1',a[0]);l.setAttribute('y1',a[1]);l.setAttribute('x2',b[0]);l.setAttribute('y2',b[1]);
l.setAttribute('stroke','#4a3f6b');svg.appendChild(l);});
const els={};G.nodes.forEach(n=>{const c=document.createElementNS(NS,'circle');const[x,y]=pos[n.id];
c.setAttribute('cx',x);c.setAttribute('cy',y);c.setAttribute('r',labelTypes.has(n.type)?7:3.5);
c.setAttribute('fill',color[n.type]||'#ccc');const t=document.createElementNS(NS,'title');
t.textContent=n.label+'：'+n.desc;c.appendChild(t);svg.appendChild(c);els[n.label]=c;
if(labelTypes.has(n.type)){const tx=document.createElementNS(NS,'text');tx.setAttribute('x',x+9);
tx.setAttribute('y',y+4);tx.textContent=n.label;svg.appendChild(tx);}});
document.getElementById('q').oninput=e=>{const v=e.target.value.trim();
Object.entries(els).forEach(([k,c])=>c.classList.toggle('dim',!!v&&!k.includes(v)));};
</script></body></html>`;
}
if (require.main === module) { const g = build();
  console.log(`graph built: ${g.meta.nodeCount} nodes, ${g.meta.edgeCount} edges (+ graph.db)`); }
module.exports = { build, buildGraphData, renderHtml };
