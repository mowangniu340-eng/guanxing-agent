// 由 Space 版 server/src/phase6.ts 同源转译（逻辑不变），接口层见 cf-ctx.js。
import {
  castChart,
  fortuneTimeline,
  periodFortune
} from "./cast-space.js";
import { queryByKeyword } from "./graph-reasoning.js";
import {
  PALACE_THEME,
  citeNode,
  dedupeCitations,
  majorStarsOf,
  oppositePalace
} from "./phase4.js";
const palaceOf = (chart, name) => chart.palaces.find((p) => p.name === name);
const themeOf = (name) => PALACE_THEME[name] ?? name;
const pad2 = (n) => String(n).padStart(2, "0");
const fmtDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const WEEKDAYS = ["\u5468\u65E5", "\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D"];
const clampScore = (v) => Math.max(5, Math.min(95, Math.round(v)));
const JI_DOMAIN = {
  "\u547D\u5BAB": { impact: "\u81EA\u8EAB\u72B6\u6001\u3001\u51B3\u5B9A\u4E0E\u60C5\u7EEA\u6700\u5BB9\u6613\u5361\u4F4F\uFF0C\u60F3\u5F97\u591A\u3001\u5BB9\u6613\u81EA\u6211\u6D88\u8017", remedy: "\u91CD\u5927\u51B3\u5B9A\u7559\u4E00\u591C\u518D\u62CD\u677F\uFF1B\u628A\u529B\u6C14\u653E\u5230\u5316\u7984\u843D\u5BAB\u7684\u9886\u57DF\u501F\u52BF\uFF0C\u5FCC\u786C\u625B\u94BB\u725B\u89D2\u5C16" },
  "\u5144\u5F1F\u5BAB": { impact: "\u624B\u8DB3\u3001\u5408\u4F19\u4E0E\u540C\u8F88\u5173\u7CFB\u5BB9\u6613\u6709\u6469\u64E6\uFF0C\u94B1\u8D22\u5F80\u6765\u8981\u7B97\u6E05", remedy: "\u5408\u4F19\u8D26\u76EE\u767D\u7EB8\u9ED1\u5B57\uFF0C\u501F\u8D37\u62C5\u4FDD\u80FD\u514D\u5219\u514D\uFF1B\u5173\u7CFB\u5148\u8BB2\u60C5\u518D\u8BB2\u7406" },
  "\u592B\u59BB\u5BAB": { impact: "\u4EB2\u5BC6\u5173\u7CFB\u662F\u8BFE\u9898\u6240\u5728\uFF0C\u5BB9\u6613\u56E0\u671F\u5F85\u843D\u5DEE\u3001\u6C9F\u901A\u65B9\u5F0F\u8D77\u6CE2\u6298", remedy: "\u91CD\u8981\u6C9F\u901A\u6311\u53CC\u65B9\u72B6\u6001\u597D\u7684\u65F6\u5019\uFF0C\u5FCC\u7FFB\u65E7\u8D26\u51B7\u6218\uFF1B\u628A\u9700\u6C42\u8BF4\u5177\u4F53\uFF0C\u522B\u8BA9\u5BF9\u65B9\u731C" },
  "\u5B50\u5973\u5BAB": { impact: "\u5B50\u5973\u7F18\u5206\u3001\u665A\u8F88\u4E0E\u521B\u610F\u8F93\u51FA\u4E0A\u591A\u64CD\u5FC3\uFF0C\u6295\u5165\u4E0E\u56DE\u62A5\u4E0D\u6210\u6B63\u6BD4\u611F\u5F3A", remedy: "\u5BF9\u665A\u8F88\u5C11\u63A7\u5236\u591A\u966A\u4F34\uFF1B\u521B\u610F\u9879\u76EE\u5148\u5C0F\u6B65\u9A8C\u8BC1\u518D\u52A0\u7801" },
  "\u8D22\u5E1B\u5BAB": { impact: "\u8D22\u8FD0\u662F\u8BFE\u9898\uFF0C\u94B1\u6765\u5F97\u8F9B\u82E6\u3001\u5B88\u8D22\u8981\u82B1\u529B\u6C14\uFF0C\u5FCC\u51B2\u52A8\u652F\u51FA\u4E0E\u501F\u8D37", remedy: "\u5927\u989D\u652F\u51FA\u8BBE\u51B7\u9759\u671F\uFF0C\u6295\u8D44\u53EA\u505A\u770B\u5F97\u61C2\u7684\uFF1B\u628A\u73B0\u91D1\u6D41\u7559\u8DB3\u7F13\u51B2\u5C31\u662F\u5316\u89E3" },
  "\u75BE\u5384\u5BAB": { impact: "\u4F53\u8D28\u4E0E\u4F5C\u606F\u662F\u63D0\u9192\u9879\uFF0C\u538B\u529B\u5BB9\u6613\u5148\u53CD\u6620\u5728\u8EAB\u4F53\u4FE1\u53F7\u4E0A", remedy: "\u89C4\u5F8B\u4F5C\u606F\u3001\u5B9A\u671F\u4F53\u68C0\uFF0C\u53EA\u4F5C\u4F53\u8D28\u503E\u5411\u53C2\u8003\u3001\u4E0D\u9002\u8BF7\u5C31\u533B\uFF1B\u522B\u7528\u900F\u652F\u6362\u8FDB\u5EA6" },
  "\u8FC1\u79FB\u5BAB": { impact: "\u5916\u51FA\u3001\u53D8\u52A8\u4E0E\u73AF\u5883\u8F6C\u6362\u591A\u6CE2\u6298\uFF0C\u51FA\u95E8\u5728\u5916\u5BB9\u6613\u9047\u963B\u529B", remedy: "\u8FDC\u884C\u63D0\u524D\u505A\u9884\u6848\u3001\u7559\u65F6\u95F4\u4F59\u91CF\uFF1B\u53D8\u52A8\u5148\u8BD5\u6C34\u518D\u5168\u62BC" },
  "\u4EC6\u5F79\u5BAB": { impact: "\u4EBA\u9645\u56E2\u961F\u662F\u8BFE\u9898\uFF0C\u5BB9\u6613\u9047\u4EBA\u4E0D\u6DD1\u6216\u88AB\u7410\u4E8B\u62D6\u7D2F", remedy: "\u7528\u4EBA\u5148\u770B\u54C1\u884C\u518D\u770B\u80FD\u529B\uFF0C\u91CD\u8981\u4E8B\u9879\u7559\u4E66\u9762\u8BB0\u5F55\uFF1B\u5C11\u5377\u5165\u53E3\u820C" },
  "\u5B98\u7984\u5BAB": { impact: "\u4E8B\u4E1A\u63A8\u8FDB\u963B\u529B\u96C6\u4E2D\uFF0C\u5BB9\u6613\u4E0E\u4E0A\u7EA7/\u89C4\u5219\u8F83\u52B2\uFF0C\u6216\u6000\u624D\u4E0D\u9047\u611F\u5F3A", remedy: "\u5FCC\u4ED3\u4FC3\u8DF3\u69FD\u4E0E\u9876\u649E\uFF0C\u91CD\u8981\u6210\u679C\u7559\u75D5\uFF1B\u628A\u4E13\u4E1A\u505A\u6DF1\uFF0C\u5FCC\u5E74\u8FC7\u540E\u7A97\u53E3\u4F1A\u6253\u5F00" },
  "\u7530\u5B85\u5BAB": { impact: "\u5BB6\u5B85\u3001\u623F\u4EA7\u4E0E\u5BB6\u5EAD\u5185\u90E8\u4E8B\u52A1\u591A\u64CD\u5FC3\uFF0C\u8D44\u4EA7\u5904\u7F6E\u5B9C\u7F13", remedy: "\u623F\u4EA7\u4E70\u5356\u591A\u6838\u5BF9\u624B\u7EED\uFF0C\u5BB6\u5EAD\u5206\u6B67\u5148\u964D\u6E29\u518D\u8C08\uFF1B\u5B88\u6210\u4E3A\u4E3B" },
  "\u798F\u5FB7\u5BAB": { impact: "\u7CBE\u795E\u4EAB\u53D7\u6253\u6298\uFF0C\u5BB9\u6613\u7126\u8651\u3001\u60F3\u4E0D\u5F00\uFF0C\u5FEB\u4E50\u8981\u4E3B\u52A8\u7ECF\u8425", remedy: "\u7ED9\u81EA\u5DF1\u7559\u56FA\u5B9A\u7684\u653E\u677E\u4E0E\u8FD0\u52A8\u65F6\u95F4\uFF1B\u6D88\u8D39\u89E3\u538B\u9002\u53EF\u800C\u6B62\uFF0C\u5FCC\u94BB\u725B\u89D2\u5C16" },
  "\u7236\u6BCD\u5BAB": { impact: "\u4E0E\u957F\u8F88\u3001\u4E0A\u7EA7\u3001\u6587\u4E66\u624B\u7EED\u4E4B\u95F4\u5BB9\u6613\u6709\u6469\u64E6\u6216\u62D6\u5EF6", remedy: "\u8BC1\u4EF6\u5408\u540C\u591A\u6838\u5BF9\u4E00\u904D\uFF0C\u4E0E\u957F\u8F88\u6C9F\u901A\u653E\u8F6F\u8EAB\u6BB5\uFF1B\u6587\u4E66\u4E8B\u9879\u63D0\u524D\u529E" }
};
const jiDomain = (palace) => JI_DOMAIN[palace] ?? {
  impact: `${themeOf(palace)}\u662F\u8BFE\u9898\u6240\u5728`,
  remedy: "\u8BE5\u9886\u57DF\u7559\u4F59\u5730\u3001\u5FCC\u51B2\u52A8"
};
const jiOf = (layer) => layer?.mutagen.find((m) => m.mutagen === "\u5FCC") ?? null;
const luOf = (layer) => layer?.mutagen.find((m) => m.mutagen === "\u7984") ?? null;
async function jiTrace(ctx, args, enhance) {
  const chart = castChart(args);
  const input = { date: args.date, time: args.time, gender: args.gender, city: args.city };
  const base = args.today ? /* @__PURE__ */ new Date(`${args.today}T12:00:00`) : /* @__PURE__ */ new Date();
  const period = periodFortune(input, fmtDate(base));
  const timeline = fortuneTimeline(input);
  const curDecade = timeline.decades.find(
    (d) => base.getFullYear() >= d.startYear && base.getFullYear() <= d.endYear
  ) ?? null;
  const natalJi = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC") ?? null;
  const mkLayer = (layer, stemBranch, ji, countdown, remaining) => ji ? {
    layer,
    stemBranch,
    star: ji.star,
    palace: ji.palace,
    opposite: oppositePalace(chart, ji.palace),
    theme: themeOf(ji.palace),
    impact: jiDomain(ji.palace).impact,
    remedy: jiDomain(ji.palace).remedy,
    countdown,
    remaining
  } : null;
  const daysInMonth = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  const layers = [
    mkLayer(
      "\u751F\u5E74\u5316\u5FCC\uFF08\u5148\u5929\u8BFE\u9898\uFF09",
      chart.chineseDate.slice(0, 2),
      natalJi ? { star: natalJi.star, palace: natalJi.palace } : null,
      "\u5148\u5929\u8BFE\u9898\uFF0C\u7EC8\u8EAB\u76F8\u968F\u4F46\u968F\u5927\u9650\u6D41\u5E74\u5F3A\u5F31\u8D77\u4F0F",
      "\u4E0D\u662F\u5012\u8BA1\u65F6\uFF0C\u662F\u8981\u5B66\u4F1A\u4E0E\u4E4B\u76F8\u5904\u7684\u529F\u8BFE\uFF1B\u8FD0\u9650\u5316\u7984\u7167\u5230\u65F6\u660E\u663E\u8212\u7F13"
    ),
    mkLayer(
      "\u5927\u9650\u5316\u5FCC\uFF08\u5341\u5E74\u80CC\u666F\uFF09",
      period.decadal?.stemBranch ?? "",
      jiOf(period.decadal),
      curDecade ? `\u672C\u6B65\u5927\u9650 ${curDecade.startYear}\u2013${curDecade.endYear} \u5E74\uFF08${curDecade.palace}\uFF0C${curDecade.range[0]}\u2013${curDecade.range[1]} \u5C81\uFF09` : "\u5927\u9650\u4FE1\u606F\u4E0D\u53EF\u7528",
      curDecade ? `\u8FD8\u5269\u7EA6 ${Math.max(0, curDecade.endYear - base.getFullYear())} \u5E74\u6362\u5927\u9650\uFF0C\u6362\u9650\u524D\u540E\u662F\u8F6C\u673A\u5E26` : ""
    ),
    mkLayer(
      "\u6D41\u5E74\u5316\u5FCC\uFF08\u4ECA\u5E74\uFF09",
      period.yearly?.stemBranch ?? "",
      jiOf(period.yearly),
      `${base.getFullYear()} \u6D41\u5E74\uFF08\u4EE5\u519C\u5386\u5E74\u8BA1\uFF09`,
      `\u8FD8\u5269\u7EA6 ${12 - base.getMonth()} \u4E2A\u6708\u5230\u6D41\u5E74\u4EA4\u66FF\uFF0C\u5FCC\u7684\u843D\u70B9\u968F\u4E4B\u6362\u5BAB`
    ),
    mkLayer(
      "\u6D41\u6708\u5316\u5FCC\uFF08\u672C\u6708\uFF09",
      period.monthly?.stemBranch ?? "",
      jiOf(period.monthly),
      `${base.getFullYear()}\u5E74${base.getMonth() + 1}\u6708\u6D41\u6708\uFF08\u4EE5\u519C\u5386\u6708\u8BA1\uFF09`,
      `\u8FD8\u5269\u7EA6 ${Math.max(0, daysInMonth - base.getDate())} \u5929\u5230\u6708\u5E95\uFF0C\u6D41\u6708\u4EA4\u66FF\u540E\u843D\u70B9\u5373\u6362`
    )
  ].filter((x) => !!x);
  const hitCount = /* @__PURE__ */ new Map();
  for (const l of layers) {
    hitCount.set(l.palace, (hitCount.get(l.palace) ?? 0) + 1);
    if (l.opposite) hitCount.set(l.opposite, (hitCount.get(l.opposite) ?? 0) + 0.5);
  }
  const stacked = [...hitCount.entries()].sort((a, b) => b[1] - a[1]);
  const focusPalace = stacked[0]?.[0] ?? layers[0]?.palace ?? "\u547D\u5BAB";
  const focusLayers = layers.filter((l) => l.palace === focusPalace || l.opposite === focusPalace);
  const KEY = ["\u547D\u5BAB", "\u75BE\u5384\u5BAB", "\u592B\u59BB\u5BAB", "\u8D22\u5E1B\u5BAB", "\u5B98\u7984\u5BAB"];
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(base.getFullYear(), base.getMonth() + i, 15);
    const p = periodFortune(input, fmtDate(d));
    const ji = jiOf(p.monthly);
    const lu = luOf(p.monthly);
    const relief = !!ji && !KEY.includes(ji.palace) && oppositePalace(chart, ji.palace) !== "\u547D\u5BAB";
    return {
      label: `${d.getFullYear()}\u5E74${d.getMonth() + 1}\u6708`,
      stemBranch: p.monthly?.stemBranch ?? "",
      jiStar: ji?.star ?? "",
      jiPalace: ji?.palace ?? "",
      luStar: lu?.star ?? "",
      luPalace: lu?.palace ?? "",
      relief,
      note: relief ? `\u5316\u5FCC\u8F6C\u5165${ji.palace}\uFF08${themeOf(ji.palace)}\uFF09\uFF0C\u5173\u952E\u5BAB\u677E\u7ED1${lu ? `\uFF1B${lu.star}\u5316\u7984\u5165${lu.palace}\u53EF\u501F\u52BF` : ""}` : ji ? `${ji.star}\u5316\u5FCC\u5165${ji.palace}\uFF0C${themeOf(ji.palace)}\u4ECD\u9700\u7559\u610F` : "\u6D41\u6708\u56DB\u5316\u4FE1\u606F\u4E0D\u53EF\u7528"
    };
  });
  const reliefMonth = months.find((m, i) => i > 0 && m.relief) ?? null;
  const reliefIdx = reliefMonth ? months.indexOf(reliefMonth) : -1;
  const nextYearPeriod = periodFortune(input, `${base.getFullYear() + 1}-06-15`);
  const nextYearJi = jiOf(nextYearPeriod.yearly);
  const nextYearLu = luOf(nextYearPeriod.yearly);
  const citeRaw = [];
  for (const l of layers) {
    citeRaw.push(await citeNode(ctx, `\u5316\u5FCC\u5165${l.palace}`, `${l.layer}\xB7${l.star}\u5316\u5FCC\u5165${l.palace}`));
    citeRaw.push(await citeNode(ctx, l.palace));
  }
  citeRaw.push(await citeNode(ctx, "\u5316\u5FCC"));
  const citations = dedupeCitations(citeRaw, 14);
  const facts = [
    `\u5316\u5FCC\u56DB\u5C42\u5B9A\u4F4D\uFF1A
` + layers.map((l) => `${l.layer} ${l.stemBranch}\uFF1A${l.star}\u5316\u5FCC\u5165${l.palace}\uFF08${l.theme}\uFF09\u51B2${l.opposite}\uFF1B${l.countdown}\uFF0C${l.remaining}`).join("\n"),
    `\u53E0\u52A0\u6700\u91CD\u7684\u9886\u57DF\uFF1A${focusPalace}\uFF08${themeOf(focusPalace)}\uFF09\uFF0C${focusLayers.map((l) => l.layer).join("\u3001")}\u5728\u6B64\u53E0\u52A0\u2014\u2014\u8FD9\u5C31\u662F\u300C\u6700\u8FD1\u5361\u300D\u7684\u6765\u6E90\uFF1A${jiDomain(focusPalace).impact}\u3002`,
    reliefMonth ? `\u8F6C\u673A\u7A97\u53E3\uFF1A${reliefMonth.label}\uFF08\u7EA6 ${reliefIdx} \u4E2A\u6708\u540E\uFF09${reliefMonth.note}\u3002` : "\u672A\u6765 12 \u4E2A\u6708\u6D41\u6708\u5316\u5FCC\u591A\u843D\u5173\u952E\u5BAB\uFF0C\u8F6C\u673A\u66F4\u770B\u6D41\u5E74\u4EA4\u66FF\u4E0E\u5316\u7984\u6708\u4EFD\u501F\u52BF\u3002",
    nextYearJi ? `\u660E\u5E74\uFF08${base.getFullYear() + 1}\uFF09\u6D41\u5E74${nextYearPeriod.yearly?.stemBranch ?? ""}\u5316\u5FCC\u8F6C\u5165${nextYearJi.palace}\uFF08${themeOf(nextYearJi.palace)}\uFF09` + (nextYearLu ? `\uFF0C${nextYearLu.star}\u5316\u7984\u5165${nextYearLu.palace}\uFF08${themeOf(nextYearLu.palace)}\u5F97\u7984\uFF09` : "") + "\u3002" : ""
  ].filter(Boolean);
  const reasoning = {
    found: citations.length > 0,
    title: "\u5316\u5FCC\u6EAF\u6E90 \xB7 \u5012\u8BA1\u65F6\u4E0E\u8F6C\u673A",
    facts,
    steps: [
      "\u6EAF\u6E90\u8DEF\u7531\uFF1A\u751F\u5E74/\u5927\u9650/\u6D41\u5E74/\u6D41\u6708\u56DB\u5C42\u5316\u5FCC\u9010\u5C42\u5B9A\u4F4D\u843D\u5BAB\u4E0E\u51B2\u5BAB\uFF08periodFortune\uFF0C\u4E0E\u8FD0\u52BF\u9884\u8B66\u540C\u53E3\u5F84\uFF09",
      "\u5012\u8BA1\u65F6\u53E3\u5F84\uFF1A\u6D41\u6708\u7EA6\u5230\u6708\u5E95\u3001\u6D41\u5E74\u7EA6\u5230\u5E74\u5E95\uFF08\u4EE5\u519C\u5386\u5E74\u8BA1\u4E3A\u7EA6\u6570\uFF09\u3001\u5927\u9650\u5230\u8BE5\u6B65\u7ED3\u675F\u5E74\uFF1B\u751F\u5E74\u5316\u5FCC\u4E3A\u5148\u5929\u8BFE\u9898\u4E0D\u5012\u8BA1\u65F6",
      "\u8F6C\u673A\u626B\u63CF\uFF1A\u672A\u6765 12 \u4E2A\u6708\u9010\u6708\u6D41\u6708\u5316\u5FCC\u843D\u70B9\uFF0C\u7B2C\u4E00\u4E2A\u4E0D\u843D\u547D/\u75BE\u5384/\u592B\u59BB/\u8D22\u5E1B/\u5B98\u7984\u4E14\u4E0D\u51B2\u547D\u7684\u6708\u4EFD\u4E3A\u8212\u7F13\u7A97\u53E3",
      `\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D ${citations.length} \u6761\uFF08\u5316\u5FCC\u843D\u5BAB\u65AD\u8BED\u4E0E\u5BAB\u4F4D\u8282\u70B9\uFF09`
    ],
    conclusion: [
      `\u4F60\u6700\u8FD1\u5361\u7684\u6E90\u5934\u5728${focusPalace}\uFF08${themeOf(focusPalace)}\uFF09\uFF1A${focusLayers.map((l) => `${l.layer}${l.star}\u5316\u5FCC\u5165${l.palace}`).join("\u3001")}\u53E0\u52A0\u3002${jiDomain(focusPalace).impact}\u3002`,
      `\u8FD9\u6BB5\u4E0D\u662F\u65E0\u671F\u9650\u7684\uFF1A\u6D41\u6708\u5316\u5FCC\u7EA6 ${Math.max(0, daysInMonth - base.getDate())} \u5929\u540E\u6362\u843D\u70B9\uFF0C\u6D41\u5E74\u5316\u5FCC\u7EA6 ${12 - base.getMonth()} \u4E2A\u6708\u540E\u968F\u6D41\u5E74\u4EA4\u66FF\u6362\u5BAB` + (reliefMonth ? `\uFF1B${reliefMonth.label}\u662F\u660E\u786E\u7684\u8212\u7F13\u7A97\u53E3\uFF08${reliefMonth.note}\uFF09` : "") + "\u3002",
      `\u5316\u89E3\uFF1A${jiDomain(focusPalace).remedy}\u3002\u5316\u5FCC\u662F\u8BFE\u9898\u4E0E\u963B\u529B\u7684\u4F20\u7EDF\u8BFB\u6CD5\uFF0C\u4E0D\u662F\u707E\u7978\u9884\u6D4B\uFF1B\u628A\u529B\u6C14\u501F\u5230\u5316\u7984\u843D\u5BAB\u7684\u9886\u57DF\uFF0C\u5FCC\u7684\u4F53\u611F\u4F1A\u660E\u663E\u53D8\u8F7B\u3002`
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
    "\u6211\u6700\u8FD1\u4E3A\u4EC0\u4E48\u8FD9\u4E48\u5012\u9709\uFF1F\u5E2E\u6211\u505A\u5316\u5FCC\u6EAF\u6E90\uFF1A\u751F\u5E74/\u5927\u9650/\u6D41\u5E74/\u6D41\u6708\u5316\u5FCC\u5404\u843D\u54EA\u5BAB\u3001\u53E0\u52A0\u5728\u54EA\u4E2A\u9886\u57DF\u3001\u8FD8\u8981\u6301\u7EED\u591A\u4E45\u3001\u4F55\u65F6\u8F6C\u8FD0\u3001\u600E\u4E48\u5316\u89E3\u3002\u574F\u6D88\u606F\u5FC5\u987B\u5E26\u8F6C\u673A\u4E0E\u5177\u4F53\u5EFA\u8BAE\uFF0C\u4E0D\u5413\u4EBA\uFF0C\u4E0D\u4F5C\u707E\u7978\u65AD\u8A00"
  );
  return {
    layers,
    focusPalace,
    focusTheme: themeOf(focusPalace),
    relief: reliefMonth ? { label: reliefMonth.label, monthsAway: reliefIdx, note: reliefMonth.note } : null,
    months,
    nextYear: nextYearJi ? {
      year: base.getFullYear() + 1,
      stemBranch: nextYearPeriod.yearly?.stemBranch ?? "",
      jiStar: nextYearJi.star,
      jiPalace: nextYearJi.palace,
      luStar: nextYearLu?.star ?? "",
      luPalace: nextYearLu?.palace ?? ""
    } : null,
    palaces: [...new Set(layers.flatMap((l) => [l.palace, l.opposite]).filter(Boolean))],
    reasoning: aiReasoning
  };
}
const MATTER_ROUTES = [
  { re: /创业|开店|做生意|合伙|开公司/, label: "\u521B\u4E1A\u7ECF\u8425", palaces: ["\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB", "\u8FC1\u79FB\u5BAB"] },
  { re: /换工作|跳槽|离职|入职|升职|转行|工作|职业|事业|面试|offer/i, label: "\u4E8B\u4E1A\u5DE5\u4F5C", palaces: ["\u5B98\u7984\u5BAB", "\u8FC1\u79FB\u5BAB", "\u8D22\u5E1B\u5BAB"] },
  { re: /结婚|婚|感情|恋爱|对象|分手|复合|表白|相亲/, label: "\u611F\u60C5\u5A5A\u59FB", palaces: ["\u592B\u59BB\u5BAB", "\u798F\u5FB7\u5BAB", "\u547D\u5BAB"] },
  { re: /买房|卖房|搬家|租房|装修|房产/, label: "\u5BB6\u5B85\u8D44\u4EA7", palaces: ["\u7530\u5B85\u5BAB", "\u8FC1\u79FB\u5BAB", "\u8D22\u5E1B\u5BAB"] },
  { re: /投资|理财|股票|基金|借钱|贷款|赚钱|财运/, label: "\u94B1\u8D22\u6295\u8D44", palaces: ["\u8D22\u5E1B\u5BAB", "\u7530\u5B85\u5BAB", "\u5B98\u7984\u5BAB"] },
  { re: /考试|升学|考研|留学|学习|考证|上岸/, label: "\u5B66\u4E1A\u8003\u8BD5", palaces: ["\u7236\u6BCD\u5BAB", "\u5B98\u7984\u5BAB", "\u547D\u5BAB"] },
  { re: /出国|移民|远行|旅行|城市|发展/, label: "\u5916\u51FA\u8FC1\u79FB", palaces: ["\u8FC1\u79FB\u5BAB", "\u547D\u5BAB", "\u5B98\u7984\u5BAB"] },
  { re: /生孩子|备孕|子女|怀孕/, label: "\u5B50\u5973\u7F18\u5206", palaces: ["\u5B50\u5973\u5BAB", "\u592B\u59BB\u5BAB", "\u798F\u5FB7\u5BAB"] },
  { re: /健康|手术|身体|生病/, label: "\u5065\u5EB7\u4F53\u8D28", palaces: ["\u75BE\u5384\u5BAB", "\u547D\u5BAB", "\u798F\u5FB7\u5BAB"] },
  { re: /官司|诉讼|纠纷|合同|签约/, label: "\u6587\u4E66\u7EA0\u7EB7", palaces: ["\u7236\u6BCD\u5BAB", "\u4EC6\u5F79\u5BAB", "\u5B98\u7984\u5BAB"] }
];
const SHA_STARS = ["\u64CE\u7F8A", "\u9640\u7F57", "\u706B\u661F", "\u94C3\u661F", "\u5730\u7A7A", "\u5730\u52AB"];
function yearTrigger(chart, input, year, targets) {
  const period = periodFortune(input, `${year}-06-15`);
  const lines = [];
  const palaces = /* @__PURE__ */ new Set();
  let score = 50;
  const yearly = period.yearly;
  if (yearly) {
    if (targets.includes(yearly.palace)) {
      score += 10;
      palaces.add(yearly.palace);
      lines.push(`\u6D41\u5E74\u547D\u5BAB\u843D${yearly.palace}\uFF0C\u8BE5\u5E74\u4E3B\u9898\u6B63\u5BF9\u4E8B\u9879\u9886\u57DF\uFF08+10\uFF09`);
    }
    for (const m of yearly.mutagen) {
      if (targets.includes(m.palace)) {
        const w = m.mutagen === "\u7984" ? 16 : m.mutagen === "\u6743" ? 12 : m.mutagen === "\u79D1" ? 10 : -18;
        score += w;
        palaces.add(m.palace);
        lines.push(`\u6D41\u5E74${m.star}\u5316${m.mutagen}\u5165${m.palace}${m.mutagen === "\u5FCC" ? "\uFF0C\u963B\u529B\u8BFE\u9898" : "\uFF0C\u5F97\u52A9\u529B"}\uFF08${w > 0 ? "+" : ""}${w}\uFF09`);
      } else if (m.mutagen === "\u5FCC" && targets.includes(oppositePalace(chart, m.palace))) {
        score -= 8;
        lines.push(`\u6D41\u5E74${m.star}\u5316\u5FCC\u5728${m.palace}\u51B2${oppositePalace(chart, m.palace)}\uFF0C\u95F4\u63A5\u7275\u52A8\uFF08-8\uFF09`);
      }
    }
  }
  if (period.decadal && targets.includes(period.decadal.palace)) {
    score += 6;
    lines.push(`\u6240\u5904\u5927\u9650\u884C\u81F3${period.decadal.palace}\uFF0C\u5341\u5E74\u80CC\u666F\u540C\u9891\uFF08+6\uFF09`);
  }
  return {
    year,
    stemBranch: yearly?.stemBranch ?? "",
    yearlyMing: yearly?.palace ?? "",
    score: clampScore(score),
    lines,
    palaces: [...palaces]
  };
}
async function oneMatter(ctx, args, enhance) {
  const chart = castChart(args);
  const input = { date: args.date, time: args.time, gender: args.gender, city: args.city };
  const route = MATTER_ROUTES.find((r) => r.re.test(args.matter)) ?? { label: "\u7EFC\u5408\u4E8B\u9879", palaces: ["\u547D\u5BAB", "\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB"] };
  const targets = route.palaces;
  let baseScore = 50;
  const baseLines = [];
  for (const s of chart.sihua) {
    if (!targets.includes(s.palace)) continue;
    const w = s.mutagen === "\u5316\u7984" ? 12 : s.mutagen === "\u5316\u6743" ? 9 : s.mutagen === "\u5316\u79D1" ? 8 : -14;
    baseScore += w;
    baseLines.push(`\u751F\u5E74${s.star}${s.mutagen}\u5165${s.palace}\uFF08${w > 0 ? "+" : ""}${w}\uFF09`);
  }
  for (const t of targets) {
    const p = palaceOf(chart, t);
    if (!p) continue;
    const bright = p.majorStars.filter((s) => s.brightness === "\u5E99" || s.brightness === "\u65FA");
    const dim = p.majorStars.filter((s) => s.brightness === "\u9677" || s.brightness === "\u4E0D");
    const sha = [...p.majorStars, ...p.minorStars].filter((s) => SHA_STARS.includes(s.name));
    if (bright.length) {
      baseScore += bright.length * 4;
      baseLines.push(`${t}\u4E3B\u661F${bright.map((s) => `${s.name}(${s.brightness})`).join("\u3001")}\u5E99\u65FA\u6709\u529B\uFF08+${bright.length * 4}\uFF09`);
    }
    if (dim.length) {
      baseScore -= dim.length * 4;
      baseLines.push(`${t}\u4E3B\u661F${dim.map((s) => `${s.name}(${s.brightness})`).join("\u3001")}\u843D\u9677\uFF08-${dim.length * 4}\uFF09`);
    }
    if (sha.length) {
      baseScore -= sha.length * 3;
      baseLines.push(`${t}\u89C1\u715E\u661F${sha.map((s) => s.name).join("\u3001")}\uFF08-${sha.length * 3}\uFF09`);
    }
  }
  baseScore = clampScore(baseScore);
  const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  const years = Array.from({ length: args.horizonYears }, (_, i) => yearTrigger(chart, input, currentYear + i, targets));
  const avgYear = Math.round(years.reduce((a, y) => a + y.score, 0) / years.length);
  const tendencyScore = clampScore(baseScore * 0.45 + avgYear * 0.55);
  const tendency = tendencyScore >= 68 ? "\u503E\u5411\u53EF\u6210" : tendencyScore >= 56 ? "\u6709\u6CE2\u6298\u4F46\u53EF\u6210" : tendencyScore >= 44 ? "\u503E\u5411\u7F13\u884C\u3001\u5148\u84C4\u52BF" : "\u963B\u529B\u504F\u5927\u3001\u5B9C\u6362\u6253\u6CD5";
  const rankedYears = [...years].sort((a, b) => b.score - a.score);
  const bestYears = rankedYears.slice(0, 2);
  const worstYear = rankedYears[rankedYears.length - 1];
  const now = /* @__PURE__ */ new Date();
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 15);
    const p = periodFortune(input, fmtDate(d));
    let score = 50;
    const lines = [];
    if (p.monthly) {
      if (targets.includes(p.monthly.palace)) {
        score += 8;
        lines.push(`\u6D41\u6708\u547D\u5BAB\u843D${p.monthly.palace}\uFF08+8\uFF09`);
      }
      for (const m of p.monthly.mutagen) {
        if (!targets.includes(m.palace)) continue;
        const w = m.mutagen === "\u7984" ? 14 : m.mutagen === "\u6743" ? 10 : m.mutagen === "\u79D1" ? 9 : -16;
        score += w;
        lines.push(`\u6D41\u6708${m.star}\u5316${m.mutagen}\u5165${m.palace}\uFF08${w > 0 ? "+" : ""}${w}\uFF09`);
      }
    }
    return {
      label: `${d.getFullYear()}\u5E74${d.getMonth() + 1}\u6708`,
      stemBranch: p.monthly?.stemBranch ?? "",
      score: clampScore(score),
      lines
    };
  });
  const bestMonths = [...months].sort((a, b) => b.score - a.score).slice(0, 3);
  const variables = [];
  const jiYears = years.filter((y) => y.lines.some((l) => l.includes("\u5316\u5FCC") || l.includes("\u963B\u529B")));
  if (jiYears.length) variables.push(`\u5316\u5FCC\u7275\u52A8\u5E74\u4EFD ${jiYears.map((y) => y.year).join("\u3001")}\uFF1A\u8FD9\u4E9B\u5E74\u4EFD\u63A8\u8FDB\u5B9C\u7559\u7F13\u51B2\u3001\u5FCC\u51B2\u52A8\u62CD\u677F`);
  if (worstYear.score < 45) variables.push(`${worstYear.year}\u5E74\u662F\u65F6\u95F4\u7A97\u5185\u76F8\u5BF9\u6700\u5F31\u7684\u4E00\u5E74\uFF08\u53C2\u8003\u5206 ${worstYear.score}\uFF09\uFF0C\u5927\u4E8B\u5C3D\u91CF\u907F\u5F00\u6216\u964D\u89C4\u6A21`);
  const natalJi = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC");
  if (natalJi && targets.includes(natalJi.palace)) {
    variables.push(`\u751F\u5E74\u5316\u5FCC\u672C\u5C31\u5165${natalJi.palace}\uFF0C\u6B64\u4E8B\u662F\u4F60\u7684\u5148\u5929\u8BFE\u9898\u9886\u57DF\uFF0C\u6210\u8D25\u66F4\u770B\u540E\u5929\u7ECF\u8425\u4E0E\u65F6\u673A\u9009\u62E9`);
  }
  if (!variables.length) variables.push("\u65F6\u95F4\u7A97\u5185\u65E0\u5316\u5FCC\u76F4\u843D\u76F8\u5173\u5BAB\uFF0C\u53D8\u6570\u66F4\u591A\u6765\u81EA\u73B0\u5B9E\u6761\u4EF6\uFF08\u4EBA\u3001\u94B1\u3001\u65F6\u673A\uFF09\u800C\u975E\u76D8\u9762\u963B\u529B");
  const advice = [
    tendencyScore >= 56 ? `\u628A\u5173\u952E\u52A8\u4F5C\u6392\u5728 ${bestYears.map((y) => y.year).join("\u3001")} \u5E74\uFF0C\u8FD1\u4E00\u5E74\u5185\u4F18\u5148 ${bestMonths.map((m) => m.label).join("\u3001")} \u8FD9\u51E0\u4E2A\u7A97\u53E3\u63A8\u8FDB` : `\u5148\u84C4\u52BF\u51C6\u5907\uFF0C\u628A\u6B63\u5F0F\u63A8\u8FDB\u653E\u5230 ${bestYears.map((y) => y.year).join("\u3001")} \u5E74\uFF1B\u8FD1\u4E00\u5E74\u7528 ${bestMonths[0]?.label ?? ""} \u8FD9\u7C7B\u7A97\u53E3\u5C0F\u6B65\u8BD5\u6C34`,
    `\u76F8\u5173\u5BAB\u4F4D\u662F ${targets.join("\u3001")}\uFF08${targets.map(themeOf).join("\u3001")}\uFF09\uFF0C\u8FD9\u51E0\u5757\u7684\u73B0\u5B9E\u6761\u4EF6\u5148\u8865\u9F50\uFF0C\u76D8\u9762\u52A9\u529B\u624D\u843D\u5F97\u4E0B\u6765`,
    "\u53C2\u8003\u5206\u662F\u900F\u660E\u89C4\u5219\u7684\u76F8\u5BF9\u6BD4\u8F83\uFF0C\u4E0D\u662F\u6210\u529F\u7387\uFF1B\u5A5A\u5AC1\u3001\u6295\u8D44\u3001\u8DF3\u69FD\u7B49\u91CD\u5927\u51B3\u5B9A\u8BF7\u7ED3\u5408\u73B0\u5B9E\u4FE1\u606F\uFF0C\u53EA\u8C08\u503E\u5411"
  ];
  const citeRaw = [
    ...await Promise.all(targets.map((t) => citeNode(ctx, t)))
  ];
  for (const s of chart.sihua) {
    if (targets.includes(s.palace)) {
      citeRaw.push(await citeNode(ctx, `${s.mutagen}\u5165${s.palace}`, `\u751F\u5E74${s.star}${s.mutagen}\u5165${s.palace}`));
    }
  }
  for (const y of bestYears) {
    const p = periodFortune(input, `${y.year}-06-15`);
    for (const m of p.yearly?.mutagen ?? []) {
      if (targets.includes(m.palace) && m.mutagen !== "\u5FCC") {
        citeRaw.push(await citeNode(ctx, `\u5316${m.mutagen}\u5165${m.palace}`, `${y.year}\u5E74\xB7${m.star}\u5316${m.mutagen}\u5165${m.palace}`));
      }
    }
  }
  const citations = dedupeCitations(citeRaw, 14);
  const facts = [
    `\u4E00\u4E8B\u300C${args.matter}\u300D\u8DEF\u7531\u4E3A${route.label}\uFF0C\u76F8\u5173\u5BAB\u4F4D ${targets.join("\u3001")}\uFF08${targets.map(themeOf).join("\u3001")}\uFF09\u3002`,
    `\u672C\u547D\u6839\u57FA\u53C2\u8003\u5206 ${baseScore}\uFF1A${baseLines.join("\uFF1B") || "\u751F\u5E74\u56DB\u5316\u672A\u5165\u76F8\u5173\u5BAB\u3001\u4E3B\u661F\u65E0\u660E\u663E\u5E99\u65FA\u843D\u9677\uFF0C\u6839\u57FA\u4E2D\u6027"}\u3002`,
    `\u672A\u6765 ${args.horizonYears} \u5E74\u9010\u5E74\uFF1A
` + years.map((y) => `${y.year}\u5E74\u6D41\u5E74${y.stemBranch}\u3001\u547D\u5BAB\u843D${y.yearlyMing}\uFF0C\u53C2\u8003\u5206${y.score}${y.lines.length ? `\uFF08${y.lines.join("\uFF1B")}\uFF09` : ""}`).join("\n"),
    `\u8FD1\u4E00\u5E74\u6D41\u6708\u7A97\u53E3\u524D\u4E09\uFF1A${bestMonths.map((m) => `${m.label}\uFF08${m.score}\u5206${m.lines.length ? `\uFF0C${m.lines.join("\uFF1B")}` : ""}\uFF09`).join("\uFF1B")}\u3002`,
    `\u53D8\u6570\uFF1A${variables.join("\uFF1B")}\u3002`
  ];
  const reasoning = {
    found: citations.length > 0,
    title: `\u4E00\u4E8B\u4E00\u65AD \xB7 ${route.label}`,
    facts,
    steps: [
      `\u4E00\u4E8B\u8DEF\u7531\uFF1A\u300C${args.matter}\u300D\u2192 ${route.label}\uFF08\u76F8\u5173\u5BAB ${targets.join("\u3001")}\uFF09`,
      "\u672C\u547D\u6839\u57FA\u5206=50+\u751F\u5E74\u56DB\u5316\u5165\u76F8\u5173\u5BAB\uFF08\u7984+12/\u6743+9/\u79D1+8/\u5FCC-14\uFF09+\u4E3B\u661F\u5E99\u65FA\u6BCF\u9897+4-\u843D\u9677\u6BCF\u9897-4-\u715E\u661F\u6BCF\u9897-3",
      `\u9010\u5E74\u5206=50+\u6D41\u5E74\u547D\u5BAB\u843D\u76F8\u5173\u5BAB+10+\u6D41\u5E74\u56DB\u5316\u5165\u76F8\u5173\u5BAB\uFF08\u7984+16/\u6743+12/\u79D1+10/\u5FCC-18\uFF09-\u5316\u5FCC\u51B2\u76F8\u5173\u5BAB8+\u5927\u9650\u540C\u98916\uFF1B\u503E\u5411\u5206=\u6839\u57FA\xD70.45+\u9010\u5E74\u5747\u5206\xD70.55`,
      "\u5E94\u671F\u7A97\u53E3\uFF1A\u672A\u6765 12 \u4E2A\u6708\u6D41\u6708\u540C\u53E3\u5F84\u6253\u5206\u53D6\u524D\u4E09\uFF1B\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D " + citations.length + " \u6761"
    ],
    conclusion: [
      `\u300C${args.matter}\u300D${tendency}\uFF08\u503E\u5411\u53C2\u8003\u5206 ${tendencyScore}\uFF0C\u672C\u547D\u6839\u57FA ${baseScore}\u3001\u672A\u6765${args.horizonYears}\u5E74\u5747\u5206 ${avgYear}\uFF09\u3002`,
      `\u5E94\u671F\u7A97\u53E3\uFF1A${bestYears.map((y) => `${y.year}\u5E74\uFF08${y.score}\u5206\uFF09`).join("\u3001")} \u76F8\u5BF9\u6700\u987A\uFF1B\u8FD1\u4E00\u5E74\u5185 ${bestMonths.map((m) => m.label).join("\u3001")} \u662F\u63A8\u8FDB\u7A97\u53E3\u3002`,
      `\u53D8\u6570\uFF1A${variables[0] ?? ""}\u3002${advice[0] ?? ""}\u3002\u53EA\u8C08\u503E\u5411\u4E0D\u4F5C\u786E\u5B9A\u6027\u65AD\u8A00\uFF0C\u91CD\u5927\u51B3\u5B9A\u7ED3\u5408\u73B0\u5B9E\u4FE1\u606F\u3002`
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
    `\u4E00\u4E8B\u4E00\u65AD\uFF1A\u6211\u53EA\u95EE\u4E00\u4EF6\u4E8B\u2014\u2014\u300C${args.matter}\u300D\u3002\u7ED3\u5408\u672C\u547D\u6839\u57FA\u4E0E\u672A\u6765${args.horizonYears}\u5E74\u5927\u9650\u6D41\u5E74\uFF0C\u7ED9\u51FA\u6210\u8D25\u503E\u5411\u3001\u5E94\u671F\u7A97\u53E3\u3001\u53D8\u6570\u4E0E\u5EFA\u8BAE\uFF0C\u53EA\u8C08\u503E\u5411\u4E0D\u4F5C\u786E\u5B9A\u6027\u65AD\u8A00\uFF0C\u4E0D\u66FF\u6211\u505A\u51B3\u5B9A`
  );
  return {
    matter: args.matter,
    routeLabel: route.label,
    targetPalaces: targets,
    tendency,
    tendencyScore,
    baseScore,
    baseLines,
    years,
    bestYears: bestYears.map((y) => y.year),
    bestMonths,
    variables,
    advice,
    palaces: [.../* @__PURE__ */ new Set([...targets, ...years.flatMap((y) => y.palaces)])],
    reasoning: aiReasoning
  };
}
const CLAIM_RULES = [
  {
    re: /克夫|克妻|克配偶|克另一半/,
    label: "\u514B\u914D\u5076\u7C7B\u65AD\u8BED",
    palaces: ["\u592B\u59BB\u5BAB", "\u798F\u5FB7\u5BAB"],
    keywords: ["\u514B\u592B", "\u514B\u59BB", "\u592B\u59BB\u5BAB\u5316\u5FCC"],
    reframe: "\u73B0\u4EE3\u8BFB\u6CD5\u53EA\u770B\u4EB2\u5BC6\u5173\u7CFB\u8BFE\u9898\u8F7B\u91CD\uFF1A\u592B\u59BB\u5BAB\u89C1\u5FCC\u715E\u591A\u4E3A\u76F8\u5904\u65B9\u5F0F\u8981\u78E8\u5408\uFF0C\u4E0D\u5B58\u5728\u300C\u514B\u300D\u8C01\u7684\u786E\u5B9A\u6027\u65AD\u8A00"
  },
  {
    re: /婚姻不顺|离婚|感情不顺|桃花差|孤独终老|嫁不出去|娶不到/,
    label: "\u5A5A\u59FB\u611F\u60C5\u7C7B\u65AD\u8BED",
    palaces: ["\u592B\u59BB\u5BAB", "\u798F\u5FB7\u5BAB"],
    keywords: ["\u5A5A\u59FB\u4E0D\u987A", "\u592B\u59BB\u5BAB", "\u79BB\u5A5A"],
    reframe: "\u611F\u60C5\u8BFE\u9898\u91CD\u4E0D\u91CD\u770B\u592B\u59BB\u5BAB\u4E0E\u798F\u5FB7\u5BAB\u7684\u5FCC\u715E\u4E0E\u7984\u79D1\u5E73\u8861\uFF0C\u7ECF\u8425\u65B9\u5F0F\u7684\u5F71\u54CD\u8FDC\u5927\u4E8E\u5148\u5929\u7B26\u53F7"
  },
  {
    re: /破财|漏财|守不住财|没财运|穷|败家/,
    label: "\u7834\u8D22\u7C7B\u65AD\u8BED",
    palaces: ["\u8D22\u5E1B\u5BAB", "\u7530\u5B85\u5BAB"],
    keywords: ["\u7834\u8D22", "\u8D22\u5E1B\u5BAB\u5316\u5FCC", "\u6F0F\u8D22"],
    reframe: "\u8D22\u8FD0\u8BFE\u9898\u770B\u8D22\u5E1B\u5BAB\u5FCC\u715E\u4E0E\u7984\u5B58\u5316\u7984\u7684\u5E73\u8861\uFF0C\u5B88\u8D22\u4E60\u60EF\u4E0E\u73B0\u91D1\u6D41\u7BA1\u7406\u5C31\u662F\u6700\u5B9E\u5728\u7684\u5316\u89E3"
  },
  {
    re: /事业无成|怀才不遇|没出息|升不了职|工作不顺/,
    label: "\u4E8B\u4E1A\u7C7B\u65AD\u8BED",
    palaces: ["\u5B98\u7984\u5BAB", "\u547D\u5BAB"],
    keywords: ["\u5B98\u7984\u5BAB\u5316\u5FCC", "\u6000\u624D\u4E0D\u9047"],
    reframe: "\u4E8B\u4E1A\u963B\u529B\u770B\u5B98\u7984\u5BAB\u5FCC\u715E\u4E0E\u4E09\u65B9\u56DB\u6B63\u52A9\u529B\uFF0C\u5927\u9650\u6D41\u5E74\u7A97\u53E3\u5BF9\u4E86\u5B8C\u5168\u53EF\u4EE5\u7FFB\u76D8"
  },
  {
    re: /健康差|多病|短命|身体不好|灾祸|血光/,
    label: "\u5065\u5EB7\u7C7B\u65AD\u8BED",
    palaces: ["\u75BE\u5384\u5BAB", "\u547D\u5BAB"],
    keywords: ["\u75BE\u5384\u5BAB\u5316\u5FCC", "\u5065\u5EB7"],
    reframe: "\u75BE\u5384\u5BAB\u53EA\u4F5C\u4F53\u8D28\u503E\u5411\u53C2\u8003\uFF0C\u7EDD\u4E0D\u4F5C\u75BE\u75C5\u4E0E\u5BFF\u547D\u65AD\u8A00\uFF1B\u89C4\u5F8B\u4F5C\u606F\u4E0E\u4F53\u68C0\u6BD4\u4EFB\u4F55\u65AD\u8BED\u90FD\u7BA1\u7528"
  },
  {
    re: /无子女|克子|没孩子|子女不孝/,
    label: "\u5B50\u5973\u7C7B\u65AD\u8BED",
    palaces: ["\u5B50\u5973\u5BAB", "\u592B\u59BB\u5BAB"],
    keywords: ["\u5B50\u5973\u5BAB\u5316\u5FCC", "\u5B50\u5973\u5BAB"],
    reframe: "\u5B50\u5973\u5BAB\u770B\u7F18\u5206\u4E0E\u76F8\u5904\u65B9\u5F0F\uFF0C\u4E0D\u4F5C\u751F\u80B2\u786E\u5B9A\u6027\u65AD\u8A00\uFF1B\u73B0\u4EE3\u533B\u5B66\u4E0E\u73B0\u5B9E\u6761\u4EF6\u624D\u662F\u51B3\u5B9A\u56E0\u7D20"
  },
  {
    re: /小人多|犯小人|被坑|人缘差/,
    label: "\u5C0F\u4EBA\u7C7B\u65AD\u8BED",
    palaces: ["\u4EC6\u5F79\u5BAB", "\u8FC1\u79FB\u5BAB"],
    keywords: ["\u4EC6\u5F79\u5BAB\u5316\u5FCC", "\u5C0F\u4EBA"],
    reframe: "\u4EBA\u9645\u8BFE\u9898\u770B\u4EC6\u5F79\u5BAB\u5FCC\u715E\uFF0C\u7528\u4EBA\u7559\u75D5\u3001\u5148\u5C0F\u4EBA\u540E\u541B\u5B50\u5373\u53EF\u5316\u89E3\u5927\u534A"
  },
  {
    re: /晚婚|迟婚/,
    label: "\u665A\u5A5A\u7C7B\u65AD\u8BED",
    palaces: ["\u592B\u59BB\u5BAB", "\u547D\u5BAB"],
    keywords: ["\u665A\u5A5A", "\u592B\u59BB\u5BAB"],
    reframe: "\u665A\u5A5A\u591A\u4E3A\u8282\u594F\u504F\u597D\u4E0E\u7F18\u5206\u65F6\u5E8F\uFF0C\u73B0\u4EE3\u793E\u4F1A\u672C\u5C31\u666E\u904D\uFF0C\u4E0D\u5FC5\u5F53\u4F5C\u7F3A\u9677"
  },
  {
    re: /命苦|命不好|运气差|倒霉命/,
    label: "\u547D\u82E6\u7C7B\u65AD\u8BED",
    palaces: ["\u547D\u5BAB", "\u798F\u5FB7\u5BAB"],
    keywords: ["\u547D\u5BAB\u5316\u5FCC", "\u798F\u5FB7\u5BAB\u5316\u5FCC"],
    reframe: "\u547D\u5BAB\u798F\u5FB7\u89C1\u5FCC\u662F\u8BFE\u9898\u504F\u91CD\u7684\u7B26\u53F7\uFF0C\u4F46\u683C\u5C40\u3001\u4E09\u65B9\u56DB\u6B63\u4E0E\u5927\u9650\u7A97\u53E3\u5171\u540C\u51B3\u5B9A\u4EBA\u751F\u8D70\u5411"
  }
];
async function verifyDuanyu(ctx, args, enhance) {
  const chart = castChart(args);
  const rule = CLAIM_RULES.find((r) => r.re.test(args.claim)) ?? null;
  const mentionedPalaces = chart.palaces.map((p) => p.name).filter((n) => args.claim.includes(n));
  const targets = rule?.palaces ?? (mentionedPalaces.length ? mentionedPalaces : ["\u547D\u5BAB", "\u592B\u59BB\u5BAB", "\u8D22\u5E1B\u5BAB"]);
  const checks = [];
  const natalJi = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC");
  const natalLu = chart.sihua.find((s) => s.mutagen === "\u5316\u7984");
  for (const t of targets) {
    const p = palaceOf(chart, t);
    if (!p) continue;
    const sha = [...p.majorStars, ...p.minorStars].filter((s) => SHA_STARS.includes(s.name));
    checks.push({
      label: `${t}\u715E\u661F`,
      kind: "\u652F\u6301",
      hit: sha.length >= 2,
      detail: sha.length ? `${t}\u89C1\u715E\u661F ${sha.map((s) => s.name).join("\u3001")}\uFF08${sha.length} \u9897${sha.length >= 2 ? "\uFF0C\u715E\u6C14\u504F\u91CD" : "\uFF0C\u4E00\u9897\u5C5E\u5E38\u89C1\u914D\u7F6E"}\uFF09` : `${t}\u65E0\u64CE\u7F8A\u9640\u7F57\u706B\u94C3\u7A7A\u52AB\u7B49\u715E\u661F`
    });
    const dim = p.majorStars.filter((s) => s.brightness === "\u9677" || s.brightness === "\u4E0D");
    const bright = p.majorStars.filter((s) => s.brightness === "\u5E99" || s.brightness === "\u65FA");
    if (p.majorStars.length) {
      checks.push({
        label: `${t}\u4E3B\u661F\u4EAE\u5EA6`,
        kind: "\u652F\u6301",
        hit: dim.length > 0 && bright.length === 0,
        detail: `${t}\u4E3B\u661F ${p.majorStars.map((s) => `${s.name}${s.brightness ? `(${s.brightness})` : ""}`).join("\u3001")}` + (bright.length ? "\uFF0C\u6709\u5E99\u65FA\u4E3B\u661F\u5750\u9547" : dim.length ? "\uFF0C\u4E3B\u661F\u843D\u9677" : "")
      });
    } else {
      const borrowed = majorStarsOf(chart, t);
      checks.push({
        label: `${t}\u4E3B\u661F\u4EAE\u5EA6`,
        kind: "\u652F\u6301",
        hit: false,
        detail: `${t}\u65E0\u4E3B\u661F\uFF0C\u501F\u5BF9\u5BAB${borrowed.stars.join("\u3001") || "\u661F\u66DC"}\u8BBA\uFF0C\u672C\u8EAB\u4E0D\u6784\u6210\u51F6\u8C61`
      });
    }
    const aux = [...p.majorStars, ...p.minorStars].filter((s) => ["\u5DE6\u8F85", "\u53F3\u5F3C", "\u6587\u660C", "\u6587\u66F2", "\u5929\u9B41", "\u5929\u94BA", "\u7984\u5B58"].includes(s.name));
    if (aux.length) {
      checks.push({
        label: `${t}\u5409\u8F85`,
        kind: "\u53CD\u8BC1",
        hit: true,
        detail: `${t}\u6709\u5409\u8F85 ${aux.map((s) => s.name).join("\u3001")} \u6276\u52A9\uFF0C\u8BFE\u9898\u6709\u7F13\u51B2`
      });
    }
  }
  if (natalJi) {
    const intoTarget = targets.includes(natalJi.palace);
    const chongTarget = targets.includes(oppositePalace(chart, natalJi.palace));
    checks.push({
      label: "\u751F\u5E74\u5316\u5FCC\u843D\u70B9",
      kind: "\u652F\u6301",
      hit: intoTarget || chongTarget,
      detail: intoTarget ? `\u751F\u5E74${natalJi.star}\u5316\u5FCC\u6B63\u5165${natalJi.palace}\uFF0C\u4E0E\u65AD\u8BED\u76F8\u5173\u5BAB\u91CD\u5408\u2014\u2014\u8FD9\u662F\u8BE5\u65AD\u8BED\u6700\u53EF\u80FD\u7684\u6765\u6E90` : chongTarget ? `\u751F\u5E74${natalJi.star}\u5316\u5FCC\u5728${natalJi.palace}\u51B2${oppositePalace(chart, natalJi.palace)}\uFF0C\u95F4\u63A5\u7275\u52A8\u76F8\u5173\u5BAB` : `\u751F\u5E74${natalJi.star}\u5316\u5FCC\u5165${natalJi.palace}\uFF0C\u4E0E\u65AD\u8BED\u76F8\u5173\u5BAB\uFF08${targets.join("\u3001")}\uFF09\u4E0D\u91CD\u5408\u4E5F\u4E0D\u76F8\u51B2`
    });
  }
  if (natalLu && targets.includes(natalLu.palace)) {
    checks.push({
      label: "\u751F\u5E74\u5316\u7984\u843D\u70B9",
      kind: "\u53CD\u8BC1",
      hit: true,
      detail: `\u751F\u5E74${natalLu.star}\u5316\u7984\u5165${natalLu.palace}\uFF0C\u76F8\u5173\u9886\u57DF\u6709\u7984\u7167\u62C2\uFF0C\u4E0E\u65AD\u8BED\u65B9\u5411\u76F8\u53CD`
    });
  }
  const supportHits = checks.filter((c) => c.kind === "\u652F\u6301" && c.hit).length;
  const counterHits = checks.filter((c) => c.kind === "\u53CD\u8BC1" && c.hit).length;
  const verdict = !rule && !mentionedPalaces.length ? "\u4F9D\u636E\u4E0D\u8DB3\uFF0C\u65E0\u6CD5\u9274\u5B9A" : supportHits >= 3 && counterHits === 0 ? "\u76D8\u9762\u786E\u6709\u6B64\u8C61\uFF08\u8BFE\u9898\u504F\u91CD\uFF09" : supportHits >= 2 ? "\u90E8\u5206\u6210\u7ACB\uFF08\u6709\u8BFE\u9898\uFF0C\u4F46\u88AB\u5938\u5927\uFF09" : supportHits === 1 ? "\u4F9D\u636E\u8584\u5F31\uFF08\u591A\u4E3A\u7275\u5F3A\u9644\u4F1A\uFF09" : "\u76D8\u9762\u4E0D\u652F\u6301\u6B64\u65AD\u8BED";
  const keywords = rule?.keywords ?? [args.claim.replace(/[，。！？、\s]/g, "").slice(0, 6)];
  const graphHits = [];
  for (const kw of keywords) {
    if (kw.length < 2) continue;
    const nodes = await queryByKeyword(ctx, kw, 6);
    for (const n of nodes) {
      if (graphHits.length >= 4) break;
      if (n.label.includes(kw) || n.desc.includes(kw)) {
        graphHits.push({
          label: n.label,
          text: n.desc.length > 320 ? n.desc.slice(0, 320) + "\u2026" : n.desc,
          source: n.source,
          license: n.license
        });
      }
    }
    if (graphHits.length >= 4) break;
  }
  const citeRaw = [
    ...graphHits.slice(0, 4),
    ...await Promise.all(targets.map((t) => citeNode(ctx, t)))
  ];
  if (natalJi && targets.includes(natalJi.palace)) {
    citeRaw.push(await citeNode(ctx, `\u5316\u5FCC\u5165${natalJi.palace}`, `\u751F\u5E74${natalJi.star}\u5316\u5FCC\u5165${natalJi.palace}`));
  }
  const citations = dedupeCitations(citeRaw, 12);
  const reframe = rule?.reframe ?? "\u4EFB\u4F55\u5355\u53E5\u65AD\u8BED\u90FD\u8981\u56DE\u5230\u6574\u76D8\u4E09\u65B9\u56DB\u6B63\u3001\u56DB\u5316\u4E0E\u5927\u9650\u6D41\u5E74\u7EFC\u5408\u770B\uFF0C\u8131\u79BB\u6574\u76D8\u7684\u5413\u4EBA\u7ED3\u8BBA\u90FD\u4E0D\u6210\u7ACB";
  const facts = [
    `\u5F85\u9274\u5B9A\u65AD\u8BED\uFF1A\u300C${args.claim}\u300D${rule ? `\uFF08\u5F52\u7C7B\u4E3A${rule.label}\uFF0C\u6838\u67E5\u76F8\u5173\u5BAB ${targets.join("\u3001")}\uFF09` : mentionedPalaces.length ? `\uFF08\u6838\u67E5\u65AD\u8BED\u63D0\u5230\u7684 ${targets.join("\u3001")}\uFF09` : "\uFF08\u672A\u8BC6\u522B\u51FA\u660E\u786E\u65AD\u8BED\u7C7B\u578B\uFF0C\u6309\u547D/\u592B\u59BB/\u8D22\u5E1B\u4E09\u5BAB\u7C97\u67E5\uFF09"}\u3002`,
    "\u9010\u9879\u6838\u67E5\uFF1A\n" + checks.map((c) => `${c.kind}\u9879\xB7${c.label}\uFF1A${c.hit ? "\u547D\u4E2D" : "\u672A\u547D\u4E2D"}\u2014\u2014${c.detail}`).join("\n"),
    `\u652F\u6301\u9879\u547D\u4E2D ${supportHits} \u9879\u3001\u53CD\u8BC1\u9879\u547D\u4E2D ${counterHits} \u9879\uFF0C\u9274\u5B9A\u7ED3\u8BBA\uFF1A${verdict}\u3002`,
    graphHits.length ? `\u56FE\u8C31\u68C0\u7D22\u5230\u76F8\u5173\u539F\u6587 ${graphHits.length} \u6761\uFF08\u89C1\u4F9D\u636E\uFF09\uFF0C\u53EF\u6838\u5BF9\u8BE5\u65AD\u6CD5\u7684\u51FA\u5904\u4E0E\u9002\u7528\u6761\u4EF6\u3002` : `\u56FE\u8C31\u672A\u68C0\u7D22\u5230\u300C${keywords[0] ?? args.claim}\u300D\u7684\u76F4\u63A5\u65AD\u8BED\u539F\u6587\uFF0C\u8BE5\u8BF4\u6CD5\u5728\u672C\u7AD9\u56FE\u8C31\u4E2D\u65E0\u51FA\u5904\u652F\u6301\u3002`,
    `\u6E29\u548C\u8F6C\u8FF0\uFF1A${reframe}\u3002`
  ];
  const reasoning = {
    found: citations.length > 0,
    title: "\u65AD\u8BED\u9274\u5B9A",
    facts,
    steps: [
      `\u9274\u5B9A\u8DEF\u7531\uFF1A\u300C${args.claim}\u300D\u2192 ${rule?.label ?? "\u901A\u7528\u6838\u67E5"}\uFF08\u76F8\u5173\u5BAB ${targets.join("\u3001")}\uFF09`,
      "\u6838\u67E5\u89C4\u5219\uFF1A\u76F8\u5173\u5BAB\u715E\u661F\u22652\u3001\u4E3B\u661F\u843D\u9677\u65E0\u5E99\u65FA\u3001\u751F\u5E74\u5316\u5FCC\u5165/\u51B2\u76F8\u5173\u5BAB\u4E3A\u652F\u6301\u9879\uFF1B\u5409\u8F85\u6276\u52A9\u3001\u751F\u5E74\u5316\u7984\u5165\u76F8\u5173\u5BAB\u4E3A\u53CD\u8BC1\u9879",
      `\u56FE\u8C31\u539F\u6587\u68C0\u7D22\uFF1A\u5173\u952E\u8BCD ${keywords.join("\u3001")}\uFF0C\u547D\u4E2D ${graphHits.length} \u6761${graphHits.length ? "" : "\uFF08\u65E0\u51FA\u5904\uFF0C\u660E\u8BF4\uFF09"}`
    ],
    conclusion: [
      `\u9274\u5B9A\u7ED3\u8BBA\uFF1A${verdict}\u3002\u652F\u6301\u9879 ${supportHits} \u9879\u3001\u53CD\u8BC1\u9879 ${counterHits} \u9879` + (checks.find((c) => c.kind === "\u652F\u6301" && c.hit) ? `\uFF1B\u6700\u5173\u952E\u7684\u4E00\u6761\u662F\u2014\u2014${checks.find((c) => c.kind === "\u652F\u6301" && c.hit).detail}\u3002` : "\uFF1B\u76D8\u9762\u627E\u4E0D\u5230\u652F\u6491\u8FD9\u53E5\u65AD\u8BED\u7684\u914D\u7F6E\u3002"),
      `${reframe}\u3002${graphHits.length ? "\u56FE\u8C31\u539F\u6587\u5DF2\u9644\u5728\u4F9D\u636E\u91CC\uFF0C\u53EF\u6838\u5BF9\u9002\u7528\u6761\u4EF6\uFF0C\u522B\u88AB\u65AD\u7AE0\u53D6\u4E49\u5413\u4F4F\u3002" : "\u4E14\u672C\u7AD9\u56FE\u8C31\u67E5\u4E0D\u5230\u8FD9\u53E5\u65AD\u8BED\u7684\u539F\u6587\u51FA\u5904\uFF0C\u66F4\u4E0D\u5FC5\u5F53\u771F\u3002"}`,
      "\u9274\u5B9A\u53EA\u8C08\u76D8\u9762\u7B26\u53F7\u4E0E\u8BFE\u9898\u8F7B\u91CD\uFF0C\u4E0D\u4F5C\u5A5A\u5AC1\u3001\u5065\u5EB7\u3001\u8D22\u8FD0\u7684\u786E\u5B9A\u6027\u65AD\u8A00\uFF1B\u82E5\u6709\u4EBA\u7528\u65AD\u8BED\u5236\u9020\u7126\u8651\u518D\u5356\u5316\u89E3\uFF0C\u52A1\u5FC5\u8B66\u60D5\u3002"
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
    `\u6709\u4EBA\u7ED9\u6211\u4E00\u53E5\u65AD\u8BED\uFF1A\u300C${args.claim}\u300D\u3002\u5E2E\u6211\u9274\u5B9A\uFF1A\u6211\u7684\u76D8\u662F\u5426\u771F\u6709\u6B64\u8C61\u3001\u56FE\u8C31\u91CC\u6709\u6CA1\u6709\u4F9D\u636E\u3001\u7ED3\u8BBA\u5206\u7EA7\u5982\u4F55\u3002\u6E29\u548C\u8F6C\u8FF0\u3001\u7ED9\u8F6C\u673A\u4E0E\u5316\u89E3\uFF0C\u4E0D\u7167\u642C\u5413\u4EBA\u7ED3\u8BBA\uFF0C\u4E0D\u4F5C\u786E\u5B9A\u6027\u65AD\u8A00`
  );
  return {
    claim: args.claim,
    claimLabel: rule?.label ?? "\u901A\u7528\u65AD\u8BED",
    targetPalaces: targets,
    checks,
    supportHits,
    counterHits,
    verdict,
    reframe,
    graphHitCount: graphHits.length,
    palaces: targets,
    reasoning: aiReasoning
  };
}
async function relationshipTimeline(ctx, args, enhance) {
  const chartA = castChart(args.a);
  const chartB = castChart(args.b);
  const REL = ["\u592B\u59BB\u5BAB", "\u798F\u5FB7\u5BAB", "\u547D\u5BAB"];
  const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  const personYear = (_chart, input, year, label) => {
    const p = periodFortune(input, `${year}-06-15`);
    let score = 0;
    const lines = [];
    if (p.yearly) {
      if (REL.includes(p.yearly.palace)) {
        score += 6;
        lines.push(`${label}\u6D41\u5E74\u547D\u5BAB\u843D${p.yearly.palace}\uFF0C\u8BE5\u5E74\u5FC3\u601D\u5728\u5173\u7CFB\u4E0A\uFF08+6\uFF09`);
      }
      for (const m of p.yearly.mutagen) {
        if (!REL.includes(m.palace)) continue;
        const w = m.mutagen === "\u7984" ? 14 : m.mutagen === "\u79D1" ? 9 : m.mutagen === "\u6743" ? 5 : -16;
        score += w;
        lines.push(`${label}\u6D41\u5E74${m.star}\u5316${m.mutagen}\u5165${m.palace}${m.mutagen === "\u5FCC" ? "\uFF0C\u5173\u7CFB\u8BFE\u9898" : "\uFF0C\u5173\u7CFB\u5F97\u52A9\u529B"}\uFF08${w > 0 ? "+" : ""}${w}\uFF09`);
      }
    }
    return { score, lines, stemBranch: p.yearly?.stemBranch ?? "" };
  };
  const years = Array.from({ length: 10 }, (_, i) => {
    const year = currentYear + i;
    const ya = personYear(chartA, args.a, year, "\u7532\u65B9");
    const yb = personYear(chartB, args.b, year, "\u4E59\u65B9");
    const score = clampScore(50 + (ya.score + yb.score) * 0.7);
    const level = score >= 68 ? "\u751C\u871C\u987A\u9042" : score >= 56 ? "\u5E73\u7A33\u5411\u597D" : score >= 44 ? "\u5E73\u4E2D\u6709\u78E8" : "\u9700\u8981\u7ECF\u8425";
    const lines = [...ya.lines, ...yb.lines];
    return {
      year,
      score,
      level,
      stemBranchA: ya.stemBranch,
      stemBranchB: yb.stemBranch,
      lines: lines.length ? lines : ["\u53CC\u65B9\u6D41\u5E74\u56DB\u5316\u672A\u76F4\u843D\u592B\u59BB/\u798F\u5FB7/\u547D\u5BAB\uFF0C\u5173\u7CFB\u9760\u65E5\u5E38\u7ECF\u8425"],
      tip: level === "\u751C\u871C\u987A\u9042" ? "\u9002\u5408\u63A8\u8FDB\u5173\u7CFB\u5927\u4E8B\uFF08\u89C1\u5BB6\u957F\u3001\u8BA2\u5A5A\u3001\u5171\u540C\u8BA1\u5212\uFF09\uFF0C\u628A\u597D\u5E74\u4EFD\u7528\u8DB3" : level === "\u5E73\u7A33\u5411\u597D" ? "\u9002\u5408\u4E00\u8D77\u505A\u65B0\u5C1D\u8BD5\u3001\u65C5\u884C\u4E0E\u5171\u540C\u76EE\u6807\uFF0C\u611F\u60C5\u5728\u884C\u52A8\u91CC\u5347\u6E29" : level === "\u5E73\u4E2D\u6709\u78E8" ? "\u5C0F\u6469\u64E6\u591A\u6E90\u4E8E\u5FD9\u4E0E\u7D2F\uFF0C\u7559\u56FA\u5B9A\u966A\u4F34\u65F6\u95F4\uFF0C\u5FCC\u7FFB\u65E7\u8D26" : "\u5316\u5FCC\u7275\u52A8\u5173\u7CFB\u5BAB\u7684\u5E74\u4EFD\uFF1A\u91CD\u8981\u51B3\u5B9A\u653E\u6162\u3001\u6C9F\u901A\u9009\u72B6\u6001\u597D\u65F6\uFF0C\u71AC\u8FC7\u53BB\u5C31\u662F\u78E8\u5408\u5347\u7EA7"
    };
  });
  const sweetest = [...years].sort((x, y) => y.score - x.score)[0];
  const hardest = [...years].sort((x, y) => x.score - y.score)[0];
  const citeRaw = [
    await citeNode(ctx, "\u5408\u76D8\u5206\u6790\u6838\u5FC3\u6846\u67B6"),
    await citeNode(ctx, "\u592B\u59BB\u5BAB"),
    await citeNode(ctx, "\u798F\u5FB7\u5BAB"),
    await citeNode(ctx, "\u5316\u7984\u5165\u592B\u59BB\u5BAB"),
    await citeNode(ctx, "\u5316\u5FCC\u5165\u592B\u59BB\u5BAB")
  ];
  const citations = dedupeCitations(citeRaw, 10);
  const facts = [
    `\u5173\u7CFB\u65F6\u95F4\u7EBF ${currentYear}\u2013${currentYear + 9} \u5E74\u9010\u5E74\u53C2\u8003\u5206\uFF1A` + years.map((y) => `${y.year}\u5E74${y.score}\u5206(${y.level})`).join("\u3001") + "\u3002",
    `\u6700\u751C\u5E74\u4EFD\uFF1A${sweetest.year}\u5E74\uFF08${sweetest.score}\u5206\uFF09\uFF1A${sweetest.lines.join("\uFF1B")}\u3002`,
    `\u6700\u9700\u8981\u7ECF\u8425\u7684\u5E74\u4EFD\uFF1A${hardest.year}\u5E74\uFF08${hardest.score}\u5206\uFF09\uFF1A${hardest.lines.join("\uFF1B")}\u3002${hardest.tip}\u3002`,
    "\u9010\u5E74\u660E\u7EC6\uFF1A\n" + years.map((y) => `${y.year}\u5E74 \u7532\u65B9\u6D41\u5E74${y.stemBranchA}/\u4E59\u65B9\u6D41\u5E74${y.stemBranchB}\uFF0C${y.score}\u5206\xB7${y.level}\uFF1A${y.lines.join("\uFF1B")}`).join("\n")
  ];
  const reasoning = {
    found: citations.length > 0,
    title: "\u5173\u7CFB\u65F6\u95F4\u7EBF \xB7 \u672A\u676510\u5E74",
    facts,
    steps: [
      "\u65F6\u95F4\u7EBF\u8DEF\u7531\uFF1A\u53CC\u65B9\u672A\u6765 10 \u5E74\u9010\u5E74\u6D41\u5E74\u56DB\u5316\u5165\u592B\u59BB/\u798F\u5FB7/\u547D\u5BAB\u5408\u5E76\u6253\u5206",
      "\u8BC4\u5206\u89C4\u5219\uFF1A50+(\u53CC\u65B9\u6D41\u5E74\u547D\u5BAB\u843D\u5173\u7CFB\u5BAB\u6BCF\u4EBA+6\u3001\u56DB\u5316\u5165\u5173\u7CFB\u5BAB \u7984+14/\u79D1+9/\u6743+5/\u5FCC-16 \u4E4B\u548C)\xD70.7\uFF0C\u94B3\u5236 5\u201395",
      `\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D ${citations.length} \u6761\uFF08\u5408\u76D8\u6846\u67B6\u4E0E\u592B\u59BB/\u798F\u5FB7\u5BAB\u65AD\u8BED\uFF09`
    ],
    conclusion: [
      `\u672A\u6765 10 \u5E74\u91CC\uFF0C${sweetest.year}\u5E74\u662F\u76F8\u5BF9\u6700\u751C\u7684\u4E00\u5E74\uFF08\u53C2\u8003\u5206 ${sweetest.score}\uFF09\uFF0C${hardest.year}\u5E74\u6700\u9700\u8981\u7528\u5FC3\u7ECF\u8425\uFF08${hardest.score}\u5206\uFF09\u3002`,
      `${hardest.year}\u5E74\u4E0D\u662F\u300C\u611F\u60C5\u5371\u673A\u5E74\u300D\u7684\u65AD\u8A00\uFF0C\u800C\u662F\u5316\u5FCC\u7275\u52A8\u5173\u7CFB\u5BAB\u3001\u66F4\u8003\u9A8C\u6C9F\u901A\u65B9\u5F0F\u7684\u5E74\u4EFD\uFF1A${hardest.tip}\u3002`,
      "\u66F2\u7EBF\u662F\u6D41\u5E74\u89E6\u53D1\u7684\u76F8\u5BF9\u6BD4\u8F83\uFF0C\u53EA\u8C08\u503E\u5411\uFF1B\u5173\u7CFB\u8D28\u91CF\u7EC8\u7A76\u53D6\u51B3\u4E8E\u73B0\u5B9E\u4E2D\u7684\u6C9F\u901A\u4E0E\u7ECF\u8425\u3002"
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
    "\u5E2E\u6211\u4EEC\u770B\u672A\u676510\u5E74\u7684\u5173\u7CFB\u65F6\u95F4\u7EBF\uFF1A\u54EA\u5E74\u6700\u751C\u3001\u54EA\u5E74\u6700\u9700\u8981\u7ECF\u8425\u3001\u9010\u5E74\u600E\u4E48\u76F8\u5904\uFF0C\u53EA\u8C08\u503E\u5411\u4E0E\u7ECF\u8425\u5EFA\u8BAE\uFF0C\u4E0D\u4F5C\u5206\u79BB\u4E0E\u5426\u7684\u786E\u5B9A\u6027\u65AD\u8A00"
  );
  return {
    years,
    sweetestYear: sweetest.year,
    hardestYear: hardest.year,
    palaces: REL,
    reasoning: aiReasoning
  };
}
const PALACE_YI = {
  "\u547D\u5BAB": "\u4E3B\u52A8\u884C\u52A8\u3001\u5C55\u793A\u81EA\u5DF1",
  "\u5144\u5F1F\u5BAB": "\u8054\u7EDC\u670B\u53CB\u3001\u56E2\u961F\u534F\u4F5C",
  "\u592B\u59BB\u5BAB": "\u966A\u4F34\u4F34\u4FA3\u3001\u8868\u8FBE\u5FC3\u610F",
  "\u5B50\u5973\u5BAB": "\u4EB2\u5B50\u65F6\u5149\u3001\u521B\u610F\u8F93\u51FA",
  "\u8D22\u5E1B\u5BAB": "\u8C08\u94B1\u7406\u8D22\u3001\u63A8\u8FDB\u6536\u6B3E",
  "\u75BE\u5384\u5BAB": "\u8FD0\u52A8\u517B\u751F\u3001\u89C4\u5F8B\u4F5C\u606F",
  "\u8FC1\u79FB\u5BAB": "\u5916\u51FA\u8D70\u52A8\u3001\u89C1\u65B0\u5BA2\u6237",
  "\u4EC6\u5F79\u5BAB": "\u8BF7\u4EBA\u5E2E\u5FD9\u3001\u62D3\u5C55\u4EBA\u8109",
  "\u5B98\u7984\u5BAB": "\u63A8\u8FDB\u9879\u76EE\u3001\u4E89\u53D6\u673A\u4F1A",
  "\u7530\u5B85\u5BAB": "\u6574\u7406\u5BB6\u5C45\u3001\u5904\u7406\u8D44\u4EA7",
  "\u798F\u5FB7\u5BAB": "\u653E\u677E\u5145\u7535\u3001\u4EAB\u53D7\u751F\u6D3B",
  "\u7236\u6BCD\u5BAB": "\u95EE\u5019\u957F\u8F88\u3001\u529E\u6587\u4E66\u624B\u7EED"
};
const PALACE_SHEN = {
  "\u547D\u5BAB": "\u51B2\u52A8\u51B3\u5B9A\u3001\u786C\u625B\u5230\u5E95",
  "\u5144\u5F1F\u5BAB": "\u501F\u8D37\u62C5\u4FDD\u3001\u53E3\u820C\u4E89\u6267",
  "\u592B\u59BB\u5BAB": "\u7FFB\u65E7\u8D26\u3001\u51B7\u6218\u8D4C\u6C14",
  "\u5B50\u5973\u5BAB": "\u5BF9\u665A\u8F88\u53D1\u706B\u3001\u6295\u673A\u53D6\u5DE7",
  "\u8D22\u5E1B\u5BAB": "\u5927\u989D\u652F\u51FA\u3001\u51B2\u52A8\u6295\u8D44",
  "\u75BE\u5384\u5BAB": "\u71AC\u591C\u900F\u652F\u3001\u5FFD\u89C6\u5C0F\u6059",
  "\u8FC1\u79FB\u5BAB": "\u4ED3\u4FC3\u8FDC\u884C\u3001\u4E0E\u4EBA\u51B2\u7A81",
  "\u4EC6\u5F79\u5BAB": "\u8F7B\u4FE1\u4ED6\u4EBA\u3001\u80CC\u540E\u8BAE\u8BBA",
  "\u5B98\u7984\u5BAB": "\u9876\u649E\u4E0A\u53F8\u3001\u8DF3\u69FD\u51B2\u52A8",
  "\u7530\u5B85\u5BAB": "\u5927\u52A8\u571F\u6728\u3001\u623F\u4EA7\u7EA0\u7EB7",
  "\u798F\u5FB7\u5BAB": "\u94BB\u725B\u89D2\u5C16\u3001\u8FC7\u5EA6\u6D88\u8D39",
  "\u7236\u6BCD\u5BAB": "\u4E0E\u957F\u8F88\u4E89\u6267\u3001\u8BC1\u4EF6\u758F\u6F0F"
};
async function morningReport(ctx, args, enhance) {
  const chart = castChart(args);
  const input = { date: args.date, time: args.time, gender: args.gender, city: args.city };
  const base = args.today ? /* @__PURE__ */ new Date(`${args.today}T12:00:00`) : /* @__PURE__ */ new Date();
  const period = periodFortune(input, fmtDate(base));
  const daily = period.daily;
  const mutagen = daily?.mutagen ?? [];
  const lu = mutagen.find((m) => m.mutagen === "\u7984") ?? null;
  const ji = mutagen.find((m) => m.mutagen === "\u5FCC") ?? null;
  let score = 55;
  const scoreLines = [];
  for (const m of mutagen) {
    const w = m.mutagen === "\u7984" ? m.palace === "\u547D\u5BAB" ? 14 : 9 : m.mutagen === "\u6743" ? 6 : m.mutagen === "\u79D1" ? 7 : m.palace === "\u547D\u5BAB" ? -16 : -9;
    score += w;
    scoreLines.push(`\u6D41\u65E5${m.star}\u5316${m.mutagen}\u5165${m.palace}\uFF08${w > 0 ? "+" : ""}${w}\uFF09`);
  }
  score = clampScore(score);
  const level = score >= 72 ? "\u987A\u52BF\u65E5" : score >= 58 ? "\u5E73\u7A33\u5411\u597D" : score >= 45 ? "\u5E73\u4E2D\u6709\u614E" : "\u5B9C\u5B88\u4E0D\u5B9C\u653B";
  const yi = [];
  for (const m of mutagen.filter((x) => x.mutagen !== "\u5FCC")) {
    const item = PALACE_YI[m.palace];
    if (item && !yi.includes(item)) yi.push(item);
  }
  const shen = [];
  if (ji && PALACE_SHEN[ji.palace]) shen.push(PALACE_SHEN[ji.palace]);
  const dailyMing = daily?.palace ?? "\u547D\u5BAB";
  const message = lu ? `\u6D41\u65E5\u547D\u5BAB\u884C\u81F3${dailyMing}\uFF0C${lu.star}\u5316\u7984\u5165${lu.palace}\u2014\u2014\u4ECA\u5929\u628A\u529B\u6C14\u7528\u5728${themeOf(lu.palace)}\u4E0A\uFF0C\u987A\u52BF\u800C\u4E3A` + (ji ? `\uFF1B${ji.star}\u5316\u5FCC\u5165${ji.palace}\uFF0C${themeOf(ji.palace)}\u7559\u4E00\u70B9\u4F59\u5730\u5373\u53EF` : "") + "\u3002" : `\u6D41\u65E5\u547D\u5BAB\u884C\u81F3${dailyMing}\uFF0C\u4ECA\u65E5\u4E3B\u9898\u662F${themeOf(dailyMing)}\uFF0C\u7A33\u624E\u7A33\u6253\u5373\u662F\u8FDB\u53D6\u3002`;
  const citeRaw = [];
  for (const m of mutagen) {
    citeRaw.push(await citeNode(ctx, `\u5316${m.mutagen}\u5165${m.palace}`, `\u6D41\u65E5${m.star}\u5316${m.mutagen}\u5165${m.palace}`));
  }
  citeRaw.push(await citeNode(ctx, dailyMing));
  const citations = dedupeCitations(citeRaw, 10);
  void chart;
  const facts = [
    `${fmtDate(base)} ${WEEKDAYS[base.getDay()] ?? ""}\u6668\u62A5\uFF1A\u6D41\u65E5${daily?.stemBranch ?? ""}\u3001\u6D41\u65E5\u547D\u5BAB\u843D${dailyMing}\uFF08${themeOf(dailyMing)}\uFF09\uFF0C\u6D41\u6708${period.monthly?.stemBranch ?? ""}\u3001\u6D41\u5E74${period.yearly?.stemBranch ?? ""}\u3002`,
    `\u4ECA\u65E5\u53C2\u8003\u5206 ${score}\uFF08${level}\uFF09\uFF1A${scoreLines.join("\uFF1B")}\u3002`,
    `\u5B9C\uFF1A${yi.join("\uFF1B") || "\u987A\u5176\u81EA\u7136"}\u3002\u614E\uFF1A${shen.join("\uFF1B") || "\u65E0\u7279\u522B\u5FCC\u8BB3"}\u3002`,
    `\u5BC4\u8BED\uFF1A${message}`
  ];
  const reasoning = {
    found: citations.length > 0,
    title: "\u6BCF\u65E5\u6668\u62A5",
    facts,
    steps: [
      "\u6668\u62A5\u8DEF\u7531\uFF1A\u6D41\u65E5\u5E72\u652F/\u547D\u5BAB/\u56DB\u5316\u843D\u5BAB\uFF08periodFortune\uFF0C\u4E0E\u6BCF\u65E5\u8FD0\u52BF\u5361\u540C\u53E3\u5F84\uFF09",
      "\u8BC4\u5206\u89C4\u5219\uFF1A55+\u6D41\u65E5\u56DB\u5316\uFF08\u7984\u5165\u547D+14/\u5165\u4ED6\u5BAB+9\u3001\u6743+6\u3001\u79D1+7\u3001\u5FCC\u5165\u547D-16/\u5165\u4ED6\u5BAB-9\uFF09\uFF1B\u5B9C\u53D6\u7984\u79D1\u6743\u843D\u5BAB\u4E3B\u9898\uFF0C\u614E\u53D6\u5316\u5FCC\u843D\u5BAB\u4E3B\u9898",
      `\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D ${citations.length} \u6761\uFF08\u6D41\u65E5\u56DB\u5316\u843D\u5BAB\u65AD\u8BED\uFF09`
    ],
    conclusion: [
      message,
      `\u4ECA\u65E5\u53C2\u8003\u5206 ${score}\uFF08${level}\uFF09\u3002\u5B9C\uFF1A${yi.join("\uFF1B") || "\u987A\u5176\u81EA\u7136"}\uFF1B\u614E\uFF1A${shen.join("\uFF1B") || "\u65E0\u7279\u522B\u5FCC\u8BB3"}\u3002`,
      "\u6668\u62A5\u662F\u6D41\u65E5\u89E6\u53D1\u7684\u503E\u5411\u63D0\u9192\uFF0C\u53C2\u8003\u5206\u975E\u5409\u51F6\u65AD\u8A00\uFF1B\u91CD\u8981\u4E8B\u9879\u7ED3\u5408\u73B0\u5B9E\u5B89\u6392\u3002"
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
    "\u7ED9\u6211\u4ECA\u5929\u7684\u6BCF\u65E5\u6668\u62A5\uFF1A\u6D41\u65E5\u56DB\u5316\u600E\u4E48\u843D\u3001\u4ECA\u65E5\u5B9C\u4EC0\u4E48\u614E\u4EC0\u4E48\u3001\u4E00\u53E5\u5BC4\u8BED\uFF0C\u53EA\u8C08\u503E\u5411\u4E0D\u4F5C\u786E\u5B9A\u6027\u65AD\u8A00"
  );
  return {
    date: fmtDate(base),
    weekday: WEEKDAYS[base.getDay()] ?? "",
    stemBranch: daily?.stemBranch ?? "",
    dailyMing,
    monthlyStemBranch: period.monthly?.stemBranch ?? "",
    yearlyStemBranch: period.yearly?.stemBranch ?? "",
    mutagen,
    score,
    level,
    yi: yi.slice(0, 3),
    shen: shen.slice(0, 2),
    message,
    scoreLines,
    palaces: [.../* @__PURE__ */ new Set([dailyMing, ...mutagen.map((m) => m.palace)])],
    reasoning: aiReasoning
  };
}
export {
  jiTrace,
  morningReport,
  oneMatter,
  relationshipTimeline,
  verifyDuanyu
};
