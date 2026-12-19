// 沉浸式讲堂：命盘左、讲解右，左右强关联。每节从正文提取概念锚点
// （宫位/身宫/五行局/星曜/四化/三方四正），映射到实例盘真实落点：
// 右侧「对着左盘看」逐行引用盘面事实，左盘同编号徽章+连线标注，
// 正文金色词可点定位，两边同步高亮。每节末「你来断」互动，
// 金句可收藏进金句集、也可下载成精美金句卡 PNG。
// 锚点与题目全部由本节原文 + 实例盘事实确定性推导，不编造盘面。
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cssToken, cssTokenRgba } from "./theme";
import type { ApiResponse } from "./api";
import type { api } from "./api";

export type HallChart = ApiResponse<typeof api, "castChart">["chart"];
export interface LectureSection { heading: string; paragraphs: string[] }
export interface SavedQuote {
  id: string; lessonId: string; lessonLabel: string;
  heading: string; quote: string; at: number;
}

const PALACE_NAMES = ["命宫", "兄弟宫", "夫妻宫", "子女宫", "财帛宫", "疾厄宫",
  "迁移宫", "仆役宫", "官禄宫", "田宅宫", "福德宫", "父母宫"];
const STAR_NAMES = ["紫微", "天机", "太阳", "武曲", "天同", "廉贞", "天府", "太阴",
  "贪狼", "巨门", "天相", "天梁", "七杀", "破军",
  "左辅", "右弼", "文昌", "文曲", "天魁", "天钺", "禄存", "天马",
  "擎羊", "陀罗", "火星", "铃星", "地空", "地劫"];
const MUTAGENS = ["化禄", "化权", "化科", "化忌"];
const MUTAGEN_COLOR: Record<string, string> = {
  "化禄": "var(--lu)", "化权": "var(--quan)", "化科": "var(--ke-bright)", "化忌": "var(--ji)",
};
// 盘面 4×4 位置（地支 → 行列），与 InstanceGrid 同一布局
const BRANCH_POS: Record<string, [number, number]> = {
  "巳": [0, 0], "午": [0, 1], "未": [0, 2], "申": [0, 3],
  "辰": [1, 0], "酉": [1, 3],
  "卯": [2, 0], "戌": [2, 3],
  "寅": [3, 0], "丑": [3, 1], "子": [3, 2], "亥": [3, 3],
};
const PALACE_THEME: Record<string, string> = {
  "命宫": "自身格局", "兄弟宫": "手足合伙", "夫妻宫": "感情婚姻", "子女宫": "子女缘分",
  "财帛宫": "财运现金流", "疾厄宫": "健康体质", "迁移宫": "外出发展", "仆役宫": "人际团队",
  "官禄宫": "事业成就", "田宅宫": "家宅资产", "福德宫": "精神享受", "父母宫": "长辈文书",
};
const GRID_BRANCHES = ["巳", "午", "未", "申", "辰", "酉", "卯", "戌", "寅", "丑", "子", "亥"];

/* ---------- 金句与要点：从正文确定性提炼，不改原文 ---------- */
const splitSentences = (text: string): string[] =>
  (text.match(/[^。！？；]+[。！？；]?/g) ?? [])
    .map((x) => x.trim()).filter((x) => x.length >= 8);
export const pickQuote = (sec: LectureSection): string => {
  const all = sec.paragraphs.flatMap(splitSentences)
    .filter((x) => x.length >= 12 && x.length <= 64);
  let best = all[0] ?? sec.heading; let bestScore = -1;
  for (const sent of all) {
    let score = 0;
    if (/「[^」]{2,14}」/.test(sent)) score += 3;
    if (/不是.{1,20}(而是|是)/.test(sent)) score += 4;
    if (sent.includes("——")) score += 2;
    if (/(关键|本质|记住|决定|先.{1,12}再|不要|不能|才算|正是)/.test(sent)) score += 2;
    if (sent.length >= 18 && sent.length <= 46) score += 2;
    if (/^(比如|例如|反过来|同样|事实上|注意|第一|第二|第三|第四)/.test(sent)) score -= 3;
    if (sent.includes("比如") || sent.includes("例如")) score -= 4;
    if ((sent.match(/、/g) ?? []).length >= 3) score -= 2;
    if (sent.endsWith("？")) score -= 5;
    if (score > bestScore) { bestScore = score; best = sent; }
  }
  return best.replace(/[。；]$/, "");
};
const pickPoints = (sec: LectureSection, quote: string): string[] => {
  const pts: string[] = [];
  for (const para of sec.paragraphs) {
    const first = splitSentences(para)[0];
    if (!first || quote.startsWith(first.replace(/[。；]$/, "").slice(0, 12))) continue;
    let t = first.replace(/[。；]$/, "");
    if (t.length > 58) {
      const cut = t.slice(0, 58);
      const at = Math.max(cut.lastIndexOf("，"), cut.lastIndexOf("、"), cut.lastIndexOf("："));
      t = (at > 24 ? cut.slice(0, at) : cut) + "…";
    }
    if (!pts.includes(t)) pts.push(t);
    if (pts.length >= 3) break;
  }
  return pts;
};

/* ---------- 本节锚点：右文概念 ↔ 左盘落点，一一对应 ----------
   每节从正文提取真正讲到的概念（宫位 / 身宫 / 五行局 / 星曜 / 四化 /
   三方四正），映射到实例盘的真实落点，生成带编号的对盘事实：
   右侧「对着左盘看」逐行列出，左盘同编号徽章 + 连线标注，
   正文里的金色词可点、点哪左盘亮哪。只出现一次的顺带提及
   （如假设例子里的「化忌入官禄」）不建锚，避免箭头与正文对不上。 */
export interface Anchor {
  id: string;
  kind: "palace" | "body" | "bureau" | "star" | "mutagen" | "trine";
  terms: string[];          // 正文里可点定位的词
  label: string;            // 右侧行标题，如「身宫→财帛宫」
  fact: string;             // 实例盘事实，如「（庚辰）天同坐守——后天着力点在财运」
  palace: string | null;    // 左盘落点宫位；null = 盘心（五行局）
  stars: string[];          // 落点宫内要发光的星曜
  mutagen?: string;
  trinePalaces?: string[];
}
type Cand = Anchor & { score: number; pos: number };
const BRANCH_ORDER = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
type HallPalace = HallChart["palaces"][number];
const palaceByName = (chart: HallChart, name: string) =>
  chart.palaces.find((p) => p.name === name);
function offsetPalace(chart: HallChart, name: string, offset: number): HallPalace | undefined {
  const p = palaceByName(chart, name);
  if (!p) return undefined;
  const branch = BRANCH_ORDER[(BRANCH_ORDER.indexOf(p.branch) + offset) % 12];
  return chart.palaces.find((x) => x.branch === branch);
}
const starText = (chart: HallChart, p: HallPalace): string => {
  if (!p.majorStars.length) {
    const opp = offsetPalace(chart, p.name, 6);
    const borrowed = opp?.majorStars.map((s) => s.name).join("、");
    return borrowed ? `无主星，借对宫${opp?.name}${borrowed}论` : "无主星";
  }
  return p.majorStars
    .map((s) => `${s.name}${s.mutagen ? `化${s.mutagen}` : ""}`).join("、") + "坐守";
};
const minorText = (p: HallPalace): string =>
  p.minorStars.length ? `，${p.minorStars.map((s) => s.name).join("、")}同宫` : "";

export function deriveAnchors(chart: HallChart | null, sec: LectureSection): Anchor[] {
  if (!chart) return [];
  const head = sec.heading;
  const first = sec.paragraphs[0] ?? "";
  const all = head + sec.paragraphs.join("");
  const count = (t: string) => all.split(t).length - 1;
  const posOf = (...terms: string[]) => {
    const hits = terms.map((t) => all.indexOf(t)).filter((i) => i >= 0);
    return hits.length ? Math.min(...hits) : 9999;
  };
  const weight = (terms: string[], c: number) =>
    (terms.some((t) => head.includes(t)) ? 10 : 0)
    + (terms.some((t) => first.includes(t)) ? 5 : 0)
    + Math.min(c, 6);
  const cands: Cand[] = [];
  const add = (c: Cand) => {
    const old = cands.findIndex((x) => x.id === c.id);
    if (old >= 0) { if (c.score > (cands[old]?.score ?? 0)) cands[old] = c; }
    else cands.push(c);
  };
  const decadalNote = (p: HallPalace) =>
    all.includes("大限") && p.decadal
      ? `，大限${p.decadal.range[0]}–${p.decadal.range[1]}岁行此宫` : "";

  // 宫位锚点：标题提及或正文出现≥2次（含简称与命财官等组合词）
  const combos: [string, string[]][] = [
    ["命财官", ["命宫", "财帛宫", "官禄宫"]], ["命迁", ["命宫", "迁移宫"]],
    ["财福", ["财帛宫", "福德宫"]], ["官夫", ["官禄宫", "夫妻宫"]],
    ["疾父", ["疾厄宫", "父母宫"]], ["田子", ["田宅宫", "子女宫"]],
    ["兄仆", ["兄弟宫", "仆役宫"]],
  ];
  const comboBoost = new Map<string, number>();
  for (const [word, names] of combos)
    if (all.includes(word)) names.forEach((n) => comboBoost.set(n, 6));
  for (const name of PALACE_NAMES) {
    const short = name.slice(0, 2);
    const terms = name === "命宫" || name === "迁移宫" ? [name] : [name, short];
    // 简称计数：「迁移」常作动词（重心迁移…），迁移宫只认全称与命迁组合
    const shortCount = name === "迁移宫"
      ? 0
      : Math.max(0, count(short) - count(name));
    const c = count(name) + (name === "命宫" ? 0 : shortCount);
    const boost = comboBoost.get(name) ?? 0;
    if (!head.includes(name) && c < 2 && !boost) continue;
    const p = palaceByName(chart, name);
    if (!p) continue;
    add({
      id: `palace:${name}`, kind: "palace", terms, label: name,
      fact: `（${p.stemBranch}）${starText(chart, p)}${minorText(p)}${decadalNote(p)}`,
      palace: name, stars: p.majorStars.map((s) => s.name),
      score: weight(terms, c) + boost, pos: posOf(...terms),
    });
  }

  // 身宫锚点：落点是身宫所在宫，事实直接引用实例盘
  const bodyPalace = chart.palaces.find((p) => p.isBodyPalace);
  if (bodyPalace && (head.includes("身宫") || count("身宫") >= 2 || all.includes("命身"))) {
    add({
      id: "body", kind: "body", terms: ["身宫", "命身"],
      label: bodyPalace.name === "命宫" ? "身宫（与命宫同宫）" : `身宫→${bodyPalace.name}`,
      fact: `（${bodyPalace.stemBranch}）${starText(chart, bodyPalace)}${minorText(bodyPalace)}`
        + `——后天着力点在${PALACE_THEME[bodyPalace.name] ?? bodyPalace.name}`,
      palace: bodyPalace.name, stars: bodyPalace.majorStars.map((s) => s.name),
      score: weight(["身宫", "命身"], count("身宫")) + 4, pos: posOf("身宫", "命身"),
    });
  }

  // 五行局锚点：落点盘心，事实含起运与命身局骨架归类
  const bureauTerms = ["五行局", chart.fiveElementsClass, "起运"];
  if (bureauTerms.some((t) => head.includes(t) || first.includes(t))
    || count("五行局") >= 2 || count("起运") >= 2) {
    const ming = palaceByName(chart, "命宫");
    const bureauAge: Record<string, number> = {
      "水二局": 2, "木三局": 3, "金四局": 4, "土五局": 5, "火六局": 6 };
    const startAge = bureauAge[chart.fiveElementsClass] ?? null;
    const early = chart.fiveElementsClass === "水二局" || chart.fiveElementsClass === "木三局";
    const late = chart.fiveElementsClass === "土五局" || chart.fiveElementsClass === "火六局";
    const samePalace = bodyPalace?.name === "命宫";
    const skeleton = early || late
      ? `；命身${samePalace ? "同宫" : "异宫"}＋${early ? "早" : "晚"}起运——${
        samePalace && early ? "主轴集中、启动早" : samePalace ? "主轴集中、启动晚"
        : early ? "早年按命宫闯，中年重心迁向身宫" : "启动晚且重心再迁移，后半程是主战场"}`
      : "";
    add({
      id: "bureau", kind: "bureau", terms: bureauTerms, label: "五行局",
      fact: `${chart.fiveElementsClass}，由命宫${ming?.stemBranch ?? ""}纳音定`
        + `${startAge ? `，${startAge}岁起运、每十年一步大限` : ""}${skeleton}`,
      palace: null, stars: [],
      score: weight(bureauTerms, count("五行局")) + 4, pos: posOf(...bureauTerms),
    });
  }

  // 命主 / 身主锚点
  for (const [term, star] of [["命主", chart.soulStar], ["身主", chart.bodyStar]] as const) {
    if (!all.includes(term) || !star) continue;
    const p = chart.palaces.find((x) =>
      [...x.majorStars, ...x.minorStars].some((s) => s.name === star));
    if (!p) continue;
    add({
      id: `soul:${term}`, kind: "star", terms: [term], label: `${term}星·${star}`,
      fact: `在${p.name}（${p.stemBranch}）——${term === "命主" ? "先天性子的补充色" : "后天着力的补充色"}`,
      palace: p.name, stars: [star],
      score: weight([term], count(term)) + 2, pos: posOf(term),
    });
  }

  // 星曜锚点：标题提及或出现≥2次，落点为该星在实例盘的宫位
  for (const star of STAR_NAMES) {
    const c = count(star);
    if (!head.includes(star) && c < 2) continue;
    if (cands.some((x) => x.kind === "star" && x.stars.includes(star))) continue;
    const p = chart.palaces.find((x) =>
      [...x.majorStars, ...x.minorStars].some((s) => s.name === star)
      || x.adjectiveStars.includes(star));
    if (!p) continue;
    const self = [...p.majorStars, ...p.minorStars].find((s) => s.name === star);
    const mates = p.majorStars.map((s) => s.name).filter((n) => n !== star);
    add({
      id: `star:${star}`, kind: "star", terms: [star], label: star,
      fact: `在${p.name}（${p.stemBranch}）${self?.brightness ? `·${self.brightness}` : ""}`
        + `${self?.mutagen ? `·化${self.mutagen}` : ""}`
        + `${mates.length ? `，与${mates.join("、")}同宫` : ""}`,
      palace: p.name, stars: [star],
      score: weight([star], c) - 1, pos: posOf(star),
    });
  }

  // 四化锚点：具体化X出现≥2次或进标题；通讲四化（标题含四化）才四化齐出
  let muts = MUTAGENS.filter((m) => head.includes(m) || count(m) >= 2);
  if (all.includes("禄忌") && (count("禄忌") >= 2 || head.includes("禄忌")))
    muts = [...new Set([...muts, "化禄", "化忌"])];
  if (head.includes("权科"))
    muts = [...new Set([...muts, "化权", "化科"])];
  if (!muts.length && (head.includes("四化") || count("四化") >= 4)) muts = [...MUTAGENS];
  for (const mut of muts) {
    const s = chart.sihua.find((x) => x.mutagen === mut);
    if (!s) continue;
    const opp = offsetPalace(chart, s.palace, 6);
    add({
      id: `mut:${mut}`, kind: "mutagen", terms: [mut], label: mut,
      fact: `生年${s.star}${mut}入${s.palace}，冲照${opp?.name ?? "对宫"}`
        + `${opp ? `（主${PALACE_THEME[opp.name] ?? ""}）` : ""}`,
      palace: s.palace, stars: [s.star], mutagen: mut,
      score: weight([mut], count(mut)) + 5, pos: posOf(mut, "四化"),
    });
  }

  // 三方四正锚点：以正文主讲宫（或命宫）为本宫，列四宫实例事实
  const trineTerms = ["三方四正", "三合会照", "四宫会照", "三方会照"];
  if (trineTerms.some((t) => head.includes(t))
    || /夹宫|借宫|冲照|会照/.test(head)
    || count("三方四正") >= 2) {
    const base = PALACE_NAMES.find((n) => head.includes(n))
      ?? (all.includes("命宫") ? "命宫" : "命宫");
    const group = [0, 4, 8, 6]
      .map((off) => offsetPalace(chart, base, off))
      .filter((p): p is HallPalace => !!p);
    add({
      id: "trine", kind: "trine", terms: trineTerms, label: `${base}三方四正`,
      fact: group.map((p) =>
        `${p.name}·${p.majorStars.map((s) => s.name).join("") || "无主星借对宫"}`).join("；"),
      palace: base, stars: [], trinePalaces: group.map((p) => p.name),
      score: weight(trineTerms, count("三方四正")) + 5, pos: posOf(...trineTerms),
    });
  }

  // 去重：三方四正已含四宫事实，组内单宫锚点退让；身宫落点宫的单宫锚点同理
  const trine = cands.find((c) => c.kind === "trine");
  const body = cands.find((c) => c.kind === "body");
  const filtered = cands.filter((c) => {
    if (c.kind !== "palace") return true;
    if (trine && c.palace === trine.palace) return false;
    if (trine?.trinePalaces?.includes(c.palace ?? "") && !head.includes(c.palace ?? ""))
      return false;
    if (body && c.palace === body.palace && !head.includes(c.palace ?? ""))
      return false;
    return true;
  });

  if (!filtered.length) {
    const ming = palaceByName(chart, "命宫");
    if (ming) filtered.push({
      id: "palace:命宫", kind: "palace", terms: ["命宫"], label: "命宫",
      fact: `（${ming.stemBranch}）${starText(chart, ming)}${minorText(ming)}——实例盘原点`,
      palace: "命宫", stars: ming.majorStars.map((s) => s.name), score: 1, pos: 9999,
    });
  }
  // 按权重取至多 5 个，再按正文出现次序编号（命→身→局的阅读顺序）
  return filtered
    .sort((a, b) => b.score - a.score).slice(0, 5)
    .sort((a, b) => a.pos - b.pos)
    .map((c) => ({
      id: c.id, kind: c.kind, terms: c.terms, label: c.label, fact: c.fact,
      palace: c.palace, stars: c.stars, mutagen: c.mutagen,
      trinePalaces: c.trinePalaces,
    }));
}

/* ---------- 本节焦点（你来断与盘面高亮共用，由锚点推导） ---------- */
interface SectionFocus {
  primary: string[];      // 本节主讲宫位
  starPalaces: string[];  // 本节提到星曜所在的宫
  mutagens: string[];     // 本节四化锚点（画飞箭头）
  trine: boolean;         // 三方四正锚点 → 光网
  trinePalaces: string[];
}
function focusFromAnchors(anchors: Anchor[]): SectionFocus {
  const primary = [...new Set(anchors
    .filter((a) => a.kind === "palace" || a.kind === "body" || a.kind === "trine")
    .map((a) => a.palace).filter((p): p is string => !!p))];
  const trineAnchor = anchors.find((a) => a.kind === "trine");
  return {
    primary: primary.length ? primary : ["命宫"],
    starPalaces: [...new Set(anchors.filter((a) => a.kind === "star")
      .map((a) => a.palace).filter((p): p is string => !!p))],
    mutagens: anchors.filter((a) => a.kind === "mutagen")
      .map((a) => a.mutagen).filter((m): m is string => !!m),
    trine: !!trineAnchor,
    trinePalaces: trineAnchor?.trinePalaces ?? [],
  };
}

/* ---------- 你来断：按本节内容生成一道互动题 ---------- */
type Judge =
  | { kind: "palace"; target: string; prompt: string; explain: string }
  | { kind: "choice"; prompt: string; options: string[]; answer: string; explain: string };
function deriveJudge(chart: HallChart, sec: LectureSection,
  focus: SectionFocus, quote: string, idx: number): Judge {
  const palaceOf = (name: string) => chart.palaces.find((p) => p.name === name);
  const starsOf = (name: string) =>
    palaceOf(name)?.majorStars.map((s) => s.name).join("、") || "无主星（借对宫论）";
  const mentioned = focus.primary.find((p) => p !== "命宫"
    && (sec.heading.includes(p) || (sec.paragraphs[0] ?? "").includes(p)));
  if (mentioned) {
    return {
      kind: "palace", target: mentioned,
      prompt: `本节讲到主「${PALACE_THEME[mentioned] ?? mentioned}」的宫位——盘面宫名已遮住，凭位置与主星点出它。`,
      explain: `${mentioned}主星：${starsOf(mentioned)}。记住这句：${quote}。`,
    };
  }
  const mut = focus.mutagens[idx % Math.max(1, focus.mutagens.length)];
  const sihua = mut ? chart.sihua.find((s) => s.mutagen === mut) : undefined;
  if (mut && sihua) {
    const others = PALACE_NAMES.filter((p) => p !== sihua.palace)
      .filter((_, i) => (i + idx) % 4 === 0).slice(0, 3);
    const options = [...others, sihua.palace]
      .sort((a, b) => PALACE_NAMES.indexOf(a) - PALACE_NAMES.indexOf(b));
    return {
      kind: "choice",
      prompt: `你来断：这张实例盘的生年${mut}（${sihua.star}${mut}）落在哪一宫？`,
      options, answer: sihua.palace,
      explain: `${sihua.star}${mut}入${sihua.palace}，${sihua.palace}主星：${starsOf(sihua.palace)}。${quote}。`,
    };
  }
  const target = focus.primary[0] ?? "命宫";
  const answer = starsOf(target);
  const others = chart.palaces.map((p) => p.name).filter((p) => p !== target)
    .map(starsOf).filter((s, i, arr) => s !== answer && arr.indexOf(s) === i).slice(0, 3);
  const options = [...others, answer]
    .sort((a, b) => (a.length + a.charCodeAt(0)) - (b.length + b.charCodeAt(0)));
  return {
    kind: "choice",
    prompt: `你来断：实例盘${target}的主星是谁？先在盘上找，再选。`,
    options, answer,
    explain: `${target}主星：${answer}。${quote}。`,
  };
}
function relationHint(chart: HallChart, target: string, picked: string): string {
  const t = chart.palaces.find((p) => p.name === target);
  const p = chart.palaces.find((x) => x.name === picked);
  if (!t || !p) return "再想想，换一格试试。";
  const order = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  const diff = (order.indexOf(t.branch) - order.indexOf(p.branch) + 12) % 12;
  if (diff === 6) return `你点的是${picked}——${target}正好在它的对宫，隔盘相对那一格。`;
  if (diff === 4 || diff === 8) return `你点的是${picked}——${target}与它成三合，沿三合位再找。`;
  if (diff === 1 || diff === 11) return `很接近：${target}就在${picked}隔壁一格。`;
  return `你点的是${picked}（主星${p.majorStars.map((s) => s.name).join("、") || "无"}），${target}不在这里，再找找。`;
}

/* ---------- 金句卡 PNG 下载 ---------- */
export function downloadQuoteCard(q: { quote: string; heading: string; lessonLabel: string }) {
  const W = 1080, H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const bg = ctx.createLinearGradient(0, 0, W * 0.3, H);
  bg.addColorStop(0, cssToken("--surface-2", "#2d2417"));
  bg.addColorStop(0.55, cssToken("--deep", "#191309"));
  bg.addColorStop(1, cssToken("--bg", "#05070d"));
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.88, -80, 40, W * 0.88, -80, 640);
  glow.addColorStop(0, cssTokenRgba("--gold", 0.28, "214,188,138")); glow.addColorStop(1, cssTokenRgba("--gold", 0, "214,188,138"));
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = cssTokenRgba("--gold", 0.75, "214,188,138"); ctx.lineWidth = 3;
  ctx.strokeRect(44, 44, W - 88, H - 88);
  ctx.strokeStyle = cssTokenRgba("--gold", 0.28, "214,188,138"); ctx.lineWidth = 1.5;
  ctx.strokeRect(64, 64, W - 128, H - 128);
  const serif = `"Noto Serif SC","Songti SC","SimSun",serif`;
  ctx.textAlign = "center";
  ctx.fillStyle = cssToken("--gold", "#d6bc8a");
  ctx.font = `700 40px ${serif}`;
  ctx.fillText("观 星 阁 · 师 承 讲 堂", W / 2, 190);
  ctx.font = `500 34px ${serif}`; ctx.fillStyle = cssToken("--dim", "#b8b2a4");
  ctx.fillText(q.lessonLabel, W / 2, 258);
  // 菱形分隔
  ctx.save(); ctx.translate(W / 2, 318); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = cssToken("--gold", "#d6bc8a"); ctx.fillRect(-9, -9, 18, 18); ctx.restore();
  ctx.strokeStyle = cssTokenRgba("--gold", 0.5, "214,188,138"); ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(190, 318); ctx.lineTo(W / 2 - 44, 318);
  ctx.moveTo(W / 2 + 44, 318); ctx.lineTo(W - 190, 318); ctx.stroke();
  ctx.fillStyle = cssToken("--text", "#f3ecdc");
  ctx.font = `900 52px ${serif}`;
  ctx.fillText(q.heading, W / 2, 432);
  // 金句逐字换行
  ctx.font = `700 58px ${serif}`; ctx.fillStyle = cssToken("--gold-bright", "#f2e3bb");
  const maxW = W - 260; const lines: string[] = []; let line = "";
  for (const ch of q.quote) {
    if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; }
    else line += ch;
  }
  if (line) lines.push(line);
  const startY = 600 + Math.max(0, (4 - lines.length)) * 46;
  lines.forEach((l, i) => ctx.fillText(l, W / 2, startY + i * 92));
  ctx.font = `500 30px ${serif}`; ctx.fillStyle = cssToken("--dim", "#b8b2a4");
  ctx.fillText("排盘靠规则 · 断语靠出处 · 解读靠推理", W / 2, H - 170);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `观星阁金句卡-${q.heading}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, "image/png");
}

/* ---------- 讲堂命盘：编号徽章 + 概念连线 + 四化飞箭头 + 三方光网 ----------
   徽章编号与右侧「对着左盘看」逐行对应；非本节宫位压暗，
   点右侧一行 / 正文金色词时，落点宫放大发光、其余再压暗。 */
function HallChartView({ chart, focus, anchors, activeAnchorId, onAnchorFocus,
  sectionKey, pickTarget, wrongPick, onPick,
  maskNames = false, maskMutagenBadges = false, hideArrows = false }: {
  chart: HallChart; focus: SectionFocus; anchors: Anchor[];
  activeAnchorId: string | null;
  onAnchorFocus: (id: string | null) => void;
  sectionKey: string;
  pickTarget: string | null; wrongPick: string | null;
  onPick: (palace: string) => void;
  /** 你来断作答中：遮宫名 / 遮四化徽章 / 藏箭头，避免直接泄露答案 */
  maskNames?: boolean; maskMutagenBadges?: boolean; hideArrows?: boolean;
}) {
  const byBranch = new Map(chart.palaces.map((p) => [p.branch, p]));
  const centerOf = (name: string | null): [number, number] => {
    if (!name) return [200, 200];
    const p = chart.palaces.find((x) => x.name === name);
    const pos = p ? BRANCH_POS[p.branch] : undefined;
    return pos ? [pos[1] * 100 + 50, pos[0] * 100 + 50] : [200, 200];
  };
  const active = anchors.find((a) => a.id === activeAnchorId) ?? null;
  const anchorsIn = (palace: string) =>
    anchors.map((a, i) => ({ a, n: i + 1 })).filter(({ a }) => a.palace === palace);
  const bureauAnchor = anchors.find((a) => a.kind === "bureau");
  const bureauIdx = bureauAnchor ? anchors.indexOf(bureauAnchor) + 1 : 0;
  const trinePts = focus.trine && !hideArrows
    ? focus.trinePalaces.map((n) => centerOf(n)) : [];
  // 概念连线：以第一个锚点为枢纽连向其余锚点（命宫→身宫、命宫→盘心五行局…），
  // 四化锚点改走盘心飞箭头；三方四正组内宫位由光网覆盖，不再逐条连线。
  const hub = anchors[0];
  const links = hideArrows || !hub ? [] : anchors.slice(1).flatMap((a, i) => {
    if (a.kind === "mutagen") return [];
    if (a.kind === "trine") return [];
    const from = centerOf(hub.palace);
    const to = centerOf(a.palace);
    if (from[0] === to[0] && from[1] === to[1]) return [];
    return [{ a, n: i + 2, from, to }];
  });
  const arrows = hideArrows ? [] : anchors
    .filter((a) => a.kind === "mutagen" && a.mutagen)
    .map((a) => ({
      a, n: anchors.indexOf(a) + 1, mut: a.mutagen as string,
      to: centerOf(a.palace),
    }));
  const badge = (n: number, isActive: boolean) => (
    <span key={n} aria-hidden
      className={`flex h-[18px] w-[18px] items-center justify-center rounded-full text-[11px] font-black shadow ${
        isActive ? "bg-[var(--gold-bright)] text-[var(--on-accent)] ring-2 ring-[var(--gold)]"
          : "bg-[var(--gold)] text-[var(--on-accent)]"}`}>
      {n}
    </span>
  );
  const tagOf = (a: Anchor): string | null =>
    a.kind === "body" ? "身宫在此"
      : a.kind === "mutagen" ? `${a.mutagen}落点`
        : a.kind === "star" ? `${a.stars[0] ?? ""}在此`
          : a.kind === "trine" ? "三方四正本宫" : null;

  return (
    <div className="relative">
      <div className="grid grid-cols-4 grid-rows-4 gap-1" role="group"
        aria-label={`讲堂命盘，本节对盘：${anchors.map((a, i) => `${i + 1} ${a.label}`).join("，") || focus.primary.join("、")}`}>
        {GRID_BRANCHES.map((branch, i) => {
          const p = byBranch.get(branch);
          if (!p) return <div key={branch} />;
          const mine = anchorsIn(p.name);
          const isAnchored = mine.length > 0
            || (focus.trine && focus.trinePalaces.includes(p.name));
          const isActiveCell = !!active && active.palace === p.name;
          const isPrimary = focus.primary.includes(p.name);
          const isWrong = wrongPick === p.name;
          const dimmed = anchors.length > 0 && !isAnchored
            ? "opacity-55" : active && !isActiveCell && !isAnchored ? "opacity-45" : "";
          const cellCls = `relative flex h-full min-h-[68px] w-full flex-col rounded-lg border px-1.5 py-1.5 text-left transition-all duration-300 lg:min-h-[84px] ${dimmed} ${
            isWrong
              ? "border-[var(--vermillion)] bg-[var(--vermillion)]/20"
              : isActiveCell
                ? "palace-active z-[6] border-[var(--gold-bright)] bg-[var(--gold)]/28 shadow-[0_0_0_2px_var(--gold),0_0_26px_color-mix(in_srgb,var(--gold)_55%,transparent)]"
                : isAnchored
                  ? "border-[var(--gold)] bg-[var(--gold)]/16 shadow-[0_0_0_1px_color-mix(in_srgb,var(--gold)_70%,transparent),0_0_16px_color-mix(in_srgb,var(--gold)_30%,transparent)]"
                  : isPrimary
                    ? "border-[var(--gold)]/70 bg-[var(--gold)]/10"
                    : p.name === "命宫"
                      ? "border-[var(--gold)]/60 bg-[var(--bg)]"
                      : "border-[var(--border)] bg-[var(--bg)]/80"}`;
          const glowStars = new Set(mine.flatMap(({ a }) => a.stars));
          const tags = mine.map(({ a }) => tagOf(a)).filter((t): t is string => !!t);
          const inner = (
            <>
              {mine.length > 0 && (
                <span className="absolute -left-1.5 -top-1.5 z-[7] flex gap-0.5">
                  {mine.map(({ a, n }) => badge(n, a.id === activeAnchorId))}
                </span>
              )}
              <span className="flex items-baseline justify-between gap-1">
                <span className={`text-[11px] font-bold ${isAnchored || p.name === "命宫" ? "text-[var(--gold)]" : ""}`}>
                  {maskNames ? "？宫" : p.name}
                </span>
                <span className="text-[9px] text-[var(--dim)]">{p.stemBranch}</span>
              </span>
              {tags.length > 0 && !maskNames && (
                <span className="mt-0.5 text-[9px] font-bold leading-3 text-[var(--gold-bright)]">
                  {[...new Set(tags)].join(" · ")}
                </span>
              )}
              <span className="mt-0.5 text-[12px] font-bold leading-4">
                {p.majorStars.map((s) => (
                  <span key={s.name}
                    className={`mr-1 ${glowStars.has(s.name)
                      ? "rounded bg-[var(--gold)]/35 px-0.5 text-[var(--gold-bright)] shadow-[0_0_8px_color-mix(in_srgb,var(--gold)_60%,transparent)]" : ""}`}>
                    {s.name}
                    {s.mutagen && !maskMutagenBadges && (
                      <span className="ml-0.5 rounded-sm px-0.5 text-[9px] font-black text-[var(--on-accent)]"
                        style={{ background: MUTAGEN_COLOR[`化${s.mutagen}`] ?? "var(--gold)" }}>
                        {s.mutagen}
                      </span>
                    )}
                  </span>
                ))}
                {!p.majorStars.length && <span className="text-[var(--dim)]">—</span>}
              </span>
              <span className="text-[10px] leading-3.5 text-[var(--dim)]">
                {p.minorStars.map((s) => (
                  <span key={s.name}
                    className={glowStars.has(s.name)
                      ? "mr-1 rounded bg-[var(--gold)]/35 px-0.5 font-bold text-[var(--gold-bright)]" : "mr-1"}>
                    {s.name}
                  </span>
                )).slice(0, 4)}
                {p.isBodyPalace ? "· 身宫" : ""}
              </span>
            </>
          );
          const cell = (
            <button key={`${branch}-${sectionKey}-${isActiveCell ? activeAnchorId : ""}`}
              type="button" className={cellCls}
              onClick={() => onPick(p.name)}
              aria-label={maskNames ? `${p.stemBranch}宫位，主星${p.majorStars.map((s) => s.name).join("、") || "无"}，点选作答` : `${p.name}，主星${p.majorStars.map((s) => s.name).join("、") || "无"}${mine.length ? `，本节对盘第${mine.map(({ n }) => n).join("、")}号：${mine.map(({ a }) => a.label).join("、")}` : ""}${pickTarget ? "，点选作答" : ""}`}>
              {inner}
            </button>
          );
          if (i !== 5) return cell;
          const centerActive = !!active && active.palace === null;
          const centerCls = `relative col-span-2 row-span-2 flex flex-col items-center justify-center rounded-lg border px-2 py-2 text-center transition-all duration-300 ${
            centerActive
              ? "palace-active z-[6] border-[var(--gold-bright)] bg-[var(--gold)]/25 shadow-[0_0_0_2px_var(--gold),0_0_26px_color-mix(in_srgb,var(--gold)_55%,transparent)]"
              : bureauAnchor
                ? "border-[var(--gold)] bg-[var(--gold)]/14 shadow-[0_0_0_1px_color-mix(in_srgb,var(--gold)_70%,transparent)]"
                : "border-[var(--gold)]/50 bg-[var(--surface-2)]"}`;
          const centerInner = (
            <>
              {bureauAnchor && (
                <span className="absolute -left-1.5 -top-1.5 z-[7]">
                  {badge(bureauIdx, centerActive)}
                </span>
              )}
              <p className="font-ziwei-serif text-sm font-black text-[var(--gold)]">
                {chart.fiveElementsClass}
                {bureauAnchor && <span className="ml-1 text-[10px]">五行局</span>}
              </p>
              <p className="mt-0.5 text-[11px] leading-4 text-[var(--dim)]">
                命主{chart.soulStar} · 身主{chart.bodyStar}<br />{chart.zodiac}／{chart.sign}
              </p>
              <p className="mt-1 hidden text-[10px] leading-4 text-[var(--dim)] lg:block">
                生年四化：{chart.sihua.map((s) => (
                  <span key={s.mutagen}
                    className={anchors.some((a) => a.mutagen === s.mutagen)
                      ? "font-black text-[var(--gold-bright)]" : ""}>
                    {s.star}{s.mutagen}{" "}
                  </span>
                ))}
              </p>
            </>
          );
          return (
            <Fragment key="center">
              {bureauAnchor ? (
                <button type="button" className={centerCls}
                  aria-pressed={centerActive}
                  aria-label={`盘心五行局，${chart.fiveElementsClass}，本节对盘第${bureauIdx}号，点选定位`}
                  onClick={() => onAnchorFocus(centerActive ? null : bureauAnchor.id)}>
                  {centerInner}
                </button>
              ) : (
                <div className={centerCls}>{centerInner}</div>
              )}
              {cell}
            </Fragment>
          );
        })}
      </div>
      {/* 连线 / 箭头 / 光网层：每条线带编号+概念名，与右侧逐行对应 */}
      {(links.length > 0 || arrows.length > 0 || trinePts.length === 4) && (
        <svg className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
          viewBox="0 0 400 400" preserveAspectRatio="none" aria-hidden>
          <defs>
            {MUTAGENS.map((m) => (
              <marker key={m} id={`hall-arrow-${m}`} viewBox="0 0 10 10" refX="8" refY="5"
                markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill={MUTAGEN_COLOR[m]} />
              </marker>
            ))}
          </defs>
          {trinePts.length === 4 && (
            <polygon className="trine-net"
              points={trinePts.map(([x, y]) => `${x},${y}`).join(" ")}
              fill="color-mix(in srgb, var(--gold) 5%, transparent)" stroke="color-mix(in srgb, var(--gold) 65%, transparent)"
              strokeWidth="1.6" strokeDasharray="5 4" />
          )}
          {links.map(({ a, n, from, to }) => {
            const [x1, y1] = from; const [x2, y2] = to;
            const mx = (x1 + x2) / 2 + (y2 - y1) * 0.12;
            const my = (y1 + y2) / 2 - (x2 - x1) * 0.12;
            const isActive = !active || active.id === a.id || active.id === hub?.id;
            return (
              <g key={a.id} opacity={isActive ? 1 : 0.25}>
                <path d={`M${x1},${y1} Q${mx},${my} ${x2},${y2}`} fill="none"
                  stroke="var(--gold)" strokeWidth={active?.id === a.id ? 3.2 : 2.2}
                  strokeDasharray="6 5" strokeLinecap="round" className="flow-line" />
                <text x={mx} y={my - 4} textAnchor="middle" fontSize="12" fontWeight="700"
                  fill="var(--gold-bright)" stroke="var(--bg)" strokeWidth="3.5" paintOrder="stroke">
                  {n} {a.terms[0]}
                </text>
              </g>
            );
          })}
          {arrows.map(({ a, n, mut, to }) => {
            const [x2, y2] = to;
            const mx = (200 + x2) / 2 + (y2 - 200) * 0.14;
            const my = (200 + y2) / 2 - (x2 - 200) * 0.14;
            const dx = x2 - mx, dy = y2 - my;
            const len = Math.hypot(dx, dy) || 1;
            const ex = x2 - (dx / len) * 30, ey = y2 - (dy / len) * 30;
            const isActive = !active || active.id === a.id;
            return (
              <g key={a.id} opacity={isActive ? 1 : 0.25}>
                <path d={`M200,200 Q${mx},${my} ${ex},${ey}`} fill="none"
                  stroke={MUTAGEN_COLOR[mut]} strokeWidth={active?.id === a.id ? 3.4 : 2.6}
                  strokeDasharray="7 5" strokeLinecap="round" className="flow-line"
                  markerEnd={`url(#hall-arrow-${mut})`} />
                <text x={mx} y={my - 4} textAnchor="middle" fontSize="12" fontWeight="700"
                  fill={MUTAGEN_COLOR[mut]} stroke="var(--bg)" strokeWidth="3.5" paintOrder="stroke">
                  {n} {mut}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

/* ---------- 沉浸式讲堂主体 ---------- */
export function LectureHall({ lessonId, lessonLabel, sections, chart, instanceName,
  hallDone, savedQuotes, onHallDone, onToggleQuote }: {
  lessonId: string;
  lessonLabel: string;
  sections: LectureSection[];
  chart: HallChart | null;
  instanceName: string;
  hallDone: string[];
  savedQuotes: SavedQuote[];
  onHallDone: (key: string) => void;
  onToggleQuote: (q: SavedQuote) => void;
}) {
  const total = sections.length;
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [open, setOpen] = useState(false);
  const [visited, setVisited] = useState<ReadonlySet<number>>(() => new Set([0]));
  const [chartCollapsed, setChartCollapsed] = useState(false);
  const [selectedPalace, setSelectedPalace] = useState<string | null>(null);
  const [activeAnchorId, setActiveAnchorId] = useState<string | null>(null);
  const [judgeState, setJudgeState] = useState<Record<number,
    { status: "wrong" | "done" | "revealed"; picked: string; hint: string }>>({});
  const [downloaded, setDownloaded] = useState(false);
  const [judgeStarted, setJudgeStarted] = useState<Record<number, boolean>>({});
  const chartRef = useRef<HTMLDivElement>(null);

  const sec = sections[Math.min(idx, total - 1)];
  const anchors = useMemo(
    () => (sec ? deriveAnchors(chart, sec) : []), [chart, sec]);
  const focus = useMemo(() => focusFromAnchors(anchors), [anchors]);
  const activeAnchor = anchors.find((a) => a.id === activeAnchorId) ?? null;
  const quote = sec ? pickQuote(sec) : "";
  const points = sec ? pickPoints(sec, quote) : [];
  const judge = chart && sec && focus
    ? deriveJudge(chart, sec, focus, quote, idx) : null;
  const js = judgeState[idx];
  const started = !!judgeStarted[idx];
  const judgeDone = js?.status === "done" || hallDone.includes(`${lessonId}:${idx}`);
  const quoteId = `${lessonId}:${idx}`;
  const quoteSaved = savedQuotes.some((q) => q.id === quoteId);
  const chars = sections.reduce((n, s) =>
    n + s.heading.length + s.paragraphs.join("").length, 0);

  /* ---------- 语音讲堂：逐句朗读本节，字幕同步，讲到概念盘面同步高亮 ----------
     朗读文本是运行时取回的教本正文 + 本节对盘事实，用设备语音合成逐句读；
     每句先找命中的锚点词，命中即把左盘定位到该锚点（与点金色词同一机制）。 */
  const [voiceStatus, setVoiceStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [voiceLine, setVoiceLine] = useState(-1);
  const [voiceRate, setVoiceRate] = useState(1);
  const [voiceAutoNext, setVoiceAutoNext] = useState(true);
  const [voiceError, setVoiceError] = useState("");
  const voiceToken = useRef(0);
  const voicePendingAuto = useRef(false);
  const voiceRateRef = useRef(1);
  voiceRateRef.current = voiceRate;
  const voiceAutoRef = useRef(true);
  voiceAutoRef.current = voiceAutoNext;
  const voiceSupported = typeof window !== "undefined" && "speechSynthesis" in window;
  const script = useMemo(() => {
    if (!sec) return [] as { text: string; anchorId: string | null }[];
    const anchorOf = (text: string) =>
      anchors.find((a) => a.terms.some((t) => text.includes(t)))?.id ?? null;
    const lines: { text: string; anchorId: string | null }[] = [
      { text: `第${idx + 1}节，${sec.heading}。`, anchorId: anchorOf(sec.heading) },
    ];
    if (anchors.length) {
      lines.push({
        text: `先对着盘看：${anchors.map((a, i) => `第${i + 1}号，${a.label}，${a.fact}`).join("；")}。`,
        anchorId: anchors[0]?.id ?? null,
      });
    }
    for (const para of sec.paragraphs)
      for (const sent of splitSentences(para))
        if (sent.length >= 4) lines.push({ text: sent, anchorId: anchorOf(sent) });
    return lines;
  }, [sec, anchors, idx]);
  const scriptRef = useRef(script);
  scriptRef.current = script;

  const stopVoice = () => {
    voiceToken.current += 1;
    voicePendingAuto.current = false;
    if (voiceSupported) window.speechSynthesis.cancel();
    setVoiceStatus("idle");
    setVoiceLine(-1);
  };
  const speakFrom = (start: number) => {
    if (!voiceSupported) {
      setVoiceError("当前浏览器不支持语音合成，换 Chrome / Safari 或看字幕跟读。");
      return;
    }
    const lines = scriptRef.current;
    if (!lines.length) return;
    const token = ++voiceToken.current;
    window.speechSynthesis.cancel();
    setVoiceError("");
    setVoiceStatus("playing");
    setOpen(true);
    const voices = window.speechSynthesis.getVoices();
    const zh = voices.find((v) => /zh[-_]CN/i.test(v.lang))
      ?? voices.find((v) => /^zh/i.test(v.lang));
    const speakLine = (i: number) => {
      if (voiceToken.current !== token) return;
      const line = lines[i];
      if (!line) {
        setVoiceStatus("idle");
        setVoiceLine(-1);
        if (voiceAutoRef.current && idx < total - 1) {
          voicePendingAuto.current = true;
          goRef.current(idx + 1);
        }
        return;
      }
      setVoiceLine(i);
      if (line.anchorId) { setActiveAnchorId(line.anchorId); setChartCollapsed(false); }
      const u = new SpeechSynthesisUtterance(line.text);
      u.lang = "zh-CN";
      if (zh) u.voice = zh;
      u.rate = voiceRateRef.current;
      u.onend = () => speakLine(i + 1);
      u.onerror = (e) => {
        if (voiceToken.current !== token) return;
        if (e.error === "canceled" || e.error === "interrupted") return;
        speakLine(i + 1);
      };
      window.speechSynthesis.speak(u);
    };
    // cancel 后立刻 speak 在部分浏览器会被吞，延一拍
    setTimeout(() => speakLine(Math.max(0, Math.min(start, lines.length - 1))), 60);
  };
  const goRef = useRef<(n: number) => void>(() => {});
  // 连播：翻到下一节后自动开讲；手动翻节则停讲（go 内处理）
  useEffect(() => {
    if (voicePendingAuto.current) {
      voicePendingAuto.current = false;
      const t = setTimeout(() => speakFrom(0), 350);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);
  // Chrome 长语音约 15 秒自动暂停的保活
  useEffect(() => {
    if (voiceStatus !== "playing" || !voiceSupported) return;
    const t = setInterval(() => {
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused)
        window.speechSynthesis.resume();
    }, 8000);
    return () => clearInterval(t);
  }, [voiceStatus, voiceSupported]);
  useEffect(() => () => {
    voiceToken.current += 1;
    if (typeof window !== "undefined" && "speechSynthesis" in window)
      window.speechSynthesis.cancel();
  }, []);

  if (!sec) return null;

  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(total - 1, next));
    if (clamped === idx) return;
    if (!voicePendingAuto.current && voiceStatus !== "idle") stopVoice();
    setDir(clamped > idx ? 1 : -1);
    setIdx(clamped);
    setOpen(false);
    setDownloaded(false);
    setSelectedPalace(null);
    setActiveAnchorId(null);
    setVisited((v) => new Set(v).add(clamped));
  };
  goRef.current = go;
  const answerJudge = (picked: string) => {
    if (!judge || judgeDone || js?.status === "revealed") return;
    const correct = judge.kind === "palace"
      ? picked === judge.target : picked === judge.answer;
    if (correct) {
      setJudgeState((s) => ({ ...s, [idx]: { status: "done", picked, hint: "" } }));
      onHallDone(`${lessonId}:${idx}`);
    } else {
      const hint = judge.kind === "palace" && chart
        ? relationHint(chart, judge.target, picked)
        : `「${picked}」不对，再想想——可以先看盘面高亮与箭头。`;
      setJudgeState((s) => ({ ...s, [idx]: { status: "wrong", picked, hint } }));
    }
  };
  const judgeMasked = started && !judgeDone && js?.status !== "revealed";
  /** 点右侧对盘行 / 正文金色词 / 左盘落点：两边同步定位到同一锚点 */
  const focusAnchor = (id: string | null) => {
    setActiveAnchorId(id);
    setSelectedPalace(null);
    if (id) setChartCollapsed(false);
  };
  const onPickPalace = (palace: string) => {
    if (started && judge?.kind === "palace" && !judgeDone && js?.status !== "revealed") {
      answerJudge(palace);
      return;
    }
    setSelectedPalace((cur) => (cur === palace ? null : palace));
    const mine = anchors.filter((a) => a.palace === palace);
    if (mine.length) {
      const cur = mine.findIndex((a) => a.id === activeAnchorId);
      setActiveAnchorId(mine[(cur + 1) % mine.length]?.id ?? null);
    } else {
      setActiveAnchorId(null);
    }
  };
  const selPalace = chart && selectedPalace
    ? chart.palaces.find((p) => p.name === selectedPalace) : null;
  let touchX: number | null = null;
  let touchY: number | null = null;

  /* 正文金色词：本节概念词可点，点哪左盘亮哪（每词每段至多标 2 处，
     你来断作答中不标注，避免泄露落点） */
  const renderMarked = (text: string): ReactNode => {
    if (judgeMasked || !anchors.length) return text;
    const termAnchor = new Map<string, Anchor>();
    for (const a of anchors)
      for (const t of a.terms) if (!termAnchor.has(t)) termAnchor.set(t, a);
    const terms = [...termAnchor.keys()].sort((a, b) => b.length - a.length);
    if (!terms.length) return text;
    const seen = new Map<string, number>();
    return text.split(new RegExp(`(${terms.join("|")})`, "g")).map((part, i) => {
      const a = termAnchor.get(part);
      if (!a) return part;
      const n = (seen.get(part) ?? 0) + 1;
      seen.set(part, n);
      if (n > 2) return part;
      const num = anchors.indexOf(a) + 1;
      return (
        <button key={`${i}-${part}`} type="button"
          aria-pressed={activeAnchorId === a.id}
          aria-label={`在左盘定位第${num}号${a.label}：${a.fact}`}
          onClick={() => focusAnchor(activeAnchorId === a.id ? null : a.id)}
          className={`mx-px min-h-0 rounded px-1 py-px font-bold underline decoration-dotted underline-offset-4 transition-colors ${
            activeAnchorId === a.id
              ? "bg-[var(--gold)] text-[var(--on-accent)]"
              : "bg-[var(--gold)]/15 text-[var(--gold-bright)] hover:bg-[var(--gold)]/35"}`}>
          {part}
          <sup aria-hidden className="ml-px text-[9px] font-black">{num}</sup>
        </button>
      );
    });
  };

  return (
    <article aria-label={`${lessonLabel}沉浸式讲堂`} className="mt-4">
      <p className="flex flex-wrap items-baseline gap-x-2 px-0.5">
        <span className="font-ziwei-serif text-base font-black text-[var(--gold)]">沉浸式讲堂</span>
        <span className="text-[12px] text-[var(--dim)]">
          命盘左 · 讲解右，编号对盘、点词定位 · 约 {chars.toLocaleString()} 字 · 共 {total} 节 ·
          已读 {visited.size}/{total} · 你来断 {hallDone.filter((k) => k.startsWith(`${lessonId}:`)).length}/{total}
        </span>
      </p>
      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-[var(--surface-2)]"
        role="progressbar" aria-label="讲堂阅读进度"
        aria-valuenow={idx + 1} aria-valuemin={1} aria-valuemax={total}>
        <div className="h-full rounded-full bg-gradient-to-r from-[var(--gold-deep)] via-[var(--gold)] to-[var(--gold-bright)] transition-all duration-500"
          style={{ width: `${((idx + 1) / total) * 100}%` }} />
      </div>

      {/* 语音讲堂：老师逐句讲，字幕同步，讲到概念左盘同步高亮 */}
      <section aria-label="语音讲堂" className="mt-3 rounded-2xl border border-[var(--gold)]/45 bg-[var(--deep)] px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-ziwei-serif text-[15px] font-black text-[var(--gold)]">语音讲堂</span>
          <span className="text-[12px] text-[var(--dim)]">
            老师逐句讲本节 · 字幕同步 · 讲到哪一宫盘面亮哪一宫
          </span>
          <span className="flex-1" />
          {voiceStatus === "idle" && (
            <button type="button" onClick={() => speakFrom(voiceLine >= 0 ? voiceLine : 0)}
              aria-label={`播放语音讲堂，朗读第${idx + 1}节${sec.heading}`}
              className="rounded-full bg-[var(--gold)] px-5 py-2.5 text-sm font-black text-[var(--on-accent)] hover:brightness-110">
              ▶ 听本节
            </button>
          )}
          {voiceStatus === "playing" && (
            <button type="button"
              onClick={() => { window.speechSynthesis.pause(); setVoiceStatus("paused"); }}
              aria-label="暂停语音讲堂"
              className="rounded-full bg-[var(--gold)] px-5 py-2.5 text-sm font-black text-[var(--on-accent)] hover:brightness-110">
              ❚❚ 暂停
            </button>
          )}
          {voiceStatus === "paused" && (
            <button type="button"
              onClick={() => { window.speechSynthesis.resume(); setVoiceStatus("playing"); }}
              aria-label="继续播放语音讲堂"
              className="rounded-full bg-[var(--gold)] px-5 py-2.5 text-sm font-black text-[var(--on-accent)] hover:brightness-110">
              ▶ 继续
            </button>
          )}
          {voiceStatus !== "idle" && (
            <>
              <button type="button" onClick={() => speakFrom(Math.max(0, voiceLine - 1))}
                aria-label="重听上一句"
                className="rounded-full border border-[var(--border)] px-3.5 py-2 text-sm font-bold text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
                ↺ 上一句
              </button>
              <button type="button" onClick={stopVoice}
                aria-label="停止语音讲堂"
                className="rounded-full border border-[var(--border)] px-3.5 py-2 text-sm font-bold text-[var(--dim)] hover:border-[var(--vermillion)] hover:text-[var(--vermillion)]">
                ■ 停止
              </button>
            </>
          )}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="语音讲堂语速与连播设置">
          <span className="text-[12px] text-[var(--dim)]">语速</span>
          {[0.8, 1, 1.25, 1.5].map((r) => (
            <button key={r} type="button" aria-pressed={voiceRate === r}
              aria-label={`语速 ${r} 倍`}
              onClick={() => setVoiceRate(r)}
              className={`rounded-full border px-2.5 py-1 text-[12px] font-bold ${voiceRate === r
                ? "border-[var(--gold)] bg-[var(--gold)] text-[var(--on-accent)]"
                : "border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
              {r}×
            </button>
          ))}
          <button type="button" aria-pressed={voiceAutoNext}
            aria-label={`连播下一节，当前${voiceAutoNext ? "开启" : "关闭"}`}
            onClick={() => setVoiceAutoNext((v) => !v)}
            className={`ml-1 rounded-full border px-2.5 py-1 text-[12px] font-bold ${voiceAutoNext
              ? "border-[var(--gold)] bg-[var(--gold)]/20 text-[var(--gold)]"
              : "border-[var(--border)] text-[var(--dim)]"}`}>
            连播下一节 {voiceAutoNext ? "开" : "关"}
          </button>
          {voiceLine >= 0 && (
            <span className="ml-auto text-[12px] text-[var(--dim)]" aria-live="polite">
              第 {voiceLine + 1}/{script.length} 句
            </span>
          )}
        </div>
        {voiceError && <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">{voiceError}</p>}
        {!voiceSupported && !voiceError && (
          <p className="mt-2 text-[13px] text-[var(--dim)]">
            当前浏览器不支持语音合成，可展开全文跟读；换 Chrome / Safari 打开即可听讲。
          </p>
        )}
        {/* 字幕：当前句大字显示，前后句淡显 */}
        <div aria-live="polite" aria-label="语音讲堂字幕"
          className="mt-3 rounded-xl bg-[var(--bg)]/45 px-4 py-3">
          {voiceLine >= 0 && script[voiceLine] ? (
            <>
              {script[voiceLine - 1] && (
                <p className="truncate text-[13px] leading-5 text-[var(--dim)]/70">
                  {script[voiceLine - 1]?.text}
                </p>
              )}
              <p className="font-ziwei-serif mt-0.5 text-[17px] font-bold leading-8 text-[var(--gold-bright)]">
                {script[voiceLine]?.text}
              </p>
              {script[voiceLine]?.anchorId && (() => {
                const a = anchors.find((x) => x.id === script[voiceLine]?.anchorId);
                return a ? (
                  <p className="mt-1 text-[12.5px] leading-5 text-[var(--gold)]">
                    ◉ 盘面已定位 {anchors.indexOf(a) + 1} 号 · {a.label}：{a.fact}
                  </p>
                ) : null;
              })()}
              {script[voiceLine + 1] && (
                <p className="mt-0.5 truncate text-[13px] leading-5 text-[var(--dim)]/70">
                  {script[voiceLine + 1]?.text}
                </p>
              )}
            </>
          ) : (
            <p className="text-[14px] leading-6 text-[var(--dim)]">
              点「听本节」，老师先带着你对盘，再逐句讲正文；字幕在这里同步滚动，
              讲到命宫、身宫、四化等概念时，左盘对应落点会自动发光定位。
            </p>
          )}
        </div>
      </section>

      <div className="mt-3 flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(350px,5fr)_7fr] lg:items-start">
        {/* 左：命盘（桌面 sticky，手机 sticky 紧凑版可收起） */}
        <div ref={chartRef}
          className="sticky top-[104px] z-20 lg:top-28">
          <div className="rounded-2xl border border-[var(--gold)]/35 bg-[var(--deep)]/97 px-3 py-3 shadow-[0_16px_44px_-16px_rgba(0,0,0,0.85)] backdrop-blur">
            <p className="flex items-center gap-2 px-0.5 text-[12px]">
              <span className="font-bold text-[var(--gold)]">讲堂命盘</span>
              <span className="min-w-0 flex-1 truncate text-[var(--dim)]">{instanceName}</span>
              <button type="button" onClick={() => setChartCollapsed((v) => !v)}
                aria-expanded={!chartCollapsed}
                aria-label={chartCollapsed ? "展开讲堂命盘" : "收起讲堂命盘"}
                className="shrink-0 rounded-full border border-[var(--border)] px-2.5 py-1 text-[11px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] lg:hidden">
                {chartCollapsed ? "展开命盘" : "收起"}
              </button>
            </p>
            {!chartCollapsed && (chart ? (
              <div className="mx-auto mt-2 max-w-[330px] lg:max-w-none">
                <HallChartView chart={chart}
                  focus={judgeMasked && judge?.kind === "palace"
                    ? { ...focus, primary: focus.primary.filter((x) => x !== judge.target) }
                    : focus}
                  anchors={judgeMasked ? [] : anchors}
                  activeAnchorId={judgeMasked ? null : activeAnchorId}
                  onAnchorFocus={focusAnchor}
                  sectionKey={`${lessonId}-${idx}`}
                  maskNames={judgeMasked && judge?.kind === "palace"}
                  maskMutagenBadges={judgeMasked && judge?.kind === "choice"}
                  hideArrows={judgeMasked}
                  pickTarget={started && judge?.kind === "palace" && !judgeDone ? judge.target : null}
                  wrongPick={js?.status === "wrong" ? js.picked : null}
                  onPick={onPickPalace} />
              </div>
            ) : (
              <p className="mt-3 text-sm text-[var(--dim)]" aria-live="polite">正在排实例盘…</p>
            ))}
            {!chartCollapsed && judgeMasked && (
              <p className="mt-2.5 px-0.5 text-[12px] leading-5 text-[var(--dim)]">
                你来断进行中：对盘编号与连线已暂时遮住，断完恢复。
              </p>
            )}
            {!chartCollapsed && !judgeMasked && anchors.length > 0 && (
              <p className="mt-2.5 px-0.5 text-[12px] leading-5 text-[var(--dim)]" aria-live="polite">
                {activeAnchor ? (
                  <>
                    <span className="mr-1 inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[var(--gold)] align-[-4px] text-[11px] font-black text-[var(--on-accent)]">
                      {anchors.indexOf(activeAnchor) + 1}
                    </span>
                    <b className="text-[var(--gold)]">{activeAnchor.label}</b>
                    {" "}{activeAnchor.fact}。
                  </>
                ) : (
                  <>盘上金色编号与右侧「对着左盘看」逐行对应；
                  点右侧一行、正文金色词或盘上落点，两边同步定位。</>
                )}
              </p>
            )}
            {!chartCollapsed && selPalace && (
              <p className="mt-1.5 rounded-lg bg-[var(--surface-2)] px-2.5 py-2 text-[12.5px] leading-5">
                <b className="text-[var(--gold)]">{selPalace.name}</b>
                （{selPalace.stemBranch}{selPalace.isBodyPalace ? " · 身宫" : ""}）
                主星 {selPalace.majorStars.map((s) =>
                  `${s.name}${s.brightness ? `·${s.brightness}` : ""}${s.mutagen ? `·化${s.mutagen}` : ""}`).join("、") || "无，借对宫论"}
                {selPalace.minorStars.length > 0 &&
                  <>；辅星 {selPalace.minorStars.map((s) => s.name).join("、")}</>}
                {selPalace.decadal &&
                  <>；大限 {selPalace.decadal.range[0]}–{selPalace.decadal.range[1]} 岁</>}
              </p>
            )}
          </div>
        </div>

        {/* 右：讲解卡 + 你来断 + 翻页 */}
        <div className="min-w-0">
          <div key={`${lessonId}-${idx}`}
            className={`lecture-card relative overflow-hidden rounded-2xl border border-[var(--gold)]/35 px-5 pb-5 pt-6 shadow-[0_18px_50px_-18px_rgba(0,0,0,0.85)] sm:px-7 sm:pt-7 ${dir === 1 ? "card-in-right" : "card-in-left"}`}
            style={{ background: "var(--hero-card)" }}
            onPointerDown={(e) => { touchX = e.clientX; touchY = e.clientY; }}
            onPointerUp={(e) => {
              if (touchX === null || touchY === null) return;
              const dx = e.clientX - touchX; const dy = e.clientY - touchY;
              if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6)
                go(idx + (dx < 0 ? 1 : -1));
            }}>
            <div aria-hidden className="pointer-events-none absolute inset-2 rounded-xl border border-[var(--gold)]/15" />
            <span aria-hidden
              className="font-ziwei-serif pointer-events-none absolute -right-2 -top-7 select-none text-[140px] font-black leading-none text-[var(--gold)]/[0.07]">
              {idx + 1}
            </span>
            <div className="relative">
              <p className="flex items-center gap-2.5 text-[12px] tracking-[0.3em] text-[var(--gold)]">
                <span aria-hidden className="inline-block h-1.5 w-1.5 rotate-45 bg-[var(--gold)]" />
                第 {idx + 1} 节 / 共 {total} 节
                <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-[var(--gold)]/50 to-transparent" />
              </p>
              <h3 className="font-ziwei-serif mt-3.5 text-[24px] font-black leading-snug sm:text-[27px]">
                {sec.heading}
              </h3>
              {chart && anchors.length > 0 && !judgeMasked && (
                <div className="mt-4 rounded-xl border border-[var(--gold)]/35 bg-[var(--bg)]/30 px-3.5 py-3"
                  aria-label="对着左盘看本节">
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-ziwei-serif text-[14px] font-black text-[var(--gold)]">
                      对着左盘看
                    </span>
                    <span className="text-[11.5px] text-[var(--dim)]">
                      本节概念在{instanceName}上的落点 · 编号与左盘徽章对应 · 点一行左盘同步定位
                    </span>
                  </p>
                  <ol className="mt-2 space-y-1">
                    {anchors.map((a, i) => (
                      <li key={a.id}>
                        <button type="button"
                          aria-pressed={activeAnchorId === a.id}
                          aria-label={`定位第${i + 1}号${a.label}：${a.fact}`}
                          onClick={() => focusAnchor(activeAnchorId === a.id ? null : a.id)}
                          className={`flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13.5px] leading-6 transition-colors ${
                            activeAnchorId === a.id
                              ? "bg-[var(--gold)]/22 shadow-[inset_0_0_0_1px_var(--gold)]"
                              : "hover:bg-[var(--gold)]/10"}`}>
                          <span aria-hidden
                            className={`mt-0.5 flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full text-[12px] font-black ${
                              activeAnchorId === a.id
                                ? "bg-[var(--gold-bright)] text-[var(--on-accent)] ring-2 ring-[var(--gold)]"
                                : "bg-[var(--gold)] text-[var(--on-accent)]"}`}>
                            {i + 1}
                          </span>
                          <span>
                            <b className="text-[var(--gold-bright)]">{a.label}</b>
                            <span className="text-[var(--text)]/90"> {a.fact}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {chart && judgeMasked && (
                <p className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg)]/25 px-3.5 py-2.5 text-[12.5px] text-[var(--dim)]">
                  你来断进行中：「对着左盘看」已遮住，断完恢复对盘标注。
                </p>
              )}
              <blockquote className="mt-5 border-l-2 border-[var(--gold)] pl-4">
                <p className="font-ziwei-serif text-[18px] font-bold leading-8 text-[var(--gold-bright)] sm:text-[20px] sm:leading-9">
                  {renderMarked(quote)}
                </p>
              </blockquote>
              <div className="mt-3 flex flex-wrap gap-2 pl-4">
                <button type="button" aria-pressed={quoteSaved}
                  aria-label={quoteSaved ? "取消收藏本节金句" : "收藏本节金句到金句集"}
                  onClick={() => onToggleQuote({
                    id: quoteId, lessonId, lessonLabel,
                    heading: sec.heading, quote, at: Date.now(),
                  })}
                  className={`rounded-full border px-3.5 py-1.5 text-[13px] font-bold transition-colors ${quoteSaved
                    ? "border-[var(--gold)] bg-[var(--gold)] text-[var(--on-accent)]"
                    : "border-[var(--gold)]/50 text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)]"}`}>
                  {quoteSaved ? "★ 已收藏金句" : "☆ 收藏金句"}
                </button>
                <button type="button"
                  aria-label="下载本节金句卡图片"
                  onClick={() => {
                    downloadQuoteCard({ quote, heading: sec.heading, lessonLabel });
                    setDownloaded(true);
                  }}
                  className="rounded-full border border-[var(--border)] px-3.5 py-1.5 text-[13px] font-bold text-[var(--dim)] transition-colors hover:border-[var(--gold)] hover:text-[var(--gold)]">
                  {downloaded ? "金句卡已生成 ✓" : "↓ 下载金句卡"}
                </button>
              </div>
              {points.length > 0 && (
                <ul className="mt-5 space-y-2.5">
                  {points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2.5 text-[14.5px] leading-6 text-[var(--text)]/90">
                      <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rotate-45 bg-[var(--gold)]/80" />
                      <span>{renderMarked(pt)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {open ? (
                <div className="card-expand mt-6 border-t border-[var(--gold)]/20 pt-4">
                  {sec.paragraphs.map((para, pi) => (
                    <p key={pi}
                      className={`text-[15px] leading-8 text-[var(--text)]/95 ${pi > 0 ? "mt-3.5" : ""}`}>
                      {renderMarked(para)}
                    </p>
                  ))}
                  <button type="button" onClick={() => setOpen(false)}
                    aria-label={`收起第${idx + 1}节全文`}
                    className="mt-4 text-sm font-bold text-[var(--gold)]">
                    收起全文 ↑
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setOpen(true)}
                  aria-label={`展开第${idx + 1}节全文，共${sec.paragraphs.join("").length}字`}
                  className="mt-6 inline-flex items-center gap-1.5 rounded-full border border-[var(--gold)]/50 px-4 py-2 text-sm font-bold text-[var(--gold)] transition-colors hover:bg-[var(--gold)] hover:text-[var(--on-accent)]">
                  展开全文 · {sec.paragraphs.join("").length} 字 ↓
                </button>
              )}
            </div>
          </div>

          {/* 每节末：你来断 */}
          {judge && (
            <section aria-label={`第${idx + 1}节你来断互动`}
              className={`mt-3.5 rounded-2xl border px-5 py-4 ${judgeDone
                ? "border-[var(--ke)]/70 bg-[var(--ke)]/10"
                : "border-[var(--gold)]/45 bg-[var(--surface)]"}`}>
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-ziwei-serif text-[15px] font-black text-[var(--gold)]">
                  你来断
                </span>
                <span className="text-[11px] text-[var(--dim)]">
                  {judge.kind === "palace" ? "点盘面作答" : "选一个答案"} · 断对解锁下一节的成就感
                </span>
                {judgeDone && (
                  <span className="ml-auto rounded-full bg-[var(--ke)] px-2.5 py-0.5 text-[11px] font-bold text-white">
                    ✓ 已断对
                  </span>
                )}
              </p>
              {!started && !judgeDone ? (
                <>
                  <p className="mt-2 text-[15px] leading-7 text-[var(--dim)]">
                    读完这一节，轮到你断：{judge.kind === "palace"
                      ? "在盘面上点出本节主讲的宫位（宫名会遮住）。"
                      : "一道选择题，答案就藏在左边的盘里。"}
                  </p>
                  <button type="button"
                    aria-label="开始本节你来断"
                    onClick={() => {
                      setJudgeStarted((st) => ({ ...st, [idx]: true }));
                      if (judge.kind === "palace")
                        chartRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className="mt-3 rounded-full bg-[var(--gold)] px-5 py-2.5 text-sm font-bold text-[var(--on-accent)] hover:opacity-90">
                    开始你来断 →
                  </button>
                </>
              ) : (
                <p className="mt-2 text-[15px] font-bold leading-7">{judge.prompt}</p>
              )}
              {started && judge.kind === "choice" && (
                <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="你来断选项">
                  {judge.options.map((opt) => {
                    const picked = js?.picked === opt;
                    const isAnswer = opt === judge.answer;
                    return (
                      <button key={opt} type="button" disabled={judgeDone || js?.status === "revealed"}
                        onClick={() => answerJudge(opt)}
                        aria-label={`选${opt}${judgeDone && isAnswer ? "，正确答案" : ""}`}
                        className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition-colors ${
                          (judgeDone || js?.status === "revealed") && isAnswer
                            ? "border-[var(--ke)] bg-[var(--ke)]/25 text-[var(--good-text)]"
                            : picked && js?.status === "wrong"
                              ? "border-[var(--vermillion)] bg-[var(--vermillion)]/15 text-[var(--bad)]"
                              : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}
              {started && judge.kind === "palace" && !judgeDone && js?.status !== "revealed" && (
                <button type="button" className="mt-2.5 text-sm font-bold text-[var(--gold)] lg:hidden"
                  aria-label="回到上方命盘点选作答"
                  onClick={() => chartRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                  ↑ 去命盘上点选
                </button>
              )}
              {js?.status === "wrong" && (
                <p role="status" className="mt-2.5 text-sm leading-6 text-[var(--bad)]">
                  {js.hint}
                </p>
              )}
              {(judgeDone || js?.status === "revealed") && (
                <p role="status" className="card-expand mt-2.5 text-sm leading-6 text-[var(--text)]/95">
                  <b className="text-[var(--ke-bright)]">{judgeDone ? "断对了。" : "答案揭晓。"}</b>
                  {judge.explain}
                </p>
              )}
              {started && !judgeDone && js?.status !== "revealed" && (
                <button type="button"
                  aria-label="看你来断的答案与讲解"
                  onClick={() => setJudgeState((s) => ({
                    ...s, [idx]: { status: "revealed", picked: js?.picked ?? "", hint: "" },
                  }))}
                  className="mt-2.5 text-[13px] text-[var(--dim)] underline-offset-4 hover:text-[var(--gold)] hover:underline">
                  想不出来，看答案
                </button>
              )}
            </section>
          )}

          {/* 翻节导航 */}
          <div className="mt-3.5 flex items-center gap-3">
            <button type="button" disabled={idx === 0} onClick={() => go(idx - 1)}
              aria-label="上一节"
              className="rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-bold text-[var(--dim)] transition-colors enabled:hover:border-[var(--gold)] enabled:hover:text-[var(--gold)] disabled:opacity-35">
              ← 上一节
            </button>
            <div className="flex flex-1 flex-wrap items-center justify-center gap-1.5"
              role="tablist" aria-label="讲堂节次">
              {sections.map((s2, i) => (
                <button key={s2.heading} type="button" role="tab" aria-selected={i === idx}
                  aria-label={`第${i + 1}节，${s2.heading}${hallDone.includes(`${lessonId}:${i}`) ? "，你来断已断对" : visited.has(i) ? "，已读" : ""}`}
                  onClick={() => go(i)}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    i === idx ? "w-7 bg-[var(--gold)]"
                      : hallDone.includes(`${lessonId}:${i}`)
                        ? "w-2 bg-[var(--ke)] hover:bg-[var(--ke-bright)]"
                        : visited.has(i)
                          ? "w-2 bg-[var(--gold)]/55 hover:bg-[var(--gold)]"
                          : "w-2 bg-[var(--border)] hover:bg-[var(--dim)]"}`} />
              ))}
            </div>
            {idx < total - 1 ? (
              <button type="button" onClick={() => go(idx + 1)}
                aria-label="下一节"
                className="rounded-full bg-[var(--gold)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] transition-opacity hover:opacity-90">
                下一节 →
              </button>
            ) : (
              <span className="rounded-full border border-[var(--gold)]/60 px-4 py-2.5 text-sm font-bold text-[var(--gold)]">
                本讲读完 ✓
              </span>
            )}
          </div>
          <p className="mt-2 text-center text-[12px] text-[var(--dim)]">
            {sections[idx + 1]
              ? `下一节：${sections[idx + 1]?.heading}`
              : "读完讲堂，往下做案例推演与实例练习"}
            <span className="ml-2">· 左右滑动卡片也可翻页</span>
          </p>
        </div>
      </div>

      <KnowledgeMap lessonLabel={lessonLabel} sections={sections} chart={chart}
        currentIdx={idx} hallDone={hallDone} lessonId={lessonId}
        onJump={(i) => { go(i); chartRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />
    </article>
  );
}

/* ---------- 一图流知识地图：整讲压成一张可缩放星图 ----------
   中心=本讲，内圈=各节，外圈=每节在实例盘上的概念落点（锚点）。
   可拖动平移、滚轮/按钮缩放；点节节点展开金句要点并可跳回讲堂，
   点概念节点看它在实例盘上的事实。学完一讲，脑子里留一张图。 */
function KnowledgeMap({ lessonLabel, sections, chart, currentIdx, hallDone, lessonId, onJump }: {
  lessonLabel: string;
  sections: LectureSection[];
  chart: HallChart | null;
  currentIdx: number;
  hallDone: string[];
  lessonId: string;
  onJump: (idx: number) => void;
}) {
  const [openMap, setOpenMap] = useState(false);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState<[number, number]>([0, 0]);
  const [sel, setSel] = useState<{ sec: number; anchorId: string | null } | null>(null);
  const drag = useRef<{ x: number; y: number; pan: [number, number]; moved: boolean } | null>(null);
  const secAnchors = useMemo(
    () => sections.map((s) => deriveAnchors(chart, s).slice(0, 3)),
    [sections, chart]);
  const C = 320;
  const secPos = sections.map((_, i) => {
    const ang = (i / Math.max(1, sections.length)) * Math.PI * 2 - Math.PI / 2;
    return { x: C + Math.cos(ang) * 148, y: C + Math.sin(ang) * 148, ang };
  });
  const shortHead = (h: string) => h.replace(/^[一二三四五六七八九十\d]+[、.．\s]*/, "").slice(0, 10);
  const selSec = sel ? sections[sel.sec] : null;
  const selAnchor = sel?.anchorId
    ? secAnchors[sel.sec]?.find((a) => a.id === sel.anchorId) ?? null : null;
  const zoom = (f: number) => setScale((s) => Math.max(0.55, Math.min(2.6, s * f)));

  return (
    <section aria-label={`${lessonLabel}一图流知识地图`}
      className="mt-4 rounded-2xl border border-[var(--gold)]/40 bg-[var(--deep)] px-4 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-ziwei-serif text-[15px] font-black text-[var(--gold)]">一图流知识地图</span>
        <span className="text-[12px] text-[var(--dim)]">
          整讲一张星图：中心本讲 · 内圈各节 · 外圈概念在实例盘上的落点
        </span>
        <span className="flex-1" />
        <button type="button" aria-expanded={openMap}
          aria-label={openMap ? "收起知识地图" : "展开知识地图，整讲星图"}
          onClick={() => setOpenMap((v) => !v)}
          className="rounded-full bg-[var(--gold)] px-4 py-2 text-sm font-black text-[var(--on-accent)] hover:brightness-110">
          {openMap ? "收起星图" : "展开星图 ✦"}
        </button>
      </div>
      {openMap && (
        <div className="card-expand">
          <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="知识地图缩放控制">
            <button type="button" onClick={() => zoom(1.25)} aria-label="放大知识地图"
              className="rounded-full border border-[var(--border)] px-3 py-1.5 text-sm font-bold text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">＋ 放大</button>
            <button type="button" onClick={() => zoom(0.8)} aria-label="缩小知识地图"
              className="rounded-full border border-[var(--border)] px-3 py-1.5 text-sm font-bold text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">－ 缩小</button>
            <button type="button" onClick={() => { setScale(1); setPan([0, 0]); }} aria-label="复位知识地图视图"
              className="rounded-full border border-[var(--border)] px-3 py-1.5 text-sm font-bold text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">复位</button>
            <span className="text-[12px] text-[var(--dim)]">
              {Math.round(scale * 100)}% · 拖动平移 · 点节点展开
            </span>
          </div>
          <div className="relative mt-2 overflow-hidden rounded-xl border border-[var(--gold)]/25"
            style={{ background: "var(--map-bg)" }}>
            <svg viewBox="0 0 640 640" className="block h-auto w-full touch-none select-none"
              role="group" aria-label={`${lessonLabel}知识星图，共${sections.length}节，点节点展开`}
              onWheel={(e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.12 : 0.9); }}
              onPointerDown={(e) => {
                drag.current = { x: e.clientX, y: e.clientY, pan, moved: false };
                (e.target as Element).setPointerCapture?.(e.pointerId);
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d) return;
                const dx = e.clientX - d.x, dy = e.clientY - d.y;
                if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
                if (d.moved) setPan([d.pan[0] + dx / scale, d.pan[1] + dy / scale]);
              }}
              onPointerUp={() => { setTimeout(() => { drag.current = null; }, 0); }}>
              {/* 背景星点（确定性伪随机，纯装饰） */}
              {Array.from({ length: 70 }, (_, i) => {
                const x = ((i * 173) % 620) + 10, y = ((i * 269) % 620) + 10;
                return <circle key={i} cx={x} cy={y} r={i % 5 === 0 ? 1.6 : 0.9}
                  fill="var(--gold)" opacity={0.14 + (i % 4) * 0.07} aria-hidden />;
              })}
              <g transform={`translate(${C + pan[0]} ${C + pan[1]}) scale(${scale}) translate(${-C} ${-C})`}>
                <circle cx={C} cy={C} r={148} fill="none" stroke="color-mix(in srgb, var(--gold) 22%, transparent)" strokeDasharray="3 6" aria-hidden />
                <circle cx={C} cy={C} r={248} fill="none" stroke="color-mix(in srgb, var(--gold) 13%, transparent)" strokeDasharray="3 8" aria-hidden />
                {sections.map((sec, i) => {
                  const p = secPos[i];
                  if (!p) return null;
                  const done = hallDone.includes(`${lessonId}:${i}`);
                  const isCur = i === currentIdx;
                  const isSel = sel?.sec === i && !sel.anchorId;
                  return (
                    <g key={sec.heading}>
                      <line x1={C} y1={C} x2={p.x} y2={p.y}
                        stroke={isSel || isCur ? "var(--gold)" : "color-mix(in srgb, var(--gold) 35%, transparent)"}
                        strokeWidth={isSel || isCur ? 2.2 : 1.2} aria-hidden />
                      {(secAnchors[i] ?? []).map((a, j, arr) => {
                        const spread = (j - (arr.length - 1) / 2) * 0.34;
                        const ang = p.ang + spread;
                        const ax = C + Math.cos(ang) * 248, ay = C + Math.sin(ang) * 248;
                        const aSel = sel?.sec === i && sel.anchorId === a.id;
                        return (
                          <g key={a.id}>
                            <line x1={p.x} y1={p.y} x2={ax} y2={ay}
                              stroke={aSel ? "var(--gold-bright)" : "color-mix(in srgb, var(--dim) 40%, transparent)"}
                              strokeWidth={aSel ? 2 : 1} aria-hidden />
                            <g role="button" tabIndex={0}
                              aria-label={`概念节点 ${a.label}，第${i + 1}节 ${sec.heading}，点开看实例盘落点`}
                              className="cursor-pointer"
                              onClick={() => { if (!drag.current?.moved) setSel({ sec: i, anchorId: a.id }); }}
                              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel({ sec: i, anchorId: a.id }); } }}>
                              <circle cx={ax} cy={ay} r={aSel ? 13 : 10}
                                fill={aSel ? "var(--gold-bright)" : "var(--surface-2)"}
                                stroke="var(--gold)" strokeWidth={aSel ? 2.4 : 1.4} />
                              <text x={ax} y={ay + 26} textAnchor="middle" fontSize="13" fontWeight="700"
                                fill={aSel ? "var(--gold-bright)" : "var(--text)"}
                                stroke="var(--bg)" strokeWidth="3" paintOrder="stroke">
                                {a.label.slice(0, 8)}
                              </text>
                            </g>
                          </g>
                        );
                      })}
                      <g role="button" tabIndex={0}
                        aria-label={`第${i + 1}节节点 ${sec.heading}${done ? "，你来断已断对" : ""}${isCur ? "，当前节" : ""}，点开展开`}
                        className="cursor-pointer"
                        onClick={() => { if (!drag.current?.moved) setSel({ sec: i, anchorId: null }); }}
                        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel({ sec: i, anchorId: null }); } }}>
                        <circle cx={p.x} cy={p.y} r={isSel ? 27 : 23}
                          fill={done ? "var(--ke)" : isCur ? "var(--gold)" : "var(--surface-2)"}
                          stroke={isSel ? "var(--gold-bright)" : "var(--gold)"} strokeWidth={isSel ? 3 : 1.8} />
                        <text x={p.x} y={p.y + 6} textAnchor="middle" fontSize="17" fontWeight="900"
                          fill={isCur && !done ? "var(--on-accent)" : "var(--gold-bright)"} aria-hidden>
                          {done ? "✓" : i + 1}
                        </text>
                        <text x={p.x} y={p.y + 44} textAnchor="middle" fontSize="14.5" fontWeight="700"
                          fill={isSel || isCur ? "var(--gold-bright)" : "var(--text)"}
                          stroke="var(--bg)" strokeWidth="3.5" paintOrder="stroke">
                          {shortHead(sec.heading)}
                        </text>
                      </g>
                    </g>
                  );
                })}
                <circle cx={C} cy={C} r={46} fill="var(--gold)" stroke="var(--gold-bright)" strokeWidth="2.5" aria-hidden />
                <circle cx={C} cy={C} r={56} fill="none" stroke="color-mix(in srgb, var(--gold) 50%, transparent)" strokeDasharray="4 5" aria-hidden />
                <text x={C} y={C - 4} textAnchor="middle" fontSize="16" fontWeight="900" fill="var(--on-accent)">
                  {lessonLabel.split("·")[0]?.trim() ?? lessonLabel}
                </text>
                <text x={C} y={C + 18} textAnchor="middle" fontSize="13.5" fontWeight="700" fill="var(--on-accent)">
                  {(lessonLabel.split("·")[1] ?? "").trim().slice(0, 8)}
                </text>
              </g>
            </svg>
          </div>
          {/* 节点展开详情 */}
          <div aria-live="polite" className="mt-3 rounded-xl border border-[var(--gold)]/30 bg-[var(--bg)]/30 px-4 py-3.5">
            {selSec && sel ? (
              <>
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-black text-[var(--on-accent)]">
                    第 {sel.sec + 1} 节
                  </span>
                  <span className="font-ziwei-serif text-[16px] font-black">{selSec.heading}</span>
                  {selAnchor && (
                    <span className="rounded-full border border-[var(--gold)]/60 px-2 py-0.5 text-[11px] font-bold text-[var(--gold)]">
                      概念 · {selAnchor.label}
                    </span>
                  )}
                </p>
                {selAnchor ? (
                  <p className="mt-2 text-[14.5px] leading-7">
                    在实例盘上：<b className="text-[var(--gold-bright)]">{selAnchor.label}</b> {selAnchor.fact}。
                    <span className="text-[var(--dim)]">这一节讲它时，左盘编号徽章与连线会同步定位到这里。</span>
                  </p>
                ) : (
                  <>
                    <p className="font-ziwei-serif mt-2 border-l-2 border-[var(--gold)] pl-3 text-[15.5px] font-bold leading-7 text-[var(--gold-bright)]">
                      {pickQuote(selSec)}
                    </p>
                    <ul className="mt-2 space-y-1">
                      {pickPoints(selSec, pickQuote(selSec)).map((pt) => (
                        <li key={pt} className="flex items-start gap-2 text-[13.5px] leading-6 text-[var(--text)]/90">
                          <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rotate-45 bg-[var(--gold)]/80" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                    {(secAnchors[sel.sec] ?? []).length > 0 && (
                      <p className="mt-2 flex flex-wrap gap-1.5">
                        {(secAnchors[sel.sec] ?? []).map((a) => (
                          <button key={a.id} type="button"
                            aria-label={`展开概念 ${a.label} 的实例盘落点`}
                            onClick={() => setSel({ sec: sel.sec, anchorId: a.id })}
                            className="rounded-full border border-[var(--gold)]/55 px-2.5 py-1 text-[12px] font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)]">
                            {a.label}
                          </button>
                        ))}
                      </p>
                    )}
                  </>
                )}
                <p className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => onJump(sel.sec)}
                    aria-label={`跳到讲堂第${sel.sec + 1}节 ${selSec.heading}`}
                    className="rounded-full bg-[var(--gold)] px-4 py-2 text-sm font-black text-[var(--on-accent)] hover:brightness-110">
                    去讲堂读这一节 →
                  </button>
                  <button type="button" onClick={() => setSel(null)}
                    aria-label="关闭节点详情"
                    className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-bold text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
                    关闭
                  </button>
                </p>
              </>
            ) : (
              <p className="text-[14px] leading-6 text-[var(--dim)]">
                点内圈节节点展开本节金句与要点，点外圈概念节点看它在实例盘上的落点；
                绿色 ✓ 是你来断已断对的节，金色是当前节。复习时先看图、再点开想不通的节点。
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
