// 由 Space 版 server/src/phase9.ts 同源转译（逻辑不变），接口层见 cf-ctx.js。
import { sql, dbOf } from "./cf-ctx.js";
import {
  castChart,
  fortuneTimeline,
  periodFortune
} from "./cast-space.js";
import {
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
const clamp = (v) => Math.max(5, Math.min(95, Math.round(v)));
const SEQ = ["\u7984", "\u6743", "\u79D1", "\u5FCC"];
const ALL_PALACES = [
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
const MAJOR_STARS = [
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
  "\u7834\u519B"
];
async function buildReasoning(ctx, title, facts, steps, conclusion, citeLabels, enhance, question, extraCitations = []) {
  const raw = [];
  for (const label of citeLabels) raw.push(await citeNode(ctx, label));
  const citations = dedupeCitations([...raw, ...extraCitations], 14);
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
const locate = (chart, mutagenStars) => mutagenStars.flatMap((star, i) => {
  const palace = starPalaceOf(chart, star);
  const mutagen = SEQ[i];
  return palace && mutagen ? [{ star, mutagen, palace }] : [];
});
function domainScore(chart, mutagen, targets, mingPalace) {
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
  if (mingPalace && targets.includes(mingPalace)) {
    score += 8;
    lines.push(`\u8FD0\u9650\u547D\u5BAB\u843D${mingPalace} +8`);
  }
  return { score: clamp(score), lines };
}
const CURRICULUM = [
  {
    id: "l1",
    episode: "\u7B2C\u4E00\u96C6",
    title: "\u6392\u76D8\u6839\u57FA\uFF1A\u547D\u5BAB\u3001\u8EAB\u5BAB\u4E0E\u4E94\u884C\u5C40",
    theme: "\u5148\u7ACB\u76D8\uFF0C\u518D\u8C08\u65AD",
    objectives: ["\u8BF4\u6E05\u547D\u5BAB\u4E0E\u8EAB\u5BAB\u5206\u5DE5", "\u77E5\u9053\u4E94\u884C\u5C40\u51B3\u5B9A\u5927\u9650\u8D77\u8FD0\u5C81\u6570", "\u80FD\u5728\u81EA\u5DF1\u76D8\u4E0A\u6307\u51FA\u547D\u5BAB\u5E72\u652F"],
    keyPoints: [
      "\u547D\u5BAB\u770B\u5148\u5929\u683C\u5C40\u4E0E\u4EBA\u751F\u4E3B\u8F74\uFF0C\u8EAB\u5BAB\u770B\u540E\u5929\u7740\u529B\u70B9\uFF0C\u4E2D\u5E74\u540E\u5F71\u54CD\u6E10\u91CD\u3002",
      "\u4E94\u884C\u5C40\uFF08\u6C34\u4E8C\u5C40\u81F3\u706B\u516D\u5C40\uFF09\u7531\u547D\u5BAB\u5E72\u652F\u7EB3\u97F3\u5B9A\uFF0C\u51B3\u5B9A\u5927\u9650\u8D77\u8FD0\u5E74\u9F84\u4E0E\u6BCF\u6B65\u5341\u5E74\u3002",
      "\u6392\u76D8\u5148\u6821\u771F\u592A\u9633\u65F6\u4E0E\u665A\u5B50\u65F6\uFF0C\u65F6\u8FB0\u9519\u4E00\u683C\uFF0C\u547D\u5BAB\u661F\u66DC\u5168\u76D8\u7686\u53D8\u2014\u2014\u5B9A\u76D8\u5148\u4E8E\u65AD\u4E8B\u3002",
      "\u547D\u5BAB\u65E0\u4E3B\u661F\u4E0D\u662F\u574F\u547D\uFF0C\u501F\u5BF9\u5BAB\u4E3B\u661F\u8BBA\uFF0C\u6027\u683C\u66F4\u53D7\u73AF\u5883\u4E0E\u5BF9\u5BAB\u9886\u57DF\u7275\u52A8\u3002"
    ],
    conceptQ: {
      q: "\u4E94\u884C\u5C40\u5728\u6392\u76D8\u4E2D\u7684\u4E3B\u8981\u4F5C\u7528\u662F\uFF1F",
      options: ["\u51B3\u5B9A\u547D\u5BAB\u4E3B\u661F", "\u51B3\u5B9A\u5927\u9650\u8D77\u8FD0\u5C81\u6570", "\u51B3\u5B9A\u56DB\u5316\u843D\u70B9", "\u51B3\u5B9A\u8EAB\u5BAB\u4F4D\u7F6E"],
      answer: 1,
      explain: "\u4E94\u884C\u5C40\u6570\u5373\u5927\u9650\u8D77\u8FD0\u865A\u5C81\uFF1A\u6C34\u4E8C\u5C402\u5C81\u8D77\u8FD0\u3001\u706B\u516D\u5C406\u5C81\u8D77\u8FD0\uFF0C\u5176\u540E\u6BCF\u5341\u5E74\u4E00\u6B65\u3002"
    }
  },
  {
    id: "l2",
    episode: "\u7B2C\u4E8C\u96C6",
    title: "\u5341\u56DB\u4E3B\u661F\uFF1A\u661F\u6027\u603B\u89C8",
    theme: "\u5148\u8BC6\u661F\uFF0C\u518D\u770B\u5BAB",
    objectives: ["\u5206\u6E05\u5317\u6597/\u5357\u6597/\u4E2D\u5929\u661F\u7CFB", "\u8BF4\u51FA\u547D\u5BAB\u4E3B\u661F\u7684\u6838\u5FC3\u661F\u6027", "\u7406\u89E3\u5E99\u65FA\u5229\u9677\u662F\u4EAE\u5EA6\u4E0D\u662F\u5409\u51F6\u5F00\u5173"],
    keyPoints: [
      "\u5341\u56DB\u4E3B\u661F\u5206\u5317\u6597\uFF08\u7D2B\u5FAE\u7CFB\uFF09\u3001\u5357\u6597\uFF08\u5929\u5E9C\u7CFB\uFF09\u4E0E\u4E2D\u5929\uFF08\u592A\u9633\u592A\u9634\uFF09\uFF0C\u661F\u6027\u5148\u4E8E\u5BAB\u4F4D\u3002",
      "\u540C\u4E00\u9897\u661F\u843D\u4E0D\u540C\u5BAB\u4F4D\u53D6\u8C61\u4E0D\u540C\uFF1A\u5148\u5B9A\u661F\u6027\uFF0C\u518D\u770B\u5BAB\u4F4D\u9886\u57DF\uFF0C\u6700\u540E\u770B\u56DB\u5316\u4E0E\u4F1A\u7167\u3002",
      "\u5E99\u65FA\u5F97\u5229\u5E73\u4E0D\u9677\u662F\u4EAE\u5EA6\u5206\u7EA7\uFF0C\u5F71\u54CD\u53D1\u6325\u7A0B\u5EA6\uFF0C\u4E0D\u76F4\u63A5\u7B49\u4E8E\u5409\u51F6\u3002",
      "\u715E\u661F\uFF08\u64CE\u7F8A\u9640\u7F57\u706B\u94C3\u7A7A\u52AB\uFF09\u4E0E\u5409\u8F85\uFF08\u8F85\u5F3C\u660C\u66F2\u9B41\u94BA\uFF09\u662F\u4FEE\u9970\u9879\uFF0C\u8981\u4E0E\u4E3B\u661F\u5408\u770B\u3002"
    ],
    conceptQ: {
      q: "\u770B\u4E00\u9897\u4E3B\u661F\u7684\u6B63\u786E\u6B21\u5E8F\u662F\uFF1F",
      options: ["\u5148\u770B\u5409\u51F6\u518D\u770B\u5BAB\u4F4D", "\u5148\u5B9A\u661F\u6027\uFF0C\u518D\u770B\u843D\u5BAB\u9886\u57DF\uFF0C\u518D\u770B\u56DB\u5316\u4F1A\u7167", "\u53EA\u770B\u4EAE\u5EA6\u5E99\u9677", "\u53EA\u770B\u540C\u5BAB\u715E\u661F"],
      answer: 1,
      explain: "\u661F\u6027\u2192\u5BAB\u4F4D\u53D6\u8C61\u2192\u56DB\u5316\u4E0E\u4E09\u65B9\u4F1A\u7167\uFF0C\u662F\u8BFE\u5802\u53CD\u590D\u5F3A\u8C03\u7684\u8BFB\u76D8\u6B21\u5E8F\u3002"
    }
  },
  {
    id: "l3",
    episode: "\u7B2C\u4E09\u96C6",
    title: "\u5341\u4E8C\u5BAB\u4E0E\u4E09\u65B9\u56DB\u6B63",
    theme: "\u4E00\u5BAB\u5B9A\u4E8B\uFF0C\u4E09\u65B9\u5B9A\u52BF",
    objectives: ["\u80CC\u51FA\u5341\u4E8C\u5BAB\u9886\u57DF", "\u4F1A\u627E\u4EFB\u610F\u5BAB\u7684\u4E09\u65B9\u56DB\u6B63", "\u7406\u89E3\u5BF9\u5BAB\u51B2\u7167\u4E0E\u4E09\u5408\u4F1A\u7167\u7684\u533A\u522B"],
    keyPoints: [
      "\u5341\u4E8C\u5BAB\u5404\u4E3B\u4E00\u57DF\uFF1A\u547D\u8D22\u5B98\u4E3A\u4E8B\u4E1A\u8D22\u8FD0\u4E3B\u8F74\uFF0C\u592B\u59BB\u798F\u5FB7\u770B\u611F\u60C5\u7CBE\u795E\uFF0C\u75BE\u5384\u770B\u4F53\u8D28\u503E\u5411\u3002",
      "\u4E09\u65B9\u56DB\u6B63=\u672C\u5BAB+\u4E09\u5408\u4E24\u5BAB+\u5BF9\u5BAB\uFF0C\u65AD\u4E00\u5BAB\u5FC5\u770B\u56DB\u5BAB\u4F1A\u7167\uFF0C\u5355\u5BAB\u8BBA\u65AD\u6700\u6613\u8BEF\u5224\u3002",
      "\u5BF9\u5BAB\u662F\u51B2\u7167\uFF08\u76F4\u63A5\u5BF9\u51B2\uFF09\uFF0C\u4E09\u5408\u662F\u4F1A\u7167\uFF08\u52A9\u529B\u6C47\u5165\uFF09\uFF0C\u4E24\u8005\u6743\u91CD\u4E0D\u540C\u3002",
      "\u501F\u5BAB\u3001\u5939\u5BAB\uFF08\u8F85\u5F3C\u5939\u3001\u660C\u66F2\u5939\u3001\u9B41\u94BA\u5939\uFF09\u90FD\u662F\u4E09\u65B9\u56DB\u6B63\u4E4B\u5916\u7684\u8865\u5145\u7ED3\u6784\u3002"
    ],
    conceptQ: {
      q: "\u300C\u4E09\u65B9\u56DB\u6B63\u300D\u7531\u54EA\u56DB\u5BAB\u7EC4\u6210\uFF1F",
      options: ["\u672C\u5BAB+\u5DE6\u53F3\u90BB\u5BAB+\u5BF9\u5BAB", "\u672C\u5BAB+\u4E09\u5408\u4E24\u5BAB+\u5BF9\u5BAB", "\u547D\u5BAB+\u8D22\u5E1B+\u5B98\u7984+\u798F\u5FB7", "\u672C\u5BAB+\u8FC1\u79FB+\u5BF9\u5BAB+\u8EAB\u5BAB"],
      answer: 1,
      explain: "\u4E09\u65B9\u6307\u4E09\u5408\u4F4D\u4E24\u5BAB\u52A0\u672C\u5BAB\uFF0C\u56DB\u6B63\u518D\u52A0\u5BF9\u5BAB\uFF0C\u5408\u79F0\u4E09\u65B9\u56DB\u6B63\u3002"
    }
  },
  {
    id: "l4",
    episode: "\u7B2C\u56DB\u96C6",
    title: "\u56DB\u5316\uFF1A\u7984\u6743\u79D1\u5FCC\u7684\u52A8\u529B\u5B66",
    theme: "\u56DB\u5316\u662F\u76D8\u7684\u53D1\u52A8\u673A",
    objectives: ["\u8BF4\u6E05\u7984\u6743\u79D1\u5FCC\u5404\u81EA\u542B\u4E49", "\u80FD\u5728\u76D8\u4E0A\u5B9A\u4F4D\u751F\u5E74\u56DB\u5316\u843D\u5BAB", "\u7406\u89E3\u5316\u5FCC\u662F\u6267\u7740\u4E0E\u8BFE\u9898\u800C\u975E\u7EAF\u51F6"],
    keyPoints: [
      "\u5316\u7984\u4E3B\u7F18\u5206\u4E0E\u8D44\u6E90\u6D41\u5165\uFF0C\u5316\u6743\u4E3B\u638C\u63A7\u4E0E\u62C5\u5F53\uFF0C\u5316\u79D1\u4E3B\u540D\u58F0\u4E0E\u8D35\u4EBA\uFF0C\u5316\u5FCC\u4E3B\u6267\u7740\u3001\u4E8F\u6B20\u4E0E\u8BFE\u9898\u3002",
      "\u751F\u5E74\u56DB\u5316\u5B9A\u5148\u5929\u52A8\u529B\u843D\u70B9\uFF1A\u7984\u5FCC\u540C\u5BAB\u6216\u5BF9\u51B2\uFF0C\u662F\u5168\u76D8\u6700\u5148\u8981\u770B\u7684\u5F20\u529B\u7ED3\u6784\u3002",
      "\u5316\u5FCC\u5165\u54EA\u5BAB\uFF0C\u54EA\u5BAB\u5C31\u662F\u4E00\u751F\u53CD\u590D\u7528\u529F\u7684\u529F\u8BFE\uFF1B\u5FCC\u51B2\u5BF9\u5BAB\uFF0C\u5BF9\u5BAB\u9886\u57DF\u53D7\u7275\u52A8\u3002",
      "\u8FD0\u9650\u56DB\u5316\uFF08\u5927\u9650/\u6D41\u5E74\uFF09\u662F\u540E\u5929\u89E6\u53D1\uFF1A\u5148\u5929\u7ED3\u6784\u5728\u54EA\u4E2A\u5341\u5E74\u88AB\u70B9\u4EAE\uFF0C\u770B\u8FD0\u9650\u56DB\u5316\u3002"
    ],
    conceptQ: {
      q: "\u5316\u5FCC\u843D\u5BAB\u6700\u51C6\u786E\u7684\u7406\u89E3\u662F\uFF1F",
      options: ["\u8BE5\u5BAB\u5FC5\u6709\u707E\u7978", "\u8BE5\u9886\u57DF\u662F\u6267\u7740\u4E0E\u8BFE\u9898\u6240\u5728\uFF0C\u9700\u7528\u529F\u7ECF\u8425", "\u8BE5\u5BAB\u4E3B\u661F\u5931\u6548", "\u4E0E\u5BF9\u5BAB\u65E0\u5173"],
      answer: 1,
      explain: "\u5316\u5FCC\u4E3B\u6267\u7740\u4E0E\u4E8F\u6B20\u611F\uFF0C\u843D\u5BAB\u662F\u4EBA\u751F\u529F\u8BFE\u6240\u5728\uFF1B\u7ECF\u8425\u5F97\u5F53\u53CD\u800C\u6210\u5C31\u6700\u6DF1\u3002"
    }
  },
  {
    id: "l5",
    episode: "\u7B2C\u4E94\u96C6",
    title: "\u683C\u5C40\u6210\u7834\uFF1A\u6210\u683C\u6761\u4EF6\u4E0E\u7834\u683C\u70B9",
    theme: "\u683C\u5C40\u662F\u7ED3\u6784\uFF0C\u4E0D\u662F\u6807\u7B7E",
    objectives: ["\u8BF4\u51FA\u81EA\u5DF1\u547D\u76D8\u547D\u4E2D\u7684\u683C\u5C40", "\u7406\u89E3\u6210\u683C\u8981\u9010\u9879\u6838\u6761\u4EF6", "\u77E5\u9053\u7834\u683C\u70B9\uFF08\u715E\u5FCC\u51B2\u7834\uFF09\u600E\u4E48\u770B"],
    keyPoints: [
      "\u683C\u5C40\u662F\u661F\u66DC\u7EC4\u5408\u7684\u7ED3\u6784\u5224\u5B9A\uFF1A\u6761\u4EF6\u9010\u9879\u6EE1\u8DB3\u624D\u6210\u683C\uFF0C\u5DEE\u4E00\u9879\u53EA\u662F\u8FD1\u4F3C\u3002",
      "\u6210\u683C\u8FD8\u8981\u770B\u7834\u683C\uFF1A\u715E\u661F\u3001\u5316\u5FCC\u51B2\u5165\u683C\u5C40\u6838\u5FC3\u5BAB\u4F4D\uFF0C\u683C\u5C40\u6253\u6298\u751A\u81F3\u53CD\u8F6C\u3002",
      "\u683C\u5C40\u5B9A\u7684\u662F\u4EBA\u751F\u5F62\u6001\u4E0E\u4E0A\u9650\u533A\u95F4\uFF0C\u5177\u4F53\u5E94\u671F\u4ECD\u8981\u770B\u5927\u9650\u6D41\u5E74\u89E6\u53D1\u3002",
      "\u65E0\u5927\u683C\u5C40\u4E0D\u7B49\u4E8E\u5E73\u5EB8\uFF1A\u56DB\u5316\u843D\u70B9\u597D\u3001\u4E09\u65B9\u4F1A\u7167\u5409\uFF0C\u7167\u6837\u8D70\u51FA\u597D\u8FD0\u9650\u3002"
    ],
    conceptQ: {
      q: "\u5224\u65AD\u4E00\u4E2A\u683C\u5C40\u662F\u5426\u6210\u7ACB\uFF0C\u6B63\u786E\u505A\u6CD5\u662F\uFF1F",
      options: ["\u770B\u5230\u683C\u5C40\u540D\u5C31\u65AD\u5409", "\u9010\u9879\u6838\u6210\u683C\u6761\u4EF6\uFF0C\u518D\u770B\u715E\u5FCC\u662F\u5426\u51B2\u7834", "\u53EA\u770B\u547D\u5BAB\u4E00\u5BAB", "\u53EA\u770B\u4E3B\u661F\u4EAE\u5EA6"],
      answer: 1,
      explain: "\u6210\u683C\u6761\u4EF6\u9010\u9879\u6838\u5BF9+\u7834\u683C\u70B9\u68C0\u67E5\uFF0C\u662F\u683C\u5C40\u5224\u65AD\u7684\u57FA\u672C\u529F\u3002"
    }
  },
  {
    id: "l6",
    episode: "\u7B2C\u516D\u96C6",
    title: "\u5927\u9650\u6D41\u5E74\uFF1A\u8FD0\u9650\u53E0\u52A0",
    theme: "\u5148\u5929\u5B9A\u76D8\uFF0C\u540E\u5929\u5B9A\u8FD0",
    objectives: ["\u8BF4\u51FA\u81EA\u5DF1\u5F53\u524D\u5927\u9650\u5BAB\u4F4D\u4E0E\u5C81\u6570", "\u7406\u89E3\u5927\u9650\u547D\u5BAB\u4E0E\u6D41\u5E74\u547D\u5BAB\u53E0\u52A0", "\u4F1A\u770B\u6D41\u5E74\u56DB\u5316\u89E6\u53D1\u54EA\u4E00\u5BAB"],
    keyPoints: [
      "\u5927\u9650\u6BCF\u5341\u5E74\u4E00\u6B65\uFF0C\u5927\u9650\u547D\u5BAB\u843D\u5165\u7684\u672C\u547D\u5BAB\u4F4D\uFF0C\u5C31\u662F\u8FD9\u5341\u5E74\u7684\u4E3B\u6218\u573A\u3002",
      "\u6D41\u5E74\u662F\u5E74\u5EA6\u89E6\u53D1\uFF1A\u6D41\u5E74\u56DB\u5316\u5165/\u51B2\u5173\u952E\u5BAB\u4F4D\uFF08\u547D\u8D22\u5B98\u75BE\u592B\u59BB\uFF09\uFF0C\u5F53\u5E74\u591A\u6709\u4E8B\u5E94\u3002",
      "\u65AD\u8FD0\u5C42\u6B21\uFF1A\u751F\u5E74\u56DB\u5316\uFF08\u5148\u5929\uFF09> \u5927\u9650\u56DB\u5316\uFF08\u5341\u5E74\uFF09> \u6D41\u5E74\u56DB\u5316\uFF08\u5F53\u5E74\uFF09\uFF0C\u5C42\u5C42\u53E0\u52A0\u3002",
      "\u5927\u9650\u4EA4\u63A5\u524D\u540E\u4E24\u4E09\u5E74\u662F\u8F6C\u6298\u5E26\uFF0C\u65E7\u9650\u6536\u5C3E\u3001\u65B0\u9650\u8D77\u52BF\uFF0C\u5B9C\u5B88\u4E0D\u5B9C\u5192\u8FDB\u3002"
    ],
    conceptQ: {
      q: "\u8FD0\u9650\u65AD\u4E8B\u7684\u5C42\u6B21\u6743\u91CD\uFF0C\u6B63\u786E\u7684\u662F\uFF1F",
      options: ["\u6D41\u5E74>\u5927\u9650>\u751F\u5E74", "\u751F\u5E74\u56DB\u5316>\u5927\u9650\u56DB\u5316>\u6D41\u5E74\u56DB\u5316", "\u53EA\u770B\u6D41\u5E74", "\u53EA\u770B\u5927\u9650"],
      answer: 1,
      explain: "\u5148\u5929\u7ED3\u6784\u6743\u91CD\u6700\u9AD8\uFF0C\u5927\u9650\u5B9A\u5341\u5E74\u57FA\u8C03\uFF0C\u6D41\u5E74\u5B9A\u5F53\u5E74\u89E6\u53D1\u3002"
    }
  },
  {
    id: "l7",
    episode: "\u7B2C\u4E03\u96C6",
    title: "\u98DE\u661F\u5165\u95E8\uFF1A\u5BAB\u5E72\u98DE\u5316",
    theme: "\u5BAB\u4F4D\u4E4B\u95F4\u4F1A\u4E92\u76F8\u98DE\u5316",
    objectives: ["\u7406\u89E3\u5BAB\u5E72\u51B3\u5B9A\u98DE\u5316\u56DB\u661F", "\u4F1A\u67E5\u547D\u5BAB\u5BAB\u5E72\u98DE\u7984/\u98DE\u5FCC\u5165\u54EA\u5BAB", "\u533A\u5206\u751F\u5E74\u56DB\u5316\u4E0E\u5BAB\u5E72\u98DE\u5316"],
    keyPoints: [
      "\u6BCF\u5BAB\u5BAB\u5E72\u6309\u5341\u5E72\u56DB\u5316\u8868\u98DE\u51FA\u7984\u6743\u79D1\u5FCC\uFF0C\u843D\u5165\u4ED6\u5BAB\uFF0C\u5F62\u6210\u5BAB\u4F4D\u95F4\u7684\u56E0\u679C\u94FE\u3002",
      "\u98DE\u7984\u5165\u54EA\u5BAB\uFF0C\u5BF9\u54EA\u5BAB\u9886\u57DF\u6709\u7F18\u5206\u4E0E\u8D44\u6E90\uFF1B\u98DE\u5FCC\u5165\u54EA\u5BAB\uFF0C\u5BF9\u54EA\u5BAB\u6709\u6267\u7740\u4E0E\u4E8F\u6B20\u3002",
      "\u81EA\u5316\uFF08\u98DE\u5316\u843D\u56DE\u672C\u5BAB\uFF09\u4E3B\u8BE5\u5BAB\u80FD\u91CF\u81EA\u6CC4\u6216\u81EA\u8D77\u6CE2\u6F9C\uFF0C\u8981\u5355\u72EC\u6807\u6CE8\u3002",
      "\u98DE\u661F\u770B\u7684\u662F\u5BAB\u4F4D\u4E92\u52A8\uFF0C\u751F\u5E74\u56DB\u5316\u770B\u5148\u5929\u52A8\u529B\uFF0C\u4E24\u5957\u53E3\u5F84\u4E0D\u6DF7\u7528\u3002"
    ],
    conceptQ: {
      q: "\u5BAB\u5E72\u98DE\u5316\u4E0E\u751F\u5E74\u56DB\u5316\u7684\u533A\u522B\u662F\uFF1F",
      options: ["\u5B8C\u5168\u76F8\u540C", "\u98DE\u5316\u7531\u5404\u5BAB\u5BAB\u5E72\u53D1\u51FA\u3001\u770B\u5BAB\u4F4D\u4E92\u52A8\uFF1B\u751F\u5E74\u56DB\u5316\u7531\u751F\u5E74\u5E72\u5B9A\u3001\u770B\u5148\u5929\u52A8\u529B", "\u98DE\u5316\u53EA\u770B\u5316\u5FCC", "\u751F\u5E74\u56DB\u5316\u6BCF\u5E74\u90FD\u53D8"],
      answer: 1,
      explain: "\u4E24\u5957\u56DB\u5316\u53E3\u5F84\u4E0D\u540C\uFF1A\u751F\u5E74\u5B9A\u5148\u5929\uFF0C\u5BAB\u5E72\u98DE\u5316\u770B\u5BAB\u4E0E\u5BAB\u7684\u56E0\u679C\u5F80\u6765\u3002"
    }
  },
  {
    id: "l8",
    episode: "\u7B2C\u516B\u96C6",
    title: "\u65AD\u4E8B\u6B21\u5E8F\uFF1A\u5E94\u671F\u4E0E\u6821\u9A8C",
    theme: "\u65AD\u5F97\u51FA\uFF0C\u8FD8\u8981\u9A8C\u5F97\u56DE",
    objectives: ["\u638C\u63E1\u65AD\u4E8B\u4E94\u6B65\u6B21\u5E8F", "\u7406\u89E3\u5E94\u671F\u8981\u4E09\u5C42\u53E0\u52A0\u624D\u65AD\u5927\u4E8B", "\u4F1A\u7528\u9884\u6D4B\u8D26\u672C\u56DE\u8BBF\u6821\u9A8C\u65AD\u8BED"],
    keyPoints: [
      "\u65AD\u4E8B\u6B21\u5E8F\uFF1A\u5B9A\u76D8\u2192\u770B\u7ED3\u6784\uFF08\u4E09\u65B9\u56DB\u6B63+\u683C\u5C40\uFF09\u2192\u770B\u52A8\u529B\uFF08\u56DB\u5316\uFF09\u2192\u770B\u8FD0\u9650\uFF08\u5927\u9650\u6D41\u5E74\uFF09\u2192\u5B9A\u5E94\u671F\u3002",
      "\u5927\u4E8B\u5E94\u671F\u8BB2\u7A76\u4E09\u5C42\u53E0\u52A0\uFF1A\u5927\u9650\u3001\u6D41\u5E74\u3001\u6D41\u6708\u56DB\u5316\u540C\u6307\u4E00\u5BAB\uFF0C\u624D\u662F\u5F3A\u5E94\u671F\u3002",
      "\u65AD\u8BED\u8981\u7559\u7F6E\u4FE1\u5EA6\u4E0E\u5230\u671F\u65E5\uFF0C\u4E8B\u540E\u56DE\u8BBF\u547D\u4E2D\u4E0E\u5426\u2014\u2014\u6821\u9A8C\u662F\u547D\u7406\u5E08\u7684\u57FA\u672C\u529F\u3002",
      "\u5065\u5EB7\u3001\u6295\u8D44\u3001\u5A5A\u5AC1\u4E0D\u4F5C\u786E\u5B9A\u6027\u65AD\u8A00\uFF1A\u7ED9\u503E\u5411\u3001\u7ED9\u7A97\u53E3\u3001\u7ED9\u98CE\u9669\uFF0C\u4E0D\u66FF\u4EBA\u505A\u51B3\u5B9A\u3002"
    ],
    conceptQ: {
      q: "\u5F3A\u5E94\u671F\u7684\u5224\u65AD\u6807\u51C6\u662F\uFF1F",
      options: ["\u6D41\u5E74\u5316\u7984\u5165\u547D\u5373\u53EF\u65AD\u5927\u4E8B", "\u5927\u9650/\u6D41\u5E74/\u6D41\u6708\u56DB\u5316\u591A\u5C42\u540C\u6307\u4E00\u5BAB", "\u53EA\u770B\u751F\u65E5\u5E72\u652F", "\u683C\u5C40\u597D\u5E74\u5E74\u90FD\u5E94"],
      answer: 1,
      explain: "\u591A\u5C42\u8FD0\u9650\u56DB\u5316\u53E0\u52A0\u540C\u6307\u4E00\u5BAB\uFF0C\u5E94\u8C61\u624D\u5F3A\uFF1B\u5355\u5C42\u89E6\u53D1\u591A\u662F\u5C0F\u4E8B\u3002"
    }
  }
];
async function classNotesFor(ctx, labels, limit = 6) {
  if (!labels.length) return [];
  const db = dbOf(ctx);
  // CF/D1: 三段小查询替代大 JOIN+DISTINCT 排序，避免超 Worker CPU。
  const ph = sql.join(labels.map((l) => sql`${l}`), sql`, `);
  const targets = await db.all(sql`
    SELECT id FROM graph_nodes WHERE label IN (${ph}) AND commercial = 1 LIMIT 20`);
  if (!targets.length) return [];
  const tph = sql.join(targets.map((t) => sql`${t.id}`), sql`, `);
  const edgeRows = await db.all(sql`
    SELECT source_id AS sid FROM graph_edges WHERE target_id IN (${tph}) LIMIT 400`);
  const ids = [...new Set(edgeRows.map((r) => r.sid))].slice(0, 90);
  if (!ids.length) return [];
  const iph = sql.join(ids.map((id) => sql`${id}`), sql`, `);
  const rows = await db.all(sql`
    SELECT label, desc, source, license FROM graph_nodes
    WHERE id IN (${iph}) AND type = 'class_note' AND commercial = 1
      AND length(desc) BETWEEN 24 AND 420`);
  const seen = new Set();
  return rows
    .filter((r) => !seen.has(r.label + r.desc) && seen.add(r.label + r.desc))
    .sort((a, b) => b.desc.length - a.desc.length)
    .slice(0, limit)
    .map((r) => ({ label: r.label, text: r.desc, source: r.source, license: r.license }));
}
const distractors = (pool, answer, seed) => {
  const rest = pool.filter((x) => x !== answer);
  const picks = [];
  for (let i = 0; picks.length < 3 && i < rest.length; i++) {
    const cand = rest[(seed + i * 3) % rest.length];
    if (cand && !picks.includes(cand)) picks.push(cand);
  }
  return picks;
};
const shuffleOptions = (answer, wrong, seed) => {
  const options = [...wrong];
  const at = seed % 4;
  options.splice(at, 0, answer);
  return { options, answer: at };
};
async function mentorLesson(ctx, input, lessonId, enhance) {
  const chart = castChart(input);
  const lesson = CURRICULUM.find((l) => l.id === lessonId) ?? CURRICULUM[0];
  const ming = palaceOf(chart, "\u547D\u5BAB");
  const mingStars = majorStarsOf(chart, "\u547D\u5BAB");
  const bodyPalace = chart.palaces.find((p) => p.isBodyPalace);
  const ji = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC");
  const lu = chart.sihua.find((s) => s.mutagen === "\u5316\u7984");
  const tl = fortuneTimeline(input);
  const curDecade = tl.decades.find((d) => tl.currentYear >= d.startYear && tl.currentYear <= d.endYear);
  const trine = trinePalaces(chart, "\u547D\u5BAB");
  const fly = flyingMutagen(chart, "\u547D\u5BAB");
  const instanceByLesson = {
    l1: {
      lines: [
        `\u4F60\u7684\u547D\u5BAB\u5728${ming?.stemBranch ?? ""}\uFF0C\u4E3B\u661F${mingStars.stars.join("\u3001") || "\u65E0\u4E3B\u661F\uFF08\u501F\u5BF9\u5BAB\uFF09"}${mingStars.borrowed ? "\uFF08\u501F\u8FC1\u79FB\u5BAB\uFF09" : ""}\u3002`,
        `\u8EAB\u5BAB\u843D${bodyPalace?.name ?? "\u2014"}\uFF08${themeOf(bodyPalace?.name ?? "")}\uFF09\uFF0C\u540E\u5929\u7740\u529B\u70B9\u5728\u6B64\u3002`,
        `\u4E94\u884C\u5C40${chart.fiveElementsClass}\uFF0C\u5927\u9650${curDecade ? `${curDecade.range[0]}\u5C81\u8D77\u6BCF\u5341\u5E74\u4E00\u6B65\uFF0C\u5F53\u524D\u884C${curDecade.palace}\u5927\u9650\uFF08${curDecade.range[0]}\u2013${curDecade.range[1]}\u5C81\uFF09` : "\u8D77\u8FD0\u5C81\u6570\u89C1\u65F6\u95F4\u8F74"}\u3002`
      ],
      palaces: ["\u547D\u5BAB", bodyPalace?.name ?? "\u547D\u5BAB"],
      cite: ["\u547D\u5BAB", chart.fiveElementsClass, ...mingStars.stars],
      noteLabels: [...mingStars.stars, "\u547D\u5BAB"]
    },
    l2: {
      lines: mingStars.stars.map((s) => {
        const star = ming?.majorStars.find((x) => x.name === s) ?? palaceOf(chart, oppositePalace(chart, "\u547D\u5BAB"))?.majorStars.find((x) => x.name === s);
        return `\u547D\u5BAB\u4E3B\u661F${s}${star?.brightness ? `\uFF08${star.brightness}\uFF09` : ""}\uFF1A\u5148\u5B9A\u661F\u6027\uFF0C\u518D\u770B\u5B83\u843D\u547D\u5BAB\u7684\u53D6\u8C61\uFF0C\u6700\u540E\u770B\u56DB\u5316\u4F1A\u7167\u3002`;
      }).concat([
        `\u547D\u5BAB\u8F85\u715E\uFF1A${ming?.minorStars.map((s) => s.name).join("\u3001") || "\u65E0"}\uFF0C\u662F\u4FEE\u9970\u9879\uFF0C\u4E0E\u4E3B\u661F\u5408\u770B\u3002`,
        `\u547D\u4E3B${chart.soulStar}\u3001\u8EAB\u4E3B${chart.bodyStar}\uFF0C\u662F\u547D\u8EAB\u4E8C\u5BAB\u7684\u661F\u66DC\u6CE8\u811A\u3002`
      ]),
      palaces: ["\u547D\u5BAB"],
      cite: [...mingStars.stars, "\u547D\u5BAB"],
      noteLabels: mingStars.stars
    },
    l3: {
      lines: [
        `\u547D\u5BAB\u4E09\u65B9\u56DB\u6B63\uFF1A\u547D\u5BAB + ${trine.join("\u3001")}\uFF0C\u65AD\u81EA\u8EAB\u72B6\u6001\u5FC5\u56DB\u5BAB\u540C\u770B\u3002`,
        ...trine.map((name) => {
          const ms = majorStarsOf(chart, name);
          return `${name}\uFF08${themeOf(name)}\uFF09\u4E3B\u661F${ms.stars.join("\u3001") || "\u65E0"}${ms.borrowed ? "\uFF08\u501F\u5BF9\u5BAB\uFF09" : ""}\uFF0C${name === oppositePalace(chart, "\u547D\u5BAB") ? "\u5BF9\u5BAB\u51B2\u7167" : "\u4E09\u5408\u4F1A\u7167"}\u547D\u5BAB\u3002`;
        })
      ],
      palaces: ["\u547D\u5BAB", ...trine],
      cite: ["\u547D\u5BAB", ...trine],
      noteLabels: ["\u547D\u5BAB", ...mingStars.stars]
    },
    l4: {
      lines: chart.sihua.map((s) => `${s.star}${s.mutagen}\u5165${s.palace}\uFF08${themeOf(s.palace)}\uFF09${s.mutagen === "\u5316\u5FCC" ? "\u2014\u2014\u4E00\u751F\u529F\u8BFE\u6240\u5728" : s.mutagen === "\u5316\u7984" ? "\u2014\u2014\u8D44\u6E90\u4E0E\u7F18\u5206\u6D41\u5165\u5904" : ""}\u3002`),
      palaces: chart.sihua.map((s) => s.palace),
      cite: chart.sihua.map((s) => `${s.mutagen}\u5165${s.palace}`),
      noteLabels: chart.sihua.map((s) => s.star)
    },
    l5: {
      lines: chart.patterns.length ? chart.patterns.map((p) => `\u547D\u4E2D\u683C\u5C40\u300C${p.name}\u300D\uFF1A${p.desc}${p.note ? `\uFF08${p.note}\uFF09` : ""}\u3002\u9010\u9879\u6838\u6761\u4EF6\u540E\uFF0C\u518D\u770B\u715E\u5FCC\u662F\u5426\u51B2\u7834\u6838\u5FC3\u5BAB\u3002`) : ["\u4F60\u7684\u547D\u76D8\u672A\u547D\u4E2D\u5927\u683C\u5C40\u2014\u2014\u8FD9\u4E0D\u7B49\u4E8E\u5E73\u5EB8\uFF0C\u770B\u56DB\u5316\u843D\u70B9\u4E0E\u4E09\u65B9\u4F1A\u7167\u5B9A\u5F62\u6001\u3002"],
      palaces: ["\u547D\u5BAB", ...trine],
      cite: chart.patterns.length ? chart.patterns.map((p) => p.name) : ["\u547D\u5BAB"],
      noteLabels: chart.patterns.length ? chart.patterns.map((p) => p.name) : mingStars.stars
    },
    l6: {
      lines: [
        curDecade ? `\u5F53\u524D\u5927\u9650\uFF1A${curDecade.range[0]}\u2013${curDecade.range[1]}\u5C81\u884C${curDecade.palace}\uFF08${curDecade.startYear}\u2013${curDecade.endYear}\uFF0C${curDecade.stemBranch}\uFF09\uFF0C\u5341\u5E74\u4E3B\u6218\u573A\u662F${themeOf(curDecade.palace)}\u3002` : "\u5F53\u524D\u5927\u9650\u89C1\u65F6\u95F4\u8F74\u3002",
        ...curDecade ? locate(chart, curDecade.mutagen).map((m) => `\u5927\u9650\u56DB\u5316\uFF1A${m.star}\u5316${m.mutagen}\u5165${m.palace}\uFF08${themeOf(m.palace)}\uFF09\u3002`) : [],
        `\u4ECA\u5E74${tl.currentYear}\u6D41\u5E74\u56DB\u5316\u89E6\u53D1\u5BAB\u4F4D\u89C1\u6D41\u5E74\u653E\u6620\u5385/\u65F6\u95F4\u8F74\uFF0C\u5C42\u5C42\u53E0\u52A0\u770B\u5E94\u671F\u3002`
      ],
      palaces: curDecade ? [curDecade.palace] : ["\u547D\u5BAB"],
      cite: [curDecade?.palace ?? "\u547D\u5BAB", "\u547D\u5BAB"],
      noteLabels: [curDecade?.palace ?? "\u547D\u5BAB", ...mingStars.stars]
    },
    l7: {
      lines: [
        `\u547D\u5BAB\u5BAB\u5E72${ming?.stemBranch.slice(0, 1) ?? ""}\uFF0C\u98DE\u5316\uFF1A${fly.map((f) => `${f.star}\u5316${f.mutagen}\u5165${f.toPalace}`).join("\uFF1B") || "\u2014"}\u3002`,
        `\u547D\u5BAB\u98DE\u7984\u5165${fly.find((f) => f.mutagen === "\u7984")?.toPalace ?? "\u2014"}\uFF08\u7F18\u5206\u8D44\u6E90\u53BB\u5411\uFF09\uFF0C\u98DE\u5FCC\u5165${fly.find((f) => f.mutagen === "\u5FCC")?.toPalace ?? "\u2014"}\uFF08\u6267\u7740\u4E8F\u6B20\u53BB\u5411\uFF09\u3002`,
        `\u5BF9\u7167\u751F\u5E74\u56DB\u5316\uFF1A${chart.sihua.map((s) => `${s.star}${s.mutagen}\u5165${s.palace}`).join("\uFF1B")}\uFF0C\u4E24\u5957\u53E3\u5F84\u5206\u5F00\u770B\u3002`
      ],
      palaces: ["\u547D\u5BAB", ...fly.map((f) => f.toPalace)],
      cite: ["\u547D\u5BAB", ...mingStars.stars],
      noteLabels: mingStars.stars
    },
    l8: {
      lines: [
        `\u4EE5\u4F60\u7684\u76D8\u7EC3\u65AD\u4E8B\u6B21\u5E8F\uFF1A\u7ED3\u6784\u770B\u547D\u5BAB\u4E09\u65B9\u56DB\u6B63\uFF08${["\u547D\u5BAB", ...trine].join("\u3001")}\uFF09\uFF0C\u52A8\u529B\u770B\u751F\u5E74\u56DB\u5316\uFF08${chart.sihua.map((s) => `${s.mutagen}\u5165${s.palace}`).join("\u3001")}\uFF09\u3002`,
        curDecade ? `\u8FD0\u9650\u770B\u5F53\u524D${curDecade.palace}\u5927\u9650\uFF08${curDecade.range[0]}\u2013${curDecade.range[1]}\u5C81\uFF09\u53E0\u52A0\u4ECA\u5E74\u6D41\u5E74\uFF0C\u5B9A\u5E94\u671F\u7A97\u53E3\u3002` : "\u8FD0\u9650\u770B\u5927\u9650\u6D41\u5E74\u53E0\u52A0\u3002",
        "\u65AD\u5B8C\u628A\u65AD\u8BED+\u7F6E\u4FE1\u5EA6+\u5230\u671F\u65E5\u8BB0\u5165\u9884\u6D4B\u8D26\u672C\uFF0C\u5230\u671F\u56DE\u8BBF\u6821\u9A8C\u2014\u2014\u8FD9\u5C31\u662F\u7B2C\u516B\u96C6\u7684\u4F5C\u4E1A\u3002"
      ],
      palaces: ["\u547D\u5BAB", ...trine],
      cite: ["\u547D\u5BAB", "\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB"],
      noteLabels: mingStars.stars
    }
  };
  const inst = instanceByLesson[lesson.id] ?? instanceByLesson.l1;
  const quiz = [
    { ...lesson.conceptQ, kind: "\u6982\u5FF5\u9898" }
  ];
  const mingAnswer = mingStars.stars.join("\u3001") || "\u65E0\u4E3B\u661F\u501F\u5BF9\u5BAB";
  const q1 = shuffleOptions(
    mingAnswer,
    distractors(MAJOR_STARS, mingStars.stars[0] ?? "", lesson.id.charCodeAt(1)),
    lesson.id.charCodeAt(1)
  );
  quiz.push({
    q: "\u5B9E\u4F8B\u9898\uFF1A\u4F60\u7684\u547D\u5BAB\u4E3B\u661F\u662F\uFF1F",
    options: q1.options,
    answer: q1.answer,
    explain: `\u547D\u5BAB${ming?.stemBranch ?? ""}\u4E3B\u661F${mingAnswer}${mingStars.borrowed ? "\uFF08\u501F\u5BF9\u5BAB\u8FC1\u79FB\u5BAB\uFF09" : ""}\uFF0C\u70B9\u76D8\u9762\u547D\u5BAB\u53EF\u6838\u5BF9\u3002`,
    kind: "\u5B9E\u4F8B\u9898"
  });
  if (ji && lu) {
    const q2 = shuffleOptions(ji.palace, distractors(ALL_PALACES, ji.palace, 5), 2);
    quiz.push({
      q: `\u5B9E\u4F8B\u9898\uFF1A\u751F\u5E74${ji.star}\u5316\u5FCC\u5165\u54EA\u4E00\u5BAB\uFF08\u4F60\u7684\u529F\u8BFE\u6240\u5728\uFF09\uFF1F`,
      options: q2.options,
      answer: q2.answer,
      explain: `${ji.star}\u5316\u5FCC\u5165${ji.palace}\uFF08${themeOf(ji.palace)}\uFF09\uFF1B\u5BF9\u7167${lu.star}\u5316\u7984\u5165${lu.palace}\uFF0C\u7984\u5FCC\u4E24\u7AEF\u662F\u5168\u76D8\u5F20\u529B\u4E3B\u7EBF\u3002`,
      kind: "\u5B9E\u4F8B\u9898"
    });
  }
  const notes = await classNotesFor(ctx, inst.noteLabels, 6);
  const reasoning = await buildReasoning(
    ctx,
    `\u5E08\u627F\u6A21\u5F0F \xB7 ${lesson.episode} ${lesson.title}`,
    [
      `\u8BFE\u7A0B\uFF1A${lesson.episode}\u300A${lesson.title}\u300B\u2014\u2014${lesson.theme}`,
      ...inst.lines
    ],
    [
      "\u6309\u502A\u5E08\u8BFE\u5802\u4F53\u7CFB\u516B\u96C6\u8DEF\u5F84\u6388\u8BFE\uFF0C\u7EB2\u8981\u4E3A\u901A\u8BC6\u6574\u7406",
      "\u5B9E\u4F8B\u5BF9\u7167\u5168\u90E8\u53D6\u81EA\u4F60\u7684\u786E\u5B9A\u6027\u6392\u76D8",
      `\u8BFE\u5802\u7B14\u8BB0\u539F\u6587\u6302\u8F7D ${notes.length} \u6761\uFF08CC-BY-4.0 \u7F72\u540D\uFF0C\u539F\u8BDD\u9694\u79BB\u4E0D\u7528\uFF09`
    ],
    `${lesson.episode}\u300A${lesson.title}\u300B\uFF1A${lesson.keyPoints[0]} \u7ED3\u5408\u4F60\u7684\u547D\u76D8\uFF1A${inst.lines[0] ?? ""}`,
    inst.cite,
    enhance,
    `\u5E08\u627F\u6A21\u5F0F${lesson.episode}\u300A${lesson.title}\u300B\uFF1A\u8BF7\u6309\u8BFE\u5802\u8BB2\u89E3\u53E3\u5F84\uFF0C\u7ED3\u5408\u6211\u7684\u547D\u76D8\u5B9E\u4F8B\u8BB2\u6E05\u672C\u96C6\u8981\u70B9\uFF0C\u5E76\u6307\u51FA\u6211\u6700\u8BE5\u5148\u7EC3\u7684\u57FA\u672C\u529F\u3002`,
    notes
  );
  return {
    curriculum: CURRICULUM.map((l) => ({
      id: l.id,
      episode: l.episode,
      title: l.title,
      theme: l.theme
    })),
    lesson: {
      id: lesson.id,
      episode: lesson.episode,
      title: lesson.title,
      theme: lesson.theme,
      objectives: lesson.objectives,
      keyPoints: lesson.keyPoints
    },
    instance: inst.lines,
    classNotes: notes,
    quiz,
    palaces: [...new Set(inst.palaces)],
    reasoning
  };
}
async function moodDiaryDay(ctx, input, date) {
  const chart = castChart(input);
  const p = periodFortune(input, date);
  const daily = p.daily;
  let score = 50;
  const lines = [];
  const mutagen = daily?.mutagen ?? [];
  for (const m of mutagen) {
    if (m.mutagen === "\u7984" && ["\u547D\u5BAB", "\u798F\u5FB7\u5BAB"].includes(m.palace)) {
      score += 14;
      lines.push(`\u6D41\u65E5${m.star}\u5316\u7984\u5165${m.palace}\uFF08${themeOf(m.palace)}\uFF09+14`);
    } else if (m.mutagen === "\u7984" && ["\u8D22\u5E1B\u5BAB", "\u5B98\u7984\u5BAB"].includes(m.palace)) {
      score += 8;
      lines.push(`\u6D41\u65E5${m.star}\u5316\u7984\u5165${m.palace} +8`);
    } else if (m.mutagen === "\u6743" && ["\u547D\u5BAB", "\u5B98\u7984\u5BAB"].includes(m.palace)) {
      score += 8;
      lines.push(`\u6D41\u65E5${m.star}\u5316\u6743\u5165${m.palace} +8`);
    } else if (m.mutagen === "\u79D1" && ["\u547D\u5BAB", "\u798F\u5FB7\u5BAB"].includes(m.palace)) {
      score += 8;
      lines.push(`\u6D41\u65E5${m.star}\u5316\u79D1\u5165${m.palace} +8`);
    } else if (m.mutagen === "\u5FCC" && ["\u547D\u5BAB", "\u798F\u5FB7\u5BAB", "\u75BE\u5384\u5BAB"].includes(m.palace)) {
      score -= 14;
      lines.push(`\u6D41\u65E5${m.star}\u5316\u5FCC\u5165${m.palace}\uFF08${themeOf(m.palace)}\uFF09\u221214`);
    } else if (m.mutagen === "\u5FCC" && oppositePalace(chart, m.palace) === "\u547D\u5BAB") {
      score -= 8;
      lines.push(`\u6D41\u65E5${m.star}\u5316\u5FCC\u5165${m.palace}\u51B2\u547D\u5BAB \u22128`);
    }
  }
  if (daily?.palace === "\u798F\u5FB7\u5BAB" || daily?.palace === "\u547D\u5BAB") {
    score += 6;
    lines.push(`\u6D41\u65E5\u547D\u5BAB\u843D${daily.palace} +6`);
  } else if (daily?.palace === "\u75BE\u5384\u5BAB") {
    score -= 6;
    lines.push("\u6D41\u65E5\u547D\u5BAB\u843D\u75BE\u5384\u5BAB \u22126");
  }
  score = clamp(score);
  const hint = score >= 66 ? "\u6D41\u65E5\u504F\u987A\uFF1A\u5FC3\u60C5\u5BB9\u6613\u88AB\u70B9\u4EAE\uFF0C\u9002\u5408\u4E3B\u52A8\u63A8\u8FDB\u4E0E\u793E\u4EA4\u3002" : score >= 54 ? "\u6D41\u65E5\u5E73\u7A33\u504F\u987A\uFF1A\u6309\u8BA1\u5212\u8D70\uFF0C\u5C0F\u786E\u5E78\u591A\u5728\u65E5\u5E38\u91CC\u3002" : score >= 44 ? "\u6D41\u65E5\u4E2D\u5E73\uFF1A\u60C5\u7EEA\u591A\u7531\u4E8B\u60C5\u672C\u8EAB\u51B3\u5B9A\uFF0C\u8BB0\u5F55\u4E0B\u6765\u6B63\u597D\u6821\u9A8C\u3002" : score >= 34 ? "\u6D41\u65E5\u504F\u7D27\uFF1A\u5BB9\u6613\u70E6\u8E81\u6216\u75B2\u60EB\uFF0C\u5B9C\u51CF\u8D1F\u3001\u65E9\u4F11\u606F\uFF0C\u5C11\u505A\u60C5\u7EEA\u5316\u51B3\u5B9A\u3002" : "\u6D41\u65E5\u660E\u663E\u627F\u538B\uFF1A\u628A\u671F\u5F85\u653E\u4F4E\uFF0C\u7167\u987E\u8EAB\u4F53\u4E0E\u7761\u7720\uFF0C\u660E\u5929\u518D\u6218\u3002";
  const raw = [];
  for (const label of ["\u798F\u5FB7\u5BAB", "\u547D\u5BAB"]) raw.push(await citeNode(ctx, label));
  return {
    date: p.date,
    stemBranch: daily?.stemBranch ?? "",
    palace: daily?.palace ?? "",
    mutagen,
    score,
    lines,
    hint,
    citations: dedupeCitations(raw, 4)
  };
}
const FORK_DOMAINS = {
  career: { label: "\u4E8B\u4E1A", targets: ["\u5B98\u7984\u5BAB", "\u547D\u5BAB", "\u8D22\u5E1B\u5BAB"] },
  wealth: { label: "\u8D22\u8FD0", targets: ["\u8D22\u5E1B\u5BAB", "\u7530\u5B85\u5BAB", "\u547D\u5BAB"] },
  love: { label: "\u611F\u60C5\u5BB6\u5EAD", targets: ["\u592B\u59BB\u5BAB", "\u547D\u5BAB", "\u798F\u5FB7\u5BAB"] },
  health: { label: "\u5065\u5EB7\u72B6\u6001", targets: ["\u75BE\u5384\u5BAB", "\u547D\u5BAB", "\u798F\u5FB7\u5BAB"] },
  study: { label: "\u5B66\u4E1A\u540D\u58F0", targets: ["\u7236\u6BCD\u5BAB", "\u5B98\u7984\u5BAB", "\u547D\u5BAB"] },
  move: { label: "\u8FC1\u79FB\u53D1\u5C55", targets: ["\u8FC1\u79FB\u5BAB", "\u5B98\u7984\u5BAB", "\u547D\u5BAB"] },
  overall: { label: "\u7EFC\u5408", targets: ["\u547D\u5BAB", "\u8D22\u5E1B\u5BAB", "\u5B98\u7984\u5BAB", "\u798F\u5FB7\u5BAB"] }
};
async function forkSimulator(ctx, input, args, enhance) {
  const chart = castChart(input);
  const tl = fortuneTimeline(input);
  const domA = FORK_DOMAINS[args.domainA] ?? FORK_DOMAINS.overall;
  const domB = FORK_DOMAINS[args.domainB] ?? FORK_DOMAINS.overall;
  const startYear = tl.currentYear;
  const years = [];
  for (let i = 0; i < args.horizonYears; i++) {
    const year = startYear + i;
    const y = tl.years.find((x) => x.year === year);
    const dec = tl.decades.find((d) => year >= d.startYear && year <= d.endYear);
    const yMut = locate(chart, y?.mutagen ?? []);
    const dMut = locate(chart, dec?.mutagen ?? []);
    const p = periodFortune(input, `${year}-06-15`);
    const yearlyMing = p.yearly?.palace ?? "";
    const scoreFor = (targets) => {
      const ys = domainScore(chart, yMut, targets, yearlyMing);
      const ds = domainScore(chart, dMut, targets, dec?.palace ?? "");
      return {
        score: clamp(ys.score * 0.65 + ds.score * 0.35),
        lines: [...ys.lines, ...ds.lines.map((l) => `\u5927\u9650\uFF1A${l}`)]
      };
    };
    const a = scoreFor(domA.targets);
    const b = scoreFor(domB.targets);
    years.push({
      year,
      age: y?.age ?? 0,
      stemBranch: y?.stemBranch ?? "",
      decadePalace: dec?.palace ?? "",
      yearlyMing,
      scoreA: a.score,
      scoreB: b.score,
      linesA: a.lines,
      linesB: b.lines,
      lead: a.score === b.score ? "\u6301\u5E73" : a.score > b.score ? "A" : "B"
    });
  }
  const summarize = (key) => {
    const scores = years.map((y) => y[key]);
    const avg = Math.round(scores.reduce((s, v) => s + v, 0) / Math.max(1, scores.length));
    const peak = years.reduce((best, y) => y[key] > best[key] ? y : best, years[0]);
    const risk = years.reduce((worst, y) => y[key] < worst[key] ? y : worst, years[0]);
    const early = scores.slice(0, 3);
    const late = scores.slice(3);
    return {
      avg,
      peakYear: peak.year,
      peakScore: peak[key],
      riskYear: risk.year,
      riskScore: risk[key],
      earlyAvg: Math.round(early.reduce((s, v) => s + v, 0) / Math.max(1, early.length)),
      lateAvg: late.length ? Math.round(late.reduce((s, v) => s + v, 0) / late.length) : avg
    };
  };
  const sumA = summarize("scoreA");
  const sumB = summarize("scoreB");
  const leadYearsA = years.filter((y) => y.lead === "A").length;
  const leadYearsB = years.filter((y) => y.lead === "B").length;
  const verdict = sumA.avg === sumB.avg ? `\u4E24\u6761\u8DEF\u5F84${args.horizonYears}\u5E74\u5747\u5206\u6301\u5E73\uFF08${sumA.avg}\uFF09\uFF0C\u5206\u53C9\u4E0D\u5728\u8FD0\u9650\u9AD8\u4F4E\uFF0C\u5728\u4F60\u66F4\u60F3\u7ECF\u8425\u54EA\u4E00\u57DF\u3002` : `${sumA.avg > sumB.avg ? `\u8DEF\u5F84A\u300C${args.pathA}\u300D` : `\u8DEF\u5F84B\u300C${args.pathB}\u300D`}\u5728${args.horizonYears}\u5E74\u7A97\u53E3\u5747\u5206\u5360\u4F18\uFF08A ${sumA.avg} vs B ${sumB.avg}\uFF09\uFF0C\u4F46\u9010\u5E74\u9886\u5148\u5E74\u6570 A ${leadYearsA} \u5E74 / B ${leadYearsB} \u5E74\uFF0C\u65F6\u673A\u5206\u5E03\u6BD4\u5747\u5206\u66F4\u91CD\u8981\u3002`;
  const reasoning = await buildReasoning(
    ctx,
    `\u4EBA\u751F\u5206\u53C9\u63A8\u6F14 \xB7 ${args.matter}`,
    [
      `\u6289\u62E9\u4E8B\u9879\uFF1A${args.matter}`,
      `\u8DEF\u5F84A\u300C${args.pathA}\u300D\u4FA7\u91CD${domA.label}\uFF08${domA.targets.join("\u3001")}\uFF09\uFF1A${args.horizonYears}\u5E74\u5747\u5206${sumA.avg}\uFF0C\u9AD8\u5CF0${sumA.peakYear}\u5E74\uFF08${sumA.peakScore}\uFF09\uFF0C\u98CE\u9669${sumA.riskYear}\u5E74\uFF08${sumA.riskScore}\uFF09\uFF0C\u524D3\u5E74\u5747\u5206${sumA.earlyAvg}\u3001\u5176\u540E${sumA.lateAvg}\u3002`,
      `\u8DEF\u5F84B\u300C${args.pathB}\u300D\u4FA7\u91CD${domB.label}\uFF08${domB.targets.join("\u3001")}\uFF09\uFF1A${args.horizonYears}\u5E74\u5747\u5206${sumB.avg}\uFF0C\u9AD8\u5CF0${sumB.peakYear}\u5E74\uFF08${sumB.peakScore}\uFF09\uFF0C\u98CE\u9669${sumB.riskYear}\u5E74\uFF08${sumB.riskScore}\uFF09\uFF0C\u524D3\u5E74\u5747\u5206${sumB.earlyAvg}\u3001\u5176\u540E${sumB.lateAvg}\u3002`,
      ...years.slice(0, 5).map((y) => `${y.year}\u5E74\uFF08${y.stemBranch}\uFF0C${y.age}\u5C81\uFF0C${y.decadePalace}\u5927\u9650\uFF09\uFF1AA ${y.scoreA} / B ${y.scoreB}\uFF0C${y.lead === "\u6301\u5E73" ? "\u6301\u5E73" : `\u8DEF\u5F84${y.lead}\u5360\u4F18`}\u3002`)
    ],
    [
      "\u540C\u4E00\u5957\u5927\u9650\u6D41\u5E74\u8FD0\u9650\uFF0C\u4E24\u6761\u8DEF\u5F84\u4EE5\u4E0D\u540C\u9886\u57DF\u5BAB\u4F4D\u7EC4\u53D6\u8C61\u63A8\u6F14",
      "\u9010\u5E74\u5206=\u6D41\u5E74\u9886\u57DF\u5206\xD70.65+\u5927\u9650\u9886\u57DF\u5206\xD70.35\uFF08\u56DB\u5316\u5165\u76EE\u6807\u5BAB\u900F\u660E\u89C4\u5219\uFF09",
      "\u51B3\u7B56\u63A8\u6F14\u53E3\u5F84\uFF1A\u7ED9\u7A97\u53E3\u4E0E\u98CE\u9669\u5206\u5E03\uFF0C\u4E0D\u66FF\u7528\u6237\u505A\u51B3\u5B9A"
    ],
    verdict,
    [...domA.targets, ...domB.targets],
    enhance,
    `\u4EBA\u751F\u5206\u53C9\u63A8\u6F14\u300C${args.matter}\u300D\uFF1A\u8DEF\u5F84A\u300C${args.pathA}\u300D\uFF08\u4FA7\u91CD${domA.label}\uFF09\u4E0E\u8DEF\u5F84B\u300C${args.pathB}\u300D\uFF08\u4FA7\u91CD${domB.label}\uFF09\uFF0C\u8BF7\u6309\u5927\u9650\u6D41\u5E74\u63A8\u6F14\u5BF9\u6BD4\u4E24\u6761\u8DEF\u5F84\u7684\u65F6\u673A\u5206\u5E03\u3001\u9AD8\u5CF0\u4E0E\u98CE\u9669\u5E74\u4EFD\uFF0C\u7ED9\u51B3\u7B56\u53C2\u8003\u4F46\u4E0D\u66FF\u6211\u505A\u51B3\u5B9A\u3002`
  );
  return {
    matter: args.matter,
    pathA: { name: args.pathA, domain: domA.label, targets: domA.targets, ...sumA },
    pathB: { name: args.pathB, domain: domB.label, targets: domB.targets, ...sumB },
    years,
    leadYearsA,
    leadYearsB,
    verdict,
    palaces: [.../* @__PURE__ */ new Set([...domA.targets, ...domB.targets])],
    reasoning
  };
}
async function yearlyTheater(ctx, input, startYear, spanYears, enhance) {
  const chart = castChart(input);
  const tl = fortuneTimeline(input);
  const targets = ["\u547D\u5BAB", "\u8D22\u5E1B\u5BAB", "\u5B98\u7984\u5BAB", "\u798F\u5FB7\u5BAB"];
  const cards = [];
  for (let i = 0; i < spanYears; i++) {
    const year = startYear + i;
    const y = tl.years.find((x) => x.year === year);
    const dec = tl.decades.find((d) => year >= d.startYear && year <= d.endYear);
    const p = periodFortune(input, `${year}-06-15`);
    const yearlyMing = p.yearly?.palace ?? "";
    const yMut = locate(chart, y?.mutagen ?? []);
    const dMut = locate(chart, dec?.mutagen ?? []);
    const ys = domainScore(chart, yMut, targets, yearlyMing);
    const ds = domainScore(chart, dMut, targets, dec?.palace ?? "");
    const score = clamp(ys.score * 0.65 + ds.score * 0.35);
    const tags = [];
    if (score >= 68) tags.push("\u8FDB\u53D6\u5E74");
    if (score <= 38) tags.push("\u84C4\u529B\u5E74");
    if (dec && year === dec.startYear) tags.push("\u5927\u9650\u4EA4\u63A5");
    if (yMut.some((m) => m.mutagen === "\u5FCC" && m.palace === "\u547D\u5BAB")) tags.push("\u5316\u5FCC\u5165\u547D");
    if (yMut.some((m) => m.mutagen === "\u7984" && targets.includes(m.palace))) tags.push("\u5316\u7984\u5165\u5173\u952E\u5BAB");
    const luM = yMut.find((m) => m.mutagen === "\u7984");
    const jiM = yMut.find((m) => m.mutagen === "\u5FCC");
    const headline = tags.includes("\u5927\u9650\u4EA4\u63A5") ? `\u6362\u5165${dec?.palace ?? ""}\u5927\u9650\uFF0C\u5341\u5E74\u4E3B\u6218\u573A\u8F6C\u5411${themeOf(dec?.palace ?? "")}\uFF0C\u4EA4\u63A5\u5E74\u5B9C\u7A33\u3002` : score >= 68 ? `\u7EFC\u5408\u52BF\u80FD\u9AD8${luM ? `\uFF0C${luM.star}\u5316\u7984\u5165${luM.palace}\uFF08${themeOf(luM.palace)}\uFF09` : ""}\uFF0C\u9002\u5408\u4E3B\u52A8\u4E89\u53D6\u3002` : score <= 38 ? `\u7EFC\u5408\u52BF\u80FD\u4F4E${jiM ? `\uFF0C${jiM.star}\u5316\u5FCC\u5165${jiM.palace}\uFF08${themeOf(jiM.palace)}\uFF09` : ""}\uFF0C\u5B9C\u5B88\u6210\u84C4\u529B\u3001\u5904\u7406\u65E7\u8D26\u3002` : `${luM ? `\u5316\u7984\u5165${luM.palace}\uFF08${themeOf(luM.palace)}\uFF09\u6709\u673A\u4F1A` : "\u673A\u4F1A\u70B9\u4E0D\u96C6\u4E2D"}${jiM ? `\uFF0C\u5316\u5FCC\u5165${jiM.palace}\uFF08${themeOf(jiM.palace)}\uFF09\u9700\u7559\u610F` : ""}\uFF0C\u6309\u8282\u594F\u63A8\u8FDB\u3002`;
    cards.push({
      year,
      age: y?.age ?? 0,
      stemBranch: y?.stemBranch ?? "",
      decadePalace: dec?.palace ?? "",
      decadeRange: dec ? dec.range : [0, 0],
      yearlyMing,
      mutagen: yMut,
      score,
      tags,
      headline,
      lines: [...ys.lines, ...ds.lines.map((l) => `\u5927\u9650\uFF1A${l}`)],
      isCurrent: year === tl.currentYear
    });
  }
  const keyYears = cards.filter((c) => c.tags.length > 0).map((c) => ({ year: c.year, tags: c.tags, score: c.score }));
  const best = cards.reduce((b, c) => c.score > b.score ? c : b, cards[0]);
  const worst = cards.reduce((b, c) => c.score < b.score ? c : b, cards[0]);
  const reasoning = await buildReasoning(
    ctx,
    `\u6D41\u5E74\u653E\u6620\u5385 \xB7 ${startYear}\u2013${startYear + spanYears - 1}`,
    [
      `\u672A\u6765${spanYears}\u5E74\u9010\u5E74\u63A8\u6F14\uFF1A\u7EFC\u5408\u5206\u6700\u9AD8${best.year}\u5E74\uFF08${best.score}\u5206\uFF0C${best.headline}\uFF09`,
      `\u7EFC\u5408\u5206\u6700\u4F4E${worst.year}\u5E74\uFF08${worst.score}\u5206\uFF0C${worst.headline}\uFF09`,
      ...cards.map((c) => `${c.year}\u5E74${c.stemBranch}\uFF08${c.age}\u5C81\uFF0C${c.decadePalace}\u5927\u9650\uFF0C\u6D41\u5E74\u547D\u5BAB\u843D${c.yearlyMing}\uFF09\uFF1A\u7EFC\u5408${c.score}\u5206${c.tags.length ? `\uFF0C${c.tags.join("\u3001")}` : ""}\u3002${c.headline}`)
    ],
    [
      "\u9010\u5E74\u6D41\u5E74\u56DB\u5316\u5B9A\u4F4D\u56DE\u672C\u547D\u5BAB\u4F4D\uFF0C\u5927\u9650\u56DB\u5316\u53E0\u52A0\uFF08\u6D41\u5E74\xD70.65+\u5927\u9650\xD70.35\uFF09",
      "\u5173\u952E\u5E74\u6807\u6CE8\uFF1A\u8FDB\u53D6\u5E74\u226568\u5206\u3001\u84C4\u529B\u5E74\u226438\u5206\u3001\u5927\u9650\u4EA4\u63A5\u5E74\u3001\u5316\u5FCC\u5165\u547D\u3001\u5316\u7984\u5165\u5173\u952E\u5BAB"
    ],
    `${startYear}\u2013${startYear + spanYears - 1}\u5E74\uFF1A${best.year}\u5E74\u662F\u7A97\u53E3\u9AD8\u70B9\uFF08${best.score}\u5206\uFF09\uFF0C${worst.year}\u5E74\u5B9C\u84C4\u529B\uFF08${worst.score}\u5206\uFF09\uFF1B\u5173\u952E\u5E74\u5171${keyYears.length}\u4E2A\uFF0C\u63D0\u524D\u6392\u5175\u5E03\u9635\u6BD4\u4E34\u573A\u5E94\u53D8\u66F4\u91CD\u8981\u3002`,
    targets,
    enhance,
    `\u6D41\u5E74\u653E\u6620\u5385\uFF1A\u8BF7\u6309\u9010\u5E74\u63A8\u6F14\u8BB2\u6E05\u6211\u672A\u6765${spanYears}\u5E74\u7684\u5173\u952E\u5E74\u4EFD\u5206\u5E03\u3001\u8FDB\u53D6\u4E0E\u84C4\u529B\u7684\u8282\u594F\u5B89\u6392\u3002`
  );
  return { cards, keyYears, palaces: targets, reasoning };
}
export {
  CURRICULUM,
  FORK_DOMAINS,
  forkSimulator,
  mentorLesson,
  moodDiaryDay,
  yearlyTheater
};
