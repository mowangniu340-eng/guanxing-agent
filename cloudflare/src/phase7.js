// 由 Space 版 server/src/phase7.ts 同源转译（逻辑不变），接口层见 cf-ctx.js。
import { z } from "./cf-ctx.js";
import {
  castChart,
  fortuneTimeline,
  parseChineseLunarMonth,
  periodFortune
} from "./cast-space.js";
import { explainNode, queryByKeyword } from "./graph-reasoning.js";
import {
  chartFacts,
  judgmentSelfCheckSchema,
  stripInlineCites
} from "./ai-space.js";
import { buildReadingPlan, planSelfCheck } from "./reading-plan.js";
import { buildThreeSchools } from "./three-schools.js";
import {
  MUTAGEN_SEQ,
  PALACE_THEME,
  citeNode,
  dedupeCitations,
  flyingMutagen,
  majorStarsOf,
  oppositePalace,
  starPalaceOf,
  trinePalaces
} from "./phase4.js";
const palaceOf = (chart, name) => chart.palaces.find((p) => p.name === name);
const themeOf = (name) => PALACE_THEME[name] ?? name;
const pad2 = (n) => String(n).padStart(2, "0");
const fmtDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const clampScore = (v) => Math.max(5, Math.min(95, Math.round(v)));
const SHA_STARS = ["\u64CE\u7F8A", "\u9640\u7F57", "\u706B\u661F", "\u94C3\u661F", "\u5730\u7A7A", "\u5730\u52AB"];
const JI_FU_STARS = ["\u5DE6\u8F85", "\u53F3\u5F3C", "\u6587\u660C", "\u6587\u66F2", "\u5929\u9B41", "\u5929\u94BA", "\u7984\u5B58", "\u5929\u9A6C"];
function starIndex(chart) {
  const map = /* @__PURE__ */ new Map();
  for (const p of chart.palaces) {
    for (const s of p.majorStars)
      if (!map.has(s.name)) map.set(s.name, { palace: p.name, brightness: s.brightness, mutagen: s.mutagen, major: true });
    for (const s of p.minorStars)
      if (!map.has(s.name)) map.set(s.name, { palace: p.name, brightness: s.brightness, mutagen: s.mutagen, major: false });
  }
  return map;
}
const starLabel = (chart, star) => {
  const info = starIndex(chart).get(star);
  if (!info) return star;
  return `${star}${info.brightness ? `\uFF08${info.brightness}\uFF09` : ""}${info.mutagen ? `\u5316${info.mutagen}` : ""}\u5728${info.palace}`;
};
const consultOutputSchema = z.object({
  rounds: z.array(z.object({
    title: z.string().min(2).max(16).describe("\u8F6E\u6B21\u6807\u9898\uFF0C\u5982\u300C\u5F00\u573A\u7ACB\u8BBA\u300D\u300C\u4E92\u76F8\u8D28\u8BC1\u300D\u300C\u5404\u81EA\u8868\u6001\u300D"),
    speeches: z.array(z.object({
      master: z.enum(["\u5929\u7EAA\u4F20\u4EBA", "\u98DE\u661F\u9AD8\u624B", "\u4E09\u5408\u6D3E\u8001\u5E08\u5085"]),
      text: z.string().min(30).max(300).describe("\u8BE5\u547D\u7406\u5E08\u672C\u8F6E\u53D1\u8A00\uFF1A\u5148\u4E13\u4E1A\u5224\u8BED\u518D\u4E00\u53E5\u4EBA\u8BDD\uFF0C\u70B9\u540D\u672C\u76D8\u5BAB\u4F4D\u661F\u66DC\u56DB\u5316\uFF1B\u8D28\u8BC1\u8F6E\u8981\u5148\u70B9\u540D\u8D28\u7591\u53E6\u4E00\u4F4D\u3001\u56DE\u5E94\u8F6E\u8981\u6B63\u9762\u56DE\u7B54\u8D28\u7591"),
      replyTo: z.string().max(12).nullable().describe("\u8D28\u8BC1/\u56DE\u5E94\u65F6\u70B9\u540D\u7684\u5BF9\u65B9\u540D\u5B57\uFF08\u5929\u7EAA\u4F20\u4EBA/\u98DE\u661F\u9AD8\u624B/\u4E09\u5408\u6D3E\u8001\u5E08\u5085\uFF09\uFF0C\u7ACB\u8BBA\u4E0E\u8868\u6001\u8F6E\u4E3A null"),
      quoteLabel: z.string().max(60).describe("\u672C\u8F6E\u53D1\u8A00\u5F15\u7528\u7684\u56FE\u8C31\u4F9D\u636E\u6807\u7B7E\uFF0C\u53EA\u80FD\u4ECE\u8BE5\u547D\u7406\u5E08\u7ED9\u5B9A\u4F9D\u636E\u6807\u7B7E\u4E2D\u9009\u4E00\u4E2A\u539F\u6587\u7167\u6284")
    })).min(3).max(6)
  })).length(3).describe("\u6070\u597D\u4E09\u8F6E\uFF1A\u5F00\u573A\u7ACB\u8BBA\uFF08\u6BCF\u4EBA1\u6761\uFF09\u2192\u4E92\u76F8\u8D28\u8BC1\uFF08\u8D28\u7591+\u56DE\u5E94\u51716\u6761\uFF09\u2192\u5404\u81EA\u8868\u6001\uFF08\u6BCF\u4EBA1\u6761\uFF09"),
  consensus: z.object({
    summary: z.string().min(10).max(110).describe("\u4F1A\u8BCA\u5171\u8BC6\xB7\u4E13\u4E1A\u5224\u8BED\u4E00\u53E5\uFF0C60\u5B57\u5185\uFF0C\u4FDD\u7559\u683C\u5C40/\u56DB\u5316/\u5BAB\u4F4D\u4E13\u4E1A\u8868\u8FBE"),
    summaryPlain: z.string().min(10).max(190).describe("\u5171\u8BC6\xB7\u76F4\u767D\u8BB2\u89E3\uFF1A\u65E5\u5E38\u8BED\u8A002-3\u53E5\uFF0C\u8BB2\u6E05\u610F\u5473\u7740\u4EC0\u4E48\u3001\u8BE5\u600E\u4E48\u505A\uFF0C\u4E0D\u5806\u672F\u8BED"),
    points: z.array(z.object({
      heading: z.string().min(2).max(16).describe("\u4E13\u4E1A\u8BCD\u77ED\u6807\u9898"),
      verdict: z.string().min(6).max(70).describe("\u4E00\u53E5\u8BDD\u901A\u4FD7\u7ED3\u8BBA"),
      tone: z.enum(["\u5409", "\u5E73", "\u614E"]),
      detail: z.string().min(30).max(260).describe("\u5C55\u5F00\u5206\u67902-3\u77ED\u53E5\uFF0C\u672F\u8BED\u9996\u6B21\u51FA\u73B0\u8DDF\u4EBA\u8BDD\u89E3\u91CA\uFF0C\u5E76\u70B9\u660E\u54EA\u4F4D\u547D\u7406\u5E08\u7684\u770B\u6CD5\u5360\u4E0A\u98CE"),
      evidence: z.array(z.string().max(40)).max(4).describe("\u4F9D\u636E\u6807\u7B7E\uFF0C\u53EA\u80FD\u5F15\u7528\u7ED9\u5B9A\u4F9D\u636E\u540D\u6216\u547D\u76D8\u4E8B\u5B9E"),
      selfCheck: judgmentSelfCheckSchema
    })).min(1).max(6).describe("\u5171\u8BC6\u8981\u70B9\uFF0C\u6761\u6570\u6309\u5206\u6B67\u4E0E\u4FE1\u53F7\u5B9E\u9645\u60C5\u51B5\u5B9A\u3001\u4E0D\u9884\u8BBE\u4E09\u6761\uFF1A\u805A\u71261-2\u6761\u3001\u4E00\u822C3-4\u6761\u3001\u591A\u5C42\u77DB\u76FE5-6\u6761\uFF0C\u4E0D\u51D1\u6570\u4E0D\u780D\u72EC\u7ACB\u4FE1\u53F7"),
    cautions: z.array(z.string().max(80)).max(2),
    followUps: z.array(z.string().max(40)).max(3).describe("\u7528\u6237\u53EF\u7EE7\u7EED\u8FFD\u95EE\u4F1A\u8BCA\u76842-3\u4E2A\u95EE\u9898\uFF0C\u5982\u300C\u8BF7\u4E09\u4F4D\u8001\u5E08\u518D\u770B\u770B\u6211\u7684\u8D22\u8FD0\u300D")
  })
});
async function buildMasterBases(ctx, chart, route) {
  const { topicLabel, mainPalace, linePalaces } = route;
  const bodyPalace = chart.palaces.find((p) => p.isBodyPalace);
  const mainStars = majorStarsOf(chart, mainPalace).stars;
  const mingStars = majorStarsOf(chart, "\u547D\u5BAB").stars;
  const fudeStars = majorStarsOf(chart, "\u798F\u5FB7\u5BAB").stars;
  const ji = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC");
  const lu = chart.sihua.find((s) => s.mutagen === "\u5316\u7984");
  const threeSchools = buildThreeSchools(chart, mainPalace);
  const lineText = linePalaces.map((name) => {
    const stars = majorStarsOf(chart, name).stars;
    return `${name}\uFF08${themeOf(name)}\uFF0C\u4E3B\u661F${stars.join("\u3001") || "\u65E0"}\uFF09`;
  }).join("\u3001");
  const tianjiFacts = [
    `\u5148\u5B9A\u95EE\u9898\u300C${topicLabel}\u300D\uFF0C\u4E3B\u95EE\u5BAB${mainPalace}\uFF08${themeOf(mainPalace)}\uFF09\uFF0C\u4E09\u65B9\u56DB\u6B63\u4EE5\u5B83\u4E3A\u4E2D\u5FC3\uFF1A${lineText}\uFF1B\u4E0D\u5957\u547D\u5BAB\u7EC4\u5408\u3002`,
    threeSchools.sanhe.facts[0] ?? `${mainPalace}\u5BAB\u5185\u4E3B\u661F${mainStars.join("\u3001") || "\u65E0\uFF08\u501F\u5BF9\u5BAB\uFF09"}\u3002`,
    `\u547D\u5BAB\u4E3B\u661F${mingStars.join("\u3001") || "\u65E0\uFF08\u501F\u5BF9\u5BAB\uFF09"}\uFF1B\u8EAB\u5BAB\u5728${bodyPalace?.name ?? ""}\uFF08${themeOf(bodyPalace?.name ?? "")}\uFF09\uFF1B\u798F\u5FB7\u5BAB\u4E3B\u661F${fudeStars.join("\u3001") || "\u65E0"}\u3002\u8FD9\u4E9B\u53EA\u6821\u51C6\u5168\u76D8\u80CC\u666F\u3001\u627F\u63A5\u4E0A\u9650\u4E0E\u957F\u671F\u8BFE\u9898\u3002`,
    ...threeSchools.sanhe.facts.filter((fact) => fact.includes("\u683C\u5C40")),
    ji ? `\u751F\u5E74\u5C42${ji.star}\u5316\u5FCC\u5165${ji.palace}\u4E3A\u5148\u5929\u8BFE\u9898\uFF1B${lu ? `\u751F\u5E74\u5C42${lu.star}\u5316\u7984\u5165${lu.palace}\u4E3A\u798F\u7984\u6240\u5728` : ""}\u3002` : ""
  ].filter(Boolean);
  const tianjiCitations = dedupeCitations([
    ...await Promise.all(mainStars.map((star) => citeNode(ctx, `${star}\u5728${mainPalace}`))),
    ...await Promise.all(linePalaces.flatMap((name) => majorStarsOf(chart, name).stars.slice(0, 1).map((star) => citeNode(ctx, `${star}\u5728${name}`)))),
    ...mainPalace === "\u547D\u5BAB" ? await Promise.all(chart.patterns.slice(0, 2).map((pattern) => citeNode(ctx, pattern.name))) : [],
    await citeNode(ctx, mainPalace)
  ], 7);
  const incomingFly = chart.palaces.flatMap((palace) => palace.name === mainPalace ? [] : flyingMutagen(chart, palace.name).filter((f) => f.toPalace === mainPalace && (f.mutagen === "\u7984" || f.mutagen === "\u5FCC")).map((f) => ({ from: palace.name, ...f })));
  const flyFrom = [.../* @__PURE__ */ new Set([mainPalace, ...incomingFly.map((f) => f.from)])];
  const flyLines = [
    `\u751F\u5E74\u56DB\u5316\u9010\u6761\uFF1A${chart.sihua.map((item) => `\u751F\u5E74\u5C42${item.star}${item.mutagen}\u5165${item.palace}`).join("\uFF1B")}\u3002`,
    `\u98DE\u661F\u4ECE\u4E3B\u95EE\u5BAB\u51FA\u53D1\uFF1A${mainPalace}\u5BAB\u5E72${palaceOf(chart, mainPalace)?.stemBranch.slice(0, 1) ?? ""}\u98DE\u5316 ${flyingMutagen(chart, mainPalace).map((f) => `${f.star}\u5316${f.mutagen}\u5165${f.toPalace}`).join("\u3001")}\u3002`,
    incomingFly.length ? `\u98DE\u661F\u6765\u8DEF\uFF1A${incomingFly.map((f) => `${f.from}\u98DE${f.star}\u5316${f.mutagen}\u5165${mainPalace}`).join("\uFF1B")}\u3002` : `\u98DE\u661F\u6765\u8DEF\uFF1A\u65E0\u4ED6\u5BAB\u98DE\u7984/\u98DE\u5FCC\u76F4\u5165${mainPalace}\uFF0C\u4E0D\u62FF\u547D\u5BAB\u98DE\u5316\u5192\u5145\u672C\u9898\u6765\u56E0\u3002`,
    threeSchools.feixing.facts.at(-1) ?? "\u5355\u6761\u98DE\u5316\u53EA\u4F5C\u7EBF\u7D22\uFF0C\u4E0D\u76F4\u63A5\u65AD\u3002"
  ];
  const flyCitesRaw = [];
  for (const from of flyFrom) {
    const flies = flyingMutagen(chart, from).filter((f) => (f.mutagen === "\u7984" || f.mutagen === "\u5FCC") && (from === mainPalace || f.toPalace === mainPalace));
    for (const f of flies) {
      flyCitesRaw.push(await citeNode(
        ctx,
        `\u5316${f.mutagen}\u5165${f.toPalace}`,
        `${from}\u98DE${f.star}\u5316${f.mutagen}\u5165${f.toPalace}`
      ));
    }
  }
  for (const item of chart.sihua) {
    flyCitesRaw.push(await citeNode(
      ctx,
      `${item.mutagen}\u5165${item.palace}`,
      `\u751F\u5E74${item.star}${item.mutagen}\u5165${item.palace}`
    ));
  }
  const feixingCitations = dedupeCitations(flyCitesRaw, 8);
  const sanheFacts = [
    ...threeSchools.sanhe.facts,
    ji && linePalaces.includes(ji.palace) ? `\u751F\u5E74${ji.star}\u5316\u5FCC\u5165${ji.palace}\u6B63\u5728${mainPalace}\u56DB\u5BAB\u5185\uFF0C\u4F1A\u7167\u5E26\u5FCC\uFF0C\u7ED3\u6784\u9700\u7559\u610F\u3002` : ji ? `\u751F\u5E74${ji.star}\u5316\u5FCC\u5165${ji.palace}\u4E0D\u5728${mainPalace}\u56DB\u5BAB\u5185\uFF0C\u5BF9\u672C\u9898\u7ED3\u6784\u51B2\u51FB\u8F83\u95F4\u63A5\u3002` : ""
  ].filter(Boolean);
  const sanheCitations = dedupeCitations([
    ...await Promise.all(linePalaces.flatMap((name) => majorStarsOf(chart, name).stars.slice(0, 2).map((star) => citeNode(ctx, `${star}\u5728${name}`)))),
    ...mainPalace === "\u547D\u5BAB" ? await Promise.all(chart.patterns.slice(0, 1).map((pattern) => citeNode(ctx, pattern.name))) : []
  ], 8);
  return [
    {
      name: "\u5929\u7EAA\u4F20\u4EBA",
      school: "\u5929\u7EAA\u4F53\u7CFB",
      title: `\u5148\u5B9A\u4E3B\u95EE\u5BAB${mainPalace}\uFF0C\u80CC\u666F\u6821\u51C6`,
      focus: `\u5148\u5B9A\u95EE\u9898\u4E0E\u4E3B\u95EE\u5BAB${mainPalace}\uFF0C\u547D\u8EAB\u798F\u5FB7\u4E0E\u683C\u5C40\u53EA\u6821\u51C6\u80CC\u666F\u4E0A\u9650\uFF0C\u4E0D\u5957\u547D\u5BAB\u7EC4\u5408`,
      facts: tianjiFacts,
      citations: tianjiCitations,
      palaces: [.../* @__PURE__ */ new Set([...linePalaces, "\u547D\u5BAB", "\u798F\u5FB7\u5BAB", bodyPalace?.name ?? "\u547D\u5BAB"])]
    },
    {
      name: "\u98DE\u661F\u9AD8\u624B",
      school: "\u98DE\u661F\u6D3E",
      title: "\u56DB\u5316\u5C42\u7EA7\u4E0E\u53D8\u5316\u8DEF\u5F84",
      focus: `\u6807\u751F\u5E74\u4E0E\u8FD0\u9650\u56DB\u5316\u6765\u6E90\u5C42\u7EA7\uFF0C\u8FFD${mainPalace}\u98DE\u5316\u4ECE\u54EA\u6765\u5230\u54EA\u91CC\uFF0C\u5355\u6761\u4E0D\u76F4\u63A5\u65AD`,
      facts: flyLines,
      citations: feixingCitations,
      palaces: [.../* @__PURE__ */ new Set([
        ...linePalaces,
        ...chart.sihua.map((item) => item.palace),
        ...flyingMutagen(chart, mainPalace).map((f) => f.toPalace),
        ...incomingFly.map((f) => f.from)
      ])]
    },
    {
      name: "\u4E09\u5408\u6D3E\u8001\u5E08\u5085",
      school: "\u4E09\u5408\u6D3E",
      title: "\u5BAB\u5185\u7EC4\u5408\u4E0E\u56DB\u5BAB\u7ED3\u6784",
      focus: `\u5148\u8BFB${mainPalace}\u5BAB\u5185\u661F\u66DC\u7EC4\u5408\uFF0C\u518D\u5408\u770B\u4EE5\u5B83\u4E3A\u4E2D\u5FC3\u7684\u4E09\u65B9\u56DB\u6B63`,
      facts: sanheFacts,
      citations: sanheCitations,
      palaces: linePalaces
    }
  ];
}
async function consultMasters(ctx, args) {
  const chart = castChart(args);
  const question = args.question?.trim() || "\u547D\u76D8\u603B\u89C8\uFF1A\u8FD9\u5F20\u76D8\u7684\u6574\u4F53\u683C\u5C40\u4E0E\u4EBA\u751F\u4E3B\u7EBF";
  const preliminary = buildReadingPlan({ chart, question, history: args.history, reasoning: {
    found: false,
    title: "\u547D\u7406\u5E08\u4F1A\u8BCA",
    facts: [],
    steps: [],
    conclusion: "",
    citations: [],
    nodes: [],
    connections: [],
    path: [],
    ancient: { total: 0, items: [] },
    classNotes: { total: 0, items: [] }
  } });
  const route = {
    label: preliminary.plan.topicLabel,
    mainPalace: preliminary.plan.mainPalace,
    palaces: preliminary.plan.linePalaces
  };
  const bases = await buildMasterBases(ctx, chart, {
    topicLabel: route.label,
    mainPalace: route.mainPalace,
    linePalaces: route.palaces
  });
  const ji = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC");
  const lu = chart.sihua.find((s) => s.mutagen === "\u5316\u7984");
  const mainStars = majorStarsOf(chart, route.mainPalace).stars;
  const quoteOf = (base, label) => {
    if (!base.citations.length) return null;
    if (label) {
      const hit = base.citations.find((c) => c.label === label || label.includes(c.label) || c.label.includes(label));
      if (hit) return hit;
    }
    return base.citations[0] ?? null;
  };
  const templateRounds = [
    { title: "\u5F00\u573A\u7ACB\u8BBA", speeches: bases.map((b, i) => ({
      master: b.name,
      replyTo: null,
      quote: quoteOf(b),
      text: `${b.facts[0] ?? ""}${b.facts[1] ?? ""}`.slice(0, 300) + (i === 0 ? `\u8BF4\u4EBA\u8BDD\uFF1A\u672C\u9898\u5148\u770B${route.mainPalace}\u6240\u4E3B\u7684${themeOf(route.mainPalace)}\uFF0C\u5168\u76D8\u5E95\u5B50\u53EA\u5E2E\u4F60\u6821\u51C6\u627F\u63A5\u529B\u3002` : i === 1 ? `\u8BF4\u4EBA\u8BDD\uFF1A${lu ? `\u673A\u4F1A\u5BB9\u6613\u4ECE${themeOf(lu.palace)}\u6765` : "\u673A\u4F1A\u5206\u5E03\u8F83\u6563"}\uFF0C${ji ? `\u8BFE\u9898\u96C6\u4E2D\u5728${themeOf(ji.palace)}\uFF0C\u90A3\u91CC\u591A\u7559\u4F59\u5730` : "\u6CA1\u6709\u7279\u522B\u96C6\u4E2D\u7684\u8BFE\u9898\u5BAB"}\u3002` : `\u8BF4\u4EBA\u8BDD\uFF1A\u5148\u770B${route.mainPalace}\u5BAB\u5185\u661F\u66DC\u600E\u4E48\u8868\u73B0\uFF0C\u518D\u770B\u5B83\u548C\u5BF9\u9762\u3001\u659C\u5BF9\u89D2\u5171\u56DB\u5BAB\u4E92\u76F8\u5F71\u54CD\u3002`)
    })) },
    { title: "\u4E92\u76F8\u8D28\u8BC1", speeches: bases.flatMap((b, i) => {
      const other = bases[(i + 1) % 3];
      return [
        {
          master: b.name,
          replyTo: other.name,
          quote: quoteOf(b, b.citations[1]?.label),
          text: `\u6211\u5148\u95EE${other.name}\u4E00\u53E5\uFF1A\u4F60${other.focus}\uFF0C\u8FD9\u6CA1\u9519\uFF1B\u4F46${(b.facts[2] ?? b.facts[0] ?? "").slice(0, 90)}\u8FD9\u4E00\u5C42\u82E5\u4E0D\u4EA4\u4EE3\uFF0C\u7ED3\u8BBA\u5BB9\u6613\u53EA\u770B\u4E00\u534A\uFF0C\u4F60\u600E\u4E48\u8BF4\uFF1F`
        },
        {
          master: other.name,
          replyTo: b.name,
          quote: quoteOf(other, other.citations[1]?.label),
          text: `${b.name}\u95EE\u5F97\u5728\u7406\u3002\u6211\u7684\u770B\u6CD5\u662F\uFF1A${(other.facts[1] ?? other.facts[0] ?? "").slice(0, 110)}\u4E24\u8FB9\u5176\u5B9E\u6307\u5411\u540C\u4E00\u5904\uFF0C\u53EA\u662F\u6211\u770B\u7684\u5C42\u7EA7\u4E0D\u540C\u2014\u2014\u5206\u6B67\u5728\u6743\u91CD\uFF0C\u4E0D\u5728\u65B9\u5411\u3002`
        }
      ];
    }) },
    { title: "\u5404\u81EA\u8868\u6001", speeches: bases.map((b) => ({
      master: b.name,
      replyTo: null,
      quote: quoteOf(b, b.citations[2]?.label),
      text: `\u6211\u7684\u8868\u6001\u4E0D\u53D8\uFF1A${(b.facts[0] ?? "").slice(0, 120)}\u5C31\u300C${question.slice(0, 24)}\u300D\u800C\u8A00\uFF0C\u4E3B\u95EE\u5BAB${route.mainPalace}\u53CA\u56DB\u5BAB\uFF08${route.palaces.join("\u3001")}\uFF09\u662F\u843D\u70B9\uFF0C\u53EA\u8C08\u503E\u5411\u3001\u4E0D\u4F5C\u65AD\u8A00\u3002`
    })) }
  ];
  const threeSchools = buildThreeSchools(chart, route.mainPalace);
  const templateConsensus = {
    summary: `\u4E09\u4F4D\u4F1A\u8BCA\u5171\u8BC6\uFF08\u4E09\u6D3E\u7ED3\u5408\u88C1\u51B3\uFF09\uFF1A${threeSchools.verdict}\u4E3B\u95EE\u5BAB${route.mainPalace}${mainStars.join("\u3001") || "\u501F\u5BF9\u5BAB"}\u4E3A\u4E2D\u5FC3\uFF0C${lu ? `\u751F\u5E74${lu.star}\u5316\u7984\u5165${lu.palace}\u4E3B\u673A\u4F1A` : "\u798F\u7984\u5206\u5E03\u8F83\u6563"}${ji ? `\uFF0C\u751F\u5E74${ji.star}\u5316\u5FCC\u5165${ji.palace}\u4E3A\u8BFE\u9898` : ""}\u3002`,
    summaryPlain: `${lu ? `\u673A\u4F1A\u4E0E\u798F\u6C14\u5BB9\u6613\u4ECE${themeOf(lu.palace)}\u6765\uFF0C\u5F80\u90A3\u91CC\u4F7F\u52B2` : "\u673A\u4F1A\u4E0D\u96C6\u4E2D\u5728\u5355\u4E00\u9886\u57DF\uFF0C\u9760\u7ED3\u6784\u6162\u6162\u7D2F\u79EF"}\uFF1B${ji ? `${themeOf(ji.palace)}\u662F\u5BB9\u6613\u5361\u4F4F\u7684\u5730\u65B9\uFF0C\u591A\u7559\u4F59\u5730\u3001\u5FCC\u786C\u78B0\u786C` : "\u6CA1\u6709\u7279\u522B\u96C6\u4E2D\u7684\u8BFE\u9898\uFF0C\u987A\u52BF\u7ECF\u8425\u5373\u53EF"}\u3002`,
    points: bases.map((b) => ({
      heading: `${b.school}\u5171\u8BC6\u70B9`,
      verdict: (b.facts[0] ?? "").slice(0, 45),
      tone: "\u5E73",
      detail: (b.facts[1] ?? b.facts[0] ?? "").slice(0, 200),
      evidence: b.citations.slice(0, 2).map((c) => c.label),
      selfCheck: void 0
    })),
    cautions: ["\u4F1A\u8BCA\u4E3A\u672C\u5E94\u7528\u7684\u89C6\u89D2\u53E3\u5F84\uFF08\u4E09\u4F4D\u547D\u7406\u5E08\u5206\u522B\u4EE3\u8868\u5929\u7EAA/\u98DE\u661F/\u4E09\u5408\u770B\u76D8\u65B9\u6CD5\uFF09\uFF0C\u4E0D\u4EE3\u8868\u5404\u6D3E\u5168\u90E8\u5B66\u8BF4\uFF1B\u53EA\u8C08\u503E\u5411\u3002"],
    followUps: ["\u8BF7\u4E09\u4F4D\u8001\u5E08\u518D\u770B\u770B\u6211\u7684\u4E8B\u4E1A\u8D22\u8FD0", "\u8BF7\u4E09\u4F4D\u8001\u5E08\u4F1A\u8BCA\u6211\u7684\u611F\u60C5\u5A5A\u59FB", "\u4E09\u4F4D\u8001\u5E08\u5BF9\u6211\u4ECA\u5E74\u8FD0\u52BF\u600E\u4E48\u770B"]
  };
  let rounds = templateRounds;
  let consensus = templateConsensus;
  let mode = "template";
  let aiNote = "AI \u4F1A\u8BCA\u6682\u4E0D\u53EF\u7528\uFF0C\u672C\u8F6E\u4E3A\u56FE\u8C31\u6A21\u677F\u4F1A\u8BCA\uFF0C\u53D1\u8A00\u5F15\u7528\u4ECD\u53EF\u6838\u5BF9\u539F\u6587\u3002";
  const allCitations = dedupeCitations(bases.flatMap((b) => b.citations), 14);
  const master = buildReadingPlan({ chart, question, history: args.history, reasoning: {
    found: allCitations.length > 0,
    title: "\u547D\u7406\u5E08\u4F1A\u8BCA",
    facts: [],
    steps: [],
    conclusion: "",
    citations: allCitations,
    nodes: [],
    connections: [],
    path: [],
    ancient: { total: 0, items: [] },
    classNotes: { total: 0, items: [] }
  } });
  templateConsensus.summary = `\u4E09\u4F4D\u4F1A\u8BCA\u5171\u8BC6\uFF08\u5B9E\u9645\u770B\u76D8\u4E03\u6B65\u88C1\u51B3\uFF09\uFF1A${master.plan.arbitration.verdict}${master.plan.verdictFrame.verdict}`;
  for (const point of templateConsensus.points) point.selfCheck = planSelfCheck(master.plan);
  if (!master.plan.completeness.complete) {
    templateConsensus.cautions = [...templateConsensus.cautions, master.plan.completeness.limitation];
  }
  if (allCitations.length > 0) {
    const history = (args.history ?? []).slice(-6);
    const prompt = [
      history.length ? "\u5BF9\u8BDD\u5386\u53F2\uFF1A\n" + history.map((t) => `${t.role === "user" ? "\u7528\u6237" : "\u5206\u6790\u5E08"}\uFF1A${t.text.slice(0, 240)}`).join("\n") : "",
      `\u7528\u6237\u8BF7\u4E09\u4F4D\u547D\u7406\u5E08\u4F1A\u8BCA\u7684\u95EE\u9898\uFF1A${question}\uFF08\u5148\u5B9A\u95EE\u9898\u300C${route.label}\u300D\uFF0C\u4E3B\u95EE\u5BAB${route.mainPalace}\uFF0C\u56DB\u5BAB\uFF1A${route.palaces.join("\u3001")}\uFF1B\u4E0D\u5957\u547D\u5BAB\u7EC4\u5408\uFF09`,
      `\u547D\u76D8\u4E8B\u5B9E\uFF1A
${chartFacts(chart)}`,
      ...bases.map((b) => `${b.name}\uFF08${b.school}\uFF0C${b.title}\uFF1B${b.focus}\uFF09\uFF1A
\u4E8B\u5B9E\uFF1A
${b.facts.map((f) => `- ${f}`).join("\n")}
\u53EF\u5F15\u7528\u56FE\u8C31\u4F9D\u636E\uFF08\u53D1\u8A00 quoteLabel \u53EA\u80FD\u4ECE\u8FD9\u91CC\u7167\u6284\u6807\u7B7E\uFF09\uFF1A
` + (b.citations.map((c) => `- ${c.label}\uFF1A${c.text.slice(0, 200)}\uFF08\u6765\u6E90\uFF1A${c.source}\uFF09`).join("\n") || "- \uFF08\u65E0\uFF09")),
      "\u8BF7\u7EC4\u7EC7\u4E00\u573A\u547D\u7406\u5E08\u4F1A\u8BCA\uFF1A\u4E09\u8F6E\u53D1\u8A00\u2014\u2014\u5F00\u573A\u7ACB\u8BBA\uFF08\u6BCF\u4EBA1\u6761\uFF0C\u5148\u4E13\u4E1A\u5224\u8BED\u518D\u4E00\u53E5\u4EBA\u8BDD\uFF09\u3001\u4E92\u76F8\u8D28\u8BC1\uFF08\u6BCF\u4EBA\u70B9\u540D\u8D28\u7591\u4E0B\u4E00\u4F4D\u3001\u88AB\u8D28\u7591\u8005\u6B63\u9762\u56DE\u5E94\uFF0C\u51716\u6761\uFF0C\u8D28\u7591\u8981\u843D\u5230\u5177\u4F53\u5BAB\u4F4D\u661F\u66DC\u56DB\u5316\u3001\u56DE\u5E94\u8981\u627F\u8BA4\u5BF9\u65B9\u6709\u7406\u4E4B\u5904\u5E76\u8BF4\u660E\u5206\u6B67\u5728\u6743\u91CD\u8FD8\u662F\u65B9\u5411\uFF09\u3001\u5404\u81EA\u8868\u6001\uFF08\u6BCF\u4EBA1\u6761\uFF0C\u6536\u675F\u5230\u7528\u6237\u95EE\u9898\uFF09\u3002\u6BCF\u6761\u53D1\u8A00 quoteLabel \u5FC5\u987B\u4ECE\u8BE5\u547D\u7406\u5E08\u7684\u4F9D\u636E\u6807\u7B7E\u4E2D\u7167\u6284\u4E00\u4E2A\u3002\u6700\u540E\u7ED9\u5171\u8BC6\u7ED3\u8BBA\uFF08\u5148\u603B\u7ED3\u8BF4\u7ED3\u8BBA\uFF0C\u518D\u76F4\u767D\u8BB2\u89E3\uFF0C\u8981\u70B9\u6761\u6570\u6309\u5B9E\u9645\u60C5\u51B5\u5B9A\u3001\u4E0D\u8981\u9650\u5236\u8F93\u51FA3\u6761\uFF09\u3002" + master.promptText,
      "\u5171\u8BC6\u6BCF\u6761\u8981\u70B9\u5FC5\u987B\u56DE\u586B selfCheck \u516B\u9879\u5B8C\u6574\u6027\u81EA\u68C0\uFF08\u5BF9\u5E94\u95EE\u9898\u3001\u5BAB\u4F4D\u661F\u66DC\u652F\u6301\u3001\u56DB\u5316\u5F71\u54CD\u3001\u65F6\u95F4\u5C42\u6B21\u3001\u9650\u5236\u7EBF\u7D22\u3001\u4E09\u6D3E\u5404\u81EA\u8BC1\u636E\u6765\u6E90\u3001\u56FE\u8C31\u4F9D\u636E\u51FA\u5904\u3001\u53D6\u8C61\u73B0\u5B9E\u8D34\u5408\uFF09\uFF0C\u7B54\u4E0D\u4E0A\u660E\u8BF4\u9650\u5236\u3001\u4E0D\u786C\u65AD\u3002\u5171\u8BC6\u7ED3\u8BBA\u5FC5\u987B\u4E0E\u5B9E\u9645\u770B\u76D8\u4E03\u6B65\u88C1\u51B3\u4E00\u81F4\uFF08\u5B9A\u95EE\u9898\u3001\u5B9A\u4E3B\u95EE\u5BAB\u4E09\u65B9\u56DB\u6B63\u3001\u5BAB\u5185\u7EC4\u5408\u56DB\u5BAB\u5408\u770B\u3001\u751F\u5E74\u4E0E\u8FD0\u9650\u56DB\u5316\u5206\u5C42\u3001\u98DE\u661F\u8FFD\u6765\u53BB\u4E14\u5355\u6761\u4E0D\u76F4\u63A5\u65AD\u3001\u53E0\u5927\u9650\u6D41\u5E74\u547C\u5E94\u5177\u4F53\u51B2\u7A81\u6761\u4EF6\u5316\u3001\u7ED3\u8BBA\u8FDE\u4F9D\u636E\uFF09\uFF0C\u4E0D\u5F97\u4E09\u4F4D\u5404\u8BF4\u5404\u8BDD\u4E0D\u6536\u675F\u3002\u53EA\u7528\u7ED9\u5B9A\u4E8B\u5B9E\u4E0E\u4F9D\u636E\uFF0C\u4E0D\u865A\u6784\u661F\u66DC\u4F4D\u7F6E\u3001\u56DB\u5316\u6216\u683C\u5C40\uFF1B\u5065\u5EB7/\u6295\u8D44/\u5A5A\u5AC1\u53EA\u8C08\u503E\u5411\uFF1B\u6B63\u6587\u4E0D\u5199\u3014\u4F9D\u636En\u3015\u62EC\u53F7\uFF1B\u7B80\u4F53\u4E2D\u6587\uFF0C\u8BED\u6C14\u50CF\u4E09\u4F4D\u8001\u5E08\u5085\u56F4\u684C\u8BAE\u4E8B\uFF0C\u4E13\u4E1A\u800C\u6709\u6765\u6709\u5F80\u3002"
    ].filter(Boolean).join("\n\n");
    try {
      const out = await ctx.inference.complete(prompt, {
        schema: consultOutputSchema,
        system: "\u4F60\u662F\u4E00\u4F4D\u719F\u6089\u7D2B\u5FAE\u6597\u6570\u591A\u6D41\u6D3E\u7684\u547D\u7406\u5206\u6790\u5E08\uFF0C\u80FD\u7EC4\u7EC7\u5929\u7EAA\u4F20\u4EBA\u3001\u98DE\u661F\u9AD8\u624B\u3001\u4E09\u5408\u6D3E\u8001\u5E08\u5085\u4E09\u4F4D\u547D\u7406\u5E08\u56F4\u684C\u4F1A\u8BCA\u540C\u4E00\u95EE\u9898\uFF1A\u9010\u8F6E\u7ACB\u8BBA\u3001\u4E92\u76F8\u8D28\u8BC1\u3001\u5F15\u7528\u56FE\u8C31\u539F\u6587\uFF0C\u6700\u540E\u8FBE\u6210\u5171\u8BC6\u3002\u8A00\u7B80\u610F\u8D45\u3001\u4E13\u4E1A\u4E0E\u901A\u4FD7\u6210\u5BF9\u51FA\u73B0\u3002",
        timeout_secs: 120, deadlineAt: ctx.deadlineAt
      });
      rounds = out.rounds.map((r) => ({
        title: stripInlineCites(r.title),
        speeches: r.speeches.map((s) => {
          const base = bases.find((b) => b.name === s.master) ?? bases[0];
          return {
            master: s.master,
            text: stripInlineCites(s.text),
            replyTo: s.replyTo && s.replyTo !== s.master ? s.replyTo : null,
            quote: quoteOf(base, s.quoteLabel)
          };
        })
      }));
      consensus = {
        summary: stripInlineCites(out.consensus.summary),
        summaryPlain: stripInlineCites(out.consensus.summaryPlain).replace(/^(?:说人话|直白讲解)[:：]\s*/, ""),
        points: out.consensus.points.map((p) => ({
          heading: stripInlineCites(p.heading),
          verdict: stripInlineCites(p.verdict),
          tone: p.tone,
          detail: stripInlineCites(p.detail),
          evidence: p.evidence,
          selfCheck: p.selfCheck
        })),
        cautions: [
          ...out.consensus.cautions.map(stripInlineCites),
          ...master.plan.completeness.complete ? [] : [master.plan.completeness.limitation]
        ],
        followUps: out.consensus.followUps
      };
      mode = "ai";
      aiNote = null;
    } catch {
    }
  }
  const reasoning = {
    found: allCitations.length > 0,
    title: "\u547D\u7406\u5E08\u4F1A\u8BCA",
    facts: bases.flatMap((b) => b.facts.map((f) => `${b.name}\uFF08${b.school}\uFF09\uFF1A${f}`)).slice(0, 14),
    steps: [
      `\u5B9E\u9645\u770B\u76D8\u4E03\u6B65\uFF1A\u5B9A\u95EE\u9898\u300C${master.plan.topicLabel}\u300D\u2192\u5B9A\u4E3B\u95EE\u5BAB${master.plan.mainPalace}\u4E09\u65B9\u56DB\u6B63\u2192\u5BAB\u5185\u7EC4\u5408\xB7\u56DB\u5BAB\u5408\u770B\u2192\u751F\u5E74\u4E0E\u8FD0\u9650\u56DB\u5316\u2192\u98DE\u661F\u6765\u8DEF\u53BB\u5411\u2192\u53E0\u5927\u9650\u6D41\u5E74${master.plan.limitYearRelation.relation}\u2192\u7ED3\u8BBA\u8FDE\u4F9D\u636E`,
      `\u4F1A\u8BCA\u8DEF\u7531\uFF1A\u95EE\u9898\u300C${question.slice(0, 30)}\u300D\u4E3B\u95EE\u5BAB${route.mainPalace}\u3001\u56DB\u5BAB ${route.palaces.join("\u3001")}\uFF1B\u4E09\u4F4D\u547D\u7406\u5E08\u5206\u5DE5\u2014\u2014\u5929\u7EAA\u4F20\u4EBA\uFF08\u4E3B\u95EE\u5BAB+\u80CC\u666F\u6821\u51C6\uFF09\uFF0F\u98DE\u661F\u9AD8\u624B\uFF08\u56DB\u5316\u5C42\u7EA7+\u98DE\u5316\u6765\u53BB\uFF09\uFF0F\u4E09\u5408\u6D3E\u8001\u5E08\u5085\uFF08\u5BAB\u5185\u7EC4\u5408+\u56DB\u5BAB\u4F1A\u7167\uFF09`,
      "\u4E09\u8F6E\u53D1\u8A00\uFF1A\u5F00\u573A\u7ACB\u8BBA \u2192 \u4E92\u76F8\u8D28\u8BC1\uFF08\u70B9\u540D\u8FFD\u95EE+\u56DE\u5E94\uFF09\u2192 \u5404\u81EA\u8868\u6001 \u2192 \u5171\u8BC6\u7ED3\u8BBA\uFF1B\u6BCF\u6761\u53D1\u8A00\u5F15\u7528\u4E00\u6761\u56FE\u8C31\u539F\u6587\uFF0C\u670D\u52A1\u7AEF\u6309\u6807\u7B7E\u6302\u56DE\u51FA\u5904",
      `\u56FE\u8C31\u4F9D\u636E\uFF1A\u5929\u7EAA ${bases[0].citations.length} \u6761\u3001\u98DE\u661F ${bases[1].citations.length} \u6761\u3001\u4E09\u5408 ${bases[2].citations.length} \u6761`,
      mode === "ai" ? "AI \u7EC4\u7EC7\u4F1A\u8BCA\u6210\u6587 + \u5171\u8BC6\u4E09\u5C42\u7ED3\u8BBA" : "AI \u4E0D\u53EF\u7528\uFF0C\u5DF2\u56DE\u9000\u56FE\u8C31\u6A21\u677F\u4F1A\u8BCA"
    ],
    conclusion: `\u4F1A\u8BCA\u5171\u8BC6\uFF1A${consensus.summary}
\u8BF4\u4EBA\u8BDD\uFF1A${consensus.summaryPlain}`,
    citations: allCitations,
    nodes: [],
    connections: [],
    path: [],
    ancient: { total: 0, items: [] },
    classNotes: { total: 0, items: [] },
    mode,
    modelSource: mode === "ai" ? (ctx.inference?.lastSource ?? "unknown-ai") : "template",
    plan: master.plan,
    brain: null,
    aiNote,
    summary: consensus.summary,
    summaryPlain: consensus.summaryPlain,
    sections: consensus.points.map((p) => ({
      heading: p.heading,
      verdict: p.verdict,
      tone: p.tone,
      body: p.detail,
      evidence: p.evidence,
      selfCheck: p.selfCheck ?? planSelfCheck(master.plan)
    })),
    cautions: consensus.cautions,
    followUps: consensus.followUps
  };
  return {
    question,
    masters: bases.map((b) => ({
      name: b.name,
      school: b.school,
      title: b.title,
      focus: b.focus,
      palaces: b.palaces,
      citations: b.citations
    })),
    rounds,
    consensus,
    reasoning
  };
}
const KNOWN_STARS = [
  "\u7D2B\u5FAE",
  "\u5929\u673A",
  "\u592A\u9633",
  "\u6B66\u66F2",
  "\u5929\u540C",
  "\u5EC9\u8D1E",
  "\u5929\u5E9C",
  "\u592A\u9634",
  "\u8D2A\u72FC",
  "\u5DE8\u95E8",
  "\u5929\u76F8",
  "\u5929\u6881",
  "\u4E03\u6740",
  "\u7834\u519B",
  "\u5DE6\u8F85",
  "\u53F3\u5F3C",
  "\u6587\u660C",
  "\u6587\u66F2",
  "\u5929\u9B41",
  "\u5929\u94BA",
  "\u7984\u5B58",
  "\u5929\u9A6C",
  "\u64CE\u7F8A",
  "\u9640\u7F57",
  "\u706B\u661F",
  "\u94C3\u661F",
  "\u5730\u7A7A",
  "\u5730\u52AB"
];
const STAR_ALIAS = {
  "\u673A\u6708\u540C\u6881": "\u5929\u673A\u592A\u9634\u5929\u540C\u5929\u6881",
  "\u6740\u7834\u72FC": "\u4E03\u6740\u7834\u519B\u8D2A\u72FC",
  "\u8F85\u5F3C": "\u5DE6\u8F85\u53F3\u5F3C",
  "\u660C\u66F2": "\u6587\u660C\u6587\u66F2",
  "\u9B41\u94BA": "\u5929\u9B41\u5929\u94BA",
  "\u7F8A\u9640": "\u64CE\u7F8A\u9640\u7F57",
  "\u7A7A\u52AB": "\u5730\u7A7A\u5730\u52AB",
  "\u5E9C\u76F8": "\u5929\u5E9C\u5929\u76F8",
  "\u7D2B\u5E9C": "\u7D2B\u5FAE\u5929\u5E9C",
  "\u65E5\u6708": "\u592A\u9633\u592A\u9634",
  "\u7984\u9A6C": "\u7984\u5B58\u5929\u9A6C",
  "\u6B66\u8D2A": "\u6B66\u66F2\u8D2A\u72FC",
  "\u5DE8\u65E5": "\u5DE8\u95E8\u592A\u9633",
  "\u706B\u8D2A": "\u8D2A\u72FC\u706B\u661F",
  "\u94C3\u8D2A": "\u8D2A\u72FC\u94C3\u661F"
};
async function patternAtlas(ctx, args, enhance) {
  const chart = castChart(args);
  const stars = starIndex(chart);
  const mingTrine = ["\u547D\u5BAB", ...trinePalaces(chart, "\u547D\u5BAB")];
  const jiSihua = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC");
  const cards = [];
  for (const pattern of chart.patterns) {
    const explained = await explainNode(ctx, pattern.name);
    const nodeDesc = explained.found ? explained.node.desc : "";
    let expanded = `${pattern.name} ${pattern.desc} ${nodeDesc}`;
    for (const [alias, full] of Object.entries(STAR_ALIAS))
      if (expanded.includes(alias)) expanded += full;
    const conditions = [];
    const seenCond = /* @__PURE__ */ new Set();
    const pushCond = (c) => {
      const key = `${c.label}|${c.palace}`;
      if (!seenCond.has(key) && conditions.length < 8) {
        seenCond.add(key);
        conditions.push(c);
      }
    };
    if (pattern.name === "\u7A7A\u5BAB\u501F\u661F") {
      const opp = oppositePalace(chart, "\u547D\u5BAB");
      pushCond({
        label: `\u547D\u5BAB\u65E0\u4E3B\u661F\uFF0C\u501F\u5BF9\u5BAB${opp}`,
        palace: "\u547D\u5BAB",
        star: "",
        detail: `\u501F${majorStarsOf(chart, "\u547D\u5BAB").stars.join("\u3001") || "\u5BF9\u5BAB\u661F\u66DC"}\u8BBA\u547D\uFF0C\u6027\u683C\u5F39\u6027\u5927\u3001\u6613\u53D7\u73AF\u5883\u4E0E\u5BF9\u5BAB\u9886\u57DF\u5F71\u54CD`,
        status: "\u6210\u7ACB"
      });
    }
    for (const star of KNOWN_STARS) {
      if (!expanded.includes(star)) continue;
      const info = stars.get(star);
      if (!info) continue;
      const where = info.palace === "\u547D\u5BAB" ? "\u5750\u547D\u5BAB" : mingTrine.includes(info.palace) ? "\u5165\u547D\u5BAB\u4E09\u65B9\u56DB\u6B63\u4F1A\u7167" : `\u5728${info.palace}\uFF08${themeOf(info.palace)}\uFF09`;
      pushCond({
        label: `${star}\u5728${info.palace}`,
        palace: info.palace,
        star,
        detail: `${star}${info.brightness ? `\uFF08${info.brightness}\uFF09` : ""}${info.mutagen ? `\u5316${info.mutagen}` : ""}${where}` + (info.brightness === "\u9677" ? "\uFF0C\u843D\u9677\u529B\u91CF\u6253\u6298\uFF0C\u6210\u683C\u9700\u6253\u6298\u770B" : ""),
        status: info.brightness === "\u9677" || info.brightness === "\u4E0D" ? "\u7559\u610F" : "\u6210\u7ACB"
      });
    }
    for (const s of chart.sihua) {
      if (expanded.includes(s.mutagen) || pattern.name.includes(s.mutagen.slice(1))) {
        pushCond({
          label: `${s.star}${s.mutagen}\u5165${s.palace}`,
          palace: s.palace,
          star: s.star,
          detail: `${s.mutagen}\u843D${s.palace}\uFF08${themeOf(s.palace)}\uFF09\uFF0C${mingTrine.includes(s.palace) ? "\u6B63\u5728\u547D\u5BAB\u4E09\u65B9\u56DB\u6B63\u5185\u52A0\u6301\u6210\u683C" : "\u4E0D\u5728\u547D\u5BAB\u4E09\u65B9\uFF0C\u52A0\u6301\u8F83\u95F4\u63A5"}`,
          status: "\u6210\u7ACB"
        });
      }
    }
    if (!conditions.length) {
      const ming = majorStarsOf(chart, "\u547D\u5BAB");
      pushCond({
        label: `\u547D\u5BAB\u4E3B\u661F${ming.stars.join("\u3001") || "\u65E0\uFF08\u501F\u5BF9\u5BAB\uFF09"}`,
        palace: "\u547D\u5BAB",
        star: ming.stars[0] ?? "",
        detail: "\u683C\u5C40\u8BF4\u660E\u672A\u5B9A\u4F4D\u5230\u5177\u4F53\u661F\u66DC\u6761\u4EF6\uFF0C\u4EE5\u547D\u5BAB\u7ED3\u6784\u8BBA\uFF1B\u8D44\u6599\u4E0D\u8DB3\u4E4B\u5904\u660E\u793A\uFF0C\u4E0D\u786C\u51D1\u6761\u4EF6",
        status: "\u7559\u610F"
      });
    }
    const conditionStars = new Set(conditions.map((c) => c.star).filter(Boolean));
    const conditionPalaces = [...new Set(conditions.map((c) => c.palace))];
    const breaks = [];
    const seenBreak = /* @__PURE__ */ new Set();
    const pushBreak = (b) => {
      if (!seenBreak.has(b.label) && breaks.length < 6) {
        seenBreak.add(b.label);
        breaks.push(b);
      }
    };
    for (const palaceName of [.../* @__PURE__ */ new Set([...conditionPalaces, "\u547D\u5BAB"])]) {
      const p = palaceOf(chart, palaceName);
      if (!p) continue;
      for (const s of [...p.majorStars, ...p.minorStars]) {
        if (SHA_STARS.includes(s.name) && !conditionStars.has(s.name)) {
          pushBreak({
            label: `${s.name}\u5728${palaceName}`,
            palace: palaceName,
            star: s.name,
            detail: `\u715E\u661F${s.name}\u540C\u5BAB${palaceName}\uFF0C\u5BF9\u6210\u683C\u6709\u51B2\u7834\u51CF\u635F\uFF0C\u8BE5\u9886\u57DF\u6613\u6709\u6CE2\u6298\uFF08\u4F20\u7EDF\u8BFB\u6CD5\uFF0C\u53EA\u8C08\u503E\u5411\uFF09`,
            severity: palaceName === "\u547D\u5BAB" ? "\u9AD8" : "\u4E2D"
          });
        }
      }
      if (jiSihua && jiSihua.palace === palaceName && pattern.name !== "\u7F8A\u9640\u5939\u5FCC") {
        pushBreak({
          label: `${jiSihua.star}\u5316\u5FCC\u5165${palaceName}`,
          palace: palaceName,
          star: jiSihua.star,
          detail: `\u751F\u5E74\u5316\u5FCC\u6B63\u843D\u6210\u683C\u76F8\u5173\u5BAB${palaceName}\uFF0C\u8BFE\u9898\u4E0E\u683C\u5C40\u540C\u5BAB\uFF0C\u6210\u683C\u529B\u91CF\u88AB\u7275\u5236\u3001\u8BE5\u9886\u57DF\u591A\u64CD\u5FC3`,
          severity: "\u9AD8"
        });
      }
    }
    if (jiSihua && oppositePalace(chart, jiSihua.palace) === "\u547D\u5BAB") {
      pushBreak({
        label: `${jiSihua.star}\u5316\u5FCC\u5728${jiSihua.palace}\u51B2\u547D\u5BAB`,
        palace: jiSihua.palace,
        star: jiSihua.star,
        detail: "\u5316\u5FCC\u51B2\u547D\uFF0C\u683C\u5C40\u518D\u597D\u4E5F\u8981\u9632\u8BE5\u9886\u57DF\u53CD\u566C\u81EA\u8EAB\u72B6\u6001\uFF0C\u91CD\u5927\u51B3\u5B9A\u7559\u4F59\u5730",
        severity: "\u4E2D"
      });
    }
    for (const c of conditions) {
      if (c.status === "\u7559\u610F" && c.star) {
        pushBreak({
          label: `${c.star}\u843D\u9677\uFF08${c.palace}\uFF09`,
          palace: c.palace,
          star: c.star,
          detail: `\u6210\u683C\u661F\u66DC${c.star}\u4EAE\u5EA6\u843D\u9677\uFF0C\u529B\u91CF\u6253\u6298\uFF0C\u683C\u5C40\u5B9C\u6253\u6298\u770B\u3001\u9760\u540E\u5929\u8FD0\u9650\u8865\u5F3A`,
          severity: "\u4F4E"
        });
      }
    }
    const shaInTrine = mingTrine.flatMap((name) => (palaceOf(chart, name)?.minorStars ?? []).filter((s) => SHA_STARS.includes(s.name)).map((s) => ({ palace: name, star: s.name })));
    if (shaInTrine.length >= 2) {
      pushBreak({
        label: `\u547D\u5BAB\u4E09\u65B9\u715E\u661F${shaInTrine.length}\u9897`,
        palace: shaInTrine[0].palace,
        star: shaInTrine[0].star,
        detail: `\u4E09\u65B9\u56DB\u6B63\u89C1${shaInTrine.map((x) => `${x.star}\u5728${x.palace}`).join("\u3001")}\uFF0C\u4F1A\u7167\u5E26\u715E\uFF0C\u6210\u683C\u9700\u9632\u51B2\u7834`,
        severity: "\u4E2D"
      });
    }
    let ancient = [];
    if (explained.found) {
      ancient = explained.connections.filter((c) => c.type === "ancient_text").slice(0, 4).map((c) => ({ label: c.label, text: c.desc, source: c.source, license: c.license }));
    }
    if (!ancient.length) {
      const kw = await queryByKeyword(ctx, pattern.name, 12);
      ancient = kw.filter((n) => n.type === "ancient_text" || n.type === "duanyu").slice(0, 3).map((n) => ({ label: n.label, text: n.desc, source: n.source, license: n.license }));
    }
    const patternCite = explained.found ? { label: explained.node.label, text: explained.node.desc, source: explained.node.source, license: explained.node.license } : await citeNode(ctx, pattern.name);
    const established = conditions.filter((c) => c.status === "\u6210\u7ACB").length;
    const breakPenalty = breaks.reduce((a, b) => a + (b.severity === "\u9AD8" ? 10 : b.severity === "\u4E2D" ? 6 : 3), 0);
    const score = clampScore(52 + established * 7 - breakPenalty);
    cards.push({
      name: pattern.name,
      desc: pattern.desc,
      note: pattern.note,
      graphDesc: nodeDesc,
      score,
      level: score >= 72 ? "\u6210\u683C\u8F83\u5F3A" : score >= 55 ? "\u6210\u683C\u4E2D\u7B49" : "\u6210\u683C\u504F\u5F31\xB7\u6253\u6298\u770B",
      conditions,
      breakPoints: breaks,
      ancient,
      ancientNote: ancient.length ? "" : "\u56FE\u8C31\u4E2D\u6682\u65E0\u8BE5\u683C\u5C40\u7684\u53E4\u7C4D\u539F\u6587\u6302\u8F7D\uFF0C\u4EE5\u683C\u5C40\u8282\u70B9\u91CA\u4E49\u4E0E\u6210\u683C\u6761\u4EF6\u4E3A\u51C6\uFF0C\u4E0D\u7F16\u9020\u51FA\u5904\u3002",
      citations: dedupeCitations([patternCite, ...ancient], 6),
      palaces: [.../* @__PURE__ */ new Set([...conditionPalaces, ...breaks.map((b) => b.palace)])]
    });
  }
  const citations = dedupeCitations(cards.flatMap((c) => c.citations), 14);
  const facts = cards.length ? cards.map((c) => `\u683C\u5C40\u300C${c.name}\u300D\u6210\u683C\u5F3A\u5EA6\u53C2\u8003\u5206 ${c.score}\uFF08${c.level}\uFF09\uFF1A\u6761\u4EF6 ${c.conditions.map((x) => x.label).join("\u3001")}\uFF1B\u7834\u683C\u70B9 ${c.breakPoints.length ? c.breakPoints.map((x) => x.label).join("\u3001") : "\u672A\u89C1\u660E\u663E\u7834\u683C\u70B9"}\uFF1B\u53E4\u7C4D\u51FA\u5904 ${c.ancient.length} \u6BB5\u3002`) : ["\u672C\u76D8\u672A\u547D\u4E2D\u5DF2\u6536\u5F55\u683C\u5C40\uFF0828 \u6761\u53EF\u6267\u884C\u5224\u5B9A\uFF09\uFF0C\u4EE5\u547D\u5BAB\u4E09\u65B9\u56DB\u6B63\u4E0E\u751F\u5E74\u56DB\u5316\u8BBA\u7ED3\u6784\uFF0C\u4E0D\u786C\u51D1\u683C\u5C40\u3002"];
  const reasoning = {
    found: citations.length > 0 || cards.length === 0,
    title: "\u683C\u5C40\u6D3B\u4F53\u56FE\u9274",
    facts,
    steps: [
      "\u56FE\u9274\u8DEF\u7531\uFF1A\u547D\u4E2D\u683C\u5C40\u9010\u5F20\u751F\u6210\u5361\u724C\uFF0C\u6210\u683C\u6761\u4EF6\u6309\u683C\u5C40\u8BF4\u660E+\u56FE\u8C31\u683C\u5C40\u8282\u70B9\u91CA\u4E49\u5B9A\u4F4D\u661F\u66DC\u843D\u5BAB/\u4EAE\u5EA6/\u56DB\u5316",
      "\u7834\u683C\u70B9\u89C4\u5219\uFF1A\u6761\u4EF6\u5BAB\u4E0E\u547D\u5BAB\u7684\u715E\u661F\uFF08\u64CE\u7F8A\u9640\u7F57\u706B\u94C3\u7A7A\u52AB\uFF0C\u683C\u5C40\u672C\u8EAB\u6240\u9700\u661F\u9664\u5916\uFF09\u3001\u751F\u5E74\u5316\u5FCC\u5165\u6761\u4EF6\u5BAB/\u51B2\u547D\u3001\u6210\u683C\u661F\u843D\u9677\u3001\u547D\u5BAB\u4E09\u65B9\u715E\u661F\u22652",
      "\u6210\u683C\u5F3A\u5EA6\u53C2\u8003\u5206 = 52 + \u6210\u7ACB\u6761\u4EF6\xD77 \u2212 \u7834\u683C\u70B9\uFF08\u9AD810/\u4E2D6/\u4F4E3\uFF09\uFF0C\u94B3\u5236 5\u201395\uFF1B\u53C2\u8003\u5206\u975E\u65AD\u8A00",
      `\u53E4\u7C4D\u51FA\u5904\u6765\u81EA\u56FE\u8C31\u683C\u5C40\u8282\u70B9\u7684\u53E4\u7C4D\u539F\u6587\u8FB9\uFF08\u5171 ${cards.reduce((a, c) => a + c.ancient.length, 0)} \u6BB5\uFF09\uFF0C\u67E5\u4E0D\u5230\u7684\u683C\u5C40\u660E\u793A\u65E0\u6302\u8F7D`
    ],
    conclusion: cards.length ? cards.map((c) => `\u300C${c.name}\u683C\u300D${c.desc}\u3002\u6210\u683C\u5F3A\u5EA6\u53C2\u8003\u5206 ${c.score}\uFF08${c.level}\uFF09\uFF0C` + (c.breakPoints.length ? `\u7834\u683C\u70B9\u5728${c.breakPoints.map((b) => b.label).join("\u3001")}\uFF0C\u6210\u683C\u5B9C\u6253\u6298\u770B\u3001\u8BE5\u9886\u57DF\u591A\u7559\u4F59\u5730\u3002` : "\u672A\u89C1\u660E\u663E\u7834\u683C\u70B9\uFF0C\u683C\u5C40\u529B\u91CF\u8F83\u5B8C\u6574\u3002")).join("\n\n") : "\u672C\u76D8\u672A\u547D\u4E2D\u5DF2\u6536\u5F55\u683C\u5C40\uFF0C\u4E0D\u4EE3\u8868\u547D\u76D8\u5F31\u2014\u2014\u4EE5\u4E09\u65B9\u56DB\u6B63\u4F1A\u7167\u4E0E\u56DB\u5316\u843D\u70B9\u8BBA\u7ED3\u6784\u5373\u53EF\uFF0C\u56FE\u9274\u65E0\u5361\u53EF\u53D1\uFF0C\u660E\u793A\u4E0D\u786C\u51D1\u3002",
    citations,
    nodes: [],
    connections: [],
    path: [],
    ancient: { total: cards.reduce((a, c) => a + c.ancient.length, 0), items: dedupeCitations(cards.flatMap((c) => c.ancient), 6) },
    classNotes: { total: 0, items: [] }
  };
  const aiReasoning = cards.length ? await enhance(
    reasoning,
    "\u5E2E\u6211\u89E3\u8BFB\u683C\u5C40\u6D3B\u4F53\u56FE\u9274\uFF1A\u9010\u4E2A\u683C\u5C40\u8BB2\u6210\u683C\u6761\u4EF6\u5728\u76D8\u4E0A\u5982\u4F55\u6210\u7ACB\u3001\u7834\u683C\u70B9\u5728\u54EA\u91CC\u3001\u53E4\u7C4D\u600E\u4E48\u8BF4\uFF0C\u4E13\u4E1A\u5224\u8BED+\u8BF4\u4EBA\u8BDD\uFF0C\u53EA\u8C08\u503E\u5411"
  ) : { ...reasoning, mode: "template", brain: null, aiNote: null, summary: "", summaryPlain: "", sections: [], cautions: [], followUps: [] };
  return {
    patterns: cards,
    note: cards.length ? "" : "\u672A\u547D\u4E2D\u5DF2\u6536\u5F55\u683C\u5C40\uFF0C\u56FE\u9274\u65E0\u5361\uFF1B\u4EE5\u4E09\u65B9\u56DB\u6B63\u4E0E\u56DB\u5316\u8BBA\u7ED3\u6784\u3002",
    reasoning: aiReasoning
  };
}
async function sihuaChain(ctx, args, enhance) {
  const chart = castChart(args);
  const stars = starIndex(chart);
  const natalJi = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC");
  const star = args.star && stars.has(args.star) ? args.star : natalJi?.star ?? "\u5929\u673A";
  const info = stars.get(star);
  const palace = info.palace;
  const opposite = oppositePalace(chart, palace);
  const trines = trinePalaces(chart, palace);
  const input = { date: args.date, time: args.time, gender: args.gender, city: args.city };
  const base = args.today ? /* @__PURE__ */ new Date(`${args.today}T12:00:00`) : /* @__PURE__ */ new Date();
  const period = periodFortune(input, fmtDate(base));
  const timeline = fortuneTimeline(input);
  const incoming = [];
  const natal = chart.sihua.find((s) => s.star === star);
  if (natal) {
    incoming.push({
      kind: "\u751F\u5E74\u56DB\u5316",
      fromPalace: palace,
      stem: chart.chineseDate.slice(0, 1),
      mutagen: natal.mutagen.slice(1),
      label: `\u751F\u5E74${star}${natal.mutagen}\u5165${palace}`,
      detail: `\u5148\u5929\u80FD\u91CF\uFF1A${themeOf(palace)}${natal.mutagen === "\u5316\u5FCC" ? "\u662F\u5148\u5929\u8BFE\u9898\u6240\u5728" : natal.mutagen === "\u5316\u7984" ? "\u5F97\u798F\u7984\u673A\u4F1A" : natal.mutagen === "\u5316\u6743" ? "\u638C\u63A7\u529B\u5F3A" : "\u5F97\u540D\u58F0\u8D35\u4EBA"}\uFF0C\u7EC8\u8EAB\u76F8\u968F\u3001\u968F\u8FD0\u9650\u5F3A\u5F31\u8D77\u4F0F`
    });
  }
  for (const p of chart.palaces) {
    for (const f of flyingMutagen(chart, p.name)) {
      if (f.star !== star) continue;
      incoming.push({
        kind: f.fromPalace === palace ? "\u81EA\u5316" : "\u5BAB\u5E72\u98DE\u5316",
        fromPalace: f.fromPalace,
        stem: f.stem,
        mutagen: f.mutagen,
        label: f.fromPalace === palace ? `${palace}\u5BAB\u5E72${f.stem}\u81EA\u5316${f.mutagen}\uFF08${star}\uFF09` : `${f.fromPalace}\u5BAB\u5E72${f.stem}\u98DE${star}\u5316${f.mutagen}\u5165${palace}`,
        detail: f.fromPalace === palace ? `\u81EA\u5316\uFF1A${themeOf(palace)}\u7684\u80FD\u91CF\u81EA\u751F\u81EA\u6CC4\uFF0C${f.mutagen === "\u5FCC" ? "\u5BB9\u6613\u81EA\u6211\u6D88\u8017\u3001\u60F3\u4E0D\u5F00" : "\u4E0D\u5F85\u5916\u6C42\u3001\u81EA\u7ED9\u81EA\u8DB3"}` : `${themeOf(f.fromPalace)}\u7684\u80FD\u91CF\u6D41\u5411${themeOf(palace)}\uFF0C${f.mutagen === "\u5FCC" ? "\u8BE5\u9886\u57DF\u7684\u4E8B\u5BB9\u6613\u7275\u52A8\u6B64\u5BAB\u8BFE\u9898" : f.mutagen === "\u7984" ? "\u8BE5\u9886\u57DF\u5BB9\u6613\u7ED9\u6B64\u5BAB\u5E26\u6765\u673A\u4F1A" : "\u4E24\u9886\u57DF\u4E92\u76F8\u5F15\u52A8"}`
      });
    }
  }
  const layerDefs = [
    ["\u5927\u9650", period.decadal],
    ["\u6D41\u5E74", period.yearly],
    ["\u6D41\u6708", period.monthly]
  ];
  for (const [layerName, layer] of layerDefs) {
    const hit = layer?.mutagen.find((m) => m.star === star);
    if (hit) {
      incoming.push({
        kind: `${layerName}\u5F15\u52A8`,
        fromPalace: palace,
        stem: layer.stemBranch.slice(0, 1),
        mutagen: hit.mutagen,
        label: `${layerName}${layer.stemBranch} ${star}\u5316${hit.mutagen}\u5165${palace}`,
        detail: `\u5F53\u524D${layerName}\u6B63\u5F15\u52A8\u8FD9\u9897\u661F${natal ? "\uFF0C\u4E0E\u751F\u5E74\u56DB\u5316\u540C\u661F\u53E0\u52A0\u3001\u65E7\u8BFE\u9898/\u65E7\u673A\u4F1A\u88AB\u518D\u6B21\u70B9\u4EAE" : ""}\uFF0C\u8FD9\u6BB5\u65F6\u95F4${themeOf(palace)}\u4F53\u611F\u6700\u660E\u663E`
      });
    }
  }
  const outgoing = flyingMutagen(chart, palace).map((f) => ({
    fromPalace: f.fromPalace,
    stem: f.stem,
    star: f.star,
    mutagen: f.mutagen,
    toPalace: f.toPalace,
    kind: f.toPalace === palace ? "\u81EA\u5316" : f.toPalace === opposite ? "\u51B2\u5BAB" : "\u5316\u5165",
    label: `${palace}\u5BAB\u5E72${f.stem}\u98DE${f.star}\u5316${f.mutagen}\u5165${f.toPalace}`
  }));
  const currentYear = base.getFullYear();
  const yingqiYears = [];
  for (let year = currentYear; year <= currentYear + 11; year++) {
    const p = periodFortune(input, `${year}-06-15`);
    const hit = p.yearly?.mutagen.find((m) => m.star === star);
    if (hit) {
      yingqiYears.push({
        year,
        stemBranch: p.yearly.stemBranch,
        mutagen: hit.mutagen,
        note: `${year}\u5E74${star}\u5316${hit.mutagen}\u5165${palace}\uFF08${themeOf(palace)}\uFF09${hit.mutagen === "\u5FCC" ? "\uFF0C\u8BFE\u9898\u88AB\u5F15\u52A8\u3001\u5B9C\u7559\u4F59\u5730" : hit.mutagen === "\u7984" ? "\uFF0C\u673A\u4F1A\u7A97\u53E3\u3001\u5B9C\u4E3B\u52A8\u63A8\u8FDB" : "\uFF0C\u8BE5\u9886\u57DF\u88AB\u70B9\u4EAE"}`
      });
    }
  }
  const yingqiDecades = timeline.decades.filter((d) => d.endYear >= currentYear && d.mutagen.includes(star)).map((d) => {
    const idx = d.mutagen.indexOf(star);
    return {
      palace: d.palace,
      range: d.range,
      startYear: d.startYear,
      endYear: d.endYear,
      mutagen: MUTAGEN_SEQ[idx] ?? "",
      note: `${d.range[0]}\u2013${d.range[1]}\u5C81\u884C${d.palace}\u5927\u9650\uFF08${d.startYear}\u2013${d.endYear}\u5E74\uFF09\uFF0C\u5927\u9650${star}\u5316${MUTAGEN_SEQ[idx] ?? ""}\u5165${palace}\uFF0C\u5341\u5E74\u80CC\u666F\u5F15\u52A8${themeOf(palace)}`
    };
  });
  const steps = [
    {
      title: "\u8C01\u751F\u5B83 \xB7 \u80FD\u91CF\u6E90\u5934",
      detail: incoming.length ? incoming.map((x) => x.label).join("\uFF1B") + "\u3002" + (natal ? "\u751F\u5E74\u56DB\u5316\u662F\u5148\u5929\u6E90\u5934\uFF0C\u5BAB\u5E72\u98DE\u5316\u662F\u540E\u5929\u6D41\u5411\uFF0C\u8FD0\u9650\u5F15\u52A8\u51B3\u5B9A\u4F55\u65F6\u4F53\u611F\u6700\u5F3A\u3002" : "\u8FD9\u9897\u661F\u65E0\u751F\u5E74\u56DB\u5316\uFF0C\u9760\u5BAB\u5E72\u98DE\u5316\u4E0E\u8FD0\u9650\u5F15\u52A8\u65F6\u624D\u88AB\u70B9\u4EAE\u3002") : `\u6CA1\u6709\u5BAB\u5E72\u98DE\u5316\u5165${star}\u3001\u4E5F\u65E0\u751F\u5E74\u56DB\u5316\uFF0C\u8FD9\u9897\u661F\u504F\u9759\u6001\uFF0C\u9760\u4E09\u65B9\u4F1A\u7167\u4E0E\u8FD0\u9650\u6D41\u5E74\u5076\u5C14\u5F15\u52A8\u3002`,
      palaces: [.../* @__PURE__ */ new Set([palace, ...incoming.map((x) => x.fromPalace)])].slice(0, 6),
      stars: [star]
    },
    {
      title: `\u5B83\u843D\u54EA\u5BAB \xB7 ${starLabel(chart, star)}`,
      detail: `${star}\u843D${palace}\uFF08${themeOf(palace)}\uFF09${info.brightness ? `\uFF0C\u4EAE\u5EA6${info.brightness}` : ""}${natal ? `\uFF0C\u751F\u5E74${natal.mutagen}` : ""}\u3002\u540C\u5BAB\u661F\u66DC\uFF1A${(palaceOf(chart, palace)?.majorStars ?? []).map((s) => s.name).join("\u3001") || "\u65E0\u4E3B\u661F"}${(palaceOf(chart, palace)?.minorStars ?? []).length ? `\uFF1B\u8F85\u715E ${(palaceOf(chart, palace)?.minorStars ?? []).map((s) => s.name).join("\u3001")}` : ""}\u3002`,
      palaces: [palace],
      stars: [star, ...(palaceOf(chart, palace)?.majorStars ?? []).map((s) => s.name)]
    },
    {
      title: `\u5B83\u51B2\u8C01\u7167\u8C01 \xB7 \u5BF9\u5BAB${opposite}`,
      detail: `${palace}\u4E0E\u5BF9\u5BAB${opposite}\uFF08${themeOf(opposite)}\uFF09\u4E92\u4E3A\u51B2\u7167\uFF1A${star}\u7684\u80FD\u91CF${natal?.mutagen === "\u5316\u5FCC" ? `\u5316\u5FCC\u51B2${opposite}\uFF0C${themeOf(opposite)}\u6613\u88AB\u7275\u52A8` : `\u7167${opposite}\uFF0C${themeOf(palace)}\u4E0E${themeOf(opposite)}\u4E92\u76F8\u5F71\u54CD`}\u3002\u770B\u4E00\u5BAB\u5FC5\u770B\u5BF9\u5BAB\uFF0C\u8FD9\u662F\u56E0\u679C\u94FE\u7684\u5173\u952E\u4E00\u8DF3\u3002`,
      palaces: [palace, opposite].filter(Boolean),
      stars: [star]
    },
    {
      title: "\u4E09\u65B9\u4F1A\u7167 \xB7 \u80FD\u91CF\u6269\u6563",
      detail: `${palace}\u4E09\u65B9\u56DB\u6B63\u4F1A\u7167${trines.join("\u3001")}\uFF08${trines.map((t) => themeOf(t)).join("\u3001")}\uFF09\uFF0C${star}\u7684\u5409\u51F6\u4F1A\u6269\u6563\u5230\u8FD9\u4E09\u5BAB\uFF1B\u53CD\u8FC7\u6765\u4E09\u5BAB\u7684\u56DB\u5316\u98DE\u5316\u4E5F\u4F1A\u56DE\u7167${palace}\u3002`,
      palaces: [palace, ...trines],
      stars: [star]
    },
    {
      title: "\u5E94\u671F\u5E74\u4EFD \xB7 \u4F55\u65F6\u518D\u5F15\u52A8",
      detail: (yingqiYears.length ? `\u672A\u6765\u6D41\u5E74\u5F15\u52A8\uFF1A${yingqiYears.map((y) => `${y.year}\u5E74\u5316${y.mutagen}`).join("\u3001")}\u3002` : "\u672A\u6765 12 \u5E74\u6D41\u5E74\u672A\u76F4\u63A5\u5F15\u52A8\u8FD9\u9897\u661F\uFF0C\u4F53\u611F\u4EE5\u5927\u9650\u80CC\u666F\u4E0E\u5BAB\u5E72\u98DE\u5316\u4E3A\u4E3B\u3002") + (yingqiDecades.length ? `\u5927\u9650\u80CC\u666F\uFF1A${yingqiDecades.map((d) => `${d.startYear}\u2013${d.endYear}\u5E74\u5316${d.mutagen}`).join("\u3001")}\u3002` : ""),
      palaces: [palace, opposite].filter(Boolean),
      stars: [star]
    }
  ];
  const citations = dedupeCitations([ // 图谱引用失败隔离：单条失败只丢该依据，不整卡报错
    await citeNode(ctx, `${star}\u5728${palace}`).catch(() => null),
    natal ? await citeNode(ctx, `${natal.mutagen}\u5165${palace}`, `\u751F\u5E74${star}${natal.mutagen}\u5165${palace}`).catch(() => null) : null,
    await citeNode(ctx, star).catch(() => null),
    await citeNode(ctx, palace).catch(() => null),
    ...await Promise.all(incoming.filter((x) => x.kind === "\u5BAB\u5E72\u98DE\u5316").slice(0, 3).map((x) => citeNode(ctx, `\u5316${x.mutagen}\u5165${palace}`, x.label).catch(() => null)))
  ], 10);
  const facts = [
    `\u56E0\u679C\u94FE\u4E3B\u89D2\uFF1A${starLabel(chart, star)}\uFF0C\u5BF9\u5BAB${opposite}\uFF0C\u4E09\u65B9\u4F1A\u7167${trines.join("\u3001")}\u3002`,
    `\u8C01\u751F\u5B83\uFF1A${incoming.length ? incoming.map((x) => x.label).join("\uFF1B") : "\u65E0\u751F\u5E74\u56DB\u5316\u3001\u65E0\u5BAB\u5E72\u98DE\u5316\u5165\uFF0C\u504F\u9759\u6001"}\u3002`,
    `\u5B83\u6240\u5728\u5BAB\u98DE\u5316\u53BB\u5411\uFF1A${outgoing.map((o) => o.label).join("\uFF1B")}\u3002`,
    `\u5E94\u671F\uFF1A${yingqiYears.length ? yingqiYears.map((y) => y.note).join("\uFF1B") : "\u672A\u676512\u5E74\u6D41\u5E74\u672A\u76F4\u63A5\u5F15\u52A8"}` + (yingqiDecades.length ? `\uFF1B\u5927\u9650 ${yingqiDecades.map((d) => d.note).join("\uFF1B")}` : "")
  ];
  const reasoning = {
    found: citations.length > 0,
    title: `\u56DB\u5316\u56E0\u679C\u94FE \xB7 ${star}`,
    facts,
    steps: [
      "\u8FFD\u8E2A\u8DEF\u7531\uFF1A\u8C01\u751F\u5B83\uFF08\u751F\u5E74\u56DB\u5316+12\u5BAB\u5BAB\u5E72\u98DE\u5316\u5165+\u5F53\u524D\u5927\u9650/\u6D41\u5E74/\u6D41\u6708\u5F15\u52A8\uFF09\u2192 \u843D\u5BAB \u2192 \u51B2\u7167\u5BF9\u5BAB \u2192 \u4E09\u65B9\u4F1A\u7167 \u2192 \u5E94\u671F\u5E74\u4EFD",
      "\u5BAB\u5E72\u98DE\u5316\u6309\u5341\u5929\u5E72\u56DB\u5316\u8868\uFF08\u4E0E\u98DE\u661F\u6D3E\u540C\u53E3\u5F84\uFF09\uFF1B\u5E94\u671F\u626B\u672A\u6765 12 \u5E74\u6D41\u5E74\u56DB\u5316\u4E0E\u672A\u6765\u5927\u9650\u56DB\u5316\u662F\u5426\u5F15\u52A8\u8BE5\u661F",
      `\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D ${citations.length} \u6761\uFF08\u843D\u5BAB\u65AD\u8BED/\u56DB\u5316\u843D\u5BAB\u65AD\u8BED/\u661F\u66DC\u5BAB\u4F4D\u8282\u70B9\uFF09`
    ],
    conclusion: [
      `${star}\u7684\u56E0\u679C\u94FE\uFF1A${incoming[0]?.label ?? `\u9759\u6001\u843D${palace}`} \u2192 \u843D${palace}\uFF08${themeOf(palace)}\uFF09\u2192 \u51B2\u7167${opposite}\uFF08${themeOf(opposite)}\uFF09\u2192 \u4F1A\u7167${trines.join("\u3001")}\u3002`,
      yingqiYears.length ? `\u5E94\u671F\u7A97\u53E3\uFF1A${yingqiYears.slice(0, 4).map((y) => `${y.year}\u5E74\u5316${y.mutagen}`).join("\u3001")}\uFF0C\u8FD9\u4E9B\u5E74\u4EFD${themeOf(palace)}\u4F53\u611F\u6700\u5F3A\uFF0C${yingqiYears.some((y) => y.mutagen === "\u5FCC") ? "\u5316\u5FCC\u5E74\u7559\u4F59\u5730\u3001\u5316\u7984\u5E74\u4E3B\u52A8\u63A8\u8FDB" : "\u5B9C\u987A\u52BF\u63A8\u8FDB"}\u3002` : "\u672A\u6765 12 \u5E74\u6D41\u5E74\u672A\u76F4\u63A5\u5F15\u52A8\u8FD9\u9897\u661F\uFF0C\u65E5\u5E38\u4EE5\u5BAB\u5E72\u98DE\u5316\u6D41\u5411\u4E0E\u4E09\u65B9\u4F1A\u7167\u8BBA\u5373\u53EF\u3002"
    ].join("\n\n"),
    citations,
    nodes: [],
    connections: [],
    path: [],
    ancient: { total: 0, items: [] },
    classNotes: { total: 0, items: [] }
  };
  let aiReasoning;
  try {
    aiReasoning = await enhance(
    reasoning,
    `\u5E2E\u6211\u8FFD\u8E2A${star}\u7684\u56DB\u5316\u56E0\u679C\u94FE\uFF1A\u8C01\u751F\u5B83\u3001\u5B83\u843D${palace}\u610F\u5473\u7740\u4EC0\u4E48\u3001\u5B83\u51B2\u7167${opposite}\u5982\u4F55\u7275\u52A8\u3001\u4E09\u65B9\u4F1A\u7167\u6269\u6563\u5230\u54EA\u3001\u5E94\u671F\u5E74\u4EFD\u4F55\u65F6\u5F15\u52A8\uFF0C\u4E13\u4E1A\u5224\u8BED+\u8BF4\u4EBA\u8BDD\uFF0C\u53EA\u8C08\u503E\u5411`
    );
  } catch {
    // 成文失败/超时回退确定性模板，因果链步骤照常返回，不整卡报错
    aiReasoning = { ...reasoning, mode: "template", brain: null,
      aiNote: "AI 成文超时或失败，已回退图谱模板回答，依据仍可展开核对。",
      summary: "", summaryPlain: "", sections: [], cautions: [], followUps: [] };
  }
  return {
    star,
    palace,
    brightness: info.brightness ?? "",
    natalMutagen: natal ? natal.mutagen : "",
    theme: themeOf(palace),
    opposite,
    trines,
    incoming,
    outgoing,
    yingqiYears,
    yingqiDecades,
    steps,
    starsAvailable: [...stars.entries()].map(([name, s]) => ({
      name,
      palace: s.palace,
      major: s.major,
      mutagen: s.mutagen ?? ""
    })),
    palaces: [...new Set([palace, opposite, ...trines].filter(Boolean))],
    reasoning: aiReasoning
  };
}
const EVENT_PALACES = {
  "\u5347\u5B66": ["\u7236\u6BCD\u5BAB", "\u5B98\u7984\u5BAB", "\u547D\u5BAB"],
  "\u5DE5\u4F5C\u53D8\u52A8": ["\u5B98\u7984\u5BAB", "\u8FC1\u79FB\u5BAB", "\u547D\u5BAB"],
  "\u5A5A\u604B": ["\u592B\u59BB\u5BAB", "\u798F\u5FB7\u5BAB", "\u547D\u5BAB"],
  "\u642C\u5BB6": ["\u8FC1\u79FB\u5BAB", "\u7530\u5B85\u5BAB"],
  "\u5065\u5EB7": ["\u75BE\u5384\u5BAB", "\u547D\u5BAB"],
  "\u8D22\u8FD0": ["\u8D22\u5E1B\u5BAB", "\u7530\u5B85\u5BAB", "\u5B98\u7984\u5BAB"],
  "\u5BB6\u5EAD": ["\u7530\u5B85\u5BAB", "\u7236\u6BCD\u5BAB", "\u5144\u5F1F\u5BAB"],
  "\u5176\u4ED6": ["\u547D\u5BAB", "\u8FC1\u79FB\u5BAB"]
};
const MONTH_WEIGHT = { "\u7984": 20, "\u6743": 16, "\u79D1": 16, "\u5FCC": 20 };
function scoreMonthForPalaces(chart, input, date, targets) {
  const period = periodFortune(input, fmtDate(date));
  const monthly = period.monthly;
  const lines = [];
  const palaces = /* @__PURE__ */ new Set();
  let score = 0;
  if (monthly) {
    if (targets.includes(monthly.palace)) {
      score += 18;
      palaces.add(monthly.palace);
      lines.push(`\u6D41\u6708\u547D\u5BAB\u843D${monthly.palace}\uFF0C\u8BE5\u6708\u4E3B\u9898\u6B63\u5BF9\u4E8B\u4EF6\u9886\u57DF\uFF08+18\uFF09`);
    }
    for (const m of monthly.mutagen) {
      if (targets.includes(m.palace)) {
        const w = MONTH_WEIGHT[m.mutagen] ?? 15;
        score += w;
        palaces.add(m.palace);
        lines.push(`\u6D41\u6708${m.star}\u5316${m.mutagen}\u5165${m.palace}${m.mutagen === "\u5FCC" ? "\uFF0C\u963B\u529B\u8BFE\u9898\u88AB\u89E6\u53D1" : "\uFF0C\u673A\u4F1A\u63A8\u52A8\u88AB\u89E6\u53D1"}\uFF08+${w}\uFF09`);
      }
      const natal = chart.sihua.find((s) => s.star === m.star && targets.includes(s.palace));
      if (natal) {
        score += 6;
        palaces.add(natal.palace);
        lines.push(`\u6D41\u6708${m.star}\u5316${m.mutagen}\u4E0E\u751F\u5E74${natal.star}${natal.mutagen}\u540C\u661F\u53E0\u52A0\uFF08+6\uFF09`);
      }
      const opp = oppositePalace(chart, m.palace);
      if (targets.includes(opp) && !targets.includes(m.palace)) {
        score += 8;
        palaces.add(opp);
        lines.push(`\u6D41\u6708${m.star}\u5316${m.mutagen}\u5728${m.palace}\u51B2${opp}\uFF0C\u95F4\u63A5\u5F15\u52A8\uFF08+8\uFF09`);
      }
    }
  }
  return {
    label: `${date.getFullYear()}\u5E74${date.getMonth() + 1}\u6708`,
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    stemBranch: monthly?.stemBranch ?? "",
    monthlyMing: monthly?.palace ?? "",
    mutagen: monthly?.mutagen ?? [],
    score: Math.min(100, score),
    lines: lines.length ? lines : ["\u8BE5\u6D41\u6708\u56DB\u5316\u672A\u843D\u4E8B\u4EF6\u76F8\u5173\u5BAB\uFF0C\u5E94\u8C61\u8F83\u5F31"],
    palaces: [...palaces]
  };
}
async function yingqiMonthly(ctx, args, enhance) {
  const chart = castChart(args);
  const input = { date: args.date, time: args.time, gender: args.gender, city: args.city };
  const base = args.today ? /* @__PURE__ */ new Date(`${args.today}T12:00:00`) : /* @__PURE__ */ new Date();
  const events = args.events.map((ev) => {
    const targets = EVENT_PALACES[ev.type];
    const months = Array.from({ length: 12 }, (_, i) => scoreMonthForPalaces(chart, input, new Date(ev.year, i, 15), targets));
    const bestMonths = [];
    for (const m of [...months].sort((a, b) => b.score - a.score)) {
      if (bestMonths.some((x) => x.stemBranch === m.stemBranch)) continue;
      bestMonths.push(m);
      if (bestMonths.length >= 3) break;
    }
    const best = bestMonths[0];
    return {
      year: ev.year,
      type: ev.type,
      note: ev.note ?? "",
      age: ev.year - Number(args.date.slice(0, 4)) + 1,
      targetPalaces: targets,
      months,
      bestMonths,
      verdict: !best ? "\u672A\u5E94\u8C61" : best.score >= 55 ? "\u5F3A\u5E94\u8C61\u6708" : best.score >= 32 ? "\u6709\u5E94\u8C61\u6708" : best.score >= 14 ? "\u5F31\u5E94\u8C61\u6708" : "\u672A\u5E94\u8C61",
      palaces: best?.palaces.length ? best.palaces : targets
    };
  });
  const keyPalaces = ["\u547D\u5BAB", "\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB", "\u592B\u59BB\u5BAB", "\u8FC1\u79FB\u5BAB", "\u75BE\u5384\u5BAB"];
  const futureMonths = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(base.getFullYear(), base.getMonth() + i, 15);
    const r = scoreMonthForPalaces(chart, input, d, keyPalaces);
    const caution = r.mutagen.find((m) => m.mutagen === "\u5FCC" && ["\u547D\u5BAB", "\u75BE\u5384\u5BAB", "\u592B\u59BB\u5BAB"].includes(m.palace));
    return {
      ...r,
      isWindow: r.score >= 45,
      caution: caution ? `${caution.star}\u5316\u5FCC\u5165${caution.palace}\uFF0C\u8BE5\u9886\u57DF\u7559\u4F59\u5730\uFF08\u53EA\u8C08\u503E\u5411\uFF09` : "\u65E0\u5316\u5FCC\u76F4\u843D\u547D/\u75BE\u5384/\u592B\u59BB\uFF0C\u8282\u594F\u76F8\u5BF9\u5E73\u7A33"
    };
  });
  const bestFuture = [];
  for (const m of [...futureMonths].sort((a, b) => b.score - a.score)) {
    if (bestFuture.some((x) => x.stemBranch === m.stemBranch)) continue;
    bestFuture.push(m);
    if (bestFuture.length >= 3) break;
  }
  const citeRaw = [await citeNode(ctx, "\u6D41\u6708"), await citeNode(ctx, "\u6D41\u5E74")];
  for (const ev of events) {
    for (const m of ev.bestMonths.slice(0, 2)) {
      for (const mut of m.mutagen.filter((x) => ev.targetPalaces.includes(x.palace))) {
        citeRaw.push(await citeNode(
          ctx,
          `\u5316${mut.mutagen}\u5165${mut.palace}`,
          `${ev.year}\u5E74${m.month}\u6708\xB7${mut.star}\u5316${mut.mutagen}\u5165${mut.palace}`
        ));
      }
    }
  }
  const citations = dedupeCitations(citeRaw, 12);
  const facts = [
    ...events.map((ev) => `${ev.year}\u5E74${ev.type}\uFF08\u865A\u5C81${ev.age}\uFF09\u6D41\u6708\u5E94\u8C61\uFF1A\u6700\u5E94\u8C61\u6708\u4EFD ${ev.bestMonths.map((m) => `${m.label}\uFF08\u6D41\u6708${m.stemBranch}\uFF0C${m.score}\u5206\uFF09`).join("\u3001")}\uFF0C\u5224\u5B9A\u300C${ev.verdict}\u300D\u3002`),
    `\u672A\u6765 12 \u4E2A\u6708\u5173\u952E\u7A97\u53E3\uFF1A${bestFuture.map((m) => `${m.label}\uFF08${m.score}\u5206\uFF0C\u6D41\u6708\u547D\u5BAB\u843D${m.monthlyMing}\uFF09`).join("\u3001")}\u3002`
  ];
  const reasoning = {
    found: citations.length > 0,
    title: "\u5E94\u671F\u7CBE\u786E\u5230\u6708",
    facts,
    steps: [
      "\u6708\u7EA7\u8DEF\u7531\uFF1A\u5927\u4E8B\u5E74\u4EFD\u9010\u6708\u626B\u63CF 12 \u4E2A\u6D41\u6708\uFF08\u6BCF\u670815\u65E5\u53D6\u6837\uFF0C\u6D41\u6708\u4EE5\u519C\u5386\u6708\u8BA1\u3001\u516C\u5386\u6708\u4EFD\u4E3A\u7EA6\u6570\uFF09\uFF0C\u6821\u9A8C\u6D41\u6708\u547D\u5BAB/\u56DB\u5316\u662F\u5426\u5E94\u8C61\u5230\u4E8B\u4EF6\u76F8\u5173\u5BAB",
      "\u8BC4\u5206\uFF1A\u6D41\u6708\u547D\u5BAB\u843D\u76F8\u5173\u5BAB+18\u3001\u56DB\u5316\u5165\u76F8\u5173\u5BAB+16~20\u3001\u51B2\u5BAB+8\u3001\u540C\u661F\u53E0\u751F\u5E74+6\uFF0C\u5C01\u9876100\uFF1B\u5E94\u8C61\u53EA\u770B\u89E6\u53D1\u4E0D\u5206\u5409\u51F6",
      "\u672A\u6765\u7A97\u53E3\uFF1A\u672A\u6765 12 \u4E2A\u6708\u4EE5\u547D/\u5B98/\u8D22/\u592B\u59BB/\u8FC1\u79FB/\u75BE\u5384\u4E3A\u5173\u952E\u5BAB\u8BA1\u89E6\u53D1\u5F3A\u5EA6\uFF0C\u226545 \u5206\u4E3A\u5173\u952E\u7A97\u53E3\u6708",
      `\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D ${citations.length} \u6761\uFF08\u6D41\u6708/\u6D41\u5E74\u8282\u70B9\u4E0E\u56DB\u5316\u843D\u5BAB\u65AD\u8BED\uFF09`
    ],
    conclusion: [
      ...events.map((ev) => `${ev.year}\u5E74${ev.type}\u6700\u5E94\u8C61\u5728${ev.bestMonths[0]?.label ?? ""}\uFF08${ev.bestMonths[0]?.score ?? 0}\u5206\xB7${ev.verdict}\uFF09` + (ev.bestMonths[0] ? `\uFF1A${ev.bestMonths[0].lines[0] ?? ""}` : "")),
      `\u672A\u6765 12 \u4E2A\u6708\u6700\u503C\u5F97\u7559\u610F\u7684\u7A97\u53E3\u6708\uFF1A${bestFuture.map((m) => m.label).join("\u3001")}\uFF0C\u91CD\u8981\u4E8B\u9879\u5C3D\u91CF\u6392\u5728\u5316\u7984\u6708\u4EFD\u63A8\u8FDB\u3001\u5316\u5FCC\u6708\u4EFD\u7559\u4F59\u5730\uFF08\u53EA\u8C08\u503E\u5411\uFF09\u3002`
    ].join("\n\n"),
    citations,
    nodes: [],
    connections: [],
    path: [],
    ancient: { total: 0, items: [] },
    classNotes: { total: 0, items: [] }
  };
  const aiReasoning = await enhance(
    reasoning,
    "\u5E2E\u6211\u628A\u5E94\u671F\u7CBE\u786E\u5230\u6708\uFF1A\u8FC7\u53BB\u5927\u4E8B\u6700\u5E94\u8C61\u5728\u54EA\u4E2A\u6D41\u6708\u3001\u76D8\u9762\u4E0E\u7ECF\u5386\u5BF9\u4E0D\u5BF9\u5F97\u4E0A\uFF0C\u672A\u676512\u4E2A\u6708\u54EA\u4E9B\u6708\u4EFD\u662F\u5173\u952E\u7A97\u53E3\u4E0E\u6CE8\u610F\u4E8B\u9879\uFF0C\u53EA\u8C08\u503E\u5411\u4E0D\u4F5C\u786E\u5B9A\u6027\u65AD\u8A00"
  );
  return { events, futureMonths, bestFuture, reasoning: aiReasoning };
}
function palaceStrength(chart, name) {
  const p = palaceOf(chart, name);
  if (!p) return { score: 50, reasons: [] };
  let score = 50;
  const reasons = [];
  const brightW = { "\u5E99": 8, "\u65FA": 6, "\u5F97": 3, "\u5229": 1, "\u5E73": 0, "\u4E0D": -3, "\u9677": -6 };
  for (const s of p.majorStars) {
    const w = s.brightness ? brightW[s.brightness] ?? 0 : 0;
    score += w;
    if (w) reasons.push(`${s.name}${s.brightness}\uFF08${w > 0 ? "+" : ""}${w}\uFF09`);
  }
  if (!p.majorStars.length) {
    score -= 4;
    reasons.push("\u65E0\u4E3B\u661F\u501F\u5BF9\u5BAB\uFF08-4\uFF09");
  }
  for (const s of p.minorStars) {
    if (JI_FU_STARS.includes(s.name)) {
      score += 4;
      reasons.push(`${s.name}\u6276\u52A9\uFF08+4\uFF09`);
    }
    if (SHA_STARS.includes(s.name)) {
      score -= 5;
      reasons.push(`${s.name}\u51B2\u7834\uFF08-5\uFF09`);
    }
  }
  for (const s of chart.sihua.filter((x) => x.palace === name)) {
    const w = s.mutagen === "\u5316\u7984" ? 10 : s.mutagen === "\u5316\u6743" ? 7 : s.mutagen === "\u5316\u79D1" ? 6 : -12;
    score += w;
    reasons.push(`\u751F\u5E74${s.star}${s.mutagen}\uFF08${w > 0 ? "+" : ""}${w}\uFF09`);
  }
  return { score: clampScore(score), reasons };
}
async function decadeHandover(ctx, args, enhance) {
  const chart = castChart(args);
  const input = { date: args.date, time: args.time, gender: args.gender, city: args.city };
  const base = args.today ? /* @__PURE__ */ new Date(`${args.today}T12:00:00`) : /* @__PURE__ */ new Date();
  const currentYear = base.getFullYear();
  const timeline = fortuneTimeline(input);
  const decades = timeline.decades;
  const nextHandoverYear = decades.slice(1).find((d) => d.startYear > currentYear)?.startYear;
  const handovers = decades.slice(1).map((d, i) => ({
    startYear: d.startYear,
    fromPalace: decades[i].palace,
    toPalace: d.palace,
    range: d.range,
    isNext: d.startYear === nextHandoverYear
  })).filter((h) => h.startYear >= currentYear - 3);
  const targetIdx = (() => {
    if (args.startYear) {
      const idx = decades.findIndex((d) => d.startYear === args.startYear);
      if (idx > 0) return idx;
    }
    const next = decades.findIndex((d) => d.startYear > currentYear);
    return next > 0 ? next : decades.length - 1;
  })();
  const newDecade = decades[targetIdx];
  const oldDecade = decades[targetIdx - 1] ?? newDecade;
  const decadeInfo = (d) => {
    const mutagen = d.mutagen.map((star, i) => ({
      star,
      mutagen: MUTAGEN_SEQ[i] ?? "",
      palace: starPalaceOf(chart, star)
    })).filter((m) => m.palace);
    const strength = palaceStrength(chart, d.palace);
    return {
      palace: d.palace,
      theme: themeOf(d.palace),
      range: d.range,
      startYear: d.startYear,
      endYear: d.endYear,
      stemBranch: d.stemBranch,
      mutagen,
      majorStars: majorStarsOf(chart, d.palace).stars,
      borrowed: majorStarsOf(chart, d.palace).borrowed,
      strength: strength.score,
      strengthReasons: strength.reasons
    };
  };
  const oldInfo = decadeInfo(oldDecade);
  const newInfo = decadeInfo(newDecade);
  const luOfInfo = (info) => info.mutagen.find((m) => m.mutagen === "\u7984");
  const jiOfInfo = (info) => info.mutagen.find((m) => m.mutagen === "\u5FCC");
  const keyPalaces = ["\u547D\u5BAB", "\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB", "\u592B\u59BB\u5BAB", "\u8FC1\u79FB\u5BAB", "\u75BE\u5384\u5BAB"];
  const years = Array.from({ length: 7 }, (_, i) => newDecade.startYear - 3 + i).map((year) => {
    const period = periodFortune(input, `${year}-06-15`);
    const yearly = period.yearly;
    const lines = [];
    const palaces = /* @__PURE__ */ new Set();
    let intensity = 0;
    if (yearly) {
      if (keyPalaces.includes(yearly.palace)) {
        intensity += 20;
        palaces.add(yearly.palace);
        lines.push(`\u6D41\u5E74\u547D\u5BAB\u843D${yearly.palace}\uFF0C\u8BE5\u5E74\u4E3B\u9898\u6B63\u5BF9\u5173\u952E\u9886\u57DF`);
      }
      for (const m of yearly.mutagen) {
        if (keyPalaces.includes(m.palace)) {
          intensity += MONTH_WEIGHT[m.mutagen] ?? 15;
          palaces.add(m.palace);
          lines.push(`\u6D41\u5E74${m.star}\u5316${m.mutagen}\u5165${m.palace}${m.mutagen === "\u5FCC" ? "\uFF08\u8BFE\u9898\uFF09" : "\uFF08\u673A\u4F1A\uFF09"}`);
        }
      }
    }
    if (year === newDecade.startYear) intensity += 15;
    const phase = year < newDecade.startYear - 1 ? "\u65E7\u9650\u5C3E\u58F0" : year === newDecade.startYear - 1 ? "\u4EA4\u63A5\u524D\u591C" : year === newDecade.startYear ? "\u4EA4\u63A5\u5E74" : year === newDecade.startYear + 1 ? "\u65B0\u9650\u5F00\u5C40" : "\u65B0\u9650\u8D77\u52BF";
    const cautionMut = yearly?.mutagen.find(
      (m) => m.mutagen === "\u5FCC" && ["\u547D\u5BAB", "\u75BE\u5384\u5BAB", "\u592B\u59BB\u5BAB"].includes(m.palace)
    );
    return {
      year,
      phase,
      stemBranch: yearly?.stemBranch ?? "",
      yearlyMing: yearly?.palace ?? "",
      decadalPalace: year < newDecade.startYear ? oldDecade.palace : newDecade.palace,
      intensity: Math.min(100, intensity),
      themes: lines.length ? lines : [`\u6D41\u5E74\u547D\u5BAB\u843D${yearly?.palace ?? ""}\uFF0C\u56DB\u5316\u672A\u76F4\u843D\u5173\u952E\u5BAB\uFF0C\u8282\u594F\u504F\u5E73\u7A33`],
      caution: cautionMut ? `${cautionMut.star}\u5316\u5FCC\u5165${cautionMut.palace}\uFF0C\u8BE5\u9886\u57DF\u5B9C\u7559\u4F59\u5730\u3001\u5FCC\u786C\u78B0\u786C\uFF08\u53EA\u8C08\u503E\u5411\uFF09` : "\u65E0\u5316\u5FCC\u76F4\u843D\u547D/\u75BE\u5384/\u592B\u59BB\uFF0C\u7559\u610F\u5E38\u89C4\u8282\u594F\u5373\u53EF",
      palaces: [...palaces].length ? [...palaces] : [yearly?.palace ?? "\u547D\u5BAB"]
    };
  });
  const contrast = [
    {
      label: "\u9886\u57DF\u91CD\u5FC3",
      oldText: `${oldInfo.palace}\uFF08${oldInfo.theme}\uFF09${oldInfo.range[0]}\u2013${oldInfo.range[1]}\u5C81`,
      newText: `${newInfo.palace}\uFF08${newInfo.theme}\uFF09${newInfo.range[0]}\u2013${newInfo.range[1]}\u5C81\uFF0C\u7CBE\u529B\u4E3B\u9898\u4ECE${oldInfo.theme}\u8F6C\u5411${newInfo.theme}`
    },
    {
      label: "\u673A\u4F1A\u6240\u5728\uFF08\u5927\u9650\u5316\u7984\uFF09",
      oldText: luOfInfo(oldInfo) ? `${luOfInfo(oldInfo).star}\u5316\u7984\u5165${luOfInfo(oldInfo).palace}\uFF08${themeOf(luOfInfo(oldInfo).palace)}\u5F97\u7984\uFF09` : "\u5927\u9650\u5316\u7984\u4FE1\u606F\u4E0D\u53EF\u7528",
      newText: luOfInfo(newInfo) ? `${luOfInfo(newInfo).star}\u5316\u7984\u5165${luOfInfo(newInfo).palace}\uFF08${themeOf(luOfInfo(newInfo).palace)}\u5F97\u7984\uFF09\uFF0C\u65B0\u9650\u673A\u4F1A\u5F80\u8FD9\u91CC\u4F7F\u52B2` : "\u5927\u9650\u5316\u7984\u4FE1\u606F\u4E0D\u53EF\u7528"
    },
    {
      label: "\u8BFE\u9898\u6240\u5728\uFF08\u5927\u9650\u5316\u5FCC\uFF09",
      oldText: jiOfInfo(oldInfo) ? `${jiOfInfo(oldInfo).star}\u5316\u5FCC\u5165${jiOfInfo(oldInfo).palace}\uFF08${themeOf(jiOfInfo(oldInfo).palace)}\u591A\u64CD\u5FC3\uFF09` : "\u5927\u9650\u5316\u5FCC\u4FE1\u606F\u4E0D\u53EF\u7528",
      newText: jiOfInfo(newInfo) ? `${jiOfInfo(newInfo).star}\u5316\u5FCC\u5165${jiOfInfo(newInfo).palace}\uFF08${themeOf(jiOfInfo(newInfo).palace)}\u662F\u65B0\u9650\u8BFE\u9898\uFF0C\u63D0\u524D\u7559\u4F59\u5730\uFF09` : "\u5927\u9650\u5316\u5FCC\u4FE1\u606F\u4E0D\u53EF\u7528"
    },
    {
      label: "\u4E3B\u661F\u6C14\u8D28",
      oldText: `${oldInfo.palace}${oldInfo.borrowed ? `\u65E0\u4E3B\u661F\uFF0C\u501F\u5BF9\u5BAB${oppositePalace(chart, oldInfo.palace)}` : "\u4E3B\u661F"}${oldInfo.majorStars.join("\u3001")}`,
      newText: `${newInfo.palace}${newInfo.borrowed ? `\u65E0\u4E3B\u661F\uFF0C\u501F\u5BF9\u5BAB${oppositePalace(chart, newInfo.palace)}` : "\u4E3B\u661F"}${newInfo.majorStars.join("\u3001")}`
    },
    {
      label: "\u5BAB\u4F4D\u5F3A\u5F31\uFF08\u53C2\u8003\u5206\uFF09",
      oldText: `${oldInfo.strength}\u5206\uFF08${oldInfo.strengthReasons.join("\uFF1B") || "\u7ED3\u6784\u4E2D\u6027"}\uFF09`,
      newText: `${newInfo.strength}\u5206\uFF08${newInfo.strengthReasons.join("\uFF1B") || "\u7ED3\u6784\u4E2D\u6027"}\uFF09`
    }
  ];
  const advice = [
    `\u4EA4\u63A5\u524D\u591C\uFF08${newDecade.startYear - 1}\u5E74\uFF09\u4EE5\u6536\u5C3E\u4E3A\u4E3B\uFF1A\u65E7\u9650${oldInfo.theme}\u7684\u672A\u7ADF\u4E8B\u9879\u505A\u7ED3\u7B97\uFF0C\u4E0D\u5B9C\u5728\u65E7\u4E3B\u9898\u4E0A\u518D\u5927\u989D\u52A0\u7801\u3002`,
    `\u4EA4\u63A5\u5E74\uFF08${newDecade.startYear}\u5E74\uFF09\u4E3B\u9898\u5207\u6362\u5230${newInfo.theme}\uFF0C\u4F53\u611F\u4E0A\u5BB9\u6613\u6709\u300C\u6362\u8D5B\u9053\u300D\u7684\u9635\u75DB\uFF0C\u5148\u5C0F\u6B65\u8BD5\u6C34\u3001\u7559\u8DB3\u73B0\u91D1\u4E0E\u65F6\u95F4\u7F13\u51B2\u3002`,
    luOfInfo(newInfo) ? `\u65B0\u9650\u5F00\u5C40\uFF08${newDecade.startYear + 1}\u5E74\u8D77\uFF09\u501F${luOfInfo(newInfo).star}\u5316\u7984\u5165${luOfInfo(newInfo).palace}\u7684\u52BF\uFF0C\u628A\u8D44\u6E90\u5F80${themeOf(luOfInfo(newInfo).palace)}\u503E\u659C\u3002` : "\u65B0\u9650\u5F00\u5C40\u5148\u7A33\u4F4F\u57FA\u672C\u76D8\uFF0C\u518D\u5BFB\u627E\u5316\u7984\u843D\u5BAB\u7684\u501F\u52BF\u70B9\u3002",
    jiOfInfo(newInfo) ? `${themeOf(jiOfInfo(newInfo).palace)}\u662F\u65B0\u9650\u8BFE\u9898\uFF08\u5927\u9650\u5316\u5FCC\u5165${jiOfInfo(newInfo).palace}\uFF09\uFF0C\u76F8\u5173\u91CD\u5927\u51B3\u5B9A\u63D0\u524D\u505A\u9884\u6848\u3001\u5FCC\u786C\u78B0\u786C\u3002` : "\u65B0\u9650\u5316\u5FCC\u843D\u70B9\u4E0D\u91CD\uFF0C\u6309\u5E38\u89C4\u8282\u594F\u7ECF\u8425\u5373\u53EF\u3002"
  ];
  const citations = dedupeCitations([
    await citeNode(ctx, "\u5927\u9650"),
    await citeNode(ctx, oldInfo.palace),
    await citeNode(ctx, newInfo.palace),
    luOfInfo(newInfo) ? await citeNode(
      ctx,
      `\u5316\u7984\u5165${luOfInfo(newInfo).palace}`,
      `\u65B0\u9650${luOfInfo(newInfo).star}\u5316\u7984\u5165${luOfInfo(newInfo).palace}`
    ) : null,
    jiOfInfo(newInfo) ? await citeNode(
      ctx,
      `\u5316\u5FCC\u5165${jiOfInfo(newInfo).palace}`,
      `\u65B0\u9650${jiOfInfo(newInfo).star}\u5316\u5FCC\u5165${jiOfInfo(newInfo).palace}`
    ) : null,
    ...await Promise.all(newInfo.majorStars.slice(0, 2).map((s) => citeNode(ctx, `${s}\u5728${newInfo.borrowed ? oppositePalace(chart, newInfo.palace) : newInfo.palace}`)))
  ], 10);
  const facts = [
    `\u5927\u9650\u4EA4\u63A5\uFF1A${oldInfo.startYear}\u2013${oldInfo.endYear}\u5E74\u884C${oldInfo.palace}\u5927\u9650\uFF08${oldInfo.range[0]}\u2013${oldInfo.range[1]}\u5C81\uFF0C${oldInfo.theme}\uFF09\uFF0C${newInfo.startYear}\u5E74\u6362\u5165${newInfo.palace}\u5927\u9650\uFF08${newInfo.range[0]}\u2013${newInfo.range[1]}\u5C81\uFF0C${newInfo.theme}\uFF09\u3002`,
    `\u65B0\u65E7\u5BF9\u7167\uFF1A${contrast.map((c) => `${c.label}\uFF1A\u65E7\u300C${c.oldText}\u300D\u2192\u65B0\u300C${c.newText}\u300D`).join("\uFF1B")}\u3002`,
    `\u8F6C\u6298\u5E26\u9010\u5E74\uFF1A
${years.map((y) => `${y.year}\u5E74\uFF08${y.phase}\uFF09\u6D41\u5E74${y.stemBranch}\u3001\u547D\u5BAB\u843D${y.yearlyMing}\u3001\u5F3A\u5EA6${y.intensity}\uFF1A${y.themes.join("\uFF1B")}\uFF1B\u6CE8\u610F\uFF1A${y.caution}`).join("\n")}`
  ];
  const reasoning = {
    found: citations.length > 0,
    title: `\u5927\u9650\u4EA4\u63A5\u63A8\u6F14 \xB7 ${newDecade.startYear}\u5E74\u6362${newInfo.palace}\u5927\u9650`,
    facts,
    steps: [
      "\u4EA4\u63A5\u8DEF\u7531\uFF1A\u5927\u9650\u5206\u6BB5\u53D6\u81EA fortuneTimeline\uFF08\u4E0E\u65F6\u95F4\u8F74\u540C\u53E3\u5F84\uFF09\uFF0C\u76EE\u6807\u4EA4\u63A5\u5E74\u53EF\u5207\u6362\uFF0C\u9ED8\u8BA4\u4E0B\u4E00\u6B21\u6362\u5927\u9650",
      "\u8F6C\u6298\u5E26\uFF1A\u4EA4\u63A5\u524D\u540E\u5404\u4E09\u5E74\u9010\u5E74\u63A8\u7B97\u6D41\u5E74\u56DB\u5316\u843D\u5173\u952E\u5BAB\uFF08\u547D/\u5B98/\u8D22/\u592B\u59BB/\u8FC1\u79FB/\u75BE\u5384\uFF09\u5F3A\u5EA6\uFF0C\u4EA4\u63A5\u5E74\u52A0\u6743",
      "\u5BAB\u4F4D\u5F3A\u5F31\u53C2\u8003\u5206\uFF1A50+\u4E3B\u661F\u4EAE\u5EA6\uFF08\u5E99+8\u65FA+6\u5F97+3\u5229+1\u4E0D\u22123\u9677\u22126\uFF09+\u5409\u8F85\u5404+4/\u715E\u661F\u5404\u22125+\u751F\u5E74\u56DB\u5316\u843D\u5BAB\uFF08\u7984+10\u6743+7\u79D1+6\u5FCC\u221212\uFF09\uFF0C\u94B3\u52365\u201395",
      `\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D ${citations.length} \u6761\uFF08\u5927\u9650\u8282\u70B9/\u65B0\u65E7\u5BAB\u4F4D/\u65B0\u9650\u56DB\u5316\u843D\u5BAB\u65AD\u8BED\uFF09`
    ],
    conclusion: [
      `${newDecade.startYear}\u5E74\u662F\u4F60\u6362\u5927\u9650\u7684\u4EA4\u63A5\u5E74\uFF1A\u4E3B\u9898\u4ECE${oldInfo.theme}\uFF08${oldInfo.palace}\uFF09\u8F6C\u5411${newInfo.theme}\uFF08${newInfo.palace}\uFF09\u3002`,
      advice.join(""),
      "\u4EE5\u4E0A\u4E3A\u8FD0\u9650\u89E6\u53D1\u7684\u503E\u5411\u53C2\u8003\uFF0C\u4E0D\u9884\u6D4B\u5177\u4F53\u4E8B\u4EF6\uFF1B\u5065\u5EB7/\u5A5A\u604B/\u6295\u8D44\u53EA\u8C08\u503E\u5411\u3002"
    ].join("\n\n"),
    citations,
    nodes: [],
    connections: [],
    path: [],
    ancient: { total: 0, items: [] },
    classNotes: { total: 0, items: [] }
  };
  const aiReasoning = await enhance(
    reasoning,
    `\u5E2E\u6211\u505A\u5927\u9650\u4EA4\u63A5\u63A8\u6F14\uFF1A${newDecade.startYear}\u5E74\u4ECE${oldInfo.palace}\u5927\u9650\u6362\u5230${newInfo.palace}\u5927\u9650\uFF0C\u524D\u540E\u4E09\u5E74\u8F6C\u6298\u5E26\u9010\u5E74\u600E\u4E48\u8D70\u3001\u65B0\u65E7\u4E3B\u9898\u5982\u4F55\u5207\u6362\u3001\u4EA4\u63A5\u671F\u8981\u6CE8\u610F\u4EC0\u4E48\uFF0C\u4E13\u4E1A\u5224\u8BED+\u8BF4\u4EBA\u8BDD\uFF0C\u53EA\u8C08\u503E\u5411`
  );
  return {
    handovers,
    oldDecade: oldInfo,
    newDecade: newInfo,
    years,
    contrast,
    advice,
    palaces: [...new Set([
      oldInfo.palace,
      newInfo.palace,
      luOfInfo(newInfo)?.palace ?? "",
      jiOfInfo(newInfo)?.palace ?? ""
    ].filter(Boolean))],
    reasoning: aiReasoning
  };
}
const LAYER_LABEL = {
  decadal: "\u5927\u9650",
  yearly: "\u6D41\u5E74",
  monthly: "\u6D41\u6708",
  daily: "\u6D41\u65E5",
  hourly: "\u6D41\u65F6"
};
const LAYER_SHORT = {
  decadal: "\u9650",
  yearly: "\u5E74",
  monthly: "\u6708",
  daily: "\u65E5",
  hourly: "\u65F6"
};
const SCHOOL_LABEL = {
  combined: "\u4E09\u6D3E\u7ED3\u5408",
  feixing: "\u98DE\u661F",
  sanhe: "\u4E09\u5408",
  sihua: "\u56DB\u5316"
};
const SCHOOL_LENS = {
  combined: "\u4E09\u6D3E\u7ED3\u5408\uFF1A\u5B9A\u95EE\u9898\u4E0E\u4E3B\u95EE\u5BAB\u540E\uFF0C\u4E09\u5408\u770B\u7ED3\u6784\u3001\u661F\u66DC\u770B\u8868\u73B0\u3001\u56DB\u5316\u770B\u53D8\u5316\u6027\u8D28\u3001\u98DE\u661F\u770B\u53D8\u5316\u8DEF\u5F84\u3001\u9650\u5E74\u770B\u4EC0\u4E48\u65F6\u5019\u88AB\u89E6\u52A8\uFF0C\u540C\u65F6\u770B\u3001\u7EFC\u5408\u88C1\u51B3\uFF1B\u5355\u6D3E\u4FA7\u91CD\u53EA\u52A0\u6743\uFF0C\u53E6\u4E24\u6D3E\u4ECD\u540C\u770B\u6821\u9A8C",
  feixing: "\u4FA7\u91CD\u98DE\u661F\u53D8\u5316\u8DEF\u5F84\uFF08\u88C1\u51B3\u6743\u91CD\u52A0\u5927\uFF09\uFF1A\u8FFD\u4E3B\u95EE\u5BAB\u98DE\u51FA\u4E0E\u4ED6\u5BAB\u98DE\u5165\u3001\u5316\u5FCC\u51B2\u7167\u4F55\u5904\uFF0C\u5355\u6761\u98DE\u5316\u4E0D\u76F4\u63A5\u65AD\uFF1B\u4E09\u5408\u7ED3\u6784\u4E0E\u56DB\u5316\u53D8\u5316\u6027\u8D28\u4ECD\u540C\u770B\u6821\u9A8C\uFF0C\u4E09\u6D3E\u7EFC\u5408\u88C1\u51B3",
  sanhe: "\u4FA7\u91CD\u4E09\u5408\u7ED3\u6784\uFF08\u88C1\u51B3\u6743\u91CD\u52A0\u5927\uFF09\uFF1A\u5148\u8BFB\u4E3B\u95EE\u5BAB\u5BAB\u5185\u7EC4\u5408\uFF0C\u518D\u5408\u770B\u4EE5\u5B83\u4E3A\u4E2D\u5FC3\u7684\u4E09\u65B9\u56DB\u6B63\uFF1B\u56DB\u5316\u53D8\u5316\u6027\u8D28\u4E0E\u98DE\u661F\u53D8\u5316\u8DEF\u5F84\u4ECD\u540C\u770B\u6821\u9A8C\uFF0C\u4E09\u6D3E\u7EFC\u5408\u88C1\u51B3",
  sihua: "\u4FA7\u91CD\u56DB\u5316\u53D8\u5316\u6027\u8D28\uFF08\u88C1\u51B3\u6743\u91CD\u52A0\u5927\uFF09\uFF1A\u9010\u6761\u6807\u6765\u6E90\u5C42\u7EA7\u3001\u5316\u661F\u3001\u843D\u5BAB\u4E0E\u751F\u5E74\u53E0\u52A0/\u540C\u661F\u5F15\u52A8\uFF1B\u4E09\u5408\u7ED3\u6784\u4E0E\u98DE\u661F\u53D8\u5316\u8DEF\u5F84\u4ECD\u540C\u770B\u6821\u9A8C\uFF0C\u4E09\u6D3E\u7EFC\u5408\u88C1\u51B3"
};
const PALACE_ORDER = [
  "\u547D\u5BAB",
  "\u5144\u5F1F\u5BAB",
  "\u592B\u59BB\u5BAB",
  "\u5B50\u5973\u5BAB",
  "\u8D22\u5E1B\u5BAB",
  "\u75BE\u5384\u5BAB",
  "\u8FC1\u79FB\u5BAB",
  "\u4EC6\u5F79\u5BAB",
  "\u5B98\u7984\u5BAB",
  "\u7530\u5B85\u5BAB",
  "\u798F\u5FB7\u5BAB",
  "\u7236\u6BCD\u5BAB"
];
const BRANCH_ORDER = ["\u5B50", "\u4E11", "\u5BC5", "\u536F", "\u8FB0", "\u5DF3", "\u5348", "\u672A", "\u7533", "\u9149", "\u620C", "\u4EA5"];
const LUNAR_MONTH_NAMES = [
  "\u6B63\u6708",
  "\u4E8C\u6708",
  "\u4E09\u6708",
  "\u56DB\u6708",
  "\u4E94\u6708",
  "\u516D\u6708",
  "\u4E03\u6708",
  "\u516B\u6708",
  "\u4E5D\u6708",
  "\u5341\u6708",
  "\u51AC\u6708",
  "\u814A\u6708"
];
const LUNAR_DAY_NAMES = [
  "\u521D\u4E00",
  "\u521D\u4E8C",
  "\u521D\u4E09",
  "\u521D\u56DB",
  "\u521D\u4E94",
  "\u521D\u516D",
  "\u521D\u4E03",
  "\u521D\u516B",
  "\u521D\u4E5D",
  "\u521D\u5341",
  "\u5341\u4E00",
  "\u5341\u4E8C",
  "\u5341\u4E09",
  "\u5341\u56DB",
  "\u5341\u4E94",
  "\u5341\u516D",
  "\u5341\u4E03",
  "\u5341\u516B",
  "\u5341\u4E5D",
  "\u4E8C\u5341",
  "\u5EFF\u4E00",
  "\u5EFF\u4E8C",
  "\u5EFF\u4E09",
  "\u5EFF\u56DB",
  "\u5EFF\u4E94",
  "\u5EFF\u516D",
  "\u5EFF\u4E03",
  "\u5EFF\u516B",
  "\u5EFF\u4E5D",
  "\u4E09\u5341"
];
function lunarToSolar(year, month, day) {
  const fmt = new Intl.DateTimeFormat(
    "zh-CN-u-ca-chinese",
    { year: "numeric", month: "numeric", day: "numeric" }
  );
  const start = new Date(year, 0, 1);
  for (let i = 0; i < 430; i++) {
    const d = new Date(start.getTime() + i * 864e5);
    const parts = fmt.formatToParts(d);
    const ry = Number(parts.find((x) => x.type === "relatedYear")?.value);
    const m = parseChineseLunarMonth(parts.find((x) => x.type === "month")?.value);
    const dd = Number(parts.find((x) => x.type === "day")?.value ?? 0);
    if (ry === year && m === month && dd === day) return fmtDate(d);
  }
  return null;
}
function rearrangedPalaces(chart, layerMingPalace) {
  const ming = palaceOf(chart, layerMingPalace);
  if (!ming) return [];
  const idx = BRANCH_ORDER.indexOf(ming.branch);
  return PALACE_ORDER.map((layerName, k) => {
    const branch = BRANCH_ORDER[(idx - k + 12) % 12] ?? "";
    const natal = chart.palaces.find((p) => p.branch === branch);
    return { natalPalace: natal?.name ?? "", layerPalace: layerName };
  }).filter((r) => r.natalPalace);
}
async function timeLayers(ctx, input, sel, enhance, interpret = true) {
  const chart = castChart(input);
  let effectiveLunarDay = sel.lunarDay;
  let solar = lunarToSolar(sel.year, sel.lunarMonth, effectiveLunarDay);
  if (!solar && effectiveLunarDay > 29) {
    effectiveLunarDay = 29;
    solar = lunarToSolar(sel.year, sel.lunarMonth, effectiveLunarDay);
  }
  solar ??= `${sel.year}-06-15`;
  const hour = sel.hourIndex === 0 ? 23 : sel.hourIndex * 2;
  const period = periodFortune(input, solar, hour);
  const keys = ["decadal", "yearly", "monthly", "daily", "hourly"];
  const layers = Object.fromEntries(keys.map((k) => {
    const l = period[k];
    return [k, l ? {
      stemBranch: l.stemBranch,
      palace: l.palace,
      mutagen: l.mutagen,
      rearranged: rearrangedPalaces(chart, l.palace)
    } : null];
  }));
  if (sel.school === "feixing") {
    for (const k of ["yearly", "monthly", "daily", "hourly"]) {
      const l = layers[k];
      if (!l) continue;
      const flies = flyingMutagen(chart, l.palace);
      if (flies.length === 4)
        l.mutagen = flies.map((f) => ({ star: f.star, mutagen: f.mutagen, palace: f.toPalace }));
    }
  }
  const stemSource = (k) => {
    const l = layers[k];
    if (!l) return "";
    if (k === "decadal") return `\u53D6\u5927\u9650\u5BAB\u5E72${l.stemBranch.slice(0, 1)}`;
    if (sel.school === "combined")
      return `\u56DB\u5316\u53D8\u5316\u6027\u8D28\u53D6${k === "yearly" ? `\u592A\u5C81\u5929\u5E72${l.stemBranch.slice(0, 1)}` : k === "monthly" ? `\u6708\u5E72${l.stemBranch.slice(0, 1)}` : k === "daily" ? `\u65E5\u5E72${l.stemBranch.slice(0, 1)}` : `\u65F6\u5E72${l.stemBranch.slice(0, 1)}`}\uFF0C\u98DE\u661F\u53D8\u5316\u8DEF\u5F84\u53E6\u53D6${LAYER_LABEL[k]}\u547D\u5BAB\u5BAB\u5E72${palaceOf(chart, l.palace)?.stemBranch.slice(0, 1) ?? ""}\u98DE\u5316`;
    if (sel.school === "feixing")
      return `\u53D6${LAYER_LABEL[k]}\u547D\u5BAB\u5BAB\u5E72${palaceOf(chart, l.palace)?.stemBranch.slice(0, 1) ?? ""}\u98DE\u5316`;
    return k === "yearly" ? `\u53D6\u592A\u5C81\u5929\u5E72${l.stemBranch.slice(0, 1)}` : k === "monthly" ? `\u53D6\u6708\u5E72${l.stemBranch.slice(0, 1)}` : k === "daily" ? `\u53D6\u65E5\u5E72${l.stemBranch.slice(0, 1)}` : `\u53D6\u65F6\u5E72${l.stemBranch.slice(0, 1)}`;
  };
  const cur = layers[sel.layer];
  const label = LAYER_LABEL[sel.layer];
  const dateLabel = `${sel.year}\u5E74${LUNAR_MONTH_NAMES[sel.lunarMonth - 1]}${LUNAR_DAY_NAMES[effectiveLunarDay - 1]} ${"\u5B50\u4E11\u5BC5\u536F\u8FB0\u5DF3\u5348\u672A\u7533\u9149\u620C\u4EA5"[sel.hourIndex]}\u65F6\uFF08\u516C\u5386 ${solar}\uFF09`;
  const layerLine = (k) => {
    const l = layers[k];
    return l ? `${LAYER_LABEL[k]}${l.stemBranch}\uFF0C${LAYER_LABEL[k]}\u547D\u5BAB\u843D\u672C\u547D${l.palace}\uFF0C\u56DB\u5316\uFF08${stemSource(k)}\uFF09\uFF1A${l.mutagen.map((m) => `${m.star}\u5316${m.mutagen}\u5165${m.palace}`).join("\u3001") || "\u65E0"}` : `${LAYER_LABEL[k]}\uFF1A\u8BE5\u65F6\u70B9\u672A\u8D77\u5927\u9650\uFF08\u7AE5\u9650\uFF09\u6216\u65E0\u6B64\u5C42\u6570\u636E`;
  };
  const keyRearranged = cur ? ["\u547D\u5BAB", "\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB", "\u592B\u59BB\u5BAB"].map((n) => {
    const r = cur.rearranged.find((x) => x.layerPalace === n);
    const major = r ? majorStarsOf(chart, r.natalPalace) : null;
    const stars = major?.stars.join("\u3001") ?? "";
    return `${label}${n}\u5728\u672C\u547D${r?.natalPalace ?? "\u2014"}${major?.borrowed ? `\uFF08\u65E0\u4E3B\u661F\u501F\u5BF9\u5BAB${stars}\uFF09` : stars ? `\uFF08\u4E3B\u661F${stars}\uFF09` : "\uFF08\u65E0\u4E3B\u661F\uFF09"}`;
  }).join("\uFF1B") : "";
  const natalJi = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC");
  const stacked = cur && natalJi ? cur.mutagen.filter((m) => m.star === natalJi.star).map((m) => `${label}${m.star}\u5316${m.mutagen}\u4E0E\u751F\u5E74\u5316\u5FCC\u540C\u661F\u53E0\u52A0\uFF0C\u5F15\u52A8${m.palace}`) : [];
  const schoolFacts = [];
  const schoolCiteLabels = [];
  const threeSchools = cur ? buildThreeSchools(chart, cur.palace, {
    focus: sel.school,
    // 叠大限流年且时间不越级：从大限逐层叠到选中层，权重逐级下降。
    layers: keys.slice(0, keys.indexOf(sel.layer) + 1).flatMap((k) => {
      const l = layers[k];
      return l ? [{
        label: LAYER_LABEL[k],
        stemBranch: l.stemBranch,
        source: `${LAYER_LABEL[k]}\u5C42\u5E72\u652F${l.stemBranch}\uFF0C${stemSource(k)}`,
        mutagen: l.mutagen,
        weight: k === "decadal" ? 0.7 : k === "yearly" ? 0.45 : k === "monthly" ? 0.25 : k === "daily" ? 0.14 : 0.08
      }] : [];
    })
  }) : null;
  if (cur && threeSchools) {
    schoolFacts.push(
      `\u5B9A\u95EE\u9898\uFF1A\u89E3\u8BFB\u9009\u4E2D${label}\u5C42\uFF08${dateLabel}\uFF09\uFF1B\u5B9A\u4E3B\u95EE\u5BAB\uFF1A${label}\u547D\u5BAB\u843D\u672C\u547D${cur.palace}\uFF0C\u4E09\u65B9\u56DB\u6B63\u4EE5${cur.palace}\u4E3A\u4E2D\u5FC3\uFF0C\u4E0D\u5957\u672C\u547D\u547D\u5BAB\u7EC4\u5408\u3002`,
      ...threeSchools.sanhe.facts,
      ...threeSchools.sihua.facts,
      ...threeSchools.feixing.facts
    );
    const group = [cur.palace, ...trinePalaces(chart, cur.palace)];
    for (const name of group)
      for (const star of majorStarsOf(chart, name).stars.slice(0, 1))
        schoolCiteLabels.push({ label: `${star}\u5728${name}` });
    for (const m of cur.mutagen)
      schoolCiteLabels.push({
        label: `\u5316${m.mutagen}\u5165${m.palace}`,
        display: `${label}\u5C42${m.star}\u5316${m.mutagen}\u5165${m.palace}`
      });
    for (const f of flyingMutagen(chart, cur.palace).filter((item) => item.mutagen === "\u7984" || item.mutagen === "\u5FCC"))
      schoolCiteLabels.push({
        label: `\u5316${f.mutagen}\u5165${f.toPalace}`,
        display: `${cur.palace}\u98DE${f.star}\u5316${f.mutagen}\u5165${f.toPalace}`
      });
  }
  const facts = [
    `\u9009\u4E2D\u65F6\u95F4\u5C42\uFF1A${label}\uFF1B\u65F6\u70B9\uFF1A${dateLabel}\uFF1B\u5206\u6790\u53E3\u5F84\uFF1A${SCHOOL_LABEL[sel.school]}\uFF08${SCHOOL_LENS[sel.school]}\uFF09`,
    "\u5B9E\u9645\u770B\u76D8\u4E03\u6B65\uFF1A\u5B9A\u95EE\u9898\u2192\u5B9A\u4E3B\u95EE\u5BAB\xB7\u4E09\u65B9\u56DB\u6B63\u2192\u5BAB\u5185\u7EC4\u5408\xB7\u56DB\u5BAB\u5408\u770B\u2192\u751F\u5E74\u4E0E\u8FD0\u9650\u56DB\u5316\u2192\u98DE\u661F\u6765\u8DEF\u53BB\u5411\u2192\u53E0\u5927\u9650\u6D41\u5E74\u2192\u7ED3\u8BBA\u8FDE\u4F9D\u636E\u3002\u53E3\u8BC0\uFF1A\u4E09\u5408\u770B\u7ED3\u6784\uFF0C\u661F\u66DC\u770B\u8868\u73B0\uFF0C\u56DB\u5316\u770B\u53D8\u5316\u6027\u8D28\uFF0C\u98DE\u661F\u770B\u53D8\u5316\u8DEF\u5F84\uFF0C\u9650\u5E74\u770B\u4EC0\u4E48\u65F6\u5019\u88AB\u89E6\u52A8\uFF1B\u672C\u547D\u5B9A\u5E95\u5B50\u3001\u5927\u9650\u5B9A\u5341\u5E74\u6C14\u5019\u3001\u6D41\u5E74\u5B9A\u5F53\u5E74\u89E6\u53D1\u3001\u6D41\u6708/\u6D41\u65E5/\u6D41\u65F6\u53EA\u5B9A\u7A97\u53E3\u5F3A\u5F31\uFF0C\u4E0B\u5C42\u4E0D\u63A8\u7FFB\u4E0A\u5C42\u3002",
    "\u8FD0\u9650\u6846\u67B6\u5404\u6D3E\u5171\u7528\uFF1A\u6D41\u6708\u547D\u5BAB\u7528\u6597\u541B\u6CD5\uFF08\u592A\u5C81\u5BAB\u8D77\u6B63\u6708\u9006\u6570\u751F\u6708\u3001\u987A\u6570\u751F\u65F6\uFF09\uFF0C\u6D41\u65E5\u81EA\u6D41\u6708\u5BAB\u8D77\u521D\u4E00\u987A\u884C\uFF0C\u6D41\u65F6\u81EA\u6D41\u65E5\u5BAB\u8D77\u5B50\u65F6\u987A\u884C\uFF1B\u5404\u6D3E\u5DEE\u522B\u53EA\u5728\u56DB\u5316\u53D6\u5E72\u53E3\u5F84\uFF08\u89C1\u5404\u5C42\u6807\u6CE8\uFF09\u3002",
    ...keys.map(layerLine),
    keyRearranged ? `\u5BAB\u4F4D\u91CD\u6392\u8981\u70B9\uFF1A${keyRearranged}` : "",
    ...schoolFacts,
    ...threeSchools ? [
      `\u4E09\u6D3E\u7EFC\u5408\u88C1\u51B3\uFF1A${threeSchools.agreement}\u3002${threeSchools.verdict}${threeSchools.arbitration}`
    ] : [],
    ...stacked,
    `\u751F\u5E74\u56DB\u5316\uFF1A${chart.sihua.map((s) => `${s.star}${s.mutagen.startsWith("\u5316") ? s.mutagen : `\u5316${s.mutagen}`}\u5165${s.palace}`).join("\u3001")}`
  ].filter(Boolean);
  const citations = dedupeCitations((await Promise.all([
    citeNode(ctx, label),
    citeNode(ctx, "\u4E09\u5408"),
    citeNode(ctx, "\u98DE\u661F"),
    citeNode(ctx, "\u56DB\u5316"),
    ...cur?.mutagen.filter((m) => m.mutagen === "\u5FCC" || m.mutagen === "\u7984").map((m) => citeNode(ctx, `${m.star}\u5728${m.palace}`)) ?? [],
    ...cur ? [citeNode(ctx, cur.palace)] : [],
    ...schoolCiteLabels.slice(0, 6).map((c) => citeNode(ctx, c.label, c.display))
  ])).filter((c) => !!c), 10);
  const reasoning = {
    title: `${SCHOOL_LABEL[sel.school]} \xB7 ${label}\u5C42\u89E3\u8BFB`,
    facts,
    steps: [
      "\u5B9E\u9645\u770B\u76D8\u4E03\u6B65\uFF1A\u5B9A\u95EE\u9898\u2192\u5B9A\u4E3B\u95EE\u5BAB\xB7\u4E09\u65B9\u56DB\u6B63\u2192\u5BAB\u5185\u7EC4\u5408\xB7\u56DB\u5BAB\u5408\u770B\u2192\u751F\u5E74\u4E0E\u8FD0\u9650\u56DB\u5316\u2192\u98DE\u661F\u6765\u8DEF\u53BB\u5411\u2192\u53E0\u5927\u9650\u6D41\u5E74\u2192\u7ED3\u8BBA\u8FDE\u4F9D\u636E",
      "\u65F6\u95F4\u5C42\u7531 iztro horoscope \u786E\u5B9A\u6027\u7ED9\u51FA\u5E72\u652F/\u547D\u5BAB\u843D\u70B9/\u56DB\u5316\uFF0C\u5BAB\u4F4D\u6309\u8BE5\u5C42\u547D\u5BAB\u9006\u5E03\u91CD\u6392\uFF1B\u53E0\u5927\u9650\u6D41\u5E74\u4ECE\u5927\u9650\u9010\u5C42\u964D\u6743\u5230\u9009\u4E2D\u5C42\uFF0C\u547C\u5E94\u5177\u4F53\u3001\u51B2\u7A81\u6761\u4EF6\u5224\u65AD",
      `\u5206\u6790\u53E3\u5F84\uFF1A${SCHOOL_LENS[sel.school]}`,
      ...threeSchools ? [`\u4E09\u6D3E\u88C1\u51B3\uFF1A${threeSchools.agreement}\u2014\u2014${threeSchools.verdict}`] : [],
      "\u6D41\u6708/\u6D41\u65E5\u6309\u519C\u5386\u6708\u65E5\u5B9A\u4F4D\u516C\u5386\u65E5\u671F\uFF08\u8DF3\u95F0\u6708\uFF09\uFF0C\u6D41\u65F6\u6309\u65F6\u8FB0\u4E2D\u70B9\u53D6\u6837"
    ],
    conclusion: cur ? `${label}${cur.stemBranch}\uFF0C${label}\u547D\u5BAB\u843D\u672C\u547D${cur.palace}\uFF08${themeOf(cur.palace)}\uFF09\uFF0C\u56DB\u5316${cur.mutagen.map((m) => `${m.star}\u5316${m.mutagen}\u5165${m.palace}`).join("\u3001")}\u3002${keyRearranged}\u3002\u7ED3\u8BBA\u8FDE\u4F9D\u636E\u770B\u6B64\u5C42\uFF08\u4E3B\u95EE\u5BAB${cur.palace}\u6240\u4E3B\u7684${themeOf(cur.palace)}\uFF09\uFF1A` + (threeSchools ? `${threeSchools.verdict}` : "") + (schoolFacts.length ? `${schoolFacts.join("")}` : "") + `\u5316\u5FCC\u6240\u5165\u4E4B\u5BAB\u5B9C\u7559\u4F59\u5730\u3001\u5316\u7984\u6240\u5165\u4E4B\u5BAB\u53EF\u987A\u52BF\u7528\u529B\uFF0C\u53EA\u8C08\u503E\u5411\u4E0D\u4F5C\u65AD\u8A00\u3002` : `\u8BE5\u65F6\u70B9${label}\u5C42\u65E0\u6570\u636E\uFF08\u53EF\u80FD\u5C1A\u5728\u7AE5\u9650\u3001\u672A\u8D77\u5927\u9650\uFF09\uFF0C\u4E0D\u786C\u51D1\u89E3\u8BFB\uFF1B\u53EF\u5207\u6362\u5230\u6D41\u5E74/\u6D41\u6708\u5C42\u67E5\u770B\u3002`,
    citations,
    nodes: [],
    connections: [],
    path: [],
    found: !!cur,
    ancient: { total: 0, items: [] },
    classNotes: { total: 0, items: [] },
    focusYear: sel.year,
    focusPalace: cur?.palace ?? null,
    focusLayer: cur ? {
      layer: sel.layer,
      label,
      dateLabel,
      year: sel.year,
      solarDate: solar,
      hour,
      lunarMonth: sel.lunarMonth,
      lunarDay: effectiveLunarDay,
      hourIndex: sel.hourIndex,
      stemBranch: cur.stemBranch,
      palace: cur.palace,
      mutagen: cur.mutagen
    } : null
  };
  const aiReasoning = cur && interpret ? await enhance(
    reasoning,
    `\u6309\u5B9E\u9645\u770B\u76D8\u4E03\u6B65\u89E3\u8BFB\u6211\u9009\u4E2D\u7684${label}\u5C42\uFF08${dateLabel}\uFF0C${label}\u547D\u5BAB\u843D\u672C\u547D${cur.palace}\uFF09\uFF1A\u5148\u5B9A\u95EE\u9898\uFF0C\u518D\u5B9A${cur.palace}\u7EBF\u4E3A\u4E3B\u95EE\u5BAB\u5E76\u4EE5\u5B83\u4E3A\u4E2D\u5FC3\u627E\u4E09\u65B9\u56DB\u6B63\uFF08\u4E0D\u80FD\u5957\u547D\u5BAB\u7EC4\u5408\uFF09\uFF0C\u5148\u8BFB${cur.palace}\u5BAB\u5185\u661F\u66DC\u7EC4\u5408\u518D\u5408\u770B\u56DB\u5BAB\uFF1B\u518D\u6807\u751F\u5E74\u56DB\u5316\u4E0E\u5927\u9650\u3001\u6D41\u5E74\u9010\u5C42\u5230${label}\u7684\u8FD0\u9650\u56DB\u5316\uFF0C\u5199\u6E05\u6765\u6E90\u5C42\u7EA7\u3001\u5316\u661F\u3001\u843D\u5BAB\u4E0E\u53E0\u52A0\uFF1B\u518D\u8FFD\u98DE\u661F\u4ECE\u54EA\u6765\u5230\u54EA\u91CC\uFF0C\u5355\u6761\u98DE\u5316\u4E0D\u76F4\u63A5\u65AD\uFF1B\u4E09\u6D3E\u540C\u65F6\u770B\u3001\u7EFC\u5408\u88C1\u51B3` + (sel.school === "combined" ? `\uFF0C` : `\uFF0C\u672C\u8F6E\u4EE5${SCHOOL_LABEL[sel.school]}\u4E3A\u4FA7\u91CD\u4F46\u53E6\u4E24\u6D3E\u4ECD\u4F5C\u6821\u9A8C\uFF0C`) + `\u518D\u53E0\u5927\u9650\u6D41\u5E74\u4E14\u65F6\u95F4\u4E0D\u8D8A\u7EA7\uFF0C\u547C\u5E94\u5219\u5177\u4F53\u3001\u51B2\u7A81\u5219\u6761\u4EF6\u5224\u65AD\uFF0C\u6700\u540E\u7ED3\u8BBA\u8FDE\u4F9D\u636E\uFF08\u4E3B\u9898\u3001\u5BAB\u4F4D\u661F\u66DC\u3001\u56DB\u5316\u5F15\u52A8\u3001\u65F6\u95F4\u8303\u56F4\uFF09\uFF1B\u4EA4\u4EE3\u8BE5\u5C42\u547D\u5BAB\u843D\u70B9\u4E0E\u5BAB\u4F4D\u91CD\u6392\uFF0C\u4E13\u4E1A\u5224\u8BED+\u8BF4\u4EBA\u8BDD\uFF0C\u53EA\u8C08\u503E\u5411`
  ) : { ...reasoning, mode: "template", brain: null, aiNote: null, summary: "", summaryPlain: "", sections: [], cautions: [], followUps: [] };
  return {
    school: sel.school,
    layer: sel.layer,
    label,
    short: LAYER_SHORT[sel.layer],
    dateLabel,
    solarDate: solar,
    layers,
    palaces: cur ? [.../* @__PURE__ */ new Set([
      cur.palace,
      ...cur.mutagen.map((m) => m.palace),
      ...threeSchools?.palaces ?? []
    ])] : [],
    reasoning: aiReasoning
  };
}
export {
  LUNAR_MONTH_NAMES,
  consultMasters,
  decadeHandover,
  patternAtlas,
  sihuaChain,
  timeLayers,
  yingqiMonthly
};
