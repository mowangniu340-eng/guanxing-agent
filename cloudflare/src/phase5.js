// 由 Space 版 server/src/phase5.ts 同源转译（逻辑不变），接口层见 cf-ctx.js。
import {
  castChart,
  periodFortune
} from "./cast-space.js";
import {
  PALACE_THEME,
  citeNode,
  dedupeCitations,
  flyingMutagen,
  majorStarsOf,
  oppositePalace
} from "./phase4.js";
const palaceOf = (chart, name) => chart.palaces.find((p) => p.name === name);
const themeOf = (name) => PALACE_THEME[name] ?? name;
const pad2 = (n) => String(n).padStart(2, "0");
const fmtDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const WEEKDAYS = ["\u5468\u65E5", "\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D"];
const FLY_EFFECT = {
  "\u7984": (t) => `${t}\u5F97\u7984\uFF0C\u673A\u4F1A\u4E0E\u8D44\u6E90\u5BB9\u6613\u5F80\u8FD9\u91CC\u6D41`,
  "\u6743": (t) => `${t}\u5F97\u6743\uFF0C\u638C\u63A7\u529B\u4E0E\u4E3B\u52A8\u6743\u589E\u5F3A`,
  "\u79D1": (t) => `${t}\u5F97\u79D1\uFF0C\u540D\u58F0\u3001\u8D35\u4EBA\u4E0E\u6587\u4E66\u52A9\u529B`,
  "\u5FCC": (t) => `${t}\u89C1\u5FCC\uFF0C\u963B\u529B\u4E0E\u8BFE\u9898\u96C6\u4E2D\uFF0C\u5B9C\u7559\u4F59\u5730`
};
function flyEdgesOf(chart, fromPalace) {
  const opposite = oppositePalace(chart, fromPalace);
  return flyingMutagen(chart, fromPalace).map((f) => {
    const kind = f.toPalace === fromPalace ? "\u81EA\u5316" : f.toPalace === opposite ? "\u51B2\u5BAB" : "\u5316\u5165";
    const natal = chart.sihua.find((s) => s.star === f.star);
    let note = kind === "\u81EA\u5316" ? `${f.star}\u5316${f.mutagen}\u56DE\u672C\u5BAB\uFF08\u81EA\u5316\uFF09\uFF1A${themeOf(fromPalace)}\u7684\u80FD\u91CF\u81EA\u7ED9\u81EA\u8DB3` + (f.mutagen === "\u5FCC" ? "\uFF0C\u5316\u5FCC\u81EA\u5316\u66F4\u50CF\u81EA\u6211\u6D88\u8017\u3001\u60F3\u5F97\u591A\u505A\u5F97\u7D2F\uFF0C\u5B9C\u5916\u653E\u6C42\u52A9" : "\uFF0C\u81EA\u5DF1\u5C31\u80FD\u628A\u4E8B\u60C5\u8F6C\u8D77\u6765") : kind === "\u51B2\u5BAB" ? `${f.star}\u5316${f.mutagen}\u843D${f.toPalace}\u51B2\u672C\u5BAB\u5BF9\u5BAB\uFF1A${themeOf(f.toPalace)}\u4E0E${themeOf(fromPalace)}\u4E92\u76F8\u7275\u52A8` + (f.mutagen === "\u5FCC" ? "\uFF0C\u5316\u5FCC\u51B2\u5BAB\u6700\u6613\u5728\u5BF9\u5BAB\u9886\u57DF\u8D77\u6CE2\u6298" : "\uFF0C\u5BF9\u5BAB\u9886\u57DF\u4F1A\u88AB\u987A\u52BF\u5E26\u52A8") : `${f.star}\u5316${f.mutagen}\u5165${f.toPalace}\uFF1A${FLY_EFFECT[f.mutagen]?.(themeOf(f.toPalace)) ?? ""}`;
    if (natal) {
      note += `\uFF1B\u4E0E\u751F\u5E74${natal.star}${natal.mutagen}\uFF08\u5165${natal.palace}\uFF09\u540C\u661F\u53E0\u52A0\uFF0C\u8BE5\u661F\u88AB\u518D\u6B21\u5F15\u52A8`;
    }
    return { ...f, kind, note };
  });
}
async function flyingStars(ctx, args, enhance) {
  const chart = castChart(args);
  const palace = palaceOf(chart, args.palace) ? args.palace : "\u547D\u5BAB";
  const p = palaceOf(chart, palace);
  const stem = p.stemBranch.slice(0, 1);
  const flies = flyEdgesOf(chart, palace);
  const network = chart.palaces.flatMap((x) => flyEdgesOf(chart, x.name));
  const incoming = network.filter((e) => e.toPalace === palace && e.fromPalace !== palace);
  const selfHua = flies.filter((f) => f.kind === "\u81EA\u5316");
  const chong = flies.filter((f) => f.kind === "\u51B2\u5BAB");
  const luFly = flies.find((f) => f.mutagen === "\u7984");
  const jiFly = flies.find((f) => f.mutagen === "\u5FCC");
  const incomingJi = incoming.filter((e) => e.mutagen === "\u5FCC");
  const incomingLu = incoming.filter((e) => e.mutagen === "\u7984");
  const stars = majorStarsOf(chart, palace).stars;
  const citations = dedupeCitations([
    await citeNode(ctx, palace),
    ...await Promise.all(stars.map((s) => citeNode(ctx, `${s}\u5728${palace}`))),
    ...await Promise.all(flies.map((f) => citeNode(
      ctx,
      `\u5316${f.mutagen}\u5165${f.toPalace}`,
      `${palace}\u98DE${f.star}\u5316${f.mutagen}\u5165${f.toPalace}\uFF08${f.kind}\uFF09`
    ))),
    ...await Promise.all(incoming.filter((e) => e.mutagen === "\u5FCC" || e.mutagen === "\u7984").map((e) => citeNode(
      ctx,
      `\u5316${e.mutagen}\u5165${palace}`,
      `${e.fromPalace}\u98DE${e.star}\u5316${e.mutagen}\u5165${palace}`
    )))
  ], 14);
  const facts = [
    `${palace}\uFF08${p.stemBranch}\uFF0C${themeOf(palace)}\uFF09\u4E3B\u661F${stars.join("\u3001") || "\u65E0\uFF08\u501F\u5BF9\u5BAB\uFF09"}\uFF0C\u5BAB\u5E72${stem}\u98DE\u5316\uFF1A` + flies.map((f) => `${f.star}\u5316${f.mutagen}\u5165${f.toPalace}\uFF08${f.kind}\uFF09`).join("\u3001") + "\u3002",
    ...flies.map((f) => `${palace}\u98DE\u5316\xB7${f.kind}\uFF1A${f.note}\u3002`),
    incoming.length ? `\u5316\u5165${palace}\uFF1A${incoming.map((e) => `${e.fromPalace}\u98DE${e.star}\u5316${e.mutagen}`).join("\u3001")}\u2014\u2014${incomingLu.length ? `\u7984\u4ECE${incomingLu.map((e) => e.fromPalace).join("\u3001")}\u6765\uFF0C` : ""}${incomingJi.length ? `\u5FCC\u4ECE${incomingJi.map((e) => e.fromPalace).join("\u3001")}\u6765\uFF0C\u8BE5\u5BAB\u8BFE\u9898\u591A\u7531\u8FD9\u4E9B\u9886\u57DF\u5F15\u52A8` : "\u65E0\u98DE\u5FCC\u5165\u672C\u5BAB\uFF0C\u8BFE\u9898\u4E0D\u7B97\u96C6\u4E2D"}\u3002` : `\u65E0\u5176\u4ED6\u5BAB\u98DE\u5316\u843D\u5165${palace}\uFF0C\u8BE5\u5BAB\u76F8\u5BF9\u72EC\u7ACB\u3002`,
    `\u751F\u5E74\u56DB\u5316\uFF1A${chart.sihua.map((s) => `${s.star}${s.mutagen}\u5165${s.palace}`).join("\uFF1B")}\uFF08\u4E0E\u98DE\u5316\u540C\u661F\u53E0\u52A0\u5904\u5DF2\u5728\u9010\u6761\u8BF4\u660E\u6807\u6CE8\uFF09\u3002`
  ];
  const reasoning = {
    found: citations.length > 0,
    title: `\u98DE\u661F\u6A21\u62DF \xB7 ${palace}`,
    facts: facts.slice(0, 12),
    steps: [
      `\u98DE\u661F\u8DEF\u7531\uFF1A${palace}\u5BAB\u5E72${stem}\u6309\u5341\u5929\u5E72\u56DB\u5316\u8868\u98DE\u5316\u56DB\u5316\uFF0C\u9010\u6761\u5B9A\u4F4D\u843D\u5BAB\u5E76\u5206\u81EA\u5316/\u5316\u5165/\u51B2\u5BAB`,
      `\u6574\u76D8\u7F51\u7EDC\uFF1A12 \u5BAB\u5171 ${network.length} \u6761\u98DE\u5316\u8FB9\uFF1B\u5316\u5165${palace} ${incoming.length} \u6761\uFF08\u98DE\u7984 ${incomingLu.length}\u3001\u98DE\u5FCC ${incomingJi.length}\uFF09`,
      `\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D ${citations.length} \u6761\uFF08\u5BAB\u4F4D/\u843D\u5BAB\u65AD\u8BED/\u56DB\u5316\u843D\u5BAB\u65AD\u8BED\uFF09`
    ],
    conclusion: [
      `${palace}\u5BAB\u5E72${stem}\u98DE\u5316\uFF1A${flies.map((f) => `${f.star}\u5316${f.mutagen}\u5165${f.toPalace}`).join("\u3001")}\u3002`,
      luFly ? `\u98DE\u7984\u5165${luFly.toPalace}\uFF1A${FLY_EFFECT["\u7984"](themeOf(luFly.toPalace))}\uFF0C\u8FD9\u662F${themeOf(palace)}\u6700\u5BB9\u6613\u501F\u529B\u7684\u65B9\u5411\u3002` : "",
      jiFly ? `\u98DE\u5FCC\u5165${jiFly.toPalace}\uFF08${jiFly.kind}\uFF09\uFF1A${jiFly.note}\u3002` : "",
      selfHua.length ? `\u81EA\u5316 ${selfHua.length} \u5904\uFF08${selfHua.map((f) => `${f.star}\u5316${f.mutagen}`).join("\u3001")}\uFF09\uFF0C\u8BE5\u5BAB\u80FD\u91CF\u56DE\u6D41\u81EA\u8EAB\u3002` : "\u65E0\u81EA\u5316\uFF0C\u8BE5\u5BAB\u80FD\u91CF\u4E3B\u8981\u5411\u5916\u6D41\u52A8\u3002",
      chong.length ? `\u51B2\u5BAB ${chong.length} \u5904\uFF08${chong.map((f) => `${f.star}\u5316${f.mutagen}\u51B2${f.toPalace}`).join("\u3001")}\uFF09\uFF0C\u4E0E\u5BF9\u5BAB\u7275\u52A8\u660E\u663E\u3002` : "",
      "\u98DE\u661F\u4E3A\u80FD\u91CF\u6D41\u5411\u7684\u4F20\u7EDF\u8BFB\u6CD5\uFF0C\u53EA\u8C08\u503E\u5411\uFF1B\u5207\u6362\u5BAB\u4F4D\u53EF\u9010\u5BAB\u63A8\u6F14\uFF0C\u6574\u76D8\u7F51\u7EDC\u770B\u5168\u76D8\u6D41\u5411\u3002"
    ].filter(Boolean).join("\n\n"),
    citations,
    nodes: [],
    connections: [],
    path: [],
    ancient: { total: 0, items: [] },
    classNotes: { total: 0, items: [] }
  };
  const aiReasoning = await enhance(
    reasoning,
    `\u7528\u98DE\u661F\u6A21\u62DF\u5668\u8BB2\u8BB2\u6211\u7684${palace}\uFF1A\u5BAB\u5E72${stem}\u98DE\u5316\u56DB\u5316\u843D\u5BAB\u3001\u81EA\u5316/\u5316\u5165/\u51B2\u5BAB\u5206\u522B\u610F\u5473\u7740\u4EC0\u4E48\uFF0C\u54EA\u4E9B\u5BAB\u98DE\u7984\u98DE\u5FCC\u5165${palace}\uFF0C\u7ED3\u5408\u4E09\u65B9\u56DB\u6B63\u4E0E\u751F\u5E74\u56DB\u5316\u7EFC\u5408\u770B\uFF0C\u53EA\u8C08\u503E\u5411`
  );
  return {
    palace,
    stem,
    stemBranch: p.stemBranch,
    theme: themeOf(palace),
    stars,
    flies,
    incoming,
    network,
    reasoning: aiReasoning
  };
}
const MATTER_ROUTES = [
  { re: /创业|开店|做生意|合伙/, label: "\u521B\u4E1A\u7ECF\u8425", palaces: ["\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB", "\u8FC1\u79FB\u5BAB"] },
  { re: /换工作|跳槽|离职|入职|升职|转行|工作|职业|事业/, label: "\u4E8B\u4E1A\u5DE5\u4F5C", palaces: ["\u5B98\u7984\u5BAB", "\u8FC1\u79FB\u5BAB", "\u8D22\u5E1B\u5BAB"] },
  { re: /结婚|婚|感情|恋爱|对象|分手|复合/, label: "\u611F\u60C5\u5A5A\u59FB", palaces: ["\u592B\u59BB\u5BAB", "\u798F\u5FB7\u5BAB", "\u547D\u5BAB"] },
  { re: /买房|卖房|搬家|租房|装修|房产/, label: "\u5BB6\u5B85\u8D44\u4EA7", palaces: ["\u7530\u5B85\u5BAB", "\u8FC1\u79FB\u5BAB", "\u8D22\u5E1B\u5BAB"] },
  { re: /投资|理财|股票|基金|借钱|贷款/, label: "\u94B1\u8D22\u6295\u8D44", palaces: ["\u8D22\u5E1B\u5BAB", "\u7530\u5B85\u5BAB", "\u5B98\u7984\u5BAB"] },
  { re: /考试|升学|考研|留学|学习|考证/, label: "\u5B66\u4E1A\u8003\u8BD5", palaces: ["\u7236\u6BCD\u5BAB", "\u5B98\u7984\u5BAB", "\u547D\u5BAB"] },
  { re: /出国|移民|远行|旅行|城市/, label: "\u5916\u51FA\u8FC1\u79FB", palaces: ["\u8FC1\u79FB\u5BAB", "\u547D\u5BAB", "\u5B98\u7984\u5BAB"] },
  { re: /生孩子|备孕|子女/, label: "\u5B50\u5973\u7F18\u5206", palaces: ["\u5B50\u5973\u5BAB", "\u592B\u59BB\u5BAB", "\u798F\u5FB7\u5BAB"] }
];
const CHANGE_RE = /换|跳|创业|结婚|搬|买|卖|出国|转|离|新|进|攻|扩|辞|分手|开始|尝试|闯/;
const STEADY_RE = /留|守|等|继续|不|稳|缓|观望|维持|原地|现状|拖|迟/;
function yearSignals(chart, input, year, targets) {
  const period = periodFortune(input, `${year}-06-15`);
  const yearly = period.yearly;
  const decadal = period.decadal;
  const lines = [];
  const palaces = /* @__PURE__ */ new Set();
  let trigger = 0;
  let change = 0;
  if (yearly) {
    if (targets.includes(yearly.palace)) {
      trigger += 12;
      palaces.add(yearly.palace);
      lines.push(`\u6D41\u5E74\u547D\u5BAB\u843D${yearly.palace}\uFF08${themeOf(yearly.palace)}\uFF09\uFF0C\u8BE5\u5E74\u4E3B\u9898\u6B63\u5BF9\u4E8B\u9879\u9886\u57DF`);
    }
    if (["\u8FC1\u79FB\u5BAB", "\u5B98\u7984\u5BAB"].includes(yearly.palace)) change += 10;
    for (const m of yearly.mutagen) {
      if (targets.includes(m.palace)) {
        const w = m.mutagen === "\u7984" ? 16 : m.mutagen === "\u6743" ? 12 : m.mutagen === "\u79D1" ? 10 : -18;
        trigger += w;
        palaces.add(m.palace);
        lines.push(`\u6D41\u5E74${m.star}\u5316${m.mutagen}\u5165${m.palace}\uFF08${themeOf(m.palace)}${m.mutagen === "\u5FCC" ? "\u89C1\u5FCC\u3001\u963B\u529B\u8BFE\u9898" : "\u5F97\u52A9\u529B"}\uFF09`);
        if (m.mutagen === "\u7984" || m.mutagen === "\u6743") change += 8;
      }
      if (m.mutagen === "\u5FCC") {
        const opp = oppositePalace(chart, m.palace);
        if (targets.includes(opp) && !targets.includes(m.palace)) {
          trigger -= 8;
          palaces.add(opp);
          lines.push(`\u6D41\u5E74${m.star}\u5316\u5FCC\u5728${m.palace}\u51B2${opp}\uFF0C\u95F4\u63A5\u7275\u52A8\u4E8B\u9879\u9886\u57DF`);
        }
        if (["\u547D\u5BAB", "\u8FC1\u79FB\u5BAB"].includes(m.palace)) change -= 12;
      }
    }
  }
  if (decadal && targets.includes(decadal.palace)) {
    trigger += 6;
    lines.push(`\u6240\u5904\u5927\u9650\u884C\u81F3${decadal.palace}\uFF0C\u5341\u5E74\u80CC\u666F\u4E0E\u4E8B\u9879\u9886\u57DF\u540C\u9891`);
  }
  return {
    trigger,
    change,
    lines,
    stemBranch: yearly?.stemBranch ?? "",
    yearlyMing: yearly?.palace ?? "",
    palaces: [...palaces]
  };
}
async function decisionSandbox(ctx, args, enhance) {
  const chart = castChart(args);
  const input = { date: args.date, time: args.time, gender: args.gender, city: args.city };
  const route = MATTER_ROUTES.find((r) => r.re.test(args.matter)) ?? { label: "\u7EFC\u5408\u4E8B\u9879", palaces: ["\u547D\u5BAB", "\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB"] };
  const targets = route.palaces;
  const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  const years = Array.from({ length: args.windowYears }, (_, i) => currentYear + i);
  const signals = years.map((year) => ({ year, ...yearSignals(chart, input, year, targets) }));
  const options = args.options.map((text) => {
    const style = CHANGE_RE.test(text) && !STEADY_RE.test(text) ? "\u53D8\u52A8\u578B" : STEADY_RE.test(text) && !CHANGE_RE.test(text) ? "\u7A33\u5B88\u578B" : "\u4E2D\u6027";
    const yearScores = signals.map((s) => {
      const styleAdj = style === "\u53D8\u52A8\u578B" ? s.change : style === "\u7A33\u5B88\u578B" ? -s.change * 0.6 : s.change * 0.3;
      const score = Math.max(5, Math.min(95, Math.round(50 + s.trigger * 0.7 + styleAdj)));
      return {
        year: s.year,
        stemBranch: s.stemBranch,
        yearlyMing: s.yearlyMing,
        score,
        lines: s.lines
      };
    });
    const ranked = [...yearScores].sort((a, b) => b.score - a.score);
    const best = ranked.slice(0, 2);
    const worst = ranked[ranked.length - 1];
    const avg = Math.round(yearScores.reduce((a, y) => a + y.score, 0) / yearScores.length);
    const pros = [];
    const risks = [];
    if (best[0]) {
      pros.push(`${best.map((b) => `${b.year}\u5E74`).join("\u3001")}\u662F\u76F8\u5BF9\u987A\u7684\u7A97\u53E3\uFF08\u53C2\u8003\u5206 ${best.map((b) => b.score).join("/")}\uFF09` + (best[0].lines[0] ? `\uFF1A${best[0].lines[0]}` : ""));
    }
    pros.push(style === "\u53D8\u52A8\u578B" ? "\u8BE5\u9009\u9879\u5C5E\u53D8\u52A8\u578B\uFF0C\u5403\u6D41\u5E74\u53D8\u52A8\u4FE1\u53F7\uFF08\u547D\u5BAB\u843D\u8FC1\u79FB/\u5B98\u7984\u3001\u7984\u6743\u5165\u76F8\u5173\u5BAB\u7684\u5E74\u4EFD\u66F4\u987A\uFF09" : style === "\u7A33\u5B88\u578B" ? "\u8BE5\u9009\u9879\u5C5E\u7A33\u5B88\u578B\uFF0C\u53D8\u52A8\u4FE1\u53F7\u5F31\u3001\u5316\u5FCC\u5E74\u4EFD\u53CD\u800C\u66F4\u9002\u5408\u5B88\u6210\u84C4\u529B" : "\u8BE5\u9009\u9879\u504F\u4E2D\u6027\uFF0C\u4E3B\u8981\u770B\u4E8B\u9879\u9886\u57DF\u672C\u8EAB\u7684\u89E6\u53D1\u5F3A\u5F31");
    if (worst.score < 45) {
      risks.push(`${worst.year}\u5E74\u53C2\u8003\u5206\u6700\u4F4E\uFF08${worst.score}\uFF09` + (worst.lines.find((l) => l.includes("\u5FCC")) ? `\uFF1A${worst.lines.find((l) => l.includes("\u5FCC"))}` : "\uFF0C\u8BE5\u5E74\u63A8\u8FDB\u5B9C\u7559\u4F59\u5730"));
    }
    const jiYears = signals.filter((s) => s.lines.some((l) => l.includes("\u5316\u5FCC") || l.includes("\u89C1\u5FCC")));
    if (jiYears.length) {
      risks.push(`\u5316\u5FCC\u7275\u52A8\u5E74\u4EFD\uFF1A${jiYears.map((s) => s.year).join("\u3001")}\uFF0C\u8FD9\u4E9B\u5E74\u4EFD\u505A\u51B3\u5B9A\u5B9C\u591A\u7559\u7F13\u51B2\u3001\u5FCC\u51B2\u52A8`);
    } else {
      risks.push("\u65F6\u95F4\u7A97\u5185\u65E0\u5316\u5FCC\u76F4\u843D\u4E8B\u9879\u76F8\u5173\u5BAB\uFF0C\u8282\u594F\u76F8\u5BF9\u5E73\u7A33\uFF0C\u98CE\u9669\u66F4\u591A\u6765\u81EA\u73B0\u5B9E\u53D8\u91CF");
    }
    return {
      text,
      style,
      avgScore: avg,
      bestYears: best.map((b) => b.year),
      yearScores,
      pros,
      risks,
      palaces: [...new Set(signals.flatMap((s) => s.palaces))]
    };
  });
  const rankedOptions = [...options].sort((a, b) => b.avgScore - a.avgScore);
  const lead = rankedOptions[0];
  const gap = rankedOptions.length > 1 ? lead.avgScore - rankedOptions[1].avgScore : 0;
  const citeRaw = [
    ...await Promise.all(targets.map((t) => citeNode(ctx, t)))
  ];
  for (const s of signals) {
    const period = periodFortune(input, `${s.year}-06-15`);
    for (const m of period.yearly?.mutagen ?? []) {
      if (targets.includes(m.palace)) {
        citeRaw.push(await citeNode(
          ctx,
          `\u5316${m.mutagen}\u5165${m.palace}`,
          `${s.year}\u5E74\xB7${m.star}\u5316${m.mutagen}\u5165${m.palace}`
        ));
      }
    }
  }
  const citations = dedupeCitations(citeRaw, 14);
  const facts = [
    `\u7EA0\u7ED3\u4E8B\u9879\u300C${args.matter}\u300D\u8DEF\u7531\u4E3A${route.label}\uFF0C\u76F8\u5173\u5BAB\u4F4D ${targets.join("\u3001")}\uFF08${targets.map(themeOf).join("\u3001")}\uFF09\u3002`,
    `\u65F6\u95F4\u7A97 ${years[0]}\u2013${years[years.length - 1]} \u5E74\u9010\u5E74\u4FE1\u53F7\uFF1A
` + signals.map((s) => `${s.year}\u5E74\u6D41\u5E74${s.stemBranch}\u3001\u547D\u5BAB\u843D${s.yearlyMing}\uFF0C\u9886\u57DF\u89E6\u53D1\u5206${s.trigger}\u3001\u53D8\u52A8\u4FE1\u53F7${s.change}` + (s.lines.length ? `\uFF08${s.lines.join("\uFF1B")}\uFF09` : "\uFF08\u56DB\u5316\u672A\u76F4\u843D\u76F8\u5173\u5BAB\uFF09")).join("\n"),
    ...options.map((o) => `\u9009\u9879\u300C${o.text}\u300D\uFF08${o.style}\uFF09\uFF1A\u5747\u5206${o.avgScore}\uFF0C\u6700\u4F73\u7A97\u53E3${o.bestYears.join("\u3001")}\u5E74\uFF1B\u5229\uFF1A${o.pros.join("\uFF1B")}\uFF1B\u98CE\u9669\uFF1A${o.risks.join("\uFF1B")}`)
  ];
  const reasoning = {
    found: citations.length > 0,
    title: `\u51B3\u7B56\u6C99\u76D8 \xB7 ${route.label}`,
    facts: facts.slice(0, 10),
    steps: [
      `\u51B3\u7B56\u8DEF\u7531\uFF1A\u4E8B\u9879\u300C${args.matter}\u300D\u2192 ${route.label}\uFF08\u76F8\u5173\u5BAB ${targets.join("\u3001")}\uFF09`,
      `\u9010\u5E74\u63A8\u6F14 ${years[0]}\u2013${years[years.length - 1]} \u5E74\u5927\u9650/\u6D41\u5E74\u56DB\u5316\u843D\u76F8\u5173\u5BAB\uFF0C\u8BA1\u9886\u57DF\u89E6\u53D1\u5206\u4E0E\u53D8\u52A8\u4FE1\u53F7`,
      "\u9009\u9879\u6309\u6587\u672C\u5173\u952E\u8BCD\u5206\u53D8\u52A8\u578B/\u7A33\u5B88\u578B/\u4E2D\u6027\uFF0C\u5206\u522B\u5403\u53D8\u52A8\u4FE1\u53F7\u7684\u6B63/\u53CD\u5411\uFF1B\u53C2\u8003\u5206=50+\u89E6\u53D1\xD70.7+\u98CE\u683C\u8C03\u6574\uFF0C\u94B3\u52365\u201395",
      `\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D ${citations.length} \u6761\uFF08\u76F8\u5173\u5BAB\u4F4D\u4E0E\u56DB\u5316\u843D\u5BAB\u65AD\u8BED\uFF09`
    ],
    conclusion: [
      gap >= 6 ? `\u6309\u900F\u660E\u89C4\u5219\u63A8\u6F14\uFF0C\u300C${lead.text}\u300D\u5728\u65F6\u95F4\u7A97\u5185\u76F8\u5BF9\u66F4\u987A\uFF08\u5747\u5206 ${lead.avgScore}\uFF0C\u9886\u5148 ${gap} \u5206\uFF09\uFF0C\u6700\u4F73\u7A97\u53E3\u5728 ${lead.bestYears.join("\u3001")} \u5E74\u3002` : `\u51E0\u4E2A\u9009\u9879\u7684\u53C2\u8003\u5206\u5F88\u63A5\u8FD1\uFF08\u6700\u9AD8\u300C${lead.text}\u300D\u5747\u5206 ${lead.avgScore}\uFF0C\u5DEE\u8DDD\u4EC5 ${gap} \u5206\uFF09\uFF0C\u76D8\u9762\u6CA1\u6709\u7ED9\u51FA\u5F3A\u503E\u5411\uFF0C\u66F4\u8BE5\u770B\u73B0\u5B9E\u6761\u4EF6\u4E0E\u4F60\u81EA\u5DF1\u7684\u610F\u613F\u3002`,
      ...options.map((o) => `\u300C${o.text}\u300D(${o.style}\uFF0C\u5747\u5206${o.avgScore})\uFF1A\u7A97\u53E3 ${o.bestYears.join("\u3001")} \u5E74\uFF1B${o.risks[0] ?? ""}`),
      "\u53C2\u8003\u5206\u662F\u89C4\u5219\u63A8\u6F14\u7684\u76F8\u5BF9\u6BD4\u8F83\uFF0C\u4E0D\u662F\u6210\u529F\u7387\uFF1B\u5A5A\u5AC1\u3001\u6295\u8D44\u3001\u8DF3\u69FD\u7B49\u91CD\u5927\u51B3\u5B9A\u8BF7\u7ED3\u5408\u73B0\u5B9E\u4FE1\u606F\uFF0C\u53EA\u8C08\u503E\u5411\u4E0D\u4F5C\u65AD\u8A00\u3002"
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
    `\u6211\u7EA0\u7ED3\u300C${args.matter}\u300D\uFF0C\u9009\u9879\u6709\uFF1A${args.options.map((o, i) => `${i + 1}.${o}`).join("\uFF1B")}\u3002\u7ED3\u5408\u5927\u9650\u6D41\u5E74\u5BF9\u5404\u9009\u9879\u505A\u65F6\u673A\u63A8\u6F14\u5BF9\u6BD4\uFF1A\u5229\u5F0A\u3001\u76F8\u5BF9\u987A\u7684\u7A97\u53E3\u3001\u98CE\u9669\u5E74\u4EFD\uFF0C\u53EA\u8C08\u503E\u5411\u4E0D\u4F5C\u786E\u5B9A\u6027\u65AD\u8A00\uFF0C\u4E0D\u66FF\u6211\u505A\u51B3\u5B9A`
  );
  return {
    matter: args.matter,
    routeLabel: route.label,
    targetPalaces: targets,
    years,
    options,
    reasoning: aiReasoning
  };
}
const ZERI_ROUTES = {
  "\u7ED3\u5A5A": { palaces: ["\u592B\u59BB\u5BAB", "\u798F\u5FB7\u5BAB", "\u547D\u5BAB"], yi: "\u611F\u60C5\u5A5A\u59FB" },
  "\u5F00\u4E1A": { palaces: ["\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB", "\u8FC1\u79FB\u5BAB"], yi: "\u4E8B\u4E1A\u8D22\u8FD0" },
  "\u7B7E\u7EA6": { palaces: ["\u7236\u6BCD\u5BAB", "\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB"], yi: "\u6587\u4E66\u5951\u7EA6" },
  "\u642C\u5BB6": { palaces: ["\u7530\u5B85\u5BAB", "\u8FC1\u79FB\u5BAB", "\u547D\u5BAB"], yi: "\u5BB6\u5B85\u8FC1\u79FB" },
  "\u5165\u804C": { palaces: ["\u5B98\u7984\u5BAB", "\u547D\u5BAB", "\u8FC1\u79FB\u5BAB"], yi: "\u4E8B\u4E1A\u5F00\u7AEF" },
  "\u51FA\u884C": { palaces: ["\u8FC1\u79FB\u5BAB", "\u547D\u5BAB", "\u798F\u5FB7\u5BAB"], yi: "\u5916\u51FA\u53D1\u5C55" },
  "\u5176\u4ED6": { palaces: ["\u547D\u5BAB", "\u798F\u5FB7\u5BAB", "\u5B98\u7984\u5BAB"], yi: "\u7EFC\u5408\u4E8B\u9879" }
};
async function chooseDay(ctx, args, enhance) {
  const chart = castChart(args);
  const input = { date: args.date, time: args.time, gender: args.gender, city: args.city };
  const route = ZERI_ROUTES[args.eventType] ?? ZERI_ROUTES["\u5176\u4ED6"];
  const targets = route.palaces;
  let start = /* @__PURE__ */ new Date(`${args.startDate}T12:00:00`);
  let end = /* @__PURE__ */ new Date(`${args.endDate}T12:00:00`);
  if (end < start) [start, end] = [end, start];
  const totalDays = Math.floor((end.getTime() - start.getTime()) / 864e5) + 1;
  const capped = totalDays > 62;
  const scanDays = Math.min(totalDays, 62);
  const scored = Array.from({ length: scanDays }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const dateStr = fmtDate(d);
    const period = periodFortune(input, dateStr);
    const daily = period.daily;
    const reasons = [];
    const palaces = /* @__PURE__ */ new Set();
    let score = 50;
    if (daily) {
      if (targets.includes(daily.palace)) {
        score += 10;
        palaces.add(daily.palace);
        reasons.push(`\u6D41\u65E5\u547D\u5BAB\u843D${daily.palace}\uFF08${themeOf(daily.palace)}\uFF09\uFF0C\u5F53\u65E5\u4E3B\u9898\u6B63\u5BF9${route.yi}\uFF08+10\uFF09`);
      }
      for (const m of daily.mutagen) {
        if (targets.includes(m.palace)) {
          const w = m.mutagen === "\u7984" ? 15 : m.mutagen === "\u79D1" ? 12 : m.mutagen === "\u6743" ? 10 : -18;
          score += w;
          palaces.add(m.palace);
          reasons.push(`\u6D41\u65E5${m.star}\u5316${m.mutagen}\u5165${m.palace}${m.mutagen === "\u5FCC" ? "\uFF0C\u8BE5\u9886\u57DF\u89C1\u5FCC\u5B9C\u907F" : "\uFF0C\u5F97\u52A9\u529B"}\uFF08${w > 0 ? "+" : ""}${w}\uFF09`);
        } else if (m.mutagen === "\u5FCC" && m.palace === "\u547D\u5BAB") {
          score -= 12;
          palaces.add("\u547D\u5BAB");
          reasons.push(`\u6D41\u65E5${m.star}\u5316\u5FCC\u5165\u547D\u5BAB\uFF0C\u81EA\u8EAB\u72B6\u6001\u6613\u6709\u963B\u529B\uFF08-12\uFF09`);
        } else if (m.mutagen === "\u5FCC" && oppositePalace(chart, m.palace) === "\u547D\u5BAB") {
          score -= 8;
          reasons.push(`\u6D41\u65E5${m.star}\u5316\u5FCC\u5728${m.palace}\u51B2\u547D\u5BAB\uFF08-8\uFF09`);
        } else if (m.mutagen === "\u7984" && m.palace === "\u547D\u5BAB") {
          score += 10;
          palaces.add("\u547D\u5BAB");
          reasons.push(`\u6D41\u65E5${m.star}\u5316\u7984\u5165\u547D\u5BAB\uFF0C\u81EA\u8EAB\u72B6\u6001\u987A\uFF08+10\uFF09`);
        }
      }
      const monthly = period.monthly;
      if (monthly) {
        for (const m of monthly.mutagen) {
          if (!targets.includes(m.palace)) continue;
          if (m.mutagen === "\u5FCC") {
            score -= 4;
            reasons.push(`\u6D41\u6708${m.star}\u5316\u5FCC\u5165${m.palace}\uFF0C\u5F53\u6708\u80CC\u666F\u9700\u7559\u610F\uFF08-4\uFF09`);
          }
          if (m.mutagen === "\u7984") {
            score += 4;
            reasons.push(`\u6D41\u6708${m.star}\u5316\u7984\u5165${m.palace}\uFF0C\u5F53\u6708\u80CC\u666F\u6709\u52A9\u529B\uFF08+4\uFF09`);
          }
        }
      }
    }
    if (!reasons.length) reasons.push("\u6D41\u65E5\u56DB\u5316\u672A\u76F4\u843D\u76F8\u5173\u5BAB\uFF0C\u5C5E\u5E73\u7A33\u65E5\uFF0C\u9760\u73B0\u5B9E\u5B89\u6392\u51B3\u5B9A");
    return {
      date: dateStr,
      weekday: WEEKDAYS[d.getDay()] ?? "",
      stemBranch: daily?.stemBranch ?? "",
      dailyMing: daily?.palace ?? "",
      mutagen: daily?.mutagen ?? [],
      score: Math.max(5, Math.min(98, Math.round(score))),
      reasons,
      palaces: [...palaces]
    };
  });
  const ranked = [...scored].sort((a, b) => b.score - a.score || a.date.localeCompare(b.date));
  const top = ranked.slice(0, 8).map((d, i) => ({ ...d, rank: i + 1 }));
  const avoid = ranked.slice(-3).reverse();
  const citeRaw = [
    ...await Promise.all(targets.map((t) => citeNode(ctx, t)))
  ];
  for (const d of top.slice(0, 3)) {
    for (const m of d.mutagen) {
      if (targets.includes(m.palace)) {
        citeRaw.push(await citeNode(
          ctx,
          `\u5316${m.mutagen}\u5165${m.palace}`,
          `${d.date}\xB7${m.star}\u5316${m.mutagen}\u5165${m.palace}`
        ));
      }
    }
  }
  const citations = dedupeCitations(citeRaw, 12);
  const facts = [
    `\u62E9\u65E5\u4E8B\u9879\u300C${args.eventType}\u300D\uFF08${route.yi}\uFF09\uFF0C\u76F8\u5173\u5BAB\u4F4D ${targets.join("\u3001")}\uFF1B\u5019\u9009\u8303\u56F4 ${fmtDate(start)} \u81F3 ${fmtDate(end)}` + (capped ? `\uFF0C\u8303\u56F4\u8D85\u8FC7 62 \u5929\uFF0C\u672C\u6B21\u53EA\u63A8\u7B97\u524D 62 \u5929` : `\uFF0C\u5171 ${scanDays} \u5929\u9010\u65E5\u63A8\u7B97`) + "\u3002",
    "\u6392\u540D\u524D\u5217\uFF1A\n" + top.slice(0, 5).map((d) => `${d.date} ${d.weekday} \u6D41\u65E5${d.stemBranch}\u3001\u547D\u5BAB\u843D${d.dailyMing}\uFF0C\u53C2\u8003\u5206${d.score}\uFF1A${d.reasons.join("\uFF1B")}`).join("\n"),
    "\u76F8\u5BF9\u907F\u5F00\uFF1A\n" + avoid.map((d) => `${d.date} ${d.weekday} \u53C2\u8003\u5206${d.score}\uFF1A${d.reasons.join("\uFF1B")}`).join("\n")
  ];
  const reasoning = {
    found: citations.length > 0,
    title: `\u62E9\u65E5\u52A9\u624B \xB7 ${args.eventType}`,
    facts,
    steps: [
      `\u62E9\u65E5\u8DEF\u7531\uFF1A\u300C${args.eventType}\u300D\u2192 \u76F8\u5173\u5BAB ${targets.join("\u3001")}`,
      `\u9010\u65E5\u63A8\u7B97 ${scanDays} \u5929\u6D41\u65E5\u5E72\u652F/\u547D\u5BAB/\u56DB\u5316\u843D\u5BAB\uFF1B\u8BC4\u5206\uFF1A\u6D41\u65E5\u547D\u5BAB\u843D\u76F8\u5173\u5BAB+10\u3001\u56DB\u5316\u5165\u76F8\u5173\u5BAB \u7984+15/\u79D1+12/\u6743+10/\u5FCC-18\u3001\u5316\u5FCC\u5165\u547D-12/\u51B2\u547D-8\u3001\u5316\u7984\u5165\u547D+10\u3001\u6D41\u6708\u80CC\u666F\xB14`,
      `\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D ${citations.length} \u6761\uFF08\u76F8\u5173\u5BAB\u4F4D\u4E0E\u56DB\u5316\u843D\u5BAB\u65AD\u8BED\uFF09`
    ],
    conclusion: [
      top[0] ? `\u5019\u9009\u8303\u56F4\u5185\u76F8\u5BF9\u6700\u987A\u7684\u662F ${top[0].date}\uFF08${top[0].weekday}\uFF0C\u6D41\u65E5${top[0].stemBranch}\uFF0C\u53C2\u8003\u5206 ${top[0].score}\uFF09\uFF1A${top[0].reasons[0] ?? ""}\u3002` : "\u5019\u9009\u8303\u56F4\u5185\u65E0\u53EF\u7528\u65E5\u671F\u3002",
      top.length > 1 ? `\u5176\u6B21\u53EF\u8003\u8651 ${top.slice(1, 4).map((d) => `${d.date}\uFF08${d.score}\u5206\uFF09`).join("\u3001")}\u3002` : "",
      avoid[0] ? `\u76F8\u5BF9\u907F\u5F00 ${avoid.map((d) => d.date).join("\u3001")}\uFF0C\u8FD9\u4E9B\u65E5\u5B50\u5316\u5FCC\u7275\u52A8\u76F8\u5173\u5BAB\u6216\u547D\u5BAB\u3002` : "",
      "\u53C2\u8003\u5206\u662F\u6309\u4F60\u7684\u547D\u76D8\u9010\u65E5\u63A8\u7B97\u7684\u76F8\u5BF9\u6BD4\u8F83\uFF0C\u4E0D\u662F\u9EC4\u5386\u5B9C\u5FCC\u7684\u66FF\u4EE3\uFF1B\u5927\u4E8B\u8BF7\u7ED3\u5408\u73B0\u5B9E\u5B89\u6392\u4E0E\u4F20\u7EDF\u9EC4\u5386\uFF0C\u53EA\u8C08\u503E\u5411\u3002"
    ].filter(Boolean).join("\n\n"),
    citations,
    nodes: [],
    connections: [],
    path: [],
    ancient: { total: 0, items: [] },
    classNotes: { total: 0, items: [] }
  };
  const aiReasoning = await enhance(
    reasoning,
    `\u5E2E\u6211\u62E9\u65E5\uFF1A\u4E8B\u9879\u662F${args.eventType}\uFF0C\u5019\u9009\u8303\u56F4 ${fmtDate(start)} \u5230 ${fmtDate(end)}\u3002\u7ED3\u5408\u6392\u540D\u9760\u524D\u4E0E\u9760\u540E\u7684\u65E5\u671F\u8BF4\u660E\u4E3A\u4EC0\u4E48\u987A\u3001\u4E3A\u4EC0\u4E48\u907F\u5F00\uFF0C\u53EA\u8C08\u503E\u5411\u4E0D\u4F5C\u786E\u5B9A\u6027\u65AD\u8A00`
  );
  return {
    eventType: args.eventType,
    routeLabel: route.yi,
    targetPalaces: targets,
    startDate: fmtDate(start),
    endDate: fmtDate(end),
    scannedDays: scanDays,
    capped,
    top,
    avoid,
    reasoning: aiReasoning
  };
}
const WARN_PALACES = {
  "\u547D\u5BAB": "\u9AD8",
  "\u75BE\u5384\u5BAB": "\u9AD8",
  "\u592B\u59BB\u5BAB": "\u4E2D",
  "\u8D22\u5E1B\u5BAB": "\u4E2D",
  "\u5B98\u7984\u5BAB": "\u4E2D"
};
const WARN_ADVICE = {
  "\u547D\u5BAB": "\u81EA\u8EAB\u72B6\u6001\u4E0E\u51B3\u5B9A\u5B9C\u7559\u4F59\u5730\uFF0C\u5FCC\u51B2\u52A8\u786C\u625B\u3001\u5FCC\u94BB\u725B\u89D2\u5C16",
  "\u75BE\u5384\u5BAB": "\u4F5C\u606F\u4E0E\u8EAB\u4F53\u4FE1\u53F7\u591A\u7559\u610F\uFF0C\u53EA\u4F5C\u4F53\u8D28\u503E\u5411\u53C2\u8003\uFF0C\u4E0D\u9002\u8BF7\u5C31\u533B",
  "\u592B\u59BB\u5BAB": "\u4EB2\u5BC6\u5173\u7CFB\u5FCC\u7FFB\u65E7\u8D26\u4E0E\u51B7\u6218\uFF0C\u91CD\u8981\u6C9F\u901A\u9009\u72B6\u6001\u597D\u7684\u65F6\u5019",
  "\u8D22\u5E1B\u5BAB": "\u5927\u989D\u652F\u51FA\u4E0E\u6295\u8D44\u51B3\u7B56\u5B9C\u7F13\uFF0C\u5FCC\u51B2\u52A8\u6D88\u8D39\u4E0E\u501F\u8D37\u62C5\u4FDD",
  "\u5B98\u7984\u5BAB": "\u5DE5\u4F5C\u4E0A\u5FCC\u9876\u649E\u4E0E\u4ED3\u4FC3\u8DF3\u69FD\uFF0C\u91CD\u8981\u4E8B\u9879\u7559\u4E66\u9762\u8BB0\u5F55"
};
async function fortuneWarnings(ctx, args, enhance) {
  const chart = castChart(args);
  const input = { date: args.date, time: args.time, gender: args.gender, city: args.city };
  const base = args.today ? /* @__PURE__ */ new Date(`${args.today}T12:00:00`) : /* @__PURE__ */ new Date();
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(base.getFullYear(), base.getMonth() + i, 15);
    const period = periodFortune(input, fmtDate(d));
    const monthly = period.monthly;
    const alerts = [];
    const opportunities = [];
    const palaces = /* @__PURE__ */ new Set();
    let score = 50;
    if (monthly) {
      palaces.add(monthly.palace);
      for (const m of monthly.mutagen) {
        if (m.mutagen === "\u5FCC") {
          const level2 = WARN_PALACES[m.palace];
          if (level2) {
            alerts.push({
              level: level2,
              palace: m.palace,
              text: `${m.star}\u5316\u5FCC\u5165${m.palace}\uFF08${themeOf(m.palace)}\uFF09\uFF1A${WARN_ADVICE[m.palace] ?? "\u8BE5\u9886\u57DF\u5B9C\u7559\u4F59\u5730"}`
            });
            palaces.add(m.palace);
            score -= level2 === "\u9AD8" ? 18 : 12;
          } else if (oppositePalace(chart, m.palace) === "\u547D\u5BAB") {
            alerts.push({
              level: "\u4E2D",
              palace: "\u547D\u5BAB",
              text: `${m.star}\u5316\u5FCC\u5728${m.palace}\u51B2\u547D\u5BAB\uFF1A${WARN_ADVICE["\u547D\u5BAB"]}`
            });
            palaces.add("\u547D\u5BAB");
            score -= 10;
          }
        }
        if (m.mutagen === "\u7984" && ["\u8D22\u5E1B\u5BAB", "\u5B98\u7984\u5BAB", "\u547D\u5BAB"].includes(m.palace)) {
          opportunities.push(`${m.star}\u5316\u7984\u5165${m.palace}\uFF08${themeOf(m.palace)}\u5F97\u7984\uFF0C\u9002\u5408\u987A\u52BF\u63A8\u8FDB\uFF09`);
          palaces.add(m.palace);
          score += 14;
        }
        if (m.mutagen === "\u79D1" && ["\u5B98\u7984\u5BAB", "\u7236\u6BCD\u5BAB", "\u547D\u5BAB"].includes(m.palace)) {
          opportunities.push(`${m.star}\u5316\u79D1\u5165${m.palace}\uFF08\u540D\u58F0\u6587\u4E66\u5F97\u52A9\u529B\uFF09`);
          score += 8;
        }
        if (m.mutagen === "\u6743" && ["\u5B98\u7984\u5BAB", "\u547D\u5BAB"].includes(m.palace)) {
          opportunities.push(`${m.star}\u5316\u6743\u5165${m.palace}\uFF08\u638C\u63A7\u529B\u589E\u5F3A\uFF0C\u5B9C\u4E3B\u52A8\u63A8\u8FDB\uFF09`);
          score += 8;
        }
      }
      if (monthly.palace === "\u75BE\u5384\u5BAB" || monthly.palace === "\u592B\u59BB\u5BAB") {
        alerts.push({
          level: "\u4E2D",
          palace: monthly.palace,
          text: `\u6D41\u6708\u547D\u5BAB\u884C\u81F3${monthly.palace}\uFF0C\u672C\u6708\u4E3B\u9898\u843D\u5728${themeOf(monthly.palace)}\uFF0C\u591A\u82B1\u5FC3\u601D\u7ECF\u8425`
        });
        score -= 5;
      }
    }
    const hasHigh = alerts.some((a) => a.level === "\u9AD8");
    const level = hasHigh ? "\u9700\u7559\u610F" : alerts.length ? "\u5E73\u4E2D\u6709\u614E" : opportunities.length ? "\u987A\u52BF\u6708" : "\u5E73\u7A33";
    return {
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      label: `${d.getFullYear()}\u5E74${d.getMonth() + 1}\u6708`,
      stemBranch: monthly?.stemBranch ?? "",
      monthlyMing: monthly?.palace ?? "",
      mutagen: monthly?.mutagen ?? [],
      score: Math.max(5, Math.min(95, Math.round(score))),
      level,
      alerts,
      opportunities,
      caution: alerts[0]?.text ?? (opportunities[0] ? `\u673A\u4F1A\u6708\uFF1A${opportunities[0]}\uFF0C\u987A\u52BF\u800C\u4E3A\u5373\u53EF` : "\u65E0\u5316\u5FCC\u76F4\u843D\u5173\u952E\u5BAB\uFF0C\u6309\u5E38\u89C4\u8282\u594F\u63A8\u8FDB\u5373\u53EF"),
      palaces: [...palaces]
    };
  });
  const warnMonths = months.filter((m) => m.level === "\u9700\u7559\u610F" || m.level === "\u5E73\u4E2D\u6709\u614E");
  const goodMonths = months.filter((m) => m.level === "\u987A\u52BF\u6708");
  const citeRaw = [];
  for (const m of months) {
    for (const a of m.alerts) {
      const ji = m.mutagen.find((x) => x.mutagen === "\u5FCC");
      if (ji) {
        citeRaw.push(await citeNode(
          ctx,
          `\u5316\u5FCC\u5165${ji.palace}`,
          `${m.label}\xB7${ji.star}\u5316\u5FCC\u5165${ji.palace}`
        ));
      }
      void a;
    }
    for (const x of m.mutagen) {
      if (x.mutagen === "\u7984" && ["\u8D22\u5E1B\u5BAB", "\u5B98\u7984\u5BAB", "\u547D\u5BAB"].includes(x.palace)) {
        citeRaw.push(await citeNode(
          ctx,
          `\u5316\u7984\u5165${x.palace}`,
          `${m.label}\xB7${x.star}\u5316\u7984\u5165${x.palace}`
        ));
      }
    }
  }
  citeRaw.push(await citeNode(ctx, "\u6D41\u6708"));
  const citations = dedupeCitations(citeRaw, 14);
  const facts = [
    `\u672A\u6765 12 \u4E2A\u6708\uFF08${months[0]?.label} \u81F3 ${months[11]?.label}\uFF09\u9010\u6708\u6D41\u6708\u63A8\u7B97\uFF1A\u9884\u8B66\u6708 ${warnMonths.length} \u4E2A\uFF08${warnMonths.map((m) => `${m.label}\xB7${m.level}`).join("\u3001") || "\u65E0"}\uFF09\uFF0C\u987A\u52BF\u6708 ${goodMonths.length} \u4E2A\uFF08${goodMonths.map((m) => m.label).join("\u3001") || "\u65E0"}\uFF09\u3002`,
    "\u9010\u6708\u660E\u7EC6\uFF1A\n" + months.map((m) => `${m.label} \u6D41\u6708${m.stemBranch}\u3001\u547D\u5BAB\u843D${m.monthlyMing}\u3001${m.level}\uFF08\u53C2\u8003\u5206${m.score}\uFF09` + (m.alerts.length ? `\uFF1B\u9884\u8B66\uFF1A${m.alerts.map((a) => a.text).join("\uFF1B")}` : "") + (m.opportunities.length ? `\uFF1B\u673A\u4F1A\uFF1A${m.opportunities.join("\uFF1B")}` : "")).join("\n")
  ];
  const reasoning = {
    found: citations.length > 0,
    title: "\u8FD0\u52BF\u9884\u8B66 \xB7 \u672A\u676512\u4E2A\u6708",
    facts,
    steps: [
      "\u9884\u8B66\u8DEF\u7531\uFF1A\u672A\u6765 12 \u4E2A\u6708\u9010\u6708\u63A8\u7B97\u6D41\u6708\u5E72\u652F/\u547D\u5BAB/\u56DB\u5316\u843D\u5BAB\uFF08\u6BCF\u6708 15 \u65E5\u53D6\u6837\uFF0C\u6D41\u6708\u4EE5\u519C\u5386\u6708\u8BA1\uFF09",
      "\u9884\u8B66\u89C4\u5219\uFF1A\u5316\u5FCC\u5165\u547D/\u75BE\u5384\u4E3A\u9AD8\u3001\u5165\u592B\u59BB/\u8D22\u5E1B/\u5B98\u7984\u6216\u51B2\u547D\u4E3A\u4E2D\uFF0C\u6D41\u6708\u547D\u5BAB\u843D\u75BE\u5384/\u592B\u59BB\u52A0\u6CE8\uFF1B\u5316\u7984\u5165\u8D22/\u5B98/\u547D\u3001\u5316\u79D1\u5316\u6743\u5165\u5173\u952E\u5BAB\u8BB0\u673A\u4F1A",
      `\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D ${citations.length} \u6761\uFF08\u6D41\u6708\u8282\u70B9\u4E0E\u56DB\u5316\u843D\u5BAB\u65AD\u8BED\uFF09`
    ],
    conclusion: [
      warnMonths.length ? `\u672A\u6765 12 \u4E2A\u6708\u91CC\uFF0C${warnMonths.map((m) => m.label).join("\u3001")} \u662F\u9700\u8981\u591A\u7559\u610F\u7684\u6708\u4EFD\uFF08${warnMonths[0]?.alerts[0]?.text ?? ""}\uFF09\u3002` : "\u672A\u6765 12 \u4E2A\u6708\u65E0\u5316\u5FCC\u76F4\u843D\u5173\u952E\u5BAB\u7684\u6708\u4EFD\uFF0C\u6574\u4F53\u8282\u594F\u504F\u5E73\u7A33\u3002",
      goodMonths.length ? `${goodMonths.map((m) => m.label).join("\u3001")} \u662F\u987A\u52BF\u6708\uFF0C\u9002\u5408\u628A\u91CD\u8981\u4E8B\u9879\u6392\u5728\u8FD9\u4E9B\u6708\u4EFD\u63A8\u8FDB\u3002` : "\u672A\u6765 12 \u4E2A\u6708\u65E0\u7279\u522B\u7A81\u51FA\u7684\u987A\u52BF\u6708\uFF0C\u9760\u65E5\u5E38\u79EF\u7D2F\u63A8\u8FDB\u5373\u53EF\u3002",
      "\u9884\u8B66\u662F\u6D41\u6708\u56DB\u5316\u89E6\u53D1\u7684\u503E\u5411\u63D0\u9192\uFF0C\u4E0D\u662F\u707E\u7978\u9884\u6D4B\uFF1B\u5065\u5EB7\u53EA\u4F5C\u4F53\u8D28\u503E\u5411\u53C2\u8003\uFF0C\u4E0D\u9002\u8BF7\u5C31\u533B\u3002\u51FA\u751F\u4FE1\u606F\u4E0E\u9884\u8B66\u7ED3\u679C\u5747\u4E0D\u4FDD\u5B58\uFF0C\u7EAF\u5F53\u6B21\u8BA1\u7B97\u3002"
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
    "\u5E2E\u6211\u770B\u672A\u676512\u4E2A\u6708\u7684\u8FD0\u52BF\u9884\u8B66\uFF1A\u54EA\u4E9B\u6708\u4EFD\u5316\u5FCC\u7275\u52A8\u5173\u952E\u5BAB\u8981\u7559\u610F\u3001\u54EA\u4E9B\u6708\u4EFD\u987A\u52BF\u9002\u5408\u63A8\u8FDB\u91CD\u8981\u4E8B\u9879\uFF0C\u9010\u6708\u53EA\u8C08\u503E\u5411\u4E0E\u6CE8\u610F\u4E8B\u9879\uFF0C\u4E0D\u4F5C\u707E\u7978\u6216\u786E\u5B9A\u6027\u65AD\u8A00"
  );
  return { months, warnCount: warnMonths.length, goodCount: goodMonths.length, reasoning: aiReasoning };
}
export {
  chooseDay,
  decisionSandbox,
  flyingStars,
  fortuneWarnings
};
