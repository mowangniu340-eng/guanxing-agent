const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { execFileSync } = require('child_process');
const { castChart, PATTERN_RULES } = require('../engine/cast');
const Q = require('../graph/query');
const { buildDb, openDb } = require('../graph/db');
const { templateReport } = require('../agent/interpret');
const CR = require('../graph/case-retrieval');
const { createLedger } = require('../agent/ledger');
const { callTool, TOOLS } = require('../mcp-server/server');
let pass = 0; const t = (name, fn) => { fn(); pass++; console.log('ok -', name); };

// 示例1：上游 README 示例 1985-07-04 20:10 上海 男 -> 乙丑年五月十七戌时
const c1 = castChart({ date: '1985-07-04', time: '20:10', gender: 'male', city: '上海', atDate: '2026-12-18' });
t('示例1 农历/时辰与上游一致', () => { assert(c1.lunarDate.includes('五月十七'), c1.lunarDate);
  assert.strictEqual(c1.trueSolar.hourName, '戌时'); assert.strictEqual(c1.palaces.length, 12); });
t('示例1 命宫主星与四化', () => { const ming = c1.palaces.find(p => p.name === '命宫');
  assert(ming.majorStars.some(s => s.name === '天机')); assert(c1.sihua.length >= 3); });
// 示例2：女性、成都（经度校正应为负偏移）
const c2 = castChart({ date: '1990-01-01', time: '08:30', gender: 'female', city: '成都' });
t('示例2 真太阳时校正方向', () => { assert(c2.trueSolar.offsetMinutes < 0); assert.strictEqual(c2.palaces.length, 12); });
// 示例3：晚子时 23:30 按次日排盘
const c3 = castChart({ date: '2000-01-31', time: '23:30', gender: 'male', longitude: 120 });
t('示例3 晚子时换日', () => { assert.strictEqual(c3.trueSolar.hourName, '子时');
  assert.strictEqual(c3.trueSolar.chartDate, '2000-2-1'); });
// 格局规则扩充
t('格局规则>=15 且图谱有对应节点', () => { assert(PATTERN_RULES.length >= 15, PATTERN_RULES.length);
  for (const r of PATTERN_RULES) assert(Q.explainNode(r.name).found, '图谱缺格局节点 ' + r.name); });
// 图谱规模与边标注
t('图谱规模>=200节点/>=400边且边有标注', () => { const g = Q.load();
  assert(g.nodes.length >= 200, g.nodes.length); assert(g.edges.length >= 400, g.edges.length);
  for (const e of g.edges) { assert(['EXTRACTED', 'INFERRED'].includes(e.confidence));
    assert(e.source_ref && e.license); }
  const types = new Set(g.nodes.map(n => n.type));
  for (const ty of ['star_palace', 'sihua_palace', 'pattern', 'duanyu']) assert(types.has(ty), ty);
  assert.strictEqual(g.nodes.filter(n => n.type === 'star_palace').length, 168);
  assert.strictEqual(g.nodes.filter(n => n.type === 'sihua_palace').length, 48); });
// SQLite 图谱数据库：重建 + 查询 API
t('SQLite DB 重建与查询API', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ziwei-db-'));
  const dbPath = path.join(tmp, 'graph.db');
  const r = buildDb(path.join(__dirname, '..', 'graph', 'graph.json'), dbPath);
  assert(r.nodeCount >= 200 && r.edgeCount >= 400);
  const d = openDb(dbPath); assert(d);
  const st = d.stats(); assert.strictEqual(st.nodeCount, r.nodeCount);
  assert.strictEqual(st.edgeCount, r.edgeCount);
  assert.strictEqual(d.getNode('天机在命宫').type, 'star_palace');
  assert.strictEqual(d.getNode('major_star:天机').label, '天机');
  assert(d.neighbors('命宫', 1).nodes.length > 10);
  assert(d.neighbors('命宫', 2).nodes.length > d.neighbors('命宫', 1).nodes.length);
  const p = d.pathBetween('天机', '财帛宫'); assert(p.found && p.hops >= 1);
  assert(d.queryByKeyword('化忌').some(n => n.label === '化忌入命宫'));
  const sub = d.chartSubgraph(c1);
  assert(sub.placements.length >= 14, '落宫命中 ' + sub.placements.length);
  assert(sub.duanyu.length > 6, '断语命中 ' + sub.duanyu.length);
  d.close(); fs.rmSync(tmp, { recursive: true, force: true }); });
// query.js DB 优先 + JSON 回退
t('query 后端 DB优先/JSON回退', () => {
  assert.strictEqual(Q.backend(), 'sqlite');
  assert.strictEqual(Q.explainNode('天机').backend, 'sqlite');
  const out = execFileSync(process.execPath, ['-e',
    "const Q=require('./graph/query');const s=Q.chartSubgraph(require('./engine/cast').castChart({date:'1985-07-04',time:'20:10',gender:'male',city:'上海'}));console.log(Q.backend(),s.backend,s.duanyu.length,s.placements.length)"],
    { cwd: path.join(__dirname, '..'), env: { ...process.env, ZIWEI_GRAPH_DB: 'none' }, encoding: 'utf8' });
  const [b1, b2, duanyu, placements] = out.trim().split(' ');
  assert.strictEqual(b1, 'json'); assert.strictEqual(b2, 'json');
  assert(Number(duanyu) > 6 && Number(placements) >= 14, out); });
// 图谱
t('图谱 explain/path/query', () => { assert(Q.explainNode('天机').found);
  assert(Q.explainNode('化忌入命宫').found);
  const p = Q.pathBetween('命宫', '财帛宫'); assert(p.found && p.hops >= 1);
  assert(Q.queryGraph('天机在命宫怎么样').found);
  assert(!Q.explainNode('不存在的星').found); });
t('chart_subgraph 含落宫与断语', () => { const s = Q.chartSubgraph(c1);
  assert(s.nodes.length > 50); assert(s.placements.length >= 14);
  assert(s.duanyu.length > 6, '断语 ' + s.duanyu.length); });
// MCP 工具层（接口不变）
t('MCP 五工具', () => { assert.strictEqual(TOOLS.length, 5);
  assert(callTool('cast_chart', { date: '1985-07-04', time: '20:10', gender: 'male', city: '上海' }).palaces.length === 12);
  assert(callTool('explain_node', { name: '化忌' }).found);
  assert(callTool('query_graph', { question: '化忌入命宫' }).found);
  assert(callTool('path_between', { a: '天机', b: '财帛宫' }).found);
  const sub = callTool('chart_subgraph', { date: '1985-07-04', time: '20:10', gender: 'male', city: '上海' });
  assert(sub.duanyu.length > 6 && sub.placements.length >= 14); });
// 报告
t('模板报告结构与护栏', () => { const r = templateReport(c1);
  for (const k of ['本命总览', '事业财运', '感情婚姻', '健康', '大限流年', '命盘依据', '图谱引用', '娱乐参考', '未落库', '天机在命宫'])
    assert(r.includes(k), 'missing ' + k); });

// 上游核心资料全量摄入
t('上游摄入规模与授权分层', () => { const g = Q.load();
  assert(g.nodes.length >= 28000, g.nodes.length); assert(g.edges.length >= 30000, g.edges.length);
  const by = {}; g.nodes.forEach(n => by[n.type] = (by[n.type] || 0) + 1);
  assert.strictEqual(by.class_note, 26337, '课堂笔记 ' + by.class_note);
  assert.strictEqual(by.quote, 1848, '原话 ' + by.quote);
  assert(by.ancient_text >= 70 && by.pattern >= 79, JSON.stringify(by));
  const quotes = g.nodes.filter(n => n.type === 'quote');
  assert(quotes.every(n => n.license === 'CC-BY-NC-SA-4.0' && n.commercial === false));
  assert(g.nodes.filter(n => n.type === 'class_note').every(n => n.license === 'CC-BY-4.0'));
  assert(g.nodes.filter(n => n.type === 'ancient_text').every(n => n.license === 'public-domain'));
  assert(g.meta.ingest_stats.class_notes_matched > 10000, '笔记挂载 ' + g.meta.ingest_stats.class_notes_matched); });
t('FTS 全文检索与商用过滤', () => { const d = openDb(); assert(d);
  const hits = d.queryByKeyword('三方四正', 10); assert(hits.length >= 5, hits.length);
  const commercial = d.queryByKeyword('三方四正', 10, { commercialOnly: true });
  assert(commercial.every(n => n.commercial !== false && n.type !== 'quote'));
  const s = d.chartSubgraph(c1);
  assert(s.ancient.total > 10 && s.class_notes.total > 1000,
    `ancient ${s.ancient.total} notes ${s.class_notes.total}`);
  d.close(); });


// 大脑第三步：局面检索
t('局面特征提取含矛盾信号', () => { const sit = CR.extractSituationFeatures(c1);
  assert(sit.contradictions.some(c => c.type === '禄忌同宫'), JSON.stringify(sit.contradictions));
  assert(sit.features.some(f => f.key === 'pattern:机月同梁'));
  assert(sit.features.some(f => f.key === 'sihua-palace:化忌@命宫')); });
t('相似案例召回可溯源', () => { const r = CR.retrieveSimilarCases(c1, { topK: 5, question: '今年换工作财运怎么样' });
  assert.strictEqual(r.total, 50); assert(r.cases.length >= 3);
  assert(r.cases.every(c => c.id && c.source && c.license && c.matchedFeatures.length));
  assert(r.cases[0].score >= r.cases[r.cases.length - 1].score);
  const txt = CR.formatCasesForPrompt(r);
  assert(txt.includes('只借推理方式') && txt.includes(r.cases[0].id)); });
t('模板报告含案例类比', () => { const r = templateReport(c1);
  assert(r.includes('相似案例类比') && r.includes('case-')); });

// 大脑第四步：预测账本验证闭环
t('预测账本记录/回访/分档命中率', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ziwei-ledger-'));
  const file = path.join(tmp, 'ledger.json');
  const L = createLedger({ filePath: file });
  const a = L.addPrediction({ statement: '2027年上半年换工作', confidence: '高', eventType: '事业',
    window: { start: '2027-01-01', end: '2027-06-30' },
    provenance: { methodologyVersion: 'brain-v1', caseIds: ['case-001'], graphRefs: ['官禄宫'], chartBasis: '官禄宫天机化权' },
    birth: { date: '1985-07-04', gender: 'male', city: '上海' } }, new Date('2026-12-19'));
  assert.strictEqual(a.confidence, 'high'); assert.strictEqual(a.reviewAt.slice(0, 10), '2027-06-30');
  const b = L.addPrediction({ statement: '明年财运有进账', confidence: 'low', reviewAt: '2027-12-31' });
  const c = L.addPrediction({ statement: '下月有桃花', confidence: '中', reviewAt: '2027-01-31' });
  // 出生信息不落库
  const raw = fs.readFileSync(file, 'utf8');
  assert(!raw.includes('1985-07-04') && !raw.includes('上海') && !raw.includes('gender'), '账本泄漏出生信息');
  // 到期回访清单
  assert.strictEqual(L.dueForReview(new Date('2027-02-01')).length, 1);
  assert.strictEqual(L.dueForReview(new Date('2028-01-01')).length, 3);
  L.recordReview(a.id, { outcome: 'hit', feedbackGrade: 'fact' });
  L.recordReview(b.id, { outcome: 'miss', attribution: 'imagery', feedbackGrade: 'feeling' });
  L.recordReview(c.id, { outcome: 'partial', attribution: 'timing' });
  assert.throws(() => L.recordReview(a.id, { outcome: 'hit' }), /已回访/);
  assert.throws(() => L.addPrediction({ statement: 'x', confidence: '高' }), /回访时间/);
  const st = L.stats(new Date('2028-01-01'));
  assert.strictEqual(st.total, 3); assert.strictEqual(st.reviewed, 3); assert.strictEqual(st.due, 0);
  assert.strictEqual(st.byConfidence.high.weightedHitRate, 1);
  assert.strictEqual(st.byConfidence.low.weightedHitRate, 0);
  assert.strictEqual(st.byConfidence.medium.weightedHitRate, 0.5);
  assert.strictEqual(st.calibration.calibrated, true);
  assert.strictEqual(st.byAttribution.imagery, 1); assert.strictEqual(st.byAttribution.timing, 1);
  // 重开账本数据仍在（本地JSON持久化）
  assert.strictEqual(createLedger({ filePath: file }).list({ status: 'reviewed' }).length, 3);
  fs.rmSync(tmp, { recursive: true, force: true }); });

console.log(`\n全部 ${pass} 项测试通过`);
