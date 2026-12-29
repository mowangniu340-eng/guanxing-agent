// 由 Space 版 server/src/phase8.ts 同源转译（逻辑不变），接口层见 cf-ctx.js。
import {
  castChart,
  fortuneTimeline,
  periodFortune
} from "./cast-space.js";
import {
  PALACE_THEME,
  citeNode,
  dedupeCitations,
  majorStarsOf,
  oppositePalace,
  starPalaceOf,
  trinePalaces
} from "./phase4.js";
const palaceOf = (chart, name) => chart.palaces.find((p) => p.name === name);
const themeOf = (name) => PALACE_THEME[name] ?? name;
const clamp = (v) => Math.max(5, Math.min(95, Math.round(v)));
const SEQ = ["\u7984", "\u6743", "\u79D1", "\u5FCC"];
const SHA = ["\u64CE\u7F8A", "\u9640\u7F57", "\u706B\u661F", "\u94C3\u661F", "\u5730\u7A7A", "\u5730\u52AB"];
const JI_STAR = ["\u5DE6\u8F85", "\u53F3\u5F3C", "\u6587\u660C", "\u6587\u66F2", "\u5929\u9B41", "\u5929\u94BA", "\u7984\u5B58", "\u5929\u9A6C"];
const BRIGHT_SCORE = { "\u5E99": 8, "\u65FA": 6, "\u5F97": 3, "\u5229": 1, "\u5E73": 0, "\u4E0D": -3, "\u9677": -6 };
function palaceStrength(chart, name) {
  const p = palaceOf(chart, name);
  if (!p) return { score: 50, reasons: [] };
  let score = 50;
  const reasons = [];
  if (!p.majorStars.length) {
    score -= 4;
    reasons.push("\u65E0\u4E3B\u661F\u501F\u5BF9\u5BAB \u22124");
  }
  for (const s of p.majorStars) {
    const d = BRIGHT_SCORE[s.brightness ?? "\u5E73"] ?? 0;
    score += d;
    if (d) reasons.push(`${s.name}${s.brightness ?? ""} ${d > 0 ? "+" : ""}${d}`);
  }
  for (const s of p.minorStars) {
    if (JI_STAR.includes(s.name)) {
      score += 4;
      reasons.push(`${s.name}\u5409\u8F85 +4`);
    }
    if (SHA.includes(s.name)) {
      score -= 5;
      reasons.push(`${s.name}\u715E\u661F \u22125`);
    }
  }
  for (const s of chart.sihua) {
    if (s.palace !== name) continue;
    const d = s.mutagen === "\u5316\u7984" ? 10 : s.mutagen === "\u5316\u6743" ? 7 : s.mutagen === "\u5316\u79D1" ? 6 : -12;
    score += d;
    reasons.push(`${s.star}${s.mutagen}\u5165${name} ${d > 0 ? "+" : ""}${d}`);
  }
  return { score: clamp(score), reasons };
}
function palaceCard(chart, name, role) {
  const p = palaceOf(chart, name);
  const { stars, borrowed } = majorStarsOf(chart, name);
  const strength = palaceStrength(chart, name);
  return {
    palace: name,
    role,
    theme: themeOf(name),
    stemBranch: p?.stemBranch ?? "",
    majorStars: stars,
    borrowed,
    minorStars: p?.minorStars.map((s) => s.name) ?? [],
    sihua: chart.sihua.filter((s) => s.palace === name).map((s) => `${s.star}${s.mutagen}`),
    score: strength.score,
    reasons: strength.reasons
  };
}
const locate = (chart, mutagenStars) => mutagenStars.flatMap((star, i) => {
  const palace = starPalaceOf(chart, star);
  const mutagen = SEQ[i];
  return palace && mutagen ? [{ star, mutagen, palace }] : [];
});
function domainScore(mutagen, targets, mingPalace, chart) {
  let score = 50;
  const lines = [];
  const W = { "\u7984": 16, "\u6743": 12, "\u79D1": 10, "\u5FCC": -18 };
  for (const m of mutagen) {
    if (targets.includes(m.palace)) {
      score += W[m.mutagen] ?? 0;
      lines.push(`${m.star}\u5316${m.mutagen}\u5165${m.palace}\uFF08${themeOf(m.palace)}\uFF09${(W[m.mutagen] ?? 0) > 0 ? "+" : ""}${W[m.mutagen]}`);
    } else if (m.mutagen === "\u5FCC" && targets.includes(oppositePalace(chart, m.palace))) {
      score -= 8;
      lines.push(`${m.star}\u5316\u5FCC\u5165${m.palace}\u51B2${oppositePalace(chart, m.palace)} \u22128`);
    }
  }
  if (targets.includes(mingPalace)) {
    score += 8;
    lines.push(`\u8FD0\u9650\u547D\u5BAB\u843D${mingPalace} +8`);
  }
  return { score: clamp(score), lines };
}
async function buildReasoning(ctx, title, facts, steps, conclusion, citeLabels, enhance, question) {
  // 多条依据并行查图（与 Space phase8.ts 一致）；单条失败只少一条依据
  const raw = await Promise.all(citeLabels.map((label) => citeNode(ctx, label)));
  const citations = dedupeCitations(raw, 14);
  const reasoning = {
    found: citations.length > 0,
    title,
    facts,
    steps: [...steps, `\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D ${citations.length} \u6761`],
    conclusion,
    citations,
    nodes: [],
    connections: [],
    path: [],
    ancient: { total: 0, items: [] },
    classNotes: { total: 0, items: [] }
  };
  return enhance(reasoning, question);
}
const INDUSTRY = {
  "\u7D2B\u5FAE": { industries: ["\u7BA1\u7406\u5C42/\u521B\u59CB\u4EBA", "\u4F53\u5236\u5185/\u5927\u5E73\u53F0", "\u54C1\u724C\u4E0E\u9AD8\u7AEF\u670D\u52A1"], style: "\u5B9C\u62C5\u8D23\u5E26\u961F\u3001\u501F\u5E73\u53F0\u52BF\u80FD\uFF0C\u4E0D\u5B9C\u5355\u6253\u72EC\u6597\u6253\u6742" },
  "\u5929\u673A": { industries: ["\u7B56\u5212\u54A8\u8BE2", "IT/\u6570\u636E/\u4EA7\u54C1", "\u6559\u80B2\u57F9\u8BAD"], style: "\u9760\u8111\u5B50\u4E0E\u4FE1\u606F\u5DEE\u5403\u996D\uFF0C\u5B9C\u4E13\u4E1A\u6DF1\u8015\u5FCC\u9891\u7E41\u8DF3\u69FD" },
  "\u592A\u9633": { industries: ["\u516C\u804C/\u4E8B\u4E1A\u5355\u4F4D", "\u4F20\u5A92\u516C\u5173", "\u5BF9\u5916\u9500\u552E\u4E0E\u670D\u52A1"], style: "\u5B9C\u66DD\u5149\u4E0E\u540D\u58F0\u53D8\u73B0\uFF0C\u5FCC\u5E55\u540E\u9ED8\u9ED8\u65E0\u95FB" },
  "\u6B66\u66F2": { industries: ["\u91D1\u878D\u8D22\u4F1A", "\u5B9E\u4E1A\u5236\u9020", "\u5DE5\u7A0B\u6267\u884C"], style: "\u9760\u5B9E\u529B\u4E0E\u4E1A\u7EE9\u8BF4\u8BDD\uFF0C\u5B9C\u638C\u63E1\u94B1\u4E0E\u8D44\u6E90" },
  "\u5929\u540C": { industries: ["\u6587\u6559\u533B\u7597\u670D\u52A1", "\u6587\u521B\u4F11\u95F2", "\u7A33\u5B9A\u578B\u673A\u6784"], style: "\u5B9C\u7A33\u5B9A\u73AF\u5883\u7EC6\u6C34\u957F\u6D41\uFF0C\u5FCC\u9AD8\u538B\u5185\u5377\u8D5B\u9053" },
  "\u5EC9\u8D1E": { industries: ["\u4E13\u4E1A\u58C1\u5792\u884C\u4E1A", "\u7ADE\u4E89\u578B\u9500\u552E", "\u6CD5\u52A1\u76D1\u5BDF"], style: "\u5B9C\u6709\u89C4\u5219\u6709\u7ADE\u4E89\u7684\u573A\uFF0C\u9760\u4E13\u4E1A\u4E0E\u539F\u5219\u7ACB\u8EAB" },
  "\u5929\u5E9C": { industries: ["\u8D22\u52A1\u7BA1\u7406", "\u540E\u52E4\u8FD0\u8425", "\u4E0D\u52A8\u4EA7/\u4ED3\u50A8"], style: "\u5B9C\u5B88\u6210\u79EF\u7D2F\u3001\u7BA1\u94B1\u7BA1\u7269\uFF0C\u5FCC\u6FC0\u8FDB\u521B\u4E1A" },
  "\u592A\u9634": { industries: ["\u8D22\u52A1\u4F1A\u8BA1", "\u6587\u827A\u7B56\u5212", "\u623F\u4EA7\u5BB6\u5C45"], style: "\u5B9C\u5E55\u540E\u7CBE\u7EC6\u6D3B\u4E0E\u79EF\u7D2F\u578B\u6536\u5165\uFF0C\u5FCC\u5F3A\u66DD\u5149" },
  "\u8D2A\u72FC": { industries: ["\u9500\u552E\u5E02\u573A", "\u5A31\u4E50\u6587\u521B", "\u8DE8\u754C\u521B\u4E1A"], style: "\u5B9C\u4EBA\u8109\u4E0E\u673A\u4F1A\u578B\u8D5B\u9053\uFF0C\u591A\u624D\u591A\u827A\u53D8\u73B0" },
  "\u5DE8\u95E8": { industries: ["\u6CD5\u52A1\u54A8\u8BE2", "\u6559\u5B66\u57F9\u8BAD", "\u9500\u552E\u8C08\u5224"], style: "\u9760\u53E3\u624D\u4E0E\u4E13\u4E1A\u5403\u996D\uFF0C\u53E3\u7891\u5373\u8D44\u4EA7" },
  "\u5929\u76F8": { industries: ["\u884C\u653F\u6CD5\u52A1", "\u5BA2\u670D\u8FD0\u8425", "\u5E55\u50DA\u52A9\u7406"], style: "\u5B9C\u89C4\u8303\u6D41\u7A0B\u4E0E\u670D\u52A1\u534F\u8C03\uFF0C\u501F\u8D35\u4EBA\u4E0A\u4F4D" },
  "\u5929\u6881": { industries: ["\u533B\u7597\u5065\u5EB7", "\u6559\u80B2\u516C\u76CA", "\u76D1\u5BDF\u5BA1\u8BA1"], style: "\u5B9C\u8D44\u5386\u578B\u884C\u4E1A\uFF0C\u8D8A\u8001\u8D8A\u5403\u9999" },
  "\u4E03\u6740": { industries: ["\u521B\u4E1A\u5F00\u62D3", "\u519B\u8B66\u5B89\u9632", "\u9AD8\u538B\u7ADE\u4E89\u884C\u4E1A"], style: "\u5B9C\u81EA\u4E3B\u5F00\u521B\uFF0C\u5FCC\u88AB\u7BA1\u675F\u7684\u91CD\u590D\u5C97\u4F4D" },
  "\u7834\u519B": { industries: ["\u65B0\u5E02\u573A\u5F00\u62D3", "\u6539\u9769\u8F6C\u578B", "\u521B\u4E1A"], style: "\u5B9C\u7834\u65E7\u7ACB\u65B0\uFF0C\u53D8\u52A8\u4E2D\u627E\u673A\u4F1A\uFF0C\u5FCC\u5B88\u6210" }
};
async function careerMap(ctx, args, enhance) {
  const chart = castChart(args);
  const timeline = fortuneTimeline(args);
  const trines = trinePalaces(chart, "\u5B98\u7984\u5BAB");
  const mapPalaces = ["\u5B98\u7984\u5BAB", ...trines];
  const cards = mapPalaces.map((name, i) => palaceCard(chart, name, i === 0 ? "\u4E8B\u4E1A\u672C\u5BAB" : name === oppositePalace(chart, "\u5B98\u7984\u5BAB") ? "\u5BF9\u5BAB\u7167\u5B98\u7984" : "\u4E09\u5408\u4F1A\u7167"));
  const { stars: careerStars, borrowed } = majorStarsOf(chart, "\u5B98\u7984\u5BAB");
  const mingStars = majorStarsOf(chart, "\u547D\u5BAB").stars;
  const industryStars = [.../* @__PURE__ */ new Set([...careerStars, ...mingStars])];
  const industries = industryStars.flatMap((star) => {
    const d = INDUSTRY[star];
    return d ? [{ star, palace: starPalaceOf(chart, star), industries: d.industries, style: d.style }] : [];
  });
  const targets = ["\u5B98\u7984\u5BAB", "\u547D\u5BAB", "\u8D22\u5E1B\u5BAB"];
  const decades = timeline.decades.map((d) => {
    const mutagen = locate(chart, d.mutagen);
    const s = domainScore(mutagen, targets, d.palace, chart);
    return {
      palace: d.palace,
      range: d.range,
      startYear: d.startYear,
      endYear: d.endYear,
      stemBranch: d.stemBranch,
      score: s.score,
      lines: s.lines,
      mutagen,
      isCurrent: timeline.currentYear >= d.startYear && timeline.currentYear <= d.endYear
    };
  });
  const sorted = decades.filter((d) => d.range[0] >= 22 && d.range[0] <= 72).sort((a, b) => b.score - a.score);
  const peak = sorted[0] ?? null;
  const low = sorted[sorted.length - 1] ?? null;
  const current = decades.find((d) => d.isCurrent) ?? null;
  const facts = [
    `\u5B98\u7984\u5BAB\u4E09\u65B9\u56DB\u6B63\uFF1A${cards.map((c) => `${c.palace}\uFF08${c.role}\uFF09\u4E3B\u661F${c.majorStars.join("\u3001") || "\u65E0"}${c.borrowed ? "\u501F\u5BF9\u5BAB" : ""}\uFF0C\u53C2\u8003\u5206${c.score}`).join("\uFF1B")}\u3002`,
    `\u9002\u5408\u884C\u4E1A\u65B9\u5411\uFF08\u4E3B\u661F\u8BCD\u5178\uFF09\uFF1A${industries.map((x) => `${x.star}\u5728${x.palace}\u2192${x.industries.join("/")}`).join("\uFF1B")}\u3002`,
    peak ? `\u6210\u5E74\u540E\u4E8B\u4E1A\u9AD8\u5CF0\u5927\u9650\uFF1A${peak.range[0]}\u2013${peak.range[1]}\u5C81\uFF08${peak.startYear}\u2013${peak.endYear}\uFF0C\u884C${peak.palace}\u5927\u9650\uFF09\u53C2\u8003\u5206${peak.score}\uFF0C${peak.lines.join("\uFF1B") || "\u56DB\u5316\u672A\u76F4\u63A5\u89E6\u53D1\u4E8B\u4E1A\u5BAB"}\u3002` : "",
    current ? `\u5F53\u524D\u5927\u9650 ${current.range[0]}\u2013${current.range[1]}\u5C81\u884C${current.palace}\uFF0C\u4E8B\u4E1A\u53C2\u8003\u5206${current.score}\u3002` : ""
  ].filter(Boolean);
  const reasoning = await buildReasoning(
    ctx,
    "\u4E8B\u4E1A\u547D\u76D8\u5730\u56FE",
    facts,
    [
      "\u5B98\u7984\u5BAB\u4E09\u65B9\u56DB\u6B63\u9010\u5BAB\u5F3A\u5F31\uFF08\u4EAE\u5EA6/\u5409\u715E/\u751F\u5E74\u56DB\u5316\u900F\u660E\u89C4\u5219\uFF09",
      "\u884C\u4E1A\u65B9\u5411\u7531\u5B98\u7984\u5BAB+\u547D\u5BAB\u4E3B\u661F\u8BCD\u5178\uFF08\u901A\u8BC6\u6574\u7406\uFF09\u7ED9\u51FA\uFF0C\u53EA\u4F5C\u503E\u5411\u53C2\u8003",
      "\u5927\u9650\u4E8B\u4E1A\u5206=50+\u5927\u9650\u56DB\u5316\u5165\u5B98\u7984/\u547D/\u8D22\uFF08\u7984+16\u6743+12\u79D1+10\u5FCC\u221218\uFF0C\u5FCC\u51B2\u22128\uFF09+\u5927\u9650\u547D\u5BAB\u843D\u76EE\u6807\u5BAB+8"
    ],
    [
      `\u4F60\u7684\u4E8B\u4E1A\u5730\u56FE\u4EE5\u5B98\u7984\u5BAB${careerStars.join("\u3001") || "\u65E0\u4E3B\u661F"}${borrowed ? "\uFF08\u501F\u5BF9\u5BAB\uFF09" : ""}\u4E3A\u6838\u5FC3\uFF0C\u4E09\u65B9\u56DB\u6B63${mapPalaces.join("\u3001")}\u8054\u52A8\u770B\u3002`,
      industries[0] ? `\u884C\u4E1A\u503E\u5411\uFF1A${industries.map((x) => x.industries.join("\u3001")).join("\uFF1B")}\u3002${industries[0].style}\u3002` : "",
      peak ? `\u4E8B\u4E1A\u9AD8\u5CF0\u671F\u5728${peak.range[0]}\u2013${peak.range[1]}\u5C81\uFF08${peak.startYear}\u2013${peak.endYear}\uFF09\u8FD9\u6B65\u5927\u9650\uFF0C\u63D0\u524D\u84C4\u529B\u3001\u5230\u65F6\u4E3B\u52A8\u4E89\u53D6\uFF1B${low ? `${low.range[0]}\u2013${low.range[1]}\u5C81\u76F8\u5BF9\u84C4\u529B\uFF0C\u5B9C\u6DF1\u8015\u4E13\u4E1A\u5C11\u6298\u817E` : ""}\u3002` : "",
      "\u884C\u4E1A\u4E0E\u9AD8\u5CF0\u671F\u5747\u4E3A\u4F20\u7EDF\u89C6\u89D2\u503E\u5411\u53C2\u8003\uFF0C\u4E0D\u66FF\u4F60\u505A\u804C\u4E1A\u51B3\u5B9A\uFF1B\u9009\u62E9\u4ECD\u770B\u5174\u8DA3\u3001\u80FD\u529B\u4E0E\u73B0\u5B9E\u673A\u4F1A\u3002"
    ].filter(Boolean).join("\n\n"),
    [
      "\u5B98\u7984\u5BAB",
      ...careerStars,
      ...careerStars.map((s) => `${s}\u5728\u5B98\u7984\u5BAB`),
      ...chart.sihua.filter((s) => targets.includes(s.palace)).map((s) => `\u5316${s.mutagen.slice(-1)}\u5165${s.palace}`)
    ],
    enhance,
    "\u5E2E\u6211\u505A\u4E8B\u4E1A\u547D\u76D8\u5730\u56FE\uFF1A\u5B98\u7984\u5BAB\u4E09\u65B9\u56DB\u6B63\u5F3A\u5F31\u3001\u9002\u5408\u7684\u884C\u4E1A\u65B9\u5411\u3001\u4E8B\u4E1A\u9AD8\u5CF0\u671F\u5728\u54EA\u6B65\u5927\u9650\u3001\u5F53\u524D\u5927\u9650\u4E8B\u4E1A\u72B6\u6001\u3002\u53EA\u8C08\u503E\u5411\uFF0C\u4E0D\u66FF\u6211\u505A\u804C\u4E1A\u51B3\u5B9A"
  );
  return {
    cards,
    industries,
    decades,
    peak: peak ? { range: peak.range, startYear: peak.startYear, endYear: peak.endYear, palace: peak.palace, score: peak.score } : null,
    palaces: mapPalaces,
    reasoning
  };
}
async function wealthCycle(ctx, args, enhance) {
  const chart = castChart(args);
  const timeline = fortuneTimeline(args);
  const cards = ["\u8D22\u5E1B\u5BAB", "\u7530\u5B85\u5BAB", "\u798F\u5FB7\u5BAB"].map((name, i) => palaceCard(chart, name, ["\u8D22\u8FD0\u672C\u5BAB", "\u8D44\u4EA7\u5B88\u6210", "\u4EAB\u53D7\u4E0E\u798F\u5206"][i]));
  const targets = ["\u8D22\u5E1B\u5BAB", "\u7530\u5B85\u5BAB", "\u547D\u5BAB"];
  const decades = timeline.decades.map((d) => {
    const mutagen = locate(chart, d.mutagen);
    const s = domainScore(mutagen, targets, d.palace, chart);
    return {
      palace: d.palace,
      range: d.range,
      startYear: d.startYear,
      endYear: d.endYear,
      stemBranch: d.stemBranch,
      score: s.score,
      lines: s.lines,
      mutagen,
      isCurrent: timeline.currentYear >= d.startYear && timeline.currentYear <= d.endYear
    };
  });
  const years = timeline.years.filter((y) => y.year >= timeline.currentYear - 2 && y.year <= timeline.currentYear + 9).map((y) => {
    const mutagen = locate(chart, y.mutagen);
    const ming = chart.palaces.find((p) => p.branch === y.stemBranch.slice(-1))?.name ?? "";
    const s = domainScore(mutagen, targets, ming, chart);
    const luIn = mutagen.some((m) => m.mutagen === "\u7984" && targets.includes(m.palace));
    const jiIn = mutagen.some((m) => m.mutagen === "\u5FCC" && (m.palace === "\u8D22\u5E1B\u5BAB" || oppositePalace(chart, m.palace) === "\u8D22\u5E1B\u5BAB" || m.palace === "\u7530\u5B85\u5BAB"));
    return {
      year: y.year,
      age: y.age,
      stemBranch: y.stemBranch,
      yearlyMing: ming,
      score: s.score,
      lines: s.lines,
      mutagen,
      window: luIn && !jiIn ? "\u8FDB\u8D22\u7A97\u53E3" : jiIn && !luIn ? "\u7834\u8D22\u7559\u610F" : luIn && jiIn ? "\u7984\u5FCC\u4EA4\u6218" : "\u5E73\u7A33",
      isCurrent: y.year === timeline.currentYear
    };
  });
  const gainYears = years.filter((y) => y.window === "\u8FDB\u8D22\u7A97\u53E3").map((y) => y.year);
  const lossYears = years.filter((y) => y.window === "\u7834\u8D22\u7559\u610F").map((y) => y.year);
  const peakDecade = decades.filter((d) => d.range[0] >= 22 && d.range[0] <= 72).sort((a, b) => b.score - a.score)[0] ?? null;
  const facts = [
    `\u8D22\u5E1B\u5BAB\u4E3B\u661F${cards[0].majorStars.join("\u3001") || "\u65E0"}${cards[0].borrowed ? "\u501F\u5BF9\u5BAB" : ""}\u53C2\u8003\u5206${cards[0].score}\uFF1B\u7530\u5B85\u5BAB${cards[1].score}\u5206\u3001\u798F\u5FB7\u5BAB${cards[2].score}\u5206\u3002`,
    peakDecade ? `\u6210\u5E74\u540E\u8D22\u8FD0\u6700\u65FA\u5927\u9650\uFF1A${peakDecade.range[0]}\u2013${peakDecade.range[1]}\u5C81\uFF08${peakDecade.startYear}\u2013${peakDecade.endYear}\uFF09\u53C2\u8003\u5206${peakDecade.score}\u3002` : "",
    `\u672A\u6765\u8FDB\u8D22\u7A97\u53E3\u5E74\u4EFD\uFF1A${gainYears.join("\u3001") || "\u8FD112\u5E74\u5185\u65E0\u660E\u663E\u5316\u7984\u5165\u8D22\u7A97\u53E3"}\uFF1B\u7834\u8D22\u7559\u610F\u5E74\u4EFD\uFF1A${lossYears.join("\u3001") || "\u65E0\u660E\u663E\u5316\u5FCC\u51B2\u8D22\u5E74\u4EFD"}\u3002`
  ].filter(Boolean);
  const reasoning = await buildReasoning(
    ctx,
    "\u8D22\u8FD0\u5468\u671F\u8868",
    facts,
    [
      "\u8D22\u5E1B/\u7530\u5B85/\u798F\u5FB7\u4E09\u5BAB\u5F3A\u5F31\uFF08\u4EAE\u5EA6/\u5409\u715E/\u751F\u5E74\u56DB\u5316\u900F\u660E\u89C4\u5219\uFF09",
      "\u5927\u9650/\u6D41\u5E74\u8D22\u8FD0\u5206=50+\u56DB\u5316\u5165\u8D22\u5E1B/\u7530\u5B85/\u547D\uFF08\u7984+16\u6743+12\u79D1+10\u5FCC\u221218\uFF0C\u5FCC\u51B2\u22128\uFF09+\u8FD0\u9650\u547D\u5BAB\u843D\u76EE\u6807\u5BAB+8",
      "\u8FDB\u8D22\u7A97\u53E3=\u6D41\u5E74\u5316\u7984\u5165\u8D22/\u7530/\u547D\u4E14\u5316\u5FCC\u672A\u51B2\u8D22\uFF1B\u7834\u8D22\u7559\u610F=\u5316\u5FCC\u5165/\u51B2\u8D22\u5E1B\u6216\u5165\u7530\u5B85"
    ],
    [
      `\u4F60\u7684\u8D22\u8FD0\u5E95\u76D8\u770B\u8D22\u5E1B\u5BAB${cards[0].majorStars.join("\u3001") || "\u65E0\u4E3B\u661F"}\uFF0C\u53C2\u8003\u5206${cards[0].score}\uFF1B\u5B88\u6210\u770B\u7530\u5B85\u5BAB${cards[1].score}\u5206\u3002`,
      peakDecade ? `\u8D22\u8FD0\u5468\u671F\u9AD8\u70B9\u5728${peakDecade.range[0]}\u2013${peakDecade.range[1]}\u5C81\u8FD9\u6B65\u5927\u9650\uFF08${peakDecade.startYear}\u2013${peakDecade.endYear}\uFF09\u3002` : "",
      gainYears.length ? `\u8FDB\u8D22\u7A97\u53E3\uFF1A${gainYears.join("\u3001")}\u5E74\u5316\u7984\u5165\u8D22\u5E1B/\u7530\u5B85/\u547D\u5BAB\uFF0C\u5B9C\u4E3B\u52A8\u4E89\u53D6\u6536\u5165\u673A\u4F1A\u3002` : "\u8FD1\u51E0\u5E74\u6CA1\u6709\u7279\u522B\u7A81\u51FA\u7684\u8FDB\u8D22\u7A97\u53E3\uFF0C\u7A33\u624E\u7A33\u6253\u79EF\u7D2F\u4E3A\u4E3B\u3002",
      lossYears.length ? `\u7834\u8D22\u7559\u610F\uFF1A${lossYears.join("\u3001")}\u5E74\u5316\u5FCC\u51B2\u8D22\uFF0C\u5FCC\u501F\u8D37\u62C5\u4FDD\u4E0E\u51B2\u52A8\u5927\u989D\u652F\u51FA\uFF0C\u7559\u8DB3\u73B0\u91D1\u7F13\u51B2\u3002` : "",
      "\u8D22\u8FD0\u5468\u671F\u4E3A\u4F20\u7EDF\u89C6\u89D2\u503E\u5411\u53C2\u8003\uFF0C\u4E0D\u6784\u6210\u6295\u8D44\u5EFA\u8BAE\uFF1B\u5177\u4F53\u7406\u8D22\u51B3\u7B56\u8BF7\u7ED3\u5408\u73B0\u5B9E\u8D22\u52A1\u72B6\u51B5\u3002"
    ].filter(Boolean).join("\n\n"),
    [
      "\u8D22\u5E1B\u5BAB",
      "\u7530\u5B85\u5BAB",
      ...cards[0].majorStars.map((s) => `${s}\u5728\u8D22\u5E1B\u5BAB`),
      ...chart.sihua.filter((s) => targets.includes(s.palace)).map((s) => `\u5316${s.mutagen.slice(-1)}\u5165${s.palace}`)
    ],
    enhance,
    "\u5E2E\u6211\u505A\u8D22\u8FD0\u5468\u671F\u8868\uFF1A\u8D22\u5E1B\u5BAB\u5F3A\u5F31\u3001\u5927\u9650\u8D22\u8FD0\u66F2\u7EBF\u3001\u672A\u6765\u51E0\u5E74\u8FDB\u8D22\u7A97\u53E3\u4E0E\u7834\u8D22\u7559\u610F\u5E74\u4EFD\u3002\u53EA\u8C08\u503E\u5411\uFF0C\u4E0D\u4F5C\u6295\u8D44\u65AD\u8A00"
  );
  return { cards, decades, years, gainYears, lossYears, palaces: ["\u8D22\u5E1B\u5BAB", "\u7530\u5B85\u5BAB", "\u798F\u5FB7\u5BAB"], reasoning };
}
const BODY_PART = {
  "\u7D2B\u5FAE": { part: "\u813E\u80C3/\u6D88\u5316\u7CFB\u7EDF\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u996E\u98DF\u89C4\u5F8B\uFF0C\u5FCC\u66B4\u996E\u66B4\u98DF\u4E0E\u71AC\u591C\u4F24\u813E" },
  "\u5929\u673A": { part: "\u809D\u80C6/\u795E\u7ECF\u7CFB\u7EDF\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u60C5\u7EEA\u758F\u6CC4\u4E0E\u7761\u7720\u4F18\u5148\uFF0C\u5C11\u71AC\u591C\u4F24\u809D" },
  "\u592A\u9633": { part: "\u5FC3\u810F/\u773C\u775B/\u5934\u90E8\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u6CE8\u610F\u7528\u773C\u4E0E\u5FC3\u8840\u7BA1\u4FDD\u517B\uFF0C\u52B3\u9038\u7ED3\u5408" },
  "\u6B66\u66F2": { part: "\u80BA\u90E8/\u547C\u5438\u9053/\u9AA8\u9ABC\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u547C\u5438\u9053\u4FDD\u517B\u4E0E\u9002\u91CF\u529B\u91CF\u8FD0\u52A8\u62A4\u9AA8" },
  "\u5929\u540C": { part: "\u80BE\u810F/\u6CCC\u5C3F\u7CFB\u7EDF\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u591A\u559D\u6C34\u3001\u5FCC\u4E45\u5750\u618B\u5C3F\uFF0C\u4F5C\u606F\u89C4\u5F8B" },
  "\u5EC9\u8D1E": { part: "\u8840\u6DB2\u5FAA\u73AF/\u5FC3\u810F\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u60C5\u7EEA\u7BA1\u7406\u4E0E\u6709\u6C27\u8FD0\u52A8\uFF0C\u5FCC\u5927\u559C\u5927\u6012" },
  "\u5929\u5E9C": { part: "\u813E\u80C3/\u6D88\u5316\u7CFB\u7EDF\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u996E\u98DF\u6E05\u6DE1\u89C4\u5F8B\uFF0C\u5FCC\u8FC7\u9971" },
  "\u592A\u9634": { part: "\u80BE\u810F/\u5987\u79D1\u6216\u5185\u5206\u6CCC\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u4FDD\u6696\u4E0E\u4F5C\u606F\uFF0C\u5B9A\u671F\u4F53\u68C0\u5173\u6CE8\u5185\u5206\u6CCC" },
  "\u8D2A\u72FC": { part: "\u809D\u80C6/\u751F\u6B96\u7CFB\u7EDF\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u8282\u5236\u996E\u98DF\u4E0E\u9152\u7CBE\uFF0C\u89C4\u5F8B\u8FD0\u52A8" },
  "\u5DE8\u95E8": { part: "\u53E3\u8154/\u54BD\u5589/\u6D88\u5316\u9053\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u53E3\u8154\u536B\u751F\u4E0E\u996E\u98DF\u536B\u751F\uFF0C\u5C11\u8F9B\u8FA3\u523A\u6FC0" },
  "\u5929\u76F8": { part: "\u76AE\u80A4/\u6CCC\u5C3F\u7CFB\u7EDF\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u76AE\u80A4\u4FDD\u517B\u4E0E\u591A\u559D\u6C34" },
  "\u5929\u6881": { part: "\u813E\u80C3/\u514D\u75AB\u7CFB\u7EDF\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u89C4\u5F8B\u4F5C\u606F\u517B\u514D\u75AB\uFF0C\u5FCC\u8FC7\u5EA6\u52B3\u7D2F" },
  "\u4E03\u6740": { part: "\u80BA\u90E8/\u9AA8\u9ABC\u5173\u8282\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u8FD0\u52A8\u9632\u4F24\uFF0C\u5173\u8282\u4FDD\u517B" },
  "\u7834\u519B": { part: "\u80BE\u810F/\u751F\u6B96\u7CFB\u7EDF\uFF08\u4F20\u7EDF\u5BF9\u5E94\uFF09", tip: "\u5FCC\u900F\u652F\u7CBE\u529B\uFF0C\u89C4\u5F8B\u4F5C\u606F" },
  "\u64CE\u7F8A": { part: "\u5916\u4F24/\u624B\u672F\u4FE1\u53F7\uFF08\u4F20\u7EDF\u8BFB\u6CD5\uFF09", tip: "\u8FD0\u52A8\u4E0E\u51FA\u884C\u6CE8\u610F\u5B89\u5168\uFF0C\u5FCC\u901E\u5F3A" },
  "\u9640\u7F57": { part: "\u6162\u6027\u62D6\u5EF6\u578B\u5C0F\u6BDB\u75C5\uFF08\u4F20\u7EDF\u8BFB\u6CD5\uFF09", tip: "\u5C0F\u95EE\u9898\u65E9\u5904\u7406\uFF0C\u5FCC\u62D6\u5EF6\u5C31\u533B" },
  "\u706B\u661F": { part: "\u708E\u75C7/\u4E0A\u706B\u4FE1\u53F7\uFF08\u4F20\u7EDF\u8BFB\u6CD5\uFF09", tip: "\u6E05\u6DE1\u996E\u98DF\uFF0C\u591A\u559D\u6C34\uFF0C\u60C5\u7EEA\u964D\u6E29" },
  "\u94C3\u661F": { part: "\u795E\u7ECF\u7D27\u5F20/\u5931\u7720\u4FE1\u53F7\uFF08\u4F20\u7EDF\u8BFB\u6CD5\uFF09", tip: "\u7761\u524D\u653E\u677E\uFF0C\u89C4\u5F8B\u4F5C\u606F" },
  "\u5730\u7A7A": { part: "\u7CBE\u795E\u75B2\u60EB\u4FE1\u53F7\uFF08\u4F20\u7EDF\u8BFB\u6CD5\uFF09", tip: "\u7559\u767D\u4F11\u606F\uFF0C\u5FCC\u957F\u671F\u9AD8\u538B" },
  "\u5730\u52AB": { part: "\u7A81\u53D1\u6D88\u8017\u4FE1\u53F7\uFF08\u4F20\u7EDF\u8BFB\u6CD5\uFF09", tip: "\u7559\u4F53\u529B\u4F59\u91CF\uFF0C\u5FCC\u900F\u652F" }
};
async function healthMap(ctx, args, enhance) {
  const chart = castChart(args);
  const timeline = fortuneTimeline(args);
  const trines = trinePalaces(chart, "\u75BE\u5384\u5BAB");
  const cards = ["\u75BE\u5384\u5BAB", ...trines].map((name, i) => palaceCard(chart, name, i === 0 ? "\u5065\u5EB7\u672C\u5BAB" : name === oppositePalace(chart, "\u75BE\u5384\u5BAB") ? "\u5BF9\u5BAB\u7167\u75BE\u5384" : "\u4E09\u5408\u4F1A\u7167"));
  const jiPalace = palaceOf(chart, "\u75BE\u5384\u5BAB");
  const starTips = [...jiPalace?.majorStars ?? [], ...jiPalace?.minorStars ?? []].flatMap((s) => {
    const d = BODY_PART[s.name];
    return d ? [{ star: s.name, brightness: s.brightness ?? "", part: d.part, tip: d.tip }] : [];
  });
  const borrowedStars = jiPalace?.majorStars.length ? [] : majorStarsOf(chart, "\u75BE\u5384\u5BAB").stars.flatMap((star) => {
    const d = BODY_PART[star];
    return d ? [{ star: `${star}\uFF08\u501F\u5BF9\u5BAB\uFF09`, brightness: "", part: d.part, tip: d.tip }] : [];
  });
  const allTips = [...starTips, ...borrowedStars];
  const natalJi = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC") ?? null;
  const watchYears = timeline.years.filter((y) => y.year >= timeline.currentYear && y.year <= timeline.currentYear + 9).map((y) => {
    const mutagen = locate(chart, y.mutagen);
    const ming = chart.palaces.find((p) => p.branch === y.stemBranch.slice(-1))?.name ?? "";
    const lines = [];
    for (const m of mutagen) {
      if (m.mutagen === "\u5FCC" && m.palace === "\u75BE\u5384\u5BAB") lines.push(`${m.star}\u5316\u5FCC\u5165\u75BE\u5384\u5BAB`);
      else if (m.mutagen === "\u5FCC" && oppositePalace(chart, m.palace) === "\u75BE\u5384\u5BAB") lines.push(`${m.star}\u5316\u5FCC\u5165${m.palace}\u51B2\u75BE\u5384\u5BAB`);
      if (m.mutagen === "\u7984" && m.palace === "\u75BE\u5384\u5BAB") lines.push(`${m.star}\u5316\u7984\u5165\u75BE\u5384\u5BAB\uFF08\u8212\u7F13\uFF09`);
    }
    if (ming === "\u75BE\u5384\u5BAB") lines.push("\u6D41\u5E74\u547D\u5BAB\u843D\u75BE\u5384\u5BAB");
    return { year: y.year, stemBranch: y.stemBranch, lines, level: lines.some((l) => l.includes("\u5316\u5FCC")) ? "\u591A\u7559\u610F" : lines.length ? "\u6709\u4FE1\u53F7" : "\u5E73\u7A33" };
  });
  const facts = [
    `\u75BE\u5384\u5BAB\u4E3B\u661F${cards[0].majorStars.join("\u3001") || "\u65E0"}${cards[0].borrowed ? "\u501F\u5BF9\u5BAB" : ""}\u53C2\u8003\u5206${cards[0].score}\uFF0C\u4E09\u65B9\u56DB\u6B63${["\u75BE\u5384\u5BAB", ...trines].join("\u3001")}\u3002`,
    `\u4F20\u7EDF\u90E8\u4F4D\u5BF9\u5E94\uFF1A${allTips.map((t) => `${t.star}\u2192${t.part}`).join("\uFF1B") || "\u75BE\u5384\u5BAB\u65E0\u4E3B\u661F\u5BF9\u5E94\uFF0C\u4EE5\u4F5C\u606F\u4FDD\u517B\u4E3A\u4E3B"}\u3002`,
    natalJi ? `\u751F\u5E74${natalJi.star}\u5316\u5FCC\u5165${natalJi.palace}${natalJi.palace === "\u75BE\u5384\u5BAB" ? "\uFF0C\u5065\u5EB7\u662F\u5148\u5929\u8BFE\u9898\u5BAB\uFF0C\u4FDD\u517B\u610F\u8BC6\u8981\u6BD4\u522B\u4EBA\u5F3A\u4E00\u6863" : `\uFF0C\u4E0E\u75BE\u5384\u5BAB${oppositePalace(chart, natalJi.palace) === "\u75BE\u5384\u5BAB" ? "\u76F8\u51B2\uFF0C\u538B\u529B\u6613\u53CD\u6620\u5728\u8EAB\u4F53\u4FE1\u53F7\u4E0A" : "\u65E0\u76F4\u63A5\u51B2\u7167"}`}\u3002` : "",
    `\u672A\u676510\u5E74\u5065\u5EB7\u7559\u610F\u5E74\u4EFD\uFF1A${watchYears.filter((y) => y.level === "\u591A\u7559\u610F").map((y) => `${y.year}\uFF08${y.lines.join("\u3001")}\uFF09`).join("\uFF1B") || "\u65E0\u5316\u5FCC\u5165\u51B2\u75BE\u5384\u5E74\u4EFD"}\u3002`
  ].filter(Boolean);
  const reasoning = await buildReasoning(
    ctx,
    "\u5065\u5EB7\u5BAB\u4F4D\u56FE",
    facts,
    [
      "\u75BE\u5384\u5BAB\u4E09\u65B9\u56DB\u6B63\u5F3A\u5F31\uFF08\u900F\u660E\u89C4\u5219\u540C\u4E8B\u4E1A\u5730\u56FE\uFF09",
      "\u661F\u66DC\u2192\u8EAB\u4F53\u90E8\u4F4D\u4E3A\u4F20\u7EDF\u5BF9\u5E94\u8BCD\u5178\uFF0C\u53EA\u4F5C\u4F53\u8D28\u503E\u5411\u63D0\u9192\uFF0C\u7EDD\u4E0D\u786E\u8BCA",
      "\u7559\u610F\u5E74\u4EFD=\u6D41\u5E74\u5316\u5FCC\u5165/\u51B2\u75BE\u5384\u5BAB\u6216\u6D41\u5E74\u547D\u5BAB\u843D\u75BE\u5384\u5BAB"
    ],
    [
      `\u5065\u5EB7\u5BAB\u4F4D\u56FE\u4EE5\u75BE\u5384\u5BAB${cards[0].majorStars.join("\u3001") || "\u65E0\u4E3B\u661F"}\u4E3A\u6838\u5FC3\uFF0C\u53C2\u8003\u5206${cards[0].score}\u3002`,
      allTips.length ? `\u4F20\u7EDF\u89C6\u89D2\u63D0\u9192\u90E8\u4F4D\uFF1A${allTips.map((t) => `${t.part}\u2014\u2014${t.tip}`).join("\uFF1B")}\u3002` : "\u75BE\u5384\u5BAB\u4FE1\u53F7\u4E0D\u7A81\u51FA\uFF0C\u89C4\u5F8B\u4F5C\u606F\u3001\u5B9A\u671F\u4F53\u68C0\u5373\u53EF\u3002",
      watchYears.some((y) => y.level === "\u591A\u7559\u610F") ? `${watchYears.filter((y) => y.level === "\u591A\u7559\u610F").map((y) => y.year).join("\u3001")}\u5E74\u6D41\u5E74\u5316\u5FCC\u89E6\u53D1\u75BE\u5384\u5BAB\uFF0C\u90A3\u51E0\u5E74\u628A\u4F53\u68C0\u4E0E\u4F5C\u606F\u6392\u8FDB\u65E5\u7A0B\u3001\u5FCC\u900F\u652F\u3002` : "\u672A\u676510\u5E74\u6CA1\u6709\u5316\u5FCC\u76F4\u51B2\u75BE\u5384\u7684\u5E74\u4EFD\uFF0C\u5E38\u89C4\u4FDD\u517B\u5373\u53EF\u3002",
      "\u4EE5\u4E0A\u662F\u4F20\u7EDF\u547D\u7406\u7684\u4F53\u8D28\u503E\u5411\u63D0\u9192\uFF0C\u4E0D\u662F\u533B\u5B66\u8BCA\u65AD\uFF1B\u8EAB\u4F53\u4E0D\u9002\u8BF7\u53CA\u65F6\u5C31\u533B\uFF0C\u4F53\u68C0\u4EE5\u533B\u751F\u5EFA\u8BAE\u4E3A\u51C6\u3002"
    ].join("\n\n"),
    ["\u75BE\u5384\u5BAB", ...cards[0].majorStars.map((s) => `${s}\u5728\u75BE\u5384\u5BAB`), "\u5316\u5FCC\u5165\u75BE\u5384\u5BAB"],
    enhance,
    "\u5E2E\u6211\u505A\u5065\u5EB7\u5BAB\u4F4D\u56FE\uFF1A\u75BE\u5384\u5BAB\u661F\u66DC\u4F20\u7EDF\u5BF9\u5E94\u90E8\u4F4D\u63D0\u9192\u3001\u4E09\u65B9\u56DB\u6B63\u3001\u672A\u6765\u51E0\u5E74\u591A\u7559\u610F\u7684\u5E74\u4EFD\u3002\u53EA\u4F5C\u4F20\u7EDF\u89C6\u89D2\u4F53\u8D28\u63D0\u9192\uFF0C\u4E0D\u786E\u8BCA\u3001\u4E0D\u4F5C\u533B\u5B66\u5224\u65AD"
  );
  return { cards, starTips: allTips, watchYears, palaces: ["\u75BE\u5384\u5BAB", ...trines], reasoning };
}
const RELATION_PALACE = {
  "\u7236\u4EB2": "\u7236\u6BCD\u5BAB",
  "\u6BCD\u4EB2": "\u7236\u6BCD\u5BAB",
  "\u914D\u5076": "\u592B\u59BB\u5BAB",
  "\u4F34\u4FA3": "\u592B\u59BB\u5BAB",
  "\u5B50\u5973": "\u5B50\u5973\u5BAB",
  "\u513F\u5B50": "\u5B50\u5973\u5BAB",
  "\u5973\u513F": "\u5B50\u5973\u5BAB",
  "\u5144\u5F1F": "\u5144\u5F1F\u5BAB",
  "\u59D0\u59B9": "\u5144\u5F1F\u5BAB",
  "\u624B\u8DB3": "\u5144\u5F1F\u5BAB"
};
async function familyTree(ctx, args, enhance) {
  const self = castChart(args);
  const selfMing = majorStarsOf(self, "\u547D\u5BAB").stars;
  const summarize = (chart) => ({
    mingStars: majorStarsOf(chart, "\u547D\u5BAB").stars,
    mingBranch: chart.soulPalaceBranch,
    bodyPalace: chart.palaces.find((p) => p.isBodyPalace)?.name ?? "",
    fiveElementsClass: chart.fiveElementsClass,
    patterns: chart.patterns.map((p) => p.name),
    sihua: chart.sihua.map((s) => ({ star: s.star, mutagen: s.mutagen, palace: s.palace })),
    fuqiStars: majorStarsOf(chart, "\u592B\u59BB\u5BAB").stars,
    fumuStars: majorStarsOf(chart, "\u7236\u6BCD\u5BAB").stars
  });
  const members = args.members.map((m) => {
    const chart = castChart({ date: m.date, time: m.time, gender: m.gender, city: m.city });
    const sum = summarize(chart);
    const relPalace = RELATION_PALACE[m.relation] ?? "\u4EC6\u5F79\u5BAB";
    const links = [];
    let affinity = 55;
    for (const star of sum.mingStars) {
      const at = starPalaceOf(self, star);
      if (at) {
        links.push(`${m.name}\u547D\u5BAB\u4E3B\u661F${star}\uFF0C\u5728\u4F60\u7684\u76D8\u4E0A\u843D\u5728${at}\uFF08${themeOf(at)}\uFF09`);
        if (at === relPalace) {
          affinity += 10;
          links.push(`\u6B63\u843D\u4F60\u7684${relPalace}\uFF0C\u7F18\u5206\u5BF9\u5E94\u611F\u5F3A +10`);
        }
        if (at === "\u547D\u5BAB") affinity += 6;
      }
    }
    for (const star of selfMing) {
      const at = starPalaceOf(chart, star);
      if (at) links.push(`\u4F60\u7684\u547D\u5BAB\u4E3B\u661F${star}\uFF0C\u5728${m.name}\u76D8\u4E0A\u843D\u5728${at}\uFF08${themeOf(at)}\uFF09`);
    }
    for (const s of chart.sihua) {
      const at = starPalaceOf(self, s.star);
      if (!at) continue;
      if (s.mutagen === "\u5316\u7984") {
        affinity += at === "\u547D\u5BAB" || at === relPalace ? 8 : 3;
        links.push(`${m.name}\u751F\u5E74${s.star}\u5316\u7984\uFF0C\u5728\u4F60\u7684${at}\u5F97\u7984`);
      }
      if (s.mutagen === "\u5316\u5FCC") {
        affinity -= at === "\u547D\u5BAB" || at === relPalace ? 8 : 3;
        links.push(`${m.name}\u751F\u5E74${s.star}\u5316\u5FCC\uFF0C\u5728\u4F60\u7684${at}\u662F\u8BFE\u9898`);
      }
    }
    return {
      name: m.name,
      relation: m.relation,
      relationPalace: relPalace,
      ...sum,
      links,
      affinity: clamp(affinity)
    };
  });
  const facts = [
    `\u672C\u4EBA\u547D\u5BAB\u4E3B\u661F${selfMing.join("\u3001") || "\u65E0\u4E3B\u661F"}\uFF0C${self.fiveElementsClass}\uFF0C\u683C\u5C40${self.patterns.map((p) => p.name).join("\u3001") || "\u65E0\u663E\u8457\u683C\u5C40"}\u3002`,
    ...members.map((m) => `${m.name}\uFF08${m.relation}\uFF09\u547D\u5BAB${m.mingStars.join("\u3001") || "\u65E0\u4E3B\u661F"}\uFF0C\u751F\u5E74\u56DB\u5316${m.sihua.map((x) => `${x.star}${x.mutagen}\u5165\u5176${x.palace}`).join("\u3001")}\uFF0C\u4E0E\u672C\u4EBA\u7F18\u5206\u53C2\u8003\u5206${m.affinity}\uFF1A${m.links.join("\uFF1B")}`)
  ];
  const reasoning = await buildReasoning(
    ctx,
    "\u5BB6\u65CF\u547D\u76D8\u6811",
    facts,
    [
      "\u6BCF\u4F4D\u5BB6\u4EBA\u72EC\u7ACB\u786E\u5B9A\u6027\u6392\u76D8\uFF08\u771F\u592A\u9633\u65F6\uFF09\uFF0C\u51FA\u751F\u4FE1\u606F\u53EA\u5728\u5F53\u6B21\u8BF7\u6C42\u8BA1\u7B97\u3001\u4E0D\u843D\u5E93",
      "\u7F18\u5206\u53C2\u8003\u5206=55+\u5BF9\u65B9\u547D\u661F\u843D\u672C\u4EBA\u5BF9\u5E94\u5173\u7CFB\u5BAB+10/\u547D\u5BAB+6+\u5BF9\u65B9\u5316\u7984\u4E92\u5165+3~8\u2212\u5316\u5FCC\u4E92\u51653~8\uFF08\u900F\u660E\u89C4\u5219\uFF09",
      "\u5173\u7CFB\u5BAB\u6620\u5C04\uFF1A\u7236\u6BCD\u2192\u7236\u6BCD\u5BAB\u3001\u914D\u5076\u2192\u592B\u59BB\u5BAB\u3001\u5B50\u5973\u2192\u5B50\u5973\u5BAB\u3001\u624B\u8DB3\u2192\u5144\u5F1F\u5BAB"
    ],
    [
      `\u5BB6\u65CF\u547D\u76D8\u6811\u5DF2\u751F\u6210\uFF1A\u4F60\u4E0E${members.map((m) => `${m.name}\uFF08${m.relation}\uFF0C\u7F18\u5206\u53C2\u8003\u5206${m.affinity}\uFF09`).join("\u3001")}\u3002`,
      members[0] ? members.map((m) => `${m.name}\uFF1A${m.links[0] ?? "\u661F\u66DC\u5BF9\u5E94\u4E0D\u7A81\u51FA\uFF0C\u76F8\u5904\u66F4\u770B\u540E\u5929\u7ECF\u8425"}`).join("\n") : "",
      "\u5BB6\u65CF\u76D8\u53EA\u8C08\u7F18\u5206\u503E\u5411\u4E0E\u76F8\u5904\u63D0\u793A\uFF0C\u4E0D\u4F5C\u4EB2\u60C5\u597D\u574F\u7684\u65AD\u8A00\uFF1B\u5BB6\u4EBA\u51FA\u751F\u4FE1\u606F\u672A\u4FDD\u5B58\uFF0C\u5173\u6389\u9875\u9762\u5373\u4E0D\u7559\u75D5\u3002"
    ].filter(Boolean).join("\n\n"),
    ["\u7236\u6BCD\u5BAB", "\u592B\u59BB\u5BAB", "\u5B50\u5973\u5BAB", "\u5144\u5F1F\u5BAB", ...selfMing],
    enhance,
    "\u5E2E\u6211\u770B\u5BB6\u65CF\u547D\u76D8\u6811\uFF1A\u6211\u4E0E\u6BCF\u4F4D\u5BB6\u4EBA\u7684\u547D\u5BAB\u661F\u66DC\u5BF9\u5E94\u3001\u56DB\u5316\u4E92\u5165\u3001\u7F18\u5206\u503E\u5411\u4E0E\u76F8\u5904\u63D0\u793A\u3002\u53EA\u8C08\u503E\u5411\uFF0C\u4E0D\u4F5C\u4EB2\u60C5\u65AD\u8A00"
  );
  return {
    self: { ...summarize(self), name: "\u6211" },
    members,
    palaces: ["\u547D\u5BAB", "\u7236\u6BCD\u5BAB", "\u592B\u59BB\u5BAB", "\u5B50\u5973\u5BAB", "\u5144\u5F1F\u5BAB"],
    reasoning
  };
}
const NOBLE_TYPE = {
  "\u5929\u9B41": { kind: "\u9633\u8D35\u4EBA\uFF08\u660E\u9762\u63D0\u643A\uFF09", desc: "\u5173\u952E\u65F6\u523B\u6709\u4EBA\u516C\u5F00\u62C9\u4E00\u628A\uFF0C\u591A\u4E3A\u957F\u8F88\u3001\u4E0A\u7EA7\u3001\u6709\u5730\u4F4D\u8005" },
  "\u5929\u94BA": { kind: "\u9634\u8D35\u4EBA\uFF08\u6697\u4E2D\u76F8\u52A9\uFF09", desc: "\u4E0D\u58F0\u4E0D\u54CD\u7684\u52A9\u529B\uFF0C\u591A\u4E3A\u5E55\u540E\u7275\u7EBF\u3001\u5973\u6027\u8D35\u4EBA\u6216\u4E0B\u5C5E\u665A\u8F88" },
  "\u5DE6\u8F85": { kind: "\u52A9\u529B\u578B\u8D35\u4EBA\uFF08\u5E73\u8F88\u6276\u6301\uFF09", desc: "\u540C\u8F88\u3001\u5408\u4F19\u4EBA\u3001\u56E2\u961F\u6210\u5458\u5B9E\u6253\u5B9E\u5E2E\u5FD9" },
  "\u53F3\u5F3C": { kind: "\u52A9\u529B\u578B\u8D35\u4EBA\uFF08\u5E55\u540E\u8C0B\u5212\uFF09", desc: "\u6709\u4EBA\u5E2E\u4F60\u51FA\u4E3B\u610F\u3001\u8865\u77ED\u677F\uFF0C\u591A\u4E3A\u667A\u56CA\u578B\u4F19\u4F34" }
};
const BRANCH_DIRECTION = {
  "\u5B50": "\u6B63\u5317",
  "\u4E11": "\u4E1C\u5317\u504F\u5317",
  "\u5BC5": "\u4E1C\u5317\u504F\u4E1C",
  "\u536F": "\u6B63\u4E1C",
  "\u8FB0": "\u4E1C\u5357\u504F\u4E1C",
  "\u5DF3": "\u4E1C\u5357\u504F\u5357",
  "\u5348": "\u6B63\u5357",
  "\u672A": "\u897F\u5357\u504F\u5357",
  "\u7533": "\u897F\u5357\u504F\u897F",
  "\u9149": "\u6B63\u897F",
  "\u620C": "\u897F\u5317\u504F\u897F",
  "\u4EA5": "\u897F\u5317\u504F\u5317"
};
const PALACE_NOBLE_SCENE = {
  "\u547D\u5BAB": "\u8D35\u4EBA\u5C31\u5728\u8EAB\u8FB9\uFF0C\u672C\u4EBA\u6C14\u573A\u62DB\u8D35",
  "\u5144\u5F1F\u5BAB": "\u8D35\u4EBA\u591A\u5728\u624B\u8DB3/\u5408\u4F19\u4EBA/\u540C\u8F88\u5708",
  "\u592B\u59BB\u5BAB": "\u8D35\u4EBA\u591A\u7ECF\u4F34\u4FA3\u6216\u4EB2\u5BC6\u5173\u7CFB\u5F15\u8350",
  "\u5B50\u5973\u5BAB": "\u8D35\u4EBA\u591A\u4E3A\u665A\u8F88\u3001\u5B66\u751F\u6216\u4E0B\u5C5E",
  "\u8D22\u5E1B\u5BAB": "\u8D35\u4EBA\u5E26\u8D22\u8DEF\uFF0C\u591A\u5728\u751F\u610F\u4E0E\u91D1\u94B1\u5F80\u6765\u4E2D\u51FA\u73B0",
  "\u75BE\u5384\u5BAB": "\u8D35\u4EBA\u591A\u5728\u533B\u7597\u5065\u5EB7\u6216\u65E5\u5E38\u7167\u6599\u573A\u666F",
  "\u8FC1\u79FB\u5BAB": "\u8D35\u4EBA\u5728\u5916\u5730/\u5916\u51FA\u9014\u4E2D\uFF0C\u5B9C\u591A\u8D70\u52A8",
  "\u4EC6\u5F79\u5BAB": "\u8D35\u4EBA\u591A\u5728\u56E2\u961F\u3001\u670B\u53CB\u4E0E\u4EBA\u8109\u7F51\u7EDC\u4E2D",
  "\u5B98\u7984\u5BAB": "\u8D35\u4EBA\u591A\u5728\u804C\u573A\uFF0C\u4E0A\u7EA7\u4E0E\u884C\u4E1A\u524D\u8F88\u63D0\u643A",
  "\u7530\u5B85\u5BAB": "\u8D35\u4EBA\u591A\u4E0E\u5BB6\u5EAD\u3001\u623F\u4EA7\u6216\u5BB6\u65CF\u957F\u8F88\u76F8\u5173",
  "\u798F\u5FB7\u5BAB": "\u8D35\u4EBA\u591A\u5728\u7CBE\u795E\u5C42\u9762\uFF0C\u826F\u5E08\u76CA\u53CB\u70B9\u62E8",
  "\u7236\u6BCD\u5BAB": "\u8D35\u4EBA\u591A\u4E3A\u957F\u8F88\u3001\u8001\u5E08\u3001\u4E0A\u7EA7\u4E0E\u6587\u4E66\u8D35\u4EBA"
};
async function nobleRadar(ctx, args, enhance) {
  const chart = castChart(args);
  const timeline = fortuneTimeline(args);
  const nobles = ["\u5929\u9B41", "\u5929\u94BA", "\u5DE6\u8F85", "\u53F3\u5F3C"].flatMap((star) => {
    const palace = starPalaceOf(chart, star);
    if (!palace) return [];
    const p = palaceOf(chart, palace);
    const info = NOBLE_TYPE[star];
    return [{
      star,
      palace,
      branch: p?.branch ?? "",
      direction: BRANCH_DIRECTION[p?.branch ?? ""] ?? "",
      kind: info.kind,
      desc: info.desc,
      scene: PALACE_NOBLE_SCENE[palace] ?? "",
      trineOfMing: trinePalaces(chart, "\u547D\u5BAB").includes(palace) || palace === "\u547D\u5BAB",
      neighborsMing: (() => {
        const ming = palaceOf(chart, "\u547D\u5BAB");
        if (!ming || !p) return false;
        const branches = ["\u5B50", "\u4E11", "\u5BC5", "\u536F", "\u8FB0", "\u5DF3", "\u5348", "\u672A", "\u7533", "\u9149", "\u620C", "\u4EA5"];
        const diff = Math.abs(branches.indexOf(ming.branch) - branches.indexOf(p.branch));
        return diff === 1 || diff === 11;
      })()
    }];
  });
  const noblePalaces = [...new Set(nobles.map((n) => n.palace))];
  const timingYears = timeline.years.filter((y) => y.year >= timeline.currentYear && y.year <= timeline.currentYear + 9).map((y) => {
    const mutagen = locate(chart, y.mutagen);
    const ming = chart.palaces.find((p) => p.branch === y.stemBranch.slice(-1))?.name ?? "";
    const lines = [];
    if (noblePalaces.includes(ming)) lines.push(`\u6D41\u5E74\u547D\u5BAB\u843D${ming}\uFF08\u8D35\u4EBA\u5BAB\uFF09`);
    for (const m of mutagen) {
      if (m.mutagen === "\u79D1" && (m.palace === "\u547D\u5BAB" || noblePalaces.includes(m.palace)))
        lines.push(`${m.star}\u5316\u79D1\u5165${m.palace}\uFF08\u8D35\u4EBA\u661F\u52A8\uFF09`);
      if (m.mutagen === "\u7984" && noblePalaces.includes(m.palace))
        lines.push(`${m.star}\u5316\u7984\u5165${m.palace}\uFF08\u8D35\u4EBA\u5E26\u7984\uFF09`);
    }
    return { year: y.year, stemBranch: y.stemBranch, lines, strong: lines.length >= 2 };
  }).filter((y) => y.lines.length > 0);
  const facts = [
    ...nobles.map((n) => `${n.star}\uFF08${n.kind}\uFF09\u843D${n.palace}${n.branch}\u5BAB\uFF0C\u65B9\u4F4D${n.direction}\uFF1B${n.scene}${n.trineOfMing ? "\uFF1B\u5728\u547D\u5BAB\u4E09\u65B9\u56DB\u6B63\uFF0C\u8D35\u4EBA\u52A9\u529B\u76F4\u63A5" : ""}${n.neighborsMing ? "\uFF1B\u5939\u547D\u5BAB\uFF0C\u8D35\u4EBA\u8D34\u8EAB" : ""}\u3002`),
    timingYears.length ? `\u672A\u676510\u5E74\u8D35\u4EBA\u89E6\u53D1\u5E74\u4EFD\uFF1A${timingYears.map((y) => `${y.year}\uFF08${y.lines.join("\u3001")}\uFF09`).join("\uFF1B")}\u3002` : "\u672A\u676510\u5E74\u65E0\u660E\u663E\u8D35\u4EBA\u89E6\u53D1\u5E74\u4EFD\uFF0C\u8D35\u4EBA\u7F18\u4EE5\u65E5\u5E38\u7ECF\u8425\u4E3A\u4E3B\u3002"
  ];
  const reasoning = await buildReasoning(
    ctx,
    "\u8D35\u4EBA\u96F7\u8FBE",
    facts,
    [
      "\u5929\u9B41\u5929\u94BA\u5DE6\u8F85\u53F3\u5F3C\u843D\u5BAB\u5B9A\u4F4D\uFF08\u786E\u5B9A\u6027\u6392\u76D8\uFF09",
      "\u8D35\u4EBA\u7C7B\u578B\u7531\u661F\u66DC\u6027\u8D28+\u843D\u5BAB\u573A\u666F\u8BCD\u5178\u7ED9\u51FA\uFF1B\u65B9\u4F4D\u7531\u843D\u5BAB\u5730\u652F\u5BF9\u5E94\uFF08\u4F20\u7EDF\u65B9\u4F4D\uFF09",
      "\u51FA\u73B0\u65F6\u673A=\u672A\u676510\u5E74\u6D41\u5E74\u547D\u5BAB\u843D\u8D35\u4EBA\u5BAB\u3001\u5316\u79D1\u5165\u547D/\u8D35\u4EBA\u5BAB\u3001\u5316\u7984\u5165\u8D35\u4EBA\u5BAB\u7684\u5E74\u4EFD"
    ],
    [
      `\u4F60\u7684\u8D35\u4EBA\u96F7\u8FBE\uFF1A${nobles.map((n) => `${n.star}\u5728${n.palace}\uFF08${n.direction}\uFF09`).join("\u3001")}\u3002`,
      nobles.map((n) => `${n.star}\u662F${n.kind}\uFF0C${n.scene}\u3002`).join(""),
      timingYears.length ? `\u8D35\u4EBA\u5BB9\u6613\u51FA\u73B0\u7684\u5E74\u4EFD\uFF1A${timingYears.map((y) => y.year).join("\u3001")}\uFF0C\u90A3\u51E0\u5E74\u591A\u8D70\u52A8\u3001\u591A\u5F00\u53E3\u6C42\u52A9\uFF0C\u8D35\u4EBA\u7F18\u8981\u4E3B\u52A8\u6FC0\u6D3B\u3002` : "\u8FD1\u51E0\u5E74\u8D35\u4EBA\u89E6\u53D1\u4FE1\u53F7\u4E0D\u5F3A\uFF0C\u5148\u628A\u4E13\u4E1A\u4E0E\u4EBA\u54C1\u53E3\u7891\u505A\u539A\uFF0C\u8D35\u4EBA\u81EA\u7136\u9760\u8FD1\u3002",
      "\u65B9\u4F4D\u4E0E\u65F6\u673A\u4E3A\u4F20\u7EDF\u89C6\u89D2\u53C2\u8003\uFF0C\u4E0D\u5FC5\u523B\u610F\u642C\u5BB6\u6539\u5411\uFF1B\u8D35\u4EBA\u7684\u672C\u8D28\u662F\u4E92\u60E0\uFF0C\u5148\u6210\u4E3A\u522B\u4EBA\u7684\u8D35\u4EBA\u3002"
    ].join("\n\n"),
    [...nobles.map((n) => n.star), ...noblePalaces],
    enhance,
    "\u5E2E\u6211\u505A\u8D35\u4EBA\u96F7\u8FBE\uFF1A\u5929\u9B41\u5929\u94BA\u5DE6\u8F85\u53F3\u5F3C\u5404\u843D\u54EA\u5BAB\u3001\u662F\u4EC0\u4E48\u7C7B\u578B\u7684\u8D35\u4EBA\u3001\u5728\u54EA\u4E2A\u65B9\u4F4D\u573A\u666F\u51FA\u73B0\u3001\u672A\u6765\u51E0\u5E74\u4F55\u65F6\u5BB9\u6613\u9047\u5230\u3002\u53EA\u8C08\u503E\u5411"
  );
  return { nobles, timingYears, palaces: noblePalaces, reasoning };
}
/** 年度报告展示分（与 Space phase8.ts 一致）：内部原始分（clamp 5–95）
    线性归一化映射到 60–98，相对强弱不变；原始分保留计算口径
    （排序/综合/逐月触发都不变），报告页与海报只显示映射分 + 等级判语。 */
const annualDisplayScore = (raw) =>
  Math.round(60 + (Math.max(5, Math.min(95, raw)) - 5) / 90 * 38);
function annualGrade(display) {
  if (display >= 90) return { grade: "甲等", verdict: "进取年" };
  if (display >= 82) return { grade: "乙等", verdict: "稳进年" };
  if (display >= 74) return { grade: "丙等", verdict: "蓄力年" };
  if (display >= 66) return { grade: "丁等", verdict: "守成年" };
  return { grade: "戊等", verdict: "沉潜年" };
}

/* ================= 6. 年度报告 =================
   指定年份流年全景：流年/大限四化、四领域参考分、逐月曲线与
   关键月份、宜慎清单。报告卡在客户端 Canvas 绘制可保存。
   游客简版字段 guestPreview 与 Space 客户端简版口径一致：
   总览 + 一象限（原始分最高领域）+ 应期轴（触发强度前四月），
   完整版标记需注册；服务端仍返回完整字段，简版只是附加视图。 */
async function annualReport(ctx, args, enhance) {
  const chart = castChart(args);
  const timeline = fortuneTimeline(args);
  const year = args.year ?? timeline.currentYear;
  const period = periodFortune(args, `${year}-06-15`);
  const decade = timeline.decades.find((d) => year >= d.startYear && year <= d.endYear) ?? null;
  const yearEntry = timeline.years.find((y) => y.year === year) ?? null;
  const domains = [
    { name: "事业", targets: ["官禄宫", "命宫"] },
    { name: "财运", targets: ["财帛宫", "田宅宫"] },
    { name: "感情", targets: ["夫妻宫", "福德宫"] },
    { name: "健康", targets: ["疾厄宫", "命宫"] },
  ].map((d) => {
    const yearly = period.yearly
      ? domainScore(period.yearly.mutagen, d.targets, period.yearly.palace, chart)
      : { score: 50, lines: [] };
    const decadal = period.decadal
      ? domainScore(period.decadal.mutagen, d.targets, period.decadal.palace, chart)
      : { score: 50, lines: [] };
    const score = clamp(yearly.score * 0.65 + decadal.score * 0.35);
    const displayScore = annualDisplayScore(score);
    const { grade, verdict } = annualGrade(displayScore);
    return {
      name: d.name, targets: d.targets, score, displayScore, grade,
      verdict: verdict.replace(/年$/, ""),
      yearlyScore: yearly.score, decadalScore: decadal.score,
      lines: [...yearly.lines, ...decadal.lines.map((l) => `大限：${l}`)],
    };
  });
  const months = Array.from({ length: 12 }, (_, i) => {
    const p = periodFortune(args, `${year}-${String(i + 1).padStart(2, "0")}-15`);
    const s = p.monthly
      ? domainScore(p.monthly.mutagen, ["命宫", "官禄宫", "财帛宫", "夫妻宫"], p.monthly.palace, chart)
      : { score: 50, lines: [] };
    return {
      month: i + 1, label: `${year}年${i + 1}月`,
      stemBranch: p.monthly?.stemBranch ?? "", monthlyMing: p.monthly?.palace ?? "",
      mutagen: p.monthly?.mutagen ?? [], score: s.score, lines: s.lines,
    };
  });
  const bestMonths = [...months].sort((a, b) => b.score - a.score).slice(0, 3);
  const carefulMonths = [...months].sort((a, b) => a.score - b.score).slice(0, 3);
  const yi = (period.yearly?.mutagen ?? [])
    .filter((m) => m.mutagen !== "忌")
    .map((m) => `${themeOf(m.palace)}（${m.star}化${m.mutagen}入${m.palace}）`);
  const shen = (period.yearly?.mutagen ?? [])
    .filter((m) => m.mutagen === "忌")
    .map((m) => `${themeOf(m.palace)}（${m.star}化忌入${m.palace}，冲${oppositePalace(chart, m.palace)}）`);
  const overall = clamp(domains.reduce((a, d) => a + d.score, 0) / domains.length);
  const overallDisplay = annualDisplayScore(overall);
  const { grade: overallGrade, verdict: overallVerdict } = annualGrade(overallDisplay);
  const facts = [
    `${year}年流年${period.yearly?.stemBranch ?? ""}，流年命宫落${period.yearly?.palace ?? ""}；大限${decade ? `${decade.range[0]}–${decade.range[1]}岁行${decade.palace}` : "信息不可用"}。`,
    `流年四化：${(period.yearly?.mutagen ?? []).map((m) => `${m.star}化${m.mutagen}入${m.palace}`).join("、")}。`,
    `四领域参考分（展示分映射60–98，相对强弱不变）：${domains.map((d) => `${d.name}${d.displayScore}（${d.grade}·${d.verdict}）`).join("、")}，综合${overallDisplay}（${overallGrade}·${overallVerdict}）。`,
    `关键应期月（只标流月四化触发位置与强度，不作吉凶断言）：触发较强 ${bestMonths.map((m) => `${m.month}月`).join("、")}；触发偏弱/需留余地 ${carefulMonths.map((m) => `${m.month}月`).join("、")}（公历月份为约数，流月以农历计）。`,
    `大限四化：${(period.decadal?.mutagen ?? []).map((m) => `${m.star}化${m.mutagen}入${m.palace}`).join("、") || "信息不可用"}；大限命宫落${period.decadal?.palace ?? ""}，与流年命宫${period.yearly?.palace ?? ""}叠宫合看。`,
  ];
  const reasoning = await buildReasoning(ctx, `${year}年度运势报告`, facts,
    ["流年/大限四化与命宫落点由 iztro horoscope 确定性给出（年中取样，流年以农历年计）",
     "领域分=流年领域分×0.65+大限领域分×0.35；领域分规则同事业地图（四化入目标宫加减）",
     "逐月分=流月四化入命/官/财/夫妻四宫加减，每月15日取样，公历月份为约数",
     "展示分=内部原始分（5–95）线性映射到60–98，等级按映射分段（甲等进取年/乙等稳进年/丙等蓄力年/丁等守成年/戊等沉潜年），相对强弱与内部计算口径不变"],
    [
      `${year}年（流年${period.yearly?.stemBranch ?? ""}）综合参考分${overallDisplay}（${overallGrade}·${overallVerdict}）：${domains.map((d) => `${d.name}${d.displayScore}（${d.grade}·${d.verdict}）`).join("、")}。`,
      yi.length ? `今年宜借势：${yi.join("；")}。` : "",
      shen.length ? `今年需留意：${shen.join("；")}，该领域留余地、忌冲动。` : "",
      `关键应期月 ${bestMonths.map((m) => `${m.month}月`).join("、")} 流月四化触发较强、${carefulMonths.map((m) => `${m.month}月`).join("、")} 触发偏弱——只标触发位置，不作吉凶断言，安排大事时可对照现实进度。`,
      "年度报告为传统视角倾向参考，不作确定性断言；健康投资婚嫁请结合现实专业意见。",
    ].filter(Boolean).join("\n\n"),
    ["流年", ...(period.yearly?.mutagen ?? []).map((m) => `化${m.mutagen}入${m.palace}`),
     period.yearly?.palace ?? "命宫"],
    enhance,
    `帮我做${year}年年度运势报告：全年综合总览判语加说人话、四个领域象限、关键应期月（只标触发不作吉凶断言）、大限流年叠宫、宜与慎。只谈倾向，不作确定性断言`);
  // 游客简版（与 Space 客户端简版同口径）：总览 + 一象限 + 应期轴。
  // 一象限 = 原始分最高领域（Space topDomain 按 score 排序）；其余象限锁定。
  // 应期轴 = 触发强度（|逐月分-50| + 落宫信号数×6）前四月，按月份序。
  const topDomain = [...domains].sort((a, b) => b.score - a.score)[0];
  const triggerMonths = [...months]
    .map((m) => ({ ...m, strength: Math.abs(m.score - 50) + m.lines.length * 6 }))
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 4)
    .sort((a, b) => a.month - b.month)
    .map((m) => ({
      month: m.month, label: m.label, stemBranch: m.stemBranch,
      monthlyMing: m.monthlyMing, score: m.score, strength: m.strength,
    }));
  const guestPreview = {
    overview: {
      year, overall, overallDisplay, overallGrade, overallVerdict,
      yearlyStemBranch: period.yearly?.stemBranch ?? "",
      yearlyMing: period.yearly?.palace ?? "",
    },
    domain: topDomain,
    lockedDomains: domains.filter((d) => d.name !== topDomain.name).map((d) => d.name),
    triggerMonths,
    bestMonths: bestMonths.map((m) => m.month),
    carefulMonths: carefulMonths.map((m) => m.month),
    fullVersionRequiresRegistration: true,
  };
  return {
    year, age: yearEntry?.age ?? 0,
    yearlyStemBranch: period.yearly?.stemBranch ?? "",
    yearlyMing: period.yearly?.palace ?? "",
    yearlyMutagen: period.yearly?.mutagen ?? [],
    decadalPalace: decade?.palace ?? "",
    decadalRange: decade?.range ?? [0, 0],
    decadalStemBranch: period.decadal?.stemBranch ?? "",
    decadalMing: period.decadal?.palace ?? "",
    decadalMutagen: period.decadal?.mutagen ?? [],
    overall, overallDisplay, overallGrade, overallVerdict, domains, months,
    bestMonths: bestMonths.map((m) => m.month),
    carefulMonths: carefulMonths.map((m) => m.month),
    yi, shen,
    palaces: [...new Set([period.yearly?.palace ?? "命宫",
      ...(period.yearly?.mutagen ?? []).map((m) => m.palace)])],
    guestPreview,
    reasoning,
  };
}
export {
  annualDisplayScore,
  annualGrade,
  annualReport,
  careerMap,
  familyTree,
  healthMap,
  nobleRadar,
  palaceStrength,
  wealthCycle
};
