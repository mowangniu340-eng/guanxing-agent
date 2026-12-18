// 观星阁分析层：时间意图识别、流年/流月/流日干支与四化落宫、合盘事实、
// 模板三层回答（宜/慎/注意事项）与 AI 提示词。确定性计算，不用 LLM 算盘。
// 口径：流年/流月按农历（Intl 中国历，失败时节气近似），流日按干支历（JDN）。
// 出生信息仅在请求内存处理，不落库。

export const DISCLAIMER = '传统文化学习与娱乐参考，不构成医疗、投资、婚嫁等重大决策依据。';
export const PALACES = ['命宫','兄弟宫','夫妻宫','子女宫','财帛宫','疾厄宫','迁移宫','仆役宫','交友宫','官禄宫','田宅宫','福德宫','父母宫'];
const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
const MUTAGENS = ['化禄','化权','化科','化忌'];
// 十干四化表（禄/权/科/忌）：甲廉破武阳 乙机梁紫阴 丙同机昌廉 丁阴同机巨 戊贪阴右机
// 己武贪梁曲 庚阳武阴同 辛巨阳曲昌 壬梁紫左武 癸破巨阴贪
export const SIHUA_TABLE = {
  甲:['廉贞','破军','武曲','太阳'], 乙:['天机','天梁','紫微','太阴'],
  丙:['天同','天机','文昌','廉贞'], 丁:['太阴','天同','天机','巨门'],
  戊:['贪狼','太阴','右弼','天机'], 己:['武曲','贪狼','天梁','文曲'],
  庚:['太阳','武曲','太阴','天同'], 辛:['巨门','太阳','文曲','文昌'],
  壬:['天梁','紫微','左辅','武曲'], 癸:['破军','巨门','太阴','贪狼'],
};

/* ---------- 日期与干支 ---------- */
export const pad = n => String(n).padStart(2, '0');
export const fmtDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function parseDate(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
  return isNaN(d) ? null : d;
}
export function todayShanghai() {
  // Worker 时区为 UTC；“今天”按 Asia/Shanghai
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return parseDate(parts) || new Date();
}
export const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12), y2 = y + 4800 - a, m2 = m + 12 * a - 3;
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4)
    - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
}
export function dayGanzhi(d) { // 已与 iztro 校对：2026-12-18=丙寅，1985-07-04=甲辰
  const i = (jdn(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) + 49) % 60;
  return STEMS[i % 10] + BRANCHES[i % 12];
}
const yearGanzhiOf = y => STEMS[((y - 4) % 10 + 10) % 10] + BRANCHES[((y - 4) % 12 + 12) % 12];
const CN_NUM = { '正':1,'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10,'十一':11,'十二':12,'冬':11,'腊':12 };
function lunarOf(d) {
  try {
    const parts = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { timeZone: 'UTC',
      year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(d);
    const get = t => parts.find(p => p.type === t)?.value || '';
    const monthRaw = get('month').replace('月', '');
    const leap = monthRaw.includes('闰');
    const month = CN_NUM[monthRaw.replace('闰', '')];
    const year = Number(get('relatedYear'));
    if (year && month) return { year, month, leap, day: Number(get('day')) || null };
  } catch { /* 落到节气近似 */ }
  return null;
}
// 节气近似（Intl 不可用时）：立春起寅月，逐月约在下列日期换月
const TERM_STARTS = [[2,4,'寅'],[3,6,'卯'],[4,5,'辰'],[5,6,'巳'],[6,6,'午'],[7,7,'未'],
  [8,8,'申'],[9,8,'酉'],[10,8,'戌'],[11,7,'亥'],[12,7,'子'],[1,6,'丑']];
function approxYearMonth(d) {
  const y = d.getUTCFullYear(), md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  const lunarYear = md < 204 ? y - 1 : y; // 立春近似
  let branch = '丑';
  for (const [m, day, b] of TERM_STARTS) if (md >= m * 100 + day) branch = b;
  if (md < 106) branch = '子';
  return { year: lunarYear, monthBranch: branch, approx: true };
}
export function yearMonthGanzhi(d) {
  const lunar = lunarOf(d);
  let year, monthBranch, approx = false;
  if (lunar) { year = lunar.year; monthBranch = BRANCHES[(lunar.month + 1) % 12]; } // 正月寅
  else ({ year, monthBranch, approx } = approxYearMonth(d));
  const yg = yearGanzhiOf(year);
  // 五虎遁：甲己丙寅起、乙庚戊寅、丙辛庚寅、丁壬壬寅、戊癸甲寅
  const firstStem = { 甲:'丙',己:'丙',乙:'戊',庚:'戊',丙:'庚',辛:'庚',丁:'壬',壬:'壬',戊:'甲',癸:'甲' }[yg[0]];
  const monthIdx = (BRANCHES.indexOf(monthBranch) - 2 + 12) % 12; // 寅=0
  const monthStem = STEMS[(STEMS.indexOf(firstStem) + monthIdx) % 10];
  return { year: yg, month: monthStem + monthBranch, lunar, approx };
}

/* ---------- 四化落宫 ---------- */
export function starPalaceMap(chart) {
  const map = {};
  (chart?.palaces || []).forEach(p => {
    [...(p.majorStars || []), ...(p.minorStars || [])].forEach(s => { map[s.name] = p.name; });
    (p.adjectiveStars || []).forEach(n => { if (!map[n]) map[n] = p.name; });
  });
  return map;
}
export function sihuaForStem(stem, chart) {
  const loc = chart ? starPalaceMap(chart) : {};
  return (SIHUA_TABLE[stem] || []).map((star, i) => ({
    star, mutagen: MUTAGENS[i], palace: loc[star] || null }));
}
const palaceOf = (chart, name) => (chart?.palaces || []).find(p => p.name === name)
  || (name === '仆役宫' ? (chart?.palaces || []).find(p => p.name === '交友宫') : null);
const majorOf = (chart, name) => (palaceOf(chart, name)?.majorStars || []).map(s => s.name);

/* ---------- 时间意图 ---------- */
export function timeIntent(question = '') {
  const q = String(question);
  if (/下周|下一周/.test(q)) return { scope: 'week', label: '下周（七日）', offsetDays: 7 };
  if (/本周|这周|这一周|一周|七天|7天|近几日|这几天/.test(q))
    return { scope: 'week', label: '本周（今日起七日）', offsetDays: 0 };
  if (/明日|明天|次日/.test(q)) return { scope: 'day', label: '明日', offsetDays: 1 };
  if (/昨日|昨天/.test(q)) return { scope: 'day', label: '昨日', offsetDays: -1 };
  if (/今天|今日|流日|当日|今日运势|日运/.test(q)) return { scope: 'day', label: '今日', offsetDays: 0 };
  if (/本月|这个月|流月|月运|当月|下个月|下月/.test(q))
    return { scope: 'month', label: /下/.test(q) ? '下月' : '本月', offsetMonths: /下个月|下月/.test(q) ? 1 : 0 };
  if (/明年/.test(q)) return { scope: 'year', label: '明年', offsetYears: 1 };
  if (/今年|流年|年运|本年|这一年/.test(q)) return { scope: 'year', label: '今年', offsetYears: 0 };
  return null;
}
function shiftDate(base, intent) {
  let d = new Date(base);
  if (intent?.offsetDays) d = addDays(d, intent.offsetDays);
  if (intent?.offsetMonths) d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + intent.offsetMonths, 15, 12));
  if (intent?.offsetYears) d = new Date(Date.UTC(d.getUTCFullYear() + intent.offsetYears, 5, 15, 12));
  return d;
}

/* ---------- 流层叠加 ---------- */
const GOOD_PALACES = ['命宫','财帛宫','官禄宫','福德宫','迁移宫'];
const TENSE_PALACES = ['命宫','疾厄宫','夫妻宫','财帛宫','官禄宫'];
function layerOf(name, ganzhi, chart, date) {
  return { layer: name, date: date ? fmtDate(date) : undefined, ganzhi,
    stem: ganzhi[0], branch: ganzhi[1], sihua: sihuaForStem(ganzhi[0], chart) };
}
function overlayNotes(chart, layers) {
  const notes = [];
  const natalJi = chart?.sihua?.find(s => s.mutagen === '化忌');
  const natalLu = chart?.sihua?.find(s => s.mutagen === '化禄');
  for (const l of layers) for (const s of l.sihua) {
    if (!s.palace) continue;
    if (s.mutagen === '化忌' && natalJi && s.palace === natalJi.palace)
      notes.push(`${l.layer}化忌与生年化忌同入${s.palace}（忌叠忌，该领域宜保守）`);
    if (s.mutagen === '化禄' && natalLu && s.palace === natalLu.palace)
      notes.push(`${l.layer}化禄与生年化禄同入${s.palace}（禄叠禄，助力集中）`);
    if (s.mutagen === '化忌' && GOOD_PALACES.includes(s.palace) && s.palace !== natalJi?.palace)
      notes.push(`${l.layer}${s.star}化忌入${s.palace}，该领域易有纠结耗损`);
    if (s.mutagen === '化禄' && GOOD_PALACES.includes(s.palace))
      notes.push(`${l.layer}${s.star}化禄入${s.palace}，该领域顺遂有助力`);
  }
  return [...new Set(notes)].slice(0, 8);
}
function dayScore(sihua) {
  let score = 0;
  for (const s of sihua) {
    if (!s.palace) continue;
    if (s.mutagen === '化禄' && GOOD_PALACES.includes(s.palace)) score += 2;
    if (s.mutagen === '化权' && ['命宫','官禄宫'].includes(s.palace)) score += 1;
    if (s.mutagen === '化科' && ['命宫','官禄宫','父母宫'].includes(s.palace)) score += 1;
    if (s.mutagen === '化忌' && TENSE_PALACES.includes(s.palace)) score -= 2;
    else if (s.mutagen === '化忌') score -= 1;
  }
  return score;
}
export function flowFor(chart, baseDate, intent) {
  const target = shiftDate(baseDate, intent);
  const ym = yearMonthGanzhi(target);
  const layers = [layerOf('流年', ym.year, chart, target)];
  if (intent.scope !== 'year') layers.push(layerOf('流月', ym.month, chart, target));
  let week = null;
  if (intent.scope === 'day') layers.push(layerOf('流日', dayGanzhi(target), chart, target));
  if (intent.scope === 'week') {
    week = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(baseDate, (intent.offsetDays || 0) + i), gz = dayGanzhi(d), sihua = sihuaForStem(gz[0], chart);
      const score = dayScore(sihua);
      return { date: fmtDate(d), ganzhi: gz, sihua, score,
        tag: score >= 2 ? '吉' : score <= -2 ? '慎' : '平',
        luPalace: sihua[0].palace, jiPalace: sihua[3].palace };
    });
    const wk0 = addDays(baseDate, intent.offsetDays || 0);
    layers.push(layerOf('流日', dayGanzhi(wk0), chart, wk0));
  }
  return { intent, date: fmtDate(target), baseDate: fmtDate(baseDate),
    lunar: ym.lunar, approx: ym.approx || undefined, layers, week,
    overlay: overlayNotes(chart, layers),
    note: '流年/流月按农历、流日按干支历；四化落宫为叠加本命盘位置。' };
}
export function flowEntities(flow) {
  const set = new Set(['流年','流月','流日']);
  for (const l of flow?.layers || []) for (const s of l.sihua) {
    set.add(s.star); set.add(s.mutagen);
    if (s.palace) { set.add(`${s.mutagen}入${s.palace}`); set.add(`${s.star}在${s.palace}`); set.add(s.palace); }
  }
  return [...set];
}

/* ---------- 每日运势（/api/daily 与 analyze 今日共用） ---------- */
const PALACE_ADVICE = {
  命宫:['主动推进、定调拍板','冲动争执、硬碰硬'], 兄弟宫:['与朋友同辈协作、请人搭把手','为朋友担保借贷'],
  夫妻宫:['陪伴沟通、把话说开','翻旧账、冷战试探'], 子女宫:['陪孩子/晚辈、做创意产出','对晚辈过度干预'],
  财帛宫:['谈钱、收款、整理账目','冲动消费、投机下注'], 疾厄宫:['规律作息、体检复查','熬夜硬撑、忽视小不适'],
  迁移宫:['出门办事、见人拓展','远行赶路、与人起冲突'], 仆役宫:['托付协作、经营人脉','轻信口头承诺'],
  交友宫:['托付协作、经营人脉','轻信口头承诺'], 官禄宫:['推进工作、汇报争取','揽超出负荷的活'],
  田宅宫:['整理居所、处理家务房产','大额置业仓促签约'], 福德宫:['休息充电、兴趣爱好','钻牛角尖、情绪内耗'],
  父母宫:['请教长辈、上级沟通、办文书','与长辈上级顶撞'],
};
const STAR_ADVICE = { // 无命盘时按化禄/化忌星性给通用宜慎
  紫微:'宜定方向、做决策', 天机:'宜动脑策划、灵活变通', 太阳:'宜公开表达、争取曝光',
  武曲:'宜谈钱落实、果断执行', 天同:'宜协调关系、享受生活', 廉贞:'宜守规矩、处理人际分寸',
  天府:'宜守成积累、稳扎稳打', 太阴:'宜幕后筹备、照顾家人', 贪狼:'宜社交应酬、尝试新事',
  巨门:'宜把话说清、核对信息', 天相:'宜协调斡旋、按流程走', 天梁:'宜请教长辈、养生调理',
  七杀:'宜攻坚突破、速战速决', 破军:'宜求变更新、断舍离', 文昌:'宜文书学习、签约核对',
  文曲:'宜表达创作、沟通才艺', 左辅:'宜请人帮忙、团队协作', 右弼:'宜请人帮忙、团队协作',
};
const LUCKY = { 甲:['绿色','东方','3、8'],乙:['绿色','东方','3、8'],丙:['红色','南方','2、7'],
  丁:['红色','南方','2、7'],戊:['黄色','中央','5、0'],己:['黄色','中央','5、0'],
  庚:['白色','西方','4、9'],辛:['白色','西方','4、9'],壬:['黑色/蓝色','北方','1、6'],癸:['黑色/蓝色','北方','1、6'] };
export function dailyFortune(date, chart = null) {
  const gz = dayGanzhi(date), ym = yearMonthGanzhi(date);
  const sihua = sihuaForStem(gz[0], chart);
  const lu = sihua[0], ji = sihua[3];
  const yi = [], shen = [];
  if (chart && lu.palace) yi.push(`${lu.star}化禄入${lu.palace}：宜${PALACE_ADVICE[lu.palace]?.[0] || '顺势推进'}`);
  else if (STAR_ADVICE[lu.star]) yi.push(`${lu.star}化禄：${STAR_ADVICE[lu.star]}`);
  if (chart && sihua[2].palace) yi.push(`${sihua[2].star}化科入${sihua[2].palace}：宜${PALACE_ADVICE[sihua[2].palace]?.[0] || '求名求稳'}`);
  if (chart && ji.palace) shen.push(`${ji.star}化忌入${ji.palace}：慎${PALACE_ADVICE[ji.palace]?.[1] || '纠结耗损'}`);
  else shen.push(`${ji.star}化忌：忌纠结内耗，${(STAR_ADVICE[ji.star] || '宜稳').replace(/^宜/, '')}也要留分寸`);
  const score = chart ? dayScore(sihua) : 0;
  const tag = score >= 2 ? '吉' : score <= -2 ? '慎' : '平';
  const [color, direction, number] = LUCKY[gz[0]];
  return { date: fmtDate(date), ganzhi: gz, stem: gz[0], branch: gz[1],
    yearGanzhi: ym.year, monthGanzhi: ym.month, lunar: ym.lunar, sihua,
    personalized: !!chart, tag, score: chart ? score : undefined, yi, shen,
    oneLiner: chart
      ? `${gz}日，${lu.star}化禄入${lu.palace || '—'}、${ji.star}化忌入${ji.palace || '—'}：${tag === '吉' ? '顺势推进、把力气用在禄宫' : tag === '慎' ? '以守为主、忌宫之事缓一缓' : '平稳推进、避开忌宫纠结'}。`
      : `${gz}日，${lu.star}化禄、${ji.star}化忌：顺禄星之势、避忌星纠结。`,
    lucky: { color, direction, number, note: '按日干五行取的娱乐提示' },
    disclaimer: DISCLAIMER };
}

/* ---------- 话题与无关问题 ---------- */
const TOPICS = [
  [/事业|工作|职场|升职|跳槽|创业|老板|同事/, ['官禄宫','命宫','迁移宫'], '事业'],
  [/财运|赚钱|收入|投资|理财|生意|破财/, ['财帛宫','命宫','福德宫'], '财运'],
  [/感情|婚姻|桃花|恋爱|对象|夫妻|离婚|结婚/, ['夫妻宫','命宫','福德宫'], '感情'],
  [/健康|身体|生病|疾病|寿命/, ['疾厄宫','命宫','福德宫'], '健康'],
  [/学业|考试|学习|读书|升学/, ['官禄宫','父母宫','命宫'], '学业'],
  [/人际|朋友|贵人|小人|合作/, ['仆役宫','兄弟宫','命宫'], '人际'],
  [/家庭|父母|孩子|子女|房产|买房/, ['田宅宫','父母宫','子女宫'], '家庭'],
  [/性格|天赋|适合|命格|格局|命盘分析|整体|一生/, ['命宫','福德宫','官禄宫'], '命盘总论'],
];
export function topicOf(question = '') {
  for (const [re, palaces, name] of TOPICS) if (re.test(question)) return { name, palaces };
  return { name: '命盘总论', palaces: ['命宫','官禄宫','财帛宫'] };
}
export const isUnrelated = q =>
  /天气|股票代码|股价|新闻|翻译|写代码|编程|菜谱|汇率|比分|航班|快递/.test(String(q || ''))
  && !/命盘|运势|紫微|宫|星|财运|事业|感情/.test(String(q || ''));

/* ---------- 合盘事实 ---------- */
function branchRelation(a, b) {
  if (!a || !b) return null;
  const d = (BRANCHES.indexOf(a) - BRANCHES.indexOf(b) + 12) % 12;
  return d === 0 ? '同宫（同支）' : d === 6 ? '对冲（六冲）'
    : d === 4 || d === 8 ? '三合' : d === 3 || d === 9 ? '相刑' : d === 2 || d === 10 ? '相害/相破' : '平';
}
export function hemingFacts(a, b) {
  const locA = starPalaceMap(a), locB = starPalaceMap(b);
  const brief = c => ({ mingStars: majorOf(c, '命宫'), mingBranch: c?.soulPalaceBranch,
    fuqiStars: majorOf(c, '夫妻宫'), fuqiBranch: palaceOf(c, '夫妻宫')?.stemBranch?.slice(-1),
    fiveElementsClass: c?.fiveElementsClass, patterns: (c?.patterns || []).map(p => p.name),
    sihua: c?.sihua || [] });
  const A = brief(a), B = brief(b);
  const cross = (from, locTo, dir) => (from.sihua || []).map(s => ({
    direction: dir, star: s.star, mutagen: s.mutagen, fromPalace: s.palace, toPalace: locTo[s.star] || null }));
  const sihuaCross = [...cross(A, locB, 'A→B'), ...cross(B, locA, 'B→A')];
  const echo = [];
  A.mingStars.forEach(s => { if (B.fuqiStars.includes(s)) echo.push(`A命宫主星${s}正是B夫妻宫主星（互照）`); });
  B.mingStars.forEach(s => { if (A.fuqiStars.includes(s)) echo.push(`B命宫主星${s}正是A夫妻宫主星（互照）`); });
  A.fuqiStars.forEach(s => { if (B.fuqiStars.includes(s)) echo.push(`双方夫妻宫同见${s}`); });
  return { a: A, b: B, sihuaCross, echo,
    mingBranchRelation: branchRelation(A.mingBranch, B.mingBranch),
    fuqiBranchRelation: branchRelation(A.fuqiBranch, B.fuqiBranch),
    note: '四化互入=一方生年四化之星在对方盘中的落宫；互照=命宫/夫妻宫主星彼此呼应。' };
}
export function hemingEntities(facts) {
  const set = new Set(['合盘','夫妻宫','命宫']);
  [...(facts?.a?.fuqiStars || []), ...(facts?.b?.fuqiStars || [])]
    .forEach(s => { set.add(`${s}在夫妻宫（合盘）`); set.add(`${s}在夫妻宫`); set.add(s); });
  (facts?.sihuaCross || []).forEach(s => { set.add(s.star); set.add(s.mutagen);
    if (s.toPalace) set.add(`${s.mutagen}入${s.toPalace}`); });
  return [...set];
}

/* ---------- keyPoints 规范化（供前端盘面标注） ---------- */
const validPalace = p => PALACES.includes(p);
export function normalizeKeyPoints(pts, fallback = []) {
  const list = (Array.isArray(pts) && pts.length ? pts : fallback).slice(0, 4);
  return list.map((k, i) => {
    const fb = fallback[i] || {};
    const palaces = [...new Set([...(k.palaces || []), ...(k.palaces?.length ? [] : fb.palaces || [])])]
      .filter(validPalace).slice(0, 4);
    const arrows = [...(k.arrows || []), ...(k.arrows?.length ? [] : fb.arrows || [])]
      .filter(x => x && validPalace(x.from) && validPalace(x.to) && x.from !== x.to)
      .map(x => ({ from: x.from, to: x.to, type: String(x.type || '化禄').slice(0, 6) })).slice(0, 4);
    return { title: String(k.title || fb.title || '要点'), tag: ['吉','平','慎'].includes(k.tag) ? k.tag : (fb.tag || '平'),
      verdict: String(k.verdict || fb.verdict || ''), detail: String(k.detail || fb.detail || ''),
      palaces: palaces.length ? palaces : ['命宫'], arrows };
  });
}
const arrow = (to, type, from = '命宫') => (to ? [{ from: to === from ? (to === '命宫' ? '迁移宫' : '命宫') : from, to, type }] : []);
const evText = (evidence, match) => {
  const all = [...(evidence?.placements || []), ...(evidence?.duanyu || []),
    ...(evidence?.heming || []), ...(evidence?.patterns || [])];
  return (match ? all.find(e => match.test(e.label || '')) : all[0])?.text || '';
};

/* ---------- 模板三层回答 ---------- */
export function templateTimeAnswer(chart, evidence, flow, daily) {
  const focus = flow.layers[flow.layers.length - 1];
  const lu = focus.sihua[0], quan = focus.sihua[1], ke = focus.sihua[2], ji = focus.sihua[3];
  const weekBest = flow.week ? [...flow.week].sort((x, y) => y.score - x.score)[0] : null;
  const weekWorst = flow.week ? [...flow.week].sort((x, y) => x.score - y.score)[0] : null;
  const pts = [
    { title: `宜：${focus.layer}${focus.ganzhi} ${lu.star}化禄入${lu.palace || '—'}`,
      tag: '吉', palaces: [lu.palace, ke.palace].filter(Boolean),
      arrows: [...arrow(lu.palace, '化禄'), ...arrow(ke.palace, '化科')],
      verdict: `说人话：${flow.intent.label}顺着${lu.palace || '化禄'}的方向发力最顺，${ke.star}化科入${ke.palace || '—'}利名声文书。`,
      detail: `${flow.layers.map(l => `${l.layer}${l.ganzhi}（${l.sihua.map(s => `${s.star}${s.mutagen}入${s.palace || '—'}`).join('、')}）`).join('；')}。${evText(evidence, new RegExp(`化禄入${lu.palace}`))}` },
    { title: `慎：${ji.star}化忌入${ji.palace || '—'}`,
      tag: '慎', palaces: [ji.palace].filter(Boolean), arrows: arrow(ji.palace, '化忌'),
      verdict: `说人话：${ji.palace || '化忌'}这一块容易纠结耗损，重要决定缓一缓、不硬碰。`,
      detail: `${flow.overlay.join('；') || '与本命四化无明显叠加。'}${evText(evidence, new RegExp(`化忌入${ji.palace}`))}` },
    { title: '注意事项',
      tag: ji.palace === '疾厄宫' || ji.palace === '命宫' ? '慎' : '平',
      palaces: [...new Set([quan.palace, ji.palace].filter(Boolean))],
      arrows: arrow(quan.palace, '化权'),
      verdict: weekBest
        ? `说人话：七日里${weekBest.date}（${weekBest.ganzhi}）相对最顺，${weekWorst.date}（${weekWorst.ganzhi}）相对宜守；逐日一览见下方。`
        : `说人话：${daily?.oneLiner || '禄宫顺势、忌宫保守，重大事项不凭单日流日定夺。'}`,
      detail: `化权${quan.star}入${quan.palace || '—'}主掌控与责任，宜把精力放在能落地的事上；健康、投资、婚嫁不作确定性断言。` },
  ];
  return { conclusion: `${flow.intent.label}${focus.layer}${focus.ganzhi}，${lu.star}化禄入${lu.palace || '—'}、${ji.star}化忌入${ji.palace || '—'}，宜顺禄宫、慎忌宫。`,
    plain: `说人话：${flow.intent.label}不是吉凶定局，而是力气往哪使、哪儿别较劲的提示。`,
    keyPoints: normalizeKeyPoints(pts) };
}
export function templateGenericAnswer(chart, evidence, question, topic) {
  const ming = majorOf(chart, '命宫');
  const pats = (chart?.patterns || []).map(p => p.name).join('、');
  const sihua = (chart?.sihua || []).map(s => `${s.star}${s.mutagen}入${s.palace}`).join('；');
  const focus = topic.palaces[0];
  const focusStars = majorOf(chart, focus);
  const ji = chart?.sihua?.find(s => s.mutagen === '化忌');
  const lu = chart?.sihua?.find(s => s.mutagen === '化禄');
  const pts = [
    { title: `命宫${ming.join('、') || '无主星（借对宫论）'}${pats ? ` · ${pats}` : ''}`,
      tag: '平', palaces: ['命宫'], arrows: arrow(lu?.palace, '化禄'),
      verdict: `说人话：性格与人生主轴先看命宫${ming.join('、') || '借对宫'}，${chart?.fiveElementsClass || ''}定节奏。`,
      detail: evText(evidence, /在命宫/) || evText(evidence) || '落宫依据见下方图谱引用。' },
    { title: `${topic.name}看${focus}${focusStars.length ? `：${focusStars.join('、')}` : ''}`,
      tag: lu?.palace === focus ? '吉' : ji?.palace === focus ? '慎' : '平',
      palaces: topic.palaces, arrows: [...arrow(lu?.palace, '化禄'), ...arrow(ji?.palace, '化忌')],
      verdict: `说人话：问${topic.name}重点看${topic.palaces.join('、')}，生年四化 ${sihua}。`,
      detail: evText(evidence, new RegExp(`在${focus}|入${focus}`)) || '结合三方四正与四化落点综合看，不单宫定论。' },
    { title: '注意事项', tag: '慎', palaces: [ji?.palace || '命宫'],
      arrows: arrow(ji?.palace, '化忌'),
      verdict: `说人话：化忌落${ji?.palace || '—'}是容易纠结的领域，提前留余地；其余顺势而为。`,
      detail: '健康、投资、婚嫁只作传统文化参考，不作确定性断言；细节与依据见下方引用。' },
  ];
  return { conclusion: `命宫${ming.join('、') || '无主星'}${pats ? `，成${pats}格` : ''}；${sihua}。就${topic.name}论，重点在${focus}。`,
    plain: '说人话：先看命宫定主轴，再看所问领域宫位与四化落点定发力与避坑。',
    keyPoints: normalizeKeyPoints(pts) };
}
export function templateHemingAnswer(facts, evidence) {
  const { a, b, sihuaCross, echo } = facts;
  const luCross = sihuaCross.filter(s => s.mutagen === '化禄');
  const jiCross = sihuaCross.filter(s => s.mutagen === '化忌');
  const jiTense = jiCross.some(s => ['夫妻宫','命宫'].includes(s.toPalace));
  const pts = [
    { title: `命宫/夫妻宫互照：A命${a.mingStars.join('、') || '空宫'}·夫妻${a.fuqiStars.join('、') || '空宫'} / B命${b.mingStars.join('、') || '空宫'}·夫妻${b.fuqiStars.join('、') || '空宫'}`,
      tag: echo.length ? '吉' : '平', palaces: ['命宫','夫妻宫'],
      arrows: [{ from: '命宫', to: '夫妻宫', type: '互照' }],
      verdict: `说人话：${echo.length ? echo.join('；') + '，彼此容易对上频。' : '主星互照不明显，相处更靠后天磨合与沟通方式。'}命宫地支${facts.mingBranchRelation || '—'}。`,
      detail: evText(evidence, /合盘/) || '合盘依据见下方图谱引用（夫妻宫主星合盘断语）。' },
    { title: '四化互入',
      tag: jiTense ? '慎' : luCross.length ? '吉' : '平',
      palaces: [...new Set(sihuaCross.map(s => s.toPalace).filter(Boolean))].slice(0, 4),
      arrows: sihuaCross.filter(s => ['化禄','化忌'].includes(s.mutagen) && s.toPalace)
        .map(s => ({ from: '夫妻宫', to: s.toPalace, type: s.mutagen })).slice(0, 4),
      verdict: `说人话：${luCross.map(s => `${s.direction}化禄入${s.toPalace}`).join('、') || '化禄互入不显'}；${jiCross.map(s => `${s.direction}化忌入${s.toPalace}`).join('、') || '化忌互入不显'}。禄是助力与好感，忌是容易纠结的点。`,
      detail: sihuaCross.map(s => `${s.direction} ${s.star}${s.mutagen}（本盘${s.fromPalace}→对方${s.toPalace || '—'}）`).join('；') },
    { title: '注意事项', tag: jiTense ? '慎' : '平', palaces: ['夫妻宫','福德宫'],
      arrows: arrow(jiCross[0]?.toPalace, '化忌', '夫妻宫'),
      verdict: '说人话：合盘看的是相处模式与磨合点，不判合不合、更不替你们做婚嫁决定；忌入之处提前把规则与期待说清。',
      detail: '感情重大决定请结合现实相处；本解读为传统文化参考，不作确定性断言。' },
  ];
  return { conclusion: `A命宫${a.mingStars.join('、') || '空宫'}、B命宫${b.mingStars.join('、') || '空宫'}，命宫地支${facts.mingBranchRelation || '—'}${echo.length ? '，主星互照' : ''}；化禄互入${luCross.map(s => s.toPalace).join('、') || '不显'}，化忌互入${jiCross.map(s => s.toPalace).join('、') || '不显'}。`,
    plain: '说人话：先看彼此是不是对方要的那种人（互照），再看谁给谁助力、谁在哪儿容易别扭（四化互入）。',
    keyPoints: normalizeKeyPoints(pts) };
}
export function unrelatedAnswer(question) {
  return { conclusion: '这个问题与紫微命盘无关，命盘和图谱里没有对应依据，我不硬套断语。',
    plain: '说人话：问运势、事业、感情、财运等可以结合你的命盘看；这类问题请用对应工具查。',
    keyPoints: normalizeKeyPoints([{ title: '与命盘无关', tag: '平', palaces: ['命宫'], arrows: [],
      verdict: '说人话：换个与命盘相关的问题，我再结合盘面与图谱依据回答。', detail: '' }]) };
}

/* ---------- AI 提示词 ---------- */
export function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history.slice(-6).map(h => ({
    role: h?.role === 'assistant' ? 'assistant' : 'user',
    content: String(h?.content || h?.text || '').slice(0, 500) })).filter(h => h.content);
}
const slimChart = chart => chart && ({
  lunarDate: chart.lunarDate, fiveElementsClass: chart.fiveElementsClass,
  soulPalaceBranch: chart.soulPalaceBranch,
  palaces: (chart.palaces || []).map(p => ({ name: p.name, stemBranch: p.stemBranch,
    major: (p.majorStars || []).map(s => s.name + (s.brightness ? `(${s.brightness})` : '')),
    minor: (p.minorStars || []).map(s => s.name) })),
  sihua: chart.sihua, patterns: (chart.patterns || []).map(p => p.name), horoscope: chart.horoscope,
});
export function buildPrompt({ question, mode, chart, chartB, evidence, flow, facts, topic, history }) {
  const kind = mode === 'heming' ? '合盘分析'
    : flow ? `${flow.intent.label}运势（流层叠加本命）` : `${topic?.name || '命盘'}分析`;
  return `你是紫微斗数传统文化解读助手，做${kind}。铁律：
1. 命盘/流层/合盘事实只能来自给定JSON，绝不改动星曜、宫位、干支、四化落宫；不自行排盘。
2. 结论须有图谱依据；依据没有就明说“依据不足”，不编造古籍、断语或出处。泛问题也要结合命盘实体与依据尽量回答，不轻易回依据不足；与命盘完全无关的问题明说无关、不硬套。
3. 健康/投资/婚嫁不作确定性断言，只给传统文化参考与注意事项。
4. 专业判语与说人话成对出现：conclusion 写专业判语，plain 用大白话复述；keyPoints 的 title 用专业术语，verdict 用人话，detail 里术语后跟人话解释。
只输出JSON（不要代码块）：{"conclusion":"一句专业判语","plain":"说人话：通俗说明","keyPoints":[{"title":"专业短标题","tag":"吉|平|慎","verdict":"一句话人话结论","detail":"2-3句分析，术语跟人话解释","palaces":["涉及宫位，如命宫"],"arrows":[{"from":"命宫","to":"财帛宫","type":"化禄"}]}]}
keyPoints 恰好3个，依次为「宜」「慎」「注意事项」；tag 按吉/平/慎标；palaces/arrows 必须用真实宫名（命宫/兄弟宫/夫妻宫/子女宫/财帛宫/疾厄宫/迁移宫/仆役宫/官禄宫/田宅宫/福德宫/父母宫），arrows 表示四化因果（from 多为命宫或夫妻宫，to 为四化落宫，type 为化禄/化权/化科/化忌），供前端在盘面标注。
${history?.length ? `对话上下文（供理解追问，不可当命盘事实）：${JSON.stringify(history)}\n` : ''}用户问题：${question}
命盘A：${JSON.stringify(slimChart(chart))}
${chartB ? `命盘B：${JSON.stringify(slimChart(chartB))}\n` : ''}${flow ? `流层事实（确定性计算）：${JSON.stringify(flow)}\n` : ''}${facts ? `合盘事实（确定性计算）：${JSON.stringify(facts)}\n` : ''}图谱依据（倪师原话已隔离，不在其中）：${JSON.stringify(evidence).slice(0, 12000)}`;
}
export function parseAiResponse(r) {
  const resp = r?.response ?? r?.result?.response ?? r?.choices?.[0]?.message?.content ?? '';
  let parsed = null;
  if (resp && typeof resp === 'object') parsed = resp;
  else {
    const text = String(resp).replace(/```(?:json)?/g, '');
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { parsed = JSON.parse(m[0]); }
    catch {
      // 模型偶发尾逗号/截断：修复后重试解析，仍失败返回 null 触发上层重试
      try { parsed = JSON.parse(m[0].replace(/,\s*([}\]])/g, '$1')); }
      catch { return null; }
    }
  }
  if (!parsed?.conclusion) return null;
  if (!Array.isArray(parsed.keyPoints) || !parsed.keyPoints.length) parsed.keyPoints = [];
  return parsed;
}
