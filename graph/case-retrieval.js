// 局面检索（大脑第三步）：盘面局面特征提取 + 相似案例召回 + 类比引用
// 依据 docs/METHODOLOGY.md：判断力靠案例类比，不靠规则表。检索的不是
// 关键词，而是「局面」——格局、四化落宫、矛盾信号（禄忌同宫/吉煞同宫/
// 化忌冲命/忌叠忌/空宫借星/主星落陷）与时间层叠加。
// 召回案例只借推理方式，不套结论；引用须带 case id 与来源授权。
const fs = require('fs');
const path = require('path');

const MAJOR_STARS = ['紫微','天机','太阳','武曲','天同','廉贞','天府','太阴','贪狼','巨门','天相','天梁','七杀','破军'];
const LUCKY = ['左辅','右弼','文昌','文曲','天魁','天钺','禄存','天马'];
const SHA = ['擎羊','陀罗','火星','铃星','地空','地劫'];
const PALACES = ['命宫','兄弟宫','夫妻宫','子女宫','财帛宫','疾厄宫','迁移宫','仆役宫','官禄宫','田宅宫','福德宫','父母宫'];
const MUTAGENS = ['化禄','化权','化科','化忌'];
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
// 矛盾/局面信号词表（案例文本与盘面共用同一套特征键）
const SIGNAL_TERMS = ['禄忌同宫','吉煞同宫','化忌冲命','忌叠忌','禄叠禄','空宫借星','主星落陷','格局带忌','双忌','自化','冲宫','会照','三方四正','庙旺','落陷','空亡','借星'];
const LAYER_TERMS = ['大限','流年','流月','流日','流时','小限','斗君'];
const THEME_KEYWORDS = {
  '官禄宫':['事业','工作','升职','跳槽','创业','职业'], '财帛宫':['财运','赚钱','投资','收入','破财'],
  '夫妻宫':['婚姻','感情','配偶','结婚','桃花','离婚'], '疾厄宫':['健康','身体','疾病'],
  '田宅宫':['房子','买房','搬家','房产'], '子女宫':['孩子','子女','备孕','怀孕'],
  '迁移宫':['出差','出国','搬迁','外地'], '福德宫':['情绪','精神','福气'],
};
const TYPE_WEIGHT = { pattern:3, contradiction:3, 'sihua-palace':2.5, 'star-palace':2,
  sihua:1.8, signal:2, star:1, palace:1, brightness:0.8, layer:0.6, theme:1.2 };

let _cases = null, _index = null;
function loadCases(file) {
  if (_cases && !file) return _cases;
  const p = file || process.env.ZIWEI_CASES_PATH || path.join(__dirname, 'cases.json');
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  const cases = Array.isArray(raw) ? raw : (raw.cases || []);
  if (!file) { _cases = cases; _index = null; }
  return cases;
}

// 从任意文本（案例描述/推理/结论/用户问题）提取局面特征键
function featuresFromText(text) {
  const t = String(text || '');
  const out = new Map();
  const add = (key, type, label) => { if (!out.has(key)) out.set(key, { key, type, label: label || key, weight: TYPE_WEIGHT[type] || 1 }); };
  for (const s of MAJOR_STARS) if (t.includes(s)) add('star:' + s, 'star', s);
  for (const p of PALACES) if (t.includes(p) || (p.length > 2 && t.includes(p.slice(0, 2)))) add('palace:' + p, 'palace', p);
  for (const m of MUTAGENS) if (t.includes(m)) add('sihua:' + m, 'sihua', m);
  // 星+四化、星在宫、四化入宫 的组合特征（文本中邻近出现即记，粗粒度）
  for (const s of MAJOR_STARS) for (const m of MUTAGENS)
    if (t.includes(s + m) || t.includes(m + s)) add(`sihua-star:${s}${m}`, 'sihua-palace', s + m);
  for (const s of MAJOR_STARS) for (const p of PALACES)
    if (t.includes(s + '在' + p) || t.includes(p + s) || t.includes(s + p)) add(`star-palace:${s}@${p}`, 'star-palace', `${s}在${p}`);
  for (const m of MUTAGENS) for (const p of PALACES)
    if (t.includes(m + '入' + p) || t.includes(p + m) || t.includes(m + p)) add(`sihua-palace:${m}@${p}`, 'sihua-palace', `${m}入${p}`);
  for (const term of SIGNAL_TERMS) if (t.includes(term)) add('signal:' + term, 'signal', term);
  for (const term of LAYER_TERMS) if (t.includes(term)) add('layer:' + term, 'layer', term);
  if (/格局|成格|破格/.test(t)) add('signal:格局', 'signal', '格局');
  return [...out.values()];
}

// 案例特征 = 显式 features（加权）+ 文本提取特征
function caseFeatures(c) {
  const map = new Map();
  for (const f of featuresFromText([c.title, c.situation?.description, c.reasoning, c.conclusion].join(' ')))
    map.set(f.key, f);
  for (const f of (c.situation?.features || [])) {
    for (const ef of featuresFromText(f)) {
      const prev = map.get(ef.key);
      map.set(ef.key, { ...ef, weight: (prev ? prev.weight : ef.weight) * 1.5, explicit: true });
    }
    if (![...map.values()].some(v => v.label === f))
      map.set('term:' + f, { key: 'term:' + f, type: 'signal', label: f, weight: 1.5, explicit: true });
  }
  return [...map.values()];
}

function buildIndex(cases) {
  const df = new Map();
  const enriched = cases.map(c => {
    const feats = caseFeatures(c);
    feats.forEach(f => df.set(f.key, (df.get(f.key) || 0) + 1));
    return { case: c, feats, featMap: new Map(feats.map(f => [f.key, f])) };
  });
  const N = cases.length || 1;
  const idf = k => Math.log(1 + N / (df.get(k) || N));
  return { enriched, idf, N };
}

// 从命盘提取局面特征：格局 / 四化落宫 / 矛盾信号 / 时间层叠加
function extractSituationFeatures(chart, opts = {}) {
  const map = new Map();
  const add = (key, type, label) => {
    const prev = map.get(key);
    map.set(key, { key, type, label: label || key, weight: Math.max(prev?.weight || 0, TYPE_WEIGHT[type] || 1) });
  };
  const contradictions = [];
  const palaces = chart.palaces || [];
  const byName = Object.fromEntries(palaces.map(p => [p.name, p]));
  const branchIdx = p => BRANCHES.indexOf((p.stemBranch || '').slice(-1));

  for (const pat of chart.patterns || []) {
    add('pattern:' + pat.name, 'pattern', '格局·' + pat.name);
    add('signal:格局', 'signal', '格局');
    for (const f of featuresFromText(pat.name + (pat.desc || ''))) add(f.key, f.type, f.label);
  }
  // 生年四化落宫
  const sihuaByPalace = {};
  for (const s of chart.sihua || []) {
    const m = s.mutagen.startsWith('化') ? s.mutagen : '化' + s.mutagen;
    add('sihua:' + m, 'sihua', m);
    add(`sihua-star:${s.star}${m}`, 'sihua-palace', s.star + m);
    add(`sihua-palace:${m}@${s.palace}`, 'sihua-palace', `${m}入${s.palace}`);
    add('palace:' + s.palace, 'palace', s.palace);
    add('star:' + s.star, 'star', s.star);
    (sihuaByPalace[s.palace] = sihuaByPalace[s.palace] || []).push(m);
  }
  for (const [palace, ms] of Object.entries(sihuaByPalace)) {
    if (ms.includes('化禄') && ms.includes('化忌')) {
      add('signal:禄忌同宫', 'contradiction', `禄忌同宫（${palace}）`);
      contradictions.push({ type: '禄忌同宫', palace, detail: `${palace}同见化禄与化忌，吉凶信号冲突，需权衡庙陷与层级` });
    }
  }
  if ((chart.patterns || []).length && (sihuaByPalace['命宫'] || []).includes('化忌')) {
    add('signal:格局带忌', 'contradiction', '格局带忌（化忌入命宫）');
    contradictions.push({ type: '格局带忌', palace: '命宫', detail: '成格而化忌入命宫，格局完整性受损，降为倾向' });
  }
  // 化忌冲命：化忌落宫与命宫对冲
  const ming = byName['命宫'];
  if (ming) for (const s of chart.sihua || []) {
    if (!s.mutagen.includes('忌')) continue;
    const p = byName[s.palace];
    if (p && branchIdx(p) >= 0 && (branchIdx(p) - branchIdx(ming) + 12) % 12 === 6) {
      add('signal:化忌冲命', 'contradiction', `化忌冲命（${s.star}化忌在${s.palace}冲命宫）`);
      contradictions.push({ type: '化忌冲命', palace: s.palace, detail: `${s.star}化忌落${s.palace}，与命宫对冲` });
    }
  }
  // 逐宫：主星落宫/庙陷/空宫/吉煞同宫
  for (const p of palaces) {
    add('palace:' + p.name, 'palace', p.name);
    const majors = p.majorStars || [], minors = p.minorStars || [];
    if (!majors.length) {
      add('signal:空宫借星', 'contradiction', `空宫借星（${p.name}）`);
      if (['命宫','官禄宫','财帛宫','夫妻宫'].includes(p.name))
        contradictions.push({ type: '空宫借星', palace: p.name, detail: `${p.name}无主星，借对宫论，判断降档` });
    }
    for (const s of majors) {
      add('star:' + s.name, 'star', s.name);
      add(`star-palace:${s.name}@${p.name}`, 'star-palace', `${s.name}在${p.name}`);
      if (s.brightness === '庙' || s.brightness === '旺') add('signal:庙旺', 'brightness', '庙旺');
      if (s.brightness === '陷') {
        add('signal:落陷', 'brightness', '落陷');
        add('signal:主星落陷', 'contradiction', `主星落陷（${s.name}在${p.name}）`);
        if (['命宫','官禄宫','财帛宫'].includes(p.name))
          contradictions.push({ type: '主星落陷', palace: p.name, detail: `${s.name}在${p.name}落陷，虚浮不主事` });
      }
    }
    const minorNames = minors.map(s => s.name);
    const hasLucky = minorNames.some(n => LUCKY.includes(n));
    const hasSha = minorNames.some(n => SHA.includes(n));
    if (hasLucky && hasSha) {
      add('signal:吉煞同宫', 'contradiction', `吉煞同宫（${p.name}）`);
      if (['命宫','官禄宫','财帛宫','夫妻宫'].includes(p.name))
        contradictions.push({ type: '吉煞同宫', palace: p.name, detail: `${p.name}吉煞同宫（${minorNames.join('、')}），放大或抵消需权衡` });
    }
    for (const n of minorNames) if (n === '禄存') add('term:禄存', 'signal', '禄存');
  }
  // 时间层叠加：大限/流年四化与生年四化同星叠加（忌叠忌/禄叠禄）
  const horo = chart.horoscope;
  if (horo && !horo.error) {
    const natal = Object.fromEntries((chart.sihua || []).map(s => [s.star, s.mutagen]));
    for (const [layerName, layer] of [['大限', horo.decadal], ['流年', horo.yearly]]) {
      if (!layer) continue;
      add('layer:' + layerName, 'layer', layerName);
      (layer.mutagen || []).forEach((star, i) => {
        const m = MUTAGENS[i]; if (!m || !star) return;
        add('sihua:' + m, 'sihua', m);
        add(`sihua-star:${star}${m}`, 'sihua-palace', star + m);
        if (natal[star] && natal[star].includes(m.slice(1))) {
          const kind = m === '化忌' ? '忌叠忌' : m === '化禄' ? '禄叠禄' : null;
          if (kind) {
            add('signal:' + kind, 'contradiction', `${kind}（${layerName}${star}${m}叠生年）`);
            contradictions.push({ type: kind, palace: null, detail: `${layerName}${star}${m}与生年${m}同星叠加，应期信号加强` });
          }
        }
      });
    }
  }
  // 用户问题主题加权
  if (opts.question) {
    for (const f of featuresFromText(opts.question)) add(f.key, f.type, f.label);
    for (const [palace, kws] of Object.entries(THEME_KEYWORDS))
      if (kws.some(k => opts.question.includes(k))) add('palace:' + palace, 'theme', palace + '（问题主题）');
  }
  const features = [...map.values()].sort((a, b) => b.weight - a.weight);
  return { features, contradictions,
    summary: contradictions.length
      ? '矛盾信号：' + contradictions.map(c => c.detail).join('；')
      : '无显著矛盾信号' };
}

// 相似案例召回：加权 IDF 重叠分，返回匹配特征解释（可溯源）
function retrieveSimilarCases(chartOrFeatures, opts = {}) {
  const cases = opts.cases || loadCases();
  if (!_index || opts.cases) { var index = buildIndex(cases); if (!opts.cases) _index = index; }
  else var index = _index;
  const situation = Array.isArray(chartOrFeatures)
    ? { features: chartOrFeatures, contradictions: [] }
    : extractSituationFeatures(chartOrFeatures, opts);
  const qFeats = situation.features;
  const qNorm = Math.sqrt(qFeats.reduce((a, f) => a + (f.weight * index.idf(f.key)) ** 2, 0)) || 1;
  const topK = opts.topK || 5;
  const scored = index.enriched.map(({ case: c, featMap }) => {
    let raw = 0; const matched = [];
    for (const qf of qFeats) {
      const cf = featMap.get(qf.key);
      if (!cf) continue;
      const s = qf.weight * cf.weight * index.idf(qf.key);
      raw += s; matched.push({ key: qf.key, label: qf.label, type: qf.type, score: +s.toFixed(3) });
    }
    let score = raw / qNorm;
    if (opts.judgmentType && c.judgment_type === opts.judgmentType) score *= 1.25;
    matched.sort((a, b) => b.score - a.score);
    return { id: c.id, title: c.title, judgment_type: c.judgment_type,
      situation: c.situation, reasoning: c.reasoning, conclusion: c.conclusion,
      source: c.source, license: c.license, graph_node: c.graph_node,
      score: +score.toFixed(4), matchedFeatures: matched.slice(0, 8) };
  }).filter(r => r.score > 0 && r.matchedFeatures.length)
    .sort((a, b) => b.score - a.score);
  return { situation, cases: scored.slice(0, topK), total: cases.length };
}

// 类比引用文本块：喂给 LLM / 模板报告。铁律：只借推理方式，不套结论。
function formatCasesForPrompt(retrieval, opts = {}) {
  const list = retrieval.cases || [];
  if (!list.length) return '（案例库无相似局面，判断不引案例，置信度相应降档）';
  const L = ['## 相似案例（类比引用：只借推理方式与权衡维度，不套用案例结论；引用时标注 case id 与来源）'];
  if (retrieval.situation?.summary) L.push('当前盘' + retrieval.situation.summary + '。');
  for (const c of list) {
    L.push(`\n### [${c.id}] ${c.title}（${c.judgment_type}，相似度 ${c.score}；匹配：${c.matchedFeatures.map(m => m.label).join('、')}）`);
    L.push(`- 局面：${String(c.situation?.description || '').slice(0, opts.maxChars || 300)}`);
    L.push(`- 推理：${String(c.reasoning || '').slice(0, opts.maxChars || 300)}`);
    L.push(`- 结论：${String(c.conclusion || '').slice(0, 200)}`);
    L.push(`- 来源：${c.source}（${c.license}）`);
  }
  return L.join('\n');
}

module.exports = { loadCases, featuresFromText, caseFeatures, extractSituationFeatures,
  retrieveSimilarCases, formatCasesForPrompt };
