// 由 Space 版 server/src/reading-plan.ts 同源转译（逻辑不变），接口层见 cf-ctx.js。
import { periodFortune } from "./cast-space.js";
import {
  buildThreeSchools,
  flyingMutagen
} from "./three-schools.js";
const READING_MNEMONIC = "\u4E09\u5408\u770B\u7ED3\u6784\uFF0C\u661F\u66DC\u770B\u8868\u73B0\uFF0C\u56DB\u5316\u770B\u53D8\u5316\u6027\u8D28\uFF0C\u98DE\u661F\u770B\u53D8\u5316\u8DEF\u5F84\uFF0C\u9650\u5E74\u770B\u4EC0\u4E48\u65F6\u5019\u88AB\u89E6\u52A8\u3002";
const COMPLETENESS_PROMPT = "\u8FD9\u4E2A\u5224\u65AD\u5BF9\u5E94\u4EC0\u4E48\u95EE\u9898\uFF0C\u7531\u54EA\u4E9B\u5BAB\u4F4D\u548C\u661F\u66DC\u652F\u6301\uFF0C\u56DB\u5316\u5982\u4F55\u5F71\u54CD\uFF0C\u5728\u54EA\u4E2A\u65F6\u95F4\u5C42\u6B21\u51FA\u73B0\uFF0C\u8FD8\u6709\u54EA\u4E9B\u76D8\u9762\u7EBF\u7D22\u4F1A\u9650\u5236\u5B83\u3002";
const BRANCHES = ["\u5B50", "\u4E11", "\u5BC5", "\u536F", "\u8FB0", "\u5DF3", "\u5348", "\u672A", "\u7533", "\u9149", "\u620C", "\u4EA5"];
const PALACE_THEME = {
  "\u547D\u5BAB": "\u81EA\u8EAB\u6027\u683C\u4E0E\u4EBA\u751F\u4E3B\u8F74",
  "\u5144\u5F1F\u5BAB": "\u624B\u8DB3\u4E0E\u5408\u4F19",
  "\u592B\u59BB\u5BAB": "\u611F\u60C5\u5A5A\u59FB",
  "\u5B50\u5973\u5BAB": "\u5B50\u5973\u7F18\u5206",
  "\u8D22\u5E1B\u5BAB": "\u8D22\u8FD0\u6536\u5165",
  "\u75BE\u5384\u5BAB": "\u5065\u5EB7\u4F53\u8D28",
  "\u8FC1\u79FB\u5BAB": "\u5916\u51FA\u53D1\u5C55",
  "\u4EC6\u5F79\u5BAB": "\u4EBA\u9645\u56E2\u961F",
  "\u5B98\u7984\u5BAB": "\u4E8B\u4E1A",
  "\u7530\u5B85\u5BAB": "\u5BB6\u5EAD\u8D44\u4EA7",
  "\u798F\u5FB7\u5BAB": "\u7CBE\u795E\u72B6\u6001",
  "\u7236\u6BCD\u5BAB": "\u957F\u8F88\u6587\u4E66\u5B66\u4E1A"
};
const AUSPICIOUS = ["\u5DE6\u8F85", "\u53F3\u5F3C", "\u5929\u9B41", "\u5929\u94BA", "\u6587\u660C", "\u6587\u66F2", "\u7984\u5B58", "\u5929\u9A6C"];
const MALEFIC = ["\u64CE\u7F8A", "\u9640\u7F57", "\u706B\u661F", "\u94C3\u661F", "\u5730\u7A7A", "\u5730\u52AB"];
const TOPIC_ROUTES = [
  { re: /孩子|生育|怀孕|备孕|子女|儿子|女儿/, label: "\u5B50\u5973", palace: "\u5B50\u5973\u5BAB" },
  { re: /感情|婚姻|恋爱|桃花|对象|伴侣|结婚|夫妻|相亲|离婚|分手|合盘|相处|契合/, label: "\u611F\u60C5\u5A5A\u59FB", palace: "\u592B\u59BB\u5BAB" },
  { re: /健康|身体|睡眠|养生|疾病|体质|压力|情绪/, label: "\u5065\u5EB7", palace: "\u75BE\u5384\u5BAB" },
  { re: /事业|工作|职场|升职|跳槽|创业|老板|同事|职业|行业|方向/, label: "\u4E8B\u4E1A", palace: "\u5B98\u7984\u5BAB" },
  { re: /财运|赚钱|收入|投资|生意|理财|破财|钱/, label: "\u8D22\u8FD0", palace: "\u8D22\u5E1B\u5BAB" },
  { re: /房产|买房|房子|搬家|家庭|父母|长辈/, label: "\u5BB6\u5EAD\u8D44\u4EA7", palace: "\u7530\u5B85\u5BAB" },
  { re: /学业|考试|升学|读书|文书|合同/, label: "\u5B66\u4E1A\u6587\u4E66", palace: "\u7236\u6BCD\u5BAB" },
  { re: /贵人|团队|下属|朋友|人际|合作/, label: "\u4EBA\u9645\u8D35\u4EBA", palace: "\u4EC6\u5F79\u5BAB" },
  { re: /合伙|兄弟|姐妹/, label: "\u5408\u4F19\u624B\u8DB3", palace: "\u5144\u5F1F\u5BAB" },
  { re: /外出|迁移|出国|异地|旅行|定居/, label: "\u5916\u51FA\u53D1\u5C55", palace: "\u8FC1\u79FB\u5BAB" },
  { re: /精神|心态|福气|享受|内心/, label: "\u7CBE\u795E\u798F\u5FB7", palace: "\u798F\u5FB7\u5BAB" },
  { re: /格局|命格|性格|命盘|命运|人生|整体|综合|运势|运气|最近|未来|发展|机会|风险/, label: "\u6574\u4F53\u547D\u76D8", palace: "\u547D\u5BAB" }
];
const starLine = (s) => s.name + (s.brightness ? `(${s.brightness})` : "") + (s.mutagen ? `\u5316${s.mutagen}` : "");
const palaceOf = (chart, name) => chart.palaces.find((p) => p.name === name);
const majorLine = (chart, name) => palaceOf(chart, name)?.majorStars.map(starLine).join("\u3001") || "\u65E0\u4E3B\u661F\uFF08\u501F\u5BF9\u5BAB\u8BBA\uFF09";
const locateStar = (chart, star) => chart.palaces.find((p) => [...p.majorStars, ...p.minorStars].some((s) => s.name === star))?.name ?? "";
function relations(chart, name) {
  const p = palaceOf(chart, name);
  if (!p) return { opposite: "", trines: [], flanks: [] };
  const idx = BRANCHES.indexOf(p.branch);
  const at = (off) => chart.palaces.find((x) => x.branch === BRANCHES[(idx + off + 12) % 12])?.name ?? "";
  return {
    opposite: at(6),
    trines: [at(4), at(8)].filter(Boolean),
    flanks: [at(1), at(11)].filter(Boolean)
  };
}
function layerMutagen(chart, stars) {
  const seq = ["\u7984", "\u6743", "\u79D1", "\u5FCC"];
  return (stars ?? []).flatMap((star, i) => {
    const palace = locateStar(chart, star);
    const m = seq[i];
    return palace && m ? [{ star, mutagen: m, palace }] : [];
  });
}
function minggeFinding(chart, label) {
  const ming = palaceOf(chart, "\u547D\u5BAB");
  const body = chart.palaces.find((p) => p.isBodyPalace);
  const patterns = chart.patterns.length ? `\u683C\u5C40\u547D\u4E2D${chart.patterns.map((p) => p.name).join("\u3001")}` : "\u672A\u547D\u4E2D\u663E\u6027\u683C\u5C40\uFF0C\u4EE5\u4E09\u65B9\u56DB\u6B63\u8BBA\u7ED3\u6784";
  return `${label ? `${label}\uFF1A` : ""}${chart.fiveElementsClass}\uFF0C\u547D\u5BAB${majorLine(chart, "\u547D\u5BAB")}${ming?.minorStars.length ? `\uFF0C\u8F85\u715E${ming.minorStars.map((s) => s.name).join("\u3001")}` : ""}\uFF1B\u8EAB\u5BAB\u5728${body?.name ?? "\u2014"}\uFF08${body ? majorLine(chart, body.name) : "\u2014"}\uFF09\uFF1B${patterns}\u3002`;
}
function sihuaFinding(chart, label) {
  if (!chart.sihua.length) return `${label ? `${label}\uFF1A` : ""}\u751F\u5E74\u56DB\u5316\u672A\u5B9A\u4F4D\u3002`;
  const lu = chart.sihua.find((s) => s.mutagen === "\u5316\u7984");
  const ji = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC");
  let rel = "";
  if (lu && ji) {
    const r = relations(chart, lu.palace);
    rel = lu.palace === ji.palace ? "\u7984\u5FCC\u540C\u5BAB\uFF0C\u5F97\u5931\u540C\u6E90" : r.opposite === ji.palace ? "\u7984\u5FCC\u5BF9\u51B2\uFF0C\u653B\u9632\u62C9\u626F" : r.trines.includes(ji.palace) ? "\u7984\u5FCC\u4E09\u5408\u4F1A\u7167\uFF0C\u56DE\u62A5\u8DDF\u7740\u7528\u529F\u8D70" : `\u7984\u5728${lu.palace}\u4E3B\u5F97\u3001\u5FCC\u5728${ji.palace}\u4E3B\u8BFE\u9898`;
  }
  return `${label ? `${label}\uFF1A` : ""}\u751F\u5E74\u56DB\u5316 ${[...chart.sihua].sort((a, b) => ["\u5316\u7984", "\u5316\u6743", "\u5316\u79D1", "\u5316\u5FCC"].indexOf(a.mutagen) - ["\u5316\u7984", "\u5316\u6743", "\u5316\u79D1", "\u5316\u5FCC"].indexOf(b.mutagen)).map((s) => `${s.star}${s.mutagen}\u5165${s.palace}`).join("\uFF1B")}${rel ? `\uFF1B${rel}` : ""}\u3002`;
}
const round1 = (n) => Math.round(n * 10) / 10;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const signed = (n) => `${n > 0 ? "+" : ""}${round1(n)}`;
function palaceStrength(chart, name) {
  const p = palaceOf(chart, name);
  if (!p) return 0;
  const bright = {
    "\u5E99": 2,
    "\u65FA": 1.5,
    "\u5F97": 0.7,
    "\u5229": 0.4,
    "\u5E73": 0,
    "\u4E0D": -1,
    "\u9677": -2
  };
  let score = p.majorStars.length ? p.majorStars.reduce((sum, s) => sum + (bright[s.brightness ?? "\u5E73"] ?? 0), 0) : -0.7;
  const all = [...p.majorStars, ...p.minorStars].map((s) => s.name).concat(p.adjectiveStars);
  score += Math.min(1.8, all.filter((s) => AUSPICIOUS.includes(s)).length * 0.45);
  score -= Math.min(2.6, all.filter((s) => MALEFIC.includes(s)).length * 0.65);
  for (const s of chart.sihua.filter((x) => x.palace === name)) {
    score += s.mutagen === "\u5316\u7984" ? 1.2 : s.mutagen === "\u5316\u6743" ? 0.8 : s.mutagen === "\u5316\u79D1" ? 0.7 : -1.4;
  }
  return round1(score);
}
const POSITIVE_PATTERNS = /* @__PURE__ */ new Set([
  "\u541B\u81E3\u5E86\u4F1A",
  "\u8F85\u5F3C\u5939\u547D",
  "\u660C\u66F2\u5939\u547D",
  "\u9B41\u94BA\u5939\u547D",
  "\u53CC\u7984\u671D\u57A3",
  "\u4E09\u5947\u5609\u4F1A",
  "\u5E9C\u76F8\u671D\u57A3",
  "\u65E5\u6708\u5E76\u660E",
  "\u7D2B\u5E9C\u540C\u5BAB",
  "\u65E5\u4E3D\u4E2D\u5929",
  "\u6708\u6717\u5929\u95E8",
  "\u7984\u5B58\u5B88\u547D"
]);
const DYNAMIC_PATTERNS = /* @__PURE__ */ new Set([
  "\u6740\u7834\u72FC",
  "\u673A\u6708\u540C\u6881",
  "\u706B\u8D2A\u683C",
  "\u94C3\u8D2A\u683C",
  "\u6B66\u8D2A\u540C\u5BAB",
  "\u5DE8\u65E5\u540C\u5BAB",
  "\u77F3\u4E2D\u9690\u7389",
  "\u96C4\u5BBF\u671D\u5143",
  "\u82F1\u661F\u5165\u5E99",
  "\u4E03\u6740\u671D\u6597",
  "\u7984\u9A6C\u4EA4\u9A70",
  "\u8D22\u836B\u5939\u5370"
]);
const PRESSURE_PATTERNS = /* @__PURE__ */ new Set(["\u7F8A\u9640\u5939\u5FCC", "\u7A7A\u52AB\u5939\u547D", "\u9A6C\u5934\u5E26\u7BAD", "\u7A7A\u5BAB\u501F\u661F"]);
function buildMomentum(chart, label) {
  const mingRel = relations(chart, "\u547D\u5BAB");
  const body = chart.palaces.find((p) => p.isBodyPalace);
  const strengths = chart.palaces.map((p) => ({
    name: p.name,
    score: palaceStrength(chart, p.name)
  })).sort((a, b) => b.score - a.score);
  const strongestPalaces = strengths.slice(0, 3).map((x) => `${x.name}(${signed(x.score)})`);
  const weakestPalaces = strengths.slice(-3).reverse().map((x) => `${x.name}(${signed(x.score)})`);
  let score = palaceStrength(chart, "\u547D\u5BAB") * 0.55 + palaceStrength(chart, mingRel.opposite) * 0.18 + mingRel.trines.reduce((sum, name) => sum + palaceStrength(chart, name) * 0.135, 0) + (body ? palaceStrength(chart, body.name) * 0.32 : 0) + palaceStrength(chart, "\u798F\u5FB7\u5BAB") * 0.18;
  const patternScore = chart.patterns.reduce((sum, p) => sum + (POSITIVE_PATTERNS.has(p.name) ? 0.7 : DYNAMIC_PATTERNS.has(p.name) ? 0.35 : PRESSURE_PATTERNS.has(p.name) ? -0.7 : 0.15), 0);
  score += clamp(patternScore, -1.4, 2.1);
  const lu = chart.sihua.find((s) => s.mutagen === "\u5316\u7984");
  const ji = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC");
  let luJi = "\u7984\u5FCC\u672A\u5B8C\u6574\u5B9A\u4F4D";
  if (lu && ji) {
    const rel = relations(chart, lu.palace);
    if (lu.palace === ji.palace) {
      score -= 0.35;
      luJi = `\u7984\u5FCC\u540C\u5BAB\u4E8E${lu.palace}\uFF0C\u5F97\u5931\u540C\u6E90`;
    } else if (rel.opposite === ji.palace) {
      score -= 0.55;
      luJi = `\u7984\u5728${lu.palace}\u3001\u5FCC\u5728${ji.palace}\u5BF9\u51B2\uFF0C\u653B\u9632\u62C9\u626F`;
    } else if (rel.trines.includes(ji.palace)) {
      score += 0.35;
      luJi = `\u7984\u5FCC\u4E09\u5408\u4F1A\u7167\uFF08${lu.palace}\u2194${ji.palace}\uFF09\uFF0C\u56DE\u62A5\u8DDF\u7740\u7528\u529F\u8D70`;
    } else luJi = `\u7984\u5728${lu.palace}\u4E3B\u5F97\u3001\u5FCC\u5728${ji.palace}\u4E3B\u8BFE\u9898\uFF0C\u5206\u5F00\u7ECF\u8425`;
    if (["\u547D\u5BAB", mingRel.opposite, ...mingRel.trines].includes(lu.palace)) score += 0.45;
    if (["\u547D\u5BAB", mingRel.opposite, ...mingRel.trines].includes(ji.palace)) score -= 0.55;
  }
  const emptyCount = chart.palaces.filter((p) => p.majorStars.length === 0).length;
  if (emptyCount > 2) score -= (emptyCount - 2) * 0.15;
  const selfJi = chart.palaces.filter((p) => flyingMutagen(chart, p.name).some((f) => f.mutagen === "\u5FCC" && f.toPalace === p.name));
  const selfLu = chart.palaces.filter((p) => flyingMutagen(chart, p.name).some((f) => f.mutagen === "\u7984" && f.toPalace === p.name));
  score -= Math.min(1, selfJi.length * 0.25);
  score += Math.min(0.45, selfLu.length * 0.15);
  score = round1(clamp(score, -8, 8));
  const tone = score >= 3.2 ? "\u6C14\u52BF\u5F3A" : score >= 1.4 ? "\u6C14\u52BF\u4E2D\u4E0A" : score > -1.4 ? "\u6C14\u52BF\u4E2D\u5E73" : score > -3.2 ? "\u6C14\u52BF\u504F\u5F31" : "\u6C14\u52BF\u53D7\u5236";
  const axis = `\u547D\u5BAB${majorLine(chart, "\u547D\u5BAB")}\u5B9A\u4E3B\u8F74\uFF0C\u8EAB\u5BAB\u5728${body?.name ?? "\u2014"}\uFF08${body ? PALACE_THEME[body.name] ?? body.name : "\u540E\u5929\u91CD\u5FC3"}\uFF09\u5B9A\u540E\u5929\u843D\u70B9${chart.patterns.length ? `\uFF0C\u683C\u5C40${chart.patterns.map((p) => p.name).join("\u3001")}\u5B9A\u5F62\u6001` : "\uFF0C\u672A\u6210\u663E\u6027\u683C\u5C40\u3001\u4EE5\u4E09\u65B9\u4F1A\u7167\u5B9A\u5F62\u6001"}`;
  const ceiling = tone === "\u6C14\u52BF\u5F3A" || tone === "\u6C14\u52BF\u4E2D\u4E0A" ? "\u547D\u8EAB\u4E0E\u4E09\u65B9\u627F\u63A5\u529B\u8F83\u8DB3\uFF0C\u4E13\u9898\u6709\u5409\u8C61\u65F6\u53EF\u4EE5\u653E\u5927\uFF0C\u4F46\u4ECD\u53D7\u5316\u5FCC\u8BFE\u9898\u4E0E\u8FD0\u9650\u5C42\u7EA7\u7EA6\u675F" : tone === "\u6C14\u52BF\u4E2D\u5E73" ? "\u5E95\u76D8\u4E0D\u5F31\u4E0D\u5F3A\uFF0C\u4E13\u9898\u6210\u8D25\u66F4\u770B\u5BAB\u7EBF\u7ED3\u6784\u4E0E\u8FD0\u9650\u662F\u5426\u540C\u5411\uFF0C\u4E0D\u5B9C\u5355\u70B9\u65AD\u5927\u4E8B" : "\u5E95\u76D8\u627F\u63A5\u529B\u504F\u5F31\uFF0C\u4E13\u9898\u5373\u4F7F\u89C1\u7984\u4E5F\u5148\u6309\u673A\u4F1A\u7A97\u53E3\u770B\uFF0C\u4E0D\u80FD\u8D8A\u7EA7\u65AD\u6210\u4E00\u751F\u5B9A\u5C40\uFF1B\u5148\u8865\u6839\u57FA\u518D\u653E\u5927";
  const \u8BFE\u9898 = ji ? `${ji.star}\u5316\u5FCC\u5165${ji.palace}\uFF08${PALACE_THEME[ji.palace] ?? ji.palace}\uFF09\u4E3A\u957F\u671F\u8BFE\u9898\uFF0C\u5F31\u5BAB${weakestPalaces.join("\u3001")}\u662F\u6C14\u52BF\u6CC4\u70B9` : `\u5F31\u5BAB${weakestPalaces.join("\u3001")}\u662F\u6C14\u52BF\u6CC4\u70B9\uFF0C\u8BFE\u9898\u8F83\u5206\u6563`;
  const facts = [
    minggeFinding(chart, label),
    sihuaFinding(chart, label),
    `${label ? `${label}\uFF1A` : ""}\u5168\u76D8\u5F3A\u5BAB${strongestPalaces.join("\u3001")}\uFF1B\u5F31\u5BAB${weakestPalaces.join("\u3001")}\uFF1B\u7A7A\u5BAB${emptyCount}\u4E2A\uFF1B\u81EA\u5316\u5FCC${selfJi.map((p) => p.name).join("\u3001") || "\u65E0"}\uFF0C\u81EA\u5316\u7984${selfLu.map((p) => p.name).join("\u3001") || "\u65E0"}\u3002`,
    `${label ? `${label}\uFF1A` : ""}\u7984\u5FCC\u4E3B\u7EBF\uFF1A${luJi}\u3002`
  ];
  const verdict = `${label ? `${label}` : "\u5168\u76D8"}${tone}\uFF08\u6C14\u52BF\u5206${signed(score)}\uFF09\uFF1A${axis}\uFF1B${ceiling}\uFF1B${\u8BFE\u9898}\u3002`;
  return { score, tone, axis, ceiling, \u8BFE\u9898, strongestPalaces, weakestPalaces, facts, verdict };
}
const schoolsNet = (schools) => {
  const weight = (key) => schools.focus !== "combined" && schools.focus === key ? 1.5 : 1;
  return round1(schools.sanhe.score * weight("sanhe") + schools.feixing.score * weight("feixing") + schools.sihua.score * weight("sihua"));
};
const directionOfScore = (score, hasPos = score > 0, hasNeg = score < 0) => score >= 0.8 ? "\u5229\u597D" : score <= -0.8 ? "\u963B\u529B" : hasPos && hasNeg ? "\u4EA4\u6218" : "\u4E2D\u6027";
function buildReadingPlan(opts) {
  const { chart, chartB, question, reasoning } = opts;
  const timing = reasoning.timing ?? null;
  const momentum = buildMomentum(chart, chartB ? "\u7532\u65B9" : void 0);
  const partnerMomentum = chartB ? buildMomentum(chartB, "\u4E59\u65B9") : null;
  let topicLabel = "\u6574\u4F53\u547D\u76D8";
  let mainPalace = "\u547D\u5BAB";
  const linePalaceMatch = question.match(/定(命宫|兄弟宫|夫妻宫|子女宫|财帛宫|疾厄宫|迁移宫|仆役宫|官禄宫|田宅宫|福德宫|父母宫)线/);
  const explicitPalace = linePalaceMatch?.[1] ?? Object.keys(PALACE_THEME).find((name) => question.includes(name));
  const route = TOPIC_ROUTES.find((r) => r.re.test(question));
  if (timing) {
    topicLabel = `${timing.topicLabel}\u65F6\u673A`;
    mainPalace = timing.palace;
  } else if (chartB) {
    topicLabel = /财运|创业|管钱|生意/.test(question) ? "\u5408\u76D8\u8D22\u8FD0" : "\u5408\u76D8\u611F\u60C5";
    mainPalace = topicLabel === "\u5408\u76D8\u8D22\u8FD0" ? "\u8D22\u5E1B\u5BAB" : "\u592B\u59BB\u5BAB";
  } else if (explicitPalace) {
    mainPalace = explicitPalace;
    topicLabel = PALACE_THEME[explicitPalace] ?? explicitPalace;
  } else if (route && route.palace !== "\u547D\u5BAB") {
    topicLabel = route.label;
    mainPalace = route.palace;
  } else if (reasoning.focusYear || reasoning.focusLayer) {
    mainPalace = reasoning.focusPalace ?? reasoning.focusLayer?.palace ?? "\u547D\u5BAB";
    topicLabel = reasoning.focusYear ? `${reasoning.focusYear}\u5E74\u5E94\u671F` : `${reasoning.focusLayer.dateLabel}\u5E94\u671F`;
  } else if (route) {
    topicLabel = route.label;
    mainPalace = route.palace;
  } else if (/流年|今年|明年/.test(reasoning.title)) {
    topicLabel = "\u6D41\u5E74\u8FD0\u52BF";
  } else if (/大限/.test(reasoning.title)) {
    topicLabel = "\u5927\u9650\u8FD0\u52BF";
  }
  const rel = relations(chart, mainPalace);
  const linePalaces = [mainPalace, rel.opposite, ...rel.trines].filter(Boolean);
  const lineSet = new Set(linePalaces);
  const isConcept = /什么意思|是什么|怎么理解|区别|原理/.test(question) && !route && !timing;
  const isTimingQ = !!timing || /什么时候|哪年|时机|今年|明年|流年|大限|这十年|今日|今天|明日|明天|本周|本月|运势/.test(question);
  const isDecision = /该不该|要不要|适合|选择|能不能|值不值得/.test(question);
  const depth = isConcept ? "\u8F7B" : timing || chartB || isDecision ? "\u6DF1" : "\u6807\u51C6";
  const natalOnly = /格局|命格|性格|本命|先天|一生/.test(question) && !isTimingQ && !timing || isConcept;
  const h = chart.horoscope && !("error" in chart.horoscope) ? chart.horoscope : null;
  const focusLayer = reasoning.focusLayer ?? null;
  const focusYear = reasoning.focusYear ?? focusLayer?.year ?? null;
  const periodDate = focusLayer?.solarDate ?? (focusYear ? `${focusYear}-06-15` : h?.atDate.slice(0, 10) ?? null);
  const periodHour = focusLayer?.hour ?? (focusLayer?.hourIndex !== void 0 ? focusLayer.hourIndex * 2 : 12);
  const focusPeriod = periodDate ? periodFortune({
    date: chart.input.date,
    time: chart.input.time,
    gender: chart.input.gender,
    city: chart.input.city ?? void 0
  }, periodDate, periodHour) : null;
  const decadalMutagen = focusPeriod?.decadal?.mutagen ?? layerMutagen(chart, h?.decadal?.mutagen);
  const yearlyMutagen = focusPeriod?.yearly?.mutagen ?? layerMutagen(chart, h?.yearly?.mutagen);
  const decadalStemBranch = focusPeriod?.decadal?.stemBranch ?? h?.decadal?.stemBranch;
  const yearlyStemBranch = focusPeriod?.yearly?.stemBranch ?? h?.yearly?.stemBranch;
  const atYear = focusYear ? String(focusYear) : periodDate?.slice(0, 4) ?? "";
  const natalThreeSchools = buildThreeSchools(chart, mainPalace, {
    focus: opts.focus ?? "combined"
  });
  const partnerNatalSchools = chartB ? buildThreeSchools(chartB, mainPalace, { focus: opts.focus ?? "combined" }) : null;
  const layerOrder = ["decadal", "yearly", "monthly", "daily", "hourly"];
  const selectedLayer = focusLayer?.layer ?? "yearly";
  const includedLayers = natalOnly || timing ? [] : layerOrder.slice(0, layerOrder.indexOf(selectedLayer) + 1);
  const periodLayerOf = (key) => {
    if (key === "decadal") return focusPeriod?.decadal ?? null;
    if (key === "yearly") return focusPeriod?.yearly ?? null;
    if (key === "monthly") return focusPeriod?.monthly ?? null;
    if (key === "daily") return focusPeriod?.daily ?? null;
    if (key === "hourly") return focusPeriod?.hourly ?? null;
    return null;
  };
  const makeOverlayLayer = (key, label, role, authority, stemBranch, palace, mutagen) => {
    const hits = [];
    let score = 0;
    let hasPos = false;
    let hasNeg = false;
    if (palace && lineSet.has(palace)) {
      const v = (palace === mainPalace ? 0.65 : 0.35) * authority;
      score += v;
      hasPos = true;
      hits.push(`${label}\u547D\u843D${palace}${palace === mainPalace ? "\uFF08\u4E3B\u5BAB\uFF09" : "\uFF08\u5BAB\u7EBF\uFF09"}`);
    }
    for (const m of mutagen) {
      const natalSame = chart.sihua.find((s) => s.star === m.star);
      if (lineSet.has(m.palace)) {
        const base = m.mutagen === "\u5FCC" ? -1.25 : m.mutagen === "\u7984" ? 1.15 : 0.75;
        const v = base * (m.palace === mainPalace ? 1.3 : 1) * authority;
        score += v;
        if (v > 0) hasPos = true;
        else hasNeg = true;
        hits.push(`${label}${m.star}\u5316${m.mutagen}\u5165${m.palace}`);
      }
      if (natalSame && (m.mutagen === "\u5FCC" || m.mutagen === "\u7984")) {
        const sameJi = m.mutagen === "\u5FCC" && natalSame.mutagen === "\u5316\u5FCC";
        const sameLu = m.mutagen === "\u7984" && natalSame.mutagen === "\u5316\u7984";
        if (sameJi || sameLu) {
          score += (sameJi ? -0.9 : 0.7) * authority;
          if (sameJi) hasNeg = true;
          else hasPos = true;
          hits.push(`${label}${m.star}\u5316${m.mutagen}\u4E0E\u751F\u5E74${natalSame.mutagen}\u540C\u661F\u53E0\u52A0`);
        }
      }
    }
    score = round1(score);
    const direction = directionOfScore(score, hasPos, hasNeg);
    return {
      key,
      label,
      role,
      authority,
      stemBranch,
      palace,
      score,
      direction,
      hits,
      verdict: hits.length ? `${label}${stemBranch}\u547D\u843D${palace || "\u2014"}\uFF0C${hits.join("\u3001")}\uFF1B\u5C42\u7EA7\u6743\u91CD\xD7${authority}\uFF0C${role}\u3002` : `${label}${stemBranch}\u547D\u843D${palace || "\u2014"}\uFF0C\u56DB\u5316\u672A\u76F4\u63A5\u53E0\u5165${mainPalace}\u7EBF\uFF1B\u53EA\u4F5C${role}\uFF0C\u4E0D\u786C\u51D1\u89E6\u53D1\u3002`
    };
  };
  const overlayLayers = [{
    key: "natal",
    label: "\u672C\u547D",
    role: "\u5B9A\u5E95\u5B50\u4E0E\u4E0A\u9650",
    authority: 1,
    stemBranch: chart.chineseDate.split(" ")[0] ?? "",
    palace: mainPalace,
    score: schoolsNet(natalThreeSchools),
    direction: directionOfScore(schoolsNet(natalThreeSchools)),
    hits: [
      `\u5168\u76D8${momentum.tone}\uFF08${signed(momentum.score)}\uFF09`,
      `\u672C\u547D\u4E09\u6D3E${natalThreeSchools.agreement}`
    ],
    verdict: `\u672C\u547D\u4EE5${mainPalace}\u4E3A\u4E2D\u5FC3\u5B9A\u5E95\u5B50\uFF1A${natalThreeSchools.verdict}\u5168\u76D8\u6C14\u52BF\u53EA\u4F5C\u80CC\u666F\u6821\u51C6\uFF1A${momentum.verdict}`
  }];
  const finalSchoolLayers = [];
  if (timing) {
    const best = timing.years.filter((y) => timing.bestYears.includes(y.year));
    const cautious = timing.years.filter((y) => timing.cautiousYears.includes(y.year));
    const avg = (rows) => rows.length ? rows.reduce((sum, y) => sum + y.score, 0) / rows.length : 55;
    const decadalScore = round1(clamp((avg(timing.years) - 55) / 22, -1.4, 1.4));
    const yearlyScore = round1(clamp((avg(best) - avg(cautious)) / 28, -1.4, 1.8));
    overlayLayers.push({
      key: "decadal",
      label: "\u5927\u9650\u80CC\u666F",
      role: "\u5B9A\u5341\u5E74\u6C14\u5019",
      authority: 0.7,
      stemBranch: [...new Set(timing.years.map((y) => y.decadalStemBranch).filter(Boolean))].join("\u3001"),
      palace: [...new Set(timing.years.map((y) => y.decadalPalace).filter(Boolean))].join("\u3001"),
      score: decadalScore,
      direction: directionOfScore(decadalScore),
      hits: [`\u626B\u63CF\u671F${timing.startYear}\u2013${timing.endYear}\u5E74\u9010\u5E74\u5148\u770B\u6240\u5904\u5927\u9650\uFF0C\u518D\u770B\u6D41\u5E74\u89E6\u53D1`],
      verdict: `\u5927\u9650\u53EA\u5B9A\u626B\u63CF\u671F\u6C14\u5019\uFF1A${timing.startYear}\u2013${timing.endYear}\u5E74\u9010\u5E74\u5728\u5404\u81EA\u5927\u9650\u80CC\u666F\u4E0B\u8BC4\u5206\uFF0C\u6D41\u5E74\u4F18\u9009\u4E0D\u80FD\u8131\u79BB\u5927\u9650\u57FA\u8C03\u3002`
    }, {
      key: "yearly",
      label: "\u6D41\u5E74\u89E6\u53D1",
      role: "\u5B9A\u5F53\u5E74\u89E6\u53D1",
      authority: 0.45,
      stemBranch: best.map((y) => `${y.year}${y.stemBranch}`).join("\u3001"),
      palace: best.map((y) => `${y.year}\u6D41\u5E74\u547D\u843D${y.yearlyMingPalace}`).join("\u3001"),
      score: yearlyScore,
      direction: directionOfScore(yearlyScore, yearlyScore > 0, cautious.length > 0),
      hits: [`\u4F18\u9009${timing.bestYears.join("\u3001")}\u5E74`, `\u8C28\u614E${timing.cautiousYears.join("\u3001")}\u5E74`],
      verdict: `\u6D41\u5E74\u53EA\u5B9A\u89E6\u53D1\u7A97\u53E3\uFF1A\u4F18\u9009${timing.bestYears.join("\u3001")}\u5E74\uFF0C\u8C28\u614E${timing.cautiousYears.join("\u3001")}\u5E74\uFF1B\u5E74\u4EFD\u6392\u5E8F\u670D\u4ECE\u672C\u547D\u5E95\u5B50\u4E0E\u5927\u9650\u6C14\u5019\uFF0C\u4E0D\u53CD\u5BA2\u4E3A\u4E3B\u3002`
    });
  } else if (!natalOnly) {
    const meta = {
      decadal: ["\u5927\u9650", "\u5B9A\u5341\u5E74\u6C14\u5019", 0.7],
      yearly: ["\u6D41\u5E74", "\u5B9A\u5F53\u5E74\u89E6\u53D1", 0.45],
      monthly: ["\u6D41\u6708", "\u5B9A\u6708\u5185\u7A97\u53E3\u5F3A\u5F31", 0.25],
      daily: ["\u6D41\u65E5", "\u5B9A\u5F53\u65E5\u89E6\u53D1\u5F3A\u5F31", 0.14],
      hourly: ["\u6D41\u65F6", "\u5B9A\u65F6\u8FB0\u7A97\u53E3\u5F3A\u5F31", 0.08]
    };
    for (const key of includedLayers) {
      if (key === "natal") continue;
      const [label, role, authority] = meta[key];
      const periodLayer = periodLayerOf(key);
      const isSelected = focusLayer?.layer === key;
      const stemBranch = isSelected ? focusLayer.stemBranch : periodLayer?.stemBranch ?? (key === "decadal" ? decadalStemBranch ?? "" : key === "yearly" ? yearlyStemBranch ?? "" : "");
      const palace = isSelected ? focusLayer.palace : periodLayer?.palace ?? "";
      const mutagen = isSelected ? focusLayer.mutagen : periodLayer?.mutagen ?? (key === "decadal" ? decadalMutagen : key === "yearly" ? yearlyMutagen : []);
      if (!stemBranch && !palace && !mutagen.length) continue;
      overlayLayers.push(makeOverlayLayer(key, label, role, authority, stemBranch, palace, mutagen));
      if (mutagen.length) {
        const stem = stemBranch.slice(0, 1);
        const source = key === "decadal" ? `\u5927\u9650\u5C42\u5E72\u652F${stemBranch}\uFF0C\u53D6\u5927\u9650\u5E72${stem}` : key === "yearly" ? `\u6D41\u5E74\u5C42\u5E72\u652F${stemBranch}\uFF0C\u53D6\u592A\u5C81\u5929\u5E72${stem}` : key === "monthly" ? `\u6D41\u6708\u5C42\u5E72\u652F${stemBranch}\uFF0C\u53D6\u6708\u5E72${stem}` : key === "daily" ? `\u6D41\u65E5\u5C42\u5E72\u652F${stemBranch}\uFF0C\u53D6\u65E5\u5E72${stem}` : `\u6D41\u65F6\u5C42\u5E72\u652F${stemBranch}\uFF0C\u53D6\u65F6\u5E72${stem}`;
        finalSchoolLayers.push({ label, stemBranch, source, mutagen, weight: authority });
      }
    }
  }
  const overlayScore = natalOnly ? 0 : round1(clamp(overlayLayers.filter((l) => l.key !== "natal").reduce((sum, l) => sum + l.score, 0), -2.4, 2.4));
  const overlayHits = overlayLayers.filter((l) => l.key !== "natal").flatMap((l) => l.hits);
  const timeOverlay = {
    scope: natalOnly ? "\u672C\u547D\u9898\uFF0C\u4E0D\u53E0\u8FD0" : timing ? `${timing.startYear}\u2013${timing.endYear}\u5E74\u9010\u5E74\u626B\u63CF` : focusLayer ? `${focusLayer.dateLabel}\uFF08${focusLayer.label}\u5C42\uFF09` : `${atYear}\u5E74\u5F53\u524D\u5927\u9650/\u6D41\u5E74`,
    hierarchy: "\u672C\u547D\uFF08\u5B9A\u5E95\u5B50\uFF09\u2192\u5927\u9650\uFF08\u5B9A\u5341\u5E74\u6C14\u5019\uFF09\u2192\u6D41\u5E74\uFF08\u5B9A\u5F53\u5E74\u89E6\u53D1\uFF09\u2192\u6D41\u6708\u2192\u6D41\u65E5\u2192\u6D41\u65F6\uFF08\u53EA\u5B9A\u7A97\u53E3\u5F3A\u5F31\uFF09",
    layers: overlayLayers,
    effect: natalOnly ? "\u4E0D\u53C2\u4E0E" : overlayScore >= 1.2 ? "\u653E\u5927" : overlayScore >= 0.45 ? "\u89E6\u53D1" : overlayScore <= -0.45 ? "\u5236\u7EA6" : overlayHits.length ? "\u80CC\u666F" : "\u65E0\u660E\u663E\u89E6\u53D1",
    score: overlayScore,
    verdict: natalOnly ? "\u672C\u9898\u53EA\u8BBA\u672C\u547D\u4E3B\u95EE\u5BAB\u4E0E\u56DB\u5BAB\uFF0C\u4E0D\u53E0\u5927\u9650\u6D41\u5E74\uFF0C\u907F\u514D\u62FF\u4E00\u65F6\u89E6\u53D1\u5192\u5145\u4E00\u751F\u7ED3\u8BBA\uFF1B\u5168\u76D8\u6C14\u52BF\u53EA\u4F5C\u80CC\u666F\u6821\u51C6\u3002" : `\u53E0\u8FD0\u51C0\u89E6\u53D1${signed(overlayScore)}\uFF1A${overlayLayers.filter((l) => l.key !== "natal").map((l) => `${l.label}${l.direction}(${signed(l.score)})`).join("\u3001") || "\u8FD0\u9650\u6570\u636E\u4E0D\u8DB3"}\u3002` + (overlayScore >= 0.45 ? "\u8FD0\u9650\u4E0E\u5BAB\u7EBF\u540C\u5411\uFF0C\u53EA\u653E\u5927\u672C\u547D\u5DF2\u6709\u4E4B\u8C61\u3002" : overlayScore <= -0.45 ? "\u8FD0\u9650\u5BF9\u5BAB\u7EBF\u5F62\u6210\u5236\u7EA6\uFF0C\u5148\u6309\u9636\u6BB5\u8BFE\u9898\u5904\u7406\uFF0C\u4E0D\u63A8\u7FFB\u672C\u547D\u4E3B\u8C03\u3002" : "\u8FD0\u9650\u89E6\u53D1\u4E0D\u5F3A\uFF0C\u53EA\u4F5C\u80CC\u666F\u4E0E\u8282\u594F\u53C2\u8003\u3002"),
    rule: "\u65F6\u95F4\u4E0D\u8D8A\u7EA7\uFF1A\u4E0B\u5C42\u53EA\u80FD\u89E6\u53D1\u6216\u653E\u5927\u4E0A\u5C42\u5DF2\u6709\u7684\u8C61\uFF1B\u6D41\u5E74\u4E0D\u6539\u5927\u9650\u57FA\u8C03\uFF0C\u6D41\u6708/\u6D41\u65E5/\u6D41\u65F6\u4E0D\u6539\u6D41\u5E74\u4E0E\u672C\u547D\u7ED3\u8BBA\u3002"
  };
  const threeSchools = finalSchoolLayers.length ? buildThreeSchools(chart, mainPalace, {
    focus: opts.focus ?? "combined",
    layers: finalSchoolLayers
  }) : natalThreeSchools;
  const signals = [];
  const addSignal = (s) => {
    if (!signals.some((x) => x.signal === s.signal)) signals.push(s);
  };
  addSignal({
    signal: `\u5168\u76D8${momentum.tone}\uFF08\u6C14\u52BF\u5206${signed(momentum.score)}\uFF09`,
    direction: momentum.score >= 1.4 ? "\u5229\u597D" : momentum.score <= -1.4 ? "\u963B\u529B" : "\u4E2D\u6027",
    weight: Math.abs(momentum.score) >= 3.2 ? "\u5F3A" : Math.abs(momentum.score) >= 1.4 ? "\u4E2D" : "\u5F31",
    layer: "\u5168\u76D8\u6C14\u52BF",
    note: `${momentum.axis}\uFF1B${momentum.ceiling}`
  });
  if (partnerMomentum) {
    addSignal({
      signal: `\u4E59\u65B9\u5168\u76D8${partnerMomentum.tone}\uFF08\u6C14\u52BF\u5206${signed(partnerMomentum.score)}\uFF09`,
      direction: partnerMomentum.score >= 1.4 ? "\u5229\u597D" : partnerMomentum.score <= -1.4 ? "\u963B\u529B" : "\u4E2D\u6027",
      weight: Math.abs(partnerMomentum.score) >= 3.2 ? "\u5F3A" : Math.abs(partnerMomentum.score) >= 1.4 ? "\u4E2D" : "\u5F31",
      layer: "\u5168\u76D8\u6C14\u52BF",
      note: `${partnerMomentum.axis}\uFF1B${partnerMomentum.ceiling}`
    });
  }
  for (const s of chart.sihua) {
    if (!lineSet.has(s.palace)) continue;
    const inMain = s.palace === mainPalace;
    if (s.mutagen === "\u5316\u5FCC") {
      addSignal({
        signal: `\u751F\u5E74${s.star}\u5316\u5FCC\u5165${s.palace}`,
        direction: "\u963B\u529B",
        weight: inMain ? "\u5F3A" : "\u4E2D",
        layer: "\u672C\u547D\u5BAB\u7EBF",
        note: inMain ? "\u5FCC\u5750\u4E3B\u9898\u5BAB\uFF0C\u4E00\u751F\u8BFE\u9898\u6240\u5728" : "\u5FCC\u5165\u5BAB\u7EBF\u4E09\u65B9\uFF0C\u51B2\u7167\u4E3B\u9898"
      });
    } else {
      addSignal({
        signal: `\u751F\u5E74${s.star}${s.mutagen}\u5165${s.palace}`,
        direction: "\u5229\u597D",
        weight: inMain ? "\u5F3A" : "\u4E2D",
        layer: "\u672C\u547D\u5BAB\u7EBF",
        note: inMain ? `${s.mutagen}\u5750\u4E3B\u9898\u5BAB\uFF0C\u5148\u5929\u8D44\u6E90\u6240\u5728` : `${s.mutagen}\u5165\u5BAB\u7EBF\u4E09\u65B9\uFF0C\u4F1A\u7167\u4E3B\u9898`
      });
    }
  }
  const main = palaceOf(chart, mainPalace);
  const brightStars = (main?.majorStars ?? []).filter((s) => s.brightness === "\u5E99" || s.brightness === "\u65FA");
  const dimStars = (main?.majorStars ?? []).filter((s) => s.brightness === "\u9677" || s.brightness === "\u4E0D");
  if (brightStars.length) {
    addSignal({
      signal: `${mainPalace}\u4E3B\u661F${brightStars.map((s) => `${s.name}(${s.brightness})`).join("\u3001")}`,
      direction: "\u5229\u597D",
      weight: "\u4E2D",
      layer: "\u672C\u547D\u5BAB\u7EBF",
      note: "\u4E3B\u661F\u5E99\u65FA\uFF0C\u5BAB\u4F4D\u529B\u91CF\u8DB3"
    });
  }
  if (dimStars.length) {
    addSignal({
      signal: `${mainPalace}\u4E3B\u661F${dimStars.map((s) => `${s.name}(${s.brightness})`).join("\u3001")}`,
      direction: "\u963B\u529B",
      weight: "\u4E2D",
      layer: "\u672C\u547D\u5BAB\u7EBF",
      note: "\u4E3B\u661F\u843D\u9677\uFF0C\u53D1\u6325\u6253\u6298\u3001\u5B9C\u501F\u529B"
    });
  }
  const lineStars = (names) => linePalaces.flatMap((name) => {
    const p = palaceOf(chart, name);
    const all = [...p?.majorStars ?? [], ...p?.minorStars ?? []].map((s) => s.name).concat(p?.adjectiveStars ?? []);
    return all.filter((s) => names.includes(s)).map((s) => `${s}\u5728${name}`);
  });
  const auspicious = lineStars(AUSPICIOUS);
  const malefic = lineStars(MALEFIC);
  if (auspicious.length) {
    addSignal({
      signal: `\u5BAB\u7EBF\u4F1A\u5409\u661F\uFF1A${auspicious.slice(0, 4).join("\u3001")}`,
      direction: "\u5229\u597D",
      weight: auspicious.length >= 2 ? "\u4E2D" : "\u5F31",
      layer: "\u672C\u547D\u5BAB\u7EBF",
      note: "\u8F85\u5F3C\u9B41\u94BA\u660C\u66F2\u7984\u9A6C\u4F1A\u7167\uFF0C\u5F97\u52A9\u52A0\u5206"
    });
  }
  if (malefic.length) {
    const inMainMalefic = malefic.some((s) => s.endsWith(`\u5728${mainPalace}`));
    addSignal({
      signal: `\u5BAB\u7EBF\u89C1\u715E\u661F\uFF1A${malefic.slice(0, 4).join("\u3001")}`,
      direction: "\u963B\u529B",
      weight: inMainMalefic ? "\u5F3A" : "\u4E2D",
      layer: "\u672C\u547D\u5BAB\u7EBF",
      note: inMainMalefic ? "\u715E\u5750\u4E3B\u9898\u5BAB\uFF0C\u6CE2\u6298\u70B9\u5728\u6B64" : "\u715E\u5165\u4E09\u65B9\uFF0C\u51B2\u7167\u6253\u6298"
    });
  }
  if (chart.patterns.length) {
    const mingLine = /* @__PURE__ */ new Set(["\u547D\u5BAB", ...Object.values(relations(chart, "\u547D\u5BAB")).flat()]);
    const broken = chart.sihua.some((s) => s.mutagen === "\u5316\u5FCC" && mingLine.has(s.palace)) || lineStars(MALEFIC).length > 0 && mainPalace === "\u547D\u5BAB";
    addSignal({
      signal: `\u683C\u5C40${chart.patterns.map((p) => p.name).join("\u3001")}${broken ? "\u4F46\u6709\u7834\u683C\u4FE1\u53F7" : ""}`,
      direction: broken ? "\u4E2D\u6027" : "\u5229\u597D",
      weight: "\u4E2D",
      layer: "\u5168\u76D8\u6C14\u52BF",
      note: broken ? "\u6210\u683C\u800C\u5E26\u715E\u5FCC\uFF0C\u683C\u5C40\u529B\u91CF\u6253\u6298\u770B" : "\u683C\u5C40\u6210\u7ACB\uFF0C\u5B9A\u4EBA\u751F\u5F62\u6001\u4E0A\u9650"
    });
  }
  const layerSignals = (mutagen, layer, weight) => {
    for (const m of mutagen) {
      if (!lineSet.has(m.palace)) continue;
      addSignal({
        signal: `${layer}${m.star}\u5316${m.mutagen}\u5165${m.palace}`,
        direction: m.mutagen === "\u5FCC" ? "\u963B\u529B" : "\u5229\u597D",
        weight: m.palace === mainPalace && (layer === "\u5927\u9650" || layer === "\u6D41\u5E74") ? "\u4E2D" : weight,
        layer,
        note: m.mutagen === "\u5FCC" ? `${layer}\u5FCC\u51B2\u5BAB\u7EBF\uFF0C\u8BE5\u5C42\u7EA7\u5185\u5B9C\u7559\u4F59\u5730\uFF0C\u4E0D\u8D8A\u7EA7\u63A8\u7FFB\u4E0A\u5C42\u57FA\u8C03` : `${layer}${m.mutagen}\u5F15\u52A8\u5BAB\u7EBF\uFF0C\u8BE5\u5C42\u7EA7\u5185\u6709\u89E6\u53D1\uFF0C\u4E0D\u8D8A\u7EA7\u653E\u5927\u6210\u5B9A\u5C40`
      });
    }
  };
  for (const layer of finalSchoolLayers) {
    layerSignals(
      layer.mutagen,
      layer.label,
      layer.label === "\u5927\u9650" || layer.label === "\u6D41\u5E74" ? "\u5F31" : "\u5F31"
    );
  }
  if (timing) {
    addSignal({
      signal: `\u9010\u5E74\u626B\u63CF\u4F18\u9009 ${timing.bestYears.join("\u3001")} \u5E74\uFF0C\u8C28\u614E ${timing.cautiousYears.join("\u3001")} \u5E74`,
      direction: "\u4E2D\u6027",
      weight: "\u4E2D",
      layer: "\u6D41\u5E74",
      note: "\u9010\u5E74\u5728\u5404\u81EA\u5927\u9650\u80CC\u666F\u4E0B\u8BC4\u5206\u6392\u5E8F\uFF0C\u6D41\u5E74\u53EA\u5B9A\u89E6\u53D1\u7A97\u53E3\u3001\u4E0D\u8D8A\u7EA7\u6539\u672C\u547D"
    });
  }
  if (!natalOnly) {
    addSignal({
      signal: `\u53E0\u8FD0${timeOverlay.effect}\uFF08\u51C0\u89E6\u53D1${signed(timeOverlay.score)}\uFF09`,
      direction: timeOverlay.score >= 0.45 ? "\u5229\u597D" : timeOverlay.score <= -0.45 ? "\u963B\u529B" : "\u4E2D\u6027",
      weight: Math.abs(timeOverlay.score) >= 1.2 ? "\u4E2D" : "\u5F31",
      layer: "\u53E0\u8FD0",
      note: timeOverlay.rule
    });
  }
  for (const school of [natalThreeSchools.sanhe, natalThreeSchools.feixing, natalThreeSchools.sihua]) {
    addSignal({
      signal: `\u672C\u547D${school.name}${school.role}\uFF1A${school.verdict}`,
      direction: school.direction === "\u5229\u597D" ? "\u5229\u597D" : school.direction === "\u963B\u529B" ? "\u963B\u529B" : "\u4E2D\u6027",
      weight: Math.abs(school.score) >= 3 ? "\u5F3A" : Math.abs(school.score) >= 1.5 ? "\u4E2D" : "\u5F31",
      layer: "\u4E09\u6D3E\u7ED3\u5408",
      note: `\u672C\u547D\u65B9\u5411\u5206${signed(school.score)}\uFF08${school.direction}\uFF09\uFF0C\u53E0\u8FD0\u540E\u7EFC\u5408\u88C1\u51B3\u89C1\u4E0B`
    });
  }
  const evidenceCount = reasoning.citations.length;
  const evidenceCap = evidenceCount >= 8 ? 92 : evidenceCount >= 4 ? 86 : evidenceCount >= 2 ? 78 : 65;
  const evidenceStrength = evidenceCount >= 8 ? `\u56FE\u8C31\u4F9D\u636E${evidenceCount}\u6761\uFF0C\u652F\u6491\u8F83\u8DB3` : evidenceCount >= 4 ? `\u56FE\u8C31\u4F9D\u636E${evidenceCount}\u6761\uFF0C\u652F\u6491\u4E2D\u7B49` : evidenceCount >= 2 ? `\u56FE\u8C31\u4F9D\u636E${evidenceCount}\u6761\uFF0C\u652F\u6491\u504F\u8584` : evidenceCount === 1 ? "\u56FE\u8C31\u4F9D\u636E\u4EC51\u6761\uFF0C\u65AD\u8BED\u5FC5\u987B\u6536\u7D27" : "\u56FE\u8C31\u672A\u53EC\u56DE\u76F4\u63A5\u4F9D\u636E\uFF0C\u53EA\u80FD\u4F9D\u547D\u76D8\u4E8B\u5B9E\u8BF4\u503E\u5411";
  const natalNet = schoolsNet(natalThreeSchools);
  const partnerNet = partnerNatalSchools ? schoolsNet(partnerNatalSchools) : 0;
  const momentumBase = partnerMomentum ? (momentum.score + partnerMomentum.score) / 2 : momentum.score;
  const palaceBase = partnerNatalSchools ? (natalNet + partnerNet) / 2 : natalNet;
  const finalScore = round1(clamp(
    momentumBase * 0.2 + palaceBase * 0.65 + timeOverlay.score,
    -8,
    8
  ));
  const conflicts = [];
  const sign = (n) => n >= 1 ? 1 : n <= -1 ? -1 : 0;
  if (sign(momentumBase) !== 0 && sign(palaceBase) !== 0 && sign(momentumBase) !== sign(palaceBase)) {
    conflicts.push(`\u5168\u76D8\u80CC\u666F${momentumBase > 0 ? "\u504F\u5F3A" : "\u504F\u5F31"}\uFF0C\u4F46${mainPalace}\u56DB\u5BAB\u672C\u547D\u4E09\u6D3E${palaceBase > 0 ? "\u504F\u5229\u597D" : "\u504F\u627F\u538B"}\uFF1A\u4EE5\u4E3B\u95EE\u5BAB\u5B9A\u4E13\u9898\u3001\u5168\u76D8\u53EA\u6821\u51C6\u4E0A\u9650\uFF0C\u4E0D\u628A\u4E13\u9898\u8C61\u653E\u5927\u6210\u5168\u76D8\u5B9A\u5C40\uFF0C\u4E5F\u4E0D\u62FF\u5168\u76D8\u6C14\u52BF\u538B\u8FC7\u95EE\u9898`);
  }
  if (!natalOnly && sign(palaceBase) !== 0 && sign(timeOverlay.score) !== 0 && sign(palaceBase) !== sign(timeOverlay.score)) {
    conflicts.push(`\u672C\u547D${mainPalace}\u56DB\u5BAB${palaceBase > 0 ? "\u504F\u5229\u597D" : "\u504F\u627F\u538B"}\uFF0C\u9650\u5E74\u53E0\u52A0${timeOverlay.score > 0 ? "\u504F\u89E6\u53D1\u5229\u597D" : "\u504F\u5236\u7EA6"}\uFF1A\u547C\u5E94/\u51B2\u7A81\u6309\u6761\u4EF6\u5224\u65AD\uFF0C\u8FD0\u9650\u53EA\u6539\u9636\u6BB5\u8282\u594F\u4E0E\u7A97\u53E3\uFF0C\u4E0D\u63A8\u7FFB\u672C\u547D\u4E3B\u8C03`);
  }
  if (threeSchools.agreement.startsWith("\u4E09\u6D3E\u5206\u6B67") || threeSchools.agreement.startsWith("\u4E8C\u6BD4\u4E00")) {
    conflicts.push(`\u4E09\u6D3E${threeSchools.agreement}\uFF1A\u4E09\u5408\u770B\u7ED3\u6784\u3001\u661F\u66DC\u770B\u8868\u73B0\u3001\u56DB\u5316\u770B\u53D8\u5316\u6027\u8D28\u3001\u98DE\u661F\u770B\u53D8\u5316\u8DEF\u5F84\uFF0C\u5C11\u6570\u6D3E\u5199\u6210\u6761\u4EF6\u53E5\uFF0C\u4E0D\u786C\u51D1\u4E00\u81F4`);
  }
  const hasConflict = signals.some((x) => x.direction === "\u5229\u597D") && signals.some((x) => x.direction === "\u963B\u529B");
  if (hasConflict && conflicts.length === 0) {
    conflicts.push("\u4FE1\u53F7\u5409\u51F6\u5E76\u5B58\uFF1A\u6309\u95EE\u9898\u4E0E\u4E3B\u95EE\u5BAB>\u5BAB\u5185/\u56DB\u5BAB\u7ED3\u6784>\u751F\u5E74\u56DB\u5316>\u5927\u9650>\u6D41\u5E74>\u6D41\u6708/\u6D41\u65E5/\u6D41\u65F6\u7684\u5C42\u7EA7\u88C1\u4E3B\u6B21\uFF0C\u5168\u76D8\u6C14\u52BF\u53EA\u4F5C\u80CC\u666F\u6821\u51C6\uFF0C\u4F4E\u5C42\u4FE1\u53F7\u53EA\u4F5C\u6761\u4EF6");
  }
  if (evidenceCount < 2) conflicts.push(`${evidenceStrength}\uFF0C\u7F6E\u4FE1\u5EA6\u5C01\u9876${evidenceCap}\uFF0C\u4E0D\u4E0B\u6B7B\u65AD`);
  if (!conflicts.length) conflicts.push("\u4E3B\u95EE\u5BAB\u56DB\u5BAB\u3001\u56DB\u5316\u6027\u8D28\u3001\u98DE\u661F\u8DEF\u5F84\u4E0E\u9650\u5E74\u89E6\u53D1\u5927\u4F53\u540C\u5411\uFF0C\u65E0\u9700\u5F3A\u884C\u5236\u9020\u77DB\u76FE\uFF1B\u4ECD\u4EE5\u5316\u5FCC\u8BFE\u9898\u4F5C\u8FB9\u754C");
  const finalTone = finalScore >= 3 ? "\u53EF\u8FDB\u53D6" : finalScore >= 1 ? "\u53EF\u4E3A\u5E26\u4FDD\u7559" : finalScore > -1 ? "\u53EA\u8BF4\u503E\u5411" : finalScore > -3 ? "\u5148\u8865\u540E\u8FDB" : "\u5B9C\u5B88\u4E0D\u5B9C\u653B";
  const arbitration = {
    conflicts,
    hierarchy: [
      "\u5148\u5B9A\u95EE\u9898\u4E0E\u4E3B\u95EE\u5BAB\uFF0C\u4E09\u65B9\u56DB\u6B63\u4EE5\u4E3B\u95EE\u5BAB\u4E3A\u4E2D\u5FC3\uFF0C\u4E0D\u5957\u547D\u5BAB\u7EC4\u5408",
      "\u5148\u8BFB\u5BAB\u5185\u661F\u66DC\u7EC4\u5408\uFF0C\u518D\u5408\u770B\u56DB\u5BAB\uFF1A\u4E09\u5408\u770B\u7ED3\u6784\uFF0C\u661F\u66DC\u770B\u8868\u73B0",
      "\u751F\u5E74\u56DB\u5316\u5148\u884C\u3001\u8FD0\u9650\u56DB\u5316\u5206\u5C42\uFF1A\u56DB\u5316\u770B\u53D8\u5316\u6027\u8D28",
      "\u98DE\u661F\u8FFD\u4ECE\u54EA\u6765\u5230\u54EA\u91CC\uFF1A\u98DE\u661F\u770B\u53D8\u5316\u8DEF\u5F84\uFF0C\u5355\u6761\u98DE\u5316\u4E0D\u76F4\u63A5\u65AD",
      "\u5927\u9650\u5B9A\u5341\u5E74\u6C14\u5019\uFF0C\u6D41\u5E74\u5B9A\u89E6\u53D1\uFF0C\u6D41\u6708/\u6D41\u65E5/\u6D41\u65F6\u53EA\u5B9A\u7A97\u53E3\u5F3A\u5F31\uFF1B\u547C\u5E94\u5219\u5177\u4F53\u3001\u51B2\u7A81\u5219\u6761\u4EF6\u5224\u65AD",
      "\u5168\u76D8\u6C14\u52BF\u53EA\u6821\u51C6\u627F\u63A5\u4E0A\u9650\u4E0E\u957F\u671F\u8BFE\u9898\uFF0C\u56FE\u8C31\u4F9D\u636E\u5B9A\u65AD\u8BED\u5F3A\u5EA6"
    ],
    finalTone,
    finalScore,
    evidenceStrength,
    verdict: `\u88C1\u51B3\u4E3A\u300C${finalTone}\u300D\uFF08\u7EFC\u5408\u5206${signed(finalScore)}\uFF09\uFF1A\u5168\u76D8${momentum.tone}${partnerMomentum ? `\u3001\u4E59\u65B9${partnerMomentum.tone}` : ""}\u53EA\u4F5C\u80CC\u666F\u6821\u51C6\uFF0C${mainPalace}\u56DB\u5BAB\u4E09\u6D3E${threeSchools.agreement}\u5B9A\u4E13\u9898\u4E3B\u8C03\uFF0C${natalOnly ? "\u672C\u547D\u9898\u4E0D\u53E0\u8FD0" : `\u9650\u5E74\u53E0\u52A0${timeOverlay.effect}\uFF08${signed(timeOverlay.score)}\uFF09\u53EA\u5B9A\u9636\u6BB5\u89E6\u53D1`}\uFF1B${conflicts[0]}\u3002`
  };
  const priority = `${arbitration.verdict}${threeSchools.verdict}`;
  const citationLine = (c) => `\u300A${c.label}\u300B\uFF08\u6765\u6E90\uFF1A${c.source || "\u672A\u6807\u6CE8"}${c.license ? `\uFF0C${c.license}` : ""}\uFF09`;
  const relevantCitations = (kind) => reasoning.citations.filter((c) => {
    const text = `${c.label} ${c.text}`;
    if (kind === "sanhe") {
      return linePalaces.some((name) => c.label.includes(`\u5728${name}`) || c.label === name) || chart.patterns.some((p) => c.label === p.name) || /三方四正|会照|庙旺|落陷/.test(text);
    }
    if (kind === "feixing") return /飞.+化[禄权科忌]入|来因|自化/.test(text);
    return /化[禄权科忌]入/.test(text);
  });
  const schoolEvidenceOf = (school, kind) => {
    const cites = relevantCitations(kind).slice(0, 3);
    return `${school.name}${school.role}\uFF1A\u786E\u5B9A\u6027\u6392\u76D8\u4E8B\u5B9E\u300C${school.facts.slice(0, 2).join("")}\u300D` + (cites.length ? `\uFF1B\u56FE\u8C31\u4F9D\u636E ${cites.map(citationLine).join("\u3001")}` : "\uFF1B\u56FE\u8C31\u6682\u672A\u53EC\u56DE\u8BE5\u6D3E\u76F4\u63A5\u4F9D\u636E\uFF0C\u987B\u8865\u67E5");
  };
  const schoolEvidence = {
    sanhe: schoolEvidenceOf(threeSchools.sanhe, "sanhe"),
    feixing: schoolEvidenceOf(threeSchools.feixing, "feixing"),
    sihua: schoolEvidenceOf(threeSchools.sihua, "sihua")
  };
  const graphEvidence = [
    ...reasoning.citations.slice(0, 6).map(citationLine),
    ...reasoning.ancient.items.slice(0, 2).map((c) => `\u53E4\u7C4D${citationLine(c)}`),
    ...reasoning.classNotes.items.slice(0, 2).map((c) => `\u8BFE\u5802\u7B14\u8BB0${citationLine(c)}`)
  ];
  const userContext = [
    question,
    ...(opts.history ?? []).filter((t) => t.role === "user").map((t) => t.text)
  ].join("\uFF1B");
  const realityMarkers = [
    [/现在|目前|最近|正在|已经|刚|今年|明年|下个月|这段时间/, "\u5DF2\u8BF4\u660E\u5F53\u524D\u9636\u6BB5"],
    [/公司|岗位|工作|行业|老板|同事|offer|项目|客户|收入|预算|存款|贷款/, "\u5DF2\u8BF4\u660E\u804C\u4E1A/\u8D22\u52A1\u5904\u5883"],
    [/对象|伴侣|男友|女友|丈夫|妻子|结婚|分手|相亲|孩子|备孕|怀孕/, "\u5DF2\u8BF4\u660E\u5173\u7CFB/\u5BB6\u5EAD\u5904\u5883"],
    [/还是|或者|选择|跳槽|离职|创业|买房|搬家|出国|考试|考研|手术|治疗/, "\u5DF2\u8BF4\u660E\u5F85\u51B3\u4E8B\u9879\u6216\u9009\u9879"],
    [/北京|上海|广州|深圳|成都|杭州|南京|武汉|西安|重庆|异地|老家/, "\u5DF2\u8BF4\u660E\u5730\u70B9\u6761\u4EF6"]
  ];
  const realityHits = realityMarkers.filter(([re]) => re.test(userContext)).map(([, label]) => label);
  const ambiguousReference = /^(这个|那个|他|她|那边|这件事|这种情况)/.test(question.trim()) && !(opts.history ?? []).some((t) => t.role === "user" && t.text.trim().length >= 8);
  const realityFit = realityHits.length >= 2 ? `\u53D6\u8C61\u8D34\u5408\u7528\u6237\u5DF2\u8BF4\u660E\u7684\u73B0\u5B9E\u5904\u5883\uFF08${realityHits.join("\u3001")}\uFF09\uFF0C\u53EA\u5728\u8FD9\u4E9B\u6761\u4EF6\u5185\u843D\u8C61\uFF0C\u4E0D\u989D\u5916\u5047\u8BBE\u804C\u4E1A\u3001\u5173\u7CFB\u6216\u91D1\u989D\u3002` : realityHits.length === 1 ? `\u53D6\u8C61\u53EA\u8D34\u5408\u95EE\u9898\u5DF2\u8BF4\u660E\u7684\u4E00\u5C42\u5904\u5883\uFF08${realityHits[0]}\uFF09\uFF1B\u5176\u4F59\u73B0\u5B9E\u6761\u4EF6\u672A\u63D0\u4F9B\uFF0C\u4E0D\u5047\u8BBE\u5177\u4F53\u804C\u4E1A\u3001\u5173\u7CFB\u72B6\u6001\u6216\u91D1\u989D\u3002` : "\u7528\u6237\u5C1A\u672A\u63D0\u4F9B\u5177\u4F53\u73B0\u5B9E\u5904\u5883\uFF0C\u53D6\u8C61\u53EA\u80FD\u8D34\u5408\u95EE\u9898\u4E3B\u9898\uFF1B\u4E0D\u5047\u8BBE\u5177\u4F53\u804C\u4E1A\u3001\u5173\u7CFB\u72B6\u6001\u3001\u91D1\u989D\u6216\u4E8B\u4EF6\uFF0C\u7ED3\u8BBA\u987B\u7559\u5F85\u73B0\u5B9E\u6761\u4EF6\u6821\u51C6\u3002";
  const supportLine = linePalaces.map((name) => `${name}\u4E3B\u661F${majorLine(chart, name)}`).join("\uFF1B");
  const partnerSupportLine = chartB ? `\uFF1B\u4E59\u65B9\u540C\u4EE5${mainPalace}\u4E3A\u4E2D\u5FC3\u56DB\u5BAB\uFF1A${linePalaces.map((name) => `${name}\u4E3B\u661F${majorLine(chartB, name)}`).join("\uFF1B")}` : "";
  const natalSihuaLine = [...chart.sihua].sort((a, b) => ["\u5316\u7984", "\u5316\u6743", "\u5316\u79D1", "\u5316\u5FCC"].indexOf(a.mutagen) - ["\u5316\u7984", "\u5316\u6743", "\u5316\u79D1", "\u5316\u5FCC"].indexOf(b.mutagen)).map((s) => `\u751F\u5E74\u5C42${s.star}${s.mutagen}\u5165${s.palace}${lineSet.has(s.palace) ? "\uFF08\u5165\u56DB\u5BAB\uFF09" : "\uFF08\u56DB\u5BAB\u5916\u80CC\u666F\uFF09"}`).join("\u3001");
  const flyingLine = [
    ...flyingMutagen(chart, mainPalace).filter((f) => f.mutagen === "\u7984" || f.mutagen === "\u5FCC").map((f) => `${mainPalace}\u98DE${f.star}\u5316${f.mutagen}\u5165${f.toPalace}`),
    ...chart.palaces.flatMap((palace) => palace.name === mainPalace ? [] : flyingMutagen(chart, palace.name).filter((f) => f.toPalace === mainPalace && (f.mutagen === "\u7984" || f.mutagen === "\u5FCC")).map((f) => `${palace.name}\u98DE${f.star}\u5316${f.mutagen}\u5165${mainPalace}`))
  ].join("\u3001");
  const limiterLine = [
    ...conflicts,
    malefic.length ? `\u56DB\u5BAB\u715E\u661F${malefic.slice(0, 4).join("\u3001")}` : "",
    chart.sihua.filter((s) => s.mutagen === "\u5316\u5FCC" && lineSet.has(s.palace)).map((s) => `${s.star}\u5316\u5FCC\u5165${s.palace}`).join("\u3001"),
    `\u5168\u76D8\u80CC\u666F\u8BFE\u9898\uFF1A${momentum.\u8BFE\u9898}`
  ].filter(Boolean).join("\uFF1B");
  const schoolCitationCounts = {
    sanhe: relevantCitations("sanhe").length,
    feixing: relevantCitations("feixing").length,
    sihua: relevantCitations("sihua").length
  };
  const checks = [
    {
      key: "question",
      label: "\u5BF9\u5E94\u95EE\u9898",
      status: ambiguousReference ? "\u7F3A\u5931" : explicitPalace || route || timing || focusYear || focusLayer || chartB || isConcept ? "\u5B8C\u6574" : "\u90E8\u5206",
      answer: `\u5BF9\u5E94\u95EE\u9898\u300C${question}\u300D\uFF0C\u5148\u5B9A\u4E3A\u300C${topicLabel}\u300D\uFF0C\u518D\u5B9A\u4E3B\u95EE\u5BAB${mainPalace}\uFF08${PALACE_THEME[mainPalace] ?? mainPalace}\uFF09\uFF0C\u4E09\u65B9\u56DB\u6B63\u4EE5\u5B83\u4E3A\u4E2D\u5FC3\uFF08${linePalaces.join("\u3001")}\uFF09\uFF0C\u4E0D\u5957\u547D\u5BAB\u7EC4\u5408\u3002`,
      limitation: ambiguousReference ? "\u95EE\u9898\u6307\u4EE3\u672A\u5BF9\u51C6\uFF0C\u8865\u67E5\u76D8\u9762\u4E5F\u65E0\u6CD5\u66FF\u4EE3\u7528\u6237\u8BF4\u660E\uFF1B\u987B\u5148\u8FFD\u95EE\u6216\u53EA\u8BF4\u503E\u5411\u3002" : "\u95EE\u9898\u8F83\u5BBD\uFF0C\u5224\u65AD\u53EA\u8986\u76D6\u5DF2\u5F52\u5165\u7684\u4E3B\u9898\uFF0C\u4E0D\u6269\u5C55\u6210\u5168\u76D8\u5B9A\u8BBA\u3002"
    },
    {
      key: "support",
      label: "\u5BAB\u4F4D\u661F\u66DC\u652F\u6301",
      status: linePalaces.length >= 4 ? "\u5B8C\u6574" : "\u90E8\u5206",
      answer: `\u5148\u8BFB${mainPalace}\u5BAB\u5185\u7EC4\u5408\uFF0C\u518D\u5408\u770B\u56DB\u5BAB${linePalaces.join("\u3001")}\uFF1A${supportLine}${partnerSupportLine}\u3002`,
      limitation: "\u56DB\u5BAB\u661F\u66DC\u4E0D\u5B8C\u6574\u65F6\u53EA\u4F5C\u7ED3\u6784\u503E\u5411\uFF0C\u4E0D\u4EE5\u5355\u661F\u5B9A\u4E8B\uFF0C\u4E5F\u4E0D\u62FF\u547D\u5BAB\u7EC4\u5408\u66FF\u4EE3\u4E3B\u95EE\u5BAB\u3002"
    },
    {
      key: "sihua",
      label: "\u56DB\u5316\u5F71\u54CD",
      status: chart.sihua.length && (natalOnly || finalSchoolLayers.length || timing) ? "\u5B8C\u6574" : chart.sihua.length || flyingLine ? "\u90E8\u5206" : "\u7F3A\u5931",
      answer: [
        natalSihuaLine ? `\u751F\u5E74\u56DB\u5316\u9010\u6761\uFF1A${natalSihuaLine}` : "\u751F\u5E74\u56DB\u5316\u672A\u5B9A\u4F4D",
        finalSchoolLayers.length ? `\u8FD0\u9650\u56DB\u5316\u5206\u5C42\uFF1A${finalSchoolLayers.map((layer) => `${layer.source}\uFF0C${layer.mutagen.map((m) => `${layer.label}${m.star}\u5316${m.mutagen}\u5165${m.palace}`).join("\u3001")}`).join("\uFF1B")}` : natalOnly ? "\u672C\u547D\u9898\u4E0D\u53E0\u8FD0\u9650\u56DB\u5316" : timing ? "\u65F6\u673A\u9898\u9010\u5E74\u5728\u5404\u81EA\u5927\u9650\u80CC\u666F\u4E0B\u770B\u6D41\u5E74\u56DB\u5316\u89E6\u53D1" : "\u8FD0\u9650\u56DB\u5316\u672A\u76F4\u63A5\u89E6\u53D1\u56DB\u5BAB",
        flyingLine ? `\u98DE\u661F\u8DEF\u5F84\uFF1A${flyingLine}\uFF08\u5355\u6761\u53EA\u4F5C\u7EBF\u7D22\uFF09` : "\u98DE\u661F\u65E0\u7984\u5FCC\u76F4\u5165\u76F4\u51FA\u4E3B\u95EE\u5BAB"
      ].filter(Boolean).join("\uFF1B") + "\u3002",
      limitation: "\u56DB\u5316\u672A\u76F4\u5165\u56DB\u5BAB\u6216\u672A\u88AB\u9650\u5E74\u89E6\u53D1\u65F6\uFF0C\u53D8\u5316\u6027\u8D28\u53EA\u4F5C\u80CC\u666F\uFF0C\u4E0D\u628A\u80CC\u666F\u8C61\u8BF4\u6210\u5DF2\u5E94\u671F\uFF1B\u5355\u6761\u98DE\u5316\u4E0D\u76F4\u63A5\u65AD\u3002"
    },
    {
      key: "timeLayer",
      label: "\u65F6\u95F4\u5C42\u6B21",
      status: natalOnly || timing ? "\u5B8C\u6574" : timeOverlay.layers.length > 1 && overlayHits.length ? "\u5B8C\u6574" : timeOverlay.layers.length > 1 ? "\u90E8\u5206" : "\u7F3A\u5931",
      answer: natalOnly ? "\u51FA\u73B0\u5728\u672C\u547D\u5C42\uFF0C\u53EA\u8BBA\u5148\u5929\u7ED3\u6784\u4E0E\u957F\u671F\u8BFE\u9898\uFF0C\u4E0D\u53E0\u5927\u9650\u6D41\u5E74\u3002" : `\u51FA\u73B0\u5728${timeOverlay.scope}\uFF1B${timeOverlay.hierarchy}\uFF1B\u9650\u5E74\u53E0\u52A0${timeOverlay.effect}\uFF08\u51C0\u89E6\u53D1${signed(timeOverlay.score)}\uFF09\u3002`,
      limitation: "\u9650\u5E74\u547C\u5E94\u624D\u6536\u7D27\u5230\u5177\u4F53\u7A97\u53E3\uFF0C\u51B2\u7A81\u53EA\u4F5C\u6761\u4EF6\u5224\u65AD\uFF1B\u4E0B\u5C42\u4E0D\u8D8A\u7EA7\u63A8\u7FFB\u672C\u547D\u4E0E\u5927\u9650\u3002"
    },
    {
      key: "limiters",
      label: "\u9650\u5236\u7EBF\u7D22",
      status: limiterLine ? "\u5B8C\u6574" : "\u90E8\u5206",
      answer: `\u9650\u5236\u7EBF\u7D22\uFF1A${limiterLine || "\u672A\u89C1\u5F3A\u9650\u5236\u4FE1\u53F7\uFF0C\u53EA\u4FDD\u7559\u4E3B\u9898\u4E0E\u7A97\u53E3\u8FB9\u754C"}\u3002`,
      limitation: "\u9650\u5236\u7EBF\u7D22\u51B3\u5B9A\u65AD\u8BED\u5F3A\u5EA6\uFF1B\u5C11\u6570\u6D3E\u4E0E\u5316\u5FCC\u8BFE\u9898\u5FC5\u987B\u5199\u6210\u6761\u4EF6\uFF0C\u4E0D\u786C\u51D1\u4E00\u81F4\u3002"
    },
    {
      key: "schoolEvidence",
      label: "\u4E09\u6D3E\u8BC1\u636E\u6765\u6E90",
      status: [threeSchools.sanhe, threeSchools.feixing, threeSchools.sihua].some((s) => s.facts.length === 0) ? "\u7F3A\u5931" : Object.values(schoolCitationCounts).every((n) => n > 0) ? "\u5B8C\u6574" : "\u90E8\u5206",
      answer: `${schoolEvidence.sanhe} ${schoolEvidence.feixing} ${schoolEvidence.sihua}`,
      limitation: "\u4EFB\u4E00\u6D3E\u7F3A\u56FE\u8C31\u76F4\u63A5\u4F9D\u636E\u65F6\uFF0C\u8BE5\u6D3E\u53EA\u4FDD\u7559\u786E\u5B9A\u6027\u76D8\u9762\u4E8B\u5B9E\u5E76\u964D\u4F4E\u6743\u91CD\uFF0C\u4E0D\u7528\u53E6\u4E24\u6D3E\u5192\u5145\u3002"
    },
    {
      key: "graphEvidence",
      label: "\u56FE\u8C31\u4F9D\u636E\u51FA\u5904",
      status: evidenceCount >= 4 ? "\u5B8C\u6574" : evidenceCount >= 1 ? "\u90E8\u5206" : "\u7F3A\u5931",
      answer: graphEvidence.length ? `\u56FE\u8C31\u4F9D\u636E\u51FA\u5904\uFF1A${graphEvidence.join("\u3001")}\uFF1B\u53E6\u6709\u53E4\u7C4D${reasoning.ancient.total}\u6BB5\u3001\u8BFE\u5802\u7B14\u8BB0${reasoning.classNotes.total}\u6761\u53EF\u6838\u5BF9\u3002` : "\u56FE\u8C31\u672A\u53EC\u56DE\u53EF\u6838\u5BF9\u51FA\u5904\u3002",
      limitation: "\u51FA\u5904\u4E0D\u8DB3\u65F6\u53EA\u4F9D\u786E\u5B9A\u6027\u547D\u76D8\u4E8B\u5B9E\u8BF4\u503E\u5411\uFF0C\u4E0D\u5F15\u7528\u672A\u53EC\u56DE\u7684\u5178\u7C4D\u6216\u6848\u4F8B\u3002"
    },
    {
      key: "realityFit",
      label: "\u53D6\u8C61\u73B0\u5B9E\u8D34\u5408",
      status: ambiguousReference ? "\u7F3A\u5931" : realityHits.length >= 2 ? "\u5B8C\u6574" : "\u90E8\u5206",
      answer: realityFit,
      limitation: "\u73B0\u5B9E\u5904\u5883\u672A\u8BF4\u6E05\u65F6\uFF0C\u53D6\u8C61\u53EA\u5230\u4E3B\u9898\u5C42\uFF1B\u8865\u5145\u5F53\u524D\u5904\u5883\u4E0E\u9009\u9879\u540E\u624D\u80FD\u6536\u7D27\u5230\u5177\u4F53\u884C\u52A8\u3002"
    }
  ];
  const missing = checks.filter((c) => c.status === "\u7F3A\u5931").map((c) => c.label);
  const partial = checks.filter((c) => c.status === "\u90E8\u5206").map((c) => c.label);
  const confidencePenalty = Math.min(28, missing.length * 10 + partial.length * 4);
  const completeness = {
    prompt: COMPLETENESS_PROMPT,
    checks,
    missing,
    partial,
    complete: missing.length === 0 && partial.length === 0,
    supplementaryNeeded: missing.length > 0 || partial.length > 0,
    confidencePenalty,
    limitation: missing.length || partial.length ? `\u5B8C\u6574\u6027\u9650\u5236\uFF1A${[...missing.map((x) => `${x}\u7F3A\u5931`), ...partial.map((x) => `${x}\u4EC5\u90E8\u5206`)].join("\u3001")}\u3002\u5DF2\u964D\u4F4E\u7F6E\u4FE1\u5EA6${confidencePenalty}\u5206\u5E76\u6536\u7D27\u65AD\u8BED\uFF1B\u8865\u9F50\u73B0\u5B9E\u5904\u5883\u6216\u4F9D\u636E\u524D\u4E0D\u786C\u65AD\u3002` : "\u5B8C\u6574\u6027\u81EA\u68C0\u516B\u9879\u9F50\u5168\uFF1B\u4ECD\u53EA\u65AD\u4E3B\u9898\u4E0E\u7A97\u53E3\uFF0C\u4E0D\u865A\u6784\u5177\u4F53\u4E8B\u4EF6\u3002",
    schoolEvidence,
    graphEvidence,
    realityFit
  };
  const concordance = threeSchools.agreement.startsWith("\u4E09\u6D3E\u540C\u5411") ? 10 : threeSchools.agreement.startsWith("\u4E8C\u6D3E\u540C\u5411") ? 6 : threeSchools.agreement.startsWith("\u504F") ? 3 : threeSchools.agreement.startsWith("\u4E8C\u6BD4\u4E00") ? 2 : threeSchools.agreement.startsWith("\u4E09\u6D3E\u5206\u6B67") ? -8 : hasConflict ? -5 : 6;
  const momentumAlignment = sign(momentumBase) !== 0 && sign(palaceBase) !== 0 ? sign(momentumBase) === sign(palaceBase) ? 4 : -5 : 0;
  const timeAlignment = natalOnly || sign(timeOverlay.score) === 0 || sign(palaceBase) === 0 ? 0 : sign(timeOverlay.score) === sign(palaceBase) ? 4 : -4;
  const confidence = Math.max(35, Math.min(
    evidenceCap,
    58 + Math.min(16, evidenceCount * 2) + concordance + momentumAlignment + timeAlignment + (depth === "\u6DF1" ? 3 : depth === "\u8F7B" ? -4 : 0) - completeness.confidencePenalty
  ));
  const confidenceNote = `${mainPalace}\u56DB\u5BAB${threeSchools.agreement}\uFF0C\u9650\u5E74${timeOverlay.effect}\uFF0C\u5168\u76D8\u80CC\u666F${momentum.tone}\uFF0C\u77DB\u76FE${conflicts.length}\u9879\u5DF2\u6309\u5C42\u7EA7\u88C1\u51B3\uFF0C${evidenceStrength}\u5C01\u9876${evidenceCap}` + (completeness.confidencePenalty ? `\uFF0C\u5B8C\u6574\u6027\u81EA\u68C0\u6263${completeness.confidencePenalty}\u5206\uFF08${[...completeness.missing, ...completeness.partial].join("\u3001")}\u672A\u5B8C\u5168\u7B54\u6E05\uFF09` : "\uFF0C\u5B8C\u6574\u6027\u81EA\u68C0\u516B\u9879\u9F50\u5168") + "\uFF1B" + (confidence >= 80 && completeness.complete ? "\u53EF\u4E0B\u660E\u786E\u65AD\u8BED\u3002" : confidence >= 65 && completeness.missing.length === 0 ? "\u65AD\u8BED\u5E26\u4FDD\u7559\u3002" : "\u53EA\u8BF4\u503E\u5411\u3002");
  const guardrailTopic = /健康|身体|疾病|手术|投资|股票|基金|理财|结婚|婚嫁|离婚|生育|怀孕|孩子/.test(question);
  const strength = completeness.missing.length > 0 ? "\u53EA\u8BF4\u503E\u5411" : guardrailTopic || completeness.partial.length >= 2 ? confidence >= 65 ? "\u5E26\u4FDD\u7559" : "\u53EA\u8BF4\u503E\u5411" : confidence >= 80 && completeness.complete ? "\u660E\u786E" : confidence >= 65 ? "\u5E26\u4FDD\u7559" : "\u53EA\u8BF4\u503E\u5411";
  const timingText = timing ? `\u4F18\u9009\u7A97\u53E3${timing.bestYears.join("\u3001")}\u5E74\uFF0C\u8C28\u614E${timing.cautiousYears.join("\u3001")}\u5E74\uFF1B\u5148\u770B\u5927\u9650\u6C14\u5019\uFF0C\u518D\u7528\u6D41\u5E74\u89E6\u53D1\u5B9A\u5E74\u4EFD` : natalOnly ? "\u672C\u547D\u9898\u4E0D\u786C\u7ED9\u5E94\u671F\u5E74\u4EFD\uFF1B\u5E94\u671F\u987B\u53E6\u770B\u5927\u9650\u4E0E\u6D41\u5E74\u591A\u5C42\u53E0\u52A0" : focusLayer ? `${focusLayer.dateLabel}\u4E3A${focusLayer.label}\u5C42\u5E94\u671F\uFF0C\u53EA\u5224\u65AD\u8BE5\u5C42\u7EA7\u7A97\u53E3\uFF0C\u4E0D\u8D8A\u7EA7\u63A8\u4E00\u751F` : focusYear ? `${focusYear}\u5E74\u4E3A\u5E94\u671F\u5E74\u4EFD\uFF0C\u4EE5\u8BE5\u5E74\u6240\u5904\u5927\u9650\u4E3A\u80CC\u666F\u3001\u6D41\u5E74\u53E0\u5BAB\u5B9A\u4E3B\u9898` : timeOverlay.effect === "\u653E\u5927" || timeOverlay.effect === "\u89E6\u53D1" ? `${atYear}\u5E74\u524D\u540E\u8FD0\u9650\u5DF2\u89E6\u53D1${mainPalace}\u7EBF\uFF0C\u53EF\u4F5C\u5F53\u524D\u7A97\u53E3\uFF1B\u5927\u4E8B\u4ECD\u9700\u5927\u9650\u4E0E\u6D41\u5E74\u540C\u6307\u4E00\u5BAB` : timeOverlay.effect === "\u5236\u7EA6" ? `${atYear}\u5E74\u524D\u540E\u4EE5\u5B88\u6210\u4E3A\u4E3B\uFF0C\u5F85\u5927\u9650/\u6D41\u5E74\u540C\u5411\u53E0\u52A0\u518D\u653E\u5927\u884C\u52A8` : "\u5F53\u524D\u8FD0\u9650\u89E6\u53D1\u4E0D\u5F3A\uFF0C\u4E0D\u786C\u7ED9\u5177\u4F53\u5E74\u4EFD\uFF1B\u7B49\u5927\u9650\u4E0E\u6D41\u5E74\u540C\u6307\u5BAB\u7EBF\u518D\u5B9A\u7A97\u53E3";
  const action = finalTone === "\u53EF\u8FDB\u53D6" ? `\u987A\u7740${mainPalace}\uFF08${PALACE_THEME[mainPalace] ?? mainPalace}\uFF09\u7684\u5229\u597D\u4FE1\u53F7\u63A8\u8FDB\uFF0C\u540C\u65F6\u907F\u5F00\u5316\u5FCC\u8BFE\u9898` : finalTone === "\u53EF\u4E3A\u5E26\u4FDD\u7559" ? `\u53EF\u4EE5\u63A8\u8FDB${PALACE_THEME[mainPalace] ?? mainPalace}\uFF0C\u4F46\u628A\u5C11\u6570\u6D3E\u6307\u51FA\u7684\u98CE\u9669\u5199\u8FDB\u8BA1\u5212\u3001\u7559\u9000\u8DEF` : finalTone === "\u5148\u8865\u540E\u8FDB" ? `\u5148\u8865${mainPalace}\u7EBF\u6839\u57FA\u4E0E\u5316\u5FCC\u8BFE\u9898\uFF0C\u518D\u7B49\u8FD0\u9650\u540C\u5411\u65F6\u63A8\u8FDB` : finalTone === "\u5B9C\u5B88\u4E0D\u5B9C\u653B" ? `\u5148\u5B88\u6839\u57FA\u3001\u758F\u901A\u5FCC\u7684\u53BB\u5411\uFF0C\u4E0D\u5728\u5236\u7EA6\u671F\u786C\u63A8${PALACE_THEME[mainPalace] ?? mainPalace}` : `\u53EA\u6309\u503E\u5411\u5C0F\u6B65\u9A8C\u8BC1${PALACE_THEME[mainPalace] ?? mainPalace}\uFF0C\u4E0D\u51ED\u5355\u5C42\u4FE1\u53F7\u4E0B\u91CD\u6CE8`;
  const boundaryBase = guardrailTopic ? "\u5065\u5EB7\u3001\u6295\u8D44\u3001\u5A5A\u5AC1\u3001\u751F\u80B2\u53EA\u8C08\u4F20\u7EDF\u89C6\u89D2\u503E\u5411\u4E0E\u7A97\u53E3\uFF0C\u4E0D\u4F5C\u786E\u5B9A\u6027\u65AD\u8A00\uFF0C\u73B0\u5B9E\u4E13\u4E1A\u610F\u89C1\u4F18\u5148" : evidenceCount < 2 ? "\u4F9D\u636E\u504F\u8584\uFF0C\u53EA\u8BF4\u503E\u5411\uFF1B\u8865\u5145\u73B0\u5B9E\u6761\u4EF6\u6216\u6307\u5B9A\u5E74\u4EFD\u540E\u53EF\u518D\u6536\u7D27\u5E94\u671F" : "\u65AD\u8BED\u53EA\u5230\u4E3B\u9898\u4E0E\u7A97\u53E3\u5C42\uFF0C\u4E0D\u865A\u6784\u5177\u4F53\u4E8B\u4EF6\u3001\u4EBA\u540D\u3001\u91D1\u989D\u6216\u5FC5\u7136\u7ED3\u679C";
  const boundary = completeness.complete ? boundaryBase : `${boundaryBase}\uFF1B${completeness.limitation}`;
  const verdictFrame = {
    strength,
    timing: timingText,
    action,
    boundary,
    verdict: `\u65AD\u8BED\u5F3A\u5EA6\u300C${strength}\u300D\uFF0C\u4E3B\u8C03\u300C${finalTone}\u300D\uFF1B\u5E94\u671F\uFF1A${timingText}\uFF1B\u884C\u52A8\uFF1A${action}\uFF1B\u8FB9\u754C\uFF1A${boundary}\u3002`
  };
  const flankLine = rel.flanks.map((name) => `${name}(${majorLine(chart, name)})`).join("\u3001");
  const palaceStarText = (name) => {
    const palace = palaceOf(chart, name);
    const major = palace?.majorStars.map(starLine).join("\u3001");
    const minor = palace?.minorStars.map(starLine).join("\u3001");
    const adjective = palace?.adjectiveStars.slice(0, 5).join("\u3001");
    return `\u4E3B\u661F${major || "\u65E0"}${minor ? `\uFF0C\u8F85\u715E${minor}` : ""}${adjective ? `\uFF0C\u6742\u66DC${adjective}` : ""}`;
  };
  const questionFrame = {
    question,
    topicLabel,
    intent: timing ? "\u65F6\u673A" : focusYear || focusLayer ? "\u6761\u4EF6\u67E5\u8BE2" : isDecision ? "\u51B3\u7B56" : isConcept ? "\u6982\u5FF5" : mainPalace === "\u547D\u5BAB" ? "\u6574\u4F53\u547D\u76D8" : "\u4E13\u9898",
    timeScope: natalOnly ? "\u672C\u547D\u5C42\uFF0C\u4E0D\u53E0\u8FD0" : timing ? `${timing.startYear}\u2013${timing.endYear}\u5E74\u9010\u5E74\u626B\u63CF` : focusLayer ? focusLayer.dateLabel : focusYear ? `${focusYear}\u5E74` : `${atYear}\u5E74\u5F53\u524D\u5927\u9650/\u6D41\u5E74`,
    verdict: `\u5148\u5B9A\u95EE\u9898\uFF1A\u672C\u9898\u95EE\u300C${topicLabel}\u300D\uFF0C\u5C5E${timing ? "\u65F6\u673A" : focusYear || focusLayer ? "\u6761\u4EF6\u67E5\u8BE2" : isDecision ? "\u51B3\u7B56" : isConcept ? "\u6982\u5FF5" : mainPalace === "\u547D\u5BAB" ? "\u6574\u4F53\u547D\u76D8" : "\u4E13\u9898"}\u95EE\u9898\uFF0C\u65F6\u95F4\u8303\u56F4\u4E3A${natalOnly ? "\u672C\u547D\u5C42" : timing ? `${timing.startYear}\u2013${timing.endYear}\u5E74` : focusLayer?.dateLabel ?? (focusYear ? `${focusYear}\u5E74` : `${atYear}\u5E74\u5F53\u524D\u5927\u9650/\u6D41\u5E74`)}\uFF1B\u73B0\u5B9E\u53D6\u8C61\u53EA\u7528\u7528\u6237\u5DF2\u8BF4\u660E\u6761\u4EF6\u3002`
  };
  const palaceReading = {
    mainPalace,
    theme: PALACE_THEME[mainPalace] ?? mainPalace,
    opposite: rel.opposite,
    trines: rel.trines,
    flanks: rel.flanks,
    internal: `${mainPalace}\u5BAB\u5185\u7EC4\u5408\uFF1A${palaceStarText(mainPalace)}${main?.majorStars.length ? "" : `\uFF1B\u672C\u5BAB\u65E0\u4E3B\u661F\uFF0C\u501F\u5BF9\u5BAB${rel.opposite}\uFF08${majorLine(chart, rel.opposite)}\uFF09\u53C2\u770B\uFF0C\u4F46\u4ECD\u4EE5${mainPalace}\u4E3B\u9898\u843D\u8C61`}\u3002\u661F\u66DC\u770B\u8868\u73B0\uFF0C\u5148\u770B\u8FD9\u7EC4\u661F\u5728\u672C\u5BAB\u5982\u4F55\u8868\u73B0\uFF0C\u518D\u770B\u4F1A\u7167\u3002`,
    fourPalaces: [
      { name: mainPalace, relation: "\u4E3B\u95EE\u5BAB", stars: palaceStarText(mainPalace), role: `\u672C\u9898\u4E3B\u9898\uFF1A${PALACE_THEME[mainPalace] ?? mainPalace}` },
      { name: rel.opposite, relation: "\u5BF9\u5BAB", stars: palaceStarText(rel.opposite), role: "\u5BF9\u51B2\u4E0E\u4E92\u7167\uFF0C\u770B\u5916\u90E8\u7275\u5F15\u3001\u5BF9\u7167\u9762\u4E0E\u501F\u661F" },
      ...rel.trines.map((name, i) => ({
        name,
        relation: `\u4E09\u5408\u5BAB${i + 1}`,
        stars: palaceStarText(name),
        role: "\u4E09\u5408\u4F1A\u7167\uFF0C\u770B\u652F\u63F4\u3001\u8D44\u6E90\u4E0E\u7ED3\u6784\u627F\u63A5"
      }))
    ],
    combined: `\u518D\u5408\u770B\u56DB\u5BAB\uFF1A${linePalaces.join("\u3001")}\u3002\u4E09\u5408${natalThreeSchools.sanhe.direction}\uFF08${signed(natalThreeSchools.sanhe.score)}\uFF09\uFF0C${natalThreeSchools.sanhe.verdict}\u5939\u5BAB${flankLine || "\u65E0"}\u53EA\u4F5C\u65C1\u8BC1\uFF0C\u4E0D\u62A2\u4E09\u65B9\u56DB\u6B63\u4E3B\u7EBF\u3002`,
    background: `\u5168\u76D8\u6C14\u52BF\u53EA\u4F5C\u80CC\u666F\u6821\u51C6\uFF1A${momentum.verdict}${partnerMomentum ? `\u4E59\u65B9\uFF1A${partnerMomentum.verdict}` : ""}${mainPalace === "\u547D\u5BAB" ? "\u672C\u9898\u4E3B\u95EE\u5BAB\u672C\u5C31\u662F\u547D\u5BAB\uFF0C\u624D\u4EE5\u547D\u5BAB\u56DB\u5BAB\u4E3A\u4E2D\u5FC3\u3002" : `\u672C\u9898\u4E0D\u5957\u547D\u5BAB\u7EC4\u5408\uFF1B\u547D\u5BAB\u3001\u8EAB\u5BAB\u3001\u798F\u5FB7\u5BAB\u53EA\u5728\u8DEF\u5F84\u660E\u786E\u8FDE\u63A5${mainPalace}\u65F6\u8FDB\u5165\u4E3B\u8BC1\u636E\u94FE\u3002`}`
  };
  const relationOfPalace = (palace) => palace === mainPalace ? "\u5165\u4E3B\u95EE\u5BAB" : palace === rel.opposite ? `\u5165\u5BF9\u5BAB\u5E76\u51B2${mainPalace}` : rel.trines.includes(palace) ? "\u5165\u4E09\u5408\u5BAB\u4F1A\u7167\u4E3B\u95EE\u5BAB" : "\u5728\u56DB\u5BAB\u4E4B\u5916\uFF0C\u53EA\u4F5C\u80CC\u666F\u6216\u65C1\u8BC1";
  const sihuaLedger = [
    ...[...chart.sihua].sort((a, b) => ["\u5316\u7984", "\u5316\u6743", "\u5316\u79D1", "\u5316\u5FCC"].indexOf(a.mutagen) - ["\u5316\u7984", "\u5316\u6743", "\u5316\u79D1", "\u5316\u5FCC"].indexOf(b.mutagen)).map((item) => ({
      layer: "\u751F\u5E74",
      source: `\u751F\u5E74\u5C42${chart.chineseDate.split(" ")[0] ?? ""}\uFF0C\u53D6\u751F\u5E74\u5929\u5E72${chart.chineseDate.slice(0, 1)}`,
      star: item.star,
      mutagen: item.mutagen.replace(/^化/, ""),
      palace: item.palace,
      relation: relationOfPalace(item.palace),
      stacking: finalSchoolLayers.some((layer) => layer.mutagen.some((m) => m.star === item.star)) ? "\u8FD0\u9650\u5C42\u6709\u540C\u661F\u5F15\u52A8\uFF0C\u89C1\u4E0B\u65B9\u5206\u5C42\u8D26" : "\u8FD0\u9650\u5C42\u672A\u540C\u661F\u5F15\u52A8\uFF0C\u5148\u4F5C\u5148\u5929\u53D8\u5316\u6027\u8D28"
    })),
    ...finalSchoolLayers.flatMap((layer) => layer.mutagen.map((item) => {
      const natalSame = chart.sihua.find((x) => x.star === item.star);
      const natalSamePalace = chart.sihua.filter((x) => x.palace === item.palace && x.star !== item.star);
      return {
        layer: layer.label,
        source: layer.source,
        star: item.star,
        mutagen: item.mutagen,
        palace: item.palace,
        relation: relationOfPalace(item.palace),
        stacking: [
          natalSame ? `\u4E0E\u751F\u5E74${natalSame.star}${natalSame.mutagen}\u540C\u661F\u53E0\u52A0\uFF08\u751F\u5E74\u5165${natalSame.palace}\uFF09` : "",
          natalSamePalace.length ? `\u540C\u5BAB\u5DF2\u6709\u751F\u5E74${natalSamePalace.map((x) => `${x.star}${x.mutagen}`).join("\u3001")}` : ""
        ].filter(Boolean).join("\uFF1B") || "\u65E0\u540C\u661F/\u540C\u5BAB\u53E0\u52A0\uFF0C\u53EA\u770B\u8BE5\u5C42\u843D\u5BAB\u89E6\u53D1"
      };
    }))
  ];
  const rawFlyingPaths = [
    ...flyingMutagen(chart, mainPalace).filter((f) => f.mutagen === "\u7984" || f.mutagen === "\u5FCC").map((f) => ({
      fromPalace: mainPalace,
      toPalace: f.toPalace,
      star: f.star,
      mutagen: f.mutagen,
      kind: f.toPalace === mainPalace ? "\u81EA\u5316" : f.toPalace === rel.opposite ? "\u51B2\u7167" : "\u4E3B\u95EE\u5BAB\u98DE\u51FA"
    })),
    ...chart.palaces.flatMap((palace) => palace.name === mainPalace ? [] : flyingMutagen(chart, palace.name).filter((f) => f.toPalace === mainPalace && (f.mutagen === "\u7984" || f.mutagen === "\u5FCC")).map((f) => ({
      fromPalace: palace.name,
      toPalace: mainPalace,
      star: f.star,
      mutagen: f.mutagen,
      kind: "\u4ED6\u5BAB\u98DE\u5165"
    })))
  ];
  const relevantFlyingPaths = rawFlyingPaths.filter((path) => path.toPalace === mainPalace || lineSet.has(path.toPalace) || path.toPalace === "\u547D\u5BAB");
  const positiveFlying = relevantFlyingPaths.filter((path) => path.mutagen === "\u7984").length;
  const negativeFlying = relevantFlyingPaths.filter((path) => path.mutagen === "\u5FCC").length;
  const flyingPaths = rawFlyingPaths.map((path) => {
    const relevant = relevantFlyingPaths.includes(path);
    const sameDirection = path.mutagen === "\u7984" ? positiveFlying : negativeFlying;
    const sihuaSame = sihuaLedger.some((entry) => entry.palace === path.toPalace || entry.star === path.star);
    const status = !relevant ? "\u80CC\u666F\u8DEF\u5F84" : relevantFlyingPaths.length === 1 ? "\u5355\u6761\u7EBF\u7D22" : positiveFlying && negativeFlying ? "\u7984\u5FCC\u4EA4\u9519" : "\u591A\u91CD\u547C\u5E94";
    return {
      ...path,
      status,
      corroboration: !relevant ? "\u672A\u76F4\u63A5\u8FDE\u63A5\u4E3B\u95EE\u5BAB\u56DB\u5BAB\uFF0C\u53EA\u8BF4\u660E\u53BB\u5411\u80CC\u666F" : relevantFlyingPaths.length === 1 ? `\u53EA\u6709\u8FD9\u4E00\u6761\u76F8\u5173\u98DE\u5316${sihuaSame ? "\uFF0C\u867D\u6709\u56DB\u5316\u540C\u661F/\u540C\u5BAB\u53EF\u53C2" : ""}\uFF0C\u4ECD\u53EA\u4F5C\u7EBF\u7D22\uFF0C\u4E0D\u76F4\u63A5\u65AD` : `\u76F8\u5173\u8DEF\u5F84${relevantFlyingPaths.length}\u6761\uFF0C\u540C\u5411${sameDirection}\u6761${sihuaSame ? "\uFF0C\u4E14\u6709\u56DB\u5316\u540C\u661F/\u540C\u5BAB\u4E92\u8BC1" : ""}\uFF1B\u4ECD\u987B\u4E0E\u5BAB\u5185\u7EC4\u5408\u548C\u56DB\u5BAB\u7ED3\u6784\u5408\u770B`
    };
  });
  const decadalLayer = timeOverlay.layers.find((layer) => layer.key === "decadal");
  const yearlyLayer = timeOverlay.layers.find((layer) => layer.key === "yearly");
  const limitYearRelation = (() => {
    if (natalOnly) return {
      relation: "\u4E0D\u53C2\u4E0E",
      decadal: "\u672C\u547D\u9898\u4E0D\u53E0\u5927\u9650",
      yearly: "\u672C\u547D\u9898\u4E0D\u53E0\u6D41\u5E74",
      verdict: "\u672C\u9898\u53EA\u8BBA\u672C\u547D\u4E3B\u95EE\u5BAB\u4E0E\u56DB\u5BAB\uFF0C\u4E0D\u62FF\u9650\u5E74\u89E6\u53D1\u5192\u5145\u5148\u5929\u7ED3\u8BBA\u3002",
      conditional: "\u82E5\u8981\u5B9A\u5E94\u671F\uFF0C\u53E6\u770B\u5927\u9650\u6C14\u5019\u4E0E\u6D41\u5E74\u89E6\u53D1\u662F\u5426\u540C\u6307\u4E3B\u95EE\u5BAB\u3002"
    };
    if (timing) return {
      relation: "\u547C\u5E94",
      decadal: decadalLayer?.verdict ?? "\u9010\u5E74\u5148\u770B\u6240\u5904\u5927\u9650\u6C14\u5019",
      yearly: yearlyLayer?.verdict ?? `\u4F18\u9009${timing.bestYears.join("\u3001")}\u5E74\uFF0C\u8C28\u614E${timing.cautiousYears.join("\u3001")}\u5E74`,
      verdict: `\u65F6\u673A\u9898\u9010\u5E74\u5728\u5404\u81EA\u5927\u9650\u80CC\u666F\u4E0B\u626B\u63CF\uFF1A\u4F18\u9009${timing.bestYears.join("\u3001")}\u5E74\u662F\u6D41\u5E74\u89E6\u53D1\u4E0E\u5927\u9650\u6C14\u5019\u8F83\u547C\u5E94\u7684\u7A97\u53E3\uFF0C\u8C28\u614E${timing.cautiousYears.join("\u3001")}\u5E74\u662F\u51B2\u7A81\u6216\u5236\u7EA6\u8F83\u591A\u7684\u7A97\u53E3\u3002`,
      conditional: `\u82E5\u4F18\u9009\u5E74\u4EFD\u7684\u73B0\u5B9E\u6761\u4EF6\u9F50\u5907\uFF0C\u53EF\u628A\u884C\u52A8\u6536\u7D27\u5230\u8BE5\u7A97\u53E3\uFF1B\u82E5\u6761\u4EF6\u672A\u9F50\u6216\u8FDB\u5165\u8C28\u614E\u5E74\u4EFD\uFF0C\u5219\u5148\u51C6\u5907\u3001\u7F13\u63A8\u8FDB\uFF0C\u4E0D\u628A\u6D41\u5E74\u89E6\u53D1\u8BF4\u6210\u5FC5\u7136\u4E8B\u4EF6\u3002`
    };
    const dScore = decadalLayer?.score ?? 0;
    const yScore = yearlyLayer?.score ?? 0;
    const dHits = decadalLayer?.hits.length ?? 0;
    const yHits = yearlyLayer?.hits.length ?? 0;
    const relationSign = (score) => score >= 0.35 ? 1 : score <= -0.35 ? -1 : 0;
    const relation = relationSign(dScore) !== 0 && relationSign(yScore) !== 0 && relationSign(dScore) === relationSign(yScore) ? "\u547C\u5E94" : relationSign(dScore) !== 0 && relationSign(yScore) !== 0 ? "\u51B2\u7A81" : dHits || yHits ? "\u4E00\u65B9\u80CC\u666F" : "\u65E0\u660E\u663E\u89E6\u53D1";
    return {
      relation,
      decadal: decadalLayer?.verdict ?? "\u5927\u9650\u6570\u636E\u4E0D\u8DB3\uFF0C\u53EA\u4F5C\u80CC\u666F",
      yearly: yearlyLayer?.verdict ?? "\u6D41\u5E74\u6570\u636E\u4E0D\u8DB3\uFF0C\u53EA\u4F5C\u80CC\u666F",
      verdict: relation === "\u547C\u5E94" ? `\u5927\u9650\u4E0E\u6D41\u5E74\u547C\u5E94\uFF1A\u5927\u9650${decadalLayer?.direction}\uFF08${signed(dScore)}\uFF09\u3001\u6D41\u5E74${yearlyLayer?.direction}\uFF08${signed(yScore)}\uFF09\u540C\u6307${mainPalace}\u4E3B\u9898\uFF0C\u7ED3\u8BBA\u53EF\u6536\u7D27\u5230${timeOverlay.scope}\u7684\u5177\u4F53\u7A97\u53E3\u3002` : relation === "\u51B2\u7A81" ? `\u5927\u9650\u4E0E\u6D41\u5E74\u51B2\u7A81\uFF1A\u5927\u9650${decadalLayer?.direction}\uFF08${signed(dScore)}\uFF09\u3001\u6D41\u5E74${yearlyLayer?.direction}\uFF08${signed(yScore)}\uFF09\u65B9\u5411\u76F8\u53CD\uFF0C\u4E0D\u80FD\u786C\u51D1\u6210\u5355\u5411\u7ED3\u8BBA\u3002` : relation === "\u4E00\u65B9\u80CC\u666F" ? `\u5927\u9650\u4E0E\u6D41\u5E74\u53EA\u6709\u4E00\u65B9\u660E\u663E\u89E6\u52A8${mainPalace}\u56DB\u5BAB\uFF0C\u53E6\u4E00\u65B9\u53EA\u4F5C\u80CC\u666F\uFF1B\u7A97\u53E3\u503E\u5411\u53EF\u8BF4\uFF0C\u5177\u4F53\u5E94\u671F\u4E0D\u786C\u5B9A\u3002` : `\u5927\u9650\u4E0E\u6D41\u5E74\u672A\u660E\u663E\u89E6\u52A8${mainPalace}\u56DB\u5BAB\uFF0C\u53EA\u4F5C\u65F6\u95F4\u80CC\u666F\uFF0C\u4E0D\u786C\u7ED9\u5E94\u671F\u3002`,
      conditional: relation === "\u547C\u5E94" ? `\u82E5\u73B0\u5B9E\u6761\u4EF6\u4E0E${mainPalace}\u4E3B\u9898\u5BF9\u5E94\uFF0C\u53EF\u5728${timeOverlay.scope}\u5185\u987A\u52BF\u63A8\u8FDB\uFF1B\u82E5\u6761\u4EF6\u4E0D\u5BF9\u5E94\uFF0C\u4ECD\u53EA\u4F5C\u7A97\u53E3\u503E\u5411\u3002` : relation === "\u51B2\u7A81" ? `\u6761\u4EF6\u5224\u65AD\uFF1A\u5927\u9650\u5B9A\u5341\u5E74\u57FA\u8C03\u4F18\u5148\uFF0C\u6D41\u5E74\u53EA\u6539\u5F53\u5E74\u8282\u594F\uFF1B\u82E5\u6D41\u5E74\u89E6\u53D1\u7684\u4E3B\u9898\u51FA\u73B0\uFF0C\u5148\u5C0F\u6B65\u9A8C\u8BC1\u6216\u7559\u9000\u8DEF\uFF0C\u82E5\u672A\u51FA\u73B0\u5219\u6309\u5927\u9650\u57FA\u8C03\u5B88\u6210\uFF0C\u4E0D\u62FF\u4E00\u5E74\u4FE1\u53F7\u63A8\u7FFB\u5341\u5E74\u6C14\u5019\u3002` : `\u6761\u4EF6\u5224\u65AD\uFF1A\u7B49\u5927\u9650\u4E0E\u6D41\u5E74\u540C\u6307${mainPalace}\u56DB\u5BAB\u518D\u6536\u7D27\u7A97\u53E3\uFF1B\u5F53\u524D\u53EA\u6309\u672C\u547D\u7ED3\u6784\u4E0E\u56DB\u5316\u6027\u8D28\u8BF4\u503E\u5411\u3002`
    };
  })();
  const conclusionBasis = {
    theme: `${topicLabel}\uFF08\u4E3B\u95EE\u5BAB${mainPalace}\uFF0C${PALACE_THEME[mainPalace] ?? mainPalace}\uFF09`,
    palaceStars: `${palaceReading.internal} ${palaceReading.combined}`,
    sihuaTriggers: sihuaLedger.length ? sihuaLedger.map((entry) => `${entry.layer}\u5C42${entry.star}\u5316${entry.mutagen}\u5165${entry.palace}\uFF08${entry.relation}\uFF1B${entry.stacking}\uFF09`).join("\uFF1B") : "\u56DB\u5316\u672A\u5B9A\u4F4D\uFF0C\u4E0D\u80FD\u786C\u65AD\u53D8\u5316\u6027\u8D28\u3002",
    flyingPaths: flyingPaths.length ? flyingPaths.map((path) => `${path.fromPalace}\u98DE${path.star}\u5316${path.mutagen}\u5165${path.toPalace}\uFF08${path.status}\uFF09`).join("\uFF1B") : `\u65E0\u7984/\u5FCC\u98DE\u5316\u76F4\u5165\u76F4\u51FA${mainPalace}\uFF0C\u53D8\u5316\u8DEF\u5F84\u672A\u663E\u5F62\u3002`,
    timeScope: `${questionFrame.timeScope}\uFF1B${limitYearRelation.verdict}${limitYearRelation.conditional}`,
    verdict: `${arbitration.verdict}${verdictFrame.verdict}`,
    action: verdictFrame.action,
    boundary: verdictFrame.boundary
  };
  const steps = [
    {
      key: "question",
      name: "\u5B9A\u95EE\u9898",
      focus: "\u4E3B\u770B",
      finding: questionFrame.verdict
    },
    {
      key: "main-palace",
      name: "\u5B9A\u4E3B\u95EE\u5BAB\xB7\u4E09\u65B9\u56DB\u6B63",
      focus: "\u4E3B\u770B",
      finding: `\u5B9A\u4E3B\u95EE\u5BAB${mainPalace}\uFF08${PALACE_THEME[mainPalace] ?? ""}\uFF09\uFF0C\u4E09\u65B9\u56DB\u6B63\u4EE5\u5B83\u4E3A\u4E2D\u5FC3\uFF1A\u4E3B\u95EE\u5BAB${mainPalace}\u3001\u5BF9\u5BAB${rel.opposite}\u3001\u4E09\u5408${rel.trines.join("\u3001")}\u3002${mainPalace === "\u547D\u5BAB" ? "\u672C\u9898\u662F\u6574\u4F53\u547D\u76D8/\u547D\u5BAB\u4E3B\u9898\uFF0C\u624D\u4EE5\u547D\u5BAB\u4E3A\u4E2D\u5FC3\u3002" : "\u4E0D\u5957\u547D\u5BAB\u7EC4\u5408\uFF0C\u547D\u5BAB\u53EA\u4F5C\u80CC\u666F\u6216\u5728\u98DE\u5316\u660E\u786E\u8FDE\u63A5\u65F6\u5165\u8BC1\u636E\u94FE\u3002"}\u5939\u5BAB${flankLine || "\u65E0"}\u53EA\u4F5C\u65C1\u8BC1\u3002`
    },
    {
      key: "palace-reading",
      name: "\u5BAB\u5185\u7EC4\u5408\xB7\u56DB\u5BAB\u5408\u770B",
      focus: "\u4E3B\u770B",
      finding: `${palaceReading.internal}${palaceReading.combined}${palaceReading.background}` + (partnerNatalSchools ? `\u4E59\u65B9\u540C\u4EE5${mainPalace}\u4E3A\u4E2D\u5FC3\u56DB\u5BAB\u4E09\u6D3E\uFF1A${partnerNatalSchools.agreement}\uFF0C${partnerNatalSchools.verdict}` : "")
    },
    {
      key: "sihua-layers",
      name: "\u751F\u5E74\u4E0E\u8FD0\u9650\u56DB\u5316",
      focus: "\u4E3B\u770B",
      finding: `\u56DB\u5316\u770B\u53D8\u5316\u6027\u8D28\u3002${sihuaLedger.map((entry) => `${entry.source}\uFF1A${entry.layer}${entry.star}\u5316${entry.mutagen}\u5165${entry.palace}\uFF08${entry.relation}\uFF1B${entry.stacking}\uFF09`).join("\uFF1B")}\u3002\u672C\u547D\u56DB\u5316\u65B9\u5411${natalThreeSchools.sihua.direction}\uFF08${signed(natalThreeSchools.sihua.score)}\uFF09\uFF0C\u53E0\u9650\u5E74\u540E${threeSchools.sihua.direction}\uFF08${signed(threeSchools.sihua.score)}\uFF09\u3002`
    },
    {
      key: "flying-paths",
      name: "\u98DE\u661F\u6765\u8DEF\u53BB\u5411",
      focus: "\u4E3B\u770B",
      finding: `\u98DE\u661F\u770B\u53D8\u5316\u8DEF\u5F84\u3002${flyingPaths.length ? flyingPaths.map((path) => `${path.fromPalace}\u98DE${path.star}\u5316${path.mutagen}\u5165${path.toPalace}\uFF08${path.kind}\uFF0C${path.status}\uFF1B${path.corroboration}\uFF09`).join("\uFF1B") : `\u65E0\u7984/\u5FCC\u8DEF\u5F84\u76F4\u5165\u76F4\u51FA${mainPalace}`}\u3002\u98DE\u661F\u65B9\u5411${threeSchools.feixing.direction}\uFF08${signed(threeSchools.feixing.score)}\uFF09\uFF0C\u5355\u6761\u98DE\u5316\u4E0D\u76F4\u63A5\u65AD\u3002`
    },
    {
      key: "limit-year",
      name: "\u53E0\u5927\u9650\u6D41\u5E74",
      focus: natalOnly ? "\u7565\u8FC7" : timing || isTimingQ || depth === "\u6DF1" ? "\u4E3B\u770B" : "\u65C1\u8BC1",
      finding: `\u9650\u5E74\u770B\u4EC0\u4E48\u65F6\u5019\u88AB\u89E6\u52A8\u3002${timeOverlay.hierarchy}\u3002\u8303\u56F4\uFF1A${timeOverlay.scope}\u3002` + timeOverlay.layers.filter((l) => l.key !== "natal").map((l) => l.verdict).join("") + `${limitYearRelation.verdict}${limitYearRelation.conditional}${timeOverlay.rule}`
    },
    {
      key: "conclusion",
      name: "\u7ED3\u8BBA\u8FDE\u4F9D\u636E",
      focus: "\u4E3B\u770B",
      finding: `\u7ED3\u8BBA\u8FDE\u4F9D\u636E\uFF1A\u4E3B\u9898\u300C${conclusionBasis.theme}\u300D\uFF1B\u5BAB\u4F4D\u661F\u66DC\uFF1A${conclusionBasis.palaceStars}\u56DB\u5316\u5F15\u52A8\uFF1A${conclusionBasis.sihuaTriggers}\u98DE\u661F\u8DEF\u5F84\uFF1A${conclusionBasis.flyingPaths}\u65F6\u95F4\u8303\u56F4\uFF1A${conclusionBasis.timeScope}\u88C1\u51B3\u5C42\u7EA7\uFF1A${arbitration.hierarchy.join("\uFF1B")}\u3002\u56FE\u8C31\u4F9D\u636E\u8D2F\u7A7F\u6838\u5BF9\uFF1A\u65AD\u8BED${evidenceCount}\u6761\u3001\u53E4\u7C4D${reasoning.ancient.total}\u6BB5\u3001\u8BFE\u5802\u7B14\u8BB0${reasoning.classNotes.total}\u6761\uFF0C${evidenceStrength}\u3002\u5B8C\u6574\u6027\u81EA\u68C0\uFF1A${completeness.checks.map((c) => `${c.label}${c.status}`).join("\u3001")}\u3002${completeness.limitation}${conclusionBasis.verdict}\u7F6E\u4FE1\u5EA6${confidence}%\uFF08${confidenceNote}\uFF09`
    }
  ];
  const plan = {
    topicLabel,
    mainPalace,
    linePalaces,
    depth,
    steps,
    mnemonic: READING_MNEMONIC,
    questionFrame,
    palaceReading,
    sihuaLedger,
    flyingPaths,
    limitYearRelation,
    conclusionBasis,
    signals: signals.slice(0, 12),
    priority,
    momentum,
    partnerMomentum,
    natalThreeSchools,
    threeSchools,
    timeOverlay,
    arbitration,
    verdictFrame,
    completeness,
    confidence,
    confidenceNote
  };
  const promptText = [
    `\u770B\u76D8\u89C4\u5212\uFF08\u5B9E\u9645\u770B\u76D8\u4E03\u6B65\uFF0C\u5DF2\u7531\u786E\u5B9A\u6027\u8BA1\u7B97\u5B9A\u597D\u95EE\u9898\u3001\u4E3B\u95EE\u5BAB\u3001\u56DB\u5BAB\u3001\u56DB\u5316\u8D26\u672C\u3001\u98DE\u661F\u8DEF\u5F84\u3001\u9650\u5E74\u5173\u7CFB\u4E0E\u7ED3\u8BBA\u4F9D\u636E\uFF1B\u4F60\u5FC5\u987B\u6CBF\u6B64\u987A\u5E8F\u63A8\u7406\u6210\u6587\uFF0C\u4E0D\u5F97\u8DF3\u6B65\u3001\u4E0D\u5F97\u5957\u547D\u5BAB\u7EC4\u5408\u3001\u4E0D\u5F97\u65F6\u95F4\u8D8A\u7EA7\u3001\u4E0D\u5F97\u53E6\u8D77\u4E3B\u7EBF\uFF09\uFF1A`,
    `\u53E3\u8BC0\uFF1A${READING_MNEMONIC}`,
    `\u672C\u9898\u4E3B\u7EBF\u300C${topicLabel}\u300D\uFF0C\u4E3B\u95EE\u5BAB${mainPalace}\uFF0C\u56DB\u5BAB${linePalaces.join("\u3001")}\uFF0C\u6DF1\u5EA6${depth}\u3002`,
    ...steps.map((s, i) => `${i + 1}. ${s.name}\uFF08${s.focus}\uFF09\uFF1A${s.finding}`),
    `\u5168\u76D8\u6C14\u52BF\u80CC\u666F\u4E8B\u5B9E\uFF08\u53EA\u6821\u51C6\u4E0A\u9650\u4E0E\u8BFE\u9898\uFF0C\u4E0D\u62A2\u4E3B\u7EBF\uFF09\uFF1A${momentum.facts.join("")}${partnerMomentum ? `\u4E59\u65B9\u80CC\u666F\u4E8B\u5B9E\uFF1A${partnerMomentum.facts.join("")}` : ""}`,
    signals.length ? `\u77DB\u76FE\u4FE1\u53F7\u6E05\u5355\uFF1A${signals.map((s) => `${s.signal}\uFF08${s.direction}\xB7${s.weight}\xB7${s.layer}\uFF0C${s.note}\uFF09`).join("\uFF1B")}\u3002` : "\u77DB\u76FE\u4FE1\u53F7\u6E05\u5355\uFF1A\u4E3B\u95EE\u5BAB\u56DB\u5BAB\u65E0\u5F3A\u89E6\u53D1\u4FE1\u53F7\u3002",
    `\u77DB\u76FE\u88C1\u51B3\uFF1A${arbitration.verdict}\u51B2\u7A81\u5904\u7406\uFF1A${arbitration.conflicts.join("\uFF1B")}\u3002\u7F6E\u4FE1\u5EA6${confidence}%\uFF1A${confidenceNote}`,
    `\u6BCF\u6761\u5224\u65AD\u51FA\u7B54\u524D\u5B8C\u6574\u6027\u81EA\u68C0\uFF08\u786C\u95E8\u69DB\uFF09\uFF1A${COMPLETENESS_PROMPT}\u540C\u65F6\u8865\u4E09\u9879\uFF1A\u4E09\u6D3E\u5404\u81EA\u8BC1\u636E\u6765\u6E90\u3001\u56FE\u8C31\u4F9D\u636E\u51FA\u5904\u3001\u53D6\u8C61\u662F\u5426\u8D34\u5408\u7528\u6237\u73B0\u5B9E\u5904\u5883\u3002\u4EFB\u4E00\u9879\u7B54\u4E0D\u4E0A\uFF0C\u5148\u8865\u67E5\u4E00\u8F6E\uFF1B\u4ECD\u7B54\u4E0D\u4E0A\u5C31\u964D\u4F4E\u7F6E\u4FE1\u5EA6\u5E76\u660E\u8BF4\u9650\u5236\uFF0C\u4E0D\u8BB8\u786C\u65AD\u3002\u672C\u8F6E\u786E\u5B9A\u6027\u81EA\u68C0\u7ED3\u679C\uFF1A${completeness.checks.map((c) => `${c.label}\u3010${c.status}\u3011${c.answer}\u9650\u5236\uFF1A${c.limitation}`).join("\n")}
${completeness.limitation}`,
    natalThreeSchools.promptText,
    ...finalSchoolLayers.length ? [`\u53E0\u5927\u9650\u6D41\u5E74\u540E\u4E09\u6D3E\u88C1\u51B3\uFF1A${threeSchools.agreement}\u3002${threeSchools.verdict}${threeSchools.arbitration}`] : [],
    `\u7ED3\u8BBA\u8FDE\u4F9D\u636E\u6846\u67B6\uFF1A\u4E3B\u9898\u300C${conclusionBasis.theme}\u300D\uFF1B\u5BAB\u4F4D\u661F\u66DC\u300C${conclusionBasis.palaceStars}\u300D\uFF1B\u56DB\u5316\u5F15\u52A8\u300C${conclusionBasis.sihuaTriggers}\u300D\uFF1B\u98DE\u661F\u8DEF\u5F84\u300C${conclusionBasis.flyingPaths}\u300D\uFF1B\u65F6\u95F4\u8303\u56F4\u300C${conclusionBasis.timeScope}\u300D\uFF1B\u7ED3\u8BBA\u300C${conclusionBasis.verdict}\u300D\uFF1B\u884C\u52A8\u300C${conclusionBasis.action}\u300D\uFF1B\u8FB9\u754C\u300C${conclusionBasis.boundary}\u300D\u3002`,
    "\u6210\u6587\u8981\u6C42\uFF1Asummary \u867D\u7136\u5148\u7ED9\u7ED3\u8BBA\uFF0C\u4F46\u7ED3\u8BBA\u5FC5\u987B\u6765\u81EA\u7B2C\u4E03\u6B65\u7ED3\u8BBA\u8FDE\u4F9D\u636E\uFF0C\u5E76\u540C\u65F6\u5E26\u4E3B\u9898\u3001\u4E3B\u95EE\u5BAB\u5BAB\u4F4D\u661F\u66DC\u3001\u56DB\u5316\u5F15\u52A8\u4E0E\u65F6\u95F4\u8303\u56F4\uFF1B\u8981\u70B9\u6309\u5B9E\u9645\u770B\u76D8\u4E03\u6B65\u7EC4\u7EC7\u2014\u2014\u5148\u5B9A\u95EE\u9898\u4E0E\u4E3B\u95EE\u5BAB\uFF0C\u518D\u5148\u8BFB\u5BAB\u5185\u7EC4\u5408\u3001\u5408\u770B\u56DB\u5BAB\uFF0C\u518D\u6807\u751F\u5E74\u4E0E\u8FD0\u9650\u56DB\u5316\u6765\u6E90\u5C42\u7EA7/\u5316\u661F/\u843D\u5BAB\uFF0C\u518D\u8FFD\u98DE\u661F\u4ECE\u54EA\u6765\u5230\u54EA\u91CC\uFF0C\u518D\u53E0\u5927\u9650\u6D41\u5E74\u5224\u65AD\u547C\u5E94\u6216\u51B2\u7A81\uFF0C\u6700\u540E\u7ED3\u8BBA\u8FDE\u4F9D\u636E\u3002\u8F7B\u9898\u53EF\u5408\u5E76\u76F8\u90BB\u6B65\u9AA4\u3001\u7565\u8FC7\u4E0D\u53C2\u4E0E\u7684\u9650\u5E74\uFF0C\u4F46\u4E0D\u5F97\u5148\u62FF\u5168\u76D8\u6C14\u52BF\u6216\u547D\u5BAB\u7EC4\u5408\u5B9A\u4E13\u9898\u7ED3\u8BBA\uFF0C\u4E0D\u5F97\u5148\u62FF\u6D41\u5E74/\u6D41\u65E5\u4FE1\u53F7\u5B9A\u4E00\u751F\u7ED3\u8BBA\u3002\u5355\u6761\u98DE\u5316\u53EA\u80FD\u5199\u6210\u7EBF\u7D22\u6216\u6761\u4EF6\uFF1B\u5927\u9650\u6D41\u5E74\u547C\u5E94\u624D\u5177\u4F53\u5316\u7A97\u53E3\uFF0C\u51B2\u7A81\u5FC5\u987B\u5199\u6761\u4EF6\u5224\u65AD\u3002\u65C1\u8BC1\u53EA\u4F5C\u80CC\u666F\uFF0C\u7565\u8FC7\u4E0D\u5C55\u5F00\uFF1Bsummary\u3001summaryPlain\u3001\u8981\u70B9\u4E0E\u88C1\u51B3\u4E3B\u8C03\u5FC5\u987B\u4E00\u81F4\uFF1B\u65AD\u8BED\u5F3A\u5EA6\u4E25\u683C\u670D\u4ECE\u6846\u67B6\uFF08\u660E\u786E/\u5E26\u4FDD\u7559/\u53EA\u8BF4\u503E\u5411\uFF09\uFF0C\u6BCF\u6761\u8981\u70B9\u6302\u7F16\u53F7\u4F9D\u636E\u6216\u547D\u76D8\u4E8B\u5B9E\u3002\u6BCF\u6761\u8981\u70B9\u5FC5\u987B\u56DE\u586B selfCheck \u516B\u9879\uFF1A\u5BF9\u5E94\u95EE\u9898\u3001\u5BAB\u4F4D\u661F\u66DC\u652F\u6301\u3001\u56DB\u5316\u5F71\u54CD\u3001\u65F6\u95F4\u5C42\u6B21\u3001\u9650\u5236\u7EBF\u7D22\u3001\u4E09\u6D3E\u5404\u81EA\u8BC1\u636E\u6765\u6E90\u3001\u56FE\u8C31\u4F9D\u636E\u51FA\u5904\u3001\u53D6\u8C61\u73B0\u5B9E\u8D34\u5408\uFF1B\u7B54\u4E0D\u4E0A\u7684\u9879\u5FC5\u987B\u660E\u8BF4\u672A\u63D0\u4F9B/\u672A\u53EC\u56DE/\u672A\u89E6\u53D1\u53CA\u9650\u5236\uFF0C\u4E0D\u5F97\u7528\u5957\u8BDD\u5192\u5145\u5B8C\u6574\u3002",
    ...focusYear || focusLayer ? [`\u6761\u4EF6\u67E5\u8BE2\u94C1\u5F8B\uFF1A\u672C\u9898\u6761\u4EF6\uFF08${focusLayer?.dateLabel ?? `${focusYear}\u5E74`}\uFF09\u7684\u6392\u76D8\u53E0\u52A0\u5DF2\u7531\u786E\u5B9A\u6027\u8BA1\u7B97\u7ED9\u51FA\uFF08\u89C1\u7126\u70B9\u4E8B\u5B9E\u4E0E\u7B2C\u516D\u6B65\u53E0\u5927\u9650\u6D41\u5E74\uFF09\uFF0C\u7981\u6B62\u4EE5\u300C\u4F9D\u636E\u4E0D\u8DB3/\u5B9A\u4F4D\u7F3A\u5931/\u6CA1\u6709\u5F53\u5E74\u5B8C\u6574\u4FE1\u606F/\u96BE\u4EE5\u5B9A\u65AD\u300D\u62D2\u7B54\u6216\u542B\u7CCA\u5E26\u8FC7\uFF1B\u5FC5\u987B\u70B9\u540D\u8BE5\u6761\u4EF6\u3001\u6240\u5904\u4E0A\u5C42\u80CC\u666F\u3001\u8BE5\u5C42\u547D\u5BAB\u4E0E\u56DB\u5316\u53E0\u5BAB\uFF0C\u6309\u5E94\u671F\u4E3B\u9898\u6392\u884C\u4E0B\u65AD\u8BED\uFF08\u8FC7\u53BB\u7528\u56DE\u63A8\u53E3\u543B\u8BF7\u7528\u6237\u5BF9\u7167\u6821\u51C6\uFF0C\u53EA\u5230\u5927\u4E8B\u4E3B\u9898\u5C42\u3001\u4E0D\u865A\u6784\u5177\u4F53\u4E8B\u4EF6\u7EC6\u8282\uFF09\uFF1B\u540C\u65F6\u5B88\u65F6\u95F4\u4E0D\u8D8A\u7EA7\uFF0C\u4E0D\u62FF\u8BE5\u5C42\u4FE1\u53F7\u63A8\u7FFB\u672C\u547D\u4E0E\u5927\u9650\u57FA\u8C03\u3002`] : []
  ].join("\n");
  return { plan, promptText };
}
function planSelfCheck(plan) {
  const answerOf = (key) => plan.completeness.checks.find((c) => c.key === key)?.answer ?? "\u672A\u6838\u5BF9\uFF0C\u987B\u964D\u4F4E\u7F6E\u4FE1\u5EA6\u3002";
  return {
    question: answerOf("question"),
    support: answerOf("support"),
    sihua: answerOf("sihua"),
    timeLayer: answerOf("timeLayer"),
    limiters: answerOf("limiters"),
    schoolEvidence: plan.completeness.schoolEvidence,
    graphEvidence: answerOf("graphEvidence"),
    realityFit: answerOf("realityFit")
  };
}
function planEvidenceLabels(chart, plan) {
  const labels = [];
  if (plan.completeness.supplementaryNeeded) {
    labels.push(plan.mainPalace);
    for (const from of [plan.mainPalace]) {
      for (const f of flyingMutagen(chart, from)) {
        labels.push(`${from}\u98DE${f.star}\u5316${f.mutagen}\u5165${f.toPalace}`);
        labels.push(`\u5316${f.mutagen}\u5165${f.toPalace}`);
      }
    }
    for (const p of chart.palaces) {
      for (const f of flyingMutagen(chart, p.name)) {
        if (f.toPalace === plan.mainPalace && (f.mutagen === "\u7984" || f.mutagen === "\u5FCC")) {
          labels.push(`${p.name}\u98DE${f.star}\u5316${f.mutagen}\u5165${f.toPalace}`);
        }
      }
    }
    for (const layer of plan.timeOverlay.layers) {
      for (const hit of layer.hits) {
        const m = hit.match(/化([禄权科忌])入(.+?宫)/);
        if (m) labels.push(`\u5316${m[1]}\u5165${m[2]}`);
      }
    }
  }
  for (const name of plan.linePalaces) {
    for (const s of palaceOf(chart, name)?.majorStars ?? []) {
      labels.push(`${s.name}\u5728${name}`);
    }
  }
  for (const s of chart.sihua) {
    if (plan.linePalaces.includes(s.palace)) labels.push(`${s.mutagen}\u5165${s.palace}`);
  }
  for (const from of [plan.mainPalace]) {
    for (const f of flyingMutagen(chart, from)) {
      if (f.mutagen === "\u7984" || f.mutagen === "\u5FCC") labels.push(`\u5316${f.mutagen}\u5165${f.toPalace}`);
    }
  }
  for (const p of chart.patterns) labels.push(p.name);
  for (const s of palaceOf(chart, "\u547D\u5BAB")?.majorStars ?? []) labels.push(`${s.name}\u5728\u547D\u5BAB`);
  for (const s of chart.sihua) labels.push(`${s.mutagen}\u5165${s.palace}`);
  for (const item of [...plan.momentum.strongestPalaces, ...plan.momentum.weakestPalaces]) {
    const name = item.replace(/\(.*\)$/, "");
    for (const s of palaceOf(chart, name)?.majorStars.slice(0, 1) ?? []) {
      labels.push(`${s.name}\u5728${name}`);
    }
  }
  return [...new Set(labels)];
}
export {
  COMPLETENESS_PROMPT,
  READING_MNEMONIC,
  buildReadingPlan,
  planEvidenceLabels,
  planSelfCheck
};
