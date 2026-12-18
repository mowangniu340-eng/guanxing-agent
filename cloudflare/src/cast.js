// 由 ../engine/cast.js 移植为 ESM（逻辑不变）：确定性排盘，iztro(MIT)+真太阳时。
// 确定性排盘引擎封装：基于 iztro（MIT）+ 真太阳时校正。排盘不用 LLM。
import { astro } from 'iztro';

const HOUR_NAMES = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
// 常用城市经度（东经），可由调用方传 longitude 覆盖
const CITY_LONGITUDE = { '北京':116.4,'上海':121.47,'广州':113.26,'深圳':114.06,'成都':104.07,'西安':108.94,'武汉':114.3,'杭州':120.21,'南京':118.8,'重庆':106.55,'天津':117.2,'长沙':112.94,'郑州':113.65,'沈阳':123.43,'哈尔滨':126.63,'乌鲁木齐':87.62,'拉萨':91.14,'昆明':102.71,'台北':121.56,'香港':114.17 };

// 均时差近似（分钟），Spencer 公式
function equationOfTime(date) {
  const start = new Date(date.getFullYear(), 0, 0);
  const doy = Math.floor((date - start) / 86400000);
  const B = (2 * Math.PI / 365) * (doy - 81);
  return 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
}

/** 真太阳时校正：经度差（相对东经120°标准时）+ 均时差 */
function trueSolarTime(date, longitude) {
  const offsetMin = (longitude - 120) * 4 + equationOfTime(date);
  return { corrected: new Date(date.getTime() + offsetMin * 60000), offsetMin: Math.round(offsetMin * 10) / 10 };
}

function hourIndex(hour) { // 23点起为子时(0)，1-2丑(1)...
  return Math.floor(((hour + 1) % 24) / 2);
}

// 格局判定上下文：ctx = { palaces（按地支序）, byName, major/minor/all: 宫名->[星名],
//   branchOf: 宫名->地支, starPalace: 星名->宫名, brightness: 星名->亮度,
//   sihuaPalace: 化禄/化权/化科/化忌->宫名, sanfang(palace)->三方四正宫名[], neighbors(palace)->邻宫[] }
const BRANCH_ORDER = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
function patternContext(palaces, sihua) {
  const sorted = [...palaces].sort((a, b) =>
    BRANCH_ORDER.indexOf(a.stemBranch.slice(-1)) - BRANCH_ORDER.indexOf(b.stemBranch.slice(-1)));
  const idx = Object.fromEntries(sorted.map((p, i) => [p.name, i]));
  const at = (palace, off) => sorted[(idx[palace] + off + 12) % 12].name;
  const major = {}, minor = {}, all = {}, starPalace = {}, brightness = {};
  palaces.forEach(p => {
    major[p.name] = p.majorStars.map(s => s.name);
    minor[p.name] = p.minorStars.map(s => s.name);
    all[p.name] = [...major[p.name], ...minor[p.name], ...(p.adjectiveStars || [])];
    [...p.majorStars, ...p.minorStars].forEach(s => { starPalace[s.name] = p.name;
      if (s.brightness) brightness[s.name] = s.brightness; });
  });
  const sihuaPalace = Object.fromEntries(sihua.map(s => [s.mutagen, s.palace]));
  return { palaces: sorted, major, minor, all, starPalace, brightness, sihuaPalace,
    branchOf: Object.fromEntries(palaces.map(p => [p.name, p.stemBranch.slice(-1)])),
    sanfang: (p) => [p, at(p, 4), at(p, 8), at(p, 6)],       // 本宫+三方+对宫
    neighbors: (p) => [at(p, 1), at(p, 11)],
    inSanfang: (p, star) => [p, at(p, 4), at(p, 8), at(p, 6)].some(x => all[x].includes(star)),
    samePalace: (a, b) => !!starPalace[a] && starPalace[a] === starPalace[b],
    mingHas: (star) => all['命宫'].includes(star),
    mingBranchIn: (branches) => branches.includes(sorted[idx['命宫']].stemBranch.slice(-1)),
  };
}
const bright = (ctx, star) => ['庙', '旺'].includes(ctx.brightness[star]);
// 格局规则（可执行简化判定，通识整理；完整格局库待古籍摄入扩充）
const PATTERN_RULES = [
  { name:'杀破狼', desc:'七杀破军贪狼会照命宫三方，主变动开创',
    test:(c)=>['七杀','破军','贪狼'].every(s=>c.inSanfang('命宫',s)) || ['七杀','破军','贪狼'].some(s=>c.mingHas(s)) },
  { name:'机月同梁', desc:'机月同梁会照命宫三方，宜文职策划',
    test:(c)=>['天机','太阴','天同','天梁'].filter(s=>c.inSanfang('命宫',s)).length>=3 },
  { name:'紫府同宫', desc:'紫微天府同宫，稳重守成', test:(c)=>c.samePalace('紫微','天府') },
  { name:'日月并明', desc:'太阳太阴庙旺会照，主名声显达',
    test:(c)=>bright(c,'太阳') && bright(c,'太阴') },
  { name:'府相朝垣', desc:'天府天相会照命宫三方，稳重得助',
    test:(c)=>c.inSanfang('命宫','天府') && c.inSanfang('命宫','天相') },
  { name:'空宫借星', desc:'命宫无主星，借对宫论', test:(c)=>(c.major['命宫']||[]).length===0 },
  { name:'君臣庆会', desc:'紫微坐命得辅弼会照，格局显达',
    test:(c)=>c.mingHas('紫微') && c.inSanfang('命宫','左辅') && c.inSanfang('命宫','右弼') },
  { name:'辅弼夹命', desc:'左辅右弼夹命宫，贵人扶助',
    test:(c)=>{ const n=c.neighbors('命宫'); return n.some(p=>c.all[p].includes('左辅')) && n.some(p=>c.all[p].includes('右弼')); } },
  { name:'昌曲夹命', desc:'文昌文曲夹命宫，文采学业',
    test:(c)=>{ const n=c.neighbors('命宫'); return n.some(p=>c.all[p].includes('文昌')) && n.some(p=>c.all[p].includes('文曲')); } },
  { name:'魁钺夹命', desc:'天魁天钺夹命宫，贵人提携',
    test:(c)=>{ const n=c.neighbors('命宫'); return n.some(p=>c.all[p].includes('天魁')) && n.some(p=>c.all[p].includes('天钺')); } },
  { name:'禄马交驰', desc:'禄存天马同会，奔波生财',
    test:(c)=>c.samePalace('禄存','天马') || (c.inSanfang('命宫','禄存') && c.inSanfang('命宫','天马')) },
  { name:'双禄朝垣', desc:'化禄禄存同会命宫三方，财禄丰厚',
    test:(c)=>!!c.sihuaPalace['化禄'] && c.sanfang('命宫').includes(c.sihuaPalace['化禄']) && c.inSanfang('命宫','禄存') },
  { name:'三奇嘉会', desc:'化禄化权化科同会命宫三方，名利权俱得',
    test:(c)=>['化禄','化权','化科'].every(h=>c.sihuaPalace[h] && c.sanfang('命宫').includes(c.sihuaPalace[h])) },
  { name:'火贪格', desc:'贪狼火星同宫，主爆发横发', test:(c)=>c.samePalace('贪狼','火星') },
  { name:'铃贪格', desc:'贪狼铃星同宫，主突发机遇', test:(c)=>c.samePalace('贪狼','铃星') },
  { name:'武贪同宫', desc:'武曲贪狼同宫，宜商场开创', test:(c)=>c.samePalace('武曲','贪狼') },
  { name:'巨日同宫', desc:'巨门太阳同宫，以口才名声立身', test:(c)=>c.samePalace('巨门','太阳') },
  { name:'日丽中天', desc:'太阳坐命午宫，光明显达',
    test:(c)=>c.mingHas('太阳') && c.mingBranchIn(['午']) },
  { name:'月朗天门', desc:'太阴坐命亥宫，清贵积富',
    test:(c)=>c.mingHas('太阴') && c.mingBranchIn(['亥']) },
  { name:'石中隐玉', desc:'巨门坐命子午，才华内蕴',
    test:(c)=>c.mingHas('巨门') && c.mingBranchIn(['子','午']) },
  { name:'雄宿朝元', desc:'廉贞坐命寅申，刚毅有为',
    test:(c)=>c.mingHas('廉贞') && c.mingBranchIn(['寅','申']) },
  { name:'英星入庙', desc:'破军坐命子午，开创有成',
    test:(c)=>c.mingHas('破军') && c.mingBranchIn(['子','午']) },
  { name:'七杀朝斗', desc:'七杀坐命寅申子午，将帅之才',
    test:(c)=>c.mingHas('七杀') && c.mingBranchIn(['寅','申','子','午']) },
  { name:'财荫夹印', desc:'天相邻宫见天府天梁，财荫双全',
    test:(c)=>{ const p=c.starPalace['天相']; if(!p) return false; const n=c.neighbors(p);
      return n.some(x=>c.all[x].includes('天府')) && n.some(x=>c.all[x].includes('天梁')); } },
  { name:'羊陀夹忌', desc:'化忌宫邻宫见擎羊陀罗，该领域波折',
    test:(c)=>{ const p=c.sihuaPalace['化忌']; if(!p) return false; const n=c.neighbors(p);
      return n.some(x=>c.all[x].includes('擎羊')) && n.some(x=>c.all[x].includes('陀罗')); } },
  { name:'空劫夹命', desc:'地空地劫夹命宫，理想与波折并存',
    test:(c)=>{ const n=c.neighbors('命宫'); return n.some(p=>c.all[p].includes('地空')) && n.some(p=>c.all[p].includes('地劫')); } },
  { name:'马头带箭', desc:'擎羊坐命午宫，冲劲威猛',
    test:(c)=>c.mingHas('擎羊') && c.mingBranchIn(['午']) },
  { name:'禄存守命', desc:'禄存坐命，稳定积蓄', test:(c)=>c.mingHas('禄存') },
];

/**
 * cast_chart
 * @param {object} input {date:'1985-07-04', time:'20:10', gender:'male'|'female', city?, longitude?, fixLeap?}
 * 出生信息只在内存处理，不落库。
 */
function castChart(input) {
  const { date, time = '12:00', gender, city, longitude, fixLeap = true } = input || {};
  if (!date || !gender) throw new Error('date 与 gender 必填');
  const [y, mo, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const lon = longitude ?? (city ? CITY_LONGITUDE[city] : undefined) ?? 120;
  const clock = new Date(y, mo - 1, d, hh, mm || 0);
  const { corrected, offsetMin } = trueSolarTime(clock, lon);
  // 晚子时（23:00-24:00）按次日排盘（上游默认规则）
  let chartDate = new Date(corrected);
  if (corrected.getHours() === 23) chartDate.setDate(chartDate.getDate() + 1);
  const hIdx = hourIndex(corrected.getHours());
  const dateStr = `${chartDate.getFullYear()}-${chartDate.getMonth()+1}-${chartDate.getDate()}`;
  const a = astro.bySolar(dateStr, hIdx, gender === 'male' ? '男' : '女', fixLeap, 'zh-CN');
  const palaces = a.palaces.map(p => ({
    name: p.name.endsWith('宫') ? p.name : p.name + '宫', stemBranch: p.heavenlyStem + p.earthlyBranch, branch: p.earthlyBranch,
    isBodyPalace: !!p.isBodyPalace, isOriginalPalace: !!p.isOriginalPalace,
    majorStars: p.majorStars.map(s => ({ name:s.name, brightness:s.brightness||null, mutagen:s.mutagen||null })),
    minorStars: p.minorStars.map(s => ({ name:s.name, brightness:s.brightness||null, mutagen:s.mutagen||null })),
    adjectiveStars: (p.adjectiveStars||[]).map(s=>s.name),
    decadal: p.decadal ? { range:p.decadal.range, stemBranch:p.decadal.heavenlyStem+p.decadal.earthlyBranch } : null,
    ages: p.ages || [],
  }));
  const sihua = [];
  palaces.forEach(p=>[...p.majorStars,...p.minorStars].forEach(s=>{ if(s.mutagen) sihua.push({star:s.name, mutagen:'化'+s.mutagen, palace:p.name}); }));
  const ctx = patternContext(palaces, sihua);
  const patterns = PATTERN_RULES.filter(r=>{ try{return r.test(ctx);}catch{return false;} })
    .map(r=>({ name:r.name, desc:r.desc, note:'可执行简化判定（通识整理），完整格局库待古籍摄入扩充' }));
  // 当前大限/流年（以今天为参照，可由 input.atDate 指定）
  const at = input.atDate ? new Date(input.atDate) : new Date();
  let horoscope = null;
  try {
    const h = a.horoscope(at);
    horoscope = {
      atDate: at.toISOString().slice(0,10),
      decadal: h.decadal ? { index:h.decadal.index, stemBranch:h.decadal.heavenlyStem+h.decadal.earthlyBranch, mutagen:h.decadal.mutagen } : null,
      yearly: h.yearly ? { stemBranch:h.yearly.heavenlyStem+h.yearly.earthlyBranch, mutagen:h.yearly.mutagen } : null,
    };
  } catch(e) { horoscope = { error: String(e.message||e) }; }
  return {
    input: { date, time, gender, city: city||null, longitude: lon },
    trueSolar: { correctedTime: corrected.toISOString(), offsetMinutes: offsetMin, hourName: HOUR_NAMES[hIdx]+'时', hourIndex: hIdx, chartDate: dateStr },
    solarDate: a.solarDate, lunarDate: a.lunarDate, chineseDate: a.chineseDate,
    zodiac: a.zodiac, sign: a.sign, fiveElementsClass: a.fiveElementsClass,
    soulPalaceBranch: a.earthlyBranchOfSoulPalace, bodyPalaceBranch: a.earthlyBranchOfBodyPalace,
    soulStar: a.soul, bodyStar: a.body,
    palaces, sihua, patterns, horoscope,
    engine: 'iztro (MIT) + true-solar correction; 参考 Renhuai123/ziwei-doushu (MIT)',
  };
}
export { castChart, trueSolarTime, hourIndex, CITY_LONGITUDE, PATTERN_RULES, patternContext };
