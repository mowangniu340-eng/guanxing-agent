import {
useEffect, useLayoutEffect, useRef, useState,
type CSSProperties, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject,
} from "react";
function SafeAreaTopScrim({ backgroundColor }: { backgroundColor?: string }) { return <div aria-hidden style={{ position: "fixed", inset: "0 0 auto 0", height: "env(safe-area-inset-top)", background: backgroundColor, zIndex: 50, pointerEvents: "none" }} />; }
import { api, type ApiResponse } from "./api";
import {
  answerErrorLabel, answerErrorText, classifyAnswerError,
  durationBucket, lengthBucket, questionCategory, track,
} from "./analytics";
import { CardSectionLabel, ConclusionCard, SelfCheckView } from "./conclusion-card";
import {
DeductionStage, EvidenceDrawerButton,
type FlyingPathLike, type StageProjection,
} from "./reading-visuals";
import { AgentAvatar, AvatarView, MyAvatar } from "./avatar";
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
TimeLayerSelector, YingqiMonthlyPanel, parseChineseLunarMonth,
type ConsultResult, type LayerSelection,
type SchoolLens, type TimeLayersResult,
} from "./phase7";
import {
AnnualReportPanel, ArchivePanel, CareerMapPanel, FamilyTreePanel, HealthMapPanel,
LedgerPanel, LedgerDueReminder, LedgerSaveButton, NobleRadarPanel, WealthCyclePanel, archiveReasoning, loadLedger,
} from "./phase8";
import {
ForkPanel, MoodDiaryPanel, TheaterPanel,
} from "./phase9";
import { MentorSpace } from "./mentor";
// 师承入口先关闭隐藏（功能/代码/数据保留，改回 true 即恢复全部入口）：
// 模式选择、工具菜单、打字触发与提示文案都不再露出师承。
const MENTOR_ENTRY_ENABLED = false;
import { DepthSky } from "./depth-sky";
import {
AccountPanel, LoginScreen, SavedChartsSection, UserChip,
type AuthUser, type BirthLike,
} from "./auth";
import {
TOKEN_KEY, clearGuestData, clearScopeCache, getToken, hydrateUserData, readData, setScope, setToken, writeData,
} from "./storage";
import {
OAUTH_PENDING_TTL_MS, OAUTH_PROVIDER_NAME, cleanOAuthCallbackUrl,
clearOAuthPending, parseOAuthCallback, readOAuthPending,
} from "./oauth";
import {
guestTrialUsed, setGuestMode, subscribeGuestTrial,
} from "./guest-trial";
import {
TOUR_STEPS, TourOverlay, TourWaitingChip,
guestTourDone, guestTourDoneInSession, markGuestTourDone,
} from "./onboarding";

const FIELDS: any = new Proxy({}, { get: () => new Proxy({}, { get: () => new Proxy({}, { get: () => ({}) }) }) });
type Chart = ApiResponse<typeof api, "castChart">["chart"];
type Reasoning = ApiResponse<typeof api, "askAgent">["reasoning"];
type Topic = "overview" | "yearly" | "career" | "love" | "health" | "decadal" | "pattern";
interface Birth {
  date: string; time: string; gender: "male" | "female"; city?: string;
  /** 排盘人姓名（可选）：标题显示「姓名 · 日期 · 五行局」；只在本机展示，不发往服务端。 */
  name?: string;
}
/** 方案一「对话即界面」：工具结果以卡片嵌入对话流，不再有底部抽屉 */
type ToolKey = "fortune" | "daily" | "atlas" | "chain" | "monthly" | "handover" | "ji"
  | "onematter" | "duanyu" | "morning" | "flying" | "decision" | "zeri" | "warning"
  | "yingqi" | "dual" | "heming" | "reltime" | "more"
  | "career" | "wealth" | "healthmap" | "family" | "noble" | "ledger" | "annual" | "archive"
  | "mood" | "fork" | "theater";
const TOOL_LABELS: Record<ToolKey, string> = {
  fortune: "应期日历 + 时间轴", daily: "每日运势卡", atlas: "格局图鉴",
  chain: "四化因果链", monthly: "应期到月", handover: "大限交接", ji: "化忌溯源",
  onematter: "一事一断", duanyu: "断语鉴定", morning: "每日晨报", flying: "飞星模拟器",
  decision: "决策沙盘", zeri: "择日助手", warning: "运势预警", yingqi: "应期推演",
  dual: "本命 × 流年双盘对照", heming: "合盘雷达与互照", reltime: "关系时间线",
  more: "命盘海报",
  career: "事业命盘地图", wealth: "财运周期表", healthmap: "健康宫位图",
  family: "家族命盘树", noble: "贵人雷达", ledger: "预测账本",
  annual: "2027 年度运势报告", archive: "命理档案馆",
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

const EXAMPLE: Required<Omit<Birth, "name">> = { date: "1985-07-04", time: "20:10", gender: "male", city: "上海" };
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
  "禄": "bg-[var(--lu)] text-[var(--on-lu)]", "权": "bg-[var(--quan)] text-[var(--on-quan)]",
  "科": "bg-[var(--ke)] text-white", "忌": "bg-[var(--vermillion)] text-white",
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
type RelationKind = "lu" | "quan" | "ke" | "ji" | "trine" | "pattern" | "target";
interface ChartRelation {
  from: string; to: string; kind: RelationKind; label: string;
}
/** 盘面标注徽标：回答里提到的每一层信号都落到宫位上明示（如「限忌·贪狼」
    「大限命」），不依赖当前时间层叠加——叠加只显示一层时，
    其它层的四化（大限化忌等）也必须在盘面上看得见，否则用户莫名其妙。 */
interface ChartMark { palace: string; label: string; mutagen?: string }
interface ChartAnnotation {
  section: number; heading: string;
  palaces: string[]; stars: string[]; relations: ChartRelation[];
  marks?: ChartMark[];
  /** 本宫：该要点的主讲宫位，三方四正光网以它为焦点（不是上次点选的宫位） */
  focus?: string;
  /** 非要点标注（年份/格局/宫位/时间层等点选）的徽标字与身份键：
      再点同一项凭 spotKey 识别并恢复默认标注 */
  badge?: string;
  spotKey?: string;
  /** 盘下摘要的细节行（年份评分原因/格局条件/宫位星曜等） */
  detail?: string;
}
/** 一层运限的四化落点（生年/大限/流年/流月/流日/流时），供标注解析逐层核对。 */
interface AnnotationLayer {
  label: string; short: string; words: string[];
  mingPalace: string | null;
  landings: { star: string; mutagen: string; palace: string }[];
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
  lu: "var(--lu)", ke: "var(--ke-bright)", quan: "var(--quan)", ji: "var(--ji)",
  trine: "var(--chart-line)", pattern: "var(--pattern-line)", target: "var(--target-line)",
};
/** 盘面连线分类：颜色 + 线型 + 有无箭头三重区分，线中点带短标签，
    逐条含义只在下方标注说明一处解释（盘下不再另设图例框，避免重复）。
    四化=彩色实线箭头（因果方向）；三方四正=金虚线无箭头（互照）；
    格局条件=粉点划线箭头；靶宫指向=象牙白点线箭头。 */
const RELATION_STYLE: Record<RelationKind, {
  name: string; dash?: string; arrow: boolean; desc: string;
}> = {
  lu: { name: "化禄", arrow: true, desc: "绿实线箭头：禄入所指宫位，机会与资源增多" },
  quan: { name: "化权", arrow: true, desc: "紫实线箭头：权入所指宫位，掌控力增强、宜主动推进" },
  ke: { name: "化科", arrow: true, desc: "蓝实线箭头：科入所指宫位，得名声与贵人助力" },
  ji: { name: "化忌", arrow: true, desc: "红实线箭头：忌入所指宫位易有阻力，忌在对宫则冲本宫" },
  pattern: { name: "格局条件", dash: "11 4 2.5 4", arrow: true, desc: "粉点划线箭头：成格条件星曜指向本宫" },
  target: { name: "靶宫指向", dash: "2 5", arrow: true, desc: "白点线箭头：流年命指向本轮所问的靶宫" },
  trine: { name: "三方四正", dash: "6 6", arrow: false, desc: "金虚线无箭头：本宫与对宫、三合宫互照" },
};
/** 标注说明清单里的线型样本（与盘面同色同线型同箭头） */
function RelationSample({ kind }: { kind: RelationKind }) {
  const st = RELATION_STYLE[kind];
  const color = RELATION_COLOR[kind];
  return (
    <svg aria-hidden="true" width="28" height="9" viewBox="0 0 28 9" className="shrink-0 align-middle">
      <line x1="1" y1="4.5" x2={st.arrow ? 21 : 27} y2="4.5" stroke={color}
        strokeWidth="2.4" strokeDasharray={st.dash} strokeLinecap="round" />
      {st.arrow && <path d="M20,1 L27,4.5 L20,8 z" fill={color} />}
    </svg>
  );
}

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

/** 标注解析用的各层四化落点：生年恒有；大限/流年优先取与当前选中年份一致的
    时间层结果（与盘面叠加、流派取干口径一致），其次时间轴所选大限/流年，
    再退回排盘时当前大限/流年；流月/流日/流时只在时间层结果同年时取。 */
function buildAnnotationLayers(
  chart: Chart, timeline: Timeline | null, selectedYear: number,
  layerResult: TimeLayersResult | null,
): AnnotationLayer[] {
  const layers: AnnotationLayer[] = [{
    label: "生年", short: "生", words: ["生年", "本命"], mingPalace: "命宫",
    landings: chart.sihua.map((s) => ({
      star: s.star, mutagen: s.mutagen.replace(/^化/, ""), palace: s.palace,
    })),
  }];
  const layerMatches = !!layerResult
    && Number.parseInt(layerResult.dateLabel, 10) === selectedYear;
  const horo = chart.horoscope && !("error" in chart.horoscope) ? chart.horoscope : null;
  const decade = timeline?.decades.find(
    (d) => selectedYear >= d.startYear && selectedYear <= d.endYear) ?? null;
  const yearEntry = timeline?.years.find((y) => y.year === selectedYear) ?? null;
  const mingByBranch = (stemBranch?: string) => stemBranch
    ? chart.palaces.find((p) => p.branch === stemBranch.slice(-1))?.name ?? null : null;

  const decLayer = layerMatches ? layerResult?.layers.decadal : null;
  if (decLayer) {
    layers.push({
      label: "大限", short: "限", words: ["大限"], mingPalace: decLayer.palace,
      landings: decLayer.mutagen,
    });
  } else if (decade) {
    layers.push({
      label: "大限", short: "限", words: ["大限"], mingPalace: decade.palace,
      landings: locateMutagen(chart, decade.mutagen),
    });
  } else if (horo?.decadal) {
    layers.push({
      label: "大限", short: "限", words: ["大限"],
      mingPalace: chart.palaces.find(
        (p) => p.decadal?.stemBranch === horo.decadal?.stemBranch)?.name ?? null,
      landings: locateMutagen(chart, horo.decadal.mutagen),
    });
  }

  const yearLayer = layerMatches ? layerResult?.layers.yearly : null;
  if (yearLayer) {
    layers.push({
      label: "流年", short: "年", words: ["流年"], mingPalace: yearLayer.palace,
      landings: yearLayer.mutagen,
    });
  } else if (yearEntry) {
    layers.push({
      label: "流年", short: "年", words: ["流年"],
      mingPalace: mingByBranch(yearEntry.stemBranch),
      landings: locateMutagen(chart, yearEntry.mutagen),
    });
  } else if (horo?.yearly) {
    layers.push({
      label: "流年", short: "年", words: ["流年"],
      mingPalace: mingByBranch(horo.yearly.stemBranch),
      landings: locateMutagen(chart, horo.yearly.mutagen),
    });
  }

  if (layerMatches && layerResult) {
    const extra: [keyof TimeLayersResult["layers"], string, string][] = [
      ["monthly", "流月", "月"], ["daily", "流日", "日"], ["hourly", "流时", "时"],
    ];
    for (const [key, label, short] of extra) {
      const l = layerResult.layers[key];
      if (l) layers.push({
        label, short, words: [label], mingPalace: l.palace, landings: l.mutagen,
      });
    }
  }
  return layers;
}

/** 多流派对照·盘面视角换算：切到某派时，盘面标注换成该派的看盘方式——
    天纪=生年四化因果（落宫→对宫照冲箭头）、飞星=宫干飞化（命/官/财/夫妻飞禄忌箭头）、
    三合=三方四正光网（命宫会照）。全部由命盘事实确定性算出，不虚构飞化。
    默认分析走 combinedAnnotation 三派同标，单派视角只在对照卡里逐派核对。 */
function schoolsPerspectiveAnnotation(
  chart: Chart, schoolIdx: number, schoolName: string, schoolPalaces: string[],
  focusPalace = "命宫",
): ChartAnnotation {
  const section = schoolIdx + 1;
  if (schoolIdx === 1) {
    // 飞星派：四宫宫干飞化，只画飞禄/飞忌（重点线，与服务端飞星口径一致）
    const relations: ChartRelation[] = [];
    const palaces: string[] = [];
    for (const from of [...new Set([focusPalace, "命宫", "官禄宫", "财帛宫", "夫妻宫"])]) {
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
      section, heading: `${schoolName}视角 · 宫干飞化`, focus: focusPalace,
      palaces: palaces.slice(0, 6),
      stars: relations.map((r) => r.label.split("飞")[1]?.slice(0, 2) ?? "").filter(Boolean),
      relations: relations.slice(0, 6),
      marks: relations.map((r) => ({
        palace: r.to,
        label: `飞${r.kind === "lu" ? "禄" : "忌"}·${r.label.split("飞")[1]?.slice(0, 2) ?? ""}`,
        mutagen: r.kind === "lu" ? "禄" : "忌",
      })),
    };
  }
  if (schoolIdx === 2) {
    // 三合派：本宫三方四正光网
    const focus = focusPalace;
    const trines = trinePalaces(chart, focus);
    return {
      section, heading: `${schoolName}视角 · 三方四正`, focus,
      palaces: [focus, ...trines],
      stars: (chart.palaces.find((p) => p.name === focus)?.majorStars ?? []).map((s) => s.name),
      relations: trines.map((other) => ({
        from: focus, to: other, kind: "trine" as RelationKind,
        label: `${focus}三方四正会照${other}`,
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
    section, heading: `${schoolName}视角 · 四化因果`, focus: merged[0],
    palaces: merged.slice(0, 6),
    stars: chart.sihua.map((s) => s.star),
    relations: relations.slice(0, 4),
    marks: chart.sihua.map((s) => ({
      palace: s.palace,
      label: `生${s.mutagen.replace(/^化/, "")}·${s.star}`,
      mutagen: s.mutagen.replace(/^化/, ""),
    })),
  };
}

/** 三派结合盘面标注：三合三方四正光网（金虚线）+ 飞星宫干飞禄飞忌箭头
    + 四化生年落宫照冲箭头与徽标，三派同盘、线型颜色区分，不切派换图。
    focus 为本宫（默认命宫，时间层为该层命宫落点）。 */
function combinedAnnotation(
  chart: Chart, focusPalace = "命宫", detail?: string,
): ChartAnnotation {
  const sanhe = schoolsPerspectiveAnnotation(chart, 2, "三合派", [], focusPalace);
  const feixing = schoolsPerspectiveAnnotation(chart, 1, "飞星派", [], focusPalace);
  const sihua = schoolsPerspectiveAnnotation(chart, 0, "天纪体系", [], focusPalace);
  const seenRel = new Set<string>();
  const relations = [...sanhe.relations, ...feixing.relations, ...sihua.relations]
    .filter((r) => {
      const key = `${r.from}|${r.to}|${r.kind}|${r.label}`;
      if (seenRel.has(key)) return false;
      seenRel.add(key);
      return true;
    }).slice(0, 10);
  const seenMark = new Set<string>();
  const marks = [...(feixing.marks ?? []), ...(sihua.marks ?? [])].filter((m) => {
    const key = `${m.palace}|${m.label}`;
    if (seenMark.has(key)) return false;
    seenMark.add(key);
    return true;
  }).slice(0, 14);
  return {
    section: 0, badge: "合",
    heading: `三派结合 · ${focusPalace}结构/因果/能量`,
    focus: focusPalace,
    palaces: [...new Set([focusPalace, ...sanhe.palaces, ...feixing.palaces, ...sihua.palaces])].slice(0, 9),
    stars: [...new Set([...sanhe.stars, ...feixing.stars, ...sihua.stars])].slice(0, 12),
    relations, marks,
    detail: detail
      ?? "三合以主问宫为中心看四宫结构，星曜看宫内表现，四化看来源层级与变化性质，飞星看宫干飞禄飞忌变化路径，限年看触发，三派同盘综合裁决。",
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

function deriveAnnotations(
  chart: Chart, reasoning: Reasoning, layers?: AnnotationLayer[],
): ChartAnnotation[] {
  // 各层四化落点：回答常跨层论断（流年层里谈大限化忌、禄权科叠加），
  // 标注必须逐层核对并在盘面明示，不能只认生年四化、只靠当前层叠加徽标。
  const annLayers = layers?.length
    ? layers
    : buildAnnotationLayers(chart, null, new Date().getFullYear(), null);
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
    // 本宫 = 标题里最先点到的宫位（标题常省略「宫」字，如「大限田宅巨门旺」）；
    // 标题没点宫时退回正文最先提到的宫位。光网以本宫为准，
    // 不能停在上次点选的宫位上（点田宅要点却还画命宫三方四正即此病）。
    let headingFocus: string | undefined;
    let bestAt = Infinity, bestLen = -1;
    for (const name of palaceNames) {
      const terms = [name, name.replace(/宫$/, ""),
        ...Object.entries(PALACE_ALIASES)
          .filter(([, target]) => target === name)
          .flatMap(([alias]) => [alias, alias.replace(/宫$/, "")])];
      for (const term of terms) {
        const at = sec.heading.indexOf(term);
        if (at >= 0 && (at < bestAt || (at === bestAt && term.length > bestLen))) {
          headingFocus = name; bestAt = at; bestLen = term.length;
        }
      }
    }
    const annFocus = headingFocus ?? mentioned[0]?.name ?? palaces[0];
    if (annFocus) {
      const at = palaces.indexOf(annFocus);
      if (at > 0) palaces.splice(at, 1);
      if (at !== 0) palaces.unshift(annFocus);
    }

    const relations: ChartRelation[] = [];
    const marks: ChartMark[] = [];
    const addMark = (palace: string, label: string, mutagen?: string) => {
      if (!marks.some((m) => m.palace === palace && m.label === label))
        marks.push({ palace, label, mutagen });
      if (!palaces.includes(palace)) palaces.push(palace);
    };
    const addRelation = (r: ChartRelation) => {
      if (!relations.some((x) => x.label === r.label)) relations.push(r);
    };
    // 逐层核对四化提及：带层名的（大限化忌/大限贪狼化忌/流年化忌入子女）、
    // 不带层名但星+化对得上的（廉贞化忌）、化+落宫对得上的（化忌入子女），
    // 命中即在落宫打层徽标（限忌·贪狼），盘面当前叠加哪一层都不影响标注完整。
    for (const layer of annLayers) {
      for (const l of layer.landings) {
        const mut = l.mutagen;
        const starMut = `${l.star}化${mut}`;
        const nearLayer = (needle: string) => {
          let at = text.indexOf(needle);
          while (at >= 0) {
            const win = text.slice(Math.max(0, at - 14), at);
            if (layer.words.some((w) => win.includes(w))) return true;
            at = text.indexOf(needle, at + 1);
          }
          return false;
        };
        const explicit = layer.words.some(
          (w) => text.includes(`${w}化${mut}`) || text.includes(`${w}${starMut}`));
        const qualified = explicit || nearLayer(starMut) || nearLayer(`化${mut}`);
        const bare = text.includes(starMut)
          || text.includes(`化${mut}入${l.palace}`)
          || text.includes(`化${mut}在${l.palace}`)
          || text.includes(`化${mut}落${l.palace}`)
          || (text.includes(`化${mut}`) && text.includes(l.star)
            && mentioned.some((m) => m.name === l.palace));
        // 不带层名的提及若已被其它层名限定（如「流年廉贞化忌」），
        // 不再误标到同星同化的其它层上。
        const claimedByOther = annLayers.some((o) => o !== layer
          && o.landings.some((x) => x.star === l.star && x.mutagen === mut)
          && o.words.some((w) => text.includes(`${w}${starMut}`)
            || text.includes(`${w}化${mut}`)));
        const hit = qualified
          ? explicit || text.includes(l.star)
            || mentioned.some((m) => m.name === l.palace)
          : bare && !claimedByOther;
        if (!hit) continue;
        addMark(l.palace, `${layer.short}${mut}·${l.star}`, mut);
        if (!stars.includes(l.star)) stars.push(l.star);
        const theme = PALACE_THEME[l.palace] ?? l.palace;
        const opposite = trinePalaces(chart, l.palace)[0];
        // 四化本身标注在落宫（徽标+星曜高亮），不虚构来源宫位；
        // 只有段落谈到对宫/相冲/相照时，才画落宫→对宫的因果箭头（如化忌冲命宫）。
        if (opposite && (mentioned.some((m) => m.name === opposite) || /冲|照|对宫/.test(text))) {
          if (!palaces.includes(opposite)) palaces.push(opposite);
          const oppTheme = PALACE_THEME[opposite] ?? opposite;
          addRelation({
            from: l.palace, to: opposite, kind: MUTAGEN_KIND[mut] ?? "lu",
            label: mut === "忌"
              ? `${layer.label}${l.star}化忌在${l.palace}，冲${opposite} → ${oppTheme}易有阻力、需留意课题`
              : `${layer.label}${l.star}化${mut}入${l.palace}，照${opposite} → ${MUTAGEN_EFFECT[mut]?.(oppTheme) ?? oppTheme}`,
          });
        } else {
          addRelation({
            from: l.palace, to: l.palace, kind: MUTAGEN_KIND[mut] ?? "lu",
            label: `${layer.label}${l.star}化${mut}入${l.palace} → ${MUTAGEN_EFFECT[mut]?.(theme) ?? theme}`,
          });
        }
      }
      // 各层命宫提及（大限行夫妻宫/流年命落田宅宫/大限命入官禄）：
      // 在该层命宫落点打「大限命/流年命」徽标，与四化徽标同一套标注。
      if (layer.mingPalace && layer.label !== "生年") {
        const ming = layer.mingPalace;
        const mingHit = layer.words.some((w) =>
          text.includes(`${w}行${ming}`) || text.includes(`${w}行${ming.replace(/宫$/, "")}`)
          || text.includes(`${w}命落${ming}`) || text.includes(`${w}命入${ming}`)
          || text.includes(`${w}命在${ming}`) || text.includes(`${w}命宫在${ming}`)
          || (text.includes(`${w}命`) && mentioned.some((m) => m.name === ming)));
        if (mingHit) {
          addMark(ming, `${layer.label}命`);
          addRelation({
            from: ming, to: ming, kind: "target",
            label: `${layer.label}命宫落本命${ming}`,
          });
        }
      }
    }
    // 叠加/并见类论断（命宫禄权科叠加/官禄权科叠加/财帛权忌并见）：
    // 把该宫实际叠到的各层四化逐个标出，用户才看得出是哪几层叠的。
    for (const match of text.matchAll(/([禄权科忌]{2,4})(?:叠加|并见|同宫|会聚|交战|同见|叠|聚)/g)) {
      const muts = [...new Set([...(match[1] ?? "")])];
      const before = text.slice(Math.max(0, (match.index ?? 0) - 10), match.index ?? 0);
      // 取离叠加词最近的宫名（全名或两字简称），避免窗口内先出现的宫位抢标
      let stackPalace: string | undefined;
      let bestEnd = -1;
      for (const name of palaceNames) {
        const terms = [name, name.replace(/宫$/, "")].filter((t) => t.length >= 2);
        for (const term of terms) {
          const at = before.lastIndexOf(term);
          if (at >= 0 && at + term.length > bestEnd) {
            bestEnd = at + term.length;
            stackPalace = name;
          }
        }
      }
      stackPalace ??= annFocus;
      if (!stackPalace) continue;
      for (const layer of annLayers)
        for (const l of layer.landings)
          if (l.palace === stackPalace && muts.includes(l.mutagen)) {
            addMark(l.palace, `${layer.short}${l.mutagen}·${l.star}`, l.mutagen);
            if (!stars.includes(l.star)) stars.push(l.star);
            addRelation({
              from: l.palace, to: l.palace, kind: MUTAGEN_KIND[l.mutagen] ?? "lu",
              label: `${layer.label}${l.star}化${l.mutagen}入${l.palace}（${stackPalace}${muts.join("")}叠加之一）`,
            });
          }
    }
    // 双忌/双禄类说法（廉贞双忌入疾厄）：同星同化在多层叠到同一宫，逐层标出
    for (const match of text.matchAll(/双([禄权科忌])/g)) {
      const mut = match[1] ?? "";
      for (const layer of annLayers)
        for (const l of layer.landings)
          if (l.mutagen === mut
            && (mentioned.some((m) => m.name === l.palace) || text.includes(l.star))) {
            addMark(l.palace, `${layer.short}${mut}·${l.star}`, mut);
            if (!stars.includes(l.star)) stars.push(l.star);
            addRelation({
              from: l.palace, to: l.palace, kind: MUTAGEN_KIND[mut] ?? "lu",
              label: `${layer.label}${l.star}化${mut}入${l.palace}（双${mut}叠加之一）`,
            });
          }
    }
    // 飞星因果提及（X宫飞Y化禄/忌入Z宫、飞禄入Z）：画宫干飞化箭头+飞化徽标，
    // 与三合光网、四化落宫同盘——三派结合的答案盘面必须三线齐全。
    for (const fromPalace of chart.palaces) {
      const stem = fromPalace.stemBranch.slice(0, 1);
      const flyStars = STEM_SIHUA[stem] ?? [];
      flyStars.forEach((star, fi) => {
        const mut = MUTAGEN_SEQ[fi]!;
        if (mut !== "禄" && mut !== "忌") return;
        const to = starPalaceOf(chart, star);
        if (!to) return;
        const hit = text.includes(`${fromPalace.name}飞${star}化${mut}`)
          || text.includes(`${fromPalace.name}宫干${stem}飞`)
          || text.includes(`飞${star}化${mut}入${to}`)
          || text.includes(`${fromPalace.name}飞${mut}入${to}`)
          || (text.includes(`飞${mut}入${to}`) && mentioned.some((m) => m.name === fromPalace.name));
        if (!hit) return;
        addMark(to, `飞${mut}·${star}`, mut);
        if (!stars.includes(star)) stars.push(star);
        if (!palaces.includes(fromPalace.name)) palaces.push(fromPalace.name);
        addRelation({
          from: fromPalace.name, to, kind: MUTAGEN_KIND[mut] ?? "lu",
          label: `${fromPalace.name}宫干${stem}飞${star}化${mut}入${to}${to === fromPalace.name ? "（自化）" : ""}`,
        });
      });
    }
    if (/三方四正|会照|对宫|三合/.test(text)) {
      const focus = annFocus ?? "命宫";
      for (const other of trinePalaces(chart, focus)) {
        if (!palaces.includes(other)) palaces.push(other);
        addRelation({
          from: focus, to: other, kind: "trine",
          label: `${focus}三方四正会照${other}`,
        });
      }
    }
    return {
      section: i + 1, heading: sec.heading, focus: annFocus,
      palaces: palaces.slice(0, 8), stars: stars.slice(0, 8),
      relations: relations.slice(0, 8), marks: marks.slice(0, 12),
    };
  }).filter((a) => a.palaces.length > 0);
}

/* ---------- 答案年份 → 盘面同步 ----------
   答案提到某一年（如「2026年天同化禄入子女」），盘面就必须标出该年
   流年命宫与四化徽标、时间层同步切到该年流年，不能停在大限层让用户
   对不上号。时机扫描答案以优选第一年为准；其余答案取结论/要点里
   最先提到的近未来年份（出生年、久远年份不触发同步）。 */
function mentionedYear(text: string): number | null {
  const now = new Date().getFullYear();
  // 覆盖「2016年」「2026流年命入官禄」「2032天梁化禄」等写法：
  // 四位年份后跟年/流年，或直接跟汉字（干支/星曜），都算提到该年。
  // 过去年份同样同步（问2016就标2016）；更久远以服务端 focusYear 为准。
  for (const m of text.matchAll(/((?:19|20)\d{2})(?!\d)(?:\s*(?:流年|年)|(?=[\u4e00-\u9fff]))/g)) {
    const year = Number(m[1]);
    if (year >= now - 40 && year <= now + 15) return year;
  }
  return null;
}

function pickAnswerYear(reasoning: Reasoning): number | null {
  // 条件查询焦点年份最权威（服务端已算该年叠加），其次时机优选年
  if (reasoning.focusYear) return reasoning.focusYear;
  const best = reasoning.timing?.bestYears[0];
  if (best) return best;
  const texts = [
    reasoning.summary,
    ...reasoning.sections.map((s) => `${s.heading} ${s.verdict}`),
    reasoning.summaryPlain,
    reasoning.conclusion.slice(0, 400),
  ];
  for (const text of texts) {
    const year = text ? mentionedYear(text) : null;
    if (year) return year;
  }
  return null;
}

function sectionYear(reasoning: Reasoning, sectionIdx: number): number | null {
  const sec = reasoning.sections[sectionIdx];
  if (!sec) return null;
  return mentionedYear(`${sec.heading} ${sec.verdict} ${sec.body}`);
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
      className="btn-ghost shrink-0 px-1.5 py-1.5 text-xs">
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
      <circle r="3.5" fill="var(--gold-bright)">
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

/* ---------- 点选标注构建器：年份/格局/宫位/时间层/工具卡/生年四化 ----------
   所有分析都是看盘分析：点什么，盘面就同步标什么——本宫三方四正光网
   随点选更新，各层四化落点与各层命宫以徽标标到宫位，因果关系画线，
   盘下摘要写明细节。没有点选（或再点同一项取消）时恢复默认标注：
   命宫三方四正 + 生年/大限/流年各层徽标（见 buildDefaultMarks）。 */
type TimingScan = NonNullable<Reasoning["timing"]>;
const uniq = <T,>(arr: T[]): T[] => [...new Set(arr)];
const sanfangOf = (chart: Chart, palace: string): string[] =>
  [palace, ...trinePalaces(chart, palace)];

/** 各层信号徽标：落点在 palaceSet 内的四化（生禄·天同/限忌·贪狼…）
    与各层命宫（大限命/流年命…）逐个标出，不被当前叠加层遮住。 */
function layerMarks(layers: AnnotationLayer[], palaceSet: Set<string>): ChartMark[] {
  const marks: ChartMark[] = [];
  for (const layer of layers) {
    if (layer.mingPalace && layer.label !== "生年" && palaceSet.has(layer.mingPalace))
      marks.push({ palace: layer.mingPalace, label: `${layer.label}命` });
    for (const l of layer.landings)
      if (palaceSet.has(l.palace))
        marks.push({ palace: l.palace, label: `${layer.short}${l.mutagen}·${l.star}`, mutagen: l.mutagen });
  }
  return marks;
}

/** 四化落点 → 靶宫的因果线：落靶宫三方四正内画照/冲箭头到靶宫，
    落在别处只标落宫本身（自环关系进摘要，不虚构来源）。 */
function mutagenRelations(
  chart: Chart, layerLabel: string,
  landings: { star: string; mutagen: string; palace: string }[], target: string,
): ChartRelation[] {
  const sanfang = sanfangOf(chart, target);
  const opposite = trinePalaces(chart, target)[0];
  return landings.map((l) => {
    const kind = MUTAGEN_KIND[l.mutagen] ?? "lu";
    const short = `${layerLabel}化${l.mutagen}·${l.star}`;
    if (l.palace === target)
      return { from: l.palace, to: target, kind, short,
        label: `${layerLabel}${l.star}化${l.mutagen}入${target} → ${MUTAGEN_EFFECT[l.mutagen]?.(PALACE_THEME[target] ?? target) ?? ""}` };
    if (sanfang.includes(l.palace))
      return { from: l.palace, to: target, kind, short,
        label: l.palace === opposite && l.mutagen === "忌"
          ? `${layerLabel}${l.star}化忌在对宫${l.palace}，冲${target} → ${(PALACE_THEME[target] ?? target)}易有阻力`
          : `${layerLabel}${l.star}化${l.mutagen}入${l.palace}，会照${target}` };
    return { from: l.palace, to: l.palace, kind, short,
      label: `${layerLabel}${l.star}化${l.mutagen}入${l.palace}` };
  });
}

function finishSpot(chart: Chart, ann: ChartAnnotation): ChartAnnotation {
  const focus = ann.focus && chart.palaces.some((p) => p.name === ann.focus)
    ? ann.focus : ann.palaces[0] ?? "命宫";
  const trineRelations: ChartRelation[] = trinePalaces(chart, focus).map((other) => ({
    from: focus, to: other, kind: "trine" as RelationKind,
    label: `${focus}三方四正会照${other}`,
  }));
  const seenRel = new Set<string>();
  const relations = [...ann.relations, ...trineRelations].filter((r) => {
    const key = `${r.from}|${r.to}|${r.kind}`;
    if (seenRel.has(key)) return false;
    seenRel.add(key);
    return true;
  });
  const seenMark = new Set<string>();
  const marks = (ann.marks ?? []).filter((m) => {
    const key = `${m.palace}|${m.label}`;
    if (seenMark.has(key)) return false;
    seenMark.add(key);
    return true;
  });
  return {
    ...ann, focus,
    palaces: uniq([focus, ...ann.palaces])
      .filter((n) => chart.palaces.some((p) => p.name === n)).slice(0, 9),
    stars: uniq(ann.stars).slice(0, 12),
    relations: relations.slice(0, 10),
    marks: marks.slice(0, 18),
  };
}

/** 默认标注徽标：生年/大限/流年三层四化落点与大限命/流年命全部上盘。 */
function buildDefaultMarks(layers: AnnotationLayer[]): ChartMark[] {
  const base = layers.filter((l) => ["生年", "大限", "流年"].includes(l.label));
  const all = new Set(base.flatMap((l) => [
    ...(l.mingPalace ? [l.mingPalace] : []),
    ...l.landings.map((x) => x.palace),
  ]));
  return layerMarks(base, all);
}

/** 逐年扫描点选某一年：三方四正以该年流年命宫为本宫随年更新，
    靶宫、流年四化、大限命与大限四化、生年四化入靶宫三方全部标注。 */
function buildTimingYearSpot(
  chart: Chart, timing: TimingScan, year: number, layers: AnnotationLayer[],
): ChartAnnotation | null {
  const entry = timing.years.find((y) => y.year === year);
  if (!entry) return null;
  const target = timing.palace;
  const focus = entry.yearlyMingPalace || target;
  const decade = layers.find((l) => l.label === "大限");
  const birth = layers.find((l) => l.label === "生年");
  const targetSanfang = new Set(sanfangOf(chart, target));
  return finishSpot(chart, {
    section: 0, badge: "年", spotKey: `timing:${year}:${target}`,
    heading: `${year}年${entry.stemBranch} ${entry.grade} · 以${target}为靶`,
    focus,
    palaces: [focus, target, ...entry.mutagen.map((m) => m.palace),
      ...(entry.decadalPalace ? [entry.decadalPalace] : [])],
    stars: [...entry.mutagen.map((m) => m.star),
      ...(decade?.landings.map((l) => l.star) ?? []),
      ...(chart.palaces.find((p) => p.name === target)?.majorStars.map((s) => s.name) ?? [])],
    marks: [
      { palace: focus, label: `${year}流年命` },
      { palace: target, label: `靶·${target.replace(/宫$/, "")}` },
      ...entry.mutagen.map((m) => ({
        palace: m.palace, label: `年${m.mutagen}·${m.star}`, mutagen: m.mutagen })),
      ...(entry.decadalPalace ? [{ palace: entry.decadalPalace, label: "大限命" }] : []),
      ...(decade ? layerMarks([decade], new Set(chart.palaces.map((p) => p.name)))
        .filter((m) => !m.label.endsWith("命")) : []),
      ...(birth ? layerMarks([birth], targetSanfang) : []),
    ],
    relations: [
      ...(focus !== target ? [{
        from: focus, to: target, kind: "target" as RelationKind,
        label: `${year}流年命落${focus}，本轮以${target}（${timing.topicLabel}）为靶`,
      }] : []),
      ...mutagenRelations(chart, "流年", entry.mutagen, target),
      ...(decade ? mutagenRelations(chart, "大限",
        decade.landings.filter((l) => targetSanfang.has(l.palace)), target) : []),
    ],
    detail: `${year}年${entry.stemBranch} · ${entry.grade} ${entry.score}分（10年内第${entry.rank}名）`
      + ` · 流年命落${focus}${entry.decadalPalace ? ` · 大限行${entry.decadalPalace}` : ""}`
      + (entry.reasons.length ? ` · ${entry.reasons.join("；")}` : ""),
  });
}

/** 时间轴/K线点选某一年（无专题靶宫）：以该年流年命宫为本宫标注。 */
function buildCalendarYearSpot(
  chart: Chart, year: number, stemBranch: string, yearlyMing: string,
  mutagen: { star: string; mutagen: string; palace: string }[],
  decadePalace: string | null, layers: AnnotationLayer[],
): ChartAnnotation {
  const focus = yearlyMing || "命宫";
  const decade = layers.find((l) => l.label === "大限");
  const birth = layers.find((l) => l.label === "生年");
  return finishSpot(chart, {
    section: 0, badge: "年", spotKey: `calendar:${year}`,
    heading: `${year}年${stemBranch}流年`,
    focus,
    palaces: [focus, ...mutagen.map((m) => m.palace),
      ...(decadePalace ? [decadePalace] : [])],
    stars: mutagen.map((m) => m.star),
    marks: [
      { palace: focus, label: `${year}流年命` },
      ...mutagen.map((m) => ({
        palace: m.palace, label: `年${m.mutagen}·${m.star}`, mutagen: m.mutagen })),
      ...(decadePalace ? [{ palace: decadePalace, label: "大限命" }] : []),
      ...(decade ? layerMarks([decade], new Set(chart.palaces.map((p) => p.name)))
        .filter((m) => !m.label.endsWith("命")) : []),
      ...(birth ? layerMarks([birth], new Set(sanfangOf(chart, focus))) : []),
    ],
    relations: mutagenRelations(chart, "流年", mutagen, focus),
    detail: `${year}年${stemBranch} · 流年命落${focus}`
      + `${decadePalace ? ` · 大限行${decadePalace}` : ""}`
      + ` · 流年四化 ${mutagen.map((m) => `${m.star}化${m.mutagen}入${m.palace}`).join("、")}`,
  });
}

/** 时间层点选（大限/流年/流月/流日/流时）：以该层命宫落点为本宫，
    该层四化与其它层入三方四正的信号全部标注。 */
function buildLayerSpot(
  chart: Chart, label: string, short: string, dateLabel: string,
  palace: string, mutagen: { star: string; mutagen: string; palace: string }[],
  layers: AnnotationLayer[],
): ChartAnnotation {
  const focus = palace || "命宫";
  const others = layers.filter((l) => l.label !== label);
  return finishSpot(chart, {
    section: 0, badge: short, spotKey: `layer:${label}:${dateLabel}`,
    heading: `${dateLabel} ${label}层`,
    focus,
    palaces: [focus, ...mutagen.map((m) => m.palace)],
    stars: mutagen.map((m) => m.star),
    marks: [
      { palace: focus, label: `${label}命` },
      ...mutagen.map((m) => ({
        palace: m.palace, label: `${short}${m.mutagen}·${m.star}`, mutagen: m.mutagen })),
      ...layerMarks(others, new Set(sanfangOf(chart, focus))),
    ],
    relations: mutagenRelations(chart, label, mutagen, focus),
    detail: `${label}命落本命${focus} · ${label}四化 `
      + mutagen.map((m) => `${m.star}化${m.mutagen}入${m.palace}`).join("、"),
  });
}

/** 点宫位：以该宫为本宫，三方四正光网随之更新；主辅星、各层四化
    入三方四正与各层命宫落点全部标注。 */
function buildPalaceSpot(
  chart: Chart, name: string, layers: AnnotationLayer[], headingPrefix = "",
): ChartAnnotation {
  const palace = chart.palaces.find((p) => p.name === name);
  const sanfang = new Set(sanfangOf(chart, name));
  const landings = layers.flatMap((layer) =>
    layer.landings.filter((l) => sanfang.has(l.palace))
      .map((l) => ({ layer: layer.label, ...l })));
  return finishSpot(chart, {
    section: 0, badge: "宫", spotKey: `palace:${name}`,
    heading: `${headingPrefix}${name}`,
    focus: name,
    palaces: [name, ...landings.map((l) => l.palace)],
    stars: [...(palace ? [...palace.majorStars, ...palace.minorStars].map((s) => s.name) : []),
      ...landings.map((l) => l.star)],
    marks: [
      ...(palace?.isBodyPalace ? [{ palace: name, label: "身宫" }] : []),
      ...layerMarks(layers, sanfang),
    ],
    relations: layers.flatMap((layer) => mutagenRelations(chart, layer.label,
      layer.landings.filter((l) => sanfang.has(l.palace)), name)),
    detail: palace
      ? `${palace.stemBranch} · ${PALACE_THEME[name] ?? ""}`
        + ` · 主星 ${palace.majorStars.map((s) => s.name + (s.brightness ? `（${s.brightness}）` : "") + (s.mutagen ? `化${s.mutagen}` : "")).join("、") || "无主星，借对宫论"}`
        + (palace.minorStars.length ? ` · 辅星 ${palace.minorStars.map((s) => s.name).join("、")}` : "")
        + (palace.decadal ? ` · 大限 ${palace.decadal.range[0]}–${palace.decadal.range[1]}岁` : "")
      : name,
  });
}

/** 点格局徽章：成格条件逐项点亮的同时，标注系统同步——条件宫位金标、
    条件星曜高亮、生年四化入条件宫标注、三方四正以命宫（或首个条件宫）为本宫。 */
function buildPatternSpot(
  chart: Chart, pattern: Chart["patterns"][number],
  lit: PatternCondition[], total: number, layers: AnnotationLayer[],
): ChartAnnotation {
  const litPalaces = uniq(lit.map((c) => c.palace));
  const focus = litPalaces.includes("命宫") ? "命宫" : litPalaces[0] ?? "命宫";
  const birth = layers.find((l) => l.label === "生年");
  return finishSpot(chart, {
    section: 0, badge: "格", spotKey: `pattern:${pattern.name}`,
    heading: `${pattern.name}格 · 成格条件 ${lit.length}/${total}`,
    focus,
    palaces: litPalaces.length ? litPalaces : [focus],
    stars: lit.flatMap((c) => (c.star ? [c.star] : [])),
    marks: [
      ...lit.map((c) => ({
        palace: c.palace,
        label: c.star ? `格·${c.star}` : `格·${c.palace.replace(/宫$/, "")}`,
      })),
      ...(birth ? layerMarks([birth], new Set(litPalaces)) : []),
    ],
    relations: lit.filter((c) => c.palace !== focus).map((c) => {
      const mut = ["禄", "权", "科", "忌"].find((m) => c.label.includes(`化${m}`));
      return {
        from: c.palace, to: focus,
        kind: mut ? MUTAGEN_KIND[mut] ?? "pattern" : "pattern" as RelationKind,
        label: `${pattern.name}格条件：${c.label}`,
      };
    }),
    detail: `${pattern.desc}${lit.length ? ` · 已点亮：${lit.map((c) => c.label).join("、")}` : ""}`,
  });
}

/** 工具卡点选（应期/图鉴/因果链/沙盘等统一入口）：涉及宫位金标，
    本宫三方四正、各层四化入涉及宫与三方、主星高亮全部同步。 */
function buildToolSpot(
  chart: Chart, heading: string, valid: string[], layers: AnnotationLayer[],
): ChartAnnotation {
  const focus = chart.palaces.map((p) => p.name)
    .find((n) => heading.includes(n)) ?? valid[0] ?? "命宫";
  const scope = new Set([...valid, ...sanfangOf(chart, focus)]);
  const landings = layers.flatMap((layer) =>
    layer.landings.filter((l) => scope.has(l.palace))
      .map((l) => ({ layer: layer.label, ...l })));
  return finishSpot(chart, {
    section: 0, badge: "✦", spotKey: `tool:${heading}:${valid.join(",")}`,
    heading, focus,
    palaces: valid,
    stars: [...valid.flatMap((n) =>
      chart.palaces.find((p) => p.name === n)?.majorStars.map((s) => s.name) ?? []),
      ...landings.map((l) => l.star)],
    marks: layerMarks(layers, scope),
    relations: layers.flatMap((layer) => mutagenRelations(chart, layer.label,
      layer.landings.filter((l) => scope.has(l.palace)), focus)),
    detail: `涉及宫位 ${valid.join("、")} · 本宫 ${focus}`,
  });
}

/** 点生年四化：落宫为本宫，对宫照/冲与各层同星叠加全部标注。 */
function buildSihuaSpot(
  chart: Chart, s: Chart["sihua"][number], layers: AnnotationLayer[],
): ChartAnnotation {
  const mut = s.mutagen.replace(/^化/, "");
  const opposite = trinePalaces(chart, s.palace)[0];
  const sameStar = layers.filter((l) => l.label !== "生年")
    .flatMap((layer) => layer.landings
      .filter((l) => l.star === s.star)
      .map((l) => ({ layer, ...l })));
  return finishSpot(chart, {
    section: 0, badge: "化", spotKey: `sihua:${s.star}${mut}`,
    heading: `生年${s.star}${s.mutagen}入${s.palace}`,
    focus: s.palace,
    palaces: [s.palace, ...(opposite ? [opposite] : []),
      ...sameStar.map((l) => l.palace)],
    stars: [s.star],
    marks: [
      { palace: s.palace, label: `生${mut}·${s.star}`, mutagen: mut },
      ...sameStar.map((l) => ({
        palace: l.palace, label: `${l.layer.short}${l.mutagen}·${l.star}`, mutagen: l.mutagen })),
    ],
    relations: opposite ? [{
      from: s.palace, to: opposite, kind: MUTAGEN_KIND[mut] ?? "lu",
      label: mut === "忌"
        ? `${s.star}化忌在${s.palace}，冲${opposite} → ${(PALACE_THEME[opposite] ?? opposite)}易有阻力`
        : `${s.star}化${mut}入${s.palace}，照${opposite} → ${MUTAGEN_EFFECT[mut]?.(PALACE_THEME[opposite] ?? opposite) ?? ""}`,
    }] : [],
    detail: `生年${s.star}${s.mutagen}落${s.palace}（${PALACE_THEME[s.palace] ?? ""}）`
      + (sameStar.length
        ? ` · 运限叠加：${sameStar.map((l) => `${l.layer.label}${l.star}化${l.mutagen}入${l.palace}`).join("、")}`
        : ""),
  });
}

export function App() {
  const [birth, setBirth] = useState<Birth | null>(null);
  const [chart, setChart] = useState<Chart | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [pending, setPending] = useState("");
  const [selectedPalace, setSelectedPalace] = useState("命宫");
  const [chartOpen, setChartOpen] = useState(true);
  // 手机端高级适配：命盘吸顶（布局上常驻对话上方），滚动对话自动缩成
  // 缩略星图条；点要点/星图条展开全盘投影并钉住，继续大幅滚动对话后
  // 再自动收回星图条。桌面端（lg+）命盘常驻左栏，不受此逻辑影响。
  const chartPinnedRef = useRef(false);
  const pinScrollTopRef = useRef(0);
  const chartAutoCollapseRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [annotations, setAnnotations] = useState<ChartAnnotation[]>([]);
  const [activeSection, setActiveSection] = useState<number | null>(null);
  // 点选标注（年份/格局/宫位/时间层/工具卡/生年四化）：优先级高于要点标注，
  // 再点同一项或点「恢复默认标注」即清空，回到默认命盘标注
  const [spotAnn, setSpotAnn] = useState<ChartAnnotation | null>(null);
  const [timingPick, setTimingPick] = useState<{ msgId: number; year: number } | null>(null);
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
  // 基础能力：三派结合（默认综合裁决，单派只作侧重）+ 时间层选择器
  const [school, setSchool] = useState<SchoolLens>("combined");
  const [layerSel, setLayerSel] = useState<LayerSelection>(() => {
    const now = new Date();
    let lunarMonth = 1, lunarDay = 1;
    try {
      const parts = new Intl.DateTimeFormat("zh-CN-u-ca-chinese",
        { month: "numeric", day: "numeric" }).formatToParts(now);
      lunarMonth = parseChineseLunarMonth(parts.find((x) => x.type === "month")?.value) || 1;
      lunarDay = Number(parts.find((x) => x.type === "day")?.value) || 1;
    } catch { /* 兜底正月初一 */ }
    return { layer: "yearly", year: now.getFullYear(), lunarMonth, lunarDay,
      hourIndex: Math.floor(((now.getHours() + 1) % 24) / 2) };
  });
  const [layerResult, setLayerResult] = useState<TimeLayersResult | null>(null);
  const [layerLoading, setLayerLoading] = useState(false);
  // 标注解析的各层四化落点（生年/大限/流年/流月/流日/流时）：
  // 回答提到哪一层信号，盘面就标哪一层，不被当前叠加层遮住
  const annLayers = () => chart
    ? buildAnnotationLayers(chart, timeline, selectedYear, layerResult) : [];
  // 时间层请求序号：答案年份同步与手动点选并发时，只认最后一次结果，
  // 避免旧年份的叠加盖住新同步的流年标注
  const layerFetchSeq = useRef(0);
  /** 把盘面时间层同步到某一年流年：选中年、时间层页签、叠加开关一起切，
      并拉该年五层数据，盘面随即标出该年流年命宫与四化徽标。 */
  const applyLayerSelection = (sel: LayerSelection) => {
    setSelectedYear(sel.year);
    setOverlayOn(true);
    setLayerSel(sel);
    if (!birth) return;
    const seq = ++layerFetchSeq.current;
    setLayerLoading(true);
    api.timeLayers({ ...birth, school, ...sel, interpret: false, history: [] })
      .then((r) => { if (layerFetchSeq.current === seq) setLayerResult(r); })
      .catch(() => { /* 拉取失败保留时间轴流年叠加兜底 */ })
      .finally(() => { if (layerFetchSeq.current === seq) setLayerLoading(false); });
  };
  const applyYearToChart = (year: number) => {
    applyLayerSelection({ ...layerSel, layer: "yearly", year });
  };
  /** 按目标年份构建标注解析层：时机扫描自带该年流年命宫/四化落点，
      优先于时间轴推算，保证徽标与答案说的年份严格一致。 */
  const annotationLayersFor = (reasoning: Reasoning, year: number | null): AnnotationLayer[] => {
    if (!chart) return [];
    const layers = buildAnnotationLayers(chart, timeline, year ?? selectedYear, layerResult);
    const scanYear = year
      ? reasoning.timing?.years.find((y) => y.year === year) : undefined;
    if (!scanYear) return layers;
    return [
      ...layers.filter((l) => l.label !== "流年"),
      {
        label: "流年", short: "年",
        words: ["流年", `${scanYear.year}年`, `${scanYear.year}`],
        mingPalace: scanYear.yearlyMingPalace || null,
        landings: scanYear.mutagen,
      },
    ];
  };
  /** 新答案落地：先把盘面同步到答案提到的年份（时机答案=优选第一年），
      再按该年份的各层落点解析标注，徽标与答案年份对得上。 */
  const applyAnswerAnnotations = (msgId: number, reasoning: Reasoning) => {
    if (!chart) return;
    const year = pickAnswerYear(reasoning);
    const ann = deriveAnnotations(chart, reasoning,
      annotationLayersFor(reasoning, year ?? reasoning.focusLayer?.year ?? null));
    setAnnotations(ann);
    setActiveSection(ann[0]?.section ?? null);
    setTimingPick(reasoning.timing && year ? { msgId, year } : null);
    // 条件查询同步：问哪个条件盘面就标哪个条件——
    // 时间层（年份/大限/流月日时）切层+以该层命宫为本宫标注；
    // 格局点亮成格条件；四化标落宫；宫位讲解以该宫为本宫。
    const fl = reasoning.focusLayer;
    if (fl) {
      applyLayerSelection({
        layer: fl.layer, year: fl.year,
        lunarMonth: fl.lunarMonth ?? layerSel.lunarMonth,
        lunarDay: fl.lunarDay ?? layerSel.lunarDay,
        hourIndex: fl.hourIndex ?? layerSel.hourIndex,
      });
      const short = { decadal: "限", yearly: "年", monthly: "月",
        daily: "日", hourly: "时" }[fl.layer];
      const spot = buildLayerSpot(chart, fl.label, short, fl.dateLabel,
        fl.palace, fl.mutagen,
        annotationLayersFor(reasoning, fl.year));
      if (reasoning.focusPalace && reasoning.focusPalace !== fl.palace) {
        spot.detail = `${spot.detail ?? ""} · 应期焦点 ${reasoning.focusPalace}`
          + `（${PALACE_THEME[reasoning.focusPalace] ?? ""}）`;
        if (!spot.palaces.includes(reasoning.focusPalace))
          spot.palaces = [...spot.palaces, reasoning.focusPalace];
      }
      setSpotAnn(spot);
      setActivePattern(null);
      setSelectedPalace(fl.palace);
    } else if (reasoning.focusPattern
      && chart.patterns.some((p) => p.name === reasoning.focusPattern)) {
      if (year) applyYearToChart(year);
      setSpotAnn(null);
      setActivePattern(reasoning.focusPattern);
      setSelectedPalace("命宫");
    } else if (reasoning.focusSihua) {
      if (year) applyYearToChart(year);
      const fs = reasoning.focusSihua;
      const entry = chart.sihua.find((x) => x.star === fs.star)
        ?? { star: fs.star, mutagen: `化${fs.mutagen}`, palace: fs.palace };
      setSpotAnn(buildSihuaSpot(chart, entry,
        annotationLayersFor(reasoning, year)));
      setActivePattern(null);
      setSelectedPalace(fs.palace);
    } else if (reasoning.focusPalace && reasoning.title.endsWith("讲解")) {
      if (year) applyYearToChart(year);
      setSpotAnn(buildPalaceSpot(chart, reasoning.focusPalace,
        annotationLayersFor(reasoning, year)));
      setActivePattern(null);
      setSelectedPalace(reasoning.focusPalace);
    } else {
      if (year) applyYearToChart(year);
      setSpotAnn(null);
      setActivePattern(null);
      if (ann[0]?.focus) setSelectedPalace(ann[0].focus);
    }
    setActiveMsgId(msgId);
    setPulseKey((k) => k + 1);
  };
  /** 恢复默认命盘标注：命宫三方四正 + 生年/大限/流年各层徽标；
      resetYear 时时间层一并回到今年流年（年份点选取消时用）。 */
  const restoreDefaultAnnotation = (resetYear = false) => {
    setSpotAnn(null);
    setActiveSection(null);
    setActiveMsgId(null);
    setSyncSection(null);
    setHoverAnn(null);
    setHoverLink(null);
    setActivePattern(null);
    setTimingPick(null);
    setSelectedPalace("命宫");
    setPulseKey((k) => k + 1);
    if (resetYear) applyYearToChart(new Date().getFullYear());
  };
  // 五期：飞星模拟器当前推演宫位（点宫位翻牌/对话按钮都可带入）
  const [flyPalace, setFlyPalace] = useState("命宫");
  // 输入框「+」工具菜单（分组选择，结果卡片进对话流）
  const [plusOpen, setPlusOpen] = useState(false);
  // 师承模式独立教学空间（入口三模式之一，不再是对话流工具卡）：
  // 打开时整页切换到案例库/课程/实例对照/进度，返回时对话与命盘原样保留
  const [mentorOpen, setMentorOpen] = useState(false);
  const enterMentor = () => { setPlusOpen(false); setMentorOpen(true); };
  // 大脑模式开关（实际看盘七步逐层判语+分步权衡+置信度+案例类比），选择按账号保存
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
  // 2027 年度运势报告传播钩子：入口点选后排盘完成直接打开报告卡
  const [annualIntent, setAnnualIntent] = useState(false);
  const [trialUsed, setTrialUsed] = useState<boolean>(() => guestTrialUsed());
  const [guideFlash, setGuideFlash] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  // 手机端顶栏设置菜单（主题/音效/动画/帮助收纳，桌面端仍内联显示）
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState("");
  // 第三方授权回调失败提示，传给登录页显示（绑定失败时也进 authNotice）
  const [oauthNotice, setOauthNotice] = useState("");
  const [oauthReturning] = useState(() => parseOAuthCallback() !== null);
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
        archiveReasoning(m.reasoning, birth?.name || undefined);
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

  // ③ 排盘仪式约 3.4 秒（星尘汇聚→命盘凝聚→星曜落宫→四化光束），可跳过，不阻塞数据与对话
  useEffect(() => {
    if (!entering) return;
    const t = setTimeout(() => setEntering(false), 3400);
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

  // 点格局徽章：逐项点亮的同时标注系统同步（条件宫位/星曜/生年四化/
  // 三方四正本宫），不再只有星曜变色、光网还停在上一个要点上
  useEffect(() => {
    if (!activePattern || !chart) return;
    const pattern = chart.patterns.find((x) => x.name === activePattern);
    if (!pattern) return;
    const conditions = derivePatternConditions(chart, pattern);
    const spot = buildPatternSpot(chart, pattern,
      conditions.slice(0, patternStep), conditions.length, annLayers());
    setSpotAnn(spot);
    setActiveSection(null);
    setTimingPick(null);
    if (spot.focus) setSelectedPalace(spot.focus);
    setPulseKey((k) => k + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePattern, patternStep, chart]);

  const startChart = (b: Birth, c: Chart, p?: { birth: Birth; chart: Chart }) => {
    // 运营埋点：排盘完成只记单/双盘，不记出生信息
    track("chart_cast", { category: "chart", label: p ? "dual" : "single" });
    // 功能引导第一步等排盘：盘一排好自动续到「看命盘」步
    if (tourWaitingCast) { setTourWaitingCast(false); setTourStep(1); }
    setBirth(b); setChart(c); setPartner(p ?? null); setHemingSide("a");
    setPlusOpen(false);
    setSelectedPalace("命宫"); setChartOpen(true); setFlyPalace("命宫");
    // 手机端：排盘仪式与全盘先完整呈现，约 4.2 秒后自动缩成吸顶
    // 星图条，把屏幕让给对话；用户已钉住展开则不收。
    chartPinnedRef.current = false;
    if (chartAutoCollapseRef.current) clearTimeout(chartAutoCollapseRef.current);
    if (window.innerWidth < 1024) {
      chartAutoCollapseRef.current = setTimeout(() => {
        if (!chartPinnedRef.current) setChartOpen(false);
      }, 4200);
    }
    if (soundRef.current) playCastSound();
    setFlippedPalace(null); setActivePattern(null);
    setAnnotations([]); setActiveSection(null); setActiveMsgId(null);
    setSpotAnn(null); setTimingPick(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setEntering(animOn);
    // 合盘开场即在对话流里附合盘雷达卡（双人内容只谈双人，不混单人工具）；
    // 年度报告入口进来则排盘后直接附 2027 年度运势报告卡（游客简版计入一次解读）
    const wantAnnual = annualIntent && !p && !(guest && guestTrialUsed());
    if (wantAnnual) track("tool_open", { label: "annual" });
    setAnnualIntent(false);
    setMessages(p
      ? [{ id: nextId(), role: "agent", opening: c },
         { id: nextId(), role: "agent", tool: "heming" as ToolKey }]
      : wantAnnual
        ? [{ id: nextId(), role: "agent", opening: c },
           { id: nextId(), role: "agent", tool: "annual" as ToolKey }]
        : [{ id: nextId(), role: "agent", opening: c }]);
  };
  const reset = () => {
    setBirth(null); setChart(null); setMessages([]); setPending("");
    setAnnotations([]); setActiveSection(null); setActiveMsgId(null);
    setSpotAnn(null); setTimingPick(null);
    setEntering(false); setFlippedPalace(null); setActivePattern(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setTimeline(null); setTimelineError(false); setHeatOn(false);
    setPartner(null); setPlusOpen(false); setMentorOpen(false);
  };

  // 账号：打开页面先处理第三方授权回调（?oauth_provider=…&code=…），
  // 否则恢复会话（保持登录），数据作用域切到该用户并拉回账号数据
  useEffect(() => {
    let alive = true;
    const restore = async () => {
      const token = getToken();
      if (!token) return;
      try {
        const r = await api.authMe({ token });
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
      } catch { /* 校验失败按未登录处理，落到登录界面 */ }
    };
    const run = async () => {
      const cb = parseOAuthCallback();
      if (!cb) { await restore(); return; }
      cleanOAuthCallbackUrl();
      const pending = readOAuthPending();
      clearOAuthPending();
      const name = OAUTH_PROVIDER_NAME[cb.provider];
      const fail = async (msg: string) => {
        if (!alive) return;
        setOauthNotice(msg);
        setAuthNotice(msg);
        await restore();
      };
      if (cb.error) {
        await fail(cb.error === "access_denied"
          ? `你已取消 ${name} 授权。` : `${name} 授权未完成，请重新点 ${name} 登录。`);
        return;
      }
      if (!pending || pending.provider !== cb.provider
        || pending.state !== cb.state
        || Date.now() - pending.createdAt > OAUTH_PENDING_TTL_MS) {
        await fail(`授权状态已失效，请重新点 ${name} 登录。`);
        return;
      }
      try {
        const r = await api.authOAuthExchange({
          provider: cb.provider,
          code: cb.code,
          codeVerifier: pending.verifier,
          redirectUri: pending.redirectUri,
          nonce: pending.nonce || undefined,
          linkToken: pending.linkToken || undefined,
        });
        if (!alive) return;
        if (r.status !== "ok" || !r.user) {
          await fail(r.error || `${name} 登录失败，请重试。`);
          return;
        }
        if (pending.linkToken) {
          // 绑定模式：会话不变，刷新用户信息即可
          setScope(r.user.id);
          setUser(r.user);
          setAuthNotice(`${name} 已绑定，下次可一键入阁。`);
          return;
        }
        setGuestMode(false);
        clearGuestData();
        setToken(r.token, pending.persist);
        track(r.created ? "register" : "login",
          { category: "auth", label: cb.provider });
        setScope(r.user.id);
        const migrated = await hydrateUserData();
        if (!alive) return;
        if (guestTourDoneInSession() && readData("tour") !== "done")
          writeData("tour", "done");
        setBrainOn(readData("brain") === "on");
        setGuest(false);
        setUser(r.user);
        setAuthNotice(migrated
          ? "已把本机原有的账本/档案等数据迁入你的账号，之后换设备登录也能看到。"
          : r.created
            ? `欢迎入阁，${r.user.displayName}。账号已创建，你的数据只保存在自己的账号下。`
            : `欢迎回来，${r.user.displayName}。你的数据只保存在自己的账号下。`);
      } catch {
        await fail(`${name} 登录失败，请稍后重试。`);
      }
    };
    void run().finally(() => { if (alive) setAuthChecking(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 内嵌环境里授权在新窗口完成：原窗口监听会话 token 变化自动同步登录
  useEffect(() => {
    if (user) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== TOKEN_KEY || !e.newValue) return;
      const token = e.newValue;
      void api.authMe({ token }).then(async (r) => {
        if (!r.user) return;
        setGuestMode(false);
        clearGuestData();
        setToken(token, true);
        setScope(r.user.id);
        await hydrateUserData();
        setBrainOn(readData("brain") === "on");
        setGuest(false);
        setUser(r.user);
        setAuthNotice(`欢迎回来，${r.user.displayName}。你的数据只保存在自己的账号下。`);
      }).catch(() => { /* 忽略，仍停留在登录界面 */ });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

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
    track("guest_enter", { category: "guest", label: "guest" });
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
    // 运营埋点：提问只记分类与字数档，不记问题全文
    const turnStartedAt = Date.now();
    const turnCategory = questionCategory(askText);
    track("question_submit", { category: turnCategory,
      label: partner ? "heming" : "single",
      valueBucket: lengthBucket(askText) });
    // 新一轮问答：旧标注先清除，回答回来后按新段落重新标注盘面
    setAnnotations([]); setActiveSection(null); setActiveMsgId(null);
    setSpotAnn(null); setTimingPick(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setMessages((prev) => [...prev, { id: nextId(), role: "user", text: askText }]);
    setPending(label);
    retryRef.current = () => void runTurn(askText, label, call);
    try {
      // 查图/成文偶发超时或瞬时故障时自动重试一次，不让用户对着报错手动点；
      // 两次都失败才亮错误，并透传真实原因（不再一律误报「图谱首次加载」）
      let reasoning: Reasoning;
      try {
        reasoning = await call(brainOn);
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : "";
        if (/游客的一次完整解读已完成/.test(msg)) throw firstErr;
        await new Promise((r) => setTimeout(r, 800));
        reasoning = await call(brainOn);
      }
      track("answer_complete", { category: turnCategory,
        label: reasoning.mode === "ai" ? (reasoning.modelSource ?? "ai") : "template",
        valueBucket: durationBucket(Date.now() - turnStartedAt) });
      const msgId = nextId();
      applyAnswerAnnotations(msgId, reasoning);
      setMessages((prev) => [...prev, { id: msgId, role: "agent" as const, reasoning }]);
      if (soundRef.current) playAnswerSound();
    } catch (err) {
      const kind = classifyAnswerError(err);
      if (kind === "guest_limit") {
        // 游客撞墙不是回答失败：单独记 guest_blocked，亮注册引导、不给重试
        track("guest_blocked", { category: "guest", label: "limit" });
        setTrialUsed(true); setGuideFlash(true); setPlusOpen(false);
        return;
      }
      track("answer_failed", { category: turnCategory,
        label: answerErrorLabel(kind),
        valueBucket: durationBucket(Date.now() - turnStartedAt) });
      const detail = err instanceof Error && err.message
        ? `（${err.message.slice(0, 120)}）` : "";
      setMessages((prev) => [...prev, {
        id: nextId(), role: "agent", error: true,
        text: answerErrorText(kind, detail),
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
          <p className="mt-4 text-sm text-[var(--dim)]" aria-live="polite">
            {oauthReturning ? "正在完成授权登录…" : "正在恢复登录状态…"}
          </p>
        </main>
      </div>
    );
  if (!user && !guest)
    return <LoginScreen starfield={<Starfield animOn={animOn} />}
      onAuthed={(u, token, persist) => void handleAuthed(u, token, persist)}
      onGuest={handleGuest} guestTrialUsed={trialUsed} notice={oauthNotice}
      onAnnual={() => { setAnnualIntent(true); handleGuest(); }} />;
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
          guest={guest} animOn={animOn}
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
          annualIntent={annualIntent} onAnnualIntent={setAnnualIntent}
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
      async (brain) => (await api.analyzeTopic({ ...birth, topic: t.topic, history, brain, schoolFocus: school })).reasoning);
  const explainPalace = (name: string) => {
    setSelectedPalace(name);
    if (partner) {
      const side = hemingSide === "a" ? "甲方" : "乙方";
      analyzeHeming("overview", `双盘看${name}`,
        `结合我们两个人的双盘，讲讲${side}的${name}对两个人相处的影响：与对方命宫、夫妻宫如何互动`);
      return;
    }
    void runTurn(`讲讲我的${name}`, `「${name}」`,
      async (brain) => (await api.explainPalace({ ...birth, palace: name, history, brain, schoolFocus: school })).reasoning);
  };
  // 点宫位：轻微翻牌展开详解（不打断对话），盘面标注同步切到该宫
  // （本宫三方四正+各层四化入三方+主辅星），并同步高亮涉及该宫的关键点卡；
  // 再点同一宫恢复默认标注并收起菜单
  const flipPalace = (name: string) => {
    if (spotAnn?.spotKey === `palace:${name}` && flippedPalace === name) {
      restoreDefaultAnnotation();
      setFlippedPalace(null);
      return;
    }
    setSelectedPalace(name);
    setActivePattern(null);
    setTimingPick(null);
    setSpotAnn(buildPalaceSpot(sideChart, name,
      partner ? buildAnnotationLayers(sideChart, null, selectedYear, null) : annLayers(),
      partner ? `${sideLabel}·` : ""));
    setPulseKey((k) => k + 1);
    setFlippedPalace(name);
    setFlipKey((k) => k + 1);
    setChartOpen(true);
    // 手机端命盘区限高滚动、最下一排宫位常被切掉一半，且宫位菜单
    // 渲染在盘面下方可视区外——点了像没反应。点中后把命盘区滚到
    // 「被点宫位完整露出 + 菜单完整露出」的位置，反馈立刻可见。
    setTimeout(() => {
      const wrap = chartWrapRef.current;
      const menu = wrap?.querySelector<HTMLElement>("[data-palace-menu]");
      const cell = wrap?.querySelector<HTMLElement>(`[data-palace="${name}"]`);
      (menu ?? cell)?.scrollIntoView({
        behavior: animOn ? "smooth" : "auto", block: "nearest",
      });
    }, 80);
    const hit = annotations.find((a) => a.palaces.includes(name));
    if (hit && activeMsgId !== null) {
      setSyncSection({ msgId: activeMsgId, section: hit.section });
      requestAnimationFrame(() => {
        document.querySelector(`[data-link-card="${activeMsgId}-${hit.section - 1}"]`)
          ?.scrollIntoView({ behavior: animOn ? "smooth" : "auto", block: "nearest" });
      });
    }
  };
  // 点盘面空白处：恢复默认标注并收起宫位菜单（年份/时间层点选一并回今年）
  const blankChartClick = () => {
    restoreDefaultAnnotation(!!timingPick
      || /^(layer|calendar|timing):/.test(spotAnn?.spotKey ?? ""));
    setFlippedPalace(null);
  };
  const analyzeHeming = (focus: HemingFocus, label: string, question?: string) => {
    if (!partner) return;
    void runTurn(question ?? `帮我们做一次${label}`, `「${label}」`,
      async (brain) => (await api.analyzeHeming({
        a: birth, b: partner.birth, focus, question, history, brain, schoolFocus: school,
      })).reasoning);
  };
  // 多流派对照：直接在 AI 对话里出三派对照答案（天纪/飞星/三合+异同对照），
  // 不再打开底部抽屉面板。点功能按钮即出命盘总览对照；带问题则就该问题对照。
  const askSchools = (question?: string, askText?: string) => {
    if (blockGuestReading()) return;
    if (pending || partner) return;
    const userText = askText ?? (question ? `多流派对照：${question}` : "多流派对照");
    setAnnotations([]); setActiveSection(null); setActiveMsgId(null);
    setSpotAnn(null); setTimingPick(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setMessages((prev) => [...prev, { id: nextId(), role: "user", text: userText }]);
    setPending("「多流派对照」");
    const startedAt = Date.now();
    track("question_submit", { category: questionCategory(userText),
      label: "schools", valueBucket: lengthBucket(userText) });
    retryRef.current = () => askSchools(question, askText);
    void (async () => {
      try {
        const result = await api.compareSchools({
          ...birth, question: question?.trim() || undefined, history,
        });
        track("answer_complete", { category: questionCategory(userText),
          label: result.reasoning.mode === "ai" ? (result.reasoning.modelSource ?? "ai") : "template",
          valueBucket: durationBucket(Date.now() - startedAt) });
        const msgId = nextId();
        applyAnswerAnnotations(msgId, result.reasoning);
        if (chart) {
          setSpotAnn({
            ...combinedAnnotation(chart, result.reasoning.plan?.mainPalace ?? "命宫",
              `三派结合综合裁决：${result.synthesis.agreement}。${result.synthesis.verdict}`),
            spotKey: `schools:${msgId}:combined`,
          });
          setActiveSection(null);
        }
        setMessages((prev) => [...prev, {
          id: msgId, role: "agent", reasoning: result.reasoning, schools: result,
        }]);
        if (soundRef.current) playAnswerSound();
      } catch (err) {
        const kind = classifyAnswerError(err);
        if (kind === "guest_limit") {
          track("guest_blocked", { category: "guest", label: "limit" });
          setTrialUsed(true); setGuideFlash(true); setPlusOpen(false);
          return;
        }
        track("answer_failed", { category: questionCategory(userText),
          label: answerErrorLabel(kind),
          valueBucket: durationBucket(Date.now() - startedAt) });
        setMessages((prev) => [...prev, {
          id: nextId(), role: "agent", error: true,
          text: kind === "unknown" ? "多流派对照失败了。点下方重试，或换个问法。" : answerErrorText(kind),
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
    setSpotAnn(null); setTimingPick(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setMessages((prev) => [...prev, { id: nextId(), role: "user", text: userText }]);
    setPending("「一事一断」");
    const startedAt = Date.now();
    track("question_submit", { category: questionCategory(userText),
      label: "onematter", valueBucket: lengthBucket(userText) });
    retryRef.current = () => askOneMatter(matter, horizonYears);
    void (async () => {
      try {
        const result = await api.oneMatter({
          ...birth, matter: matter.trim(), horizonYears, history,
        });
        track("answer_complete", { category: questionCategory(userText),
          label: result.reasoning.mode === "ai" ? (result.reasoning.modelSource ?? "ai") : "template",
          valueBucket: durationBucket(Date.now() - startedAt) });
        const msgId = nextId();
        applyAnswerAnnotations(msgId, result.reasoning);
        setMessages((prev) => [...prev, {
          id: msgId, role: "agent", reasoning: result.reasoning, oneMatter: result,
        }]);
        if (soundRef.current) playAnswerSound();
      } catch (err) {
        const kind = classifyAnswerError(err);
        if (kind === "guest_limit") {
          track("guest_blocked", { category: "guest", label: "limit" });
          setTrialUsed(true); setGuideFlash(true); setPlusOpen(false);
          return;
        }
        track("answer_failed", { category: questionCategory(userText),
          label: answerErrorLabel(kind),
          valueBucket: durationBucket(Date.now() - startedAt) });
        setMessages((prev) => [...prev, {
          id: nextId(), role: "agent", error: true,
          text: kind === "unknown" ? "一事一断推演失败了。点下方重试，或换个说法。" : answerErrorText(kind),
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
    setSpotAnn(null); setTimingPick(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setMessages((prev) => [...prev, { id: nextId(), role: "user", text: userText }]);
    setPending("「命理师会诊」");
    const startedAt = Date.now();
    track("question_submit", { category: questionCategory(userText),
      label: "consult", valueBucket: lengthBucket(userText) });
    retryRef.current = () => askConsult(question, askText);
    void (async () => {
      try {
        const result = await api.consultMasters({
          ...birth, question: question?.trim() || undefined, history,
        });
        track("answer_complete", { category: questionCategory(userText),
          label: result.reasoning.mode === "ai" ? (result.reasoning.modelSource ?? "ai") : "template",
          valueBucket: durationBucket(Date.now() - startedAt) });
        const msgId = nextId();
        applyAnswerAnnotations(msgId, result.reasoning);
        setMessages((prev) => [...prev, {
          id: msgId, role: "agent", reasoning: result.reasoning, consult: result,
        }]);
        if (soundRef.current) playAnswerSound();
      } catch (err) {
        const kind = classifyAnswerError(err);
        if (kind === "guest_limit") {
          track("guest_blocked", { category: "guest", label: "limit" });
          setTrialUsed(true); setGuideFlash(true); setPlusOpen(false);
          return;
        }
        track("answer_failed", { category: questionCategory(userText),
          label: answerErrorLabel(kind),
          valueBucket: durationBucket(Date.now() - startedAt) });
        setMessages((prev) => [...prev, {
          id: nextId(), role: "agent", error: true,
          text: kind === "unknown" ? "命理师会诊失败了。点下方重试，或换个议题。" : answerErrorText(kind),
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
    if (MENTOR_ENTRY_ENABLED && (/^师承模式$|进入师承|师承空间|案例库/).test(q.trim())) { enterMentor(); return; }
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
    if (MENTOR_ENTRY_ENABLED && (/师承|倪师课堂|学紫微|跟.*学.*紫微|案例库|测验小题/).test(q)) { enterMentor(); return; }
    // 九期专业向子集其余工具：日记/分叉/放映厅，输入提到直接打开对应工具卡
    if (/情绪.*日记|心情日记|运势日记|记录心情|心情.*运势/.test(q)) { openFeature("mood"); return; }
    if (/人生分叉|分叉模拟|两条路|两个选择.*推演|抉择推演/.test(q)) { openFeature("fork"); return; }
    // 时机类问题（未来10年哪年适合…）走对话逐年扫描排序，不被放映厅工具卡截走
    if (/流年放映厅|逐年推演|关键年/.test(q)
      || (/未来10年|未来十年/.test(q) && !/什么时候|哪年|哪一年|时机|适合/.test(q))) {
      openFeature("theater"); return;
    }
    // 八期实战与留存：输入提到直接打开对应工具卡
    if (/事业命盘地图|事业地图|适合什么行业|适合.*行业|事业高峰/.test(q)) { openFeature("career"); return; }
    if (/财运周期|进财窗口|破财.*年|财运.*曲线/.test(q)) { openFeature("wealth"); return; }
    if (/健康宫位图|疾厄宫.*部位|身体部位.*提醒/.test(q)) { openFeature("healthmap"); return; }
    if (/家族命盘树|家族树|家人.*命盘/.test(q)) { openFeature("family"); return; }
    if (/贵人雷达|贵人.*方位|贵人.*时机|我的贵人/.test(q)) { openFeature("noble"); return; }
    if (/预测账本|断语账本|命中率/.test(q)) { openFeature("ledger"); return; }
    if (/2027.*(年度|运势|报告)|年度运势报告|年度报告|流年全景|今年.*报告/.test(q)) { openFeature("annual"); return; }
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
    if (/应期日历|时间轴|人生K线|K线/.test(q)) { openFeature("fortune"); return; }
    if (/每日运势卡|运势卡/.test(q)) { openFeature("daily"); return; }
    if (/双盘对照|双盘/.test(q)) { openFeature("dual"); return; }
    if (/命盘海报|海报/.test(q)) { openFeature("more"); return; }
    if (/应期推演|应期/.test(q)) { openFeature("yingqi"); return; }
    // 传用户本地日期：问「今天运势」时服务端按此推算流日，与每日运势卡同一口径
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    // 问题自带条件（年份/大限/流月日时/时机）时不加当前层上下文，
    // 免得当前层日期污染条件识别；问到哪个时间就切到哪个时间
    const hasOwnCondition =
      /(19\d{2}|20\d{2})\s*年|大限|流月|流日|流时|什么时候|哪一?年|今天|明天|昨天|本周|本月|今年|明年|去年|那年|当时/.test(q);
    const layerCtx = layerResult && !hasOwnCondition
      ? `【当前选中${layerResult.label}层：${layerResult.dateLabel}，${layerResult.school === "combined" ? "三派结合" : `侧重${layerResult.school === "feixing" ? "飞星" : layerResult.school === "sihua" ? "四化" : "三合"}、三派同看`}，请结合该层运限三派综合裁决】`
      : "";
    void runTurn(q, "追问",
      async (brain) => (await api.askAgent({ question: layerCtx + q, ...birth, today, history, brain, schoolFocus: school })).reasoning);
  };
  // 一键双版对比：同一问题原模式与大脑模式各跑一版，并排呈现让用户判好坏。
  // 没有上一轮问题时用命盘分析（合盘用合盘总览）作对比题。
  const compareBrain = () => {
    if (blockGuestReading()) return;
    if (pending || !chart) return;
    const fallback = partner
      ? { askText: "帮我们做一次合盘总览", call: async (brain: boolean) =>
          (await api.analyzeHeming({ a: birth, b: partner.birth, focus: "overview", history, brain, schoolFocus: school })).reasoning }
      : { askText: "帮我做一次命盘分析", call: async (brain: boolean) =>
          (await api.analyzeTopic({ ...birth, topic: "overview", history, brain, schoolFocus: school })).reasoning };
    const turn = lastTurnRef.current ?? fallback;
    setAnnotations([]); setActiveSection(null); setActiveMsgId(null);
    setSpotAnn(null); setTimingPick(null);
    setHoverAnn(null); setHoverLink(null); setSyncSection(null);
    setMessages((prev) => [...prev,
      { id: nextId(), role: "user", text: `双版对比（原模式 vs 大脑模式）：${turn.askText}` }]);
    setPending("「双版对比」");
    retryRef.current = () => compareBrain();
    void (async () => {
      try {
        const [plain, brain] = await Promise.all([turn.call(false), turn.call(true)]);
        const msgId = nextId();
        applyAnswerAnnotations(msgId, brain.brain ? brain : plain);
        setMessages((prev) => [...prev, {
          id: msgId, role: "agent", reasoning: brain,
          compare: { question: turn.askText, plain, brain },
        }]);
        if (soundRef.current) playAnswerSound();
      } catch (err) {
        const kind = classifyAnswerError(err);
        if (kind === "guest_limit") {
          track("guest_blocked", { category: "guest", label: "limit" });
          setTrialUsed(true); setGuideFlash(true); setPlusOpen(false);
          return;
        }
        const detail = err instanceof Error && err.message
          ? `（${err.message.slice(0, 120)}）` : "";
        setMessages((prev) => [...prev, {
          id: nextId(), role: "agent", error: true,
          text: kind === "unknown"
            ? `双版对比没生成出来${detail}。点下方重试。`
            : answerErrorText(kind),
        }]);
      } finally { setPending(""); }
    })();
  };
  // 手机端展开全盘投影：钉住命盘不被对话滚动自动收起，并把命盘区
  // 内部滚动回顶部，让标注投影的完整盘面第一时间可见。
  const expandChartProjection = () => {
    if (chartAutoCollapseRef.current) clearTimeout(chartAutoCollapseRef.current);
    chartPinnedRef.current = true;
    pinScrollTopRef.current = scrollRef.current?.scrollTop ?? 0;
    setChartOpen(true);
    requestAnimationFrame(() => {
      if (chartWrapRef.current) chartWrapRef.current.scrollTop = 0;
    });
  };
  // 点关键点 → 盘面只标注该点涉及的宫位/因果；手机端同步展开全盘投影，
  // 该点提到某一年时，时间层同步切到该年流年，盘面标出该年流年命宫与四化
  const selectSection = (msgId: number, reasoning: Reasoning, sectionIdx: number,
    deselect = false) => {
    // 再点已展开的要点收起：盘面恢复默认标注
    if (deselect) { restoreDefaultAnnotation(); return; }
    track("keypoint_expand", { category: "answer", label: "keypoint" });
    const year = sectionYear(reasoning, sectionIdx);
    if (year) applyYearToChart(year);
    const ann = deriveAnnotations(chart, reasoning, annotationLayersFor(reasoning, year));
    setAnnotations(ann);
    setSpotAnn(null);
    setActivePattern(null);
    setTimingPick(reasoning.timing && year
      && reasoning.timing.years.some((y) => y.year === year) ? { msgId, year } : null);
    // 选中环同步移到该要点的本宫，与徽章/三方四正光网同一宫位，不再一盘两焦点
    const focus = ann.find((a) => a.section === sectionIdx + 1)?.focus;
    if (focus) setSelectedPalace(focus);
    setActiveSection(sectionIdx + 1);
    setActiveMsgId(msgId);
    setPulseKey((k) => k + 1);
    expandChartProjection();
  };
  // hover/聚焦关键点卡 → 左侧宫位同步亮起 + 飞线连接；离开恢复点击选中的标注
  const hoverSection = (msgId: number, reasoning: Reasoning, sectionIdx: number | null) => {
    if (sectionIdx === null) { setHoverAnn(null); setHoverLink(null); return; }
    // hover 不切时间层（避免盘面被划过动作反复改年），但标注按该点年份解析
    const ann = deriveAnnotations(chart, reasoning,
      annotationLayersFor(reasoning, sectionYear(reasoning, sectionIdx)))
      .find((a) => a.section === sectionIdx + 1);
    setHoverAnn(ann ?? null);
    const palace = ann?.palaces[0];
    setHoverLink(palace ? { cardKey: `${msgId}-${sectionIdx}`, palace } : null);
  };
  const showChart = () => {
    expandChartProjection();
    requestAnimationFrame(() =>
      chartWrapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  // 方案一：工具结果以卡片嵌入对话流（可展开/收起），命盘常驻左栏同步联动；
  // 同一工具已在流末尾时不重复推卡，只滚过去
  const openFeature = (tab: ToolKey) => {
    if (blockGuestReading()) return;
    track("tool_open", { category: "tool", label: tab });
    setPlusOpen(false);
    // 手机端工具卡进对话流时命盘保持星图条，不展开抢屏；桌面照旧。
    if (window.innerWidth >= 1024) setChartOpen(true);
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
      async (brain) => (await api.analyzeTopic({ ...birth, topic: "yearly", year, history, brain, schoolFocus: school })).reasoning); };
  const analyzeDecade = (d: FortuneDecade) => {
    void runTurn(`分析我${d.range[0]}–${d.range[1]}岁这步大限（${d.palace}）运势`, `「${d.palace}大限」`,
      async (brain) => (await api.analyzeTopic({
        ...birth, topic: "decadal", year: d.startYear + 4, history, brain, schoolFocus: school,
      })).reasoning); };
  // 时间轴拖动、K线点大限都走这里，selectedYear 与时间层年份同步，
  // 左栏主命盘的流年叠加、时间轴卡、K线卡同一帧更新（不再另画第二个十二宫）
  const selectYearLinked = (year: number) => {
    setSelectedYear(year);
    setLayerSel((prev) => (prev.layer === "yearly" || prev.layer === "decadal")
      ? { ...prev, year } : prev);
    // 时间轴/K线点选年份同样同步标注：流年命宫为本宫，三方四正随年更新
    const entry = timeline?.years.find((y) => y.year === year);
    if (entry && chart) {
      const decade = timeline?.decades.find(
        (d) => year >= d.startYear && year <= d.endYear) ?? null;
      const spot = buildCalendarYearSpot(chart, year, entry.stemBranch,
        chart.palaces.find((x) => x.branch === entry.stemBranch.slice(-1))?.name ?? "",
        locateMutagen(chart, entry.mutagen), decade?.palace ?? null,
        buildAnnotationLayers(chart, timeline, year, layerResult));
      setSpotAnn(spot);
      setActivePattern(null);
      setTimingPick(null);
      setActiveSection(null);
      if (spot.focus) setSelectedPalace(spot.focus);
      setPulseKey((k) => k + 1);
    }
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
    applyAnswerAnnotations(msgId, reasoning);
    setMessages((prev) => [...prev,
      { id: nextId(), role: "user", text: askText },
      { id: msgId, role: "agent", reasoning }]);
    if (soundRef.current) playAnswerSound();
  };
  // 基础能力：时间层点选 → 拉五层数据叠加盘面；解读时推入对话（三层回答）
  const fetchLayer = async (sel: LayerSelection, sch: SchoolLens, interpret: boolean,
    annotate = false) => {
    if (interpret && blockGuestReading()) return;
    const seq = ++layerFetchSeq.current;
    setLayerLoading(true);
    try {
      const r = await api.timeLayers({ ...birth, school: sch, ...sel, interpret, history });
      if (layerFetchSeq.current !== seq) return; // 已有更新的时间层请求，旧结果不盖盘面
      setLayerResult(r);
      // 点选时间层：标注同步到该层（该层命宫为本宫+四化落点+三方四正）
      if (annotate && !interpret && chart) {
        const data = r.layers[sel.layer];
        if (data) {
          const spot = buildLayerSpot(chart, r.label, r.short, r.dateLabel,
            data.palace, data.mutagen,
            buildAnnotationLayers(chart, timeline, sel.year, r));
          setSpotAnn(spot);
          setActivePattern(null);
          setTimingPick(null);
          setActiveSection(null);
          if (spot.focus) setSelectedPalace(spot.focus);
          setPulseKey((k) => k + 1);
        }
      }
      if (interpret) {
        const schoolLabel = sch === "combined" ? "三派结合"
          : `侧重${sch === "feixing" ? "飞星" : sch === "sihua" ? "四化" : "三合"}·三派同看`;
        pushReasoning(`${schoolLabel}解读${r.label}层（${r.dateLabel}）`, r.reasoning);
        // 手机端对话在命盘下方，解读生成后滚过去让用户直接看到
        if (window.innerWidth < 1024) {
          requestAnimationFrame(() =>
            scrollRef.current?.scrollIntoView({ behavior: animOn ? "smooth" : "auto", block: "start" }));
        }
      }
    } catch { /* 叠加失败保留旧层，不打断对话 */ }
    finally { if (layerFetchSeq.current === seq) setLayerLoading(false); }
  };
  // 逐年扫描条点选某一年：标注整体切到该年——三方四正以该年流年命宫
  // 为本宫随年更新，靶宫/流年四化/大限命与大限四化/生年四化入靶宫三方
  // 全部标出，时间层同步切该年流年；再点同一年恢复默认标注（回今年）
  const pickTimingYear = (msgId: number, reasoning: Reasoning, year: number) => {
    if (timingPick?.msgId === msgId && timingPick.year === year
      && spotAnn?.spotKey === `timing:${msgId}:${year}`) {
      restoreDefaultAnnotation(true);
      return;
    }
    applyYearToChart(year);
    const layers = annotationLayersFor(reasoning, year);
    const ann = deriveAnnotations(chart, reasoning, layers);
    setAnnotations(ann);
    const spot = reasoning.timing
      ? buildTimingYearSpot(chart, reasoning.timing, year, layers) : null;
    setSpotAnn(spot ? { ...spot, spotKey: `timing:${msgId}:${year}` } : null);
    setActivePattern(null);
    setTimingPick({ msgId, year });
    setActiveMsgId(msgId);
    setActiveSection(null);
    if (spot?.focus) setSelectedPalace(spot.focus);
    setPulseKey((k) => k + 1);
    expandChartProjection();
  };
  const selectLayer = (sel: LayerSelection) => {
    setLayerSel(sel);
    if (sel.layer === "yearly" || sel.layer === "decadal") setSelectedYear(sel.year);
    void fetchLayer(sel, school, false, true);
  };
  const changeSchool = (sch: SchoolLens) => {
    // 三派结合为默认：盘面三派同标；单派只作侧重加权，盘面仍三派同看。
    // 再点当前选项恢复默认标注。
    if (sch === school && spotAnn?.spotKey === `school-lens:${sch}`) {
      restoreDefaultAnnotation();
      return;
    }
    setSchool(sch);
    void fetchLayer(layerSel, sch, false);
    if (chart) {
      const focusName = sch === "feixing" ? "飞星" : sch === "sanhe" ? "三合" : sch === "sihua" ? "四化" : "";
      const ann = combinedAnnotation(chart, "命宫",
        sch === "combined"
          ? "三派结合：三合以主问宫为中心看四宫结构、星曜看宫内表现、四化看变化性质、飞星看变化路径、限年看触发，同盘综合裁决。"
          : `侧重${focusName}（裁决权重加大），另两派仍同盘标注校验：三合光网看结构、星曜看表现、四化徽标看变化性质、飞星箭头看变化路径、限年看触发。`);
      setSpotAnn({ ...ann, spotKey: `school-lens:${sch}`,
        heading: sch === "combined" ? ann.heading : `侧重${focusName} · 三派结合标注` });
      setActivePattern(null);
      setTimingPick(null);
      setActiveSection(null);
      if (ann.focus) setSelectedPalace(ann.focus);
      setPulseKey((k) => k + 1);
    }
  };
  // 工具卡点选统一入口（应期/图鉴/因果链/沙盘/择日/预警/晨报等）：
  // 涉及宫位金标 + 本宫三方四正 + 各层四化入涉及宫与三方 + 主星高亮，
  // 与要点/年份/格局同一套标注；传空宫位=收起恢复默认，再点同一项亦恢复
  const annotatePalaces = (heading: string, palaces: string[], silent = false) => {
    const valid = [...new Set(palaces)].filter((p) => chart.palaces.some((x) => x.name === p));
    if (!valid.length) { restoreDefaultAnnotation(); return; }
    const spot = buildToolSpot(chart, heading, valid, annLayers());
    if (!silent && spotAnn?.spotKey === spot.spotKey) {
      restoreDefaultAnnotation();
      return;
    }
    setSpotAnn(spot);
    setActivePattern(null);
    setTimingPick(null);
    setActiveSection(null);
    setActiveMsgId(null);
    if (spot.focus) setSelectedPalace(spot.focus);
    setPulseKey((k) => k + 1);
    // silent：逐项点亮/单步追踪时只更新标注不抢屏（手机端星图条同步
    // 高亮），用户想看全盘再点星图条或「在主盘看」
    if (silent) { if (window.innerWidth >= 1024) setChartOpen(true); }
    else showChart();
  };
  // 五期：飞星模拟器把选中宫的飞化箭头标注回主盘（自化为落宫自环标注条目）
  const annotateFlies = (heading: string, flies: FlyEdge[], silent = false) => {
    if (!flies.length) return;
    const relations: ChartRelation[] = flies.map((f) => ({
      from: f.fromPalace, to: f.toPalace,
      kind: MUTAGEN_KIND[f.mutagen] ?? "trine",
      label: `${f.fromPalace}宫干${f.stem}飞${f.star}化${f.mutagen}入${f.toPalace}（${f.kind}）`,
    }));
    const palaces = [...new Set(flies.flatMap((f) => [f.fromPalace, f.toPalace]))];
    setSpotAnn(finishSpot(chart, {
      section: 0, badge: "飞", spotKey: `flies:${heading}`,
      heading, focus: flies[0]!.fromPalace, palaces: palaces.slice(0, 6),
      stars: flies.map((f) => f.star), relations,
      marks: flies.map((f) => ({
        palace: f.toPalace, label: `飞${f.mutagen}·${f.star}`, mutagen: f.mutagen,
      })),
      detail: relations.map((r) => r.label).join("；"),
    }));
    setActivePattern(null);
    setTimingPick(null);
    setActiveSection(null);
    setActiveMsgId(null);
    setSelectedPalace(flies[0]!.fromPalace);
    setPulseKey((k) => k + 1);
    if (silent) { if (window.innerWidth >= 1024) setChartOpen(true); }
    else showChart();
  };
  // 推演舞台三联动：点星轨步/自动播放 → 该步标注直接投影左侧主盘
  // （不再另画小命盘）；点星图宫位节点/账本条目走 annotatePalaces 静默投影，
  // 点飞星条目在主盘画单条箭头。投影不抢滚动，用户想看点「在主盘看」。
  const projectStageStep = (msgId: number, plan: NonNullable<Reasoning["plan"]>,
    stepIdx: number, proj: StageProjection) => {
    const valid = (names: string[]) =>
      [...new Set(names)].filter((n) => chart.palaces.some((p) => p.name === n));
    setSpotAnn({
      section: 0, badge: `${stepIdx + 1}`, spotKey: `stage:${msgId}:${stepIdx}`,
      heading: `推演第${stepIdx + 1}步 · ${plan.steps[stepIdx]?.name ?? ""}`,
      focus: proj.focus,
      palaces: valid(proj.palaces).slice(0, 9),
      stars: [...new Set(proj.stars)].slice(0, 12),
      marks: proj.marks.filter((m) => chart.palaces.some((p) => p.name === m.palace)).slice(0, 18),
      relations: proj.relations
        .filter((r) => chart.palaces.some((p) => p.name === r.from)
          && chart.palaces.some((p) => p.name === r.to))
        .map((r) => ({ ...r, kind: r.kind as RelationKind }))
        .slice(0, 12),
      detail: proj.caption,
    });
    setActivePattern(null);
    setTimingPick(null);
    setActiveSection(null);
    setActiveMsgId(msgId);
    setSelectedPalace(proj.focus);
    setPulseKey((k) => k + 1);
    expandChartProjection();
  };
  const projectStageFly = (path: FlyingPathLike) => {
    const palace = chart.palaces.find((p) => p.name === path.fromPalace);
    annotateFlies(
      `飞星 · ${path.fromPalace}飞${path.star}化${path.mutagen}入${path.toPalace}`,
      [{
        fromPalace: path.fromPalace, toPalace: path.toPalace, star: path.star,
        mutagen: path.mutagen,
        kind: path.fromPalace === path.toPalace ? "自化"
          : path.kind === "冲照" ? "冲宫" : "化入",
        stem: palace?.stemBranch.slice(0, 1) ?? "",
        note: path.corroboration,
      }],
      true);
  };
  const openFlying = (palaceName?: string) => {
    if (palaceName) setFlyPalace(palaceName);
    openFeature("flying");
  };
  // 多流派对照·同题竞答：切派时盘面同步换该派标注视角；回「对照」恢复三派综合标注
  const applySchoolPerspective = (msgId: number, result: SchoolsResult, view: number | null) => {
    if (view === null) {
      const ann = deriveAnnotations(chart, result.reasoning, annLayers());
      setAnnotations(ann);
      setSpotAnn({
        ...combinedAnnotation(chart, result.reasoning.plan?.mainPalace ?? "命宫",
          `三派结合综合裁决：${result.synthesis.agreement}。${result.synthesis.verdict}`),
        spotKey: `schools:${msgId}:combined`,
      });
      setTimingPick(null);
      setActiveSection(null);
      setSelectedPalace(result.reasoning.plan?.mainPalace ?? "命宫");
      setActiveMsgId(msgId);
      setPulseKey((k) => k + 1);
      return;
    }
    const school = result.schools[view];
    if (!school) return;
    const ann = schoolsPerspectiveAnnotation(chart, view, school.name, school.palaces);
    setSpotAnn({ ...ann, section: 0, badge: "派", spotKey: `schools:${msgId}:${view}` });
    setActivePattern(null);
    setTimingPick(null);
    setActiveSection(null);
    setActiveMsgId(msgId);
    if (ann.palaces[0]) setSelectedPalace(ann.palaces[0]);
    setPulseKey((k) => k + 1);
    expandChartProjection();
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
  // 默认标注徽标（无点选时）：生年/大限/流年各层四化与大限命/流年命全上盘
  const defaultMarks = partner
    ? buildDefaultMarks(buildAnnotationLayers(sideChart, null, selectedYear, null)
        .filter((l) => l.label === "生年"))
    : buildDefaultMarks(annLayers());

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
            palaceScores={palaceScores}
            ledgerEntries={loadLedger()}
            onOpenLedger={() => openFeature("ledger")}
            onSelectMonth={(year, lunarMonth) =>
              selectLayer({ ...layerSel, layer: "monthly", year, lunarMonth })} />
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
      case "annual": return <AnnualReportPanel birth={birth} chart={chart}
        guest={guest} onLogin={guest ? exitGuestToLogin : undefined}
        pending={!!pending}
        onAnnotate={annotatePalaces} onPushReasoning={pushReasoning} />;
      case "archive": return <ArchivePanel currentBirth={!partner ? birth : null} loggedIn={!!user} onPickChart={pickSavedChart} />;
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
      <DepthSky animOn={animOn} soulStar={mingStar ?? chart.soulStar} />
      <LinkOverlay link={animOn ? hoverLink : null} />
      <main className="app-main relative z-10 mx-auto flex h-dvh w-full max-w-[1440px] flex-col px-4 pb-3 sm:px-6 lg:px-8">
        <header className="app-header relative flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[var(--border)] pb-2.5 pt-3.5">
          {/* 标题处是排盘人的位置：排盘人头像 + 姓名为主标题，日期/五行局等作副信息；
              未填姓名时主标题回退为日期 · 五行局（默认显示）。
              平台 logo 只留对话命理师头像处（AgentAvatar），不在这里出现。 */}
          <div className="header-identity flex min-w-0 items-center gap-2.5">
            {partner ? (
              <span className="header-avatar flex shrink-0 -space-x-2" aria-hidden="true">
                <AvatarView name={birth?.name || "甲"} spec={null} size={34} />
                <AvatarView name={partner.birth.name || "乙"} spec={null} size={34} />
              </span>
            ) : user && (!birth?.name || birth.name === user.displayName) ? (
              <span className="header-avatar shrink-0"><MyAvatar name={user.displayName} size={36} /></span>
            ) : (
              <span className="header-avatar shrink-0"><AvatarView name={birth?.name || "命"} spec={null} size={36} /></span>
            )}
            {partner ? (
              <span className="min-w-0">
                <span className="header-title block truncate font-ziwei-serif text-[19px] font-black leading-tight tracking-wide text-[var(--text)]">
                  {birth?.name || partner.birth.name
                    ? `${birth?.name || "甲方"} × ${partner.birth.name || "乙方"}`
                    : "双人合盘"}
                </span>
                <span className="header-subtitle block truncate text-[11.5px] leading-tight tracking-wide text-[var(--dim)]">
                  {birth?.name || "甲方"}{chart.palaces.find((x) => x.name === "命宫")?.majorStars.map((x) => x.name).join("、") || "无主星"}坐命 · {chart.fiveElementsClass}
                  {" × "}{partner.birth.name || "乙方"}{partner.chart.palaces.find((x) => x.name === "命宫")?.majorStars.map((x) => x.name).join("、") || "无主星"}坐命 · {partner.chart.fiveElementsClass}
                  {" · "}契合度参考分 {computeCompatibility(chart, partner.chart).overall}
                </span>
              </span>
            ) : (
              <span className="min-w-0">
                <span className="header-title block truncate font-ziwei-serif text-[19px] font-black leading-tight tracking-wide text-[var(--text)]">
                  {birth?.name || `${chart.lunarDate} · ${chart.fiveElementsClass}`}
                </span>
                <span className="header-subtitle block truncate text-[11.5px] leading-tight tracking-wide text-[var(--dim)]">
                  {birth?.name ? `${chart.lunarDate} · ${chart.fiveElementsClass} · ` : ""}
                  命宫在{chart.soulPalaceBranch} · 身宫在{chart.bodyPalaceBranch} · {chart.zodiac}／{chart.sign}
                </span>
              </span>
            )}
          </div>
          <span className="header-actions flex flex-wrap items-center justify-end gap-x-1 gap-y-1">
            {/* 桌面/平板内联控制；手机端收进下方设置菜单，顶栏只留一行 */}
            <span className="header-inline-controls flex items-center gap-x-1">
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
                className="btn-ghost flex h-8 w-8 shrink-0 items-center justify-center text-sm font-bold">
                ?
              </button>
            </span>
            <UserChip user={user}
              onClick={() => user ? setAccountOpen(true) : exitGuestToLogin()} />
            {guest && trialUsed ? (
              <button type="button" onClick={exitGuestToLogin}
                className="header-recast btn-primary rounded-full px-4 py-1.5 text-sm font-bold">
                登录 / 注册
              </button>
            ) : (
              <button type="button" onClick={reset} data-tour="cast-form"
                className="header-recast btn-ghost px-2 py-1.5 text-sm font-bold">
                重新排盘
              </button>
            )}
            <button type="button" aria-expanded={settingsOpen}
              aria-label={settingsOpen ? "收起设置菜单" : "打开设置菜单：主题、音效、动画与功能引导"}
              onClick={() => setSettingsOpen((v) => !v)}
              className="header-settings-btn btn-ghost hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-base leading-none">
              {settingsOpen ? "×" : "⋯"}
            </button>
          </span>
          {settingsOpen && (
            <div className="header-settings-menu absolute right-0 top-full z-40 mt-1.5 hidden items-center gap-1 rounded-2xl border border-[var(--gold)]/40 bg-[color-mix(in_srgb,var(--surface)_96%,transparent)] px-2 py-1.5 shadow-[0_20px_44px_-16px_rgba(0,0,0,0.85)] backdrop-blur-md"
              role="group" aria-label="设置：主题、音效、动画与功能引导">
              <ThemeSwitcher compact align="left" />
              <SoundToggle soundOn={soundOn} onChange={setSoundOn} />
              <AnimToggle animOn={animOn} onChange={(v) => { setAnimOn(v); if (!v) setEntering(false); }} />
              <button type="button" onClick={() => { setSettingsOpen(false); replayTour(); }}
                aria-label="重看功能引导" title="重看功能引导"
                className="btn-ghost flex h-8 w-8 shrink-0 items-center justify-center text-sm font-bold">
                ?
              </button>
            </div>
          )}
        </header>
        {accountPanel}

        <div className="main-split mt-4 flex min-h-0 flex-1 flex-col gap-4 max-lg:mt-2.5 max-lg:gap-2.5 lg:grid lg:grid-cols-[470px_minmax(0,1fr)] lg:gap-8 xl:grid-cols-[520px_minmax(0,1fr)]">
          <section aria-label="命盘" ref={chartWrapRef} data-tour="chart"
            className="chart-section chart-scroll min-h-0 shrink-0 overflow-y-auto pr-0.5 max-lg:max-h-[44dvh] lg:pb-4 lg:pr-2">
            {/* 命盘区：盘面 + 点宫位菜单 + 时间层横条，徽章/详解在下方滚动 */}
            <div className="pb-1">
            {/* 手机端命盘吸顶条：展开时是标题行+收起，收起时缩成缩略
                星图条（十二宫一字格，标注宫金亮、本宫描边），点条展开
                全盘投影。桌面端不渲染此条，左栏命盘原样常驻。 */}
            <button type="button" aria-expanded={chartOpen}
              aria-label={chartOpen ? "收起命盘为缩略星图条" : "展开全盘查看标注投影"}
              onClick={() => {
                if (chartOpen) {
                  if (chartAutoCollapseRef.current) clearTimeout(chartAutoCollapseRef.current);
                  chartPinnedRef.current = false; setChartOpen(false);
                }
                else expandChartProjection();
              }}
              className="w-full text-left text-sm lg:hidden">
              {chartOpen ? (
                <span className="flex w-full items-center justify-between py-1">
                  <span className="min-w-0 truncate font-ziwei-serif font-bold">
                    {partner ? `双人命盘 · ${sideLabel}盘` : "十二宫命盘"}{(spotAnn || (activeSection !== null && annotations.length > 0)) && (
                      <span className="ml-2 rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">
                        {spotAnn ? `投影中 · ${spotAnn.heading}` : `投影中 · 第 ${activeSection} 点`}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-[var(--dim)]">收起 ▲</span>
                </span>
              ) : (() => {
                const ann = spotAnn ?? annotations.find((a) => a.section === activeSection);
                const lit = new Set(ann?.palaces ?? ["命宫"]);
                const focus = ann?.focus ?? selectedPalace;
                return (
                  <span className="star-strip flex w-full items-center gap-2 rounded-2xl border border-[var(--gold)]/35 bg-[color-mix(in_srgb,var(--surface)_86%,transparent)] px-2.5 py-2 shadow-[0_16px_36px_-18px_rgba(0,0,0,0.85)] backdrop-blur-md">
                    <span className="shrink-0 leading-tight">
                      <span className="block font-ziwei-serif text-[13px] font-black tracking-[0.14em] text-[var(--gold)]">
                        {partner ? `${sideLabel}盘` : "命盘"}
                      </span>
                      <span className="block max-w-[64px] truncate text-[10px] text-[var(--dim)]">
                        {ann ? ann.heading : "默认标注"}
                      </span>
                    </span>
                    <span className="grid min-w-0 flex-1 grid-cols-12 gap-[3px]" aria-hidden="true">
                      {sideChart.palaces.map((p) => (
                        <span key={p.name}
                          className={`star-strip-cell rounded-md px-0 py-1 text-center leading-none ${lit.has(p.name)
                            ? "bg-[var(--gold)] font-black text-[var(--on-accent)]"
                            : "bg-[var(--deep)]/70 text-[var(--dim)]"} ${p.name === focus
                            ? "ring-1 ring-[var(--gold-bright)] ring-offset-1 ring-offset-[var(--bg)]" : ""}`}>
                          <span className="block text-[11px]">{p.name.slice(0, 1)}</span>
                          <span className={`mt-0.5 block text-[8px] ${lit.has(p.name) ? "opacity-75" : "opacity-60"}`}>
                            {p.branch}
                          </span>
                        </span>
                      ))}
                    </span>
                    <span className="shrink-0 font-ziwei-serif text-[12px] font-black text-[var(--gold)]">
                      展开 ▾
                    </span>
                  </span>
                );
              })()}
            </button>
            <div className={chartOpen ? "mt-2 lg:mt-0" : "hidden lg:block"}>
              <div className="mb-2 flex items-baseline justify-between gap-2 max-lg:hidden">
                <span className="font-ziwei-serif text-[16px] font-black tracking-[0.18em] text-[var(--text)] max-lg:hidden">
                  {partner ? "双人命盘" : "十二宫命盘"}{(!partner || hemingSide === "a") && yearOverlay && (
                    <span className="ml-2 font-sans text-[11px] font-normal tracking-normal text-[var(--dim)]">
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
                        {side === "a" ? `${birth?.name || "甲方"}盘` : `${partner.birth.name || "乙方"}盘`}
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
                <div className="school-row mb-2.5 flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                  <SchoolSwitch school={school} onChange={changeSchool} />
                  <button type="button" role="switch" aria-checked={heatOn}
                    aria-label="吉凶热力图开关（手机端），十二宫按吉凶强弱上色"
                    onClick={() => setHeatOn((v) => !v)}
                    className="flex shrink-0 items-center gap-1.5 text-[12px] text-[var(--dim)] lg:hidden">
                    <span aria-hidden="true"
                      className={`relative inline-block h-5 w-9 rounded-full transition-colors ${heatOn ? "bg-[var(--gold)]" : "bg-[var(--surface-2)] ring-1 ring-[var(--border)]"}`}>
                      <span className={`absolute top-0.5 h-4 w-4 rounded-full transition-all ${heatOn ? "left-[18px] bg-[var(--on-accent)]" : "left-0.5 bg-[var(--dim)]"}`} />
                    </span>
                    吉凶热力
                  </button>
                  <span className="hidden text-[11px] text-[var(--dim)] sm:inline">
                    {school === "combined" ? "三合看结构 · 星曜看表现 · 四化看变化性质 · 飞星看变化路径 · 限年看触发"
                      : school === "feixing" ? "侧重飞星变化路径，另两派同看校验"
                      : school === "sihua" ? "侧重四化能量，另两派同看校验"
                      : "侧重三合结构，另两派同看校验"}
                  </span>
                </div>
              )}
              {!partner && heatOn && <div className="mb-1.5"><HeatLegend /></div>}
              <div className="relative">
                <ChartGrid chart={sideChart} selected={selectedPalace} onSelect={flipPalace}
                  onBlankClick={blankChartClick}
                  annotations={partner && hemingSide === "b"
                    ? (spotAnn?.spotKey?.startsWith("palace:") ? [spotAnn] : [])
                    : spotAnn ? [spotAnn] : annotations}
                  activeSection={spotAnn ? 0 : activeSection} pulseKey={pulseKey}
                  defaultMarks={defaultMarks}
                  entering={entering && animOn} animOn={animOn} hoverAnn={hoverAnn}
                  flippedPalace={flippedPalace} flipKey={flipKey}
                  heatOn={!partner && heatOn} palaceScores={palaceScores}
                  yearOverlay={partner && hemingSide === "b" ? null : yearOverlay} compact
                  patternPalaces={partner ? new Set<string>() : new Set(litConditions.map((c) => c.palace))}
                  patternStars={partner ? new Set<string>() : new Set(litConditions.flatMap((c) => c.star ? [c.star] : []))} />
                {entering && animOn && (
                  <button type="button" onClick={() => setEntering(false)}
                    className="absolute right-2 top-2 z-30 rounded-full border border-[var(--gold)] bg-[var(--bg)]/85 px-3 py-1 text-xs font-bold text-[var(--gold)]">
                    跳过动画
                  </button>
                )}
              </div>

              {/* 点宫位菜单：直接解读此宫 / 飞星模拟 / 追踪因果链。
                  命盘区限高滚动时菜单在盘面下方可视区外，点宫位后
                  flipPalace 会把命盘区滚到菜单完整露出（此前点击
                  最下一排宫位看起来没反应）。 */}
              {flipped && (
                <div data-palace-menu=""
                  className="flip-in relative z-30 mt-2 flex items-center gap-1.5 overflow-x-auto rounded-full border border-[var(--gold)]/45 bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] px-2.5 py-1.5 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.75)] backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  role="group" aria-label={`${flipped.name}菜单`}>
                  <button type="button"
                    onClick={() => chartWrapRef.current
                      ?.querySelector<HTMLElement>("[data-palace-detail]")
                      ?.scrollIntoView({ behavior: animOn ? "smooth" : "auto", block: "nearest" })}
                    aria-label={`查看${flipped.name}详解`}
                    className="shrink-0 whitespace-nowrap font-ziwei-serif text-[13px] font-black text-[var(--gold)]">
                    {partner ? `${sideLabel}·` : ""}{flipped.name}详解↓
                  </button>
                  <button type="button" disabled={!!pending} onClick={() => explainPalace(flipped.name)}
                    aria-label={partner ? `结合双盘解读${sideLabel}${flipped.name}` : `解读${flipped.name}`}
                    className="btn-primary shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 font-ziwei-serif text-[13px] font-black disabled:opacity-50">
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
              <div className="mt-5 border-t border-[var(--border)] pt-4" aria-label="格局徽章">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold tracking-[0.34em] text-[var(--gold)]">格局</span>
                  {chart.patterns.length === 0 && (
                    <span className="text-[11px] text-[var(--dim)]">未命中显性格局，以三方四正与四化论</span>
                  )}
                  {chart.patterns.map((p) => {
                    const on = activePattern === p.name;
                    return (
                      <button key={p.name} type="button" aria-pressed={on}
                        aria-label={`格局徽章${p.name}，点击在盘面逐项点亮成立条件并同步标注${on ? "，再点恢复默认标注" : ""}`}
                        onClick={() => on ? restoreDefaultAnnotation() : setActivePattern(p.name)}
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
                      <button type="button" onClick={() => restoreDefaultAnnotation()}
                        aria-label="收起格局并恢复默认标注"
                        className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[12px] text-[var(--dim)]">
                        收起 · 恢复默认标注
                      </button>
                    </div>
                  </div>
                )}
              </div>

              )}

              {/* 宫位翻牌详解 */}
              {flipped && (
                <div key={`${flipped.name}-${flipKey}`} data-palace-detail=""
                  className="flip-in mt-2.5 scroll-mt-2 rounded-lg border border-[var(--gold)]/50 bg-[var(--surface)] px-3 py-2.5"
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

              <div className="mt-5 space-y-2 border-t border-[var(--border)] pt-4 text-[13px] leading-5">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  <span className="text-[11px] font-bold tracking-[0.34em] text-[var(--gold)]">{partner ? `${sideLabel}生年四化` : "生年四化"}</span>
                  {sideChart.sihua.map((s) => {
                    const key = `sihua:${s.star}${s.mutagen.replace(/^化/, "")}`;
                    const on = spotAnn?.spotKey === key;
                    return (
                      <button key={s.star + s.mutagen} type="button" aria-pressed={on}
                        aria-label={`生年${s.star}${s.mutagen}入${s.palace}，点击在盘面标注落宫与对宫照冲${on ? "，再点恢复默认标注" : ""}`}
                        onClick={() => {
                          if (on) { restoreDefaultAnnotation(); return; }
                          const spot = buildSihuaSpot(sideChart, s,
                            partner ? buildAnnotationLayers(sideChart, null, selectedYear, null) : annLayers());
                          setSpotAnn(spot);
                          setActivePattern(null);
                          setTimingPick(null);
                          setActiveSection(null);
                          setSelectedPalace(s.palace);
                          setPulseKey((k) => k + 1);
                          setChartOpen(true);
                        }}
                        className={`rounded-full border px-2.5 py-1 font-ziwei-serif text-[12px] ${on
                          ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                          : "border-[var(--border)] hover:border-[var(--gold)]"}`}>
                        {s.star}{s.mutagen} → {s.palace}
                      </button>
                    );
                  })}
                </p>
                {(() => {
                  const ann = spotAnn ?? annotations.find((a) => a.section === activeSection);
                  if (!ann) {
                    const trines = trinePalaces(sideChart, "命宫");
                    return (
                      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2"
                        aria-label="默认命盘标注说明">
                        <p className="text-[12px] leading-5">
                          <span className="font-bold text-[var(--gold)]">默认标注</span>
                          <span className="text-[var(--dim)]">
                            {" "}· 三方四正以<span className="font-bold text-[var(--gold)]">命宫</span>为本宫：
                            对宫{trines[0]} · 三合{trines[1]}、{trines[2]}
                            {partner ? ` · ${sideLabel}生年四化落宫徽标`
                              : ` · 生年/大限/${selectedYear}流年各层四化与大限命、流年命徽标`}
                          </span>
                        </p>
                        <p className="mt-0.5 text-[11px] leading-4 text-[var(--dim)]">
                          点年份、格局、宫位、时间层或回答要点，盘面同步标注该项的本宫三方四正与各层细节，连线中点带短标签、下方标注说明逐条解释；再点同一项、或点盘面空白处，恢复默认标注。
                        </p>
                      </div>
                    );
                  }
                  // 与盘面光网同一焦点口径，写明本宫，免得连线看着像画错宫
                  const trineFocus = ann.relations.find((r) => r.kind === "trine")?.from
                    ?? ann.focus ?? ann.palaces[0];
                  const trines = trineFocus ? trinePalaces(sideChart, trineFocus) : [];
                  return (
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2">
                      <p className="text-[12px] leading-5">
                        <span className="mr-1.5 inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[var(--gold)] align-middle text-[10px] font-bold text-[var(--on-accent)]">
                          {ann.badge ?? ann.section}
                        </span>
                        <span className="font-bold">{ann.heading}</span>
                        <span className="text-[var(--dim)]"> · {ann.palaces.join("、")}</span>
                        <button type="button" onClick={() => restoreDefaultAnnotation(!!timingPick
                        || /^(layer|calendar|timing):/.test(spotAnn?.spotKey ?? ""))}
                          aria-label="恢复默认命盘标注"
                          className="ml-2 rounded-full border border-[var(--gold)]/60 px-2 py-0.5 text-[11px] font-bold text-[var(--gold)]">
                          恢复默认标注
                        </button>
                      </p>
                      {ann.detail && (
                        <p className="mt-0.5 text-[11px] leading-4 text-[var(--dim)]">{ann.detail}</p>
                      )}
                      {/* 逐条解释盘面连线：样本与盘面同色同线型，三方四正合并一行 */}
                      {ann.relations.length > 0 && (
                        <ul className="mt-1 space-y-0.5" aria-label="盘面连线逐条解释">
                          {ann.relations.filter((r) => r.kind !== "trine").map((r, i) => (
                            <li key={`${i}-${r.label}`}
                              className="flex items-baseline gap-1.5 text-[11px] leading-4 text-[var(--dim)]">
                              {r.from === r.to ? (
                                <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 translate-y-px rounded-full"
                                  style={{ backgroundColor: RELATION_COLOR[r.kind] }} />
                              ) : (
                                <RelationSample kind={r.kind} />
                              )}
                              <span>
                                <span className="font-bold" style={{ color: RELATION_COLOR[r.kind] }}>
                                  {RELATION_STYLE[r.kind].name}
                                </span>
                                {" "}{r.label}
                                {r.from === r.to ? "（落宫徽标，无连线）" : ""}
                              </span>
                            </li>
                          ))}
                          {trineFocus && trines.length === 3 && (
                            <li className="flex items-baseline gap-1.5 text-[11px] leading-4 text-[var(--dim)]">
                              <RelationSample kind="trine" />
                              <span>
                                <span className="font-bold" style={{ color: RELATION_COLOR.trine }}>三方四正</span>
                                {" "}以<span className="font-bold text-[var(--gold)]">{trineFocus}</span>为本宫：
                                对宫{trines[0]} · 三合{trines[1]}、{trines[2]}，金虚线互照（无箭头）
                              </span>
                            </li>
                          )}
                        </ul>
                      )}
                      <p className="mt-1 text-[11px] leading-4 text-[var(--dim)]">
                        点盘面空白处恢复默认标注。
                      </p>
                    </div>
                  );
                })()}
              </div>

            </div>
          </section>

          {/* 右栏对话为主区：回答与工具卡都在这条流里 */}
          <section aria-label="与 Agent 对话" data-tour="chat"
            className="chat-section flex min-h-0 min-w-0 flex-1 flex-col lg:border-l lg:border-[var(--border)] lg:pl-8">
            <div ref={scrollRef} className="chat-scroll min-h-0 flex-1 space-y-7 overflow-y-auto px-0.5 py-2 lg:pr-2"
              onScroll={(e) => {
                // 手机端：滚动对话时命盘自动缩成吸顶星图条让出阅读空间；
                // 点要点展开投影后钉住，继续大幅滚动（>700px）才收回。
                if (window.innerWidth >= 1024 || !chartOpen) return;
                const top = e.currentTarget.scrollTop;
                if (chartPinnedRef.current) {
                  if (Math.abs(top - pinScrollTopRef.current) > 700) {
                    chartPinnedRef.current = false;
                    setChartOpen(false);
                  }
                } else if (top > 280) setChartOpen(false);
              }}>
              <LedgerDueReminder />
              {messages.map((m, mi) => m.tool ? (
                <ToolCard key={m.id} label={TOOL_LABELS[m.tool]}>
                  {renderTool(m.tool)}
                </ToolCard>
              ) : (
                <MessageBubble key={m.id} msg={m} pending={!!pending}
                  userName={user?.displayName ?? "客"} chartLabel={birth?.name || undefined}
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
                    ? (idx, deselect) => selectSection(m.id, m.reasoning as Reasoning, idx, deselect)
                    : undefined}
                  pickedYear={m.reasoning?.timing
                    ? (timingPick?.msgId === m.id ? timingPick.year : null)
                    : undefined}
                  onSectionHover={m.reasoning
                    ? (idx) => hoverSection(m.id, m.reasoning as Reasoning, idx)
                    : undefined}
                  onPickYear={m.reasoning
                    ? (year) => pickTimingYear(m.id, m.reasoning as Reasoning, year)
                    : undefined}
                  onProjectStageStep={(plan, stepIdx, proj) =>
                    projectStageStep(m.id, plan, stepIdx, proj)}
                  onProjectStageFly={projectStageFly}
                  onProjectPalaces={(heading, palaces) =>
                    annotatePalaces(heading, palaces, true)}
                  onRetry={m.error ? () => retryRef.current?.() : undefined} />
              ))}
              {pending && (
                <div className="flex items-start gap-2.5" aria-live="polite">
                  <AgentAvatar />
                  <div className="rounded-2xl rounded-tl-md bg-[var(--surface-2)] px-3.5 py-2.5 text-sm text-[var(--dim)]">
                    {pending} · {(pending.includes("双版对比")
                      ? ["同一问题两版并行生成中", "原模式沿实际看盘七步规划成文，大脑模式显式走完七步并权衡", "正在并排两版供你判好坏"]
                      : pending.includes("会诊")
                      ? ["正在请三位命理师入座查图谱", "三位正在立论并互相质证", "AI 正在汇总会诊共识"]
                      : pending.includes("多流派")
                      ? ["正在查三派各自的图谱依据", "正在对照天纪、飞星、三合三种视角", "AI 正在汇总三派异同成文"]
                      : partner
                        ? ["先定问题与主问宫，以该宫为中心找三方四正", "宫内组合、四宫、四化与飞星路径合看，查合盘依据", "叠大限流年后结论连依据，AI 沿七步成文"]
                        : ["先定问题与主问宫，以该宫为中心找三方四正", "宫内组合、四宫、四化与飞星路径合看，查图谱依据", "叠大限流年后结论连依据，AI 沿七步成文"])[phase]}
                    <span className="typing-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
                  </div>
                </div>
              )}
            </div>

            <div data-chart-open={chartOpen ? "true" : "false"}
              className="composer-zone border-t border-[var(--border)] px-0.5 pb-safe pt-3 max-lg:border-t-0 max-lg:pt-2 lg:pr-2">
              <p className="composer-status mb-1 hidden items-center gap-1.5 truncate text-[11px] text-[var(--dim)] sm:flex">
                <span aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ke)]" />
                {partner
                  ? "双人合盘 AI 分析已启用 · 双盘 + 合盘图谱为推理依据"
                  : "AI 综合分析已启用 · 知识图谱为推理依据"}
              </p>
              {guest && !trialUsed && (
                <p role="status" className="mb-2 truncate text-[12px] leading-5 text-[var(--dim)]">
                  <span className="mr-2 font-bold tracking-[0.2em] text-[var(--gold)]">游客体验</span>
                  一次完整解读后需注册或登录继续 · 数据不保存
                </p>
              )}
              {guest && trialUsed && (
                <div role="status"
                  className={`guest-done mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-[var(--gold)]/10 px-3 py-2.5 transition-shadow ${guideFlash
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
                <div className="composer-extra">
                  <AgeRecommendations birthDate={birth.date} pending={!!pending} onAsk={askFree} />
                </div>
              )}
              {/* 大脑模式：一行小开关 + 双版对比，不再占大块说明区 */}
              <div className="composer-extra brain-row mb-1.5 flex items-center gap-2 px-1" data-tour="brain">
                <button type="button" role="switch" aria-checked={brainOn} disabled={!!pending}
                  aria-label="大脑模式开关：开启后对话解读显式走完实际看盘七步、分步权衡、置信度与案例类比"
                  title="所有解读都先按实际看盘七步规划：定问题→定主问宫·三方四正→宫内组合·四宫合看→生年与运限四化→飞星来路去向→叠大限流年→结论连依据。口诀：三合看结构，星曜看表现，四化看变化性质，飞星看变化路径，限年看什么时候被触动。开启后另显式给出七步逐层判语+矛盾信号权衡+置信度+案例类比。"
                  onClick={() => setBrain(!brainOn)}
                  className="flex shrink-0 items-center gap-1.5 disabled:opacity-50">
                  <span aria-hidden="true"
                    className={`relative inline-block h-5 w-9 rounded-full transition-colors ${brainOn ? "bg-[var(--gold)]" : "bg-[var(--surface-2)] ring-1 ring-[var(--border)]"}`}>
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full transition-all ${brainOn ? "left-[18px] bg-[var(--on-accent)]" : "left-0.5 bg-[var(--dim)]"}`} />
                  </span>
                  <span className={`text-[13px] font-bold ${brainOn ? "text-[var(--gold)]" : ""}`}>大脑模式</span>
                </button>
                <span className="brain-desc min-w-0 flex-1 truncate text-[11px] text-[var(--dim)]">
                  {brainOn ? "开 · 实际看盘七步显式判语+权衡+置信度" : "关 · 实际看盘七步规划成文"}
                </span>
                <button type="button" disabled={!!pending} onClick={compareBrain}
                  aria-label="一键双版对比：同一问题生成原模式与大脑模式两版并排，判断哪版更好"
                  className="btn-ghost shrink-0 px-1 py-1 text-[12px] font-bold disabled:opacity-50">
                  双版对比
                </button>
              </div>
              {partner ? (
                <div className="composer-extra quick-row flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                <div className="composer-extra quick-row flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  role="group" aria-label="常用入口">
                  <button type="button" disabled={!!pending}
                    onClick={() => askFree("结合我的命盘，详细说说我今天的运势和注意事项")}
                    className="shrink-0 whitespace-nowrap rounded-full border border-[var(--gold)]/60 px-4 py-1.5 font-ziwei-serif text-[14px] font-bold text-[var(--gold-bright)] disabled:opacity-50">
                    今日运势
                  </button>
                  {TOPICS.filter((t) => t.topic === "overview" || t.topic === "yearly").map((t) => (
                    <button key={t.topic} type="button" disabled={!!pending} onClick={() => askTopic(t)}
                      className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border)] px-4 py-1.5 font-ziwei-serif text-[14px] text-[var(--dim)] transition-colors hover:border-[var(--gold)]/70 hover:text-[var(--gold-bright)] disabled:opacity-50">
                      {t.label}
                    </button>
                  ))}
                  <button type="button" disabled={!!pending} onClick={() => askConsult()}
                    aria-label="命理师会诊，天纪传人、飞星高手、三合派老师傅围桌会诊同一问题，逐轮质证引用图谱原文"
                    className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border)] px-4 py-1.5 font-ziwei-serif text-[14px] text-[var(--dim)] transition-colors hover:border-[var(--gold)]/70 hover:text-[var(--gold-bright)] disabled:opacity-50">
                    命理师会诊
                  </button>
                  <button type="button" onClick={enterLinked}
                    aria-label="时间轴与人生K线联动卡片进对话流，拖年份看流年四化叠加左栏主命盘"
                    className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border)] px-4 py-1.5 font-ziwei-serif text-[14px] text-[var(--dim)] transition-colors hover:border-[var(--gold)]/70 hover:text-[var(--gold-bright)]">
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
                      { label: "命理档案馆", hint: "命盘档案馆，多盘保存续聊、解读归档、账本分组", run: () => openFeature("archive") },
                    ] },
                  ] : [
                    { group: "解读", tools: TOPICS
                      .filter((t) => !["overview", "yearly"].includes(t.topic))
                      .map((t) => ({ label: t.label === "感情" ? "感情婚姻" : t.label === "健康" ? "健康提醒" : t.label === "大限" ? "大限运势" : t.label,
                        hint: `${t.label}，在对话里解读`, run: () => askTopic(t) })) },
                    { group: "运势", tools: [
                      { label: "应期日历+时间轴", hint: "应期日历：大限流年流月、关键应期标记、账本挂轴，卡片进对话流与左栏主盘同屏", run: () => openFeature("fortune") },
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
                      { label: "2027 年度运势报告", hint: "2027 年度运势报告，全年总览、四象限、关键应期月与竖版长图海报，卡片进对话流", run: () => openFeature("annual") },
                    ] },
                    { group: "留存", tools: [
                      { label: "预测账本", hint: "预测账本，记录断语、置信度、到期回访与命中率，本地保存", run: () => openFeature("ledger") },
                      { label: "命理档案馆", hint: "命盘档案馆，多盘保存续聊、解读归档、账本分组", run: () => openFeature("archive") },
                      { label: "情绪-运势日记", hint: "情绪运势日记，每日记录心情与流日运势对照，月度回顾相关性，本地保存，卡片进对话流", run: () => openFeature("mood") },
                    ] },
                    { group: "研习", tools: [
                      ...(MENTOR_ENTRY_ENABLED ? [{ label: "师承模式", hint: "师承模式，进入独立教学空间：案例库、基础八集进阶四讲专题六讲课程、命盘实例对照、测验与进度", run: () => enterMentor() }] : []),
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
                    也可以直接打字触发，如「一事一断：今年换工作」「情绪日记」「人生分叉」「流年放映厅」「2027年度运势报告」。
                  </p>
                </div>
              )}
              {/* 手机端输入悬浮胶囊：「+」与输入框收进一条浮起的胶囊，
                  毛玻璃+金边+落地影，贴安全区上方；桌面端保持原排版。 */}
              <div className="composer-capsule mt-3 flex items-start gap-2.5 max-lg:mt-2 max-lg:items-center max-lg:gap-1.5 max-lg:rounded-[30px] max-lg:border max-lg:border-[var(--gold)]/35 max-lg:bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] max-lg:p-1.5 max-lg:shadow-[0_20px_44px_-18px_rgba(0,0,0,0.85)] max-lg:backdrop-blur-md">
                <button type="button" aria-expanded={plusOpen} data-tour="tools"
                  aria-label={plusOpen ? "收起工具菜单" : "打开工具菜单：解读、运势、推演、决策、实战、留存、研习分组工具"}
                  onClick={() => setPlusOpen((v) => !v)}
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border text-xl font-light leading-none transition-colors max-lg:h-11 max-lg:w-11 max-lg:border-transparent ${plusOpen
                    ? "border-[var(--gold)] bg-[var(--gold)] text-[var(--on-accent)]"
                    : "border-[var(--border)] text-[var(--gold)] hover:border-[var(--gold)]/70"}`}>
                  {plusOpen ? "×" : "+"}
                </button>
                <div className="min-w-0 flex-1">
                  <AskForm pending={!!pending} onAsk={askFree} partner={!!partner} />
                </div>
              </div>
              <p className="composer-disclaimer mt-2 hidden text-[11px] leading-4 text-[var(--dim)] sm:block">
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
  "input-numeral w-full rounded-xl border border-[var(--border)] bg-[var(--deep)] px-2 py-3 text-center text-[26px] leading-none outline-none transition-colors placeholder:text-[var(--dim)]/40 focus:border-[var(--gold)]/80";
const segmentLabelCls = "mb-1.5 block text-center text-[11px] font-bold tracking-[0.3em] text-[var(--dim)]";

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
          className="btn-ghost shrink-0 px-1 py-1.5 text-xs font-bold">
          {open ? "收起选择器 ▲" : "点选年月日 ▼"}
        </button>
      </div>

      {open && (
        <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/80 p-3.5">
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
            className="h-[52px] w-full rounded-xl border border-[var(--border)] bg-[var(--deep)] text-sm font-bold text-[var(--gold)] transition-colors hover:border-[var(--gold)]/70">
            {open ? "收起 ▲" : "点选时间 ▼"}
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/80 p-3.5">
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

const EXAMPLE_B: Required<Omit<Birth, "name">> = { date: "1990-05-20", time: "09:30", gender: "female", city: "北京" };

function BirthEntry({ onCast, onEnterMentor, annualIntent, onAnnualIntent,
  animOn, onAnimChange, soundOn, onSoundChange,
  user, notice, onOpenAccount, onBackToLogin, onReplayTour, savedCharts }: {
  onCast: (b: Birth, c: Chart, p?: { birth: Birth; chart: Chart }) => void;
  /** 2027 年度运势报告入口意图：选中后排盘完成直接生成报告 */
  annualIntent: boolean; onAnnualIntent: (v: boolean) => void;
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
  const [ownerLabel, setOwnerLabel] = useState(""); // 排盘人姓名（可选，标题展示）
  const [error, setError] = useState("");
  const [casting, setCasting] = useState(false);

  const resetFields = () => {
    setDate(""); setDateIssueText("请先选择出生日期（公历）。");
    setTime(""); setTimeIssueText("请填写出生时间；不确定就切到「只知时辰」。");
    setGender(""); setCity(""); setOwnerLabel(""); setError("");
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
    void cast({ date, time: t, gender, city: city || undefined, name: ownerLabel.trim() || undefined });
  };

  const inputCls = "mt-2.5 w-full rounded-xl border border-[var(--border)] bg-[var(--deep)] px-3.5 py-3 text-[15px] outline-none transition-colors focus:border-[var(--gold)]/80";
  return (
    <div data-anim={animOn ? "on" : "off"} className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <DepthSky animOn={animOn} />
      <main className="entry-main relative z-10 mx-auto flex min-h-dvh-safe w-full max-w-[560px] flex-col px-6 py-6 pb-safe sm:justify-center sm:py-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <UserChip user={user} onClick={user ? onOpenAccount : onBackToLogin} />
          <span className="flex flex-wrap items-center justify-end gap-2">
          <ThemeSwitcher compact />
          <button type="button" onClick={onReplayTour} aria-label="重看功能引导"
            className="btn-ghost px-1.5 py-1.5 text-[13px]">
            功能引导
          </button>
          {user ? (
            <button type="button" onClick={onOpenAccount}
              className="btn-ghost px-1.5 py-1.5 text-sm">
              账号管理{user.role === "admin" ? " · 用户管理" : ""}
            </button>
          ) : (
            <button type="button" onClick={onBackToLogin}
              className="btn-primary rounded-full px-4 py-1.5 text-sm font-bold">
              登录 / 注册
            </button>
          )}
          </span>
        </div>
        {notice && (
          <p role="status" className="mb-5 text-center text-sm leading-6 text-[var(--ke-bright)]">
            {notice}
          </p>
        )}
        {!user && (
          <p className="mb-6 text-center text-[12px] leading-5 text-[var(--dim)]">
            <span className="mr-2 font-bold tracking-[0.2em] text-[var(--gold)]">游客体验</span>
            可排盘并完成一次完整解读，数据不保存
          </p>
        )}
        <div className="text-center">
          <p className="eyebrow">观 星 阁 · 紫 微 斗 数</p>
          <div className="mb-5 mt-6 flex justify-center">
            <span aria-hidden="true" className="seal h-12 w-16 text-[22px] leading-none" style={{ borderRadius: 10 }}>
              紫微
            </span>
          </div>
          <h1 className="font-ziwei-serif text-[32px] font-black leading-[1.35] tracking-wide sm:text-[36px]">
            {mode === "dual"
              ? (first ? "再输入乙方的生日" : "双人合盘，先输入甲方生日")
              : user ? `${user.displayName}，先排一张属于你的命盘` : "先排一张属于你的命盘"}
          </h1>
          <p className="mx-auto mt-4 max-w-[440px] text-[14px] leading-7 text-[var(--dim)]">
            {mode === "dual"
              ? "两人各排一张盘，看夫妻宫互照、四化互入与契合度，再对着双盘和 Agent 对话分析。"
              : themeDef(theme).copy.entryIntro}
          </p>
          {mode === "single" && (
            <button type="button" aria-pressed={annualIntent}
              aria-label="2027 年度运势报告：排一次盘，看全年事业财运感情应期，填完生日排盘后直接生成报告"
              onClick={() => onAnnualIntent(!annualIntent)}
              className={`mt-7 block w-full rounded-2xl border px-4 py-3.5 text-left transition-colors ${annualIntent
                ? "border-[var(--gold)] bg-[var(--gold)]/12"
                : "border-[var(--gold)]/45 bg-[linear-gradient(165deg,var(--surface),var(--deep))] hover:border-[var(--gold)]"}`}>
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-ziwei-serif text-[17px] font-black tracking-wide text-[var(--gold-bright)]">
                  2027 年度运势报告
                </span>
                <span className="shrink-0 rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">
                  {annualIntent ? "已选中 · 排盘后生成" : "点选开启"}
                </span>
              </span>
              <span className="mt-1 block text-[12px] leading-5 text-[var(--dim)]">
                排一次盘，看全年事业、财运、感情、健康四象限与关键应期月，还能生成竖版长图海报分享（已隐藏出生信息）。
              </span>
            </button>
          )}
          <div className="mt-8 flex items-center justify-center gap-7 border-b border-[var(--border)]" role="group" aria-label={MENTOR_ENTRY_ENABLED ? "选择模式：单人排盘、双人合盘或师承模式" : "选择模式：单人排盘或双人合盘"}>
            {([["single", "单人排盘"], ["dual", "双人合盘"]] as const).map(([m, label]) => (
              <button key={m} type="button" aria-pressed={mode === m}
                onClick={() => { setMode(m); setFirst(null); resetFields(); }}
                className={`relative pb-3 font-ziwei-serif text-[16px] font-bold tracking-[0.14em] transition-colors ${mode === m
                  ? "text-[var(--gold-bright)] after:absolute after:inset-x-0 after:-bottom-px after:h-[2px] after:bg-[var(--gold)]"
                  : "text-[var(--dim)] hover:text-[var(--text)]"}`}>
                {label}
              </button>
            ))}
            {MENTOR_ENTRY_ENABLED && (
              <button type="button" onClick={onEnterMentor}
                aria-label="师承模式，进入独立教学空间：案例库、基础进阶专题课程、实例对照、测验与进度，无需先排盘"
                className="relative pb-3 font-ziwei-serif text-[16px] font-bold tracking-[0.14em] text-[var(--dim)] transition-colors hover:text-[var(--gold-bright)]">
                师承模式
              </button>
            )}
          </div>
        </div>

        {mode === "single" && savedCharts}
        {showCalibrate && date && gender && (
          <CalibrateFlow date={date} gender={gender} city={city || undefined}
            startHourIndex={calStart} endHourIndex={calEnd}
            onCast={(b, c) => onCast({ ...b, name: ownerLabel.trim() || undefined }, c)}
            onBack={() => setShowCalibrate(false)} />
        )}
        <form key={`${mode}-${first ? "b" : "a"}`} onSubmit={submit} data-tour="cast-form"
          className={`mt-8 ${showCalibrate ? "hidden" : ""}`}>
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
          <div className="mb-7">
            <label htmlFor="chart-owner" className="text-[11px] font-bold tracking-[0.34em] text-[var(--gold)]">
              {mode === "dual" ? (first ? "乙方姓名" : "甲方姓名") : "姓名"}
              <span className="ml-2 font-normal tracking-normal text-[var(--dim)]">可选 · 显示在命盘标题处</span>
            </label>
            {/* 姓名只在本机标题展示、不进请求；借同为 12 字上限的字段限长，必填关掉（可选填） */}
            <input id="chart-owner" type="text" value={ownerLabel}
              {...FIELDS.familyTree.members.name} required={false}
              aria-label={mode === "dual" ? (first ? "乙方姓名（可选）" : "甲方姓名（可选）") : "排盘人姓名（可选）"}
              placeholder={mode === "dual" ? "如：李四，不填显示乙方" : "如：张三，不填则只显示日期与五行局"}
              onChange={(e) => setOwnerLabel(e.target.value)} className={inputCls} />
          </div>
          <span className="text-[11px] font-bold tracking-[0.34em] text-[var(--gold)]">出生日期 · 公历</span>
          <BirthDatePicker onChange={(d, issue) => {
            setDate(d); setDateIssueText(issue);
            if (d) setError("");
          }} />

          <div className="mt-7 flex flex-col items-start gap-2 border-t border-[var(--border)] pt-6 sm:flex-row sm:items-center sm:justify-between">
            <span className="shrink-0 text-[11px] font-bold tracking-[0.34em] text-[var(--gold)]">出生时间</span>
            <div className="flex flex-wrap items-center gap-x-4 text-[13px]" role="group" aria-label="时间输入方式">
              {([["exact", "精确时间"], ["shichen", "只知时辰"],
                ...(mode === "single" ? [["calibrate", "时辰不确定？定盘校正"]] as const : []),
              ] as const).map(([mode, label]) => (
                <button key={mode} type="button" aria-pressed={timeMode === mode} onClick={() => setTimeMode(mode)}
                  className={`relative py-1 font-ziwei-serif font-bold transition-colors ${timeMode === mode ? "text-[var(--gold-bright)] after:absolute after:inset-x-0 after:-bottom-0.5 after:h-[2px] after:bg-[var(--gold)]" : "text-[var(--dim)] hover:text-[var(--text)]"}`}>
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

          <div className="mt-7 grid grid-cols-2 gap-4 border-t border-[var(--border)] pt-6">
            <div>
              <span className="text-[11px] font-bold tracking-[0.34em] text-[var(--gold)]">性别</span>
              <div className="mt-2.5 grid grid-cols-2 gap-2" role="group" aria-label="性别">
                {(["male", "female"] as const).map((g) => (
                  <button key={g} type="button" aria-pressed={gender === g} onClick={() => setGender(g)}
                    className={`rounded-xl border py-3 font-ziwei-serif text-[17px] transition-colors ${gender === g
                      ? "border-[var(--gold)] bg-[var(--gold)] font-black text-[var(--on-accent)] shadow-[0_12px_28px_-14px_color-mix(in_srgb,var(--gold)_85%,transparent)]"
                      : "border-[var(--border)] bg-[var(--deep)] text-[var(--dim)] hover:border-[var(--gold)]/60 hover:text-[var(--text)]"}`}>{g === "male" ? "男" : "女"}</button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="birth-city" className="text-[11px] font-bold tracking-[0.34em] text-[var(--gold)]">出生城市</label>
              <select id="birth-city" aria-label="出生城市" className={inputCls}
                value={city} onChange={(e) => setCity(e.target.value)}>
                <option value="">不指定</option>
                {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          {error && <p role="alert" className="mt-3 text-sm text-[var(--vermillion)]">{error}</p>}
          <button type="submit" disabled={casting}
            className="btn-primary mt-9 w-full rounded-2xl px-4 py-4 font-ziwei-serif text-[18px] font-black tracking-[0.34em] disabled:opacity-60">
            {casting ? "排盘中…安星布宫"
              : mode === "dual" ? (first ? "生成双盘，开始合盘" : "下一步：输入乙方生日")
              : timeMode === "calibrate" ? "开始定盘校正（逐轮提问）"
              : annualIntent ? "排盘并生成 2027 年度运势报告"
              : "开始排盘"}
          </button>
          {mode === "single" ? (
            <button type="button" disabled={casting} onClick={() => void cast(EXAMPLE)}
              className="btn-ghost mt-3 w-full px-4 py-2 text-[13px] underline decoration-[var(--gold)]/40 underline-offset-4 disabled:opacity-60">
              先用示例盘体验（1985-07-04 上海 男）
            </button>
          ) : (
            <button type="button" disabled={casting} onClick={() => void castExampleDual()}
              className="btn-ghost mt-3 w-full px-4 py-2 text-[13px] underline decoration-[var(--gold)]/40 underline-offset-4 disabled:opacity-60">
              先用示例双人体验合盘（甲方上海男 × 乙方北京女）
            </button>
          )}
          <p className="mt-6 text-center text-[11px] leading-5 text-[var(--dim)]/85">
            出生信息只用于本次排盘计算，默认不保存；登录后可主动保存命盘到自己账号。
          </p>
          <p className="mt-2 flex items-center justify-center gap-4">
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

function ChartGrid({ chart, selected, onSelect, onBlankClick, annotations, activeSection, pulseKey,
  entering, animOn, hoverAnn, flippedPalace, flipKey, patternPalaces, patternStars,
  heatOn, palaceScores, yearOverlay, compact, defaultMarks }: {
  chart: Chart; selected: string; onSelect: (name: string) => void;
  /** 点盘面空白处（非宫位格）恢复默认标注 */
  onBlankClick?: () => void;
  annotations: ChartAnnotation[]; activeSection: number | null; pulseKey: number;
  entering: boolean; animOn: boolean; hoverAnn: ChartAnnotation | null;
  flippedPalace: string | null; flipKey: number;
  patternPalaces: Set<string>; patternStars: Set<string>;
  heatOn: boolean; palaceScores: Map<string, PalaceScore>;
  yearOverlay: YearOverlay | null;
  /** 三联动舞台手机端吸顶时压缩盘面：藏大限年龄行与重排宫名，给时间轴/K线留出同屏空间 */
  compact?: boolean;
  /** 无点选时的默认标注徽标（生年/大限/流年各层四化与各层命宫） */
  defaultMarks?: ChartMark[];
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
      if (box.offsetWidth === 0) return;
      const next: Record<string, { x: number; y: number; w: number; h: number }> = {};
      palaceRefs.current.forEach((el, name) => {
        // 沿 offsetParent 链累加到舞台的未变换布局坐标：
        // 舞台 3D 倾斜后 getBoundingClientRect 是投影值，
        // 光流/徽标与宫位同在舞台内，必须用布局坐标才对齐。
        let x = el.offsetWidth / 2, y = el.offsetHeight / 2;
        let node: HTMLElement | null = el;
        while (node && node !== box) {
          x += node.offsetLeft; y += node.offsetTop;
          node = node.offsetParent as HTMLElement | null;
        }
        next[name] = { x, y, w: el.offsetWidth, h: el.offsetHeight };
      });
      setCenters(next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [chart]);

  // ③ 仪式时序：星尘汇聚 0–0.95s → 命盘凝聚 0.18–1.33s →
  // 宫位格 0.3s 起依次浮现 → 星曜 0.7s 起逐颗飞入落宫 →
  // 四化光束 1.7s 起逐道射入（见 sihuaFlights），全程约 3.4s。
  const starDelay = new Map<string, number>();
  {
    let order = 0;
    for (const branch of GRID_BRANCHES) {
      const p = byBranch.get(branch);
      if (!p) continue;
      for (const s of [...p.majorStars, ...p.minorStars])
        starDelay.set(`${p.name}|${s.name}`, 700 + order++ * 32);
    }
  }
  // 星尘汇聚粒子：确定性伪随机分布（同盘每次一致），自盘面四周向盘心收束
  const ritualParticles = entering ? Array.from({ length: 72 }, (_, i) => {
    const seed = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const frac = seed - Math.floor(seed);
    const seed2 = Math.sin(i * 269.5 + 183.3) * 28001.8384;
    const frac2 = seed2 - Math.floor(seed2);
    const angle = frac * Math.PI * 2;
    const radius = 130 + frac2 * 240;
    return {
      dx: Math.cos(angle) * radius,
      dy: Math.sin(angle) * radius * 0.82,
      size: 2 + frac2 * 3.2,
      delay: frac * 0.22,
    };
  }) : [];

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

  // 三方四正光网焦点：有标注时以该要点的本宫为准（点/划过要点即跟随，
  // 如点「大限田宅巨门旺」光网须移到田宅宫：对宫子女、三合疾厄与兄弟）；
  // 无标注时才以点选的宫位为准。旧逻辑只认 selected，点要点不更新它，
  // 光网便停在命宫，与徽章标注的宫位对不上。
  const annFocus = activeAnn?.relations.find((r) => r.kind === "trine")?.from
    ?? activeAnn?.focus ?? activeAnn?.palaces[0];
  const trineFocus = annFocus && chart.palaces.some((p) => p.name === annFocus)
    ? annFocus : selected;
  const trineNames = trinePalaces(chart, trineFocus); // [对宫, 三合, 三合]
  const triPoints = [trineFocus, trineNames[1], trineNames[2]]
    .map((n) => (n ? centers[n] : undefined))
    .filter((c): c is { x: number; y: number; w: number; h: number } => !!c);
  const oppCenter = trineNames[0] ? centers[trineNames[0]] : undefined;
  const focusCenter = centers[trineFocus];
  const showTrineNet = !entering && triPoints.length === 3;
  // 实际画出的因果线：三方四正关系由光网（三角形+对宫线）统一呈现，
  // 不再逐条叠画同色虚线箭头（旧版线多且分不清即此病）；落宫自环只进清单不画线
  const drawnRelations = (activeAnn?.relations ?? [])
    .filter((r) => r.kind !== "trine" && r.from !== r.to);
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
      begin: 1.7 + i * 0.26, target,
    };
  }).filter((f): f is NonNullable<typeof f> => !!f) : [];

  // 命盘3D：指针在盘上移动时舞台微倾（透视），离开回正；触摸不倾斜防误触
  const tilt = (e: ReactPointerEvent<HTMLDivElement>) => {
    const stage = containerRef.current;
    if (!stage || !animOn || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    stage.style.setProperty("--tilt-y", `${(nx * 4.5).toFixed(2)}deg`);
    stage.style.setProperty("--tilt-x", `${(-ny * 3).toFixed(2)}deg`);
    e.currentTarget.style.setProperty("--tilt-y", `${(nx * 4.5).toFixed(2)}deg`);
    stage.classList.add("is-tilting");
  };
  const untilt = () => {
    const stage = containerRef.current;
    if (!stage) return;
    stage.style.removeProperty("--tilt-y");
    stage.style.removeProperty("--tilt-x");
    stage.classList.remove("is-tilting");
  };
  return (
    <div className="chart-3d-wrap mb-4" onPointerMove={tilt} onPointerLeave={untilt}
      onClick={(e) => {
        // 点盘面空白处恢复默认标注；点宫位格/按钮不触发
        if (!onBlankClick) return;
        if ((e.target as HTMLElement).closest("button, a, input, select, textarea")) return;
        onBlankClick();
      }}>
    <div ref={containerRef} className="chart-3d-stage">
    {/* ③ 星尘汇聚：粒子自四周向盘心收束，随后盘心光晕爆发 */}
    {ritualParticles.length > 0 && (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
        {ritualParticles.map((pt, i) => (
          <span key={i} className="ritual-particle"
            style={{
              width: pt.size, height: pt.size,
              marginLeft: -pt.size / 2, marginTop: -pt.size / 2,
              animationDelay: `${pt.delay}s`,
              ["--dx" as string]: `${pt.dx}px`,
              ["--dy" as string]: `${pt.dy}px`,
            }} />
        ))}
        <span className="ritual-core-burst" />
      </div>
    )}
    <div className={`chart-grid grid grid-cols-4 gap-1.5 ${entering ? "chart-condense" : ""}`} role="grid"
      data-trine-focus={trineFocus} data-trine-palaces={trineNames.join("、")}
      data-active-annotation={activeAnn?.heading ?? "默认标注"}
      data-spot-key={activeAnn?.spotKey ?? ""}
      aria-label={`十二宫命盘盘面，三方四正以${trineFocus}为本宫，对宫${trineNames[0] ?? ""}，三合${trineNames[1] ?? ""}与${trineNames[2] ?? ""}`}>
      <div className={`chart-center chart-center-3d relative col-span-2 col-start-2 row-span-2 row-start-2 flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-[var(--border)] p-3 text-center bg-[var(--surface-2)] ${entering ? "cell-in" : ""}`}
        style={entering ? { animationDelay: "300ms" } : undefined}>
        <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[150%] aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--text)]/8" />
        <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[108%] aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[var(--text)]/12" />
        <p className="center-date relative font-ziwei-serif text-[15px] font-bold tracking-[0.12em] leading-6 sm:text-base">{chart.lunarDate}</p>
        <p className="center-ganzhi relative mt-0.5 text-[11px] tracking-[0.3em] leading-4 text-[var(--dim)]">{chart.chineseDate}</p>
        <p className="center-ju font-ziwei-serif relative mt-2 text-[30px] font-black leading-none tracking-[0.22em] text-[var(--gold-bright)] [text-shadow:0_0_26px_color-mix(in_srgb,var(--gold)_55%,transparent)] sm:text-[34px]">{chart.fiveElementsClass}</p>
        <p className="center-masters relative mt-2.5 text-[12px] leading-5 text-[var(--dim)]">
          命主 <span className="font-ziwei-serif font-bold text-[var(--text)]">{chart.soulStar}</span>
          <span aria-hidden="true" className="mx-1.5 text-[var(--dim)]">·</span>
          身主 <span className="font-ziwei-serif font-bold text-[var(--text)]">{chart.bodyStar}</span>
        </p>
        <p className="center-solar relative text-[10px] tracking-wide leading-4 text-[var(--dim)]/80">
          {chart.trueSolar.hourName} · 真太阳时 {chart.trueSolar.offsetMinutes > 0 ? "+" : ""}{chart.trueSolar.offsetMinutes} 分钟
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
        // 标注徽标：回答提到的各层信号（限忌·贪狼/大限命等）一律标到宫位上；
        // 与当前层叠加徽标同名时不重复打，只给叠加徽标加金环强调
        const annMarks = activeAnn
          ? activeAnn.marks?.filter((m) => m.palace === p.name) ?? []
          : (defaultMarks ?? []).filter((m) => m.palace === p.name);
        const overlayLabels = new Set(yearBadges.map(
          (b) => `${yearOverlay?.short ?? "年"}${b.mutagen}·${b.star}`));
        const extraMarks = annMarks.filter((m) => !overlayLabels.has(m.label));
        const isYearlyMing = yearOverlay?.yearlyMingPalace === p.name;
        const isDecadePalace = yearOverlay?.decadePalace === p.name;
        const layerPalaceName = yearOverlay?.rearranged?.[p.name];
        const starCls = (_name: string) =>
          entering ? "star-drop" : "";
        const starStyle = (name: string) =>
          entering ? { animationDelay: `${starDelay.get(`${p.name}|${name}`) ?? 700}ms` } : undefined;
        return (
          <button key={`${branch}-${isActivePalace ? pulseKey : 0}`} type="button"
            ref={(el) => { if (el) palaceRefs.current.set(p.name, el); }}
            data-palace={p.name}
            onClick={() => onSelect(p.name)} aria-pressed={isSelected}
            aria-label={`${p.name} ${p.stemBranch}${heatOn && heat ? `，吉凶热力${heat.score}分${heat.level}` : ""}${yearOverlay && yearBadges.length ? `，${yearOverlay.year}年流年${yearBadges.map((b) => `${b.star}化${b.mutagen}`).join("、")}落此宫` : ""}${isYearlyMing ? `，${yearOverlay?.year}年流年命宫` : ""}${isDecadePalace ? "，所处大限宫" : ""}${isActivePalace && activeAnn
              ? `，当前关键点「${activeAnn.heading}」标注此宫` : ""}${annMarks.length
              ? `，标注${annMarks.map((m) => m.label).join("、")}` : ""}，点击翻牌看详解`}
            style={{
              ...(entering ? { animationDelay: `${300 + cellIdx * 50}ms` } : {}),
              ...(heatOn && heat && !isActivePalace && !isPatternPalace
                ? { backgroundColor: heatTint(heat.score) } : {}),
            }}
            className={`palace-cell palace-3d heat-fade relative min-h-[124px] ${isActivePalace || isSelected || isYearlyMing || isPatternPalace ? "palace-raised" : ""} ${compact ? "max-lg:min-h-[96px]" : ""} rounded-xl border p-2 text-left align-top transition-shadow sm:p-2.5 ${entering ? "cell-in" : ""} ${flippedPalace === p.name && flipKey > 0 ? "palace-flip" : ""} ${isActivePalace
              ? "palace-active border-[var(--gold)] bg-[color-mix(in_srgb,var(--gold)_18%,var(--surface))] ring-2 ring-[var(--gold)]"
              : isPatternPalace
                ? "border-[var(--gold)] bg-[color-mix(in_srgb,var(--gold)_13%,var(--surface))] ring-1 ring-[var(--gold)]"
                : isYearlyMing
                  ? "border-[var(--gold)] bg-[color-mix(in_srgb,var(--gold)_13%,var(--surface))] ring-1 ring-[var(--gold)]"
                  : isSelected
                  ? "border-[var(--gold)] bg-[color-mix(in_srgb,var(--gold)_10%,var(--surface))] ring-1 ring-[var(--gold)]/70"
                  : p.name === "命宫"
                    ? "border-[var(--gold)]/55 bg-[var(--surface)] hover:border-[var(--gold)]"
                    : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text)]/35"}`}>
            <span className="flex items-baseline justify-between">
              <span className={`palace-name font-ziwei-serif whitespace-nowrap text-[13px] font-black tracking-[0.08em] ${p.name === "命宫" ? "text-[var(--gold-bright)]" : "text-[var(--text)]/90"}`}>
                {p.name}{p.isBodyPalace ? <span className="seal ml-1 align-middle text-[9px]" style={{ width: 15, height: 15, borderRadius: 4 }}>身</span> : null}
              </span>
              <span className="flex items-center gap-1">
                {heatOn && heat && (
                  <span className={`rounded-full px-1 text-[9px] font-bold leading-3.5 ${heatChip(heat.score)}`}>
                    {heat.score}
                  </span>
                )}
                <span className="palace-branch text-[10px] tracking-wider text-[var(--dim)]/85">{p.stemBranch}</span>
              </span>
            </span>
            <span className="palace-major mt-1.5 block leading-snug">
              {p.majorStars.map((s) => (
                <span key={s.name} className={`mr-1 inline-block ${starCls(s.name)}`} style={starStyle(s.name)}>
                  <span className={`palace-major-name font-ziwei-serif text-[15px] font-black tracking-wide sm:text-[16px] ${highlightedStars.has(s.name) || patternStars.has(s.name)
                    ? "rounded bg-[var(--gold)] px-0.5 text-[var(--on-accent)]" : ""}`}>{s.name}</span>
                  {s.brightness && <span className="align-super text-[9px] text-[var(--dim)]">{s.brightness}</span>}
                  {s.mutagen && (
                    <span className={`ml-0.5 rounded px-0.5 text-[9px] font-bold ${MUTAGEN_STYLE[s.mutagen] ?? ""}`}>{s.mutagen}</span>
                  )}
                </span>
              ))}
              {p.majorStars.length === 0 && <span className="palace-nomajor font-ziwei-serif text-[12px] tracking-[0.2em] text-[var(--dim)]/75">无主星</span>}
            </span>
            <span className="palace-minor mt-1 block text-[11px] leading-[1.55] text-[var(--dim)]">
              {p.minorStars.map((s) => (
                <span key={s.name} className={`mr-1 inline-block ${starCls(s.name)} ${highlightedStars.has(s.name) || patternStars.has(s.name)
                  ? "rounded bg-[var(--gold)] px-0.5 font-bold text-[var(--on-accent)]" : ""}`}
                  style={starStyle(s.name)}>
                  {s.name}{s.mutagen ? `化${s.mutagen}` : ""}
                </span>
              ))}
            </span>
            {p.decadal && (
              <span className={`palace-decadal mt-1 text-[9px] tracking-wider text-[var(--dim)]/75 ${compact ? "hidden lg:block" : "block"}`}>大限 {p.decadal.range[0]}–{p.decadal.range[1]}岁</span>
            )}
            {((yearOverlay && (yearBadges.length > 0 || isYearlyMing || isDecadePalace || layerPalaceName))
              || extraMarks.length > 0) && (
              <span className="palace-badges mt-1 flex flex-wrap gap-0.5">
                {yearOverlay && layerPalaceName && (
                  <span className={`rounded bg-[var(--surface-2)] px-1 text-[9px] leading-3.5 text-[var(--dim)] ${compact ? "hidden lg:inline-block" : ""}`}>
                    {yearOverlay.label ?? "流年"}·{layerPalaceName.replace("宫", "")}
                  </span>
                )}
                {yearOverlay && isYearlyMing && (
                  <span className="rounded bg-[var(--gold)] px-1 text-[9px] font-bold leading-3.5 text-[var(--on-accent)]"
                    data-yearly-ming={`${yearOverlay.year}${yearOverlay.label ?? "流年"}命`}>
                    {/* 流年命徽标带年份：答案说哪一年，盘面就明示哪一年流年命 */}
                    {(!yearOverlay.label || yearOverlay.label === "流年")
                      ? `${yearOverlay.year}流年命`
                      : `${yearOverlay.label}命`}
                  </span>
                )}
                {yearOverlay && isDecadePalace && (
                  <span className="rounded border border-[var(--gold)] px-1 text-[9px] font-bold leading-3.5 text-[var(--gold)]">
                    大限
                  </span>
                )}
                {yearOverlay && yearBadges.map((b) => {
                  const label = `${yearOverlay.short ?? "年"}${b.mutagen}·${b.star}`;
                  const marked = annMarks.some((m) => m.label === label);
                  return (
                    <span key={`${b.star}${b.mutagen}`} data-annotation-mark={marked ? label : undefined}
                      className={`rounded px-1 text-[9px] font-bold leading-3.5 ${MUTAGEN_STYLE[b.mutagen] ?? ""} ${marked ? "ring-2 ring-[var(--gold-bright)]" : ""}`}>
                      {label}
                    </span>
                  );
                })}
                {extraMarks.map((m) => (
                  <span key={m.label} data-annotation-mark={m.label}
                    className={`rounded px-1 text-[9px] font-bold leading-3.5 ${activeAnn ? "ring-2 ring-[var(--gold-bright)]" : ""} ${m.mutagen
                      ? MUTAGEN_STYLE[m.mutagen] ?? ""
                      : "bg-[var(--gold)] text-[var(--on-accent)]"}`}>
                    {m.label}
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
              {/* 光束：宽辉光 + 亮芯虚线流，射入后渐隐 */}
              <path d={f.path} fill="none" stroke={f.color} strokeWidth="7"
                strokeLinecap="round" opacity="0">
                <animate attributeName="opacity" values="0;0.32;0.32;0" keyTimes="0;0.18;0.8;1"
                  dur="1.05s" begin={`${f.begin}s`} fill="freeze" />
              </path>
              <path d={f.path} fill="none" stroke={f.color} strokeWidth="2.2"
                strokeDasharray="4 7" strokeLinecap="round" opacity="0" className="flow-line">
                <animate attributeName="opacity" values="0;0.95;0.95;0" keyTimes="0;0.15;0.82;1"
                  dur="1.05s" begin={`${f.begin}s`} fill="freeze" />
              </path>
              <circle r="10" fill={f.color} opacity="0.3">
                <animateMotion dur="0.85s" begin={`${f.begin}s`} fill="freeze" path={f.path} />
                <animate attributeName="opacity" values="0;0.35;0.35;0" keyTimes="0;0.15;0.85;1"
                  dur="0.85s" begin={`${f.begin}s`} fill="freeze" />
              </circle>
              <circle r="4" fill={f.color}>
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
              fill="color-mix(in srgb, var(--gold) 5%, transparent)" stroke="var(--chart-halo)" strokeWidth="4"
              strokeDasharray="6 6" strokeLinecap="round" opacity="0.8" />
            {/* 能量沿三合边循环流动（dash 周期 12，flow-line 位移 24 恰为两周期） */}
            <polygon
              points={triPoints.map((c) => `${c.x},${c.y}`).join(" ")}
              fill="none" stroke="var(--chart-line)" strokeWidth="1.5"
              strokeDasharray="6 6" strokeLinecap="round"
              className={animOn ? "flow-line" : undefined} />
            {focusCenter && oppCenter && (
              <>
                <line x1={focusCenter.x} y1={focusCenter.y} x2={oppCenter.x} y2={oppCenter.y}
                  stroke="var(--chart-halo)" strokeWidth="3.6" strokeDasharray="6 6" strokeLinecap="round" opacity="0.8" />
                <line x1={focusCenter.x} y1={focusCenter.y} x2={oppCenter.x} y2={oppCenter.y}
                  stroke="var(--chart-line)" strokeWidth="1.3" strokeDasharray="6 6" strokeLinecap="round"
                  className={animOn ? "flow-line" : undefined} />
              </>
            )}
            {triPoints.map((c, i) => (
              <circle key={i} cx={c.x} cy={c.y} r="3" fill="var(--chart-line)" stroke="var(--chart-halo)" strokeWidth="1.4" />
            ))}
          </g>
        )}
        {/* 被标注宫位的能量帧：金虚线沿宫边流动，讲到哪亮到哪 */}
        {animOn && activeAnn?.palaces.map((name) => {
          const c = centers[name];
          if (!c) return null;
          return (
            <rect key={`frame-${name}`} x={c.x - c.w / 2 + 1.5} y={c.y - c.h / 2 + 1.5}
              width={c.w - 3} height={c.h - 3} rx="11" fill="none"
              stroke="var(--gold-bright)" strokeWidth="1.6" opacity="0.85"
              className="causal-frame" />
          );
        })}
        {drawnRelations.map((r, j) => {
          const d = pathFor(r);
          if (!d) return null;
          const color = RELATION_COLOR[r.kind];
          const st = RELATION_STYLE[r.kind];
          const from = centers[r.from], to = centers[r.to];
          return (
            <g key={`${activeAnn?.section ?? 0}-${j}-${r.label}`}>
              <path d={d} fill="none" stroke="var(--chart-halo)" strokeWidth="5.5"
                strokeDasharray={st.dash} strokeLinecap="round" opacity="0.8" />
              {/* 实线四化箭头生长描绘（pathLength 归一化）；点划/点线保持线型不描绘，
                  否则 dasharray 被动画覆盖、线型区分就没了 */}
              <path d={d} fill="none" stroke={color} strokeWidth="2.4"
                pathLength={st.dash ? undefined : 100}
                strokeDasharray={st.dash} strokeLinecap="round"
                opacity="0.95" markerEnd={st.arrow ? `url(#ann-arrow-${r.kind})` : undefined}
                className={animOn && !st.dash ? "causal-draw" : undefined}
                style={animOn && !st.dash ? { animationDelay: `${j * 0.16}s` } : undefined} />
              {animOn && (
                <>
                  {!st.dash && (
                    <path d={d} fill="none" stroke={color} strokeWidth="2.6"
                      strokeDasharray="2 11" strokeLinecap="round" className="flow-line" />
                  )}
                  {/* 三颗粒子沿箭头流动（负 begin 错开相位） */}
                  {[{ r: 3.4, o: 0.95, begin: "0s" }, { r: 2.3, o: 0.7, begin: "-0.53s" },
                    { r: 1.6, o: 0.45, begin: "-1.06s" }].map((pt, k) => (
                    <circle key={k} r={pt.r} fill={color} opacity={pt.o}>
                      <animateMotion dur="1.6s" begin={pt.begin} repeatCount="indefinite" path={d} />
                    </circle>
                  ))}
                  {/* 源宫能量点呼吸 + 落点能量环扩散 */}
                  {from && (
                    <circle cx={from.x} cy={from.y} r="4" fill={color} opacity="0.8">
                      <animate attributeName="r" values="3;5.5;3" dur="1.6s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.85;0.4;0.85" dur="1.6s" repeatCount="indefinite" />
                    </circle>
                  )}
                  {to && (
                    <circle cx={to.x} cy={to.y} r="6" fill="none" stroke={color} strokeWidth="1.8">
                      <animate attributeName="r" values="5;17" dur="1.6s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.85;0" dur="1.6s" repeatCount="indefinite" />
                    </circle>
                  )}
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
              {activeAnn.badge ?? activeAnn.section}
            </span>
          );
        })}
      </div>
    )}
    {/* 每条连线中点带短标签（线类名，与线同色）：盘面自解释类别，
        逐条含义只在下方标注说明一处讲，盘下不再另设连线图例框 */}
    {activeAnn && !entering && drawnRelations.length > 0 && (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
        {drawnRelations.map((r, j) => {
          const l = lineFor(r);
          if (!l) return null;
          const color = RELATION_COLOR[r.kind];
          return (
            <span key={`${j}-${r.label}`}
              className="absolute whitespace-nowrap rounded-full border px-1.5 py-px font-bold leading-4"
              style={{
                left: (l.x1 + l.x2) / 2, top: (l.y1 + l.y2) / 2,
                transform: "translate(-50%, -50%)",
                fontSize: 10, color, borderColor: color,
                backgroundColor: "color-mix(in srgb, var(--bg) 86%, transparent)",
              }}>
              {RELATION_STYLE[r.kind].name}
            </span>
          );
        })}
      </div>
    )}
    </div>
    </div>
  );
}

/* ---------- 对话消息 ---------- */

const TONE_STYLE: Record<string, string> = {
  "吉": "bg-[var(--good-bg)] text-[var(--good-text)]",
  "平": "bg-[var(--surface-2)] text-[var(--dim)]",
  "慎": "bg-[var(--bad-bg)] text-[var(--bad)]",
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
    <div className="max-w-[720px]">
      <p className="flex items-center gap-3 text-[11px] font-bold tracking-[0.42em] text-[var(--gold)]">
        {isHeming ? "双盘已排好 · 合盘核心" : "命盘已排好 · 核心一眼看"}
        <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-[var(--gold)]/50 to-transparent" />
      </p>
      <p className="opening-headline font-ziwei-serif mt-4 text-[26px] font-black leading-[1.45] tracking-wide sm:text-[30px]">{headline}</p>
      <dl className="mt-6">
        {points.map((p) => (
          <div key={p.label} className="flex gap-4 border-t border-[var(--border)] py-3 text-[14px] leading-6 last:border-b">
            <dt className="w-16 shrink-0 pt-0.5 text-[11px] font-bold tracking-[0.3em] text-[var(--gold)]">{p.label}</dt>
            <dd className="min-w-0 font-ziwei-serif text-[15px]">{p.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-[13px] leading-6 text-[var(--dim)]">
        {isHeming
          ? "直接问我们两个人的事，或点下方合盘解读；点命盘任意宫位出菜单结合双盘讲解，合盘雷达卡就在下方对话流里。"
          : "对着命盘直接问我，或点下方常用入口；点命盘任意宫位出菜单解读此宫，更多工具点输入框「+」或打字触发（如「格局图鉴」），结果都以卡片出在这条对话流里。"}
      </p>
      {onAsk && (
        <div className="mt-6">
          <p className="text-[11px] font-bold tracking-[0.3em] text-[var(--dim)]">试试这样问</p>
          <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label="示例问题">
            {examples.map((q) => (
              <button key={q} type="button" disabled={pending} onClick={() => onAsk(q)}
                className="rounded-full border border-[var(--border)] bg-[var(--surface)]/60 px-4 py-2 font-ziwei-serif text-[14px] transition-colors hover:border-[var(--gold)] hover:text-[var(--gold-bright)] disabled:opacity-50">
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MessageBubble({ msg, pending, userName, chartLabel, onFollowUp, onRetry, activeSection, onSectionSelect, onShowChart,
  onSectionHover, syncSection, chart, question, partner, partnerChart,
  onAnnotatePalaces, onSchoolsPreset, onSchoolsView, onConsultPreset, onPickYear, pickedYear,
  onProjectStageStep, onProjectStageFly, onProjectPalaces }: {
  msg: Msg; pending?: boolean; userName: string; chartLabel?: string;
  onFollowUp?: (q: string) => void; onRetry?: () => void;
  activeSection?: number | null;
  onSectionSelect?: (sectionIdx: number, deselect?: boolean) => void;
  pickedYear?: number | null;
  onShowChart?: () => void;
  onSectionHover?: (sectionIdx: number | null) => void;
  syncSection?: number | null;
  chart?: Chart; question?: string; partner?: boolean; partnerChart?: Chart;
  onAnnotatePalaces?: (heading: string, palaces: string[]) => void;
  onSchoolsPreset?: (question: string) => void;
  onSchoolsView?: (view: number | null) => void;
  onConsultPreset?: (question: string) => void;
  onPickYear?: (year: number) => void;
  onProjectStageStep?: (plan: NonNullable<Reasoning["plan"]>, stepIdx: number,
    proj: StageProjection) => void;
  onProjectStageFly?: (path: FlyingPathLike) => void;
  onProjectPalaces?: (heading: string, palaces: string[]) => void;
}) {
  if (msg.role === "user") {
    return (
      <div className="flex items-start justify-end gap-2.5">
        <div className="max-w-[82%] rounded-[20px] rounded-tr-md border border-[var(--gold)]/35 bg-[var(--surface-2)] px-4 py-2.5 font-ziwei-serif text-[15px] font-medium leading-6">
          {msg.text}
        </div>
        <MyAvatar name={userName} size={32} />
      </div>
    );
  }
  return (
    <div className="flex items-start gap-3.5">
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
          <ReasoningAnswer reasoning={msg.reasoning} pending={pending} onFollowUp={onFollowUp} chartLabel={chartLabel}
            activeSection={activeSection} onSectionSelect={onSectionSelect}
            onSectionHover={onSectionHover} syncSection={syncSection} msgId={msg.id}
            chart={chart} question={question} partner={partner} partnerChart={partnerChart}
            onShowChart={onShowChart} onPickYear={onPickYear} pickedYear={pickedYear}
            onProjectPalaces={onProjectPalaces}
            onProjectStageStep={onProjectStageStep}
            onProjectStageFly={onProjectStageFly} />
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

/** 时机逐年扫描条：未来 10 年逐年参考分与排序一眼看完，
    点任意一年把盘面时间层同步到该年流年（流年命宫+四化徽标上盘）。 */
function TimingStrip({ timing, onPickYear, pickedYear: pickedProp }: {
  timing: NonNullable<Reasoning["timing"]>;
  onPickYear?: (year: number) => void;
  /** 受控选中年：null=未点选（默认标注），再点同一年取消回 null */
  pickedYear?: number | null;
}) {
  const [pickedInner, setPicked] = useState<number>(timing.bestYears[0] ?? timing.startYear);
  const picked = pickedProp !== undefined ? pickedProp : pickedInner;
  const pickedYear = picked === null ? undefined
    : timing.years.find((y) => y.year === picked) ?? timing.years[0];
  const gradeCls = (grade: string) =>
    grade === "优选窗口" ? "text-[var(--gold-bright)]"
      : grade === "较顺" ? "text-[var(--good-text)]"
      : grade === "谨慎" || grade === "需留意" ? "text-[var(--vermillion)]"
      : "text-[var(--dim)]";
  const barCls = (grade: string) =>
    grade === "优选窗口" ? "bg-[var(--gold)]"
      : grade === "较顺" ? "bg-[var(--ke)]"
      : grade === "谨慎" || grade === "需留意" ? "bg-[var(--vermillion)]"
      : "bg-[var(--dim)]";
  return (
    <div className="mt-1 border-t border-[var(--border)]/70 pt-4" aria-label={`${timing.topicLabel}时机未来10年逐年扫描`}>
      <CardSectionLabel label="逐年扫描" note={`${timing.startYear}–${timing.endYear} · 以${timing.palace}为靶`} />
      <p className="mt-2.5 text-[13px] leading-6">
        <span className="font-bold text-[var(--gold)]">优选窗口</span>{" "}
        {timing.bestYears.map((year) => {
          const y = timing.years.find((v) => v.year === year);
          return `${year}年${y ? `（${y.score}分）` : ""}`;
        }).join("、")}
        <span className="mx-2 text-[var(--dim)]">·</span>
        <span className="font-bold text-[var(--vermillion)]">相对谨慎</span>{" "}
        {timing.cautiousYears.map((year) => {
          const y = timing.years.find((v) => v.year === year);
          return `${year}年${y ? `（${y.score}分）` : ""}`;
        }).join("、")}
      </p>
      <div className="mt-2.5 grid grid-cols-5 gap-1.5 sm:grid-cols-10" role="group"
        aria-label="未来10年逐年参考分，点选年份在盘面标注该年流年">
        {timing.years.map((y) => {
          const isBest = timing.bestYears.includes(y.year);
          const isCautious = timing.cautiousYears.includes(y.year);
          const on = picked === y.year;
          return (
            <button key={y.year} type="button" aria-pressed={on}
              aria-label={`${y.year}年${y.stemBranch}，参考分${y.score}，${y.grade}，10年内第${y.rank}名${isBest ? "，优选窗口" : ""}${isCautious ? "，相对谨慎" : ""}，点选在盘面同步标注${y.year}流年命宫、四化落点与三方四正${on ? "，再点恢复默认标注" : ""}`}
              onClick={() => { setPicked(y.year); onPickYear?.(y.year); }}
              className={`rounded-lg border px-1 py-1.5 text-center transition-colors ${on
                ? "border-[var(--gold)] bg-[var(--gold)] text-[var(--on-accent)]"
                : isBest
                  ? "border-[var(--gold)]/70 bg-[color-mix(in_srgb,var(--gold)_12%,transparent)] hover:border-[var(--gold)]"
                  : isCautious
                    ? "border-[var(--vermillion)]/50 hover:border-[var(--vermillion)]"
                    : "border-[var(--border)] hover:border-[var(--gold)]/60"}`}>
              <span className="block text-[11px] font-bold tabular-nums leading-4">{y.year}</span>
              <span className={`block font-ziwei-serif text-[15px] font-black tabular-nums leading-5 ${on ? "" : gradeCls(y.grade)}`}>
                {y.score}
              </span>
              <span aria-hidden="true" className={`mx-auto mt-0.5 block h-1 w-full overflow-hidden rounded-full ${on ? "bg-[var(--on-accent)]/25" : "bg-[var(--surface-2)]"}`}>
                <span className={`block h-full rounded-full ${on ? "bg-[var(--on-accent)]" : barCls(y.grade)}`}
                  style={{ width: `${y.score}%` }} />
              </span>
              <span className={`mt-0.5 block text-[9px] leading-3.5 ${on ? "" : "text-[var(--dim)]"}`}>
                {isBest ? "优选" : isCautious ? "谨慎" : y.grade}
              </span>
            </button>
          );
        })}
      </div>
      {pickedYear && (
        <p className="mt-2.5 text-[12.5px] leading-6 text-[var(--dim)]" aria-live="polite">
          <span className="font-bold text-[var(--text)]">
            {pickedYear.year}年{pickedYear.stemBranch} · {pickedYear.score}分{pickedYear.grade}
          </span>
          {" · "}流年命落{pickedYear.yearlyMingPalace}
          {pickedYear.decadalPalace ? ` · 大限行${pickedYear.decadalPalace}` : ""}
          {pickedYear.reasons.length > 0 && <> · {pickedYear.reasons.join("；")}</>}
          <span className="block text-[11px]">点任意年份，盘面同步标注该年流年命宫、四化落点、靶宫与三方四正；再点同一年恢复默认标注。参考分只排窗口先后，不作事件断言。</span>
        </p>
      )}
      {!pickedYear && (
        <p className="mt-2.5 text-[12.5px] leading-6 text-[var(--dim)]" aria-live="polite">
          点任意年份，盘面同步标注该年流年命宫、四化落点、靶宫与三方四正；再点同一年恢复默认标注。
        </p>
      )}
    </div>
  );
}

/** 一张解读卡渐进披露：①批注→解释→要点讲解（条数按实际情况）
    ②点要点展开简要分析+盘面标注 ③再点「依据」看图谱原文出处。 */
function ReasoningAnswer({ reasoning, pending, onFollowUp, chartLabel, activeSection, onSectionSelect, onShowChart,
  onSectionHover, syncSection, msgId, chart, question, partner, partnerChart, onPickYear, pickedYear,
  onProjectPalaces, onProjectStageStep, onProjectStageFly }: {
  reasoning: Reasoning; pending?: boolean; onFollowUp?: (q: string) => void; chartLabel?: string;
  activeSection?: number | null;
  onSectionSelect?: (sectionIdx: number, deselect?: boolean) => void;
  pickedYear?: number | null;
  onShowChart?: () => void;
  onSectionHover?: (sectionIdx: number | null) => void;
  syncSection?: number | null; msgId?: number;
  chart?: Chart; question?: string; partner?: boolean; partnerChart?: Chart;
  onPickYear?: (year: number) => void;
  onProjectPalaces?: (heading: string, palaces: string[]) => void;
  onProjectStageStep?: (plan: NonNullable<Reasoning["plan"]>, stepIdx: number,
    proj: StageProjection) => void;
  onProjectStageFly?: (path: FlyingPathLike) => void;
}) {
  const isAi = reasoning.mode === "ai" && reasoning.sections.length > 0;
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [evidenceIdx, setEvidenceIdx] = useState<number | null>(null);
  const [showFull, setShowFull] = useState(false);
  const numbered = numberedCitations(reasoning);

  const togglePoint = (i: number) => {
    const deselect = openIdx === i;
    onSectionSelect?.(i, deselect);
    setOpenIdx(deselect ? null : i);
    setEvidenceIdx(null);
  };
  // 推演舞台默认折叠（先给结果），点开看星轨七步 + 当前步结论；
  // 证据星图在当前位置默认折叠，点开卡内看，另有全屏按钮（抽屉含
  // 本步明细），投影照旧打左侧主盘。无 plan（概念问答等）时同一
  // 折叠条 + 全屏抽屉，只装证据星图。
  const centerLabel = reasoning.plan?.mainPalace
    ?? reasoning.nodes.find((n) => n.type === "palace")?.label
    ?? reasoning.nodes[0]?.label ?? "命盘";
  const stage = reasoning.plan ? (
    <DeductionStage plan={reasoning.plan} evidence={reasoning}
      centerLabel={centerLabel} typeLabels={TYPE_LABELS}
      facts={reasoning.facts}
      brainVerdicts={reasoning.brain?.layers.map((l) => l.verdict)}
      sections={reasoning.sections}
      onProjectStep={onProjectStageStep
        ? (stepIdx, proj) => onProjectStageStep(reasoning.plan!, stepIdx, proj)
        : undefined}
      onProjectPalaces={onProjectPalaces}
      onProjectFly={onProjectStageFly}
      onPickSection={(i) => {
        setOpenIdx(i);
        setEvidenceIdx(null);
        onSectionSelect?.(i, false);
        document.querySelector(`[data-link-card="${msgId ?? 0}-${i}"]`)
          ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }}
      onShowChart={onShowChart} />
  ) : (
    <EvidenceDrawerButton evidence={reasoning} centerLabel={centerLabel}
      typeLabels={TYPE_LABELS}
      onPalaceNode={onProjectPalaces
        ? (palace) => onProjectPalaces(`证据星图 · ${palace}`, [palace])
        : undefined}>
      {reasoning.facts.length > 0 && (
        <p className="mt-2 text-[11.5px] leading-5 text-[var(--dim)]">
          <span className="font-bold text-[var(--gold)]">命盘事实</span>
          {" "}{reasoning.facts.slice(0, 6).join("；")}
        </p>
      )}
      <p className="mt-2 text-[11px] text-[var(--dim)]">
        资料源：Renhuai123/ziwei-doushu——课堂笔记 CC BY 4.0 署名、古籍为公有领域；倪师原话（CC BY-NC-SA）已隔离不展示。
      </p>
    </EvidenceDrawerButton>
  );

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
        {reasoning.timing && (
          <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-1 pb-3">
            <TimingStrip timing={reasoning.timing} onPickYear={onPickYear} pickedYear={pickedYear} />
          </div>
        )}
        {stage}
        {chart && (
          <div className="mt-3">
            <LongImageButton question={question ?? ""} reasoning={reasoning} chart={chart} chartB={partnerChart} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h3 className="font-ziwei-serif text-[15px] font-bold tracking-[0.18em] text-[var(--gold)]">{reasoning.title}</h3>
        <span className="rounded-full border border-[var(--gold)]/45 px-2 py-0.5 text-[10px] font-bold tracking-[0.14em] text-[var(--gold)]">
          AI 综合分析
        </span>
        {reasoning.brain ? (
          <span className="text-[11px] tracking-[0.08em] text-[var(--dim)]">
            大脑模式 · 置信度 {reasoning.brain.confidence}%
          </span>
        ) : reasoning.plan ? (
          <span className="text-[11px] tracking-[0.08em] text-[var(--dim)]">
            实际看盘七步 · 置信度 {reasoning.plan.confidence}%
          </span>
        ) : null}
      </div>

      {/* 一张解读卡：①批注 ②解释 ③要点讲解（条数按实际情况，不固定三条） */}
      <ConclusionCard className="mt-2.5" summary={reasoning.summary}
        summaryPlain={reasoning.summaryPlain}>
        <CardSectionLabel label="要点讲解" note={`${reasoning.sections.length} 条`} />
        <div className="mt-2">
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
              style={{ "--d": `${420 + i * 110}ms` } as CSSProperties}
              className={`answer-point -mx-2 rounded-lg px-2 transition-colors ${i > 0
                ? "border-t border-[var(--border)]/60" : ""} ${selected || open
                ? "bg-[var(--gold)]/[0.06]" : ""} ${syncSection === i + 1
                ? "ring-2 ring-[var(--gold)]" : ""}`}>
              <button type="button" onClick={() => togglePoint(i)} aria-expanded={open}
                aria-label={`要点${i + 1}：${s.heading}，${open ? "收起" : "展开"}分析并在盘面标注`}
                className="flex w-full items-start gap-3.5 py-3.5 text-left">
                <span aria-hidden="true"
                  className={`font-ziwei-serif mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold tabular-nums transition-colors ${selected
                    ? "bg-[var(--gold)] text-[var(--on-accent)]" : "border border-[var(--gold)]/45 text-[var(--gold)]"}`}>
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-ziwei-serif text-base font-bold leading-7 tracking-[0.02em]">{s.heading}</span>
                    <span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${TONE_STYLE[s.tone] ?? ""}`}>
                      {s.tone}
                    </span>
                  </span>
                  {/* 通俗结论：常规色、比标题小一号，与专业词标题成对 */}
                  <span className="mt-0.5 block text-sm leading-7 text-[var(--text)]/88">{s.verdict}</span>
                </span>
                <span aria-hidden="true"
                  className={`mt-1.5 shrink-0 text-[10px] text-[var(--dim)] transition-transform duration-300 ${open ? "rotate-180" : ""}`}>
                  ▼
                </span>
              </button>

              {/* 展开：简要分析（与标题左对齐缩进，仍在同一张卡内；一道光扫过） */}
              {open && (
                <div className="answer-expand pb-4 pl-[38px] pr-1">
                  <p className="text-sm leading-7 text-[var(--text)]/90">{s.body}</p>
                  <SelfCheckView selfCheck={s.selfCheck} />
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
                    <LedgerSaveButton chartLabel={chartLabel} claim={`${s.heading}：${s.verdict}`}
                      basis={chartFacts.map((f) => f.replace(/^命盘[:：]\s*/, "")).join("；") || s.heading}
                      sourceQuestion={question} sourceSummary={reasoning.summaryPlain ?? reasoning.summary}
                      defaultConfidence={reasoning.brain?.confidence ?? reasoning.plan?.confidence ?? 70} />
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

        {reasoning.timing && (
          <TimingStrip timing={reasoning.timing} onPickYear={onPickYear} pickedYear={pickedYear} />
        )}

        {reasoning.cautions.length > 0 && (
          <p className="mt-1 border-t border-[var(--border)]/70 pt-3 text-[12px] leading-5 text-[var(--dim)]">
            <span className="font-bold text-[var(--vermillion)]">提醒</span>　{reasoning.cautions.join("；")}
          </p>
        )}
      </ConclusionCard>

      {stage}
      {reasoning.brain && (
        <BrainTraceView brain={reasoning.brain} defaultOpen hideLayers={!!reasoning.plan} />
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
    </div>
  );
}


/** 大脑模式推理轨迹：置信度条 + 实际看盘七步逐层判语 + 矛盾信号权衡 + 主次裁决 + 案例类比。 */
function BrainTraceView({ brain, defaultOpen, hideLayers }: {
  brain: NonNullable<Reasoning["brain"]>; defaultOpen?: boolean;
  /** 推演舞台已显七步判语/置信/信号/主次时，只留大脑独有的权衡与案例类比 */
  hideLayers?: boolean;
}) {
  const dirStyle: Record<string, string> = {
    "利好": "bg-[var(--ke)] text-white", "阻力": "bg-[var(--vermillion)] text-white",
    "中性": "bg-[var(--surface-2)] text-[var(--dim)]",
  };
  return (
    <details open={defaultOpen} className="mt-2.5 rounded-xl border border-[var(--gold)]/50 bg-[var(--bg)] px-3.5 py-3">
      <summary className="cursor-pointer text-[13px] font-bold text-[var(--gold)]">
        {hideLayers ? "大脑权衡与案例类比（七步判语/信号/置信点开上方推演舞台看）"
          : "大脑推理过程 · 实际看盘七步 → 信号权衡 → 主次裁决"}
      </summary>
      <div className="mt-2.5 space-y-3 text-sm leading-6">
        {!hideLayers && (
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
        )}
        {!hideLayers && (
        <ol className="space-y-1" aria-label="实际看盘七步逐层判语">
          {brain.layers.map((l, i) => (
            <li key={l.name} className="flex gap-2 text-[13px] leading-5">
              <span className="shrink-0 font-bold text-[var(--gold)]">{i + 1}·{l.name}</span>
              <span className="opacity-90">{l.verdict}</span>
            </li>
          ))}
        </ol>
        )}
        <div>
          {!hideLayers && (<>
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
          </>)}
          <p className="mt-1.5 text-[13px] leading-5"><span className="font-bold text-[var(--gold)]">权衡</span>　{brain.weighing}</p>
          {!hideLayers && (
            <p className="mt-1 text-[13px] leading-5"><span className="font-bold text-[var(--gold)]">主次裁决</span>　{brain.priority}</p>
          )}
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
          {r.summaryPlain && <p className="mt-1.5 text-[13px] leading-5 opacity-90"><span className="font-bold text-[var(--gold)]">解释</span>　{r.summaryPlain}</p>}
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
        问题：{compare.question}。两版都先按实际看盘七步规划（定问题→定主问宫·三方四正→宫内组合·四宫合看→生年与运限四化→飞星来路去向→叠大限流年→结论连依据），右为大脑模式，另显式给出七步判语+信号权衡+置信度+案例类比。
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

/** 对话流工具卡：标题行可收起/展开，内容为原工具面板，盘面同步联动标注 */
function ToolCard({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <article aria-label={`${label}工具卡`}
      className="tool-card max-w-[760px] rounded-[20px] border border-[var(--border)] bg-[var(--surface)]/70 px-5 py-5 shadow-[0_28px_56px_-36px_rgba(0,0,0,0.9)]">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rotate-45 bg-[var(--gold)]" />
        <h3 className="min-w-0 flex-1 truncate font-ziwei-serif text-[17px] font-black tracking-wide">{label}</h3>
        <button type="button" aria-expanded={open}
          aria-label={open ? `收起${label}工具卡` : `展开${label}工具卡`}
          onClick={() => setOpen((v) => !v)}
          className="btn-ghost shrink-0 px-1 py-1 text-[12px]">
          {open ? "收起 ▴" : "展开 ▾"}
        </button>
      </div>
      {open && <div className="mt-4">{children}</div>}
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
          placeholder={partner ? "问问我们两个人…" : "问这张盘，如：事业宫怎么样"}
          {...FIELDS.askAgent.question}
          className="min-h-12 min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--deep)] px-5 py-3 text-[15px] placeholder:text-[var(--dim)]/70 focus:border-[var(--gold)]/70 max-lg:min-h-11 max-lg:border-0 max-lg:bg-transparent max-lg:px-2.5 max-lg:py-2.5 max-lg:outline-none"
          value={question} onChange={(e) => setQuestion(e.target.value)} />
        <button type="submit" disabled={pending}
          className="btn-primary min-h-12 shrink-0 rounded-full px-6 py-3 font-ziwei-serif text-[15px] font-black tracking-[0.2em] disabled:opacity-50 max-lg:min-h-11 max-lg:px-5 max-lg:py-2.5">
          {pending ? "思考中" : "发送"}
        </button>
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-[var(--vermillion)]">{error}</p>}
    </form>
  );
}
