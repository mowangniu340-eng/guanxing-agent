// 由 Space 版 server/src/report.ts 同源转译（逻辑不变），接口层见 cf-ctx.js。
import { chartSubgraph, getNode } from "./graph-reasoning.js";
const DISCLAIMER = "\u672C\u62A5\u544A\u4E3A\u4F20\u7EDF\u6587\u5316\u5B66\u4E60\u4E0E\u5A31\u4E50\u53C2\u8003\uFF0C\u4E0D\u6784\u6210\u533B\u7597\u3001\u6295\u8D44\u3001\u5A5A\u5AC1\u7B49\u91CD\u5927\u51B3\u7B56\u4F9D\u636E\u3002";
const THEME_PALACES = {
  "\u672C\u547D\u603B\u89C8": ["\u547D\u5BAB", "\u798F\u5FB7\u5BAB", "\u8FC1\u79FB\u5BAB"],
  "\u4E8B\u4E1A\u8D22\u8FD0": ["\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB", "\u7530\u5B85\u5BAB"],
  "\u611F\u60C5\u5A5A\u59FB": ["\u592B\u59BB\u5BAB", "\u798F\u5FB7\u5BAB"],
  "\u5065\u5EB7": ["\u75BE\u5384\u5BAB"],
  "\u5927\u9650\u6D41\u5E74": ["\u547D\u5BAB", "\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB"]
};
const THEME_TIPS = {
  "\u5065\u5EB7": "\u75BE\u5384\u5BAB\u4EC5\u4F5C\u4F53\u8D28\u503E\u5411\u7684\u4F20\u7EDF\u53C2\u8003\uFF0C\u4E0D\u80FD\u66FF\u4EE3\u533B\u5B66\u8BCA\u65AD\uFF1B\u5982\u6709\u4E0D\u9002\u8BF7\u5C31\u533B\u3002",
  "\u4E8B\u4E1A\u8D22\u8FD0": "\u8D22\u8FD0\u4E8B\u4E1A\u4E3A\u4F20\u7EDF\u89C6\u89D2\u89E3\u8BFB\uFF0C\u4E0D\u6784\u6210\u6295\u8D44\u5EFA\u8BAE\u3002",
  "\u611F\u60C5\u5A5A\u59FB": "\u5A5A\u59FB\u611F\u60C5\u91CD\u5728\u73B0\u5B9E\u76F8\u5904\uFF0C\u547D\u76D8\u4EC5\u4F9B\u53C2\u8003\u3002"
};
function palaceLine(p) {
  const stars = [
    ...p.majorStars.map((s) => s.name + (s.brightness ? `(${s.brightness})` : "") + (s.mutagen ? `\u5316${s.mutagen}` : "")),
    ...p.minorStars.map((s) => s.name)
  ].join("\u3001") || "\u65E0\u4E3B\u661F\uFF08\u501F\u5BF9\u5BAB\u8BBA\uFF09";
  return `${p.name}\uFF08${p.stemBranch}\uFF09\uFF1A${stars}`;
}
async function buildReport(ctx, chart) {
  const sub = await chartSubgraph(ctx, chart);
  const byName = Object.fromEntries(chart.palaces.map((p) => [p.name, p]));
  const basics = `\u516C\u5386 ${chart.solarDate}\uFF0C\u519C\u5386 ${chart.lunarDate}\uFF0C${chart.chineseDate}\uFF0C${chart.trueSolar.hourName}\uFF08\u771F\u592A\u9633\u65F6\u6821\u6B63 ${chart.trueSolar.offsetMinutes} \u5206\u949F\uFF09\uFF0C${chart.fiveElementsClass}\uFF0C\u547D\u5BAB\u5728${chart.soulPalaceBranch}\uFF0C\u8EAB\u5BAB\u5728${chart.bodyPalaceBranch}\u3002`;
  const sections = [];
  for (const [theme, palaceNames] of Object.entries(THEME_PALACES)) {
    const palaces = [];
    for (const pn of palaceNames) {
      const p = byName[pn];
      if (!p) continue;
      const citations = [];
      for (const s of p.majorStars) {
        const node = await getNode(ctx, `${s.name}\u5728${pn}`);
        if (node) citations.push({ text: node.desc, source: node.source, license: node.license });
      }
      palaces.push({
        palace: pn,
        basis: `${palaceLine(p)}${p.decadal ? `\uFF0C\u5927\u9650 ${p.decadal.range.join("-")} \u5C81` : ""}\u3002`,
        citations
      });
    }
    sections.push({ theme, palaces, tip: THEME_TIPS[theme] ?? null });
  }
  const horoscopeLine = chart.horoscope && !("error" in chart.horoscope) ? `\u5F53\u524D\u8FD0\u9650\uFF08${chart.horoscope.atDate}\uFF09\uFF1A\u5927\u9650 ${chart.horoscope.decadal?.stemBranch || "-"}\uFF0C\u6D41\u5E74 ${chart.horoscope.yearly?.stemBranch || "-"}\u3002` : null;
  return {
    mode: "template",
    disclaimer: DISCLAIMER,
    basics,
    patternsLine: chart.patterns.length ? chart.patterns.map((p) => `${p.name}\uFF08${p.desc}\uFF09`).join("\uFF1B") + "\u3002" : null,
    sihuaLine: chart.sihua.length ? chart.sihua.map((s) => `${s.star}${s.mutagen}\u5165${s.palace}`).join("\uFF1B") + "\u3002" : null,
    sections,
    horoscopeLine,
    placements: sub.placements.map((d) => ({ text: d.text, source: d.source, license: d.license })),
    duanyu: sub.duanyu,
    ancient: sub.ancient,
    classNotes: sub.classNotes,
    subgraphCounts: {
      placements: sub.placements.length,
      duanyu: sub.duanyu.length,
      ancient: sub.ancient.total,
      classNotes: sub.classNotes.total
    }
  };
}
export {
  DISCLAIMER,
  buildReport
};
