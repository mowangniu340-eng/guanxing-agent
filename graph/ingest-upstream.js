// 上游核心资料全量摄入：Renhuai123/ziwei-doushu -> 知识图谱
// 只做文本/JSON 解析，绝不执行上游代码。幂等：每次从种子图重建后合并摄入。
// 授权分层：代码常量 MIT / 古籍原文 public-domain / 课堂笔记 CC-BY-4.0（署名）
//          倪师原话 CC-BY-NC-SA-4.0，commercial=false，商用构建 ZIWEI_COMMERCIAL=1 时剔除。
// 用法：node graph/ingest-upstream.js [upstreamDir]
const fs = require('fs'); const path = require('path');
const { buildGraphData } = require('./build-graph');
const S = require('./seed-data');
const UP = process.argv[2] || path.join(__dirname, '..', 'upstream');
const COMMERCIAL = process.env.ZIWEI_COMMERCIAL === '1';
const UPSTREAM_URL = 'https://github.com/Renhuai123/ziwei-doushu';
const read = (rel) => { const p = path.join(UP, rel); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
const unesc = (s) => s.replace(/\\n/g, '\n').replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, '\\');

function ingest() {
  if (!fs.existsSync(UP)) throw new Error(`上游仓库不存在：${UP}，先 git clone ${UPSTREAM_URL}.git upstream`);
  const g = buildGraphData();
  const nodes = new Map(g.nodes.map(n => [n.id, n]));
  const edgeSeen = new Set(g.edges.map(e => `${e.source}|${e.target}|${e.relation}`));
  const edges = [...g.edges];
  const stats = {};
  const addNode = (id, label, type, desc, source, license, commercial = true, meta) => {
    if (COMMERCIAL && !commercial) return null;
    if (!nodes.has(id)) nodes.set(id, { id, label, type, desc: desc || '', source, license, commercial, ...(meta ? { meta } : {}) });
    return id;
  };
  const addEdge = (s, t, relation, confidence, source_ref, license) => {
    if (!s || !t || !nodes.has(s) || !nodes.has(t)) return;
    const k = `${s}|${t}|${relation}`; if (edgeSeen.has(k)) return; edgeSeen.add(k);
    edges.push({ source: s, target: t, relation, confidence, source_ref, license });
  };

  // 实体词表（骨架节点）：主星/辅星/宫位/四化/格局
  const entities = [];
  for (const n of Object.keys(S.MAJOR_STARS)) entities.push([n, `major_star:${n}`]);
  for (const n of Object.keys(S.MINOR_STARS)) entities.push([n, `minor_star:${n}`]);
  for (const n of Object.keys(S.PALACES)) entities.push([n, `palace:${n}`]);
  for (const n of Object.keys(S.SIHUA)) entities.push([n, `sihua:${n}`]);
  // 宫位短名（夫妻/财帛…）仅在带「宫」或明确语境时已由全名覆盖，短名易误配，跳过
  const patternNames = new Set(Object.keys(S.PATTERNS));
  function matchEntities(text, max = 8) {
    const hits = [];
    for (const [name, id] of entities) if (text.includes(name)) hits.push(id);
    for (const name of patternNames) if (name.length >= 3 && text.includes(name)) hits.push(`pattern:${name}`);
    return [...new Set(hits)].slice(0, max);
  }
  const attach = (nodeId, text, relation, confidence, source_ref, license, max) =>
    matchEntities(text, max).forEach(t => { if (t !== nodeId) addEdge(nodeId, t, relation, confidence, source_ref, license); });

  // ---------- 1. 古籍原文（公有领域） ----------
  const books = [['lib/classics/data/gusuifu.ts', '骨髓赋'], ['lib/classics/data/quanji.ts', '紫微斗数全集'],
    ['lib/classics/data/quanshu.ts', '紫微斗数全书']];
  let ancient = 0;
  for (const [rel, book] of books) {
    const src = read(rel); if (!src) continue;
    const bookId = addNode(`ancient_book:${book}`, book, 'ancient_book',
      `《${book}》原文节选（上游整理）`, `${UPSTREAM_URL} ${rel}`, 'public-domain');
    let chapter = '';
    const tokens = [...src.matchAll(/title:\s*'([^']+)'|id:\s*'([^']+)'\s*,\s*idx:\s*\d+\s*,\s*text:\s*'((?:[^'\\]|\\.)*)'/g)];
    for (const tok of tokens) {
      if (tok[1]) { chapter = tok[1]; continue; }
      const pm = [null, tok[2], tok[3]];
      if (pm[1]) {
        const text = unesc(pm[2]);
        const id = addNode(`ancient_text:${pm[1]}`, `《${book}》${chapter || pm[1]}`, 'ancient_text', text,
          `《${book}》${chapter}（${rel}#${pm[1]}）`, 'public-domain');
        addEdge(id, bookId, '出自古籍', 'EXTRACTED', rel, 'public-domain');
        attach(id, text, '古籍论及', 'EXTRACTED', `《${book}》${chapter}`, 'public-domain');
        ancient++;
      }
    }
  }
  stats.ancient_text = ancient;

  // ---------- 2. 格局知识库（MIT 代码内条目） ----------
  const patternFiles = ['lib/ziwei/patterns.ts', 'lib/ziwei/patterns-dinggui.ts', 'lib/ziwei/patterns-dingfu.ts',
    'lib/ziwei/patterns-dingpin.ts', 'lib/ziwei/patterns-dingza.ts'];
  const patMap = new Map();
  for (const rel of patternFiles) {
    const src = read(rel); if (!src) continue;
    const nameHits = [...src.matchAll(/name:\s*'([^']+)'\s*,/g)];
    nameHits.forEach((hit, i) => {
      const name = hit[1];
      const body = src.slice(hit.index, nameHits[i + 1] ? nameHits[i + 1].index : hit.index + 1500);
      const descM = body.match(/description:\s*(?:[^'\n]*\?\s*)?'((?:[^'\\]|\\.)*)'/) ||
        body.match(/note:\s*'((?:[^'\\]|\\.)*)'/);
      const desc = descM ? unesc(descM[1]) : '';
      const palM = body.match(/palaces:\s*\[([^\]]*)\]/);
      const palaces = palM ? [...palM[1].matchAll(/'([^']+)'/g)].map(x => x[1]) : [];
      const prev = patMap.get(name);
      if (!prev || desc.length > prev.desc.length) patMap.set(name, { desc, palaces, rel });
      patternNames.add(name);
    });
  }
  let patCount = 0;
  for (const [name, p] of patMap) {
    const id = `pattern:${name}`;
    if (nodes.has(id)) { // 种子已有格局：用上游详细说明升级
      const n = nodes.get(id);
      if (p.desc.length > (n.desc || '').length) { n.desc = p.desc; n.source = `${UPSTREAM_URL} ${p.rel}`; n.license = 'MIT'; }
    } else addNode(id, name, 'pattern', p.desc, `${UPSTREAM_URL} ${p.rel}`, 'MIT');
    p.palaces.forEach(pal => addEdge(id, `palace:${pal}`, '格局涉及宫位', 'EXTRACTED', p.rel, 'MIT'));
    attach(id, p.desc, '格局条件', 'INFERRED', p.rel, 'MIT');
    patCount++;
  }
  stats.patterns_upstream = patCount;

  // ---------- 3. 合盘知识（MIT；ni_quote 字段隔离不摄入正文） ----------
  let heming = 0;
  const hem = read('lib/ziwei/heming-knowledge.ts');
  if (hem) {
    const starBlock = hem.slice(hem.indexOf('STAR_IN_FUQI_GU'), hem.indexOf('SIHUA_IN_FUQI_GU'));
    const re = /'([^']+)':\s*\{([\s\S]*?)\n\s*\},/g; let m;
    while ((m = re.exec(starBlock))) {
      const star = m[1]; if (!S.MAJOR_STARS[star]) continue;
      const get = (k) => { const x = m[2].match(new RegExp(k + ":\\s*'((?:[^'\\\\]|\\\\.)*)'")); return x ? unesc(x[1]) : ''; };
      const desc = [get('summary'), get('good') && '吉象：' + get('good'), get('bad') && '注意：' + get('bad'),
        get('spouse_traits') && '配偶：' + get('spouse_traits'), get('timing') && '婚期：' + get('timing')]
        .filter(Boolean).join('\n');
      const id = addNode(`heming:${star}在夫妻宫`, `${star}在夫妻宫（合盘）`, 'heming', desc,
        `${UPSTREAM_URL} lib/ziwei/heming-knowledge.ts`, 'MIT');
      addEdge(id, `major_star:${star}`, '合盘论及', 'EXTRACTED', 'heming-knowledge.ts', 'MIT');
      addEdge(id, 'palace:夫妻宫', '合盘论及', 'EXTRACTED', 'heming-knowledge.ts', 'MIT');
      heming++;
    }
    const meth = hem.match(/HEMING_METHODOLOGY\s*=\s*`([\s\S]*?)`;/);
    if (meth) { // 方法论按段切分
      meth[1].split(/\n(?=##?\s)/).filter(s => s.trim().length > 30).forEach((seg, i) => {
        const title = (seg.match(/^#+\s*(.+)/) || [, `合盘方法论${i + 1}`])[1].trim();
        const id = addNode(`heming_method:${i}`, title, 'heming', seg.trim().slice(0, 4000),
          `${UPSTREAM_URL} lib/ziwei/heming-knowledge.ts`, 'MIT');
        attach(id, seg, '合盘论及', 'INFERRED', 'heming-knowledge.ts', 'MIT');
        heming++;
      });
    }
  }
  stats.heming = heming;

  // ---------- 4. 常量表：天干/地支/四化表（MIT） ----------
  let constCount = 0;
  const consts = read('lib/ziwei/constants.ts');
  if (consts) {
    const stems = '甲乙丙丁戊己庚辛壬癸'.split(''), branches = '子丑寅卯辰巳午未申酉戌亥'.split('');
    stems.forEach(s => { addNode(`stem:${s}`, `${s}干`, 'stem', `天干${s}`, `${UPSTREAM_URL} lib/ziwei/constants.ts`, 'MIT'); constCount++; });
    branches.forEach(b => { addNode(`branch:${b}`, `${b}宫位支`, 'branch', `地支${b}`, `${UPSTREAM_URL} lib/ziwei/constants.ts`, 'MIT'); constCount++; });
    const table = consts.match(/SI_HUA_TABLE[^=]*=\s*\{([\s\S]*?)\n\};/);
    if (table) for (const row of table[1].matchAll(/(\d+):\s*\[([^\]]+)\]/g)) {
      const stem = stems[Number(row[1])]; if (!stem) continue;
      const stars = [...row[2].matchAll(/'([^']+)'/g)].map(x => x[1]);
      ['化禄', '化权', '化科', '化忌'].forEach((hua, i) => {
        if (stars[i]) addEdge(`stem:${stem}`, `sihua:${hua}`, `${stars[i]}${hua}`, 'EXTRACTED', 'constants.ts SI_HUA_TABLE', 'MIT');
      });
    }
  }
  stats.constants = constCount;

  // ---------- 5. 名人命盘示例（MIT，公开人物） ----------
  let famous = 0;
  const fam = read('lib/ziwei/famous.ts');
  if (fam) for (const m of fam.matchAll(/name:\s*'([^']+)'[\s\S]{0,400}?description:\s*'((?:[^'\\]|\\.)*)'[\s\S]{0,400}?notable:\s*'((?:[^'\\]|\\.)*)'/g)) {
    addNode(`famous:${m[1]}`, m[1], 'famous_person', `${unesc(m[2])}。${unesc(m[3])}`,
      `${UPSTREAM_URL} lib/ziwei/famous.ts`, 'MIT');
    famous++;
  }
  stats.famous = famous;

  // ---------- 6. 课堂笔记全量（CC BY 4.0 署名） ----------
  const notesDir = path.join(UP, 'research/nishi-video-reading-final/数据');
  let notes = 0, notesMatched = 0;
  if (fs.existsSync(notesDir)) {
    for (const f of fs.readdirSync(notesDir).filter(x => /^P\d+\.json$/.test(x)).sort()) {
      const data = JSON.parse(fs.readFileSync(path.join(notesDir, f), 'utf8'));
      for (const block of data['块'] || []) for (const s of block['说法'] || []) {
        const text = (s['最终写法'] || '').trim(); if (!text) continue;
        const id = `class_note:${s['集']}-${s['块']}-${s['说法编号']}`;
        addNode(id, `${s['集']} 块${s['块']} 说法${s['说法编号']}`, 'class_note', text,
          `倪海厦《天纪》课堂笔记 ${s['集']} 块${s['块']} 说法${s['说法编号']} ${s['起始时间'] || ''}（${UPSTREAM_URL} research/nishi-video-reading-final）`,
          'CC-BY-4.0', true, { episode: s['集'], block: s['块'], no: s['说法编号'],
            category: s['类别'] || '', confidence: s['定档'] || '', time: s['起始时间'] || '' });
        const hits = matchEntities(text, 6);
        if (hits.length) notesMatched++;
        hits.forEach(t => addEdge(id, t, '课堂笔记论及', 'INFERRED', 'class notes keyword match', 'CC-BY-4.0'));
        notes++;
      }
    }
  }
  stats.class_notes = notes; stats.class_notes_matched = notesMatched;

  // ---------- 7. 倪师原话（CC BY-NC-SA，非商业隔离） ----------
  let quotes = 0;
  const entries = read('docs/tianji-ziwei/entries.jsonl');
  if (entries) entries.split('\n').filter(Boolean).forEach((line, i) => {
    let e; try { e = JSON.parse(line); } catch { return; }
    if (!e.quote) return;
    const id = addNode(`quote:tianji-${i}`, `倪师原话·${e.h3 || e.h2 || ''}`, 'quote', e.quote,
      `倪海厦《天纪》原话 ${e.h2 || ''}/${e.h3 || ''} ${e.t_hms || ''}（${UPSTREAM_URL} docs/tianji-ziwei）`,
      'CC-BY-NC-SA-4.0', false, { commercial: false });
    if (id) { attach(id, e.quote, '原话论及', 'INFERRED', 'tianji-ziwei entries', 'CC-BY-NC-SA-4.0'); quotes++; }
  });
  stats.quotes = quotes;

  const nodeArr = [...nodes.values()];
  const out = { directed: false, multigraph: false,
    graph: { schema_version: 2, name: 'ziwei-xingtu', version: '1.0.0' },
    meta: { name: 'ziwei-xingtu', version: '1.0.0',
      built: 'seed + upstream ingest (deterministic, no LLM)', upstream: UPSTREAM_URL,
      commercial_build: COMMERCIAL, ingest_stats: stats,
      note: '课堂笔记 CC-BY-4.0 须署名；倪师原话 CC-BY-NC-SA-4.0 commercial=false，ZIWEI_COMMERCIAL=1 构建时剔除；古籍原文 public-domain',
      nodeCount: nodeArr.length, edgeCount: edges.length },
    nodes: nodeArr, edges,
    links: edges.map(e => ({ source: e.source, target: e.target, relation: e.relation, confidence: e.confidence })) };
  return out;
}

function build() {
  const g = ingest();
  fs.writeFileSync(path.join(__dirname, 'graph.json'), JSON.stringify(g));
  const { buildDb } = require('./db');
  const r = buildDb(path.join(__dirname, 'graph.json'), path.join(__dirname, 'graph.db'));
  // 可视化只渲染骨架+格局（全量节点浏览器扛不住），统计写进标题
  const { renderHtml } = require('./build-graph');
  if (renderHtml) fs.writeFileSync(path.join(__dirname, 'graph.html'), renderHtml(g));
  return { ...g.meta, db: r };
}
if (require.main === module) { const m = build();
  console.log(`graph built: ${m.nodeCount} nodes, ${m.edgeCount} edges; ingest`, m.ingest_stats); }
module.exports = { ingest, build };
