import {
useEffect, useLayoutEffect, useRef, useState,
type FormEvent, type KeyboardEvent, type ReactNode, type RefObject,
} from "react";
function SafeAreaTopScrim({ backgroundColor }: { backgroundColor?: string }) { return <div aria-hidden style={{ position: "fixed", inset: "0 0 auto 0", height: "env(safe-area-inset-top)", background: backgroundColor, zIndex: 50, pointerEvents: "none" }} />; }
import { api, type ApiResponse } from "./api";
import { ConclusionCard } from "./conclusion-card";
import { ThemeSwitcher, themeDef, useTheme } from "./theme";
import {
DualChartCard, HeatLegend, KLineCard, TimelineCard,
heatChip, heatTint, locateMutagen, scorePalaces,
type FortuneDecade, type PalaceScore, type Timeline,
} from "./fortune";
import {
DailyCard, HemingCard, HemingPosterCard, LongImageButton, PosterCard, SoundToggle,
computeCompatibility, playAnswerSound, playCastSound, useSoundPref, type HemingFocus,
} from "./phase3";
import {
CalibrateFlow, SchoolsComparisonView, YingqiPanel, type SchoolsResult,
} from "./phase4";
import {
DecisionPanel, FlyingStarsPanel, WarningPanel, ZeriPanel, type FlyEdge,
} from "./phase5";
import {
AgeRecommendations, DuanyuPanel, JiTracePanel, MorningPanel, OneMatterCard,
OneMatterPanel, RelationshipTimelinePanel, type OneMatterResult,
} from "./phase6";
import {
ConsultView, DecadeHandoverPanel, PatternAtlasPanel, SchoolSwitch, SihuaChainPanel,
TimeLayerSelector, YingqiMonthlyPanel, type ConsultResult, type LayerSelection,
type SchoolLens, type TimeLayersResult,
} from "./phase7";
import {
AnnualReportPanel, ArchivePanel, CareerMapPanel, FamilyTreePanel, HealthMapPanel,
LedgerPanel, NobleRadarPanel, WealthCyclePanel, archiveReasoning,
} from "./phase8";
import {
ForkPanel, MoodDiaryPanel, TheaterPanel,
} from "./phase9";
import { MentorSpace } from "./mentor";
import {
AccountPanel, LoginScreen, SavedChartsSection, UserChip,
type AuthUser, type BirthLike,
} from "./auth";
import {
clearGuestData, clearScopeCache, getToken, hydrateUserData, readData, setScope, setToken, writeData,
} from "./storage";
import {
guestTrialUsed, setGuestMode, subscribeGuestTrial,
} from "./guest-trial";
import {
TOUR_STEPS, TourOverlay, TourWaitingChip,
guestTourDone, guestTourDoneInSession, markGuestTourDone,
} from "./onboarding";

const FIELDS = { askAgent: { question: { name: "question", maxLength: 120 } } };
type Chart = ApiResponse<typeof api, "castChart">["chart"];
type Reasoning = ApiResponse<typeof api, "askAgent">["reasoning"];
type Topic = "overview" | "yearly" | "career" | "love" | "health" | "decadal" | "pattern";
interface Birth { date: string; time: string; gender: "male" | "female"; city?: string }
/** 方案一「对话即界面」：工具结果以卡片嵌入对话流，不再有底部抽屉 */
type ToolKey = "fortune" | "daily" | "atlas" | "chain" | "monthly" | "handover" | "ji"
  | "onematter" | "duanyu" | "morning" | "flying" | "decision" | "zeri" | "warning"
  | "yingqi" | "dual" | "heming" | "reltime" | "more"
  | "career" | "wealth" | "healthmap" | "family" | "noble" | "ledger" | "annual" | "archive"
  | "mood" | "fork" | "theater";
const TOOL_LABELS: Record<ToolKey, string> = {
  fortune: "时间轴 + 人生K线联动", daily: "每日运势卡", atlas: "格局图鉴",
  chain: "四化因果链", monthly: "应期到月", handover: "大限交接", ji: "化忌溯源",
  onematter: "一事一断", duanyu: "断语鉴定", morning: "每日晨报", flying: "飞星模拟器",
  decision: "决策沙盘", zeri: "择日助手", warning: "运势预警", yingqi: "应期推演",
  dual: "本命 × 流年双盘对照", heming: "合盘雷达与互照", reltime: "关系时间线",
  more: "命盘海报",
  career: "事业命盘地图", wealth: "财运周期表", healthmap: "健康宫位图",
  family: "家族命盘树", noble: "贵人雷达", ledger: "预测账本",
  annual: "年度报告", archive: "命理档案馆",
  mood: "情绪-运势日记", fork: "人生分叉模拟器", theater: "流年放映厅",
};
interface Msg {
  id: number; role: "user" | "agent"; text?: string;
  // 工具卡：嵌入对话流，可展开/收起，盘面同步联动标注
  tool?: ToolKey;
  reasoning?: Reasoning; error?: boolean; opening?: Chart;
  // 多流派对照直接在对话里出三派对照答案（reasoning 同步保留，供盘面标注/历史/长图）
  schools?: SchoolsResult;
  // 一事一断直接在对话里出结构化结果卡（reasoning 同步保留三层回答/标注）
  oneMatter?: OneMatterResult;
  // 命理师会诊直接在对话里出三轮发言+共识（reasoning 同步保留标注/历史/长图）
  consult?: ConsultResult;
  // 大脑模式双版对比：同一问题原模式 vs 大脑模式并排，用户投票判好坏
  compare?: { question: string; plain: Reasoning; brain: Reasoning };
}

const EXAMPLE: Required<Birth> = { date: "1985-07-04", time: "20:10", gender: "male", city: "上海" };
const CITIES = ["北京", "上海", "广州", "深圳", "成都", "西安", "武汉", "杭州", "南京", "重庆",
  "天津", "长沙", "郑州", "沈阳", "哈尔滨", "乌鲁木齐", "拉萨", "昆明", "台北", "香港"];
const SHICHEN: { name: string; range: string; time: string }[] = [
  { name: "子时", range: "23–1点", time: "00:30" }, { name: "丑时", range: "1–3点", time: "01:30" },
  { name: "寅时", range: "3–5点", time: "03:30" }, { name: "卯时", range: "5–7点", time: "05:30" },
  { name: "辰时", range: "7–9点", time: "07:30" }, { name: "巳时", range: "9–11点", time: "09:30" },
  { name: "午时", range: "11–13点", time: "11:30" }, { name: "未时", range: "13–15点", time: "13:30" },
  { name: "申时", range: "15–17点", time: "15:30" }, { name: "酉时", range: "17–19点", time: "17:30" },
  { name: "戌时", range: "19–21点", time: "19:30" }, { name: "亥时", range: "21–23点", time: "21:30" },
];
const TOPICS: { topic: Topic; label: string; ask: string }[] = [
  { topic: "overview", label: "命盘分析", ask: "帮我做一次命盘分析" },
  { topic: "yearly", label: "流年", ask: "分析一下我今年的流年运势" },
  { topic: "career", label: "事业财运", ask: "看看我的事业和财运" },
  { topic: "love", label: "感情", ask: "看看我的感情婚姻" },
  { topic: "health", label: "健康", ask: "给我一些健康方面的提醒" },
  { topic: "decadal", label: "大限", ask: "我当前的大限运势如何" },
  { topic: "pattern", label: "格局解读", ask: "解读一下我命盘的格局" },
];
const HEMING_TOPICS: { focus: HemingFocus; label: string; ask: string }[] = [
  { focus: "overview", label: "合盘总览", ask: "帮我们做一次合盘总览：夫妻宫互照、福德宫、四化互入综合看我们两个人的相处倾向" },
  { focus: "love", label: "感情契合", ask: "看看我们两个人的感情契合：夫妻宫与福德宫互参，只谈倾向与经营建议" },
  { focus: "communication", label: "沟通方式", ask: "看看我们两个人的沟通方式：命宫星性互动与夫妻宫互照，吵架时各自容易卡在哪" },
  { focus: "communication", label: "相处雷区", ask: "我们两个人相处有哪些雷区：化忌互入与星性相克之处，各自要避开什么、怎么化解" },
  { focus: "wealth", label: "财运互助", ask: "看看我们两个人的财运互助与生活配合：财帛宫、田宅宫与四化互入，适合一起创业或管钱吗（不作投资断言）" },
  { focus: "yearly", label: "婚嫁时机", ask: "结合我们两个人的盘看看婚嫁时机倾向：双方当前大限流年背景下，近几年哪段更适合推进关系（只谈倾向，不作确定性断言）" },
  { focus: "love", label: "长久相处建议", ask: "给我们两个人长久相处的建议：结合双盘互照与四化互入，说说各自可以为对方调整什么" },
];
const GRID_BRANCHES = ["巳", "午", "未", "申", "辰", "酉", "卯", "戌", "寅", "丑", "子", "亥"];
const MUTAGEN_STYLE: Record<string, string> = {
  "禄": "bg-[var(--gold)] text-[var(--on-accent)]", "权": "bg-[#5b7fb8] text-white",
  "科": "bg-[#4d8a72] text-white", "忌": "bg-[var(--vermillion)] text-white",
};
const TYPE_LABELS: Record<string, string> = {
  major_star: "主星", minor_star: "辅星", palace: "宫位", sihua: "四化",
  pattern: "格局", duanyu: "断语", star_palace: "星曜落宫", sihua_palace: "四化落宫",
  theme: "主题", wuxingju: "五行局", class_note: "课堂笔记", quote: "倪师原话",
  ancient_text: "古籍原文", ancient_book: "古籍", heming: "合盘",
  famous_person: "名人命盘", stem: "天干", branch: "地支", brightness: "亮度", time_layer: "时间层",
};

let msgSeq = 0;
const nextId = () => ++msgSeq;

/* ---------- 盘面因果标注：从回答段落解析宫位/星曜/四化，与盘面联动 ----------
   每段回答对应一个编号：段中提到的宫位描边+编号徽标，提到的四化画因果箭头
   （化禄/科=吉化、化权、化忌=阻力），提到三方四正画会照虚线。 */
type RelationKind = "lu" | "quan" | "ke" | "ji" | "trine";
interface ChartRelation { from: string; to: string; kind: RelationKind; label: string }
interface ChartAnnotation {
  section: number; heading: string;
  palaces: string[]; stars: string[]; relations: ChartRelation[];
}
const BRANCH_ORDER = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const PALACE_ALIASES: Record<string, string> = {
  "事业宫": "官禄宫", "交友宫": "仆役宫", "朋友宫": "仆役宫", "奴仆宫": "仆役宫",
};
const PALACE_THEME: Record<string, string> = {
  "命宫": "自身状态", "兄弟宫": "手足合伙", "夫妻宫": "感情婚姻", "子女宫": "子女缘分",
  "财帛宫": "财运", "疾厄宫": "健康体质", "迁移宫": "外出发展", "仆役宫": "人际团队",
  "官禄宫": "事业", "田宅宫": "家宅资产", "福德宫": "精神享受", "父母宫": "长辈文书",
};
const MUTAGEN_KIND: Record<string, RelationKind> = { "禄": "lu", "权": "quan", "科": "ke", "忌": "ji" };
const MUTAGEN_EFFECT: Record<string, (theme: string) => string> = {
  "禄": (t) => `${t}得禄、机会增多`,
  "权": (t) => `${t}掌控力增强、宜主动推进`,
  "科": (t) => `${t}得名声与贵人助力`,
  "忌": (t) => `${t}易有阻力、需留意课题`,
};
const RELATION_COLOR: Record<RelationKind, string> = {
  lu: "#d9b45c", ke: "#57b58a", quan: "#6b93d6", ji: "#e0685c", trine: "#c9a86a",
};

/** 十天干四化表（禄权科忌序，通识；与服务端飞星派飞化口径一致） */
const STEM_SIHUA: Record<string, string[]> = {
  "甲": ["廉贞", "破军", "武曲", "太阳"], "乙": ["天机", "天梁", "紫微", "太阴"],
  "丙": ["天同", "天机", "文昌", "廉贞"], "丁": ["太阴", "天同", "天机", "巨门"],
  "戊": ["贪狼", "太阴", "右弼", "天机"], "己": ["武曲", "贪狼", "天梁", "文曲"],
  "庚": ["太阳", "武曲", "太阴", "天同"], "辛": ["巨门", "太阳", "文曲", "文昌"],
  "壬": ["天梁", "紫微", "左辅", "武曲"], "癸": ["破军", "巨门", "太阴", "贪狼"],
};
const MUTAGEN_SEQ = ["禄", "权", "科", "忌"] as const;

function starPalaceOf(chart: Chart, star: string): string | null {
  return chart.palaces.find((p) =>
    [...p.majorStars, ...p.minorStars].some((s) => s.name === star))?.name ?? null;
}

/** 多流派对照·盘面视角换算：切到某派时，盘面标注换成该派的看盘方式——
    天纪=生年四化因果（落宫→对宫照冲箭头）、飞星=宫干飞化（命/官/财/夫妻飞禄忌箭头）、
    三合=三方四正光网（命宫会照）。全部由命盘事实确定性算出，不虚构飞化。 */
function schoolsPerspectiveAnnotation(
  chart: Chart, schoolIdx: number, schoolName: string, schoolPalaces: string[],
): ChartAnnotation {
  const section = schoolIdx + 1;
  if (schoolIdx === 1) {
    // 飞星派：四宫宫干飞化，只画飞禄/飞忌（重点线，与服务端飞星口径一致）
    const relations: ChartRelation[] = [];
    const palaces: string[] = [];
    for (const from of ["命宫", "官禄宫", "财帛宫", "夫妻宫"]) {
      const palace = chart.palaces.find((p) => p.name === from);
      if (!palace) continue;
      const stem = palace.stemBranch.slice(0, 1);
      const stars = STEM_SIHUA[stem] ?? [];
      stars.forEach((star, i) => {
        const mut = MUTAGEN_SEQ[i]!;
        if (mut !== "禄" && mut !== "忌") return;
        const to = starPalaceOf(chart, star);
        if (!to) return;
        relations.push({
          from, to, kind: MUTAGEN_KIND[mut] ?? "lu",
          label: `${from}宫干${stem}飞${star}化${mut}入${to}`,
        });
        if (!palaces.includes(to)) palaces.push(to);
        if (!palaces.includes(from)) palaces.push(from);
      });
    }
    return {
      section, heading: `${schoolName}视角 · 宫干飞化`,
      palaces: palaces.slice(0, 6),
      stars: relations.map((r) => r.label.split("飞")[1]?.slice(0, 2) ?? "").filter(Boolean),
      relations: relations.slice(0, 6),
    };
  }
  if (schoolIdx === 2) {
    // 三合派：命宫三方四正光网
    const focus = "命宫";
    const trines = trinePalaces(chart, focus);
    return {
      section, heading: `${schoolName}视角 · 三方四正`,
      palaces: [focus, ...trines],
      stars: (chart.palaces.find((p) => p.name === focus)?.majorStars ?? []).map((s) => s.name),
      relations: trines.map((other) => ({
        from: focus, to: other, kind: "trine" as RelationKind,
        label: `命宫三方四正会照${other}`,
      })),
    };
  }
  // 天纪体系：生年四化因果——落宫与对宫的照/冲因果箭头
  const relations: ChartRelation[] = [];
  const palaces: string[] = [];
  for (const s of chart.sihua) {
    const mut = s.mutagen.replace(/^化/, "");
    const opposite = trinePalaces(chart, s.palace)[0];
    const theme = PALACE_THEME[s.palace] ?? s.palace;
    if (opposite) {
      relations.push({
        from: s.palace, to: opposite, kind: MUTAGEN_KIND[mut] ?? "lu",
        label: mut === "忌"
          ? `${s.star}化忌在${s.palace}，冲${opposite} → ${(PALACE_THEME[opposite] ?? opposite)}易有阻力`
          : `${s.star}化${mut}入${s.palace}，照${opposite} → ${MUTAGEN_EFFECT[mut]?.(PALACE_THEME[opposite] ?? opposite) ?? ""}`,
      });
      if (!palaces.includes(s.palace)) palaces.push(s.palace);
      if (!palaces.includes(opposite)) palaces.push(opposite);
    } else {
      relations.push({
        from: s.palace, to: s.palace, kind: MUTAGEN_KIND[mut] ?? "lu",
        label: `${s.star}化${mut}入${s.palace} → ${MUTAGEN_EFFECT[mut]?.(theme) ?? theme}`,
      });
      if (!palaces.includes(s.palace)) palaces.push(s.palace);
    }
  }
  const merged = [...new Set([...palaces, ...schoolPalaces])];
  return {
    section, heading: `${schoolName}视角 · 四化因果`,
    palaces: merged.slice(0, 6),
    stars: chart.sihua.map((s) => s.star),
    relations: relations.slice(0, 4),
  };
}

function trinePalaces(chart: Chart, palaceName: string): string[] {
  const focus = chart.palaces.find((p) => p.name === palaceName);
  if (!focus) return [];
  const idx = BRANCH_ORDER.indexOf(focus.branch);
  if (idx < 0) return [];
  return [6, 4, 8]
    .map((off) => BRANCH_ORDER[(idx + off) % 12])
    .map((branch) => chart.palaces.find((p) => p.branch === branch)?.name)
    .filter((n): n is string => !!n);
}

function deriveAnnotations(chart: Chart, reasoning: Reasoning): ChartAnnotation[] {
  const sections = reasoning.sections.length
    ? reasoning.sections
    : [{ heading: reasoning.title, body: reasoning.conclusion, evidence: [] as string[] }];
  const palaceNames = chart.palaces.map((p) => p.name);
  const starPalace = new Map<string, string>();
  for (const p of chart.palaces)
    for (const s of [...p.majorStars, ...p.minorStars])
      if (!starPalace.has(s.name)) starPalace.set(s.name, p.name);

  return sections.map((sec, i) => {
    const text = `${sec.heading} ${"verdict" in sec ? sec.verdict : ""} ${sec.body} ${sec.evidence.join(" ")}`;
    const mentioned: { name: string; at: number }[] = [];
    for (const name of palaceNames) {
      const at = text.indexOf(name);
      if (at >= 0) mentioned.push({ name, at });
    }
    for (const [alias, target] of Object.entries(PALACE_ALIASES)) {
      const at = text.indexOf(alias);
      if (at >= 0 && palaceNames.includes(target) && !mentioned.some((m) => m.name === target))
        mentioned.push({ name: target, at });
    }
    mentioned.sort((a, b) => a.at - b.at);
    const palaces = mentioned.map((m) => m.name);
    const stars = [...starPalace.keys()].filter((s) => text.includes(s));
    for (const s of stars) {
      const p = starPalace.get(s);
      if (p && !palaces.includes(p)) palaces.push(p);
    }

    const relations: ChartRelation[] = [];
    for (const s of chart.sihua) {
      const mut = s.mutagen.replace(/^化/, ""); // sihua.mutagen 形如「化禄」
      const hit = text.includes(`${s.star}化${mut}`)
        || (text.includes(`化${mut}`) && (text.includes(s.star) || text.includes(s.palace)));
      if (!hit) continue;
      if (!palaces.includes(s.palace)) palaces.push(s.palace);
      if (!stars.includes(s.star)) stars.push(s.star);
      const theme = PALACE_THEME[s.palace] ?? s.palace;
      const opposite = trinePalaces(chart, s.palace)[0];
      // 四化本身标注在落宫（徽标+星曜高亮），不虚构来源宫位；
      // 只有段落谈到对宫/相冲/相照时，才画落宫→对宫的因果箭头（如化忌冲命宫）。
      if (opposite && (mentioned.some((m) => m.name === opposite) || /冲|照|对宫/.test(text))) {
        if (!palaces.includes(opposite)) palaces.push(opposite);
        const oppTheme = PALACE_THEME[opposite] ?? opposite;
        relations.push({
          from: s.palace, to: opposite, kind: MUTAGEN_KIND[mut] ?? "lu",
          label: mut === "忌"
            ? `${s.star}化忌在${s.palace}，冲${opposite} → ${oppTheme}易有阻力、需留意课题`
            : `${s.star}化${mut}入${s.palace}，照${opposite} → ${MUTAGEN_EFFECT[mut]?.(oppTheme) ?? oppTheme}`,
        });
      } else {
        relations.push({
          from: s.palace, to: s.palace, kind: MUTAGEN_KIND[mut] ?? "lu",
          label: `${s.star}化${mut}入${s.palace} → ${MUTAGEN_EFFECT[mut]?.(theme) ?? theme}`,
        });
      }
    }
    if (/三方四正|会照|对宫|三合/.test(text)) {
      const focus = mentioned[0]?.name ?? "命宫";
      for (const other of trinePalaces(chart, focus)) {
        if (!palaces.includes(other)) palaces.push(other);
        relations.push({
          from: focus, to: other, kind: "trine",
          label: `${focus}三方四正会照${other}`,
        });
      }
    }
    return {
      section: i + 1, heading: sec.heading,
      palaces: palaces.slice(0, 6), stars: stars.slice(0, 8),
      relations: relations.slice(0, 4),
    };
  }).filter((a) => a.palaces.length > 0);
}

/* 开场摘要：结论卡 + 要点 chips，不再整段文字墙（渲染见 OpeningCard） */
function openingSummary(chart: Chart): { headline: string; points: { label: string; value: string }[] } {
  const ming = chart.palaces.find((p) => p.name === "命宫");
  const stars = ming?.majorStars.map((s) => s.name + (s.mutagen ? `化${s.mutagen}` : "")).join("、") || "无主星（借对宫）";
  const patterns = chart.patterns.map((p) => p.name).join("、");
  const h = chart.horoscope && !("error" in chart.horoscope) ? chart.horoscope : null;
  return {
    headline: `命宫${stars}${patterns ? `，成「${patterns}」格` : ""}`,
    points: [
      { label: "生年四化", value: chart.sihua.map((s) => `${s.star}${s.mutagen}→${s.palace}`).join("　") || "无" },
      ...(h ? [{
        label: "当前运限",
        value: `大限 ${h.decadal?.stemBranch ?? "-"} · ${h.atDate.slice(0, 4)} 流年 ${h.yearly?.stemBranch ?? "-"}`,
      }] : []),
      { label: "命盘", value: `${chart.lunarDate} · ${chart.fiveElementsClass} · 命宫在${chart.soulPalaceBranch}` },
    ],
  };
}

/* 合盘开场摘要：双人语境——双方命宫/夫妻宫 + 契合度与互照要点 */
function hemingOpeningSummary(chartA: Chart, chartB: Chart): { headline: string; points: { label: string; value: string }[] } {
  const starsOf = (c: Chart, palace: string) =>
    c.palaces.find((p) => p.name === palace)?.majorStars.map((x) => x.name).join("、") || "无主星（借对宫）";
  const compat = computeCompatibility(chartA, chartB);
  const topDims = [...compat.dims].sort((x, y) => y.score - x.score).slice(0, 2);
  const lowDim = [...compat.dims].sort((x, y) => x.score - y.score)[0];
  return {
    headline: `甲方命宫${starsOf(chartA, "命宫")} × 乙方命宫${starsOf(chartB, "命宫")}，契合度参考分 ${compat.overall}`,
    points: [
      { label: "夫妻宫", value: `甲方夫妻宫${starsOf(chartA, "夫妻宫")} · 乙方夫妻宫${starsOf(chartB, "夫妻宫")}` },
      { label: "合拍处", value: topDims.map((d) => `${d.name} ${d.score} 分`).join("　") },
      ...(lowDim ? [{ label: "要磨合", value: `${lowDim.name} ${lowDim.score} 分，是两个人最需要经营的一块` }] : []),
      ...(compat.notes.length ? [{ label: "互照", value: compat.notes.slice(0, 2).join("；") }] : []),
    ],
  };
}

/* ---------- 一期视觉：动画偏好 / 星空 / 联动飞线 / 格局条件 ---------- */

/** 动画开关：默认跟随 prefers-reduced-motion，用户选择存 localStorage。 */
function useAnimPref(): [boolean, (v: boolean) => void] {
  const [animOn, setAnimOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("ziwei-anim");
      if (saved === "on") return true;
      if (saved === "off") return false;
    } catch { /* 隐私模式等场景忽略 */ }
    return typeof window === "undefined"
      || !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const set = (v: boolean) => {
    setAnimOn(v);
    try { localStorage.setItem("ziwei-anim", v ? "on" : "off"); } catch { /* ignore */ }
  };
  return [animOn, set];
}

function AnimToggle({ animOn, onChange }: { animOn: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" aria-pressed={animOn} onClick={() => onChange(!animOn)}
      aria-label={`动画${animOn ? "已开启，点击关闭" : "已关闭，点击开启"}`}
      className="shrink-0 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--dim)] hover:border-[var(--gold)]">
      动画 {animOn ? "开" : "关"}
    </button>
  );
}

/** 背景星辰缓慢漂移，形态随主题变：墨蓝金星 / 朱砂红点 /
    青冥银星+右上弯月 / 暖米花瓣飘落。命宫主星对应一颗亮星呼吸闪烁。
    Canvas 实现，移动端减少星数，页面隐藏时暂停，动画关闭时只画静态一帧。 */
function Starfield({ animOn, soulStar }: { animOn: boolean; soulStar?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [theme] = useTheme();
  useEffect(() => {
    const pal = themeDef(theme).canvas;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let w = 0, h = 0;
    interface Star { x: number; y: number; r: number; vx: number; vy: number; tw: number; ph: number }
    let stars: Star[] = [];
    // 命宫主星亮星位置由星名哈希决定，同一张盘位置稳定
    let hash = 7;
    for (const ch of soulStar ?? "紫微") hash = (hash * 31 + ch.charCodeAt(0)) % 997;
    const soulPos = { x: 0.18 + (hash % 60) / 100, y: 0.1 + (hash % 23) / 100 };
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = w < 640 ? 70 : 140;
      stars = Array.from({ length: count }, (_, i) => ({
        x: ((i * 137.5) % 100) / 100 * w,
        y: ((i * 89.3 + 17) % 100) / 100 * h,
        r: 0.5 + ((i * 7) % 10) / 8,
        vx: (((i * 13) % 10) - 5) * 0.012,
        vy: (((i * 11) % 10) - 5) * 0.008,
        tw: 0.4 + ((i * 3) % 10) / 14,
        ph: (i * 0.7) % (Math.PI * 2),
      }));
    };
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      /* 青冥右上弯月：主界面也悬一轮月，与登录页银河呼应 */
      if (theme === "qingming") {
        const moonX = w * 0.90, moonY = h * 0.11, R = 17;
        const hg = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, R * 3.6);
        hg.addColorStop(0, "rgba(220,238,240,0.20)");
        hg.addColorStop(1, "rgba(220,238,240,0)");
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(moonX, moonY, R * 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(238,247,242,0.92)";
        ctx.beginPath();
        ctx.arc(moonX, moonY, R, -Math.PI * 0.31, Math.PI * 0.31, true);
        ctx.bezierCurveTo(moonX - R * 0.55, moonY + R * 0.55,
          moonX - R * 0.55, moonY - R * 0.55,
          moonX + R * 0.56, moonY - R * 0.83);
        ctx.closePath(); ctx.fill();
      }
      for (const s of stars) {
        if (animOn) {
          if (theme === "rice") {
            /* 花瓣：缓缓飘落 + 左右摇曳 */
            s.y += 0.22 + s.r * 0.16;
            s.x += Math.sin(t / 1400 + s.ph) * 0.35;
            if (s.y > h + 8) { s.y = -8; s.x = (s.x + w * 0.37) % w; }
            if (s.x > w + 8) s.x = -8; if (s.x < -8) s.x = w + 8;
          } else {
            s.x = (s.x + s.vx + w) % w;
            s.y = (s.y + s.vy + h) % h;
          }
        }
        const a = 0.35 + 0.52 * Math.abs(Math.sin(t / 1600 * s.tw + s.ph));
        const alpha = (animOn ? a : 0.52) * pal.alpha;
        if (theme === "rice") {
          /* 瓣形：旋转的椭圆花瓣，柔粉/杏色交替 */
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.rotate(s.ph + (animOn ? t / 2600 : 0));
          ctx.beginPath();
          ctx.ellipse(0, 0, s.r * 2.6, s.r * 1.5, 0, 0, Math.PI * 2);
          ctx.fillStyle = s.ph > Math.PI
            ? `rgba(226,150,140,${alpha * 0.85})`
            : `rgba(238,178,150,${alpha * 0.85})`;
          ctx.fill();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(s.x, s.y, theme === "cinnabar" ? s.r * 1.25 : s.r, 0, Math.PI * 2);
          ctx.fillStyle = theme === "cinnabar"
            ? `rgba(${s.ph > Math.PI ? "217,105,78" : pal.neutral},${alpha})`
            : `rgba(${pal.neutral},${alpha})`;
          ctx.fill();
        }
      }
      // 命宫主星亮星：金色呼吸 + 十字光芒（排盘前不显示，尚无命盘）
      if (!soulStar) return;
      const sx = soulPos.x * w, sy = soulPos.y * h;
      const pulse = animOn ? 0.65 + 0.35 * Math.sin(t / 900) : 0.85;
      const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, 26 * pulse);
      grad.addColorStop(0, `rgba(${pal.accent},${0.64 * pulse * pal.alpha})`);
      grad.addColorStop(1, `rgba(${pal.accent},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(sx, sy, 26 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = pal.bright; ctx.fill();
      ctx.strokeStyle = `rgba(${pal.accent},${0.70 * pulse * pal.alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx - 11 * pulse, sy); ctx.lineTo(sx + 11 * pulse, sy);
      ctx.moveTo(sx, sy - 11 * pulse); ctx.lineTo(sx, sy + 11 * pulse);
      ctx.stroke();
    };
    resize();
    if (!animOn) { draw(0); }
    else {
      const loop = (t: number) => { if (!document.hidden) draw(t); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
    }
    const onResize = () => { resize(); if (!animOn) draw(0); };
    window.addEventListener("resize", onResize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", onResize); };
  }, [animOn, soulStar, theme]);
  return <canvas ref={canvasRef} aria-hidden="true"
    className="pointer-events-none fixed inset-0 z-0 h-full w-full opacity-80" />;
}

/** hover 关键点卡时，从卡片到对应宫位画一条流动飞线（仅桌面双栏时）。 */
function LinkOverlay({ link }: { link: { cardKey: string; palace: string } | null }) {
  const [path, setPath] = useState("");
  useEffect(() => {
    if (!link || window.innerWidth < 1024) { setPath(""); return; }
    const measure = () => {
      const card = document.querySelector(`[data-link-card="${link.cardKey}"]`);
      const cell = document.querySelector(`[data-palace="${link.palace}"]`);
      if (!card || !cell) { setPath(""); return; }
      const c = card.getBoundingClientRect(), p = cell.getBoundingClientRect();
      const x1 = c.left, y1 = c.top + Math.min(28, c.height / 2);
      const x2 = p.right, y2 = p.top + p.height / 2;
      const bend = Math.max(40, Math.abs(x1 - x2) / 2);
      setPath(`M ${x1} ${y1} C ${x1 - bend} ${y1}, ${x2 + bend} ${y2}, ${x2} ${y2}`);
    };
    const raf = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [link]);
  if (!path) return null;
  return (
    <svg aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 h-full w-full">
      <path d={path} fill="none" stroke="var(--gold)" strokeWidth="1.6" opacity="0.35" />
      <path d={path} fill="none" stroke="var(--gold-bright)" strokeWidth="2"
        strokeDasharray="3 9" strokeLinecap="round" className="fly-line" />
      <circle r="3.5" fill="#f3d98b">
        <animateMotion dur="1.1s" repeatCount="indefinite" path={path} />
      </circle>
    </svg>
  );
}

const KNOWN_STARS = ["紫微", "天机", "太阳", "武曲", "天同", "廉贞", "天府", "太阴", "贪狼", "巨门",
  "天相", "天梁", "七杀", "破军", "左辅", "右弼", "文昌", "文曲", "天魁", "天钺",
  "禄存", "天马", "擎羊", "陀罗", "火星", "铃星", "地空", "地劫"];
interface PatternCondition { label: string; palace: string; star?: string }
/** 从格局说明解析成立条件（星曜/四化落宫），供徽章点击逐项点亮盘面。 */
function derivePatternConditions(chart: Chart, pattern: Chart["patterns"][number]): PatternCondition[] {
  const text = `${pattern.name} ${pattern.desc}`;
  const starPalace = new Map<string, string>();
  for (const p of chart.palaces)
    for (const s of [...p.majorStars, ...p.minorStars])
      if (!starPalace.has(s.name)) starPalace.set(s.name, p.name);
  const out: PatternCondition[] = [];
  const seen = new Set<string>();
  const push = (c: PatternCondition) => {
    const key = `${c.palace}|${c.star ?? ""}|${c.label}`;
    if (!seen.has(key)) { seen.add(key); out.push(c); }
  };
  // 简称展开：机月同梁/杀破狼等 desc 里的简称映射到全名
  const ALIAS: Record<string, string> = {
    "机月同梁": "天机太阴天同天梁", "杀破狼": "七杀破军贪狼",
    "辅弼": "左辅右弼", "昌曲": "文昌文曲", "魁钺": "天魁天钺",
    "羊陀": "擎羊陀罗", "空劫": "地空地劫", "府相": "天府天相",
    "紫府": "紫微天府", "日月": "太阳太阴", "禄马": "禄存天马",
  };
  let expanded = text;
  for (const [alias, full] of Object.entries(ALIAS))
    if (expanded.includes(alias)) expanded += full;
  for (const star of KNOWN_STARS) {
    if (!expanded.includes(star)) continue;
    const palace = starPalace.get(star);
    if (palace) push({ label: `${star}在${palace}`, palace, star });
  }
  for (const s of chart.sihua) {
    if (expanded.includes(s.mutagen))
      push({ label: `${s.star}${s.mutagen}入${s.palace}`, palace: s.palace, star: s.star });
  }
  for (const p of chart.palaces)
    if (expanded.includes(p.name)) push({ label: p.name, palace: p.name });
  return out.slice(0, 6);
}

export function App() {
  const [birth, setBirth] = useState<Birth | null>(null);
  const [chart, setChart] = useState<Chart | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [pending, setPending] = useState("");
  const [selectedPalace, setSelectedPalace] = useState("命宫");
  const [chartOpen, setChartOpen] = useState(true);
  const [annotations, setAnnotations] = useState<ChartAnnotation[]>([]);
  const [activeSection, setActiveSection] = useState<number | null>(null);
  const [activeMsgId, setActiveMsgId] = useState<number | null>(null);
  const [pulseKey, setPulseKey] = useState(0);
  const [phase, setPhase] = useState(0);
  const [animOn, setAnimOn] = useAnimPref();
  const [entering, setEntering] = useState(false);
  const [flippedPalace, setFlippedPalace] = useState<string | null>(null);
  const [flipKey, setFlipKey] = useState(0);
  const [activePattern, setActivePattern] = useState<string | null>(null);
  const [patternStep, setPatternStep] = useState(0);
  const [hoverAnn, setHoverAnn] = useState<ChartAnnotation | null>(null);
  const [hoverLink, setHoverLink] = useState<{ cardKey: string; palace: string } | null>(null);
  const [syncSection, setSyncSection] = useState<{ msgId: number; section: number } | null>(null);
  // 二期理解力：时间轴 / 热力 / 双盘
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [timelineError, setTimelineError] = useState(false);
  const [timelineKey, setTimelineKey] = useState(0);
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
  const [heatOn, setHeatOn] = useState(false);
  const [overlayOn, setOverlayOn] = useState(true);
  const [dualMode, setDualMode] = useState<"side" | "overlay">("side");
  // 三期传播留存：合盘伙伴 / 音效
  const [partner, setPartner] = useState<{ birth: Birth; chart: Chart } | null>(null);
  const [hemingSide, setHemingSide] = useState<"a" | "b">("a");
  // 七期：四化因果链当前追踪星曜（点宫位翻牌/对话按钮都可带入，默认化忌星在服务端兜底）
  const [chainStar, setChainStar] = useState("");
  // 基础能力：流派切换 + 时间层选择器（大限/流年/流月/流日/流时）
  const [school, setSchool] = useState<SchoolLens>("sanhe");
  const [layerSel, setLayerSel] = useState<LayerSelection>(() => {
    const now = new Date();
    let lunarMonth = 1, lunarDay = 1;
    try {
      const parts = new Intl.DateTimeFormat("zh-CN-u-ca-chinese",
        { month: "numeric", day: "numeric" }).formatToParts(now);
      lunarMonth = Number(parts.find((x) => x.type === "month")?.value) || 1;
      lunarDay = Number(parts.find((x) => x.type === "day")?.value) || 1;
    } catch { /* 兜底正月初一 */ }
    return { layer: "yearly", year: now.getFullYear(), lunarMonth, lunarDay,
      hourIndex: Math.floor(((now.getHours() + 1) % 24) / 2) };
  });
  const [layerResult, setLayerResult] = useState<TimeLayersResult | null>(null);
  const [layerLoading, setLayerLoading] = useState(false);
  // 五期：飞星模拟器当前推演宫位（点宫位翻牌/对话按钮都可带入）
  const [flyPalace, setFlyPalace] = useState("命宫");
  // 输入框「+」工具菜单（分组选择，结果卡片进对话流）
  const [plusOpen, setPlusOpen] = useState(false);
  // 师承模式独立教学空间（入口三模式之一，不再是对话流工具卡）：
  // 打开时整页切换到案例库/课程/实例对照/进度，返回时对话与命盘原样保留
  const [mentorOpen, setMentorOpen] = useState(false);
  const enterMentor = () => { setPlusOpen(false); setMentorOpen(true); };
  // 大脑模式开关（五层骨架+分步权衡+置信度+案例类比），选择按账号保存
  const [brainOn, setBrainOn] = useState<boolean>(() => readData("brain") === "on");
  const setBrain = (v: boolean) => {
    setBrainOn(v);
    writeData("brain", v ? "on" : "off");
  };
  // 用户账号：登录界面 + 每用户单独管理（数据按账号隔离；
  // 游客只能体验一次：排盘 + 一次完整解读，数据不保存，见 guest-trial.ts）
  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [guest, setGuest] = useState(false);
  const [trialUsed, setTrialUsed] = useState<boolean>(() => guestTrialUsed());
  const [guideFlash, setGuideFlash] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState("");
  // 新用户功能引导：首次进入分步高亮（排盘→命盘→对话→工具→时间层→大脑），
  // 完成/跳过后不再打扰（登录按账号存、游客存本机），可重看。见 onboarding.tsx
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [tourWaitingCast, setTourWaitingCast] = useState(false);
  const tourCheckedRef = useRef("");
  // 最近一轮对话解读的调用工厂（带 brain 参数），供「一键双版对比」同题重跑两版
  const lastTurnRef = useRef<{ askText: string; call: (brain: boolean) => Promise<Reasoning> } | null>(null);
  const [soundOn, setSoundOn] = useSoundPref();
  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;
  const scrollRef = useRef<HTMLDivElement>(null);
  const chartWrapRef = useRef<HTMLElement>(null);
  const retryRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    // 开场卡不自动滚底（避免标题被顶掉），有新问答/工具卡后才跟随滚动
    if (!pending && !messages.some((m) => m.role === "user")
      && messages.filter((m) => m.tool).length <= 1) return;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  // 八期命理档案馆：历次解读结论自动本地归档（不含出生信息原文）
  const archivedRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    for (const m of messages) {
      if (m.reasoning && !archivedRef.current.has(m.id)) {
        archivedRef.current.add(m.id);
        archiveReasoning(m.reasoning);
      }
    }
  }, [messages]);

  // 真实分析过程感知：查图谱 → 看结构 → AI 推理成文
  useEffect(() => {
    if (!pending) { setPhase(0); return; }
    const phases = ["正在查图谱依据", "正在看三方四正与四化落点", "AI 正在综合推理成文"];
    const t = setInterval(() => setPhase((v) => Math.min(v + 1, phases.length - 1)), 2600);
    return () => clearInterval(t);
  }, [pending]);

  // 排盘入场动画约 2.6 秒，可跳过，不阻塞数据与对话
  useEffect(() => {
    if (!entering) return;
    const t = setTimeout(() => setEntering(false), 2600);
    return () => clearTimeout(t);
  }, [entering]);

  // 二期：排盘后推算整个人生大限/流年时间轴（出生信息只在请求内计算，不保存）
  useEffect(() => {
    if (!birth || partner) return; // 合盘模式不拉单人时间轴
    let alive = true;
    setTimeline(null); setTimelineError(false);
    api.fortuneTimeline(birth)
      .then((t) => { if (alive) { setTimeline(t); setSelectedYear(t.currentYear); } })
      .catch(() => { if (alive) setTimelineError(true); });
    return () => { alive = false; };
  }, [birth, timelineKey, partner]);

  // 排盘后默认拉当前时间层（今年流年）叠加盘面（点选只叠加，不跑 AI 解读）
  useEffect(() => {
    if (!birth || partner) return;
    let alive = true;
    setLayerResult(null);
    api.timeLayers({ ...birth, school, ...layerSel, interpret: false, history: [] })
      .then((r) => { if (alive) setLayerResult(r); })
      .catch(() => { /* 叠加失败保留流年叠加 */ });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [birth, partner]);

  // 格局徽章：成立条件逐项点亮（每 650ms 一项，动画关闭时直接全亮）
  useEffect(() => {
    if (!activePattern || !chart) return;
    const pattern = chart.patterns.find((p) => p.name === activePattern);
    if (!pattern) return;
    const total = derivePatternConditions(chart, pattern).length;
    if (!animOn) { setPatternStep(total); return; }
    setPatternStep(1);
    if (total <= 1) return;
    const t = setInterval(() =>
      setPatternStep((v) => {
        if (v >= total) { clearInterval(t); return v; }
        return v + 1;
      }), 650);
    return () => clearInterval(t);
  }, [activePattern, chart, animOn]);

  const startChart = (b: Birth, c: Chart, p?: { birth: Birth; chart: Chart }) => {
    // 功能引导第一步等排盘：盘一排好自动续到「看命盘」步
    if (tourWaitingCast) { setTourWaitingCast(false); setTourStep(1); }
    setBirth(b); setChart(c); setPartner(p ?? null); setHemingSide("a");
    setPlusOpen(false);
    setSelectedPalace("命宫"); setChartOpen(true); setFlyPalace("命宫");
    if (soundRef.current) playCastSound();
    setFlippedPalace(null); setActivePattern(null);
    setAnnotations([]); setActiveSection(null); setActiveMsgId(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setEntering(animOn);
    // 合盘开场即在对话流里附合盘雷达卡（双人内容只谈双人，不混单人工具）
    setMessages(p
      ? [{ id: nextId(), role: "agent", opening: c },
         { id: nextId(), role: "agent", tool: "heming" as ToolKey }]
      : [{ id: nextId(), role: "agent", opening: c }]);
  };
  const reset = () => {
    setBirth(null); setChart(null); setMessages([]); setPending("");
    setAnnotations([]); setActiveSection(null); setActiveMsgId(null);
    setEntering(false); setFlippedPalace(null); setActivePattern(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setTimeline(null); setTimelineError(false); setHeatOn(false);
    setPartner(null); setPlusOpen(false); setMentorOpen(false);
  };

  // 账号：打开页面先恢复会话（保持登录），数据作用域切到该用户并拉回账号数据
  useEffect(() => {
    let alive = true;
    const token = getToken();
    if (!token) { setAuthChecking(false); return; }
    api.authMe({ token })
      .then(async (r) => {
        if (!alive) return;
        if (r.user) {
          setScope(r.user.id);
          const migrated = await hydrateUserData();
          if (!alive) return;
          setBrainOn(readData("brain") === "on");
          setUser(r.user);
          if (migrated) setAuthNotice("已把本机原有的账本/档案等数据迁入你的账号，之后换设备登录也能看到。");
        } else {
          setToken("");
          setScope(null);
        }
      })
      .catch(() => { /* 校验失败按未登录处理，落到登录界面 */ })
      .finally(() => { if (alive) setAuthChecking(false); });
    return () => { alive = false; };
  }, []);

  // 游客一次解读完成/被拦截时，亮起注册引导横幅（计次在 api 层统一结算）
  useEffect(() => subscribeGuestTrial((event) => {
    setTrialUsed(true);
    if (event === "blocked") setGuideFlash(true);
  }), []);
  useEffect(() => {
    if (!guideFlash) return;
    const t = setTimeout(() => setGuideFlash(false), 1800);
    return () => clearTimeout(t);
  }, [guideFlash]);

  // 功能引导：登录/游客进入后首次自动开始（每身份只判一次），完成过不再打扰
  const tourIdentity = user ? `u:${user.id}` : guest ? "guest" : "";
  useEffect(() => {
    if (!tourIdentity || tourCheckedRef.current === tourIdentity) return;
    tourCheckedRef.current = tourIdentity;
    const done = tourIdentity === "guest"
      ? guestTourDone() : readData("tour") === "done";
    if (!done) { setChartOpen(true); setTourStep(0); }
  }, [tourIdentity]);

  const finishTour = () => {
    if (user) writeData("tour", "done");
    else markGuestTourDone();
    setTourStep(null);
    setTourWaitingCast(false);
  };
  const replayTour = () => {
    setAccountOpen(false);
    setPlusOpen(false);
    setChartOpen(true);
    setTourWaitingCast(false);
    setTourStep(0);
  };
  const tourNext = () => {
    if (tourStep === null) return;
    // 第一步还没排盘：先收起遮罩让用户填生日，排好后自动续下一步
    if (tourStep === 0 && !chart) { setTourWaitingCast(true); return; }
    if (tourStep >= TOUR_STEPS.length - 1) { finishTour(); return; }
    setTourStep(tourStep + 1);
  };
  const tourExampleCast = async () => {
    try {
      const { chart: c } = await api.castChart(EXAMPLE);
      setTourWaitingCast(false);
      startChart(EXAMPLE, c);
      setTourStep(1);
    } catch { /* 排盘失败留在第一步，可自己填生日或跳过 */ }
  };

  const handleAuthed = async (u: AuthUser, token: string, persist: boolean) => {
    setGuestMode(false);
    clearGuestData();
    setToken(token, persist);
    setScope(u.id);
    const migrated = await hydrateUserData();
    // 本会话刚以游客身份看完引导又注册/登录：完成状态带进账号，不重复打扰
    if (guestTourDoneInSession() && readData("tour") !== "done")
      writeData("tour", "done");
    setBrainOn(readData("brain") === "on");
    reset();
    setGuest(false);
    setUser(u);
    setAuthNotice(migrated
      ? "已把本机原有的账本/档案等数据迁入你的账号，之后换设备登录也能看到。"
      : `欢迎回来，${u.displayName}。你的数据只保存在自己的账号下。`);
  };
  const handleGuest = () => {
    if (guestTrialUsed()) { setTrialUsed(true); return; }
    clearGuestData();
    setScope(null);
    setGuestMode(true);
    setBrainOn(readData("brain") === "on");
    reset();
    setTrialUsed(false);
    setGuest(true);
    setAuthNotice("");
  };
  // 离开游客模式去注册/登录：游客数据不保存，直接清掉
  const exitGuestToLogin = () => {
    setGuestMode(false);
    clearGuestData();
    reset();
    setGuest(false);
    setAuthNotice("");
    setTourStep(null); setTourWaitingCast(false); tourCheckedRef.current = "";
  };
  // 游客一次解读已用完时拦下新的解读/工具，亮起注册引导；登录用户不受限
  const blockGuestReading = (): boolean => {
    if (!guest || !guestTrialUsed()) return false;
    setTrialUsed(true);
    setGuideFlash(true);
    setPlusOpen(false);
    return true;
  };
  const handleLogout = () => {
    const token = getToken();
    if (token) void api.authLogout({ token }).catch(() => { /* 忽略 */ });
    setGuestMode(false);
    clearGuestData();
    clearScopeCache();
    setToken("");
    setScope(null);
    setUser(null);
    setGuest(false);
    setAccountOpen(false);
    setAuthNotice("");
    setTourStep(null); setTourWaitingCast(false); tourCheckedRef.current = "";
    reset();
  };
  const pickSavedChart = async (b: BirthLike) => {
    const { chart: c } = await api.castChart(b);
    startChart(b, c);
  };
  const accountPanel = accountOpen && user ? (
    <AccountPanel user={user}
      currentBirth={!partner && birth ? birth : null}
      onClose={() => setAccountOpen(false)}
      onUserChange={setUser}
      onLogout={handleLogout}
      onReplayTour={replayTour}
      onPickSaved={pickSavedChart} />
  ) : null;

  const tourDef = tourStep !== null ? TOUR_STEPS[tourStep] : undefined;
  const tourOverlay = tourStep !== null && tourDef ? (
    tourWaitingCast ? (
      <TourWaitingChip onSkip={finishTour} />
    ) : (
      <TourOverlay step={tourStep} total={TOUR_STEPS.length} def={tourDef}
        nextLabel={tourStep === 0 && !chart ? "我来排盘 →"
          : tourStep >= TOUR_STEPS.length - 1 ? "开始使用" : "下一步"}
        extraAction={tourStep === 0 && !chart
          ? { label: "用示例盘走完", run: () => void tourExampleCast() } : null}
        onNext={tourNext}
        onBack={() => setTourStep((s) => (s !== null && s > 0 ? s - 1 : s))}
        onSkip={finishTour} />
    )
  ) : null;

  const runTurn = async (askText: string, label: string, call: (brain: boolean) => Promise<Reasoning>) => {
    if (blockGuestReading()) return;
    lastTurnRef.current = { askText, call };
    if (pending || !chart) return;
    // 新一轮问答：旧标注先清除，回答回来后按新段落重新标注盘面
    setAnnotations([]); setActiveSection(null); setActiveMsgId(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setMessages((prev) => [...prev, { id: nextId(), role: "user", text: askText }]);
    setPending(label);
    retryRef.current = () => void runTurn(askText, label, call);
    try {
      const reasoning = await call(brainOn);
      const msgId = nextId();
      const ann = deriveAnnotations(chart, reasoning);
      setAnnotations(ann);
      setActiveSection(ann[0]?.section ?? null);
      setActiveMsgId(msgId);
      setPulseKey((k) => k + 1);
      setMessages((prev) => [...prev, { id: msgId, role: "agent", reasoning }]);
      if (soundRef.current) playAnswerSound();
    } catch {
      setMessages((prev) => [...prev, {
        id: nextId(), role: "agent", error: true,
        text: "这一轮查图失败了（可能是图谱首次加载较慢）。点下方重试，或换个问法。",
      }]);
    } finally { setPending(""); }
  };

  if (authChecking)
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <Starfield animOn={animOn} />
        <main className="relative z-10 mx-auto flex min-h-dvh-safe w-full max-w-md flex-col items-center justify-center px-5 pb-safe">
          <div aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full border border-[var(--gold)] font-ziwei-serif text-2xl font-black text-[var(--gold)]">
            紫微
          </div>
          <p className="mt-4 text-sm text-[var(--dim)]" aria-live="polite">正在恢复登录状态…</p>
        </main>
      </div>
    );
  if (!user && !guest)
    return <LoginScreen starfield={<Starfield animOn={animOn} />}
      onAuthed={(u, token, persist) => void handleAuthed(u, token, persist)}
      onGuest={handleGuest} guestTrialUsed={trialUsed} />;
  // 师承模式独立教学空间：未排盘也可直接进（实例盘用示例盘，空间内可换自己的盘）；
  // 已排盘时实例盘用当前命盘（合盘用甲方盘），返回后对话原样保留
  if (mentorOpen)
    return (
      <div data-anim={animOn ? "on" : "off"}>
        <MentorSpace
          initialBirth={birth}
          initialChart={chart}
          instanceLabel={partner ? "甲方命盘" : "你的命盘"}
          exitLabel={birth ? "返回对话" : "返回入口"}
          guest={guest}
          guestTrialUsed={trialUsed}
          onExit={() => setMentorOpen(false)}
          onLogin={guest ? exitGuestToLogin : undefined} />
      </div>
    );
  if (!birth || !chart)
    return (
      <>
        {accountPanel}
        <BirthEntry onCast={startChart} onEnterMentor={enterMentor}
          animOn={animOn} onAnimChange={setAnimOn}
          soundOn={soundOn} onSoundChange={setSoundOn}
          user={user} notice={authNotice}
          onOpenAccount={() => setAccountOpen(true)}
          onBackToLogin={exitGuestToLogin}
          onReplayTour={replayTour}
          savedCharts={user ? <SavedChartsSection onPick={pickSavedChart} /> : null} />
        {tourOverlay}
      </>
    );

  const history = messages.slice(-8).flatMap((m) => {
    const text = m.role === "user" ? m.text
      : m.reasoning ? `${m.reasoning.title}：${m.reasoning.conclusion.slice(0, 600)}` : m.text;
    return text ? [{ role: m.role, text }] : [];
  });
  const askTopic = (t: (typeof TOPICS)[number]) =>
    void runTurn(t.ask, `「${t.label}」`,
      async (brain) => (await api.analyzeTopic({ ...birth, topic: t.topic, history, brain })).reasoning);
  const explainPalace = (name: string) => {
    setSelectedPalace(name);
    if (partner) {
      const side = hemingSide === "a" ? "甲方" : "乙方";
      analyzeHeming("overview", `双盘看${name}`,
        `结合我们两个人的双盘，讲讲${side}的${name}对两个人相处的影响：与对方命宫、夫妻宫如何互动`);
      return;
    }
    void runTurn(`讲讲我的${name}`, `「${name}」`,
      async (brain) => (await api.explainPalace({ ...birth, palace: name, history, brain })).reasoning);
  };
  // 点宫位：轻微翻牌展开详解（不打断对话），并同步高亮涉及该宫的关键点卡
  const flipPalace = (name: string) => {
    setSelectedPalace(name);
    setFlippedPalace(name);
    setFlipKey((k) => k + 1);
    setChartOpen(true);
    const hit = annotations.find((a) => a.palaces.includes(name));
    if (hit && activeMsgId !== null) {
      setActiveSection(hit.section);
      setSyncSection({ msgId: activeMsgId, section: hit.section });
      setPulseKey((k) => k + 1);
      requestAnimationFrame(() => {
        document.querySelector(`[data-link-card="${activeMsgId}-${hit.section - 1}"]`)
          ?.scrollIntoView({ behavior: animOn ? "smooth" : "auto", block: "nearest" });
      });
    }
  };
  const analyzeHeming = (focus: HemingFocus, label: string, question?: string) => {
    if (!partner) return;
    void runTurn(question ?? `帮我们做一次${label}`, `「${label}」`,
      async (brain) => (await api.analyzeHeming({
        a: birth, b: partner.birth, focus, question, history, brain,
      })).reasoning);
  };
  // 多流派对照：直接在 AI 对话里出三派对照答案（天纪/飞星/三合+异同对照），
  // 不再打开底部抽屉面板。点功能按钮即出命盘总览对照；带问题则就该问题对照。
  const askSchools = (question?: string, askText?: string) => {
    if (blockGuestReading()) return;
    if (pending || partner) return;
    const userText = askText ?? (question ? `多流派对照：${question}` : "多流派对照");
    setAnnotations([]); setActiveSection(null); setActiveMsgId(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setMessages((prev) => [...prev, { id: nextId(), role: "user", text: userText }]);
    setPending("「多流派对照」");
    retryRef.current = () => askSchools(question, askText);
    void (async () => {
      try {
        const result = await api.compareSchools({
          ...birth, question: question?.trim() || undefined, history,
        });
        const msgId = nextId();
        const ann = deriveAnnotations(chart, result.reasoning);
        setAnnotations(ann);
        setActiveSection(ann[0]?.section ?? null);
        setActiveMsgId(msgId);
        setPulseKey((k) => k + 1);
        setMessages((prev) => [...prev, {
          id: msgId, role: "agent", reasoning: result.reasoning, schools: result,
        }]);
        if (soundRef.current) playAnswerSound();
      } catch {
        setMessages((prev) => [...prev, {
          id: nextId(), role: "agent", error: true,
          text: "多流派对照失败了（可能是图谱首次加载较慢）。点下方重试，或换个问法。",
        }]);
      } finally { setPending(""); }
    })();
  };
  // 六期一事一断：直接在 AI 对话里出结构化结果卡+三层回答，不跳面板
  const askOneMatter = (matter: string, horizonYears = 3) => {
    if (blockGuestReading()) return;
    if (pending || partner) return;
    const userText = `一事一断：${matter.trim()}`;
    setAnnotations([]); setActiveSection(null); setActiveMsgId(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setMessages((prev) => [...prev, { id: nextId(), role: "user", text: userText }]);
    setPending("「一事一断」");
    retryRef.current = () => askOneMatter(matter, horizonYears);
    void (async () => {
      try {
        const result = await api.oneMatter({
          ...birth, matter: matter.trim(), horizonYears, history,
        });
        const msgId = nextId();
        const ann = deriveAnnotations(chart, result.reasoning);
        setAnnotations(ann);
        setActiveSection(ann[0]?.section ?? null);
        setActiveMsgId(msgId);
        setPulseKey((k) => k + 1);
        setMessages((prev) => [...prev, {
          id: msgId, role: "agent", reasoning: result.reasoning, oneMatter: result,
        }]);
        if (soundRef.current) playAnswerSound();
      } catch {
        setMessages((prev) => [...prev, {
          id: nextId(), role: "agent", error: true,
          text: "一事一断推演失败了（可能是图谱首次加载较慢）。点下方重试，或换个说法。",
        }]);
      } finally { setPending(""); }
    })();
  };
  // 七期命理师会诊：直接在 AI 对话里出三轮发言（立论→质证→表态）+共识结论，
  // 每条发言引用图谱原文；追问即新一轮会诊（带对话历史）。
  const askConsult = (question?: string, askText?: string) => {
    if (blockGuestReading()) return;
    if (pending || partner) return;
    const userText = askText ?? (question ? `命理师会诊：${question}` : "命理师会诊");
    setAnnotations([]); setActiveSection(null); setActiveMsgId(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setMessages((prev) => [...prev, { id: nextId(), role: "user", text: userText }]);
    setPending("「命理师会诊」");
    retryRef.current = () => askConsult(question, askText);
    void (async () => {
      try {
        const result = await api.consultMasters({
          ...birth, question: question?.trim() || undefined, history,
        });
        const msgId = nextId();
        const ann = deriveAnnotations(chart, result.reasoning);
        setAnnotations(ann);
        setActiveSection(ann[0]?.section ?? null);
        setActiveMsgId(msgId);
        setPulseKey((k) => k + 1);
        setMessages((prev) => [...prev, {
          id: msgId, role: "agent", reasoning: result.reasoning, consult: result,
        }]);
        if (soundRef.current) playAnswerSound();
      } catch {
        setMessages((prev) => [...prev, {
          id: nextId(), role: "agent", error: true,
          text: "命理师会诊失败了（可能是图谱首次加载较慢）。点下方重试，或换个议题。",
        }]);
      } finally { setPending(""); }
    })();
  };
  const openChain = (star?: string) => {
    if (star) setChainStar(star);
    openFeature("chain");
  };
  const askFree = (q: string) => {
    // 师承模式是独立教学空间（案例库可浏览），不算一轮解读，先于游客拦截与合盘分流
    if (/^师承模式$|进入师承|师承空间|案例库/.test(q.trim())) { enterMentor(); return; }
    if (blockGuestReading()) return;
    // 合盘模式下所有问题都走合盘推理（双盘+合盘图谱依据），不回单人分析
    if (partner) {
      // 六期关系时间线：输入提到直接打开对应面板
      if (/关系时间线|哪年最甜|哪年最难|未来10年.*关系|关系.*未来/.test(q)) {
        openFeature("reltime");
        return;
      }
      if (/合盘雷达|双盘互照|互照连线/.test(q)) { openFeature("heming"); return; }
      if (/合盘海报|海报/.test(q)) { openFeature("more"); return; }
      const focus: HemingFocus = /财|钱|创业|工作|事业|买房|管钱/.test(q) ? "wealth"
        : /沟通|吵架|说话|理解|冷战/.test(q) ? "communication"
        : /今年|明年|时机|结婚|婚|流年|运势/.test(q) ? "yearly"
        : /感情|喜欢|爱|契合|合不合|长久|分手/.test(q) ? "love"
        : "overview";
      analyzeHeming(focus, "合盘追问", q);
      return;
    }
    // 师承模式独立教学空间：输入提到直接进入（不再是对话流工具卡）
    if (/师承|倪师课堂|学紫微|跟.*学.*紫微|案例库|测验小题/.test(q)) { enterMentor(); return; }
    // 九期专业向子集其余工具：日记/分叉/放映厅，输入提到直接打开对应工具卡
    if (/情绪.*日记|心情日记|运势日记|记录心情|心情.*运势/.test(q)) { openFeature("mood"); return; }
    if (/人生分叉|分叉模拟|两条路|两个选择.*推演|抉择推演/.test(q)) { openFeature("fork"); return; }
    if (/流年放映厅|未来10年|未来十年|逐年推演|关键年/.test(q)) { openFeature("theater"); return; }
    // 八期实战与留存：输入提到直接打开对应工具卡
    if (/事业命盘地图|事业地图|适合什么行业|适合.*行业|事业高峰/.test(q)) { openFeature("career"); return; }
    if (/财运周期|进财窗口|破财.*年|财运.*曲线/.test(q)) { openFeature("wealth"); return; }
    if (/健康宫位图|疾厄宫.*部位|身体部位.*提醒/.test(q)) { openFeature("healthmap"); return; }
    if (/家族命盘树|家族树|家人.*命盘/.test(q)) { openFeature("family"); return; }
    if (/贵人雷达|贵人.*方位|贵人.*时机|我的贵人/.test(q)) { openFeature("noble"); return; }
    if (/预测账本|断语账本|命中率/.test(q)) { openFeature("ledger"); return; }
    if (/年度报告|流年全景|今年.*报告/.test(q)) { openFeature("annual"); return; }
    if (/命理档案馆|档案馆|历次解读|解读档案/.test(q)) { openFeature("archive"); return; }
    // 输入里提到多流派/三派对照，直接在对话里出三派对照答案
    if (/多流派|流派对照|三派对照|天纪.*飞星|飞星.*三合/.test(q)) {
      askSchools(q, q);
      return;
    }
    // 七期专业天花板：会诊进对话，图鉴/因果链/应期到月/大限交接开对应面板
    if (/会诊|三位老师|命理师|围桌/.test(q)) {
      askConsult(q, q);
      return;
    }
    if (/格局图鉴|活体图鉴|图鉴/.test(q)) { openFeature("atlas"); return; }
    if (/因果链|谁生它|它冲谁/.test(q)) {
      const starHit = chart.palaces.flatMap((x) => [...x.majorStars, ...x.minorStars])
        .find((x) => q.includes(x.name));
      openChain(starHit?.name);
      return;
    }
    if (/应期到月|精确到月|哪个月.*应|应期.*月/.test(q)) { openFeature("monthly"); return; }
    if (/大限交接|换大限|交接年/.test(q)) { openFeature("handover"); return; }
    // 五期推演决策工具：输入提到飞星/决策沙盘/择日/运势预警，直接打开对应面板
    if (/飞星模拟|飞星/.test(q)) {
      const palaceHit = chart.palaces.find((x) => q.includes(x.name));
      if (palaceHit) setFlyPalace(palaceHit.name);
      openFeature("flying");
      return;
    }
    if (/决策沙盘|纠结/.test(q)) { openFeature("decision"); return; }
    if (/择日|吉日|选日子|挑日子/.test(q)) { openFeature("zeri"); return; }
    if (/运势预警|预警/.test(q)) { openFeature("warning"); return; }
    // 六期看命人需求：化忌溯源/一事一断/断语鉴定/每日晨报
    const oneMatterHit = q.match(/一事一断[:：]?\s*(.*)/);
    if (oneMatterHit) {
      const matter = (oneMatterHit[1] ?? "").trim();
      if (matter) askOneMatter(matter);
      else openFeature("onematter");
      return;
    }
    if (/化忌溯源|为什么这么倒霉|最近.*倒霉|何时转运|什么时候转运/.test(q)) {
      openFeature("ji");
      return;
    }
    if (/断语鉴定|鉴定.*断语|别人说我|有人说我|算命的说/.test(q)) {
      openFeature("duanyu");
      return;
    }
    if (/每日晨报|晨报/.test(q)) { openFeature("morning"); return; }
    if (/时间轴|人生K线|K线/.test(q)) { openFeature("fortune"); return; }
    if (/每日运势卡|运势卡/.test(q)) { openFeature("daily"); return; }
    if (/双盘对照|双盘/.test(q)) { openFeature("dual"); return; }
    if (/命盘海报|海报/.test(q)) { openFeature("more"); return; }
    if (/应期推演|应期/.test(q)) { openFeature("yingqi"); return; }
    // 传用户本地日期：问「今天运势」时服务端按此推算流日，与每日运势卡同一口径
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const layerCtx = layerResult
      ? `【当前选中${layerResult.label}层：${layerResult.dateLabel}，${layerResult.school === "feixing" ? "飞星" : layerResult.school === "sihua" ? "四化" : "三合"}视角，请结合该层运限】`
      : "";
    void runTurn(q, "追问",
      async (brain) => (await api.askAgent({ question: layerCtx + q, ...birth, today, history, brain })).reasoning);
  };
  // 一键双版对比：同一问题原模式与大脑模式各跑一版，并排呈现让用户判好坏。
  // 没有上一轮问题时用命盘分析（合盘用合盘总览）作对比题。
  const compareBrain = () => {
    if (blockGuestReading()) return;
    if (pending || !chart) return;
    const fallback = partner
      ? { askText: "帮我们做一次合盘总览", call: async (brain: boolean) =>
          (await api.analyzeHeming({ a: birth, b: partner.birth, focus: "overview", history, brain })).reasoning }
      : { askText: "帮我做一次命盘分析", call: async (brain: boolean) =>
          (await api.analyzeTopic({ ...birth, topic: "overview", history, brain })).reasoning };
    const turn = lastTurnRef.current ?? fallback;
    setAnnotations([]); setActiveSection(null); setActiveMsgId(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setMessages((prev) => [...prev,
      { id: nextId(), role: "user", text: `双版对比（原模式 vs 大脑模式）：${turn.askText}` }]);
    setPending("「双版对比」");
    retryRef.current = () => compareBrain();
    void (async () => {
      try {
        const [plain, brain] = await Promise.all([turn.call(false), turn.call(true)]);
        const msgId = nextId();
        const ann = deriveAnnotations(chart, brain.brain ? brain : plain);
        setAnnotations(ann);
        setActiveSection(ann[0]?.section ?? null);
        setActiveMsgId(msgId);
        setPulseKey((k) => k + 1);
        setMessages((prev) => [...prev, {
          id: msgId, role: "agent", reasoning: brain,
          compare: { question: turn.askText, plain, brain },
        }]);
        if (soundRef.current) playAnswerSound();
      } catch {
        setMessages((prev) => [...prev, {
          id: nextId(), role: "agent", error: true,
          text: "双版对比生成失败了（可能是图谱首次加载较慢）。点下方重试。",
        }]);
      } finally { setPending(""); }
    })();
  };
  // 点关键点 → 盘面只标注该点涉及的宫位/因果（不抢滚动，用户想看再点「看盘面」）
  const selectSection = (msgId: number, reasoning: Reasoning, sectionIdx: number) => {
    setAnnotations(deriveAnnotations(chart, reasoning));
    setActiveSection(sectionIdx + 1);
    setActiveMsgId(msgId);
    setPulseKey((k) => k + 1);
    setChartOpen(true);
  };
  // hover/聚焦关键点卡 → 左侧宫位同步亮起 + 飞线连接；离开恢复点击选中的标注
  const hoverSection = (msgId: number, reasoning: Reasoning, sectionIdx: number | null) => {
    if (sectionIdx === null) { setHoverAnn(null); setHoverLink(null); return; }
    const ann = deriveAnnotations(chart, reasoning).find((a) => a.section === sectionIdx + 1);
    setHoverAnn(ann ?? null);
    const palace = ann?.palaces[0];
    setHoverLink(palace ? { cardKey: `${msgId}-${sectionIdx}`, palace } : null);
  };
  const showChart = () => {
    setChartOpen(true);
    requestAnimationFrame(() =>
      chartWrapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  // 方案一：工具结果以卡片嵌入对话流（可展开/收起），命盘常驻左栏同步联动；
  // 同一工具已在流末尾时不重复推卡，只滚过去
  const openFeature = (tab: ToolKey) => {
    if (blockGuestReading()) return;
    setPlusOpen(false);
    setChartOpen(true);
    setMessages((prev) => {
      if (prev[prev.length - 1]?.tool === tab) return prev;
      return [...prev, { id: nextId(), role: "agent" as const, tool: tab }];
    });
    requestAnimationFrame(() =>
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: animOn ? "smooth" : "auto" }));
  };
  const enterLinked = () => openFeature("fortune");

  // 二期：一键分析选定年份 / 选定大限（走同一图谱+大模型链路，运限参照切换到该年）
  const analyzeYear = (year: number) => {
    void runTurn(`分析我${year}年运势`, `「${year}流年」`,
      async (brain) => (await api.analyzeTopic({ ...birth, topic: "yearly", year, history, brain })).reasoning); };
  const analyzeDecade = (d: FortuneDecade) => {
    void runTurn(`分析我${d.range[0]}–${d.range[1]}岁这步大限（${d.palace}）运势`, `「${d.palace}大限」`,
      async (brain) => (await api.analyzeTopic({
        ...birth, topic: "decadal", year: d.startYear + 4, history, brain,
      })).reasoning); };
  // 时间轴拖动、K线点大限都走这里，selectedYear 与时间层年份同步，
  // 左栏主命盘的流年叠加、时间轴卡、K线卡同一帧更新（不再另画第二个十二宫）
  const selectYearLinked = (year: number) => {
    setSelectedYear(year);
    setLayerSel((prev) => (prev.layer === "yearly" || prev.layer === "decadal")
      ? { ...prev, year } : prev);
  };
  const selectDecade = (d: FortuneDecade) => {
    if (selectedYear >= d.startYear && selectedYear <= d.endYear) return;
    const now = timeline?.currentYear ?? new Date().getFullYear();
    selectYearLinked(now >= d.startYear && now <= d.endYear ? now : d.startYear);
  };
  const showDual = () => openFeature("dual");
  // 四期：应期/流派结果推入对话（复用三层回答+盘面因果标注）
  const pushReasoning = (askText: string, reasoning: Reasoning) => {
    if (pending) return;
    const msgId = nextId();
    const ann = deriveAnnotations(chart, reasoning);
    setAnnotations(ann);
    setActiveSection(ann[0]?.section ?? null);
    setActiveMsgId(msgId);
    setPulseKey((k) => k + 1);
    setMessages((prev) => [...prev,
      { id: nextId(), role: "user", text: askText },
      { id: msgId, role: "agent", reasoning }]);
    if (soundRef.current) playAnswerSound();
  };
  // 基础能力：时间层点选 → 拉五层数据叠加盘面；解读时推入对话（三层回答）
  const fetchLayer = async (sel: LayerSelection, sch: SchoolLens, interpret: boolean) => {
    if (interpret && blockGuestReading()) return;
    setLayerLoading(true);
    try {
      const r = await api.timeLayers({ ...birth, school: sch, ...sel, interpret, history });
      setLayerResult(r);
      if (interpret) {
        const schoolLabel = sch === "feixing" ? "飞星" : sch === "sihua" ? "四化" : "三合";
        pushReasoning(`以${schoolLabel}视角解读${r.label}层（${r.dateLabel}）`, r.reasoning);
        // 手机端对话在命盘下方，解读生成后滚过去让用户直接看到
        if (window.innerWidth < 1024) {
          requestAnimationFrame(() =>
            scrollRef.current?.scrollIntoView({ behavior: animOn ? "smooth" : "auto", block: "start" }));
        }
      }
    } catch { /* 叠加失败保留旧层，不打断对话 */ }
    finally { setLayerLoading(false); }
  };
  const selectLayer = (sel: LayerSelection) => {
    setLayerSel(sel);
    if (sel.layer === "yearly" || sel.layer === "decadal") setSelectedYear(sel.year);
    void fetchLayer(sel, school, false);
  };
  const changeSchool = (sch: SchoolLens) => {
    setSchool(sch);
    void fetchLayer(layerSel, sch, false);
  };
  // 四期：点应期年份卡/流派栏，直接在盘面标注对应宫位（含四化因果箭头）
  const annotatePalaces = (heading: string, palaces: string[], silent = false) => {
    const valid = [...new Set(palaces)].filter((p) => chart.palaces.some((x) => x.name === p));
    if (!valid.length) return;
    const relations: ChartRelation[] = chart.sihua
      .filter((s) => valid.includes(s.palace))
      .map((s) => ({
        from: "命宫", to: s.palace,
        kind: MUTAGEN_KIND[s.mutagen.slice(-1)] ?? "trine",
        label: `${s.star}${s.mutagen}入${s.palace}→${MUTAGEN_EFFECT[s.mutagen.slice(-1)]?.(PALACE_THEME[s.palace] ?? s.palace) ?? ""}`,
      }));
    setAnnotations([{ section: 1, heading, palaces: valid, stars: [], relations }]);
    setActiveSection(1);
    setActiveMsgId(null);
    setSelectedPalace(valid[0]!);
    setPulseKey((k) => k + 1);
    // silent：逐项点亮/单步追踪时只更新标注不抢滚动，用户想看再点「在主盘看」
    if (silent) setChartOpen(true);
    else showChart();
  };
  // 五期：飞星模拟器把选中宫的飞化箭头标注回主盘（自化为落宫自环标注条目）
  const annotateFlies = (heading: string, flies: FlyEdge[]) => {
    if (!flies.length) return;
    const relations: ChartRelation[] = flies.map((f) => ({
      from: f.fromPalace, to: f.toPalace,
      kind: MUTAGEN_KIND[f.mutagen] ?? "trine",
      label: `${f.fromPalace}宫干${f.stem}飞${f.star}化${f.mutagen}入${f.toPalace}（${f.kind}）`,
    }));
    const palaces = [...new Set(flies.flatMap((f) => [f.fromPalace, f.toPalace]))];
    setAnnotations([{
      section: 1, heading, palaces: palaces.slice(0, 6),
      stars: flies.map((f) => f.star), relations,
    }]);
    setActiveSection(1);
    setActiveMsgId(null);
    setSelectedPalace(flies[0]!.fromPalace);
    setPulseKey((k) => k + 1);
    showChart();
  };
  const openFlying = (palaceName?: string) => {
    if (palaceName) setFlyPalace(palaceName);
    openFeature("flying");
  };
  // 多流派对照·同题竞答：切派时盘面同步换该派标注视角；回「对照」恢复三派综合标注
  const applySchoolPerspective = (msgId: number, result: SchoolsResult, view: number | null) => {
    if (view === null) {
      const ann = deriveAnnotations(chart, result.reasoning);
      setAnnotations(ann);
      setActiveSection(ann[0]?.section ?? null);
      setActiveMsgId(msgId);
      setPulseKey((k) => k + 1);
      return;
    }
    const school = result.schools[view];
    if (!school) return;
    const ann = schoolsPerspectiveAnnotation(chart, view, school.name, school.palaces);
    setAnnotations([ann]);
    setActiveSection(view + 1);
    setActiveMsgId(msgId);
    if (ann.palaces[0]) setSelectedPalace(ann.palaces[0]);
    setPulseKey((k) => k + 1);
    setChartOpen(true);
  };
  const palaceScores = scorePalaces(chart);
  const yearEntry = timeline?.years.find((y) => y.year === selectedYear) ?? null;
  const selectedDecade = timeline?.decades.find(
    (d) => selectedYear >= d.startYear && selectedYear <= d.endYear) ?? null;
  const layerOverlayData = layerResult?.layers[layerResult.layer] ?? null;
  // 时间层结果只在与当前选中年份一致时叠加；拖动时间轴/K线切年后立即改叠该年流年四化，
  // 不被旧年份的时间层结果盖住。须核对结果自身的年份（dateLabel 以年份开头）：
  // selectYearLinked 会先把 layerSel.year 改成新年份，只比 layerSel 会误判旧结果为新年份
  const layerMatchesYear = layerSel.year === selectedYear
    && layerResult !== null && Number.parseInt(layerResult.dateLabel, 10) === selectedYear;
  const yearOverlay: YearOverlay | null = overlayOn && layerResult && layerOverlayData && layerMatchesYear ? {
    year: layerSel.year,
    badges: layerOverlayData.mutagen,
    yearlyMingPalace: layerOverlayData.palace,
    decadePalace: layerResult.layer === "decadal" ? null : selectedDecade?.palace ?? null,
    label: layerResult.label, short: layerResult.short,
    rearranged: Object.fromEntries(
      layerOverlayData.rearranged.map((r) => [r.natalPalace, r.layerPalace])),
  } : overlayOn && yearEntry ? {
    year: selectedYear,
    badges: locateMutagen(chart, yearEntry.mutagen),
    yearlyMingPalace: chart.palaces.find(
      (p) => p.branch === yearEntry.stemBranch.slice(-1))?.name ?? null,
    decadePalace: selectedDecade?.palace ?? null,
  } : null;

  const mingStar = chart.palaces.find((p) => p.name === "命宫")?.majorStars[0]?.name;
  // 合盘模式：左侧可在甲方/乙方盘之间切换；工具卡只出双人模块
  const sideChart = partner && hemingSide === "b" ? partner.chart : chart;
  const sideLabel = hemingSide === "a" ? "甲方" : "乙方";
  const activePatternObj = chart.patterns.find((p) => p.name === activePattern);
  const patternConditions = activePatternObj ? derivePatternConditions(chart, activePatternObj) : [];
  const litConditions = patternConditions.slice(0, patternStep);
  const flipped = flippedPalace ? sideChart.palaces.find((p) => p.name === flippedPalace) : undefined;

  // 工具卡内容：与原底部抽屉同一批面板，全部保留，只是改在对话流里出卡
  const renderTool = (tool: ToolKey) => {
    if (partner && tool !== "heming" && tool !== "reltime" && tool !== "more"
      && tool !== "ledger" && tool !== "archive") return null;
    switch (tool) {
      case "fortune": return (
        <div className="grid items-start gap-3">
          <p className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--dim)]">
            拖时间轴或点 K 线，流年四化、流年命宫金框、大限徽章直接标在左栏主命盘上
            <span className="rounded-full bg-[var(--gold)] px-2.5 py-0.5 font-bold text-[var(--on-accent)]" aria-live="polite">
              {selectedYear} 年{yearEntry ? ` · 流年${yearEntry.stemBranch}` : ""}
              {selectedDecade ? ` · ${selectedDecade.palace}大限` : ""}
            </span>
          </p>
          <TimelineCard chart={chart} timeline={timeline} error={timelineError}
            onRetry={() => setTimelineKey((k) => k + 1)}
            selectedYear={selectedYear} onSelectYear={selectYearLinked}
            overlayOn={overlayOn} onOverlayChange={setOverlayOn}
            pending={!!pending} onAnalyzeYear={analyzeYear} onShowDual={showDual}
            palaceScores={palaceScores} />
          <KLineCard chart={chart} timeline={timeline} selectedYear={selectedYear}
            onSelectDecade={selectDecade} pending={!!pending}
            onAnalyzeDecade={analyzeDecade}
            palaceScores={palaceScores} />
        </div>
      );
      case "daily": return <div className="mx-auto max-w-xl"><DailyCard birth={birth} onAsk={askFree} /></div>;
      case "yingqi": return <YingqiPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "flying": return <FlyingStarsPanel birth={birth} chart={chart}
        palace={flyPalace} onPalaceChange={setFlyPalace} pending={!!pending}
        onAnnotateFlies={annotateFlies} onPushReasoning={pushReasoning} />;
      case "decision": return <DecisionPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "zeri": return <ZeriPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "warning": return <WarningPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "ji": return <JiTracePanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "onematter": return <OneMatterPanel pending={!!pending}
        onRun={(matter, horizonYears) => askOneMatter(matter, horizonYears)} />;
      case "duanyu": return <DuanyuPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "morning": return <MorningPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "atlas": return <PatternAtlasPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "chain": return <SihuaChainPanel birth={birth} star={chainStar} onStarChange={setChainStar}
        pending={!!pending} onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "monthly": return <YingqiMonthlyPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "handover": return <DecadeHandoverPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "dual": return <DualChartCard chart={chart} timeline={timeline} selectedYear={selectedYear}
        heatOn={heatOn} palaceScores={palaceScores}
        onSelectPalace={(name) => { flipPalace(name); showChart(); }}
        mode={dualMode} onModeChange={setDualMode} />;
      case "reltime": return partner ? <RelationshipTimelinePanel birthA={birth} birthB={partner.birth}
        pending={!!pending} onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} /> : null;
      case "heming": return partner ? <HemingCard chartA={chart} chartB={partner.chart} pending={!!pending}
        onAnalyze={(focus, label) => analyzeHeming(focus, label)}
        onSelectPalaceA={(name) => { flipPalace(name); showChart(); }} /> : null;
      case "career": return <CareerMapPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "wealth": return <WealthCyclePanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "healthmap": return <HealthMapPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "family": return <FamilyTreePanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "noble": return <NobleRadarPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "ledger": return <LedgerPanel />;
      case "annual": return <AnnualReportPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "archive": return <ArchivePanel />;
      case "mood": return <MoodDiaryPanel birth={birth} onAnnotate={annotatePalaces} />;
      case "fork": return <ForkPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "theater": return <TheaterPanel birth={birth} pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "more": return (
        <div className="mx-auto max-w-xl">
          {partner ? (
            <>
              <HemingPosterCard chartA={chart} chartB={partner.chart}
                conclusion={[...messages].reverse().find((m) => m.reasoning?.summary)?.reasoning?.summary
                  ?? hemingOpeningSummary(chart, partner.chart).headline} />
              <p className="mt-3 text-center text-[12px] leading-5 text-[var(--dim)]">
                每条合盘回答下方可「生成问答长图」保存；音效与动画开关在页面右上角。
              </p>
            </>
          ) : (
            <>
              <PosterCard chart={chart}
                conclusion={[...messages].reverse().find((m) => m.reasoning?.summary)?.reasoning?.summary
                  ?? openingSummary(chart).headline} />
              <p className="mt-3 text-center text-[12px] leading-5 text-[var(--dim)]">
                每条回答下方可「生成问答长图」保存；音效与动画开关在页面右上角。
              </p>
            </>
          )}
        </div>
      );
    }
  };

  return (
    <div data-anim={animOn ? "on" : "off"} className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <Starfield animOn={animOn} soulStar={mingStar ?? chart.soulStar} />
      <LinkOverlay link={animOn ? hoverLink : null} />
      <main className="relative z-10 mx-auto flex h-dvh w-full max-w-6xl flex-col px-3 pb-3 lg:px-5">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-3">
          <p className="min-w-0 truncate text-sm text-[var(--dim)]">
            {partner ? (
              <>
                <span className="font-ziwei-serif text-base font-bold text-[var(--text)]">
                  双人合盘 · 甲方{chart.palaces.find((x) => x.name === "命宫")?.majorStars.map((x) => x.name).join("、") || "无主星"}坐命
                  × 乙方{partner.chart.palaces.find((x) => x.name === "命宫")?.majorStars.map((x) => x.name).join("、") || "无主星"}坐命
                </span>
                <span className="ml-2 hidden sm:inline">
                  甲方{chart.fiveElementsClass} · 乙方{partner.chart.fiveElementsClass} · 契合度参考分 {computeCompatibility(chart, partner.chart).overall}
                </span>
              </>
            ) : (
              <>
                <span className="font-ziwei-serif text-base font-bold text-[var(--text)]">
                  {chart.lunarDate} · {chart.fiveElementsClass}
                </span>
                <span className="ml-2 hidden sm:inline">
                  命宫在{chart.soulPalaceBranch} · 身宫在{chart.bodyPalaceBranch} · {chart.zodiac}／{chart.sign}
                </span>
              </>
            )}
          </p>
          <span className="flex flex-wrap items-center justify-end gap-2">
            <ThemeSwitcher compact align="left" />
            {partner && (
              <span className="hidden rounded-full bg-[var(--gold)] px-2.5 py-1 text-[11px] font-bold text-[var(--on-accent)] sm:inline">
                双人合盘中
              </span>
            )}
            <SoundToggle soundOn={soundOn} onChange={setSoundOn} />
            <AnimToggle animOn={animOn} onChange={(v) => { setAnimOn(v); if (!v) setEntering(false); }} />
            <button type="button" onClick={replayTour} aria-label="重看功能引导"
              title="重看功能引导"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-sm font-bold text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
              ?
            </button>
            <UserChip user={user}
              onClick={() => user ? setAccountOpen(true) : exitGuestToLogin()} />
            <button type="button" onClick={enterMentor}
              aria-label="师承模式，进入独立教学空间：案例库、基础进阶专题课程、实例对照、测验与进度"
              title="师承模式 · 独立教学空间"
              className="shrink-0 rounded-full border border-[var(--gold)]/70 px-3 py-1.5 text-sm font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)]">
              师承
            </button>
            {guest && trialUsed ? (
              <button type="button" onClick={exitGuestToLogin}
                className="rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-sm font-bold text-[var(--on-accent)]">
                登录 / 注册
              </button>
            ) : (
              <button type="button" onClick={reset} data-tour="cast-form"
                className="rounded-full border border-[var(--border)] px-3.5 py-1.5 text-sm hover:border-[var(--gold)]">
                重新排盘
              </button>
            )}
          </span>
        </header>
        {accountPanel}

        <div className="mt-3 flex min-h-0 flex-1 flex-col gap-3 lg:grid lg:grid-cols-[400px_minmax(0,1fr)]">
          <section aria-label="命盘" ref={chartWrapRef} data-tour="chart"
            className="chart-scroll min-h-0 shrink-0 overflow-y-auto pr-0.5 max-lg:max-h-[54dvh] lg:pr-1 lg:pb-2">
            {/* 命盘区：盘面 + 点宫位菜单 + 时间层横条，徽章/详解在下方滚动 */}
            <div className="bg-[var(--bg)] pb-1">
            <button type="button" onClick={() => setChartOpen((v) => !v)} aria-expanded={chartOpen}
              className="flex w-full items-center justify-between rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm lg:hidden">
              <span className="font-ziwei-serif font-bold">
                {partner ? `双人命盘 · ${sideLabel}盘` : "十二宫命盘"}{activeSection !== null && annotations.length > 0 && (
                  <span className="ml-2 rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">
                    已标注第 {activeSection} 点
                  </span>
                )}
              </span>
              <span className="text-[var(--dim)]">{chartOpen ? "收起 ▲" : "展开看标注 ▼"}</span>
            </button>
            <div className={chartOpen ? "mt-2 lg:mt-0" : "hidden lg:block"}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold text-[var(--gold)]">
                  {partner ? "双人命盘" : "十二宫命盘"}{!partner && yearOverlay && (
                    <span className="ml-1.5 font-normal text-[var(--dim)]">
                      · 已叠加 {yearOverlay.label ? `${layerResult?.dateLabel ?? ""} ${yearOverlay.label}` : `${selectedYear} 流年`}
                    </span>
                  )}
                </span>
                {partner ? (
                  <span className="flex shrink-0 rounded-full border border-[var(--border)] p-0.5" role="group" aria-label="切换查看甲方或乙方命盘">
                    {(["a", "b"] as const).map((side) => (
                      <button key={side} type="button" aria-pressed={hemingSide === side}
                        onClick={() => { setHemingSide(side); setFlippedPalace(null); }}
                        className={`rounded-full px-3 py-1 text-[12px] font-bold ${hemingSide === side
                          ? "bg-[var(--gold)] text-[var(--on-accent)]" : "text-[var(--dim)]"}`}>
                        {side === "a" ? "甲方盘" : "乙方盘"}
                      </button>
                    ))}
                  </span>
                ) : (
                <button type="button" role="switch" aria-checked={heatOn}
                  aria-label="吉凶热力图开关，十二宫按吉凶强弱上色"
                  onClick={() => setHeatOn((v) => !v)}
                  className="flex shrink-0 items-center gap-1.5 text-[12px] text-[var(--dim)]">
                  <span aria-hidden="true"
                    className={`relative inline-block h-5 w-9 rounded-full transition-colors ${heatOn ? "bg-[var(--gold)]" : "bg-[var(--surface-2)] ring-1 ring-[var(--border)]"}`}>
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full transition-all ${heatOn ? "left-[18px] bg-[var(--on-accent)]" : "left-0.5 bg-[var(--dim)]"}`} />
                  </span>
                  吉凶热力
                </button>
                )}
              </div>
              {!partner && (
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <SchoolSwitch school={school} onChange={changeSchool} />
                  <span className="hidden text-[11px] text-[var(--dim)] sm:inline">
                    {school === "feixing" ? "飞星：流年/流月取命宫宫干飞化"
                      : school === "sihua" ? "四化：流年取太岁干、流月取月干"
                      : "三合：流年取太岁干、流月取月干"}
                  </span>
                </div>
              )}
              {!partner && heatOn && <div className="mb-1.5"><HeatLegend /></div>}
              <div className="relative">
                <ChartGrid chart={sideChart} selected={selectedPalace} onSelect={flipPalace}
                  annotations={partner && hemingSide === "b" ? [] : annotations}
                  activeSection={activeSection} pulseKey={pulseKey}
                  entering={entering && animOn} animOn={animOn} hoverAnn={hoverAnn}
                  flippedPalace={flippedPalace} flipKey={flipKey}
                  heatOn={!partner && heatOn} palaceScores={palaceScores}
                  yearOverlay={partner ? null : yearOverlay} compact
                  patternPalaces={partner ? new Set<string>() : new Set(litConditions.map((c) => c.palace))}
                  patternStars={partner ? new Set<string>() : new Set(litConditions.flatMap((c) => c.star ? [c.star] : []))} />
                {entering && animOn && (
                  <button type="button" onClick={() => setEntering(false)}
                    className="absolute right-2 top-2 z-30 rounded-full border border-[var(--gold)] bg-[var(--bg)]/85 px-3 py-1 text-xs font-bold text-[var(--gold)]">
                    跳过动画
                  </button>
                )}
              </div>

              {/* 点宫位菜单：直接解读此宫 / 飞星模拟 / 追踪因果链 */}
              {flipped && (
                <div className="flip-in mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  role="group" aria-label={`${flipped.name}菜单`}>
                  <span className="shrink-0 font-ziwei-serif text-[13px] font-black text-[var(--gold)]">
                    {partner ? `${sideLabel}·` : ""}{flipped.name}
                  </span>
                  <button type="button" disabled={!!pending} onClick={() => explainPalace(flipped.name)}
                    aria-label={partner ? `结合双盘解读${sideLabel}${flipped.name}` : `解读${flipped.name}`}
                    className="shrink-0 whitespace-nowrap rounded-full bg-[var(--gold)] px-3 py-1.5 text-[13px] font-bold text-[var(--on-accent)] disabled:opacity-50">
                    {partner ? "结合双盘解读此宫" : "解读此宫"}
                  </button>
                  {!partner && (
                    <button type="button" onClick={() => openFlying(flipped.name)}
                      aria-label={`飞星模拟${flipped.name}宫干飞化，卡片进对话流`}
                      className="shrink-0 whitespace-nowrap rounded-full border border-[var(--gold)] px-3 py-1.5 text-[13px] font-bold text-[var(--gold)]">
                      飞星模拟
                    </button>
                  )}
                  {!partner && [...flipped.majorStars, ...flipped.minorStars].map((st) => (
                    <button key={st.name} type="button" onClick={() => openChain(st.name)}
                      aria-label={`追踪${st.name}四化因果链，卡片进对话流`}
                      className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border)] px-2.5 py-1.5 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
                      追踪{st.name}因果链
                    </button>
                  ))}
                  <button type="button" onClick={() => setFlippedPalace(null)} aria-label="关闭宫位菜单"
                    className="shrink-0 rounded-full border border-[var(--border)] px-2.5 py-1.5 text-[12px] text-[var(--dim)]">
                    关闭
                  </button>
                </div>
              )}
              {/* 盘下紧凑时间层横条（大限/流年/流月/流日/流时点选叠加+解读此层） */}
              {!partner && timeline && (
                <div data-tour="time-layer">
                  <TimeLayerSelector
                    decades={timeline.decades} years={timeline.years}
                    birthYear={timeline.birthYear} currentYear={timeline.currentYear}
                    school={school}
                    sel={layerSel} result={layerResult} loading={layerLoading}
                    onSelect={selectLayer}
                    onInterpret={() => void fetchLayer(layerSel, school, true)} />
                </div>
              )}

            </div>
            </div>
            <div className={chartOpen ? "" : "hidden lg:block"}>

              {/* 合盘：双方互照要点（替代单人格格局徽章） */}
              {partner && (
                <div className="mt-2.5 rounded-lg border border-[var(--gold)]/50 bg-[var(--surface)] px-3 py-2.5" aria-label="双方互照要点">
                  <p className="text-[12px] font-bold text-[var(--gold)]">
                    双方互照 · 契合度参考分 {computeCompatibility(chart, partner.chart).overall}
                  </p>
                  <ul className="mt-1 space-y-0.5 text-[12px] leading-5 text-[var(--dim)]">
                    {computeCompatibility(chart, partner.chart).lines.slice(0, 4).map((l, i) => (
                      <li key={i}>· {l.label}</li>
                    ))}
                    {computeCompatibility(chart, partner.chart).lines.length === 0 && (
                      <li>· 无互照命中且无化禄/化忌互入，星性互动较平淡，靠后天经营。</li>
                    )}
                  </ul>
                  <p className="mt-1 text-[11px] text-[var(--dim)]">
                    点{sideLabel}盘任意宫位出菜单解读此宫；合盘雷达与双盘连线卡在右侧对话流里，点输入框「+」可再打开。
                  </p>
                </div>
              )}

              {/* 格局徽章墙：点徽章逐项点亮成立条件（单人模式） */}
              {!partner && (
              <div className="mt-2.5" aria-label="格局徽章">
                <p className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[12px] font-bold text-[var(--gold)]">格局徽章</span>
                  {chart.patterns.length === 0 && (
                    <span className="text-[11px] text-[var(--dim)]">未命中显性格局，以三方四正与四化论</span>
                  )}
                  {chart.patterns.map((p) => {
                    const on = activePattern === p.name;
                    return (
                      <button key={p.name} type="button" aria-pressed={on}
                        aria-label={`格局徽章${p.name}，点击在盘面逐项点亮成立条件`}
                        onClick={() => setActivePattern(on ? null : p.name)}
                        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-bold ${on
                          ? "badge-active border-[var(--gold)] bg-[var(--gold)] text-[var(--on-accent)]"
                          : "border-[var(--gold)]/60 bg-[var(--surface)] text-[var(--gold)] hover:border-[var(--gold)]"}`}>
                        <span aria-hidden="true" className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] ${on ? "bg-[var(--on-accent)] text-[var(--gold)]" : "bg-[var(--gold)] text-[var(--on-accent)]"}`}>✦</span>
                        {p.name}格
                      </button>
                    );
                  })}
                </p>
                {activePatternObj && (
                  <div className="flip-in mt-2 rounded-lg border border-[var(--gold)]/50 bg-[var(--surface)] px-3 py-2.5">
                    <p className="font-ziwei-serif text-sm font-bold">
                      {activePatternObj.name}格
                      <span className="ml-2 text-[12px] font-normal leading-5 text-[var(--dim)]">{activePatternObj.desc}</span>
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--dim)]">按格局说明定位盘面相关星曜，逐项点亮：</p>
                    {patternConditions.length === 0 && (
                      <p className="mt-1 text-[12px] text-[var(--dim)]">条件资料不足，暂无法在盘面定位；可让 Agent 解读此格。</p>
                    )}
                    <p className="mt-1.5 flex flex-wrap gap-1.5" aria-label="格局相关星曜点亮进度">
                      {patternConditions.map((c, i) => (
                        <span key={`${c.label}-${i}`}
                          className={`rounded-full px-2 py-0.5 text-[11px] transition-colors ${i < patternStep
                            ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                            : "border border-[var(--border)] text-[var(--dim)]"}`}>
                          {i + 1}. {c.label}
                        </span>
                      ))}
                    </p>
                    <div className="mt-2 flex gap-1.5">
                      <button type="button" disabled={!!pending}
                        onClick={() => { const t = TOPICS.find((x) => x.topic === "pattern"); if (t) askTopic(t); }}
                        className="rounded-full border border-[var(--gold)] px-2.5 py-1 text-[12px] font-bold text-[var(--gold)] disabled:opacity-50">
                        让 Agent 解读此格
                      </button>
                      <button type="button" onClick={() => setActivePattern(null)}
                        className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[12px] text-[var(--dim)]">
                        收起
                      </button>
                    </div>
                  </div>
                )}
              </div>

              )}

              {/* 宫位翻牌详解 */}
              {flipped && (
                <div key={`${flipped.name}-${flipKey}`}
                  className="flip-in mt-2.5 rounded-lg border border-[var(--gold)]/50 bg-[var(--surface)] px-3 py-2.5"
                  aria-label={`${flipped.name}详解`}>
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-ziwei-serif text-base font-black">{partner ? `${sideLabel}·` : ""}{flipped.name}</span>
                    <span className="text-[12px] text-[var(--dim)]">{flipped.stemBranch} · {PALACE_THEME[flipped.name] ?? ""}{flipped.isBodyPalace ? " · 身宫" : ""}</span>
                    <button type="button" onClick={() => setFlippedPalace(null)} aria-label="关闭宫位详解"
                      className="ml-auto rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--dim)]">关闭</button>
                  </p>
                  <p className="mt-1 text-[13px] leading-5">
                    {flipped.majorStars.length
                      ? flipped.majorStars.map((s) => `${s.name}${s.brightness ? `（${s.brightness}）` : ""}${s.mutagen ? `化${s.mutagen}` : ""}`).join("、")
                      : "无主星，借对宫论"}
                    {flipped.minorStars.length > 0 && (
                      <span className="text-[var(--dim)]">　辅：{flipped.minorStars.map((s) => s.name + (s.mutagen ? `化${s.mutagen}` : "")).join("、")}</span>
                    )}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-5 text-[var(--dim)]">
                    {flipped.decadal ? `大限 ${flipped.decadal.range[0]}–${flipped.decadal.range[1]} 岁（${flipped.decadal.stemBranch}）` : ""}
                    {flipped.adjectiveStars.length > 0 ? `　杂曜：${flipped.adjectiveStars.slice(0, 6).join("、")}` : ""}
                  </p>
                  {!partner && (() => {
                    const hs = palaceScores.get(flipped.name);
                    if (!hs) return null;
                    return (
                      <div className="mt-1.5 rounded-lg bg-[var(--bg)] px-2.5 py-2">
                        <p className="flex flex-wrap items-center gap-1.5 text-[12px]">
                          <span className="font-bold">吉凶热力</span>
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${heatChip(hs.score)}`}>
                            {hs.score}分 · {hs.level}
                          </span>
                          <span className="text-[11px] text-[var(--dim)]">参考分，非断言</span>
                        </p>
                        <p className="mt-1 text-[11px] leading-4 text-[var(--dim)]">
                          依据：{hs.reasons.join("；")}
                        </p>
                      </div>
                    );
                  })()}
                  <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--dim)]">
                    三方四正：
                    {trinePalaces(sideChart, flipped.name).map((name) => (
                      <button key={name} type="button" onClick={() => flipPalace(name)}
                        aria-label={`翻到${name}详解`}
                        className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--gold)]">
                        {name}
                      </button>
                    ))}
                  </p>
                </div>
              )}

              <div className="mt-2.5 space-y-1 text-[13px] leading-5">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-bold text-[var(--gold)]">{partner ? `${sideLabel}生年四化` : "四化"}</span>
                  {sideChart.sihua.map((s) => (
                    <span key={s.star + s.mutagen} className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px]">
                      {s.star}{s.mutagen}→{s.palace}
                    </span>
                  ))}
                </p>
                {(() => {
                  const ann = annotations.find((a) => a.section === activeSection);
                  if (!ann) return (
                    <p className="text-[11px] text-[var(--dim)]">{partner
                      ? `点${sideLabel}盘宫位翻牌看详解；点回答里的关键点，${sideLabel}盘同步亮起对应宫位与因果光流。`
                      : "点宫位翻牌看详解；划过或点回答里的关键点，盘面同步亮起对应宫位与因果光流。"}</p>
                  );
                  const labels = ann.relations.map((r) => r.label);
                  return (
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2">
                      <p className="text-[12px] leading-5">
                        <span className="mr-1.5 inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[var(--gold)] align-middle text-[10px] font-bold text-[var(--on-accent)]">
                          {ann.section}
                        </span>
                        <span className="font-bold">{ann.heading}</span>
                        <span className="text-[var(--dim)]"> · {ann.palaces.join("、")}</span>
                      </p>
                      {labels.length > 0 && (
                        <p className="mt-0.5 text-[11px] leading-4 text-[var(--dim)]">{labels.join("；")}</p>
                      )}
                      <p className="mt-1 flex flex-wrap gap-x-2.5 text-[10px] text-[var(--dim)]" aria-label="标注图例">
                        <span><span aria-hidden="true" className="mr-0.5 inline-block w-3 border-t-2 align-middle" style={{ borderColor: RELATION_COLOR.lu }} />化禄</span>
                        <span><span aria-hidden="true" className="mr-0.5 inline-block w-3 border-t-2 align-middle" style={{ borderColor: RELATION_COLOR.quan }} />化权</span>
                        <span><span aria-hidden="true" className="mr-0.5 inline-block w-3 border-t-2 align-middle" style={{ borderColor: RELATION_COLOR.ke }} />化科</span>
                        <span><span aria-hidden="true" className="mr-0.5 inline-block w-3 border-t-2 align-middle" style={{ borderColor: RELATION_COLOR.ji }} />化忌</span>
                        <span><span aria-hidden="true" className="mr-0.5 inline-block w-3 border-t-2 border-dashed align-middle" style={{ borderColor: RELATION_COLOR.trine }} />三方四正</span>
                      </p>
                    </div>
                  );
                })()}
              </div>

            </div>
          </section>

          {/* 右栏对话为主区：回答与工具卡都在这条流里 */}
          <section aria-label="与 Agent 对话" data-tour="chat"
            className="flex min-h-0 min-w-0 flex-1 flex-col rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
            <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3.5 py-4 sm:px-5">
              {messages.map((m, mi) => m.tool ? (
                <ToolCard key={m.id} label={TOOL_LABELS[m.tool]}>
                  {renderTool(m.tool)}
                </ToolCard>
              ) : (
                <MessageBubble key={m.id} msg={m} pending={!!pending}
                  chart={chart} partner={!!partner} partnerChart={partner?.chart}
                  question={[...messages.slice(0, mi)].reverse().find((x) => x.role === "user")?.text ?? ""}
                  onFollowUp={askFree} onShowChart={showChart}
                  onAnnotatePalaces={annotatePalaces}
                  onSchoolsPreset={(q) => askSchools(q)}
                  onConsultPreset={(q) => askConsult(q)}
                  onSchoolsView={m.schools
                    ? (view) => applySchoolPerspective(m.id, m.schools as SchoolsResult, view)
                    : undefined}
                  activeSection={activeMsgId === m.id ? activeSection : null}
                  syncSection={syncSection?.msgId === m.id ? syncSection.section : null}
                  onSectionSelect={m.reasoning
                    ? (idx) => selectSection(m.id, m.reasoning as Reasoning, idx)
                    : undefined}
                  onSectionHover={m.reasoning
                    ? (idx) => hoverSection(m.id, m.reasoning as Reasoning, idx)
                    : undefined}
                  onRetry={m.error ? () => retryRef.current?.() : undefined} />
              ))}
              {pending && (
                <div className="flex items-start gap-2.5" aria-live="polite">
                  <AgentAvatar />
                  <div className="rounded-2xl rounded-tl-md bg-[var(--surface-2)] px-3.5 py-2.5 text-sm text-[var(--dim)]">
                    {pending} · {(pending.includes("双版对比")
                      ? ["同一问题两版并行生成中", "原模式直接成文，大脑模式走五层骨架分步权衡", "正在并排两版供你判好坏"]
                      : pending.includes("会诊")
                      ? ["正在请三位命理师入座查图谱", "三位正在立论并互相质证", "AI 正在汇总会诊共识"]
                      : pending.includes("多流派")
                      ? ["正在查三派各自的图谱依据", "正在对照天纪、飞星、三合三种视角", "AI 正在汇总三派异同成文"]
                      : partner
                        ? ["正在查合盘图谱依据", "正在看夫妻宫互照与四化互入", "AI 正在综合双盘推理成文"]
                        : ["正在查图谱依据", "正在看三方四正与四化落点", "AI 正在综合推理成文"])[phase]}
                    <span className="typing-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-[var(--border)] px-3.5 pb-safe pt-3 sm:px-5">
              <p className="mb-1 hidden items-center gap-1.5 truncate text-[11px] text-[var(--dim)] sm:flex">
                <span aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[#4d8a72]" />
                {partner
                  ? "双人合盘 AI 分析已启用 · 双盘 + 合盘图谱为推理依据"
                  : "AI 综合分析已启用 · 知识图谱为推理依据"}
              </p>
              {guest && !trialUsed && (
                <p role="status" className="mb-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[13px] leading-5 text-[var(--dim)]">
                  游客体验一次：盘面可先慢慢看，完成一次完整解读后需注册或登录继续使用；游客数据不保存。
                </p>
              )}
              {guest && trialUsed && (
                <div role="status"
                  className={`mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-[var(--gold)]/10 px-3 py-2.5 transition-shadow ${guideFlash
                    ? "border-[var(--gold)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--gold)_45%,transparent)]"
                    : "border-[var(--gold)]/60"}`}>
                  <p className="min-w-0 flex-1 text-sm leading-6">
                    <b className="font-ziwei-serif text-[var(--gold)]">游客的一次完整解读已完成。</b>
                    注册或登录后可继续追问、保存命盘档案、预测账本与日记，数据保存在自己的账号下。
                  </p>
                  <button type="button" onClick={exitGuestToLogin}
                    className="shrink-0 rounded-full bg-[var(--gold)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]">
                    注册 / 登录继续使用
                  </button>
                </div>
              )}
              {!partner && (
                <AgeRecommendations birthDate={birth.date} pending={!!pending} onAsk={askFree} />
              )}
              {/* 大脑模式：一行小开关 + 双版对比，不再占大块说明区 */}
              <div className="mb-1.5 flex items-center gap-2 px-1" data-tour="brain">
                <button type="button" role="switch" aria-checked={brainOn} disabled={!!pending}
                  aria-label="大脑模式开关：开启后对话解读走五层骨架、分步权衡、置信度与案例类比"
                  title="开启后：五层骨架（结构→动力→时间→关系→校准）+ 列矛盾信号→权衡→主次→断语 + 置信度 + 案例类比。关 = 原解读模式。"
                  onClick={() => setBrain(!brainOn)}
                  className="flex shrink-0 items-center gap-1.5 disabled:opacity-50">
                  <span aria-hidden="true"
                    className={`relative inline-block h-5 w-9 rounded-full transition-colors ${brainOn ? "bg-[var(--gold)]" : "bg-[var(--surface-2)] ring-1 ring-[var(--border)]"}`}>
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full transition-all ${brainOn ? "left-[18px] bg-[var(--on-accent)]" : "left-0.5 bg-[var(--dim)]"}`} />
                  </span>
                  <span className={`text-[13px] font-bold ${brainOn ? "text-[var(--gold)]" : ""}`}>大脑模式</span>
                </button>
                <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--dim)]">
                  {brainOn ? "开 · 五层骨架+权衡+置信度+案例类比" : "关 · 原解读模式"}
                </span>
                <button type="button" disabled={!!pending} onClick={compareBrain}
                  aria-label="一键双版对比：同一问题生成原模式与大脑模式两版并排，判断哪版更好"
                  className="shrink-0 rounded-full border border-[var(--gold)]/70 px-3 py-1 text-[12px] font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)] disabled:opacity-50">
                  双版对比
                </button>
              </div>
              {partner ? (
                <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  role="group" aria-label="合盘常用解读">
                  {HEMING_TOPICS.map((t, i) => (
                    <button key={t.label} type="button" disabled={!!pending}
                      onClick={() => analyzeHeming(t.focus, t.label, t.ask)}
                      className={`shrink-0 whitespace-nowrap rounded-full border bg-[var(--bg)] px-3 py-1.5 text-sm disabled:opacity-50 ${i === 0
                        ? "border-[var(--gold)] font-bold text-[var(--gold)]"
                        : "border-[var(--border)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
                      {t.label}
                    </button>
                  ))}
                </div>
              ) : (
                /* 常用入口只留五个，其余工具进输入框「+」菜单或直接打字触发 */
                <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  role="group" aria-label="常用入口">
                  <button type="button" disabled={!!pending}
                    onClick={() => askFree("结合我的命盘，详细说说我今天的运势和注意事项")}
                    className="shrink-0 whitespace-nowrap rounded-full border border-[var(--gold)] bg-[var(--bg)] px-3 py-1.5 text-sm font-bold text-[var(--gold)] disabled:opacity-50">
                    今日运势
                  </button>
                  {TOPICS.filter((t) => t.topic === "overview" || t.topic === "yearly").map((t) => (
                    <button key={t.topic} type="button" disabled={!!pending} onClick={() => askTopic(t)}
                      className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
                      {t.label}
                    </button>
                  ))}
                  <button type="button" disabled={!!pending} onClick={() => askConsult()}
                    aria-label="命理师会诊，天纪传人、飞星高手、三合派老师傅围桌会诊同一问题，逐轮质证引用图谱原文"
                    className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
                    命理师会诊
                  </button>
                  <button type="button" onClick={enterLinked}
                    aria-label="时间轴与人生K线联动卡片进对话流，拖年份看流年四化叠加左栏主命盘"
                    className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm hover:border-[var(--gold)] hover:text-[var(--gold)]">
                    时间轴+K线
                  </button>
                </div>
              )}
              {/* 输入框「+」工具菜单：分组选择，结果卡片嵌入对话流 */}
              {plusOpen && (
                <div className="mt-2 max-h-[42dvh] space-y-2 overflow-y-auto rounded-xl border border-[var(--gold)]/50 bg-[var(--bg)] px-3 py-2.5"
                  role="group" aria-label="工具菜单">
                  {(partner ? [
                    { group: "合盘", tools: [
                      { label: "合盘雷达与互照", hint: "合盘雷达与双盘互照连线，卡片进对话流", run: () => openFeature("heming") },
                      { label: "关系时间线", hint: "关系时间线，未来10年关系逐年曲线，哪年最甜哪年最需要经营", run: () => openFeature("reltime") },
                      { label: "合盘海报", hint: "合盘海报，生成可保存的双人海报卡", run: () => openFeature("more") },
                      { label: "预测账本", hint: "预测账本，记录断语、置信度、到期回访与命中率，本地保存", run: () => openFeature("ledger") },
                      { label: "命理档案馆", hint: "命理档案馆，历次解读本地归档回看，不含出生信息原文", run: () => openFeature("archive") },
                    ] },
                  ] : [
                    { group: "解读", tools: TOPICS
                      .filter((t) => !["overview", "yearly"].includes(t.topic))
                      .map((t) => ({ label: t.label === "感情" ? "感情婚姻" : t.label === "健康" ? "健康提醒" : t.label === "大限" ? "大限运势" : t.label,
                        hint: `${t.label}，在对话里解读`, run: () => askTopic(t) })) },
                    { group: "运势", tools: [
                      { label: "时间轴+K线联动", hint: "时间轴与人生K线联动，卡片进对话流与左栏主盘同屏", run: () => openFeature("fortune") },
                      { label: "每日运势卡", hint: "每日运势卡，流日推算可保存图片，卡片进对话流", run: () => openFeature("daily") },
                      { label: "每日晨报", hint: "每日晨报，流日四化、今日宜慎与寄语，卡片进对话流", run: () => openFeature("morning") },
                      { label: "运势预警", hint: "运势预警，未来12个月关键月份预警列表，卡片进对话流", run: () => openFeature("warning") },
                      { label: "双盘对照", hint: "本命与流年双盘对照，卡片进对话流", run: () => openFeature("dual") },
                      { label: "命盘海报", hint: "命盘海报，生成可保存的海报卡", run: () => openFeature("more") },
                    ] },
                    { group: "推演", tools: [
                      { label: "应期推演", hint: "应期推演，过去大事校验与未来5年窗口，卡片进对话流", run: () => openFeature("yingqi") },
                      { label: "应期到月", hint: "应期精确到月，大事逐月流月应象与未来12个月关键窗口，卡片进对话流", run: () => openFeature("monthly") },
                      { label: "大限交接", hint: "大限交接推演，换大限前后三年转折带与新旧大限对照，卡片进对话流", run: () => openFeature("handover") },
                      { label: "化忌溯源", hint: "化忌溯源倒计时，定位当前化忌冲照宫位、持续多久、何时转运，卡片进对话流", run: () => openFeature("ji") },
                      { label: "人生分叉模拟器", hint: "人生分叉模拟器专业版，重大选择两条路径大限流年逐年推演对比，卡片进对话流", run: () => openFeature("fork") },
                      { label: "流年放映厅", hint: "流年放映厅专业版，未来10年逐年流年卡片推演与关键年标注，卡片进对话流", run: () => openFeature("theater") },
                    ] },
                    { group: "决策", tools: [
                      { label: "一事一断", hint: "一事一断，输入一件事在对话里看成败倾向、应期窗口与变数", run: () => openFeature("onematter") },
                      { label: "决策沙盘", hint: "决策沙盘，输入纠结事项与选项做时机推演对比，卡片进对话流", run: () => openFeature("decision") },
                      { label: "择日助手", hint: "择日助手，按命盘逐日推算吉日排名，卡片进对话流", run: () => openFeature("zeri") },
                      { label: "断语鉴定", hint: "断语鉴定，输入别人给的断语核查图谱依据与盘面是否真有此象，卡片进对话流", run: () => openFeature("duanyu") },
                    ] },
                    { group: "实战", tools: [
                      { label: "事业命盘地图", hint: "事业命盘地图，官禄宫三方四正、适合行业方向与事业高峰期，卡片进对话流", run: () => openFeature("career") },
                      { label: "财运周期表", hint: "财运周期表，财帛宫、大限财运曲线、进财与破财窗口，卡片进对话流", run: () => openFeature("wealth") },
                      { label: "健康宫位图", hint: "健康宫位图，疾厄宫星曜传统部位提醒，只作体质倾向不确诊，卡片进对话流", run: () => openFeature("healthmap") },
                      { label: "家族命盘树", hint: "家族命盘树，录入家人出生信息生成家族关系图，出生信息不保存", run: () => openFeature("family") },
                      { label: "贵人雷达", hint: "贵人雷达，天魁天钺左辅右弼落宫、贵人类型方位与出现时机，卡片进对话流", run: () => openFeature("noble") },
                      { label: "年度报告", hint: "年度报告，流年全景四领域、逐月曲线与可保存报告卡，卡片进对话流", run: () => openFeature("annual") },
                    ] },
                    { group: "留存", tools: [
                      { label: "预测账本", hint: "预测账本，记录断语、置信度、到期回访与命中率，本地保存", run: () => openFeature("ledger") },
                      { label: "命理档案馆", hint: "命理档案馆，历次解读本地归档回看，不含出生信息原文", run: () => openFeature("archive") },
                      { label: "情绪-运势日记", hint: "情绪运势日记，每日记录心情与流日运势对照，月度回顾相关性，本地保存，卡片进对话流", run: () => openFeature("mood") },
                    ] },
                    { group: "研习", tools: [
                      { label: "师承模式", hint: "师承模式，进入独立教学空间：案例库、基础八集进阶四讲专题六讲课程、命盘实例对照、测验与进度", run: () => enterMentor() },
                      { label: "格局图鉴", hint: "格局活体图鉴，命中格局卡牌、成格条件逐项点亮、破格点与古籍出处，卡片进对话流", run: () => openFeature("atlas") },
                      { label: "四化因果链", hint: "四化因果链追踪，点任意星曜单步追踪谁生它、它冲谁、应期年份，卡片进对话流", run: () => openChain() },
                      { label: "飞星模拟器", hint: "飞星模拟器，推演任意宫位宫干飞化与整盘飞星网络，卡片进对话流", run: () => openFlying() },
                      { label: "多流派对照", hint: "多流派对照，直接在对话里看天纪、飞星、三合三派对照答案", run: () => askSchools() },
                    ] },
                  ]).map(({ group, tools }) => (
                    <div key={group} className="flex items-start gap-2">
                      <span className="w-9 shrink-0 pt-1.5 text-[12px] font-bold text-[var(--gold)]">{group}</span>
                      <span className="flex min-w-0 flex-1 flex-wrap gap-1.5" role="group" aria-label={`${group}工具`}>
                        {tools.map((t) => (
                          <button key={t.label} type="button" disabled={!!pending}
                            onClick={() => { setPlusOpen(false); t.run(); }}
                            aria-label={t.hint}
                            className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[13px] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
                            {t.label}
                          </button>
                        ))}
                      </span>
                    </div>
                  ))}
                  <p className="text-[11px] text-[var(--dim)]">
                    也可以直接打字触发，如「一事一断：今年换工作」「师承模式」「情绪日记」「人生分叉」「流年放映厅」「年度报告」。
                  </p>
                </div>
              )}
              <div className="mt-2.5 flex items-start gap-2">
                <button type="button" aria-expanded={plusOpen} data-tour="tools"
                  aria-label={plusOpen ? "收起工具菜单" : "打开工具菜单：解读、运势、推演、决策、实战、留存、研习分组工具"}
                  onClick={() => setPlusOpen((v) => !v)}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-xl font-bold leading-none ${plusOpen
                    ? "border-[var(--gold)] bg-[var(--gold)] text-[var(--on-accent)]"
                    : "border-[var(--gold)]/70 bg-[var(--bg)] text-[var(--gold)]"}`}>
                  {plusOpen ? "×" : "+"}
                </button>
                <div className="min-w-0 flex-1">
                  <AskForm pending={!!pending} onAsk={askFree} partner={!!partner} />
                </div>
              </div>
              <p className="mt-2 hidden text-[11px] leading-4 text-[var(--dim)] sm:block">
                {partner
                  ? "先看结论，点关键点展开分析，再点「依据」核对合盘图谱原文。只谈相处倾向，不作婚嫁断言。"
                  : "先看结论，点关键点展开分析，再点「依据」核对图谱原文。传统文化参考，不构成重大决策依据。"}
              </p>
            </div>
          </section>
        </div>

      </main>
      {tourOverlay}
    </div>
  );
}

/* ---------- 第一屏：输入生日 ---------- */

/* 生日选择器：年/月/日三段式，可直接打字（19900520 连续输入自动跳段、
   粘贴 1990-05-20 自动解析），也可点选（先选年份→月份→日期，不逐月翻日历）。
   天数按年月自动校验（含闰年），未来日期拦截。 */
const MIN_BIRTH_YEAR = 1920;
const WEEKDAY_NAMES = ["日", "一", "二", "三", "四", "五", "六"];
const pad2 = (n: number) => String(n).padStart(2, "0");
const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate();

function parseFullDate(raw: string): [string, string, string] | null {
  const s = raw.trim();
  const sep = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (sep) return [sep[1] ?? "", pad2(Number(sep[2])), pad2(Number(sep[3]))];
  const compact = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compact) return [compact[1] ?? "", compact[2] ?? "", compact[3] ?? ""];
  return null;
}

function dateIssue(yS: string, mS: string, dS: string): { date: string; issue: string } {
  const now = new Date();
  const maxYear = now.getFullYear();
  if (!yS && !mS && !dS) return { date: "", issue: "请先选择出生日期（公历）。" };
  if (yS.length < 4) return { date: "", issue: "年份请填 4 位，如 1990。" };
  const y = Number(yS), m = Number(mS), d = Number(dS);
  if (y < MIN_BIRTH_YEAR || y > maxYear)
    return { date: "", issue: `年份范围 ${MIN_BIRTH_YEAR}–${maxYear}，请检查。` };
  if (!mS) return { date: "", issue: "还差月份。" };
  if (m < 1 || m > 12) return { date: "", issue: "月份应在 1–12 之间。" };
  if (!dS) return { date: "", issue: "还差日期。" };
  const dim = daysInMonth(y, m);
  if (d < 1 || d > dim) return { date: "", issue: `${y} 年 ${m} 月只有 ${dim} 天，请改日期。` };
  if (y === maxYear && (m > now.getMonth() + 1 || (m === now.getMonth() + 1 && d > now.getDate())))
    return { date: "", issue: "出生日期不能晚于今天。" };
  return { date: `${yS}-${pad2(m)}-${pad2(d)}`, issue: "" };
}

const segmentInputCls =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-2.5 text-center text-xl font-bold tabular-nums outline-none focus:border-[var(--gold)]";
const segmentLabelCls = "mb-1 block text-center text-[11px] text-[var(--dim)]";

function BirthDatePicker({ onChange }: { onChange: (date: string, issue: string) => void }) {
  const [yS, setYS] = useState("");
  const [mS, setMS] = useState("");
  const [dS, setDS] = useState("");
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"year" | "month" | "day">("year");
  const [activeDecade, setActiveDecade] = useState(1990);
  const yRef = useRef<HTMLInputElement>(null);
  const mRef = useRef<HTMLInputElement>(null);
  const dRef = useRef<HTMLInputElement>(null);
  const yearScrollRef = useRef<HTMLDivElement>(null);
  const maxYear = new Date().getFullYear();
  const years = Array.from({ length: maxYear - MIN_BIRTH_YEAR + 1 }, (_, i) => MIN_BIRTH_YEAR + i);
  const decades = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020].filter((d) => d <= maxYear);

  const { date, issue } = dateIssue(yS, mS, dS);
  const emit = (y: string, m: string, d: string) => {
    setYS(y); setMS(m); setDS(d);
    const r = dateIssue(y, m, d);
    onChange(r.date, r.issue);
  };
  // 输入中途不报错：只在填完一段且明显不对、或三段齐了仍不对时提示
  const showIssue = !date && issue && (
    (yS.length === 4 && (Number(yS) < MIN_BIRTH_YEAR || Number(yS) > maxYear)) ||
    (mS.length === 2 && (Number(mS) < 1 || Number(mS) > 12)) ||
    (yS.length === 4 && mS && dS.length === 2) ||
    issue.includes("晚于今天")
  );
  const hint = !date && !showIssue && yS.length === 4 && (!mS || !dS) ? issue : "";

  const focusNext = (ref: RefObject<HTMLInputElement | null>) =>
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.select(); });

  const onYearInput = (raw: string) => {
    const full = parseFullDate(raw);
    if (full) { emit(full[0], full[1], full[2]); dRef.current?.blur(); return; }
    const v = raw.replace(/\D/g, "").slice(0, 4);
    emit(v, mS, dS);
    if (v.length === 4) focusNext(mRef);
  };
  const onMonthInput = (raw: string) => {
    const full = parseFullDate(raw);
    if (full) { emit(full[0], full[1], full[2]); return; }
    const v = raw.replace(/\D/g, "").slice(0, 2);
    emit(yS, v, dS);
    if (v.length === 2 || (v.length === 1 && Number(v) >= 2)) focusNext(dRef);
  };
  const onDayInput = (raw: string) => {
    const full = parseFullDate(raw);
    if (full) { emit(full[0], full[1], full[2]); return; }
    const v = raw.replace(/\D/g, "").slice(0, 2);
    emit(yS, mS, v);
    if (v.length === 2) dRef.current?.blur();
  };
  const backspaceToPrev = (value: string, prev: RefObject<HTMLInputElement | null>) =>
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") e.preventDefault();
      if (e.key === "Backspace" && !value) focusNext(prev);
    };

  const scrollYearsTo = (year: number) => {
    const box = yearScrollRef.current;
    const el = box?.querySelector<HTMLElement>(`[data-year="${year}"]`);
    if (box && el) box.scrollTop = Math.max(0, el.offsetTop - box.clientHeight / 2 + el.clientHeight / 2);
  };
  useEffect(() => {
    if (open && step === "year") {
      const target = yS.length === 4 ? Number(yS) : 1995;
      requestAnimationFrame(() => scrollYearsTo(target));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, step]);

  const clampDay = (y: string, m: string, d: string) => {
    if (y.length === 4 && m && d) {
      const dim = daysInMonth(Number(y), Number(m));
      if (Number(d) > dim) return pad2(dim);
    }
    return d;
  };
  const pickYear = (y: number) => {
    setActiveDecade(Math.floor(y / 10) * 10);
    emit(String(y), mS, clampDay(String(y), mS, dS));
    setStep("month");
  };
  const pickMonth = (m: number) => {
    emit(yS, pad2(m), clampDay(yS, pad2(m), dS));
    setStep("day");
  };
  const pickDay = (d: number) => {
    emit(yS, mS, pad2(d));
    setOpen(false);
  };
  const togglePanel = () => {
    if (!open) setStep(yS.length < 4 ? "year" : !mS ? "month" : !dS ? "day" : "year");
    setOpen((v) => !v);
  };

  const yNum = Number(yS), mNum = Number(mS), dNum = Number(dS);
  const dayCount = yS.length === 4 && mNum >= 1 && mNum <= 12 ? daysInMonth(yNum, mNum) : 31;
  const today = new Date();
  const isFutureDay = (d: number) =>
    yNum === maxYear && mNum === today.getMonth() + 1 && d > today.getDate();
  const age = date
    ? maxYear - yNum - (today.getMonth() + 1 < mNum ||
        (today.getMonth() + 1 === mNum && today.getDate() < dNum) ? 1 : 0)
    : 0;

  const stepTab = (s: typeof step, label: string) => (
    <button key={s} type="button" aria-pressed={step === s} onClick={() => setStep(s)}
      className={`flex-1 rounded-lg px-2 py-2 text-sm ${step === s
        ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]" : "bg-[var(--bg)] text-[var(--dim)]"}`}>
      {label}
    </button>
  );
  const gridBtn = (selected: boolean) =>
    `h-11 rounded-lg text-base tabular-nums ${selected
      ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]"
      : "bg-[var(--bg)] hover:border hover:border-[var(--gold)]"}`;

  return (
    <div className="mt-1">
      <div className="flex items-start gap-2" role="group" aria-label="出生日期，年月日三段输入">
        <div className="flex-[1.5]">
          <label htmlFor="birth-year" className={segmentLabelCls}>年</label>
          <input id="birth-year" ref={yRef} aria-label="出生年份" placeholder="1990"
            inputMode="numeric" autoComplete="bday-year" className={segmentInputCls}
            value={yS} onChange={(e) => onYearInput(e.target.value)}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
        </div>
        <span aria-hidden="true" className="pt-9 text-[var(--dim)]">/</span>
        <div className="flex-1">
          <label htmlFor="birth-month" className={segmentLabelCls}>月</label>
          <input id="birth-month" ref={mRef} aria-label="出生月份" placeholder="05"
            inputMode="numeric" autoComplete="bday-month" className={segmentInputCls}
            value={mS} onChange={(e) => onMonthInput(e.target.value)}
            onFocus={(e) => e.target.select()} onKeyDown={backspaceToPrev(mS, yRef)}
            onBlur={() => { if (mS.length === 1) emit(yS, pad2(Number(mS)), dS); }} />
        </div>
        <span aria-hidden="true" className="pt-9 text-[var(--dim)]">/</span>
        <div className="flex-1">
          <label htmlFor="birth-day" className={segmentLabelCls}>日</label>
          <input id="birth-day" ref={dRef} aria-label="出生日期（日）" placeholder="20"
            inputMode="numeric" autoComplete="bday-day" className={segmentInputCls}
            value={dS} onChange={(e) => onDayInput(e.target.value)}
            onFocus={(e) => e.target.select()} onKeyDown={backspaceToPrev(dS, mRef)}
            onBlur={() => { if (dS.length === 1) emit(yS, mS, pad2(Number(dS))); }} />
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-[11px] leading-4 text-[var(--dim)]">
          可连续输入 19900520，或粘贴 1990-05-20
        </p>
        <button type="button" onClick={togglePanel} aria-expanded={open}
          className="shrink-0 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--gold)]">
          {open ? "收起选择器 ▲" : "点选年月日 ▼"}
        </button>
      </div>

      {open && (
        <div className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
          <div className="flex gap-1.5" role="group" aria-label="选择步骤">
            {stepTab("year", yS.length === 4 ? `${yS} 年` : "选年份")}
            {stepTab("month", mS ? `${Number(mS)} 月` : "选月份")}
            {stepTab("day", dS ? `${Number(dS)} 日` : "选日期")}
          </div>

          {step === "year" && (
            <>
              <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="按年代定位">
                {decades.map((dec) => (
                  <button key={dec} type="button" aria-pressed={activeDecade === dec}
                    onClick={() => { setActiveDecade(dec); scrollYearsTo(dec); }}
                    className={`rounded-full px-2.5 py-1 text-xs ${activeDecade === dec
                      ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                      : "border border-[var(--border)] text-[var(--dim)]"}`}>
                    {dec}年代
                  </button>
                ))}
              </div>
              <div ref={yearScrollRef} className="relative mt-2 max-h-52 overflow-y-auto pr-1"
                role="group" aria-label="年份列表，可滚动">
                <div className="grid grid-cols-5 gap-1.5">
                  {years.map((y) => (
                    <button key={y} type="button" data-year={y} aria-label={`${y}年`}
                      aria-pressed={yS === String(y)} onClick={() => pickYear(y)}
                      className={gridBtn(yS === String(y))}>
                      {y}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {step === "month" && (
            <div className="mt-2.5 grid grid-cols-4 gap-1.5" role="group" aria-label="月份列表">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <button key={m} type="button" aria-label={`${m}月`} aria-pressed={mNum === m}
                  disabled={yNum === maxYear && m > today.getMonth() + 1}
                  onClick={() => pickMonth(m)}
                  className={`${gridBtn(mNum === m)} disabled:opacity-30`}>
                  {m}月
                </button>
              ))}
            </div>
          )}

          {step === "day" && (
            <>
              {!(yS.length === 4 && mS) && (
                <p className="mt-2 text-[11px] text-[var(--dim)]">先选年份和月份，天数会自动按该月校验。</p>
              )}
              <div className="mt-2.5 grid grid-cols-7 gap-1.5" role="group" aria-label="日期列表">
                {Array.from({ length: dayCount }, (_, i) => i + 1).map((d) => (
                  <button key={d} type="button" aria-label={`${d}日`} aria-pressed={dNum === d}
                    disabled={isFutureDay(d)} onClick={() => pickDay(d)}
                    className={`${gridBtn(dNum === d)} disabled:opacity-30`}>
                    {d}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <p aria-live="polite" className="mt-2 min-h-5 text-sm">
        {date ? (
          <span className="text-[var(--gold)]">
            ✓ 已选 {yNum} 年 {mNum} 月 {dNum} 日（星期{WEEKDAY_NAMES[new Date(yNum, mNum - 1, dNum).getDay()]}）
            {age > 0 && <span className="text-[var(--dim)]"> · 现年 {age} 岁</span>}
          </span>
        ) : showIssue ? (
          <span role="alert" className="text-[var(--vermillion)]">{issue}</span>
        ) : hint ? (
          <span className="text-[var(--dim)]">{hint}</span>
        ) : null}
      </p>
    </div>
  );
}

/* 出生时间：时/分两段输入（可连续输入 2010 或粘贴 20:10）+ 点选面板，
   选完即时提示对应时辰。 */
function timeIssue(hS: string, minS: string): { time: string; issue: string } {
  if (!hS && !minS) return { time: "", issue: "请填写出生时间；不确定就切到「只知时辰」。" };
  if (!hS) return { time: "", issue: "还差小时（0–23）。" };
  const h = Number(hS), min = Number(minS);
  if (h > 23) return { time: "", issue: "小时应在 0–23 之间。" };
  if (!minS) return { time: "", issue: "还差分钟。" };
  if (min > 59) return { time: "", issue: "分钟应在 0–59 之间。" };
  return { time: `${pad2(h)}:${pad2(min)}`, issue: "" };
}

function BirthTimePicker({ onChange }: { onChange: (time: string, issue: string) => void }) {
  const [hS, setHS] = useState("");
  const [minS, setMinS] = useState("");
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"hour" | "minute">("hour");
  const hRef = useRef<HTMLInputElement>(null);
  const minRef = useRef<HTMLInputElement>(null);

  const { time, issue } = timeIssue(hS, minS);
  const emit = (h: string, min: string) => {
    setHS(h); setMinS(min);
    const r = timeIssue(h, min);
    onChange(r.time, r.issue);
  };
  const showIssue = !time && issue && (
    (hS.length === 2 && Number(hS) > 23) || (minS.length === 2 && Number(minS) > 59)
  );
  const shichen = time
    ? SHICHEN.find((s) => {
        const h = Number(hS);
        const idx = Math.floor(((h + 1) % 24) / 2);
        return SHICHEN[idx]?.name === s.name;
      })
    : undefined;

  const onHourInput = (raw: string) => {
    const sep = raw.trim().match(/^(\d{1,2})[:：](\d{1,2})$/);
    const compact = raw.trim().match(/^(\d{2})(\d{2})$/);
    if (sep) { emit(pad2(Number(sep[1])), pad2(Number(sep[2]))); return; }
    if (compact) { emit(compact[1] ?? "", compact[2] ?? ""); return; }
    const v = raw.replace(/\D/g, "").slice(0, 2);
    emit(v, minS);
    if (v.length === 2 || (v.length === 1 && Number(v) >= 3))
      requestAnimationFrame(() => { minRef.current?.focus(); minRef.current?.select(); });
  };
  const onMinuteInput = (raw: string) => {
    const v = raw.replace(/\D/g, "").slice(0, 2);
    emit(hS, v);
    if (v.length === 2) minRef.current?.blur();
  };
  const pickHour = (h: number) => { emit(pad2(h), minS); setStep("minute"); };
  const pickMinute = (min: number) => { emit(hS, pad2(min)); setOpen(false); };

  const gridBtn = (selected: boolean) =>
    `h-11 rounded-lg text-base tabular-nums ${selected
      ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]"
      : "bg-[var(--bg)] hover:border hover:border-[var(--gold)]"}`;

  return (
    <div className="mt-1">
      <div className="flex items-start gap-2" role="group" aria-label="出生时间，时分两段输入">
        <div className="flex-1">
          <label htmlFor="birth-hour" className={segmentLabelCls}>时（0–23）</label>
          <input id="birth-hour" ref={hRef} aria-label="出生小时" placeholder="20"
            inputMode="numeric" className={segmentInputCls}
            value={hS} onChange={(e) => onHourInput(e.target.value)}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
            onBlur={() => { if (hS.length === 1) emit(pad2(Number(hS)), minS); }} />
        </div>
        <span aria-hidden="true" className="pt-9 text-xl font-bold text-[var(--dim)]">:</span>
        <div className="flex-1">
          <label htmlFor="birth-minute" className={segmentLabelCls}>分</label>
          <input id="birth-minute" ref={minRef} aria-label="出生分钟" placeholder="10"
            inputMode="numeric" className={segmentInputCls}
            value={minS} onChange={(e) => onMinuteInput(e.target.value)}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
              if (e.key === "Backspace" && !minS)
                requestAnimationFrame(() => { hRef.current?.focus(); hRef.current?.select(); });
            }}
            onBlur={() => { if (minS.length === 1) emit(hS, pad2(Number(minS))); }} />
        </div>
        <div className="flex-1 pt-5">
          <button type="button" aria-expanded={open}
            onClick={() => { if (!open) setStep(hS ? "minute" : "hour"); setOpen((v) => !v); }}
            className="h-12 w-full rounded-lg border border-[var(--border)] text-sm text-[var(--gold)]">
            {open ? "收起 ▲" : "点选时间 ▼"}
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
          <div className="flex gap-1.5" role="group" aria-label="选择步骤">
            <button type="button" aria-pressed={step === "hour"} onClick={() => setStep("hour")}
              className={`flex-1 rounded-lg px-2 py-2 text-sm ${step === "hour"
                ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]" : "bg-[var(--bg)] text-[var(--dim)]"}`}>
              {hS ? `${Number(hS)} 时` : "选小时"}
            </button>
            <button type="button" aria-pressed={step === "minute"} onClick={() => setStep("minute")}
              className={`flex-1 rounded-lg px-2 py-2 text-sm ${step === "minute"
                ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]" : "bg-[var(--bg)] text-[var(--dim)]"}`}>
              {minS ? `${Number(minS)} 分` : "选分钟"}
            </button>
          </div>
          {step === "hour" ? (
            <div className="mt-2.5 grid grid-cols-6 gap-1.5" role="group" aria-label="小时列表">
              {Array.from({ length: 24 }, (_, h) => (
                <button key={h} type="button" aria-label={`${h}时`} aria-pressed={Number(hS) === h && !!hS}
                  onClick={() => pickHour(h)} className={gridBtn(!!hS && Number(hS) === h)}>
                  {h}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="mt-2.5 grid grid-cols-4 gap-1.5" role="group" aria-label="分钟列表（每5分钟）">
                {Array.from({ length: 12 }, (_, i) => i * 5).map((min) => (
                  <button key={min} type="button" aria-label={`${min}分`}
                    aria-pressed={!!minS && Number(minS) === min}
                    onClick={() => pickMinute(min)} className={gridBtn(!!minS && Number(minS) === min)}>
                    {pad2(min)}分
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-[var(--dim)]">精确到分钟可直接在上方输入，如 20:10。</p>
            </>
          )}
        </div>
      )}

      <p aria-live="polite" className="mt-2 min-h-5 text-sm">
        {time && shichen ? (
          <span className="text-[var(--gold)]">
            ✓ 已选 {time} · 约对应{shichen.name}（{shichen.range}）
          </span>
        ) : showIssue ? (
          <span role="alert" className="text-[var(--vermillion)]">{issue}</span>
        ) : null}
      </p>
    </div>
  );
}

const EXAMPLE_B: Required<Birth> = { date: "1990-05-20", time: "09:30", gender: "female", city: "北京" };

function BirthEntry({ onCast, onEnterMentor, animOn, onAnimChange, soundOn, onSoundChange,
  user, notice, onOpenAccount, onBackToLogin, onReplayTour, savedCharts }: {
  onCast: (b: Birth, c: Chart, p?: { birth: Birth; chart: Chart }) => void;
  /** 师承模式独立入口：点即进教学空间（案例库/课程/实例对照/进度），无需先排盘 */
  onEnterMentor: () => void;
  animOn: boolean; onAnimChange: (v: boolean) => void;
  soundOn: boolean; onSoundChange: (v: boolean) => void;
  user: AuthUser | null; notice: string;
  onOpenAccount: () => void; onBackToLogin: () => void;
  onReplayTour: () => void;
  savedCharts: ReactNode;
}) {
  const [theme] = useTheme(); // 介绍语文案随主题气质变（theme.tsx copy）
  const [mode, setMode] = useState<"single" | "dual">("single");
  const [first, setFirst] = useState<{ birth: Birth; chart: Chart } | null>(null);
  const [date, setDate] = useState("");
  const [dateIssueText, setDateIssueText] = useState("请先选择出生日期（公历）。");
  const [timeMode, setTimeMode] = useState<"exact" | "shichen" | "calibrate">("exact");
  const [calStart, setCalStart] = useState(8); // 申时
  const [calEnd, setCalEnd] = useState(11); // 亥时
  const [showCalibrate, setShowCalibrate] = useState(false);
  const [time, setTime] = useState("");
  const [timeIssueText, setTimeIssueText] = useState("请填写出生时间；不确定就切到「只知时辰」。");
  const [shichen, setShichen] = useState("午时");
  const [gender, setGender] = useState<"male" | "female" | "">("");
  const [city, setCity] = useState("");
  const [error, setError] = useState("");
  const [casting, setCasting] = useState(false);

  const resetFields = () => {
    setDate(""); setDateIssueText("请先选择出生日期（公历）。");
    setTime(""); setTimeIssueText("请填写出生时间；不确定就切到「只知时辰」。");
    setGender(""); setCity(""); setError("");
  };
  const cast = async (b: Birth) => {
    setCasting(true); setError("");
    try {
      const { chart } = await api.castChart(b);
      if (mode === "dual" && !first) {
        // 合盘第一步完成：暂存甲方，同一表单录入乙方（key 变化重置选择器）
        setFirst({ birth: b, chart });
        resetFields();
      } else if (mode === "dual" && first) {
        onCast(first.birth, first.chart, { birth: b, chart });
      } else {
        onCast(b, chart);
      }
    } catch {
      setError("排盘失败，请检查出生日期后重试。");
    } finally { setCasting(false); }
  };
  const castExampleDual = async () => {
    setCasting(true); setError("");
    try {
      const [ra, rb] = await Promise.all([api.castChart(EXAMPLE), api.castChart(EXAMPLE_B)]);
      onCast(EXAMPLE, ra.chart, { birth: EXAMPLE_B, chart: rb.chart });
    } catch {
      setError("排盘失败，请重试。");
    } finally { setCasting(false); }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!date) { setError(dateIssueText); return; }
    if (!gender) { setError("请选择性别，排盘大限顺逆以此为准。"); return; }
    if (timeMode === "calibrate") {
      const count = ((calEnd - calStart + 12) % 12) + 1;
      if (count < 2 || count > 6) {
        setError("定盘时段请选 2–6 个相邻时辰（范围越窄，校正越准）。");
        return;
      }
      setError("");
      setShowCalibrate(true);
      return;
    }
    const t = timeMode === "exact" ? time : SHICHEN.find((s) => s.name === shichen)?.time ?? "11:30";
    if (!t) { setError(timeIssueText); return; }
    void cast({ date, time: t, gender, city: city || undefined });
  };

  const inputCls = "mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base";
  return (
    <div data-anim={animOn ? "on" : "off"} className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <Starfield animOn={animOn} />
      <main className="relative z-10 mx-auto flex min-h-dvh-safe w-full max-w-md flex-col justify-center px-5 py-6 pb-safe">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <UserChip user={user} onClick={user ? onOpenAccount : onBackToLogin} />
          <span className="flex flex-wrap items-center justify-end gap-2">
          <ThemeSwitcher compact />
          <button type="button" onClick={onReplayTour} aria-label="重看功能引导"
            className="rounded-full border border-[var(--border)] px-3 py-1.5 text-[13px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
            功能引导
          </button>
          {user ? (
            <button type="button" onClick={onOpenAccount}
              className="rounded-full border border-[var(--border)] px-3.5 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
              账号管理{user.role === "admin" ? " · 用户管理" : ""}
            </button>
          ) : (
            <button type="button" onClick={onBackToLogin}
              className="rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-sm font-bold text-[var(--on-accent)]">
              登录 / 注册
            </button>
          )}
          </span>
        </div>
        {notice && (
          <p role="status" className="mb-4 rounded-lg border border-[#4d8a72] bg-[#4d8a72]/15 px-3 py-2 text-sm leading-5">
            {notice}
          </p>
        )}
        {!user && (
          <p className="mb-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] leading-5 text-[var(--dim)]">
            当前是游客体验：可排盘并完成一次完整解读，游客数据不保存。解读后注册或登录，数据保存在自己的账号下，换设备也能继续。
          </p>
        )}
        <div className="text-center">
          <div aria-hidden="true" className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-[var(--gold)] font-ziwei-serif text-2xl font-black text-[var(--gold)]">
            紫微
          </div>
          <h1 className="font-ziwei-serif text-2xl font-bold leading-snug">
            {mode === "dual"
              ? (first ? "再输入乙方的生日" : "双人合盘，先输入甲方生日")
              : user ? `${user.displayName}，先排一张属于你的命盘` : "先排一张属于你的命盘"}
          </h1>
          <p className="mt-2 text-sm leading-6 text-[var(--dim)]">
            {mode === "dual"
              ? "两人各排一张盘，看夫妻宫互照、四化互入与契合度，再对着双盘和 Agent 对话分析。"
              : themeDef(theme).copy.entryIntro}
          </p>
          <div className="mt-4 flex justify-center" role="group" aria-label="选择模式：单人排盘、双人合盘或师承模式">
            <div className="flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1 text-sm">
              {([["single", "单人排盘"], ["dual", "双人合盘"]] as const).map(([m, label]) => (
                <button key={m} type="button" aria-pressed={mode === m}
                  onClick={() => { setMode(m); setFirst(null); resetFields(); }}
                  className={`rounded-full px-3.5 py-1.5 sm:px-4 ${mode === m
                    ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]" : "text-[var(--dim)]"}`}>
                  {label}
                </button>
              ))}
              <button type="button" onClick={onEnterMentor}
                aria-label="师承模式，进入独立教学空间：案例库、基础进阶专题课程、实例对照、测验与进度，无需先排盘"
                className="rounded-full px-3.5 py-1.5 font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)] sm:px-4">
                师承模式
              </button>
            </div>
          </div>
          <p className="mt-2 text-[12px] leading-5 text-[var(--dim)]">
            师承模式是独立教学空间：进来先看案例库（名人盘 · 课堂命例 · 格局案例），
            再上基础、进阶、专题课程，做实例对照练习与测验，无需先排盘。
          </p>
          <ol className="mt-4 flex items-center justify-center gap-2 text-xs text-[var(--dim)]">
            {(mode === "dual" ? ["甲方生日", "乙方生日", "合盘对话"] : ["输入生日", "生成命盘", "对话解读"]).map((s, i) => (
              <li key={s} className="flex items-center gap-2">
                {i > 0 && <span aria-hidden="true">→</span>}
                <span>
                  <span className="mr-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-[var(--gold)] text-[10px] font-bold text-[var(--on-accent)]">{i + 1}</span>
                  {s}
                </span>
              </li>
            ))}
          </ol>
        </div>

        {mode === "single" && savedCharts}
        {showCalibrate && date && gender && (
          <CalibrateFlow date={date} gender={gender} city={city || undefined}
            startHourIndex={calStart} endHourIndex={calEnd}
            onCast={(b, c) => onCast(b, c)}
            onBack={() => setShowCalibrate(false)} />
        )}
        <form key={`${mode}-${first ? "b" : "a"}`} onSubmit={submit} data-tour="cast-form"
          className={`mt-5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 ${showCalibrate ? "hidden" : ""}`}>
          {mode === "dual" && (
            <p className="mb-3 flex items-center justify-between text-sm">
              <span className="font-bold text-[var(--gold)]">
                {first ? "乙方（第二人）" : "甲方（第一人）"}
              </span>
              {first && (
                <button type="button" onClick={() => { setFirst(null); resetFields(); }}
                  className="rounded-full border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--dim)]">
                  返回重填甲方
                </button>
              )}
            </p>
          )}
          <span className="text-sm font-bold">出生日期（公历）</span>
          <BirthDatePicker onChange={(d, issue) => {
            setDate(d); setDateIssueText(issue);
            if (d) setError("");
          }} />

          <div className="mt-4 flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between">
            <span className="shrink-0 text-sm font-bold">出生时间</span>
            <div className="flex flex-wrap rounded-full border border-[var(--border)] p-0.5 text-xs" role="group" aria-label="时间输入方式">
              {([["exact", "精确时间"], ["shichen", "只知时辰"],
                ...(mode === "single" ? [["calibrate", "时辰不确定？定盘校正"]] as const : []),
              ] as const).map(([mode, label]) => (
                <button key={mode} type="button" aria-pressed={timeMode === mode} onClick={() => setTimeMode(mode)}
                  className={`rounded-full px-2.5 py-1 ${timeMode === mode ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]" : "text-[var(--dim)]"}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {timeMode === "exact" ? (
            <BirthTimePicker onChange={(t, issue) => {
              setTime(t); setTimeIssueText(issue);
              if (t) setError("");
            }} />
          ) : timeMode === "calibrate" ? (
            <div className="mt-1">
              <p className="text-[13px] leading-5 text-[var(--dim)]">
                只记得大概时段？选一个范围（2–6 个相邻时辰），Agent 会逐轮提问关键事件与性格特征，
                给候选时辰打分收敛，再一键用最可能时辰排盘。
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cal-start" className="text-[12px] text-[var(--dim)]">大致从</label>
                  <select id="cal-start" aria-label="定盘起始时辰" className={inputCls}
                    value={calStart} onChange={(e) => setCalStart(Number(e.target.value))}>
                    {SHICHEN.map((s, i) => <option key={s.name} value={i}>{s.name}（{s.range}）</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="cal-end" className="text-[12px] text-[var(--dim)]">到</label>
                  <select id="cal-end" aria-label="定盘结束时辰" className={inputCls}
                    value={calEnd} onChange={(e) => setCalEnd(Number(e.target.value))}>
                    {SHICHEN.map((s, i) => <option key={s.name} value={i}>{s.name}（{s.range}）</option>)}
                  </select>
                </div>
              </div>
              <button type="button"
                onClick={() => {
                  setDate(EXAMPLE.date); setGender(EXAMPLE.gender); setCity(EXAMPLE.city);
                  setCalStart(8); setCalEnd(11); setError(""); setShowCalibrate(true);
                }}
                className="mt-2.5 w-full rounded-lg border border-dashed border-[var(--border)] px-4 py-2.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
                用示例体验定盘（1985-07-04 上海 男，申时–亥时之间）
              </button>
            </div>
          ) : (
            <div className="mt-1 grid grid-cols-4 gap-1.5" role="group" aria-label="选择时辰">
              {SHICHEN.map((s) => (
                <button key={s.name} type="button" aria-pressed={shichen === s.name} onClick={() => setShichen(s.name)}
                  className={`rounded-lg border px-1 py-1.5 text-sm ${shichen === s.name
                    ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                    : "border-[var(--border)] bg-[var(--bg)]"}`}>
                  {s.name}<span className="block text-[10px] opacity-70">{s.range}</span>
                </button>
              ))}
            </div>
          )}
          <p className="mt-1.5 text-[11px] leading-4 text-[var(--dim)]">
            {timeMode === "shichen" ? "按所选时辰中点排盘；临界时辰盘面可能不同。"
              : timeMode === "calibrate" ? "定盘结论是特征匹配的概率推断，置信度与打分规则全程可见。"
              : "会按出生城市做真太阳时校正，晚子时按次日。"}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <span className="text-sm font-bold">性别</span>
              <div className="mt-1 grid grid-cols-2 gap-1.5" role="group" aria-label="性别">
                {(["male", "female"] as const).map((g) => (
                  <button key={g} type="button" aria-pressed={gender === g} onClick={() => setGender(g)}
                    className={`rounded-lg border py-2.5 ${gender === g
                      ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                      : "border-[var(--border)] bg-[var(--bg)]"}`}>{g === "male" ? "男" : "女"}</button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="birth-city" className="text-sm font-bold">出生城市</label>
              <select id="birth-city" aria-label="出生城市" className={inputCls}
                value={city} onChange={(e) => setCity(e.target.value)}>
                <option value="">不指定</option>
                {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          {error && <p role="alert" className="mt-3 text-sm text-[var(--vermillion)]">{error}</p>}
          <button type="submit" disabled={casting}
            className="mt-5 w-full rounded-lg bg-[var(--gold)] px-4 py-3 text-base font-bold text-[var(--on-accent)] disabled:opacity-60">
            {casting ? "排盘中…安星布宫"
              : mode === "dual" ? (first ? "生成双盘，开始合盘" : "下一步：输入乙方生日")
              : timeMode === "calibrate" ? "开始定盘校正（逐轮提问）"
              : "开始排盘"}
          </button>
          {mode === "single" ? (
            <button type="button" disabled={casting} onClick={() => void cast(EXAMPLE)}
              className="mt-2 w-full rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-60">
              先用示例盘体验（1985-07-04 上海 男）
            </button>
          ) : (
            <button type="button" disabled={casting} onClick={() => void castExampleDual()}
              className="mt-2 w-full rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-60">
              先用示例双人体验合盘（甲方上海男 × 乙方北京女）
            </button>
          )}
          <p className="mt-3 flex flex-wrap items-center justify-center gap-2 text-center text-[11px] leading-4 text-[var(--dim)]">
            出生信息只用于本次排盘计算，默认不保存；登录后可主动保存命盘到自己账号。
            <AnimToggle animOn={animOn} onChange={onAnimChange} />
            <SoundToggle soundOn={soundOn} onChange={onSoundChange} />
          </p>
        </form>
      </main>
    </div>
  );
}

/* ---------- 命盘方盘 ---------- */

export interface YearOverlay {
  year: number;
  badges: { star: string; mutagen: string; palace: string }[];
  yearlyMingPalace: string | null;
  decadePalace: string | null;
  label?: string; // 时间层名（大限/流年/流月/流日/流时），缺省流年
  short?: string; // 徽标前缀（限/年/月/日/时）
  rearranged?: Record<string, string>; // 本命宫 -> 该层重排宫名
}

function ChartGrid({ chart, selected, onSelect, annotations, activeSection, pulseKey,
  entering, animOn, hoverAnn, flippedPalace, flipKey, patternPalaces, patternStars,
  heatOn, palaceScores, yearOverlay, compact }: {
  chart: Chart; selected: string; onSelect: (name: string) => void;
  annotations: ChartAnnotation[]; activeSection: number | null; pulseKey: number;
  entering: boolean; animOn: boolean; hoverAnn: ChartAnnotation | null;
  flippedPalace: string | null; flipKey: number;
  patternPalaces: Set<string>; patternStars: Set<string>;
  heatOn: boolean; palaceScores: Map<string, PalaceScore>;
  yearOverlay: YearOverlay | null;
  /** 三联动舞台手机端吸顶时压缩盘面：藏大限年龄行与重排宫名，给时间轴/K线留出同屏空间 */
  compact?: boolean;
}) {
  const byBranch = new Map(chart.palaces.map((p) => [p.branch, p]));
  const containerRef = useRef<HTMLDivElement>(null);
  const palaceRefs = useRef(new Map<string, HTMLButtonElement>());
  const [centers, setCenters] = useState<Record<string, { x: number; y: number; w: number; h: number }>>({});

  // 实测每个宫位格的中心，SVG 箭头/编号徽标据此定位（移动端折叠展开后 RO 会重测）
  useLayoutEffect(() => {
    const box = containerRef.current;
    if (!box) return;
    const measure = () => {
      const br = box.getBoundingClientRect();
      if (br.width === 0) return;
      const next: Record<string, { x: number; y: number; w: number; h: number }> = {};
      palaceRefs.current.forEach((el, name) => {
        const r = el.getBoundingClientRect();
        next[name] = {
          x: r.left - br.left + r.width / 2, y: r.top - br.top + r.height / 2,
          w: r.width, h: r.height,
        };
      });
      setCenters(next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [chart]);

  // 入场动画：星曜按盘面顺序逐颗落入的延迟表
  const starDelay = new Map<string, number>();
  {
    let order = 0;
    for (const branch of GRID_BRANCHES) {
      const p = byBranch.get(branch);
      if (!p) continue;
      for (const s of [...p.majorStars, ...p.minorStars])
        starDelay.set(`${p.name}|${s.name}`, 150 + order++ * 55);
    }
  }

  // 减负：盘面只标注当前选中的一个关键点；hover 关键点时临时覆盖
  const activeAnn = hoverAnn ?? annotations.find((a) => a.section === activeSection);
  const activePalaces = new Set(activeAnn?.palaces ?? []);
  const highlightedStars = new Set(activeAnn?.stars ?? []);
  const lineFor = (r: ChartRelation) => {
    const a = centers[r.from], b = centers[r.to];
    if (!a || !b || r.from === r.to) return null;
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    return {
      x1: a.x + ux * 16, y1: a.y + uy * 16,
      x2: b.x - ux * 22, y2: b.y - uy * 22,
    };
  };
  const pathFor = (r: ChartRelation) => {
    const l = lineFor(r);
    return l ? `M ${l.x1} ${l.y1} L ${l.x2} ${l.y2}` : null;
  };

  // 三方四正光网：标注涉及三方四正时以该焦点为准，否则以选中宫位为准
  const trineFocus = activeAnn?.relations.find((r) => r.kind === "trine")?.from ?? selected;
  const trineNames = trinePalaces(chart, trineFocus); // [对宫, 三合, 三合]
  const triPoints = [trineFocus, trineNames[1], trineNames[2]]
    .map((n) => (n ? centers[n] : undefined))
    .filter((c): c is { x: number; y: number; w: number; h: number } => !!c);
  const oppCenter = trineNames[0] ? centers[trineNames[0]] : undefined;
  const focusCenter = centers[trineFocus];
  const showTrineNet = !entering && triPoints.length === 3;

  // 入场四化飞星：从盘心飞向落宫的弧线
  const boxW = Math.max(0, ...Object.values(centers).map((c) => c.x + c.w / 2));
  const boxH = Math.max(0, ...Object.values(centers).map((c) => c.y + c.h / 2));
  const sihuaFlights = entering ? chart.sihua.map((s, i) => {
    const target = centers[s.palace];
    if (!target || boxW === 0) return null;
    const cx = boxW / 2, cy = boxH / 2;
    const mx = (cx + target.x) / 2 + (i % 2 === 0 ? 34 : -34);
    const my = (cy + target.y) / 2 - 30;
    const mut = s.mutagen.replace(/^化/, "");
    return {
      key: `${s.star}${s.mutagen}`,
      path: `M ${cx} ${cy} Q ${mx} ${my} ${target.x} ${target.y}`,
      color: RELATION_COLOR[MUTAGEN_KIND[mut] ?? "lu"],
      begin: 0.9 + i * 0.28, target,
    };
  }).filter((f): f is NonNullable<typeof f> => !!f) : [];

  return (
    <div ref={containerRef} className="relative">
    <div className="grid grid-cols-4 gap-1" role="grid" aria-label="十二宫命盘盘面">
      <div className={`col-span-2 col-start-2 row-span-2 row-start-2 flex flex-col items-center justify-center rounded-lg border border-[var(--gold)] bg-[var(--surface-2)] p-2 text-center ${entering ? "cell-in" : ""}`}>
        <p className="font-ziwei-serif text-sm font-bold leading-5">{chart.lunarDate}</p>
        <p className="mt-0.5 text-[11px] leading-4 text-[var(--dim)]">{chart.chineseDate}</p>
        <p className="font-ziwei-serif mt-1 text-lg font-black text-[var(--gold)]">{chart.fiveElementsClass}</p>
        <p className="text-[11px] leading-4 text-[var(--dim)]">
          命主{chart.soulStar} · 身主{chart.bodyStar}<br />
          {chart.trueSolar.hourName}（真太阳时 {chart.trueSolar.offsetMinutes > 0 ? "+" : ""}{chart.trueSolar.offsetMinutes} 分钟）
        </p>
      </div>
      {GRID_BRANCHES.map((branch, cellIdx) => {
        const p = byBranch.get(branch);
        if (!p) return <div key={branch} className="rounded-lg bg-[var(--surface)]" />;
        const isSelected = selected === p.name;
        const isActivePalace = activePalaces.has(p.name);
        const isPatternPalace = patternPalaces.has(p.name);
        const heat = palaceScores.get(p.name);
        const yearBadges = yearOverlay?.badges.filter((b) => b.palace === p.name) ?? [];
        const isYearlyMing = yearOverlay?.yearlyMingPalace === p.name;
        const isDecadePalace = yearOverlay?.decadePalace === p.name;
        const layerPalaceName = yearOverlay?.rearranged?.[p.name];
        const starCls = (_name: string) =>
          entering ? "star-drop" : "";
        const starStyle = (name: string) =>
          entering ? { animationDelay: `${starDelay.get(`${p.name}|${name}`) ?? 150}ms` } : undefined;
        return (
          <button key={`${branch}-${isActivePalace ? pulseKey : 0}`} type="button"
            ref={(el) => { if (el) palaceRefs.current.set(p.name, el); }}
            data-palace={p.name}
            onClick={() => onSelect(p.name)} aria-pressed={isSelected}
            aria-label={`${p.name} ${p.stemBranch}${heatOn && heat ? `，吉凶热力${heat.score}分${heat.level}` : ""}${yearOverlay && yearBadges.length ? `，${yearOverlay.year}年流年${yearBadges.map((b) => `${b.star}化${b.mutagen}`).join("、")}落此宫` : ""}${isYearlyMing ? `，${yearOverlay?.year}年流年命宫` : ""}${isDecadePalace ? "，所处大限宫" : ""}${isActivePalace && activeAnn
              ? `，当前关键点「${activeAnn.heading}」标注此宫` : ""}，点击翻牌看详解`}
            style={{
              ...(entering ? { animationDelay: `${cellIdx * 60}ms` } : {}),
              ...(heatOn && heat && !isActivePalace && !isPatternPalace
                ? { backgroundColor: heatTint(heat.score) } : {}),
            }}
            className={`heat-fade relative min-h-[104px] ${compact ? "max-lg:min-h-[70px]" : ""} rounded-lg border p-1.5 text-left align-top transition-shadow ${entering ? "cell-in" : ""} ${flippedPalace === p.name && flipKey > 0 ? "palace-flip" : ""} ${isActivePalace
              ? "palace-active border-[var(--gold)] bg-[var(--surface-2)] ring-2 ring-[var(--gold)]"
              : isPatternPalace
                ? "border-[var(--gold)] bg-[var(--surface-2)] shadow-[0_0_16px_color-mix(in_srgb,var(--gold)_45%,transparent)] ring-1 ring-[var(--gold)]"
                : isYearlyMing
                  ? "border-[var(--gold)] bg-[var(--surface-2)] shadow-[0_0_14px_color-mix(in_srgb,var(--gold)_35%,transparent)] ring-2 ring-[var(--gold)]"
                  : isSelected
                  ? "border-[var(--gold)] bg-[var(--surface-2)] ring-1 ring-[var(--gold)]"
                  : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--gold)]"}`}>
            <span className="flex items-baseline justify-between">
              <span className={`font-ziwei-serif whitespace-nowrap text-[13px] font-bold ${p.name === "命宫" ? "text-[var(--vermillion)]" : ""}`}>
                {p.name}{p.isBodyPalace ? <span className="ml-0.5 rounded bg-[var(--gold)] px-0.5 text-[9px] text-[var(--on-accent)]">身</span> : null}
              </span>
              <span className="flex items-center gap-1">
                {heatOn && heat && (
                  <span className={`rounded-full px-1 text-[9px] font-bold leading-3.5 ${heatChip(heat.score)}`}>
                    {heat.score}
                  </span>
                )}
                <span className="text-[10px] text-[var(--dim)]">{p.stemBranch}</span>
              </span>
            </span>
            <span className="mt-0.5 block">
              {p.majorStars.map((s) => (
                <span key={s.name} className={`mr-1 inline-block ${starCls(s.name)}`} style={starStyle(s.name)}>
                  <span className={`font-ziwei-serif text-[13px] font-bold ${highlightedStars.has(s.name) || patternStars.has(s.name)
                    ? "rounded bg-[var(--gold)] px-0.5 text-[var(--on-accent)]" : ""}`}>{s.name}</span>
                  {s.brightness && <span className="text-[9px] text-[var(--dim)]">{s.brightness}</span>}
                  {s.mutagen && (
                    <span className={`ml-0.5 rounded px-0.5 text-[9px] font-bold ${MUTAGEN_STYLE[s.mutagen] ?? ""}`}>{s.mutagen}</span>
                  )}
                </span>
              ))}
              {p.majorStars.length === 0 && <span className="text-[10px] text-[var(--dim)]">无主星</span>}
            </span>
            <span className="mt-0.5 block text-[10px] leading-4 text-[var(--dim)]">
              {p.minorStars.map((s) => (
                <span key={s.name} className={`mr-1 inline-block ${starCls(s.name)} ${highlightedStars.has(s.name) || patternStars.has(s.name)
                  ? "rounded bg-[var(--gold)] px-0.5 font-bold text-[var(--on-accent)]" : ""}`}
                  style={starStyle(s.name)}>
                  {s.name}{s.mutagen ? `化${s.mutagen}` : ""}
                </span>
              ))}
            </span>
            {p.decadal && (
              <span className={`mt-0.5 text-[9px] text-[var(--dim)] ${compact ? "hidden lg:block" : "block"}`}>大限 {p.decadal.range[0]}–{p.decadal.range[1]}岁</span>
            )}
            {yearOverlay && (yearBadges.length > 0 || isYearlyMing || isDecadePalace || layerPalaceName) && (
              <span className="mt-1 flex flex-wrap gap-0.5">
                {layerPalaceName && (
                  <span className={`rounded bg-[var(--surface-2)] px-1 text-[9px] leading-3.5 text-[var(--gold)] ${compact ? "hidden lg:inline-block" : ""}`}>
                    {yearOverlay.label ?? "流年"}·{layerPalaceName.replace("宫", "")}
                  </span>
                )}
                {isYearlyMing && (
                  <span className="rounded bg-[var(--gold)] px-1 text-[9px] font-bold leading-3.5 text-[var(--on-accent)]">
                    {yearOverlay.label ?? "流年"}命
                  </span>
                )}
                {isDecadePalace && (
                  <span className="rounded border border-[var(--gold)] px-1 text-[9px] font-bold leading-3.5 text-[var(--gold)]">
                    大限
                  </span>
                )}
                {yearBadges.map((b) => (
                  <span key={`${b.star}${b.mutagen}`}
                    className={`rounded px-1 text-[9px] font-bold leading-3.5 ${MUTAGEN_STYLE[b.mutagen] ?? ""}`}>
                    {yearOverlay.short ?? "年"}{b.mutagen}·{b.star}
                  </span>
                ))}
              </span>
            )}
          </button>
        );
      })}
    </div>

    {/* 入场：四化飞星拖尾迹飞入落宫 + 落点涟漪 */}
    {sihuaFlights.length > 0 && (
      <>
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 h-full w-full">
          {sihuaFlights.map((f) => (
            <g key={f.key}>
              <path d={f.path} fill="none" stroke={f.color} strokeWidth="1.6"
                strokeDasharray="4 7" strokeLinecap="round" opacity="0.75" className="flow-line" />
              <circle r="7" fill={f.color} opacity="0.3">
                <animateMotion dur="0.85s" begin={`${f.begin}s`} fill="freeze" path={f.path} />
                <animate attributeName="opacity" values="0;0.3;0.3;0" keyTimes="0;0.15;0.85;1"
                  dur="0.85s" begin={`${f.begin}s`} fill="freeze" />
              </circle>
              <circle r="3.4" fill={f.color}>
                <animateMotion dur="0.85s" begin={`${f.begin}s`} fill="freeze" path={f.path} />
                <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.85;1"
                  dur="0.85s" begin={`${f.begin}s`} fill="freeze" />
              </circle>
            </g>
          ))}
        </svg>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
          {sihuaFlights.map((f) => (
            <span key={f.key} className="sihua-ripple absolute block"
              style={{
                left: f.target.x - 26, top: f.target.y - 26, width: 52, height: 52,
                color: f.color, animationDelay: `${f.begin + 0.8}s`,
              }} />
          ))}
        </div>
      </>
    )}

    {/* 三方四正光网 + 因果光流 */}
    {(showTrineNet || activeAnn) && (
      <svg key={`lines-${pulseKey}-${hoverAnn?.section ?? 0}`} aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 h-full w-full">
        <defs>
          {(Object.keys(RELATION_COLOR) as RelationKind[]).map((kind) => (
            <marker key={kind} id={`ann-arrow-${kind}`} viewBox="0 0 10 10"
              refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={RELATION_COLOR[kind]} />
            </marker>
          ))}
        </defs>
        {showTrineNet && (
          <g className={animOn ? "trine-net" : undefined}>
            <polygon
              points={triPoints.map((c) => `${c.x},${c.y}`).join(" ")}
              fill="color-mix(in srgb, var(--gold) 7%, transparent)" stroke="var(--gold)" strokeWidth="1.4"
              strokeDasharray="5 4" />
            {focusCenter && oppCenter && (
              <line x1={focusCenter.x} y1={focusCenter.y} x2={oppCenter.x} y2={oppCenter.y}
                stroke="var(--gold)" strokeWidth="1.2" strokeDasharray="5 4" opacity="0.7" />
            )}
            {triPoints.map((c, i) => (
              <circle key={i} cx={c.x} cy={c.y} r="3" fill="var(--gold)" opacity="0.8" />
            ))}
          </g>
        )}
        {activeAnn?.relations.map((r, j) => {
          const d = pathFor(r);
          if (!d) return null;
          const color = RELATION_COLOR[r.kind];
          return (
            <g key={`${activeAnn.section}-${j}`}>
              <path d={d} fill="none" stroke={color} strokeWidth="2.2"
                strokeDasharray={r.kind === "trine" ? "5 4" : undefined}
                opacity="0.55" markerEnd={`url(#ann-arrow-${r.kind})`} />
              {animOn && r.kind !== "trine" && (
                <>
                  <path d={d} fill="none" stroke={color} strokeWidth="2.6"
                    strokeDasharray="2 11" strokeLinecap="round" className="flow-line" />
                  <circle r="3.2" fill={color}>
                    <animateMotion dur="1.4s" repeatCount="indefinite" path={d} />
                  </circle>
                </>
              )}
            </g>
          );
        })}
      </svg>
    )}
    {activeAnn && !entering && (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
        {activeAnn.palaces.map((name) => {
          const c = centers[name];
          if (!c) return null;
          return (
            <span key={name}
              className="absolute flex items-center justify-center rounded-full bg-[var(--gold)] font-bold text-[var(--on-accent)] ring-2 ring-[var(--bg)]"
              style={{
                left: c.x + c.w / 2 - 4, top: c.y - c.h / 2 + 4,
                transform: "translate(-100%, 0)",
                height: 18, width: 18, fontSize: 11,
              }}>
              {activeAnn.section}
            </span>
          );
        })}
      </div>
    )}
    </div>
  );
}

/* ---------- 对话消息 ---------- */

function AgentAvatar() {
  return (
    <div aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--gold)] font-ziwei-serif text-xs font-black text-[var(--gold)]">
      紫
    </div>
  );
}

const TONE_STYLE: Record<string, string> = {
  "吉": "bg-[#2e4a3a] text-[#9fd3ae]",
  "平": "bg-[var(--surface-2)] text-[var(--dim)]",
  "慎": "bg-[#4a2e2a] text-[#f0a49c]",
};

function OpeningCard({ chart, onAsk, pending, partner, partnerChart }: {
  chart: Chart; onAsk?: (q: string) => void; pending?: boolean; partner?: boolean;
  partnerChart?: Chart;
}) {
  const isHeming = !!(partner && partnerChart);
  const { headline, points } = isHeming
    ? hemingOpeningSummary(chart, partnerChart as Chart)
    : openingSummary(chart);
  const mingStar = chart.palaces.find((p) => p.name === "命宫")?.majorStars[0]?.name;
  const ji = chart.sihua.find((s) => s.mutagen === "化忌");
  const examples = isHeming
    ? ["我们两个人合不合？", "我们适合一起创业吗？", "我们吵架时各自容易卡在哪？", "看看我们今年的相处运势"]
    : [
        mingStar ? `${mingStar}坐命宫是什么性格？` : "我的命宫无主星该怎么看？",
        ji ? `${ji.star}化忌入${ji.palace}对我有什么影响？` : "我的生年四化怎么看？",
        "我今年的运势怎么样？",
        "我的事业适合什么方向？",
      ];
  return (
    <div>
      <p className="text-[11px] tracking-wide text-[var(--dim)]">
        {isHeming ? "双盘已排好 · 合盘核心一眼看" : "命盘已排好 · 核心一眼看"}
      </p>
      <p className="font-ziwei-serif mt-1 text-lg font-bold leading-snug">{headline}</p>
      <dl className="mt-2.5 space-y-1.5">
        {points.map((p) => (
          <div key={p.label} className="flex gap-2 text-[13px] leading-5">
            <dt className="w-14 shrink-0 font-bold text-[var(--gold)]">{p.label}</dt>
            <dd className="min-w-0">{p.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2.5 text-[13px] leading-5 text-[var(--dim)]">
        {isHeming
          ? "直接问我们两个人的事，或点下方合盘解读；点命盘任意宫位出菜单结合双盘讲解，合盘雷达卡就在下方对话流里。"
          : "对着命盘直接问我，或点下方常用入口；点命盘任意宫位出菜单解读此宫，更多工具点输入框「+」或打字触发（如「格局图鉴」），结果都以卡片出在这条对话流里。"}
      </p>
      {onAsk && (
        <div className="mt-3">
          <p className="text-[11px] tracking-wide text-[var(--dim)]">试试这样问</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="示例问题">
            {examples.map((q) => (
              <button key={q} type="button" disabled={pending} onClick={() => onAsk(q)}
                className="rounded-full border border-[var(--gold)]/60 px-3 py-1.5 text-[13px] text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)] disabled:opacity-50">
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MessageBubble({ msg, pending, onFollowUp, onRetry, activeSection, onSectionSelect, onShowChart,
  onSectionHover, syncSection, chart, question, partner, partnerChart,
  onAnnotatePalaces, onSchoolsPreset, onSchoolsView, onConsultPreset }: {
  msg: Msg; pending?: boolean; onFollowUp?: (q: string) => void; onRetry?: () => void;
  activeSection?: number | null; onSectionSelect?: (sectionIdx: number) => void;
  onShowChart?: () => void;
  onSectionHover?: (sectionIdx: number | null) => void;
  syncSection?: number | null;
  chart?: Chart; question?: string; partner?: boolean; partnerChart?: Chart;
  onAnnotatePalaces?: (heading: string, palaces: string[]) => void;
  onSchoolsPreset?: (question: string) => void;
  onSchoolsView?: (view: number | null) => void;
  onConsultPreset?: (question: string) => void;
}) {
  if (msg.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[var(--gold)] px-3.5 py-2 text-sm font-medium leading-6 text-[var(--on-accent)]">
          {msg.text}
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2.5">
      <AgentAvatar />
      <div className="min-w-0 flex-1">
        {msg.opening ? (
          <OpeningCard chart={msg.opening} onAsk={onFollowUp} pending={pending}
            partner={partner} partnerChart={partnerChart} />
        ) : msg.compare ? (
          <BrainCompareView compare={msg.compare} />
        ) : msg.schools ? (
          <>
            <SchoolsComparisonView result={msg.schools} pending={pending}
              onAnnotate={onAnnotatePalaces ?? (() => {})}
              onSelectSchool={(i) => onSchoolsView?.(i)}
              onSelectCompare={() => onSchoolsView?.(null)}
              onShowChart={onShowChart}
              onPreset={onSchoolsPreset} />
            {chart && msg.reasoning && (
              <div className="mt-3">
                <LongImageButton question={question ?? "多流派对照"} reasoning={msg.reasoning} chart={chart} />
              </div>
            )}
          </>
        ) : msg.consult ? (
          <>
            <ConsultView result={msg.consult} pending={pending}
              onAnnotate={onAnnotatePalaces ?? (() => {})}
              onFollowUp={onFollowUp}
              onPreset={onConsultPreset} />
            {chart && msg.reasoning && (
              <div className="mt-3">
                <LongImageButton question={question ?? "命理师会诊"} reasoning={msg.reasoning} chart={chart} />
              </div>
            )}
          </>
        ) : msg.reasoning ? (
          <>
          {msg.oneMatter && (
            <div className="mb-3">
              <OneMatterCard result={msg.oneMatter} onAnnotate={onAnnotatePalaces} />
            </div>
          )}
          <ReasoningAnswer reasoning={msg.reasoning} pending={pending} onFollowUp={onFollowUp}
            activeSection={activeSection} onSectionSelect={onSectionSelect}
            onSectionHover={onSectionHover} syncSection={syncSection} msgId={msg.id}
            chart={chart} question={question} partner={partner} partnerChart={partnerChart}
            onShowChart={onShowChart} />
          </>
        ) : (
          <>
            <p className="whitespace-pre-line text-sm leading-6">{msg.text}</p>
            {onRetry && (
              <button type="button" onClick={onRetry}
                className="mt-2 rounded-full border border-[var(--gold)] px-3 py-1 text-sm font-bold text-[var(--gold)]">
                重试这一轮
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** 编号依据的客户端重建（与服务端 numberEvidence 同序：断语14+古籍6+笔记8），
    供关键点第三层按「依据n」标签取出原文。 */
function numberedCitations(reasoning: Reasoning) {
  return [
    ...reasoning.citations.slice(0, 14),
    ...reasoning.ancient.items.slice(0, 6),
    ...reasoning.classNotes.items.slice(0, 8),
  ];
}

/** 三层渐进披露：①核心结论+关键点卡（一屏看完）②点卡展开简要分析+盘面标注
    ③再点「依据」看图谱原文出处。 */
function ReasoningAnswer({ reasoning, pending, onFollowUp, activeSection, onSectionSelect, onShowChart,
  onSectionHover, syncSection, msgId, chart, question, partner, partnerChart }: {
  reasoning: Reasoning; pending?: boolean; onFollowUp?: (q: string) => void;
  activeSection?: number | null; onSectionSelect?: (sectionIdx: number) => void;
  onShowChart?: () => void;
  onSectionHover?: (sectionIdx: number | null) => void;
  syncSection?: number | null; msgId?: number;
  chart?: Chart; question?: string; partner?: boolean; partnerChart?: Chart;
}) {
  const isAi = reasoning.mode === "ai" && reasoning.sections.length > 0;
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [evidenceIdx, setEvidenceIdx] = useState<number | null>(null);
  const [showFull, setShowFull] = useState(false);
  const numbered = numberedCitations(reasoning);

  const togglePoint = (i: number) => {
    onSectionSelect?.(i);
    setOpenIdx((v) => (v === i ? null : i));
    setEvidenceIdx(null);
  };

  if (!isAi) {
    // 模板回退：第一段作结论卡，其余折叠；依据仍在下方可展开
    const paras = reasoning.conclusion.split("\n\n").filter(Boolean);
    const [first, ...rest] = paras;
    return (
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-ziwei-serif text-sm font-bold text-[var(--gold)]">{reasoning.title}</h3>
          <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] text-[var(--dim)]">
            图谱模板回答
          </span>
        </div>
        {reasoning.aiNote && <p className="mt-1 text-[12px] text-[var(--dim)]">{reasoning.aiNote}</p>}
        <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3">
          <p className="text-[15px] font-medium leading-6">{first}</p>
        </div>
        {rest.length > 0 && (
          <>
            {showFull && (
              <div className="mt-2 space-y-2 text-sm leading-6 text-[var(--dim)]">
                {rest.map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
              </div>
            )}
            <button type="button" onClick={() => setShowFull((v) => !v)} aria-expanded={showFull}
              className="mt-2 text-[13px] font-bold text-[var(--gold)]">
              {showFull ? "收起详解 ▲" : "展开详解 ▼"}
            </button>
          </>
        )}
        {chart && (
          <div className="mt-3">
            <LongImageButton question={question ?? ""} reasoning={reasoning} chart={chart} chartB={partnerChart} />
          </div>
        )}
        <EvidenceDetails reasoning={reasoning} />
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-sm font-bold text-[var(--gold)]">{reasoning.title}</h3>
        <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[10px] font-bold text-[var(--on-accent)]">
          AI 综合分析
        </span>
        {reasoning.brain ? (
          <span className="rounded-full border border-[var(--gold)] px-2 py-0.5 text-[10px] font-bold text-[var(--gold)]">
            大脑模式 · 置信度 {reasoning.brain.confidence}%
          </span>
        ) : (
          <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] text-[var(--dim)]">
            原模式
          </span>
        )}
      </div>

      {/* 第一层：核心结论——专业判语分行+星曜四化金色标签，说人话小字注脚 */}
      <ConclusionCard className="mt-2.5" summary={reasoning.summary}
        summaryPlain={reasoning.summaryPlain} />

      {/* 第一层：关键点卡（点开进入第二层） */}
      <div className="mt-2 space-y-2">
        {reasoning.sections.map((s, i) => {
          const open = openIdx === i;
          const selected = activeSection === i + 1;
          const cited = s.evidence.flatMap((e) => {
            const m = e.match(/依据(\d+)/);
            const item = m ? numbered[Number(m[1]) - 1] : undefined;
            return item ? [{ label: e, item }] : [];
          });
          const chartFacts = s.evidence.filter((e) => e.startsWith("命盘"));
          return (
            <div key={i} data-link-card={`${msgId ?? 0}-${i}`}
              onMouseEnter={() => onSectionHover?.(i)}
              onMouseLeave={() => onSectionHover?.(null)}
              onFocus={() => onSectionHover?.(i)}
              onBlur={() => onSectionHover?.(null)}
              className={`rounded-xl border bg-[var(--bg)] transition-all ${selected
                ? "border-[var(--gold)] shadow-[0_0_14px_color-mix(in_srgb,var(--gold)_25%,transparent)]" : "border-[var(--border)]"} ${syncSection === i + 1
                ? "ring-2 ring-[var(--gold)]" : ""}`}>
              <button type="button" onClick={() => togglePoint(i)} aria-expanded={open}
                aria-label={`关键点${i + 1}：${s.heading}，${open ? "收起" : "展开"}分析并在盘面标注`}
                className="flex w-full items-start gap-2.5 px-3.5 py-3 text-left">
                <span aria-hidden="true"
                  className={`mt-0.5 flex shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${selected
                    ? "bg-[var(--gold)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
                  style={{ height: 20, width: 20 }}>
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="font-ziwei-serif text-[15px] font-bold">{s.heading}</span>
                    <span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${TONE_STYLE[s.tone] ?? ""}`}>
                      {s.tone}
                    </span>
                  </span>
                  {/* 通俗结论：常规色、比标题小一号，与专业词标题成对 */}
                  <span className="mt-0.5 block text-sm leading-5 opacity-85">{s.verdict}</span>
                </span>
                <span aria-hidden="true" className="mt-1 shrink-0 text-xs text-[var(--dim)]">
                  {open ? "▲" : "▼"}
                </span>
              </button>

              {/* 第二层：简要分析 */}
              {open && (
                <div className="border-t border-[var(--border)] px-3.5 py-3">
                  <p className="text-sm leading-6">{s.body}</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <button type="button" onClick={onShowChart}
                      className="rounded-full border border-[var(--gold)] px-2.5 py-1 text-[12px] font-bold text-[var(--gold)]">
                      在盘面看标注
                    </button>
                    {(cited.length > 0 || chartFacts.length > 0) && (
                      <button type="button" aria-expanded={evidenceIdx === i}
                        onClick={() => setEvidenceIdx((v) => (v === i ? null : i))}
                        className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[12px] text-[var(--dim)]">
                        依据 {s.evidence.length} 条 {evidenceIdx === i ? "▲" : "▼"}
                      </button>
                    )}
                  </div>

                  {/* 第三层：图谱原文出处 */}
                  {evidenceIdx === i && (
                    <div className="mt-2.5 space-y-2 rounded-lg bg-[var(--surface)] px-3 py-2.5 text-[12px] leading-5">
                      {chartFacts.map((f) => (
                        <p key={f}><span className="font-bold text-[var(--gold)]">命盘事实</span>　{f.replace(/^命盘[:：]\s*/, "")}</p>
                      ))}
                      {cited.map(({ label, item }, j) => (
                        <p key={j}>
                          <span className="font-bold text-[var(--gold)]">{label}</span>
                          <span className="text-[var(--dim)]">：{item.text}（{item.source}，{item.license}）</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {reasoning.brain && <BrainTraceView brain={reasoning.brain} defaultOpen />}

      {reasoning.cautions.length > 0 && (
        <p className="mt-2.5 text-[12px] leading-5 text-[var(--dim)]">
          <span className="font-bold text-[var(--vermillion)]">提醒</span>　{reasoning.cautions.join("；")}
        </p>
      )}

      {onFollowUp && (partner || reasoning.followUps.length > 0) && (
        <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="继续追问">
          {(partner
            ? reasoning.followUps.filter((q) => /我们|两人|对方|甲方|乙方|相处|契合/.test(q))
                .concat(["我们两个人接下来最该经营什么？", "我们适合一起创业或管钱吗？"]).slice(0, 3)
            : reasoning.followUps).map((q) => (
            <button key={q} type="button" disabled={pending} onClick={() => onFollowUp(q)}
              className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
              {q}
            </button>
          ))}
        </div>
      )}

      {chart && (
        <div className="mt-3">
          <LongImageButton question={question ?? ""} reasoning={reasoning} chart={chart} chartB={partnerChart} />
        </div>
      )}
      <EvidenceDetails reasoning={reasoning} />
    </div>
  );
}


/** 大脑模式推理轨迹：置信度条 + 五层骨架 + 矛盾信号权衡 + 主次裁决 + 案例类比。 */
function BrainTraceView({ brain, defaultOpen }: {
  brain: NonNullable<Reasoning["brain"]>; defaultOpen?: boolean;
}) {
  const dirStyle: Record<string, string> = {
    "利好": "bg-[#4d8a72] text-white", "阻力": "bg-[var(--vermillion)] text-white",
    "中性": "bg-[var(--surface-2)] text-[var(--dim)]",
  };
  return (
    <details open={defaultOpen} className="mt-2.5 rounded-xl border border-[var(--gold)]/50 bg-[var(--bg)] px-3.5 py-3">
      <summary className="cursor-pointer text-[13px] font-bold text-[var(--gold)]">
        大脑推理过程 · 五层骨架 → 信号权衡 → 主次裁决
      </summary>
      <div className="mt-2.5 space-y-3 text-sm leading-6">
        <div>
          <p className="flex flex-wrap items-center gap-2 text-[12px]">
            <span className="font-bold">置信度 {brain.confidence}%</span>
            <span aria-hidden="true" className="h-2 min-w-24 flex-1 overflow-hidden rounded-full bg-[var(--surface-2)]">
              <span className="block h-full rounded-full bg-[var(--gold)]" style={{ width: `${brain.confidence}%` }} />
            </span>
            <span className="text-[var(--dim)]">
              {brain.confidence >= 85 ? "多层同向，可下断语" : brain.confidence >= 70 ? "主信号一致，断语带保留"
                : brain.confidence >= 50 ? "矛盾显著，只说倾向" : "依据薄弱，仅供参考"}
            </span>
          </p>
          <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">{brain.confidenceNote}</p>
        </div>
        <ol className="space-y-1" aria-label="五层骨架逐层判语">
          {brain.layers.map((l, i) => (
            <li key={l.name} className="flex gap-2 text-[13px] leading-5">
              <span className="shrink-0 font-bold text-[var(--gold)]">{i + 1}·{l.name}</span>
              <span className="opacity-90">{l.verdict}</span>
            </li>
          ))}
        </ol>
        <div>
          <p className="text-[12px] font-bold text-[var(--dim)]">矛盾信号清单（方向 · 权重）</p>
          <ul className="mt-1 space-y-1">
            {brain.signals.map((x, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-1.5 text-[13px] leading-5">
                <span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${dirStyle[x.direction] ?? ""}`}>
                  {x.direction}·{x.weight}
                </span>
                <span className="font-bold">{x.signal}</span>
                <span className="text-[var(--dim)]">{x.note}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[13px] leading-5"><span className="font-bold text-[var(--gold)]">权衡</span>　{brain.weighing}</p>
          <p className="mt-1 text-[13px] leading-5"><span className="font-bold text-[var(--gold)]">主次裁决</span>　{brain.priority}</p>
        </div>
        <p className="rounded-lg bg-[var(--surface)] px-3 py-2 text-[13px] leading-5">
          <span className="font-bold text-[var(--gold)]">案例类比</span>　{brain.analogy}
        </p>
      </div>
    </details>
  );
}

/** 双版对比：同一问题原模式 vs 大脑模式并排（手机上下堆叠），底部投票判好坏。 */
function BrainCompareView({ compare }: { compare: NonNullable<Msg["compare"]> }) {
  const [vote, setVote] = useState<string | null>(null);
  const [tally, setTally] = useState<{ brain: number; plain: number; tie: number }>(() => {
    try { return JSON.parse(readData("brainVotes") ?? "") as { brain: number; plain: number; tie: number }; }
    catch { return { brain: 0, plain: 0, tie: 0 }; }
  });
  const cast = (v: "brain" | "plain" | "tie") => {
    if (vote) return;
    const next = { ...tally, [v]: tally[v] + 1 };
    setTally(next); setVote(v);
    writeData("brainVotes", JSON.stringify(next));
  };
  const col = (label: string, r: Reasoning, isBrain: boolean) => (
    <div className={`min-w-0 rounded-xl border px-3.5 py-3 ${isBrain
      ? "border-[var(--gold)] bg-[var(--surface-2)]" : "border-[var(--border)] bg-[var(--bg)]"}`}>
      <p className="flex flex-wrap items-center gap-1.5">
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${isBrain
          ? "bg-[var(--gold)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>{label}</span>
        {isBrain && r.brain && (
          <span className="text-[11px] font-bold text-[var(--gold)]">置信度 {r.brain.confidence}%</span>
        )}
        {r.mode === "template" && <span className="text-[11px] text-[var(--vermillion)]">模板回退</span>}
      </p>
      {r.mode === "ai" && r.summary ? (
        <>
          <p className="font-ziwei-serif mt-2 text-[15px] font-bold leading-snug text-[var(--gold)]">{r.summary}</p>
          {r.summaryPlain && <p className="mt-1.5 text-[13px] leading-5 opacity-90">说人话：{r.summaryPlain}</p>}
          <ul className="mt-2 space-y-1.5">
            {r.sections.map((sec, i) => (
              <li key={i} className="text-[13px] leading-5">
                <span className="font-bold">{sec.heading}</span>
                <span className={`ml-1 rounded-full px-1.5 py-px text-[10px] font-bold ${TONE_STYLE[sec.tone] ?? ""}`}>{sec.tone}</span>
                <span className="block opacity-85">{sec.verdict}</span>
              </li>
            ))}
          </ul>
          {r.cautions.length > 0 && (
            <p className="mt-2 text-[12px] leading-5 text-[var(--dim)]">提醒：{r.cautions.join("；")}</p>
          )}
        </>
      ) : (
        <p className="mt-2 whitespace-pre-line text-[13px] leading-5">{r.aiNote ?? r.conclusion}</p>
      )}
      {isBrain && r.brain && <BrainTraceView brain={r.brain} defaultOpen />}
      {isBrain && !r.brain && r.mode === "ai" && (
        <p className="mt-2 text-[12px] text-[var(--vermillion)]">大脑模式本轮未产出推理轨迹，请重试对比。</p>
      )}
    </div>
  );
  return (
    <div>
      <h3 className="font-ziwei-serif text-sm font-bold text-[var(--gold)]">
        双版对比 · 同一问题，两种解读
      </h3>
      <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">
        问题：{compare.question}。左为原模式（直接综合成文），右为大脑模式（五层骨架+信号权衡+置信度+案例类比）。
        看结论是否一致、大脑版的权衡是否说服你、置信度是否诚实，再投票。
      </p>
      <div className="mt-2.5 grid gap-2.5 md:grid-cols-2">
        {col("原模式 · 关", compare.plain, false)}
        {col("大脑模式 · 开", compare.brain, true)}
      </div>
      <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
        <p className="text-[13px] font-bold">你判哪版更好？</p>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="双版对比投票">
          {([["brain", "大脑版更好"], ["plain", "原版更好"], ["tie", "差不多"]] as const).map(([v, label]) => (
            <button key={v} type="button" disabled={!!vote} onClick={() => cast(v)}
              aria-pressed={vote === v}
              className={`rounded-full px-3.5 py-1.5 text-[13px] font-bold disabled:opacity-70 ${vote === v
                ? "bg-[var(--gold)] text-[var(--on-accent)]" : "border border-[var(--gold)]/70 text-[var(--gold)]"}`}>
              {label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-[var(--dim)]" aria-live="polite">
          {vote ? "已记录你的判断。" : "投票只存在本机浏览器。"}
          累计：大脑版 {tally.brain} · 原版 {tally.plain} · 差不多 {tally.tie}
          {tally.brain + tally.plain + tally.tie >= 3 && (
            tally.brain > tally.plain ? "——目前大脑版占优，建议保持开启。"
            : tally.plain > tally.brain ? "——目前原版占优，大脑模式可能还不适合你，可先关闭。"
            : "——两版打平，按喜好开关即可。")}
        </p>
      </div>
    </div>
  );
}

function EvidenceDetails({ reasoning }: { reasoning: Reasoning }) {
  const counts = `断语 ${reasoning.citations.length} · 古籍 ${reasoning.ancient.total} 段 · 课堂笔记 ${reasoning.classNotes.total.toLocaleString()} 条`;
  return (
    <details className="mt-3 border-t border-[var(--border)] pt-2">
      <summary className="cursor-pointer text-[13px] font-bold text-[var(--gold)]">
        全部依据与查图过程 · {counts}
      </summary>
      <div className="mt-2 space-y-3 text-[13px] leading-5">
        {reasoning.facts.length > 0 && (
          <div>
            <p className="font-bold text-[var(--dim)]">命盘事实</p>
            <ul className="mt-1 space-y-0.5 text-[var(--dim)]">
              {reasoning.facts.slice(0, 6).map((f, i) => <li key={i}>· {f}</li>)}
            </ul>
          </div>
        )}
        <div>
          <p className="font-bold text-[var(--dim)]">查图过程</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-[var(--dim)]">
            {reasoning.steps.map((s, i) => <li key={i}>{s}</li>)}
            {reasoning.path.length > 1 && (
              <li>遍历路径：{reasoning.path.map((s) => s.label).join(" → ")}</li>
            )}
          </ol>
        </div>
        {reasoning.nodes.length > 0 && (
          <div>
            <p className="font-bold text-[var(--dim)]">命中节点</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {reasoning.nodes.slice(0, 24).map((n) => (
                <span key={n.id} className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px]">
                  {n.label}<span className="ml-1 opacity-60">{TYPE_LABELS[n.type] ?? n.type}</span>
                </span>
              ))}
            </div>
          </div>
        )}
        <CitationList title="断语依据" items={reasoning.citations} />
        <CitationList title={`古籍原文（共 ${reasoning.ancient.total} 段）`} items={reasoning.ancient.items} />
        <CitationList title={`课堂笔记（共 ${reasoning.classNotes.total.toLocaleString()} 条，显示前 ${reasoning.classNotes.items.length}）`}
          items={reasoning.classNotes.items} />
        <p className="text-[11px] text-[var(--dim)]">
          资料源：Renhuai123/ziwei-doushu——课堂笔记 CC BY 4.0 署名、古籍为公有领域；倪师原话（CC BY-NC-SA）已隔离不展示。
        </p>
      </div>
    </details>
  );
}

function CitationList({ title, items }: {
  title: string;
  items: { label: string; text: string; source: string; license: string }[];
}) {
  if (!items.length) return null;
  return (
    <div>
      <p className="font-bold text-[var(--dim)]">{title}</p>
      <ul className="mt-1 space-y-1.5">
        {items.map((d, i) => (
          <li key={i}>
            <span className="font-bold">{d.label}</span>：{d.text}
            <span className="text-[var(--dim)]">（{d.source}，{d.license}）</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 对话流工具卡：标题行可收起/展开，内容为原工具面板，盘面同步联动标注 */
function ToolCard({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <article aria-label={`${label}工具卡`}
      className="rounded-xl border border-[var(--gold)]/40 bg-[var(--bg)]/70 px-3 py-2.5">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="text-[var(--gold)]">✦</span>
        <h3 className="min-w-0 flex-1 truncate font-ziwei-serif text-[15px] font-bold">{label}</h3>
        <button type="button" aria-expanded={open}
          aria-label={open ? `收起${label}工具卡` : `展开${label}工具卡`}
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 rounded-full border border-[var(--border)] px-2.5 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
          {open ? "收起 ▴" : "展开 ▾"}
        </button>
      </div>
      {open && <div className="mt-2.5">{children}</div>}
    </article>
  );
}

function AskForm({ pending, onAsk, partner }: {
  pending: boolean; onAsk: (q: string) => void; partner?: boolean;
}) {
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");
  return (
    <form onSubmit={(e) => {
        e.preventDefault();
        if (!question.trim()) {
          setError(partner ? "先输入问题，比如「我们适合一起创业吗」。" : "先输入问题，比如「我的财帛宫怎么样」。");
          return;
        }
        setError(""); onAsk(question.trim()); setQuestion("");
      }}>
      <div className="flex gap-2">
        <input aria-label={partner ? "向 Agent 提问我们两个人的事" : "向 Agent 提问"}
          placeholder={partner ? "问问我们两个人，如：我们适合一起创业吗" : "对着这张盘问我，如：我的事业宫怎么样"}
          {...FIELDS.askAgent.question}
          className="min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-sm"
          value={question} onChange={(e) => setQuestion(e.target.value)} />
        <button type="submit" disabled={pending}
          className="shrink-0 rounded-full bg-[var(--gold)] px-5 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">
          {pending ? "思考中" : "发送"}
        </button>
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-[var(--vermillion)]">{error}</p>}
    </form>
  );
}
