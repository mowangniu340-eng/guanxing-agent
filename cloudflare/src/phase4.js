// 由 Space 版 server/src/phase4.ts 同源转译（逻辑不变），接口层见 cf-ctx.js。
import { z } from "./cf-ctx.js";
import {
  castChart,
  fortuneTimeline,
  periodFortune,
  HOUR_NAMES
} from "./cast-space.js";
import { getNode } from "./graph-reasoning.js";
import {
  chartFacts,
  judgmentSelfCheckSchema,
  stripInlineCites
} from "./ai-space.js";
import { buildReadingPlan, planSelfCheck } from "./reading-plan.js";
import { buildThreeSchools, flyingMutagen } from "./three-schools.js";
import { STEM_SIHUA, MUTAGEN_SEQ, starPalaceOf, flyingMutagen as flyingMutagen2 } from "./three-schools.js";
const palaceOf = (chart, name) => chart.palaces.find((p) => p.name === name);
const BRANCHES = ["\u5B50", "\u4E11", "\u5BC5", "\u536F", "\u8FB0", "\u5DF3", "\u5348", "\u672A", "\u7533", "\u9149", "\u620C", "\u4EA5"];
const PALACE_THEME = {
  "\u547D\u5BAB": "\u81EA\u8EAB\u72B6\u6001",
  "\u5144\u5F1F\u5BAB": "\u624B\u8DB3\u5408\u4F19",
  "\u592B\u59BB\u5BAB": "\u611F\u60C5\u5A5A\u59FB",
  "\u5B50\u5973\u5BAB": "\u5B50\u5973\u7F18\u5206",
  "\u8D22\u5E1B\u5BAB": "\u8D22\u8FD0",
  "\u75BE\u5384\u5BAB": "\u5065\u5EB7\u4F53\u8D28",
  "\u8FC1\u79FB\u5BAB": "\u5916\u51FA\u53D1\u5C55",
  "\u4EC6\u5F79\u5BAB": "\u4EBA\u9645\u56E2\u961F",
  "\u5B98\u7984\u5BAB": "\u4E8B\u4E1A",
  "\u7530\u5B85\u5BAB": "\u5BB6\u5EAD\u8D44\u4EA7",
  "\u798F\u5FB7\u5BAB": "\u7CBE\u795E\u4EAB\u53D7",
  "\u7236\u6BCD\u5BAB": "\u957F\u8F88\u6587\u4E66"
};
function oppositePalace(chart, name) {
  const p = palaceOf(chart, name);
  if (!p) return "";
  const idx = BRANCHES.indexOf(p.branch);
  return chart.palaces.find((x) => x.branch === BRANCHES[(idx + 6) % 12])?.name ?? "";
}
function trinePalaces(chart, name) {
  const p = palaceOf(chart, name);
  if (!p) return [];
  const idx = BRANCHES.indexOf(p.branch);
  return [4, 8, 6].map((off) => chart.palaces.find((x) => x.branch === BRANCHES[(idx + off) % 12])?.name).filter((n) => !!n);
}
function majorStarsOf(chart, name) {
  const own = palaceOf(chart, name)?.majorStars.map((s) => s.name) ?? [];
  if (own.length) return { stars: own, borrowed: false };
  const opp = oppositePalace(chart, name);
  return { stars: palaceOf(chart, opp)?.majorStars.map((s) => s.name) ?? [], borrowed: true };
}
// 安全查图引用（与 Space phase4.ts citeNode 一致）：查图抛错/超时只少一条依据，
// 绝不整卡失败。子预算单条最多等 8s；deadline 优先取显式参数，其次 ctx.deadlineAt
// （actions tool() 贯穿的 50s 预算），剩余 <=0 直接跳过。
async function citeNode(ctx, label, displayLabel, deadlineMs) {
  try {
    const deadline = deadlineMs ?? ctx?.deadlineAt;
    const remain = deadline ? deadline - Date.now() : Infinity;
    if (remain <= 0) return null;
    const timeoutMs = Math.min(8_000, remain);
    const node = await Promise.race([
      getNode(ctx, label),
      new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    if (!node) return null;
    return { label: displayLabel ?? node.label, text: node.desc, source: node.source, license: node.license };
  } catch { return null; }
}
const dedupeCitations = (items, cap) => {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const c of items) {
    if (!c) continue;
    const key = `${c.label}|${c.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
    if (out.length >= cap) break;
  }
  return out;
};
const SHICHEN_MID_TIME = [
  "00:30",
  "01:30",
  "03:30",
  "05:30",
  "07:30",
  "09:30",
  "11:30",
  "13:30",
  "15:30",
  "17:30",
  "19:30",
  "21:30"
];
const SHICHEN_RANGE = [
  "23\u20131\u70B9",
  "1\u20133\u70B9",
  "3\u20135\u70B9",
  "5\u20137\u70B9",
  "7\u20139\u70B9",
  "9\u201311\u70B9",
  "11\u201313\u70B9",
  "13\u201315\u70B9",
  "15\u201317\u70B9",
  "17\u201319\u70B9",
  "19\u201321\u70B9",
  "21\u201323\u70B9"
];
const STAR_TRAITS = {
  "\u7D2B\u5FAE": { personality: "\u8981\u9762\u5B50\u3001\u6709\u4E3B\u89C1\uFF0C\u4E60\u60EF\u81EA\u5DF1\u62FF\u4E3B\u610F\u3001\u5F53\u4E3B\u5FC3\u9AA8", career: "\u9002\u5408\u62C5\u8D23\u4EFB\u3001\u5E26\u56E2\u961F\uFF0C\u4E0D\u559C\u6B22\u88AB\u4EBA\u7BA1", love: "\u91CD\u4F53\u9762\u4E0E\u627F\u8BFA\uFF0C\u5E0C\u671B\u5BF9\u65B9\u5C0A\u91CD\u81EA\u5DF1\u7684\u51B3\u5B9A", wealth: "\u91CD\u7A33\u5B9A\u4E0E\u5730\u4F4D\uFF0C\u82B1\u94B1\u8BB2\u7A76\u4F53\u9762", family: "\u5BB6\u91CC\u5BF9\u4F60\u671F\u671B\u9AD8\uFF0C\u4F60\u4E5F\u4E60\u60EF\u66FF\u5BB6\u91CC\u62FF\u4E3B\u610F" },
  "\u5929\u673A": { personality: "\u8111\u5B50\u8F6C\u5F97\u5FEB\u3001\u60F3\u5F97\u591A\uFF0C\u5174\u8DA3\u5E7F\u4F46\u5BB9\u6613\u7EA0\u7ED3", career: "\u9002\u5408\u7B56\u5212\u3001\u5206\u6790\u3001\u6280\u672F\u7C7B\u52A8\u8111\u7684\u5DE5\u4F5C", love: "\u91CD\u6C9F\u901A\u4E0E\u7CBE\u795E\u5951\u5408\uFF0C\u5FC3\u601D\u7EC6\u817B\u654F\u611F", wealth: "\u9760\u8111\u5B50\u4E0E\u4FE1\u606F\u8D5A\u94B1\uFF0C\u8D22\u6765\u8D22\u53BB\u8F83\u6D41\u52A8", family: "\u4E0E\u5BB6\u4EBA\u6C9F\u901A\u591A\u3001\u60F3\u6CD5\u4EA4\u6D41\u9891\u7E41" },
  "\u592A\u9633": { personality: "\u70ED\u5FC3\u5916\u5411\u3001\u7231\u8868\u73B0\uFF0C\u95F2\u4E0D\u4F4F\u3001\u4E50\u4E8E\u52A9\u4EBA", career: "\u9002\u5408\u5BF9\u5916\u3001\u516C\u4F17\u3001\u670D\u52A1\u6216\u5E26\u5149\u73AF\u7684\u5C97\u4F4D", love: "\u4E3B\u52A8\u70ED\u60C5\uFF0C\u559C\u6B22\u88AB\u9700\u8981\u3001\u88AB\u8BA4\u53EF", wealth: "\u9760\u540D\u58F0\u4E0E\u4EBA\u8109\u751F\u8D22\uFF0C\u4E0D\u592A\u8BA1\u8F83\u7EC6\u8D26", family: "\u4E0E\u7236\u4EB2\u6216\u7537\u6027\u957F\u8F88\u7F18\u5206/\u5F71\u54CD\u8F83\u6DF1" },
  "\u6B66\u66F2": { personality: "\u5E72\u8106\u52A1\u5B9E\u3001\u884C\u52A8\u529B\u5F3A\uFF0C\u4E0D\u7231\u7ED5\u5F2F\u5B50", career: "\u9002\u5408\u91D1\u878D\u3001\u5B9E\u4E1A\u3001\u6267\u884C\u578B\u5C97\u4F4D\uFF0C\u9760\u5B9E\u529B\u8BF4\u8BDD", love: "\u4E0D\u5584\u751C\u8A00\u871C\u8BED\uFF0C\u7528\u884C\u52A8\u548C\u7269\u8D28\u8868\u8FBE\u5728\u4E4E", wealth: "\u7406\u8D22\u610F\u8BC6\u5F3A\uFF0C\u9002\u5408\u7A33\u624E\u7A33\u6253\u79EF\u7D2F", family: "\u4E0E\u5BB6\u4EBA\u76F8\u5904\u8BB2\u5B9E\u9645\uFF0C\u5C11\u717D\u60C5" },
  "\u5929\u540C": { personality: "\u6E29\u548C\u968F\u548C\u3001\u77E5\u8DB3\u5E38\u4E50\uFF0C\u4E0D\u7231\u4E89\u62A2", career: "\u9002\u5408\u7A33\u5B9A\u3001\u670D\u52A1\u3001\u6587\u6559\u7C7B\u73AF\u5883\uFF0C\u538C\u6076\u9AD8\u538B\u5185\u5377", love: "\u91CD\u966A\u4F34\u4E0E\u751F\u6D3B\u60C5\u8DA3\uFF0C\u6015\u51B7\u6218\u4E0E\u5F3A\u52BF", wealth: "\u4E0D\u5F3A\u6C42\u6A2A\u8D22\uFF0C\u7EC6\u6C34\u957F\u6D41\u578B", family: "\u5BB6\u5EAD\u6C1B\u56F4\u504F\u6E29\u548C\uFF0C\u4F60\u91CD\u4EAB\u53D7\u4E0E\u4EB2\u60C5" },
  "\u5EC9\u8D1E": { personality: "\u597D\u80DC\u5FC3\u5F3A\u3001\u7231\u618E\u5206\u660E\uFF0C\u8BB2\u7A76\u539F\u5219\u4E0E\u8FB9\u754C", career: "\u9002\u5408\u7ADE\u4E89\u3001\u4E13\u4E1A\u58C1\u5792\u9AD8\u6216\u5E26\u7BA1\u7406\u8272\u5F69\u7684\u5C97\u4F4D", love: "\u611F\u60C5\u6D53\u70C8\u4E13\u4E00\uFF0C\u5360\u6709\u6B32\u4E0E\u8981\u6C42\u90FD\u504F\u9AD8", wealth: "\u6562\u62FC\u6562\u6295\uFF0C\u4F46\u60C5\u7EEA\u5316\u6D88\u8D39\u8981\u7559\u610F", family: "\u4E0E\u5BB6\u4EBA\u89C2\u5FF5\u5BB9\u6613\u6709\u78B0\u649E\uFF0C\u5404\u6709\u575A\u6301" },
  "\u5929\u5E9C": { personality: "\u7A33\u91CD\u4FDD\u5B88\u3001\u91CD\u5B89\u5168\u611F\uFF0C\u505A\u4E8B\u7559\u540E\u624B", career: "\u9002\u5408\u7BA1\u7406\u3001\u8D22\u52A1\u3001\u540E\u52E4\u4FDD\u969C\u7C7B\u7A33\u5B9A\u5C97\u4F4D", love: "\u91CD\u7A33\u5B9A\u4E0E\u7269\u8D28\u57FA\u7840\uFF0C\u6162\u70ED\u4F46\u957F\u60C5", wealth: "\u5B88\u8D22\u578B\uFF0C\u9002\u5408\u50A8\u84C4\u4E0E\u4E0D\u52A8\u4EA7\u79EF\u7D2F", family: "\u91CD\u89C6\u5BB6\u5EAD\u8D44\u4EA7\u4E0E\u5B89\u7A33\uFF0C\u987E\u5BB6" },
  "\u592A\u9634": { personality: "\u7EC6\u817B\u5185\u655B\u3001\u91CD\u611F\u53D7\uFF0C\u5BA1\u7F8E\u4E0E\u76F4\u89C9\u4E0D\u9519", career: "\u9002\u5408\u6587\u827A\u3001\u7B56\u5212\u3001\u8D22\u52A1\u3001\u5E55\u540E\u578B\u5DE5\u4F5C", love: "\u6E29\u67D4\u4F53\u8D34\uFF0C\u91CD\u5B89\u5168\u611F\u4E0E\u7EC6\u6C34\u957F\u6D41", wealth: "\u9760\u79EF\u7D2F\u4E0E\u623F\u4EA7\u7C7B\u751F\u8D22\uFF0C\u7EC6\u6C34\u957F\u6D41", family: "\u4E0E\u6BCD\u4EB2\u6216\u5973\u6027\u957F\u8F88\u7F18\u5206/\u5F71\u54CD\u8F83\u6DF1" },
  "\u8D2A\u72FC": { personality: "\u591A\u624D\u591A\u827A\u3001\u793E\u4EA4\u6B32\u5F3A\uFF0C\u5174\u8DA3\u591A\u3001\u9002\u5E94\u529B\u5F3A", career: "\u9002\u5408\u9500\u552E\u3001\u5A31\u4E50\u3001\u8DE8\u754C\u4E0E\u4EBA\u8109\u578B\u5DE5\u4F5C", love: "\u9B45\u529B\u8DB3\u3001\u6843\u82B1\u7F18\u8F83\u65FA\uFF0C\u91CD\u65B0\u9C9C\u611F", wealth: "\u504F\u8D22\u8FD0\u4E0E\u673A\u4F1A\u8D22\uFF0C\u8D77\u4F0F\u8F83\u5927", family: "\u5728\u5916\u6BD4\u5728\u5BB6\u6D3B\u8DC3\uFF0C\u5BB6\u5EAD\u89C2\u5FF5\u8F83\u968F\u548C" },
  "\u5DE8\u95E8": { personality: "\u53E3\u624D\u597D\u3001\u7231\u94BB\u7814\uFF0C\u8BF4\u8BDD\u76F4\u3001\u5BB9\u6613\u64CD\u5FC3", career: "\u9002\u5408\u9760\u53E3\u624D/\u4E13\u4E1A\u5403\u996D\uFF1A\u9500\u552E\u3001\u6CD5\u52A1\u3001\u6559\u5B66\u3001\u54A8\u8BE2", love: "\u91CD\u6C9F\u901A\uFF0C\u5435\u67B6\u65F6\u8A00\u8F9E\u5BB9\u6613\u4F24\u4EBA", wealth: "\u9760\u4E13\u4E1A\u4E0E\u53E3\u7891\u8D5A\u94B1\uFF0C\u5FCC\u53E3\u820C\u7834\u8D22", family: "\u4E0E\u5BB6\u4EBA\u5BB9\u6613\u56E0\u8BF4\u8BDD\u65B9\u5F0F\u8D77\u6469\u64E6" },
  "\u5929\u76F8": { personality: "\u8BB2\u89C4\u77E9\u3001\u91CD\u5F62\u8C61\uFF0C\u4E50\u4E8E\u534F\u8C03\u4E0E\u670D\u52A1\u4ED6\u4EBA", career: "\u9002\u5408\u884C\u653F\u3001\u6CD5\u52A1\u3001\u5BA2\u670D\u3001\u5E55\u50DA\u578B\u5C97\u4F4D", love: "\u91CD\u793C\u8C8C\u4E0E\u4F53\u9762\uFF0C\u5E0C\u671B\u5173\u7CFB\u548C\u6C14\u7A33\u5B9A", wealth: "\u9760\u804C\u4F4D\u4E0E\u4FE1\u8A89\u751F\u8D22\uFF0C\u7A33\u4E2D\u6C42\u8FDB", family: "\u91CD\u89C6\u5BB6\u5EAD\u4F53\u9762\u4E0E\u89C4\u77E9" },
  "\u5929\u6881": { personality: "\u8001\u6210\u7A33\u91CD\u3001\u7231\u7167\u987E\u4EBA\uFF0C\u6709\u957F\u8F88\u7F18\u4E0E\u8D23\u4EFB\u611F", career: "\u9002\u5408\u533B\u7597\u3001\u6559\u80B2\u3001\u516C\u76CA\u3001\u76D1\u5BDF\u7C7B\u5C97\u4F4D", love: "\u50CF\u4FDD\u62A4\u8005\uFF0C\u91CD\u8D23\u4EFB\u4E0E\u957F\u4E45\u966A\u4F34", wealth: "\u4E0D\u8D2A\u6A2A\u8D22\uFF0C\u9760\u8D44\u5386\u4E0E\u4FE1\u8A89\u79EF\u7D2F", family: "\u957F\u8F88\u7167\u987E\u591A\uFF0C\u6216\u4F60\u5E38\u66FF\u5BB6\u91CC\u64CD\u5FC3" },
  "\u4E03\u6740": { personality: "\u72EC\u7ACB\u679C\u65AD\u3001\u4E0D\u670D\u8F93\uFF0C\u559C\u6B22\u6311\u6218\u4E0E\u81EA\u4E3B", career: "\u9002\u5408\u5F00\u521B\u3001\u519B\u8B66\u3001\u521B\u4E1A\u6216\u9AD8\u538B\u7ADE\u4E89\u5C97\u4F4D", love: "\u5F3A\u52BF\u72EC\u7ACB\uFF0C\u4E0D\u559C\u6B22\u88AB\u675F\u7F1A", wealth: "\u6562\u95EF\u6562\u62FC\uFF0C\u8D22\u8FD0\u8D77\u4F0F\u4E0E\u884C\u52A8\u529B\u6210\u6B63\u6BD4", family: "\u4E0E\u5BB6\u4EBA\u805A\u5C11\u79BB\u591A\u6216\u89C2\u5FF5\u72EC\u7ACB" },
  "\u7834\u519B": { personality: "\u6562\u7834\u6562\u7ACB\u3001\u4E0D\u5B89\u4E8E\u73B0\u72B6\uFF0C\u53D8\u52A8\u4E2D\u627E\u673A\u4F1A", career: "\u9002\u5408\u5F00\u62D3\u65B0\u5E02\u573A\u3001\u6539\u9769\u3001\u521B\u4E1A\u7C7B\u5DE5\u4F5C", love: "\u611F\u60C5\u7ECF\u5386\u6216\u89C2\u5FF5\u53D8\u52A8\u8F83\u591A\uFF0C\u91CD\u81EA\u7531", wealth: "\u7834\u65E7\u7ACB\u65B0\u578B\u8D22\u8FD0\uFF0C\u5FCC\u51B2\u52A8\u5927\u989D\u652F\u51FA", family: "\u5BB6\u5EAD\u6216\u5C45\u4F4F\u53D8\u52A8\u76F8\u5BF9\u8F83\u591A" }
};
const traitOf = (star, field) => STAR_TRAITS[star]?.[field] ?? "\u6027\u683C\u7279\u5F81\u4E0D\u7B97\u7A81\u51FA\uFF0C\u66F4\u591A\u770B\u73AF\u5883\u5851\u9020";
function palaceTrait(chart, palace, field) {
  const { stars } = majorStarsOf(chart, palace);
  if (!stars.length) return "\u8FD9\u65B9\u9762\u7279\u5F81\u4E0D\u7A81\u51FA\uFF0C\u968F\u73AF\u5883\u4E0E\u540E\u5929\u7ECF\u5386\u53D8\u5316";
  const first = traitOf(stars[0], field);
  return stars.length > 1 ? `${first}\uFF1B\u4E5F\u5E26\u4E00\u70B9${traitOf(stars[1], field)}` : first;
}
const DIMENSIONS = [
  {
    id: "personality",
    dimension: "\u6027\u683C",
    weight: 3,
    text: "\u5148\u8BF4\u6027\u683C\uFF1A\u4E0B\u9762\u54EA\u79CD\u63CF\u8FF0\u6700\u50CF\u4F60\u672C\u4EBA\uFF1F",
    signature: (c) => palaceTrait(c, "\u547D\u5BAB", "personality")
  },
  {
    id: "family",
    dimension: "\u5BB6\u5EAD",
    weight: 2.5,
    text: "\u5BB6\u5EAD\u65B9\u9762\uFF1A\u54EA\u79CD\u60C5\u51B5\u66F4\u8D34\u8FD1\u4F60\u7684\u6210\u957F\u73AF\u5883\uFF1F",
    signature: (c) => palaceTrait(c, "\u7236\u6BCD\u5BAB", "family")
  },
  {
    id: "career",
    dimension: "\u4E8B\u4E1A",
    weight: 2.5,
    text: "\u5DE5\u4F5C\u72B6\u6001\uFF1A\u54EA\u79CD\u66F4\u50CF\u4F60\u7684\u804C\u4E1A\u503E\u5411\u6216\u5B9E\u9645\u7ECF\u5386\uFF1F",
    signature: (c) => palaceTrait(c, "\u5B98\u7984\u5BAB", "career")
  },
  {
    id: "love",
    dimension: "\u611F\u60C5",
    weight: 2.5,
    text: "\u611F\u60C5\u6A21\u5F0F\uFF1A\u54EA\u79CD\u66F4\u50CF\u4F60\u5728\u4EB2\u5BC6\u5173\u7CFB\u91CC\u7684\u6837\u5B50\uFF1F",
    signature: (c) => palaceTrait(c, "\u592B\u59BB\u5BAB", "love")
  },
  {
    id: "wealth",
    dimension: "\u8D22\u8FD0",
    weight: 2,
    text: "\u94B1\u8D22\u65B9\u9762\uFF1A\u54EA\u79CD\u66F4\u50CF\u4F60\u7684\u8D22\u8FD0\u4E0E\u82B1\u94B1\u4E60\u60EF\uFF1F",
    signature: (c) => palaceTrait(c, "\u8D22\u5E1B\u5BAB", "wealth")
  },
  {
    id: "focus",
    dimension: "\u4EBA\u751F\u91CD\u5FC3",
    weight: 2,
    text: "\u4EBA\u751F\u91CD\u5FC3\uFF1A\u4F60\u540E\u5929\u6295\u5165\u7CBE\u529B\u6700\u591A\u7684\u9886\u57DF\u66F4\u63A5\u8FD1\u54EA\u4E00\u4E2A\uFF1F",
    signature: (c) => {
      const body = c.palaces.find((p) => p.isBodyPalace);
      return body ? `\u91CD\u5FC3\u5728${PALACE_THEME[body.name] ?? body.name}\uFF08${body.name}\uFF09` : null;
    }
  },
  {
    id: "social",
    dimension: "\u5916\u51FA\u4EBA\u9645",
    weight: 2,
    text: "\u5728\u5916\u4E0E\u4EBA\u9645\uFF1A\u54EA\u79CD\u66F4\u50CF\u4F60\u51FA\u95E8\u5728\u5916\u3001\u4E0E\u4EBA\u6253\u4EA4\u9053\u7684\u72B6\u6001\uFF1F",
    signature: (c) => palaceTrait(c, "\u8FC1\u79FB\u5BAB", "personality")
  },
  {
    id: "turning",
    dimension: "\u4EBA\u751F\u8F6C\u6298",
    weight: 3,
    text: "\u56DE\u60F3\u8FC7\u53BB\uFF1A\u54EA\u4E00\u4E2A\u5E74\u9F84\u6BB5\u4F60\u7684\u4EBA\u751F\u53D8\u52A8\u6700\u660E\u663E\uFF08\u6362\u5DE5\u4F5C/\u642C\u5BB6/\u5173\u7CFB\u8F6C\u6298\u7B49\uFF09\uFF1F",
    signature: (c) => {
      const jiStar = c.sihua.find((s) => s.mutagen === "\u5316\u5FCC")?.star;
      let best = null;
      for (const p of c.palaces) {
        if (!p.decadal) continue;
        let score = 0;
        if (["\u8FC1\u79FB\u5BAB", "\u5B98\u7984\u5BAB", "\u547D\u5BAB"].includes(p.name)) score += 2;
        const stars = [...p.majorStars, ...p.minorStars].map((s) => s.name);
        if (jiStar && stars.includes(jiStar)) score += 3;
        if (stars.some((s) => ["\u4E03\u6740", "\u7834\u519B", "\u8D2A\u72FC"].includes(s))) score += 2;
        if (!best || score > best.score) best = { range: p.decadal.range, score };
      }
      if (!best || best.score < 3) return null;
      return `${best.range[0]}\u2013${best.range[1]} \u5C81\u524D\u540E\u53D8\u52A8\u6700\u660E\u663E`;
    }
  }
];
async function calibrateChart(ctx, args) {
  const indices = [];
  for (let i = 0; i < 12; i++) {
    const idx = (args.startHourIndex + i) % 12;
    indices.push(idx);
    if (idx === args.endHourIndex) break;
  }
  const candidates = indices.slice(0, 8).map((hourIndex) => {
    const midTime = SHICHEN_MID_TIME[hourIndex];
    const chart = castChart({ date: args.date, time: midTime, gender: args.gender, city: args.city });
    return {
      hourIndex,
      hourName: `${HOUR_NAMES[hourIndex]}\u65F6`,
      rangeLabel: SHICHEN_RANGE[hourIndex],
      midTime,
      chart,
      score: 0,
      confidence: 0
    };
  });
  const birthYear = Number(args.date.slice(0, 4));
  const approxAge = (/* @__PURE__ */ new Date()).getFullYear() - birthYear;
  const dimGroups = /* @__PURE__ */ new Map();
  for (const dim of DIMENSIONS) {
    const groups = /* @__PURE__ */ new Map();
    candidates.forEach((cand, i) => {
      let sig = dim.signature(cand.chart);
      if (dim.id === "turning" && sig) {
        const endAge = Number(sig.match(/–(\d+)/)?.[1] ?? 0);
        if (approxAge < endAge - 2) sig = null;
      }
      if (!sig) return;
      const arr = groups.get(sig) ?? [];
      arr.push(i);
      groups.set(sig, arr);
    });
    if (groups.size >= 2) dimGroups.set(dim.id, groups);
  }
  const reasons = [];
  const answeredIds = /* @__PURE__ */ new Set();
  for (const ans of args.answers) {
    const dim = DIMENSIONS.find((d) => d.id === ans.questionId);
    const groups = dimGroups.get(ans.questionId);
    if (!dim || !groups || answeredIds.has(ans.questionId)) continue;
    answeredIds.add(ans.questionId);
    if (ans.optionId === "unsure") continue;
    const entries = [...groups.entries()];
    const optIdx = Number(ans.optionId.replace("opt-", ""));
    const chosen = entries[optIdx];
    if (!chosen) continue;
    const [label, members] = chosen;
    candidates.forEach((cand, i) => {
      cand.score += members.includes(i) ? dim.weight : -dim.weight * 0.35;
    });
    reasons.push(`${dim.dimension}\uFF1A\u4F60\u9009\u4E86\u300C${label}\u300D\uFF0C\u4E0E${members.map((i) => candidates[i].hourName).join("\u3001")}\u5019\u9009\u76D8\u76F8\u7B26`);
  }
  const exps = candidates.map((c) => Math.exp(c.score / 4));
  const total = exps.reduce((a, b) => a + b, 0) || 1;
  candidates.forEach((c, i) => {
    c.confidence = Math.min(92, Math.round((exps[i] ?? 0) / total * 100));
  });
  const ranked = [...candidates].sort((a, b) => b.score - a.score);
  const top = ranked[0];
  const second = ranked[1];
  const answeredCount = answeredIds.size;
  let question = null;
  const converged = answeredCount >= 3 && top.confidence >= 72 && (!second || top.confidence - second.confidence >= 18);
  const done = args.forceConclusion || answeredCount >= 6 || converged;
  if (!done) {
    const topIdx = ranked.slice(0, 3).map((c) => candidates.indexOf(c));
    const scored = DIMENSIONS.filter((d) => dimGroups.has(d.id) && !answeredIds.has(d.id)).map((dim) => {
      const groups = dimGroups.get(dim.id);
      const topGroups = new Set(
        [...groups.entries()].filter(([, members]) => members.some((m) => topIdx.includes(m))).map(([label]) => label)
      );
      return { dim, groups, split: topGroups.size, power: dim.weight * Math.min(groups.size, 4) };
    }).filter((x) => x.split >= 2 || answeredCount < 2).sort((a, b) => b.split - a.split || b.power - a.power);
    const pick = scored[0];
    if (pick) {
      question = {
        id: pick.dim.id,
        dimension: pick.dim.dimension,
        text: pick.dim.text,
        options: [...pick.groups.keys()].map((label, i) => ({
          id: `opt-${i}`,
          label,
          hint: ""
        }))
      };
    }
  }
  const isDone = done || !question;
  const mingStars = majorStarsOf(top.chart, "\u547D\u5BAB").stars;
  const citations = dedupeCitations([
    ...await Promise.all(mingStars.map((s) => citeNode(ctx, `${s}\u5728\u547D\u5BAB`, `${top.hourName}\u5019\u9009\xB7${s}\u5728\u547D\u5BAB`))),
    ...await Promise.all(top.chart.patterns.slice(0, 2).map((p) => citeNode(ctx, p.name))),
    await citeNode(ctx, "\u547D\u5BAB")
  ], 6);
  const candidateViews = candidates.map((c) => ({
    hourIndex: c.hourIndex,
    hourName: c.hourName,
    rangeLabel: c.rangeLabel,
    midTime: c.midTime,
    score: Math.round(c.score * 10) / 10,
    confidence: c.confidence,
    mingStars: majorStarsOf(c.chart, "\u547D\u5BAB").stars.join("\u3001") || "\u65E0\u4E3B\u661F",
    bodyPalace: c.chart.palaces.find((p) => p.isBodyPalace)?.name ?? "",
    patterns: c.chart.patterns.map((p) => p.name),
    correctedHour: c.chart.trueSolar.hourName
  }));
  const conclusion = isDone ? {
    hourIndex: top.hourIndex,
    hourName: top.hourName,
    midTime: top.midTime,
    confidence: top.confidence,
    summary: `\u7EFC\u5408 ${answeredCount} \u8F6E\u6821\u6B63\uFF0C${top.hourName}\uFF08${top.rangeLabel}\uFF09\u5019\u9009\u76D8\u5F97\u5206\u6700\u9AD8\uFF1A\u547D\u5BAB${mingStars.join("\u3001") || "\u65E0\u4E3B\u661F"}\u5750\u547D${top.chart.patterns.length ? `\uFF0C\u683C\u5C40${top.chart.patterns.map((p) => p.name).join("\u3001")}` : ""}\uFF0C\u7F6E\u4FE1\u7EA6 ${top.confidence}%\u3002`,
    summaryPlain: top.confidence >= 65 ? `\u4F60\u7684\u6027\u683C\u3001\u5BB6\u5EAD\u4E0E\u7ECF\u5386\u7279\u5F81\u548C${top.hourName}\u8FD9\u5F20\u76D8\u5BF9\u5F97\u6700\u9F50\uFF0C\u5148\u6309\u8FD9\u4E2A\u65F6\u8FB0\u6392\u76D8\u770B\u89E3\u8BFB\uFF1B\u4EE5\u540E\u60F3\u8D77\u66F4\u51C6\u7684\u51FA\u751F\u65F6\u95F4\uFF0C\u518D\u56DE\u6765\u6539\u4E5F\u4E0D\u8FDF\u3002` : `\u51E0\u4E2A\u5019\u9009\u65F6\u8FB0\u8FD8\u6CA1\u5B8C\u5168\u62C9\u5F00\u5DEE\u8DDD\uFF0C${top.hourName}\u53EA\u662F\u76EE\u524D\u6700\u50CF\u7684\u4E00\u4E2A\u3002\u53EF\u4EE5\u5148\u6309\u5B83\u6392\u76D8\uFF0C\u540C\u65F6\u7559\u610F\u89E3\u8BFB\u91CC\u5BF9\u4E0D\u4E0A\u7684\u5730\u65B9\uFF0C\u518D\u56DE\u6765\u591A\u7B54\u51E0\u9898\u6821\u6B63\u3002`,
    reasons: reasons.length ? reasons : ["\u5C1A\u672A\u7B54\u9898\uFF0C\u7ED3\u8BBA\u4EC5\u6309\u5019\u9009\u76D8\u7B49\u6743\u7ED9\u51FA\uFF0C\u8BF7\u81F3\u5C11\u7B54 3 \u9898\u518D\u770B\u7ED3\u8BBA\u3002"],
    caution: "\u5B9A\u76D8\u662F\u7279\u5F81\u5339\u914D\u7684\u6982\u7387\u63A8\u65AD\uFF0C\u4E0D\u662F\u786E\u5B9A\u7ED3\u8BBA\uFF1B\u7F6E\u4FE1\u5EA6\u6765\u81EA\u900F\u660E\u6253\u5206\u89C4\u5219\uFF08\u9009\u5BF9\u7EC4\u52A0\u5206\u3001\u5176\u4F59\u6263\u5206\u3001\u300C\u8BF4\u4E0D\u6E05\u300D\u4E0D\u8BA1\u5206\uFF09\u3002\u82E5\u6709\u51FA\u751F\u8BC1\u660E\u7B49\u786E\u5207\u8BB0\u5F55\uFF0C\u4EE5\u8BB0\u5F55\u4E3A\u51C6\u3002"
  } : null;
  return {
    candidates: candidateViews,
    question: isDone ? null : question,
    done: isDone,
    answeredCount,
    conclusion,
    citations,
    steps: [
      `\u5019\u9009\u65F6\u8FB0 ${candidates.map((c) => c.hourName).join("\u3001")} \u5404\u6392\u4E00\u76D8\uFF08\u65F6\u8FB0\u4E2D\u70B9+\u771F\u592A\u9633\u65F6\u6821\u6B63\uFF09`,
      `\u95EE\u9898\u7531\u5019\u9009\u76D8\u771F\u5B9E\u5DEE\u5F02\u751F\u6210\uFF08\u6027\u683C/\u5BB6\u5EAD/\u4E8B\u4E1A/\u611F\u60C5/\u8D22\u8FD0/\u91CD\u5FC3/\u4EBA\u9645/\u8F6C\u6298\u5E74\u9F84\u6BB5\uFF09\uFF0C\u5DF2\u7B54 ${answeredCount} \u9898`,
      "\u6253\u5206\uFF1A\u9009\u4E2D\u7EC4 +\u6743\u91CD\u3001\u5176\u4F59 \u2212\u6743\u91CD\xD70.35\u3001\u300C\u8BF4\u4E0D\u6E05\u300D\u4E0D\u8BA1\uFF1B\u7F6E\u4FE1\u5EA6\u4E3A\u5206\u6570\u5F52\u4E00\u5316"
    ]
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
const MUTAGEN_WEIGHT = { "\u7984": 25, "\u6743": 20, "\u79D1": 20, "\u5FCC": 25 };
function scoreYearForPalaces(chart, input, year, targetPalaces) {
  const period = periodFortune(input, `${year}-06-15`);
  const lines = [];
  const palaces = /* @__PURE__ */ new Set();
  let score = 0;
  const yearly = period.yearly;
  const decadal = period.decadal;
  if (yearly) {
    if (targetPalaces.includes(yearly.palace)) {
      score += 25;
      palaces.add(yearly.palace);
      lines.push(`\u6D41\u5E74\u547D\u5BAB\u843D\u5165\u672C\u547D${yearly.palace}\uFF08${PALACE_THEME[yearly.palace] ?? ""}\uFF09\uFF0C\u8BE5\u5E74\u4E3B\u9898\u6B63\u5BF9\u4E8B\u4EF6\u9886\u57DF\uFF08+25\uFF09`);
    }
    for (const m of yearly.mutagen) {
      if (targetPalaces.includes(m.palace)) {
        const w = MUTAGEN_WEIGHT[m.mutagen] ?? 15;
        score += w;
        palaces.add(m.palace);
        lines.push(`\u6D41\u5E74${m.star}\u5316${m.mutagen}\u5165\u672C\u547D${m.palace}\uFF0C${m.mutagen === "\u5FCC" ? "\u963B\u529B\u4E0E\u8BFE\u9898\u88AB\u89E6\u53D1" : "\u673A\u4F1A\u4E0E\u63A8\u52A8\u88AB\u89E6\u53D1"}\uFF08+${w}\uFF09`);
      }
      const natal = chart.sihua.find((s) => s.star === m.star && targetPalaces.includes(s.palace));
      if (natal) {
        score += 10;
        palaces.add(natal.palace);
        lines.push(`\u6D41\u5E74${m.star}\u5316${m.mutagen}\u4E0E\u751F\u5E74${natal.star}${natal.mutagen}\uFF08\u5165${natal.palace}\uFF09\u540C\u661F\u53E0\u52A0\uFF0C\u65E7\u8BFE\u9898\u88AB\u518D\u6B21\u5F15\u52A8\uFF08+10\uFF09`);
      }
    }
    for (const m of yearly.mutagen) {
      const opp = oppositePalace(chart, m.palace);
      if (targetPalaces.includes(opp) && !targetPalaces.includes(m.palace)) {
        score += 10;
        palaces.add(opp);
        lines.push(`\u6D41\u5E74${m.star}\u5316${m.mutagen}\u5728${m.palace}\u51B2\u5BF9\u5BAB${opp}\uFF0C\u95F4\u63A5\u5F15\u52A8\u4E8B\u4EF6\u9886\u57DF\uFF08+10\uFF09`);
      }
    }
  }
  const yearlyScore = score;
  if (decadal) {
    if (targetPalaces.includes(decadal.palace)) {
      score += 15;
      palaces.add(decadal.palace);
      lines.push(`\u6240\u5904\u5927\u9650\u884C\u81F3\u672C\u547D${decadal.palace}\uFF0C\u5341\u5E74\u80CC\u666F\u6B63\u5BF9\u4E8B\u4EF6\u9886\u57DF\uFF08+15\uFF09`);
    }
    for (const m of decadal.mutagen) {
      if (targetPalaces.includes(m.palace)) {
        const w = Math.round((MUTAGEN_WEIGHT[m.mutagen] ?? 15) * 0.6);
        score += w;
        palaces.add(m.palace);
        lines.push(`\u5927\u9650${m.star}\u5316${m.mutagen}\u5165\u672C\u547D${m.palace}\uFF0C\u80CC\u666F\u5C42\u540C\u6B65\u89E6\u53D1\uFF08+${w}\uFF09`);
      }
    }
  }
  if (!lines.length) {
    lines.push("\u8BE5\u5E74\u5927\u9650/\u6D41\u5E74\u56DB\u5316\u672A\u76F4\u63A5\u843D\u5165\u4E8B\u4EF6\u76F8\u5173\u5BAB\u4F4D\uFF0C\u5E94\u8C61\u8F83\u5F31\u2014\u2014\u53EF\u80FD\u4E8B\u4EF6\u7531\u6D41\u6708\u6D41\u65E5\u5C42\u89E6\u53D1\uFF0C\u6216\u65F6\u8FB0\u9700\u6821\u6B63\u3002");
  }
  return {
    score: Math.min(100, score),
    yearlyScore: Math.min(100, yearlyScore),
    lines,
    palaces: [...palaces],
    stemBranch: yearly?.stemBranch ?? "",
    yearlyMing: yearly?.palace ?? ""
  };
}
async function analyzeYingqi(ctx, args, enhance) {
  const chart = castChart(args);
  const input = { date: args.date, time: args.time, gender: args.gender, city: args.city };
  const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  const validations = args.events.map((ev) => {
    const targets = EVENT_PALACES[ev.type];
    const r = scoreYearForPalaces(chart, input, ev.year, targets);
    const verdict = r.score >= 60 ? "\u5F3A\u5E94\u8C61" : r.score >= 35 ? "\u6709\u5E94\u8C61" : r.score >= 15 ? "\u5F31\u5E94\u8C61" : "\u672A\u5E94\u8C61";
    return {
      year: ev.year,
      type: ev.type,
      note: ev.note ?? "",
      age: ev.year - Number(args.date.slice(0, 4)) + 1,
      stemBranch: r.stemBranch,
      yearlyMing: r.yearlyMing,
      targetPalaces: targets,
      palaces: r.palaces,
      score: r.score,
      verdict,
      lines: r.lines
    };
  });
  const overallScore = validations.length ? Math.round(validations.reduce((a, v) => a + v.score, 0) / validations.length) : 0;
  const timeline = fortuneTimeline(input);
  const keyPalaces = ["\u547D\u5BAB", "\u5B98\u7984\u5BAB", "\u8D22\u5E1B\u5BAB", "\u592B\u59BB\u5BAB", "\u8FC1\u79FB\u5BAB", "\u75BE\u5384\u5BAB"];
  const future = [1, 2, 3, 4, 5].map((off) => {
    const year = currentYear + off;
    const r = scoreYearForPalaces(chart, input, year, keyPalaces);
    const period = periodFortune(input, `${year}-06-15`);
    const themes = (period.yearly?.mutagen ?? []).filter((m) => keyPalaces.includes(m.palace)).map((m) => `${m.star}\u5316${m.mutagen}\u5165${m.palace}\uFF08${PALACE_THEME[m.palace] ?? ""}${m.mutagen === "\u5FCC" ? "\xB7\u9700\u7559\u610F" : "\xB7\u6709\u673A\u4F1A"}\uFF09`);
    const decadeStart = timeline.decades.find((d) => d.startYear === year);
    const cautionMutagen = (period.yearly?.mutagen ?? []).find(
      (m) => m.mutagen === "\u5FCC" && ["\u75BE\u5384\u5BAB", "\u547D\u5BAB", "\u592B\u59BB\u5BAB"].includes(m.palace)
    );
    return {
      year,
      stemBranch: r.stemBranch,
      yearlyMing: r.yearlyMing,
      // 强度以流年层触发为主（大限背景年年相同、计入会把每一年都顶满），换大限年加权
      intensity: Math.min(100, r.yearlyScore + (decadeStart ? 15 : 0)),
      isKeyWindow: r.yearlyScore >= 55 || !!decadeStart,
      decadeChange: decadeStart ? `\u6362\u5165${decadeStart.palace}\u5927\u9650\uFF08${decadeStart.range[0]}\u2013${decadeStart.range[1]}\u5C81\uFF09` : "",
      themes: themes.length ? themes : [`\u6D41\u5E74\u547D\u5BAB\u843D${r.yearlyMing}\uFF08${PALACE_THEME[r.yearlyMing] ?? ""}\uFF09\uFF0C\u56DB\u5316\u672A\u76F4\u843D\u5173\u952E\u5BAB\uFF0C\u8282\u594F\u504F\u5E73\u7A33`],
      caution: cautionMutagen ? `${cautionMutagen.star}\u5316\u5FCC\u5165${cautionMutagen.palace}\uFF0C\u8BE5\u9886\u57DF\u5B9C\u7559\u4F59\u5730\u3001\u5FCC\u786C\u78B0\u786C\uFF08\u53EA\u8C08\u503E\u5411\uFF09` : "\u65E0\u5316\u5FCC\u76F4\u843D\u547D/\u75BE\u5384/\u592B\u59BB\uFF0C\u7559\u610F\u5E38\u89C4\u8282\u594F\u5373\u53EF",
      palaces: r.palaces.length ? r.palaces : [r.yearlyMing].filter(Boolean),
      lines: r.lines
    };
  });
  const citeLabels = /* @__PURE__ */ new Set();
  for (const v of validations) {
    for (const p of v.palaces) citeLabels.add(p);
  }
  const mutagenCites = [];
  for (const year of [...args.events.map((e) => e.year), ...future.filter((f) => f.isKeyWindow).map((f) => f.year)]) {
    const period = periodFortune(input, `${year}-06-15`);
    for (const m of period.yearly?.mutagen ?? []) {
      if (keyPalaces.includes(m.palace) || citeLabels.has(m.palace)) {
        mutagenCites.push(await citeNode(
          ctx,
          `\u5316${m.mutagen}\u5165${m.palace}`,
          `${year}\u5E74\xB7${m.star}\u5316${m.mutagen}\u5165${m.palace}`
        ));
      }
    }
  }
  const citations = dedupeCitations([
    await citeNode(ctx, "\u6D41\u5E74"),
    ...mutagenCites,
    await citeNode(ctx, "\u5927\u9650")
  ], 14);
  const facts = [
    `\u8FC7\u53BB\u5927\u4E8B\u5E94\u8C61\u6821\u9A8C\uFF08\u547D\u4E2D\u5747\u5206 ${overallScore}\uFF09\uFF1A` + validations.map((v) => `${v.year}\u5E74${v.type}\uFF08\u6D41\u5E74${v.stemBranch}\uFF0C\u547D\u5BAB\u843D${v.yearlyMing}\uFF09\u8BC4\u5206${v.score}\xB7${v.verdict}`).join("\uFF1B"),
    "\u672A\u6765\u4E94\u5E74\u7A97\u53E3\uFF08\u9010\u5E74\u6D41\u5E74\u56DB\u5316\u5DF2\u63A8\u7B97\uFF09\uFF1A\n" + future.map((f) => `${f.year}\u5E74\u6D41\u5E74${f.stemBranch}\u3001\u6D41\u5E74\u547D\u5BAB\u843D${f.yearlyMing}\u3001\u5F3A\u5EA6${f.intensity}${f.isKeyWindow ? "\uFF08\u5173\u952E\u7A97\u53E3\uFF09" : ""}\uFF1A${f.themes.join("\uFF1B")}${f.decadeChange ? `\uFF1B${f.decadeChange}` : ""}\uFF1B\u6CE8\u610F\uFF1A${f.caution}`).join("\n"),
    ...validations.flatMap((v) => v.lines.map((l) => `${v.year}\u5E74${v.type}\uFF1A${l}`))
  ];
  const reasoning = {
    found: citations.length > 0,
    title: "\u5E94\u671F\u63A8\u6F14",
    facts: facts.slice(0, 16),
    steps: [
      "\u5E94\u671F\u8DEF\u7531\uFF1A\u9010\u6761\u5927\u4E8B\u6309\u7C7B\u578B\u6620\u5C04\u76F8\u5173\u5BAB\u4F4D\uFF0C\u6821\u9A8C\u8BE5\u5E74\u5927\u9650/\u6D41\u5E74\u56DB\u5316\u662F\u5426\u5E94\u8C61\uFF08\u89E6\u53D1\u8BA1\u5206\u3001\u4E0D\u5206\u5409\u51F6\uFF09",
      `\u6821\u9A8C ${validations.length} \u6761\uFF0C\u547D\u4E2D\u5747\u5206 ${overallScore}\uFF1B\u8BC4\u5206\u89C4\u5219\uFF1A\u6D41\u5E74\u547D\u5BAB\u843D\u76F8\u5173\u5BAB+25\u3001\u56DB\u5316\u5165\u76F8\u5173\u5BAB+20~25\u3001\u51B2\u5BAB+10\u3001\u5927\u9650\u80CC\u666F+15/\u56DB\u5316\xD70.6`,
      "\u672A\u6765\u4E94\u5E74\u9010\u5E74\u63A8\u7B97\u6D41\u5E74\u56DB\u5316\u843D\u5173\u952E\u5BAB\uFF08\u547D/\u5B98/\u8D22/\u592B\u59BB/\u8FC1\u79FB/\u75BE\u5384\uFF09\u5F3A\u5EA6\uFF0C\u6362\u5927\u9650\u5E74\u52A0\u6743",
      `\u56FE\u8C31\u4F9D\u636E\u547D\u4E2D ${citations.length} \u6761\uFF08\u6D41\u5E74/\u5927\u9650\u8282\u70B9\u4E0E\u56DB\u5316\u843D\u5BAB\u65AD\u8BED\uFF09`
    ],
    conclusion: [
      `\u8FC7\u53BB ${validations.length} \u6761\u5927\u4E8B\u4E0E\u76D8\u9762\u5E94\u8C61\u547D\u4E2D\u5747\u5206 ${overallScore} \u5206` + (overallScore >= 50 ? "\uFF0C\u76D8\u9762\u4E0E\u7ECF\u5386\u5BF9\u5F97\u8F83\u9F50\uFF0C\u65F6\u8FB0\u53EF\u4FE1\u5EA6\u8F83\u9AD8\u3002" : overallScore >= 30 ? "\uFF0C\u90E8\u5206\u5E74\u4EFD\u6709\u5E94\u8C61\u3001\u90E8\u5206\u8F83\u5F31\uFF0C\u53EF\u7ED3\u5408\u5B9A\u76D8\u6821\u6B63\u518D\u6838\u5BF9\u65F6\u8FB0\u3002" : "\uFF0C\u5E94\u8C61\u504F\u5F31\uFF0C\u5EFA\u8BAE\u5148\u505A\u5B9A\u76D8\u6821\u6B63\u6838\u5BF9\u65F6\u8FB0\uFF0C\u518D\u770B\u672A\u6765\u7A97\u53E3\u3002"),
      "\u672A\u6765\u5173\u952E\u7A97\u53E3\uFF1A" + (future.filter((f) => f.isKeyWindow).map((f) => `${f.year}\u5E74\uFF08${f.themes[0] ?? ""}\uFF09`).join("\uFF1B") || "\u672A\u6765\u4E94\u5E74\u65E0\u5F3A\u89E6\u53D1\u5E74\u4EFD\uFF0C\u8282\u594F\u504F\u5E73\u7A33"),
      "\u4EE5\u4E0A\u4E3A\u56DB\u5316\u89E6\u53D1\u7684\u503E\u5411\u53C2\u8003\uFF0C\u4E0D\u9884\u6D4B\u5177\u4F53\u4E8B\u4EF6\uFF1B\u5065\u5EB7/\u5A5A\u604B/\u6295\u8D44\u53EA\u8C08\u503E\u5411\u3002"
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
    "\u5E2E\u6211\u505A\u5E94\u671F\u63A8\u6F14\uFF1A\u5148\u770B\u8FC7\u53BB\u5927\u4E8B\u4E0E\u76D8\u9762\u5E94\u8C61\u5BF9\u4E0D\u5BF9\u5F97\u4E0A\uFF0C\u518D\u8BF4\u672A\u6765\u4E09\u5230\u4E94\u5E74\u7684\u5173\u952E\u7A97\u53E3\u4E0E\u6CE8\u610F\u4E8B\u9879\uFF0C\u53EA\u8C08\u503E\u5411\u4E0D\u4F5C\u786E\u5B9A\u6027\u65AD\u8A00"
  );
  return { validations, overallScore, future, reasoning: aiReasoning };
}
const schoolsOutputSchema = z.object({
  schools: z.array(z.object({
    name: z.enum(["\u5929\u7EAA\u4F53\u7CFB", "\u98DE\u661F\u6D3E", "\u4E09\u5408\u6D3E"]),
    summary: z.string().min(10).max(110).describe("\u8BE5\u6D41\u6D3E\u4E13\u4E1A\u5224\u8BED\u4E00\u53E5\uFF0C\u4FDD\u7559\u8BE5\u6D3E\u672F\u8BED\uFF08\u5929\u7EAA\u8BB2\u547D\u8EAB\u798F\u5FB7\u683C\u5C40\u3001\u98DE\u661F\u8BB2\u56DB\u5316\u98DE\u5316\u843D\u70B9\u3001\u4E09\u5408\u8BB2\u4E09\u65B9\u56DB\u6B63\u4F1A\u7167\u5E99\u65FA\uFF09\uFF0C60\u5B57\u5185"),
    summaryPlain: z.string().min(10).max(190).describe("\u76F4\u767D\u8BB2\u89E3\uFF1A\u628A\u5224\u8BED\u7528\u65E5\u5E38\u8BED\u8A00\u8BB2\u900F2-3\u53E5\uFF0C\u8BB2\u6E05\u610F\u5473\u7740\u4EC0\u4E48\u3001\u8BE5\u600E\u4E48\u505A\uFF0C\u4E0D\u5806\u672F\u8BED"),
    points: z.array(z.object({
      heading: z.string().min(2).max(16).describe("\u4E13\u4E1A\u8BCD\u77ED\u6807\u9898"),
      verdict: z.string().min(6).max(70).describe("\u4E00\u53E5\u8BDD\u901A\u4FD7\u7ED3\u8BBA"),
      tone: z.enum(["\u5409", "\u5E73", "\u614E"]),
      detail: z.string().min(30).max(260).describe("\u5C55\u5F00\u5206\u67902-3\u77ED\u53E5\uFF0C\u672F\u8BED\u9996\u6B21\u51FA\u73B0\u8DDF\u4EBA\u8BDD\u89E3\u91CA"),
      evidence: z.array(z.string().max(40)).max(4).describe("\u4F9D\u636E\u6807\u7B7E\uFF0C\u53EA\u80FD\u5F15\u7528\u7ED9\u5B9A\u4F9D\u636E\u540D\u6216\u547D\u76D8\u4E8B\u5B9E"),
      selfCheck: judgmentSelfCheckSchema
    })).min(1).max(5).describe("\u8BE5\u6D3E\u8981\u70B9\uFF0C\u6761\u6570\u6309\u8BE5\u6D3E\u5B9E\u9645\u4FE1\u53F7\u5B9A\u3001\u4E0D\u9884\u8BBE\u4E09\u6761\uFF1A\u805A\u71261-2\u6761\u3001\u4E00\u822C3\u6761\u3001\u4FE1\u53F7\u591A4-5\u6761\uFF0C\u4E0D\u51D1\u6570\u4E0D\u780D\u72EC\u7ACB\u4FE1\u53F7")
  })).length(3).describe("\u6070\u597D\u4E09\u680F\uFF0C\u987A\u5E8F\uFF1A\u5929\u7EAA\u4F53\u7CFB\u3001\u98DE\u661F\u6D3E\u3001\u4E09\u5408\u6D3E"),
  agreements: z.array(z.string().max(90)).min(1).max(4).describe("\u4E09\u6D3E\u4E00\u81F4\u7ED3\u8BBA\uFF0C\u6BCF\u6761\u4E00\u53E5\uFF0C\u70B9\u540D\u5171\u540C\u6307\u5411\u7684\u5BAB\u4F4D/\u661F\u66DC"),
  divergences: z.array(z.object({
    topic: z.string().max(20).describe("\u5206\u6B67\u4E3B\u9898"),
    views: z.string().max(160).describe("\u5404\u6D3E\u770B\u6CD5\u5BF9\u7167\uFF0C\u4E00\u53E5\u8BF4\u6E05\u8C01\u91CD\u4EC0\u4E48\u3001\u7ED3\u8BBA\u5DEE\u5728\u54EA"),
    basis: z.string().max(90).describe("\u5404\u81EA\u4F9D\u636E\uFF08\u5BAB\u4F4D/\u56DB\u5316/\u4F1A\u7167\uFF09")
  })).min(1).max(3)
});
async function compareSchools(ctx, args) {
  const chart = castChart(args);
  const question = args.question?.trim() || "\u547D\u76D8\u603B\u89C8\uFF1A\u8FD9\u5F20\u76D8\u7684\u6574\u4F53\u683C\u5C40\u4E0E\u4EBA\u751F\u4E3B\u7EBF";
  const preliminary = buildReadingPlan({ chart, question, history: args.history, reasoning: {
    found: false,
    title: "\u591A\u6D41\u6D3E\u5BF9\u7167",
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
  const mainPalace = preliminary.plan.mainPalace;
  const topicLabel = preliminary.plan.topicLabel;
  const linePalaces = preliminary.plan.linePalaces;
  const bodyPalace = chart.palaces.find((p) => p.isBodyPalace);
  const mainStars = majorStarsOf(chart, mainPalace).stars;
  const mingStars = majorStarsOf(chart, "\u547D\u5BAB").stars;
  const fudeStars = majorStarsOf(chart, "\u798F\u5FB7\u5BAB").stars;
  const ji = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC");
  const lu = chart.sihua.find((s) => s.mutagen === "\u5316\u7984");
  const horo = chart.horoscope && !("error" in chart.horoscope) ? chart.horoscope : null;
  const locateLayer = (stars) => (stars ?? []).flatMap((star, i) => {
    const palace = chart.palaces.find((x) => [...x.majorStars, ...x.minorStars].some((y) => y.name === star))?.name;
    const mutagen = ["\u7984", "\u6743", "\u79D1", "\u5FCC"][i];
    return palace && mutagen ? [{ star, mutagen, palace }] : [];
  });
  const threeSchools = buildThreeSchools(chart, mainPalace, {
    layers: [
      ...horo?.decadal ? [{
        label: "\u5927\u9650",
        stemBranch: horo.decadal.stemBranch,
        source: `\u5927\u9650\u5C42\u5E72\u652F${horo.decadal.stemBranch}\uFF0C\u53D6\u5927\u9650\u5E72${horo.decadal.stemBranch.slice(0, 1)}`,
        mutagen: locateLayer(horo.decadal.mutagen),
        weight: 0.7
      }] : [],
      ...horo?.yearly ? [{
        label: "\u6D41\u5E74",
        stemBranch: horo.yearly.stemBranch,
        source: `\u6D41\u5E74\u5C42\u5E72\u652F${horo.yearly.stemBranch}\uFF0C\u53D6\u592A\u5C81\u5929\u5E72${horo.yearly.stemBranch.slice(0, 1)}`,
        mutagen: locateLayer(horo.yearly.mutagen),
        weight: 0.45
      }] : []
    ]
  });
  const synthesis = {
    agreement: threeSchools.agreement,
    verdict: threeSchools.verdict,
    arbitration: threeSchools.arbitration,
    sanhe: threeSchools.sanhe.verdict,
    feixing: threeSchools.feixing.verdict,
    sihua: threeSchools.sihua.verdict,
    palaces: threeSchools.palaces
  };
  const tianjiFacts = [
    `\u5148\u5B9A\u95EE\u9898\u300C${topicLabel}\u300D\uFF0C\u4E3B\u95EE\u5BAB${mainPalace}\uFF08${PALACE_THEME[mainPalace] ?? mainPalace}\uFF09\uFF0C\u4E09\u65B9\u56DB\u6B63\u4EE5\u5B83\u4E3A\u4E2D\u5FC3\uFF1A${linePalaces.join("\u3001")}\uFF1B\u4E0D\u5957\u547D\u5BAB\u7EC4\u5408\u3002`,
    preliminary.plan.palaceReading.internal,
    preliminary.plan.palaceReading.background,
    `\u547D\u5BAB\u4E3B\u661F${mingStars.join("\u3001") || "\u65E0\uFF08\u501F\u5BF9\u5BAB\uFF09"}\uFF1B\u8EAB\u5BAB\u5728${bodyPalace?.name ?? ""}\uFF08${PALACE_THEME[bodyPalace?.name ?? ""] ?? ""}\uFF09\uFF1B\u798F\u5FB7\u5BAB\u4E3B\u661F${fudeStars.join("\u3001") || "\u65E0"}\uFF1B\u547D\u4E3B${chart.soulStar}\u3001\u8EAB\u4E3B${chart.bodyStar}\uFF0C${chart.fiveElementsClass}\u3002\u8FD9\u4E9B\u53EA\u6821\u51C6\u5168\u76D8\u80CC\u666F\u4E0E\u627F\u63A5\u4E0A\u9650\u3002`,
    ji ? `\u751F\u5E74\u5C42${ji.star}\u5316\u5FCC\u5165${ji.palace}\uFF0C\u4E3A\u5148\u5929\u8BFE\u9898\u6240\u5728\uFF1B${lu ? `\u751F\u5E74\u5C42${lu.star}\u5316\u7984\u5165${lu.palace}\u4E3A\u798F\u7984\u6240\u5728` : ""}\u3002` : ""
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
    ...horo?.decadal ? [`\u5927\u9650\u5C42\u5E72\u652F${horo.decadal.stemBranch}\uFF0C\u53D6\u5927\u9650\u5E72${horo.decadal.stemBranch.slice(0, 1)}\uFF1A${locateLayer(horo.decadal.mutagen).map((m) => `\u5927\u9650${m.star}\u5316${m.mutagen}\u5165${m.palace}`).join("\u3001")}\u3002`] : [],
    ...horo?.yearly ? [`\u6D41\u5E74\u5C42\u5E72\u652F${horo.yearly.stemBranch}\uFF0C\u53D6\u592A\u5C81\u5929\u5E72${horo.yearly.stemBranch.slice(0, 1)}\uFF1A${locateLayer(horo.yearly.mutagen).map((m) => `\u6D41\u5E74${m.star}\u5316${m.mutagen}\u5165${m.palace}`).join("\u3001")}\u3002`] : [],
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
    ...mainPalace === "\u547D\u5BAB" ? await Promise.all(chart.patterns.slice(0, 2).map((pattern) => citeNode(ctx, pattern.name))) : []
  ], 8);
  const schoolBases = [
    {
      name: "\u5929\u7EAA\u4F53\u7CFB",
      focus: `\u5148\u5B9A\u4E3B\u95EE\u5BAB${mainPalace}\uFF0C\u518D\u770B\u547D\u8EAB\u798F\u5FB7\u80CC\u666F\u4E0E\u683C\u5C40\u662F\u5426\u771F\u5165\u672C\u9898\u56DB\u5BAB`,
      facts: tianjiFacts,
      citations: tianjiCitations,
      palaces: [.../* @__PURE__ */ new Set([...linePalaces, "\u547D\u5BAB", "\u798F\u5FB7\u5BAB", bodyPalace?.name ?? "\u547D\u5BAB"])]
    },
    {
      name: "\u98DE\u661F\u6D3E",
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
      name: "\u4E09\u5408\u6D3E",
      focus: `\u5148\u8BFB${mainPalace}\u5BAB\u5185\u7EC4\u5408\uFF0C\u518D\u5408\u770B\u4EE5\u5B83\u4E3A\u4E2D\u5FC3\u7684\u4E09\u65B9\u56DB\u6B63`,
      facts: sanheFacts,
      citations: sanheCitations,
      palaces: linePalaces
    }
  ];
  const templateSchools = schoolBases.map((base) => ({
    name: base.name,
    focus: base.focus,
    summary: base.facts[0] ?? "",
    summaryPlain: base.name === "\u5929\u7EAA\u4F53\u7CFB" ? `\u8BF4\u4EBA\u8BDD\uFF1A\u672C\u9898\u5148\u770B${mainPalace}\u6240\u4E3B\u7684${PALACE_THEME[mainPalace] ?? mainPalace}\uFF0C\u547D\u5BAB\u3001\u8EAB\u5BAB\u4E0E\u798F\u5FB7\u5BAB\u53EA\u5E2E\u4F60\u6821\u51C6\u5E95\u5B50\u548C\u627F\u63A5\u529B\uFF0C\u4E0D\u62FF\u5B83\u4EEC\u66FF\u4EE3\u672C\u9898\u3002` : base.name === "\u98DE\u661F\u6D3E" ? `\u8BF4\u4EBA\u8BDD\uFF1A${lu ? `\u673A\u4F1A\u4E0E\u798F\u6C14\u5BB9\u6613\u4ECE${PALACE_THEME[lu.palace] ?? lu.palace}\u6765` : "\u673A\u4F1A\u5206\u5E03\u8F83\u6563"}\uFF0C${ji ? `\u8BFE\u9898\u4E0E\u963B\u529B\u96C6\u4E2D\u5728${PALACE_THEME[ji.palace] ?? ji.palace}\uFF0C\u90A3\u91CC\u591A\u7559\u4F59\u5730` : "\u6CA1\u6709\u7279\u522B\u96C6\u4E2D\u7684\u8BFE\u9898\u5BAB"}\u3002` : `\u8BF4\u4EBA\u8BDD\uFF1A\u5148\u770B${mainPalace}\u5BAB\u5185${mainStars.join("\u3001") || "\u501F\u5BF9\u5BAB\u661F\u66DC"}\u600E\u4E48\u8868\u73B0\uFF0C\u518D\u770B\u5B83\u548C\u5BF9\u9762\u3001\u659C\u5BF9\u89D2\u5171\u56DB\u5BAB\u4E92\u76F8\u5F71\u54CD\uFF0C\u5F3A\u5F31\u770B\u5E99\u65FA\u4E0E\u8F85\u715E\u3002`,
    points: base.facts.slice(0, 3).map((fact, i) => ({
      heading: `${base.name}\u8981\u70B9${i + 1}`,
      verdict: fact.length > 45 ? `${fact.slice(0, 45)}\u2026` : fact,
      tone: "\u5E73",
      detail: fact,
      evidence: base.citations.slice(0, 2).map((c) => c.label)
    })),
    citations: base.citations,
    palaces: [...new Set(base.palaces)]
  }));
  const templateAgreements = [
    `\u4E09\u6D3E\u5171\u540C\u4EE5\u4E3B\u95EE\u5BAB${mainPalace}\uFF08${mainStars.join("\u3001") || "\u501F\u5BF9\u5BAB"}\uFF09\u4E3A\u4E2D\u5FC3\uFF0C\u56DB\u5BAB\u4E3A${linePalaces.join("\u3001")}\uFF0C\u4E0D\u5957\u547D\u5BAB\u7EC4\u5408\u3002`,
    ji ? `\u4E09\u6D3E\u90FD\u7559\u610F\u751F\u5E74${ji.star}\u5316\u5FCC\u5165${ji.palace}\uFF1A\u5929\u7EAA\u770B\u80CC\u666F\u8BFE\u9898\u3001\u98DE\u661F\u770B\u53D8\u5316\u8DEF\u5F84\u3001\u4E09\u5408\u770B\u5B83\u662F\u5426\u5165${mainPalace}\u56DB\u5BAB\u4F1A\u7167\u3002` : "\u4E09\u6D3E\u5BF9\u56DB\u5316\u5206\u5E03\u7684\u770B\u6CD5\u4E00\u81F4\uFF1A\u65E0\u5355\u70B9\u5F3A\u5FCC\uFF0C\u8BFE\u9898\u8F83\u5206\u6563\u3002"
  ];
  const templateDivergences = [
    {
      topic: "\u770B\u76D8\u91CD\u5FC3",
      views: `\u5929\u7EAA\u5148\u5B9A\u4E3B\u95EE\u5BAB${mainPalace}\u5E76\u6821\u51C6\u547D\u8EAB\u798F\u5FB7\u80CC\u666F\uFF1B\u98DE\u661F\u6807\u56DB\u5316\u5C42\u7EA7\u5E76\u8FFD\u6765\u53BB\uFF1B\u4E09\u5408\u5148\u5BAB\u5185\u7EC4\u5408\u3001\u518D\u56DB\u5BAB\u5408\u770B\u3002`,
      basis: `${mainPalace}${mainStars.join("\u3001")}\uFF0F\u751F\u5E74\u56DB\u5316\u843D${chart.sihua.map((item) => item.palace).join("\u3001")}\uFF0F\u56DB\u5BAB${linePalaces.join("\u3001")}`
    },
    {
      topic: "\u5409\u51F6\u5224\u65AD",
      views: "\u5929\u7EAA\u91CD\u80CC\u666F\u4E0A\u9650\u4E0E\u683C\u5C40\u662F\u5426\u771F\u5165\u672C\u9898\uFF1B\u98DE\u661F\u91CD\u53D8\u5316\u8DEF\u5F84\u4E14\u5355\u6761\u4E0D\u76F4\u63A5\u65AD\uFF1B\u4E09\u5408\u91CD\u5BAB\u5185\u8868\u73B0\u4E0E\u56DB\u5BAB\u7ED3\u6784\uFF0C\u540C\u4E00\u7ED3\u6784\u4E09\u6D3E\u6743\u91CD\u4E0D\u540C\u3002",
      basis: chart.patterns.length ? `\u683C\u5C40${chart.patterns.map((pattern) => pattern.name).join("\u3001")}\uFF08\u6838\u5FC3\u4E0D\u5728${mainPalace}\u56DB\u5BAB\u65F6\u53EA\u4F5C\u80CC\u666F\uFF09` : "\u672A\u6210\u683C\uFF0C\u4EE5\u4E3B\u95EE\u5BAB\u661F\u66DC\u7ED3\u6784\u8BBA"
    }
  ];
  let schools = templateSchools;
  let agreements = templateAgreements;
  let divergences = templateDivergences;
  let mode = "template";
  let aiNote = "AI \u5BF9\u7167\u6682\u4E0D\u53EF\u7528\uFF0C\u672C\u8F6E\u4E3A\u56FE\u8C31\u6A21\u677F\u4E09\u680F\uFF0C\u4F9D\u636E\u4ECD\u53EF\u6838\u5BF9\u3002";
  const allCitations = dedupeCitations(schoolBases.flatMap((b) => b.citations), 16);
  const master = buildReadingPlan({ chart, question, history: args.history, reasoning: {
    found: allCitations.length > 0,
    title: "\u591A\u6D41\u6D3E\u5BF9\u7167",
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
  synthesis.agreement = master.plan.threeSchools.agreement;
  synthesis.verdict = `${master.plan.arbitration.verdict}${master.plan.verdictFrame.verdict}`;
  synthesis.arbitration = master.plan.arbitration.conflicts.join("\uFF1B");
  synthesis.sanhe = master.plan.threeSchools.sanhe.verdict;
  synthesis.feixing = master.plan.threeSchools.feixing.verdict;
  synthesis.sihua = master.plan.threeSchools.sihua.verdict;
  synthesis.palaces = master.plan.threeSchools.palaces;
  for (const school of templateSchools) {
    for (const point of school.points) point.selfCheck = planSelfCheck(master.plan);
  }
  if (allCitations.length > 0) {
    const prompt = [
      `\u7528\u6237\u95EE\u9898\uFF1A${question}`,
      `\u547D\u76D8\u4E8B\u5B9E\uFF1A
${chartFacts(chart)}`,
      ...schoolBases.map((base) => `${base.name}\u89C6\u89D2\uFF08${base.focus}\uFF09\uFF1A
\u4E8B\u5B9E\uFF1A
${base.facts.map((f) => `- ${f}`).join("\n")}
\u4F9D\u636E\uFF1A
` + (base.citations.map((c) => `- ${c.label}\uFF1A${c.text.slice(0, 220)}\uFF08\u6765\u6E90\uFF1A${c.source}\uFF09`).join("\n") || "- \uFF08\u65E0\uFF09")),
      master.promptText,
      `\u8BF7\u7528\u4E09\u79CD\u6D41\u6D3E\u89C6\u89D2\u5206\u522B\u56DE\u7B54\u540C\u4E00\u95EE\u9898\uFF1A\u5148\u5B9A\u95EE\u9898\u4E0E\u4E3B\u95EE\u5BAB${mainPalace}\uFF0C\u4E09\u680F\u90FD\u4EE5\u5B83\u4E3A\u4E2D\u5FC3\u3001\u4E0D\u5957\u547D\u5BAB\u7EC4\u5408\uFF1B\u4E09\u680F\u5C55\u5F00\u5B9E\u9645\u770B\u76D8\u4E03\u6B65\u7684\u5BAB\u5185/\u56DB\u5BAB\u3001\u56DB\u5316\u5C42\u7EA7\u4E0E\u98DE\u661F\u8DEF\u5F84\uFF0C\u6BCF\u680F\u5148\u603B\u7ED3\u8BF4\u7ED3\u8BBA\uFF08\u4E13\u4E1A\u5224\u8BED\uFF09\u3001\u518D\u76F4\u767D\u8BB2\u89E3\u3001\u8981\u70B9\u6761\u6570\u6309\u8BE5\u6D3E\u5B9E\u9645\u4FE1\u53F7\u5B9A\u4E0D\u8981\u9650\u52363\u6761\uFF0C\u672F\u8BED\u4E0E\u8BE5\u6D3E\u65B9\u6CD5\u5BF9\u5E94\uFF1B\u5E95\u90E8\u7ED9\u51FA\u4E09\u6D3E\u4E00\u81F4\u7ED3\u8BBA\u4E0E\u5206\u6B67\u70B9\u5BF9\u7167\uFF0C\u4E00\u81F4/\u5206\u6B67\u7684\u5224\u65AD\u5FC5\u987B\u670D\u4ECE\u4E0A\u65B9\u5B9E\u9645\u770B\u76D8\u4E03\u6B65\u88C1\u51B3\uFF08\u4E3B\u95EE\u5BAB\u5B9A\u8303\u56F4\u3001\u56DB\u5316\u770B\u53D8\u5316\u6027\u8D28\u3001\u98DE\u661F\u770B\u53D8\u5316\u8DEF\u5F84\u4E14\u5355\u6761\u4E0D\u76F4\u63A5\u65AD\u3001\u9650\u5E74\u547C\u5E94\u5177\u4F53\u51B2\u7A81\u6761\u4EF6\u5316\u3001\u7ED3\u8BBA\u8FDE\u4F9D\u636E\uFF09\uFF0C\u4E0D\u5F97\u5BF9\u7167\u5B8C\u4E0D\u6536\u675F\u3002\u6BCF\u6761\u8981\u70B9\u5FC5\u987B\u56DE\u586B selfCheck \u516B\u9879\u5B8C\u6574\u6027\u81EA\u68C0\uFF08\u5BF9\u5E94\u95EE\u9898\u3001\u5BAB\u4F4D\u661F\u66DC\u652F\u6301\u3001\u56DB\u5316\u5F71\u54CD\u3001\u65F6\u95F4\u5C42\u6B21\u3001\u9650\u5236\u7EBF\u7D22\u3001\u4E09\u6D3E\u5404\u81EA\u8BC1\u636E\u6765\u6E90\u3001\u56FE\u8C31\u4F9D\u636E\u51FA\u5904\u3001\u53D6\u8C61\u73B0\u5B9E\u8D34\u5408\uFF09\uFF0C\u7B54\u4E0D\u4E0A\u660E\u8BF4\u9650\u5236\u3001\u4E0D\u786C\u65AD\uFF1B\u53EA\u7528\u7ED9\u5B9A\u4E8B\u5B9E\u4E0E\u4F9D\u636E\uFF0C\u4E0D\u865A\u6784\u661F\u66DC\u4F4D\u7F6E\u3001\u56DB\u5316\u6216\u683C\u5C40\uFF1B\u5065\u5EB7/\u6295\u8D44/\u5A5A\u5AC1\u53EA\u8C08\u503E\u5411\uFF1B\u6B63\u6587\u4E0D\u5199\u3014\u4F9D\u636En\u3015\u62EC\u53F7\uFF0C\u51FA\u5904\u53EA\u8FDB evidence \u6807\u7B7E\uFF1B\u7B80\u4F53\u4E2D\u6587\u3002`
    ].join("\n\n");
    try {
      const out = await ctx.inference.complete(prompt, {
        schema: schoolsOutputSchema,
        system: "\u4F60\u662F\u4E00\u4F4D\u719F\u6089\u7D2B\u5FAE\u6597\u6570\u591A\u6D41\u6D3E\u7684\u547D\u7406\u5206\u6790\u5E08\uFF0C\u80FD\u7528\u5929\u7EAA\u4F53\u7CFB\u3001\u98DE\u661F\u6D3E\u3001\u4E09\u5408\u6D3E\u4E09\u79CD\u89C6\u89D2\u5BF9\u7167\u89E3\u8BFB\u540C\u4E00\u5F20\u547D\u76D8\uFF0C\u8A00\u7B80\u610F\u8D45\u3001\u4E13\u4E1A\u4E0E\u901A\u4FD7\u6210\u5BF9\u51FA\u73B0\u3002",
        timeout_secs: 120, deadlineAt: ctx.deadlineAt
      });
      schools = schoolBases.map((base, i) => {
        const s = out.schools[i];
        return {
          name: base.name,
          focus: base.focus,
          summary: stripInlineCites(s.summary),
          summaryPlain: stripInlineCites(s.summaryPlain).replace(/^(?:说人话|直白讲解)[:：]\s*/, ""),
          points: s.points.map((p) => ({
            heading: stripInlineCites(p.heading),
            verdict: stripInlineCites(p.verdict),
            tone: p.tone,
            detail: stripInlineCites(p.detail),
            evidence: p.evidence,
            selfCheck: p.selfCheck
          })),
          citations: base.citations,
          palaces: [...new Set(base.palaces)]
        };
      });
      agreements = out.agreements.map(stripInlineCites);
      divergences = out.divergences.map((d) => ({
        topic: stripInlineCites(d.topic),
        views: stripInlineCites(d.views),
        basis: stripInlineCites(d.basis)
      }));
      mode = "ai";
      aiNote = null;
    } catch {
    }
  }
  const reasoning = {
    found: allCitations.length > 0,
    title: "\u591A\u6D41\u6D3E\u5BF9\u7167",
    facts: schoolBases.flatMap((b) => b.facts.map((f) => `${b.name}\uFF1A${f}`)).slice(0, 14),
    steps: [
      `\u5B9E\u9645\u770B\u76D8\u4E03\u6B65\uFF1A\u5B9A\u95EE\u9898\u300C${master.plan.topicLabel}\u300D\u2192\u5B9A\u4E3B\u95EE\u5BAB${master.plan.mainPalace}\u4E09\u65B9\u56DB\u6B63\u2192\u5BAB\u5185\u7EC4\u5408\xB7\u56DB\u5BAB\u5408\u770B\u2192\u751F\u5E74\u4E0E\u8FD0\u9650\u56DB\u5316\u2192\u98DE\u661F\u6765\u8DEF\u53BB\u5411\u2192\u53E0\u5927\u9650\u6D41\u5E74${master.plan.limitYearRelation.relation}\u2192\u7ED3\u8BBA\u8FDE\u4F9D\u636E`,
      `\u6D41\u6D3E\u5BF9\u7167\u8DEF\u7531\uFF1A\u540C\u4E00\u95EE\u9898\u4E09\u89C6\u89D2\u90FD\u4EE5${mainPalace}\u4E3A\u4E2D\u5FC3\u2014\u2014\u5929\u7EAA\uFF08\u4E3B\u95EE\u5BAB+\u547D\u8EAB\u798F\u5FB7\u80CC\u666F\uFF09\uFF0F\u98DE\u661F\uFF08\u56DB\u5316\u5C42\u7EA7+\u98DE\u5316\u6765\u53BB\uFF09\uFF0F\u4E09\u5408\uFF08\u5BAB\u5185\u7EC4\u5408+\u56DB\u5BAB\u4F1A\u7167\uFF09`,
      `\u4E03\u6B65\u7EFC\u5408\u88C1\u51B3\uFF1A${synthesis.agreement}\u2014\u2014${synthesis.verdict}`,
      `\u56FE\u8C31\u4F9D\u636E\uFF1A\u5929\u7EAA ${tianjiCitations.length} \u6761\u3001\u98DE\u661F ${feixingCitations.length} \u6761\u3001\u4E09\u5408 ${sanheCitations.length} \u6761`,
      mode === "ai" ? "AI \u4E09\u680F\u7EFC\u5408\u6210\u6587 + \u5F02\u540C\u5BF9\u7167\u8868" : "AI \u4E0D\u53EF\u7528\uFF0C\u5DF2\u56DE\u9000\u56FE\u8C31\u6A21\u677F\u4E09\u680F"
    ],
    conclusion: `\u4E09\u6D3E\u7ED3\u5408\u7EFC\u5408\u88C1\u51B3\uFF1A${synthesis.verdict}

` + schools.map((s) => `${s.name}\uFF1A${s.summary}
\u8BF4\u4EBA\u8BDD\uFF1A${s.summaryPlain}`).join("\n\n") + `

\u4E00\u81F4\u7ED3\u8BBA\uFF1A${agreements.join("\uFF1B")}`,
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
    summary: `\u5B9E\u9645\u770B\u76D8\u4E03\u6B65\u88C1\u51B3\uFF1A${synthesis.verdict}`,
    summaryPlain: agreements[0] ?? `\u5148\u5B9A\u4E3B\u95EE\u5BAB${mainPalace}\uFF0C\u518D\u5BAB\u5185\u7EC4\u5408\u3001\u56DB\u5BAB\u3001\u56DB\u5316\u4E0E\u98DE\u661F\u8DEF\u5F84\u5408\u770B\uFF0C\u9650\u5E74\u5B9A\u7A97\u53E3\uFF0C\u4E3B\u8C03\u89C1\u7EFC\u5408\u88C1\u51B3\u3002`,
    sections: schools.map((s) => ({
      heading: s.name,
      verdict: s.summaryPlain.slice(0, 70),
      tone: "\u5E73",
      body: `${s.summary} ${s.points[0]?.detail ?? ""}`.slice(0, 300),
      evidence: s.citations.slice(0, 3).map((c) => c.label),
      selfCheck: s.points[0]?.selfCheck ?? planSelfCheck(master.plan)
    })),
    cautions: [
      "\u6D41\u6D3E\u5BF9\u7167\u4E3A\u672C\u5E94\u7528\u7684\u89C6\u89D2\u53E3\u5F84\uFF08\u4E09\u680F\u90FD\u4EE5\u4E3B\u95EE\u5BAB\u4E3A\u4E2D\u5FC3\uFF1A\u5929\u7EAA\u6821\u51C6\u80CC\u666F\u3001\u98DE\u661F\u8FFD\u53D8\u5316\u8DEF\u5F84\u3001\u4E09\u5408\u770B\u5BAB\u5185\u4E0E\u56DB\u5BAB\u7ED3\u6784\uFF09\uFF0C\u4E0D\u4EE3\u8868\u5404\u6D3E\u5168\u90E8\u5B66\u8BF4\uFF1B\u53EA\u8C08\u503E\u5411\u3002",
      ...master.plan.completeness.complete ? [] : [master.plan.completeness.limitation]
    ],
    followUps: ["\u4E09\u6D3E\u7ED3\u5408\u770B\u770B\u6211\u7684\u4E8B\u4E1A\u8D22\u8FD0", "\u98DE\u661F\u53D8\u5316\u8DEF\u5F84\u600E\u4E48\u5F71\u54CD\u6211\u7684\u5316\u5FCC\u8BFE\u9898", "\u4E09\u5408\u7ED3\u6784\u548C\u56DB\u5316\u53D8\u5316\u6027\u8D28\u54EA\u4E2A\u5BF9\u6211\u66F4\u5173\u952E"]
  };
  return { question, schools, agreements, divergences, synthesis, reasoning };
}
export {
  MUTAGEN_SEQ,
  PALACE_THEME,
  SHICHEN_MID_TIME,
  SHICHEN_RANGE,
  STEM_SIHUA,
  analyzeYingqi,
  calibrateChart,
  citeNode,
  compareSchools,
  dedupeCitations,
  flyingMutagen2 as flyingMutagen,
  majorStarsOf,
  oppositePalace,
  starPalaceOf,
  trinePalaces
};
