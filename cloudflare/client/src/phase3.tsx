// 三期传播留存包：合盘（契合度雷达+互照/四化互入连线）、每日运势卡、
// 命盘海报/身份证、问答长图、音效与震动。
// 图片全部 Canvas 本地绘制导出 PNG（不上传）；海报默认不含完整出生信息。
// 契合度与运势宜/忌都是透明规则参考分（依据可展开），不是断言。
import { useEffect, useRef, useState } from "react";
import { api, type ApiResponse } from "./api";
import { MiniChart, scorePalaces, type Chart } from "./fortune";
import { cssToken, cssTokenRgba } from "./theme";

export type Reasoning = ApiResponse<typeof api, "askAgent">["reasoning"];
export type DailyData = ApiResponse<typeof api, "dailyFortune">;
export interface BirthInput { date: string; time: string; gender: "male" | "female"; city?: string }

const PALACE_THEME: Record<string, string> = {
  "命宫": "自身状态", "兄弟宫": "手足合伙", "夫妻宫": "感情婚姻", "子女宫": "子女缘分",
  "财帛宫": "财运", "疾厄宫": "健康体质", "迁移宫": "外出发展", "仆役宫": "人际团队",
  "官禄宫": "事业", "田宅宫": "家宅资产", "福德宫": "精神享受", "父母宫": "长辈文书",
};
const clamp = (n: number, lo = 15, hi = 96) => Math.max(lo, Math.min(hi, Math.round(n)));
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/* ---------- 音效与震动（WebAudio 合成，无外部音频；默认关闭） ---------- */

let audioCtx: AudioContext | null = null;
function ensureAudio(): AudioContext | null {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext
        || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === "suspended") void audioCtx.resume();
    return audioCtx;
  } catch { return null; }
}

function tone(freq: number, at: number, dur: number, gainPeak: number, type: OscillatorType = "sine") {
  const ctx = ensureAudio();
  if (!ctx) return;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** 排盘落星：五声音阶逐颗轻响，随后四化落点（禄高亮、忌低鸣）。 */
export function playCastSound() {
  const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
  scale.forEach((f, i) => tone(f, i * 0.13, 0.55, 0.05, "triangle"));
  tone(1567.98, scale.length * 0.13 + 0.05, 0.9, 0.045); // 化禄落点铃音
  tone(196, scale.length * 0.13 + 0.28, 0.8, 0.04); // 化忌落点低鸣
  vibrate([12, 40, 12]);
}
/** 回答到达：两声轻 chime。 */
export function playAnswerSound() {
  tone(880, 0, 0.5, 0.04, "triangle");
  tone(1318.51, 0.14, 0.7, 0.035);
  vibrate(10);
}
export function vibrate(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* 不支持则忽略 */ }
}

/** 音效开关：默认关（尊重静音），用户开启后存 localStorage；开启即试听一声。 */
export function useSoundPref(): [boolean, (v: boolean) => void] {
  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try { return localStorage.getItem("ziwei-sound") === "on"; } catch { return false; }
  });
  const set = (v: boolean) => {
    setSoundOn(v);
    try { localStorage.setItem("ziwei-sound", v ? "on" : "off"); } catch { /* ignore */ }
    if (v) { tone(1046.5, 0, 0.6, 0.05, "triangle"); vibrate(10); }
  };
  return [soundOn, set];
}

export function SoundToggle({ soundOn, onChange }: {
  soundOn: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <button type="button" aria-pressed={soundOn} onClick={() => onChange(!soundOn)}
      aria-label={`音效与震动${soundOn ? "已开启，点击关闭" : "已关闭，点击开启"}`}
      className="btn-ghost shrink-0 px-1.5 py-1.5 text-xs">
      音效 {soundOn ? "开" : "关"}
    </button>
  );
}

/* ---------- 合盘契合度（透明规则参考分） ---------- */

const STAR_ELEMENT: Record<string, string> = {
  "紫微": "土", "天机": "木", "太阳": "火", "武曲": "金", "天同": "水", "廉贞": "火",
  "天府": "土", "太阴": "水", "贪狼": "木", "巨门": "水", "天相": "水", "天梁": "土",
  "七杀": "金", "破军": "水",
};
const GENERATES: Record<string, string> = { "木": "火", "火": "土", "土": "金", "金": "水", "水": "木" };
const CONTROLS: Record<string, string> = { "木": "土", "土": "水", "水": "火", "火": "金", "金": "木" };

export interface CompatDim { name: string; score: number; reasons: string[] }
export interface CrossLine {
  fromSide: "a" | "b"; fromPalace: string; toSide: "a" | "b"; toPalace: string;
  label: string; kind: "match" | "lu" | "ji" | "ke" | "quan";
}
export interface Compatibility {
  dims: CompatDim[]; overall: number; lines: CrossLine[]; notes: string[];
}

const majorOf = (chart: Chart, palace: string) =>
  chart.palaces.find((p) => p.name === palace)?.majorStars.map((s) => s.name) ?? [];
const locateIn = (chart: Chart, star: string) =>
  chart.palaces.find((p) =>
    [...p.majorStars, ...p.minorStars].some((s) => s.name === star))?.name;

export function computeCompatibility(a: Chart, b: Chart): Compatibility {
  const heatA = scorePalaces(a);
  const heatB = scorePalaces(b);
  const avgHeat = (palace: string) =>
    ((heatA.get(palace)?.score ?? 50) + (heatB.get(palace)?.score ?? 50)) / 2;

  const dims: Record<string, { score: number; reasons: string[] }> = {
    "感情契合": { score: 55, reasons: ["基准 55 分"] },
    "沟通理解": { score: 55, reasons: ["基准 55 分"] },
    "价值观": { score: 55, reasons: ["基准 55 分"] },
    "生活配合": { score: 55, reasons: ["基准 55 分"] },
    "财运互助": { score: 55, reasons: ["基准 55 分"] },
  };
  const add = (dim: string, v: number, why: string) => {
    const d = dims[dim];
    if (!d || v === 0) return;
    d.score += v;
    d.reasons.push(`${why} ${signed(v)}`);
  };
  const lines: CrossLine[] = [];
  const notes: string[] = [];

  // 夫妻宫互照
  const crossCheck = (from: Chart, to: Chart, fromSide: "a" | "b", fl: string, tl: string) => {
    const hit = majorOf(from, "夫妻宫").filter((s) => majorOf(to, "命宫").includes(s));
    if (hit.length) {
      add("感情契合", 12, `${fl}夫妻宫主星${hit.join("、")}对应${tl}命宫（互照）`);
      add("沟通理解", 6, `${fl}所求正是${tl}本色（互照）`);
      lines.push({
        fromSide, fromPalace: "夫妻宫", toSide: fromSide === "a" ? "b" : "a", toPalace: "命宫",
        label: `${fl}夫妻宫${hit.join("、")} ↔ ${tl}命宫（互照）`, kind: "match",
      });
      notes.push(`${fl}夫妻宫与${tl}命宫星性对应`);
    } else {
      notes.push(`${fl}夫妻宫与${tl}命宫无直接星性对应，靠相处磨合`);
    }
  };
  crossCheck(a, b, "a", "甲方", "乙方");
  crossCheck(b, a, "b", "乙方", "甲方");

  // 宫位热力均值（双方同宫平均，偏离 50 的部分按权重计入）
  const heatAdd = (dim: string, palace: string, weight: number) => {
    const avg = avgHeat(palace);
    add(dim, Math.round((avg - 50) * weight),
      `双方${palace}热力均分 ${Math.round(avg)}（权重 ${weight}）`);
  };
  heatAdd("感情契合", "夫妻宫", 0.35);
  heatAdd("感情契合", "福德宫", 0.25);
  heatAdd("价值观", "福德宫", 0.4);
  heatAdd("生活配合", "田宅宫", 0.35);
  heatAdd("生活配合", "福德宫", 0.2);
  heatAdd("财运互助", "财帛宫", 0.45);
  heatAdd("沟通理解", "命宫", 0.2);

  // 命宫主星五行生克
  const elA = STAR_ELEMENT[majorOf(a, "命宫")[0] ?? ""];
  const elB = STAR_ELEMENT[majorOf(b, "命宫")[0] ?? ""];
  if (elA && elB) {
    const starA = majorOf(a, "命宫")[0], starB = majorOf(b, "命宫")[0];
    if (elA === elB) {
      add("价值观", 5, `命宫主星同属${elA}（${starA}·${starB}），气质相近`);
      add("沟通理解", 3, `同气相求（${elA}）`);
    } else if (GENERATES[elA] === elB || GENERATES[elB] === elA) {
      add("价值观", 8, `命宫主星五行相生（${starA}${elA} · ${starB}${elB}）`);
      add("沟通理解", 5, "五行相生，易互相滋养");
      add("生活配合", 4, "相生之气，日常少摩擦");
    } else if (CONTROLS[elA] === elB || CONTROLS[elB] === elA) {
      add("价值观", -6, `命宫主星五行相克（${starA}${elA} · ${starB}${elB}），节奏易不一致`);
      add("沟通理解", -4, "相克之气，意见易顶撞");
      notes.push("命宫五行相克：不是不合，是节奏不同，需要留白与分工");
    }
  }

  // 生年四化互入
  const flyIn = (from: Chart, to: Chart, fromSide: "a" | "b", fl: string, tl: string) => {
    for (const s of from.sihua) {
      const palace = locateIn(to, s.star);
      if (!palace) continue;
      const mut = s.mutagen.replace(/^化/, "");
      const kind = mut === "禄" ? "lu" : mut === "忌" ? "ji" : mut === "科" ? "ke" : "quan";
      if (mut === "禄" || mut === "忌") {
        lines.push({
          fromSide, fromPalace: s.palace, toSide: fromSide === "a" ? "b" : "a", toPalace: palace,
          label: `${fl}${s.star}化${mut} → 入${tl}${palace}`, kind,
        });
      }
      if (mut === "禄") {
        if (palace === "命宫" || palace === "夫妻宫")
          add("感情契合", 7, `${fl}化禄入${tl}${palace}，给对方添顺遂`);
        if (palace === "财帛宫") add("财运互助", 8, `${fl}化禄入${tl}财帛宫，旺对方财运`);
        if (palace === "田宅宫") add("生活配合", 6, `${fl}化禄入${tl}田宅宫，家宅得禄`);
        if (palace === "福德宫") add("价值观", 5, `${fl}化禄入${tl}福德宫，精神层面相悦`);
      } else if (mut === "忌") {
        if (palace === "命宫" || palace === "夫妻宫")
          add("感情契合", -9, `${fl}化忌入${tl}${palace}，易给对方压力（课题所在）`);
        if (palace === "财帛宫") add("财运互助", -8, `${fl}化忌入${tl}财帛宫，钱财易生摩擦`);
        if (palace === "福德宫") add("价值观", -6, `${fl}化忌入${tl}福德宫，内心期待易落差`);
        if (palace === "田宅宫") add("生活配合", -6, `${fl}化忌入${tl}田宅宫，居家事务易争执`);
      } else if (mut === "科") {
        if (palace === "命宫" || palace === "夫妻宫")
          add("沟通理解", 5, `${fl}化科入${tl}${palace}，相处有体面与尊重`);
      } else if (mut === "权") {
        if (palace === "夫妻宫") add("沟通理解", -4, `${fl}化权入${tl}夫妻宫，主导欲较强需协商`);
        if (palace === "官禄宫") add("财运互助", 4, `${fl}化权入${tl}官禄宫，事业上能推对方一把`);
      }
    }
  };
  flyIn(a, b, "a", "甲方", "乙方");
  flyIn(b, a, "b", "乙方", "甲方");

  const dimList = Object.entries(dims).map(([name, d]) => ({
    name, score: clamp(d.score), reasons: d.reasons,
  }));
  const overall = clamp(dimList.reduce((s, d) => s + d.score, 0) / dimList.length);
  return { dims: dimList, overall, lines, notes };
}

export function RadarChart({ dims, overall }: { dims: CompatDim[]; overall: number }) {
  const cx = 140, cy = 118, R = 78;
  const point = (i: number, v: number) => {
    const ang = (Math.PI * 2 * i) / dims.length - Math.PI / 2;
    return [cx + R * (v / 100) * Math.cos(ang), cy + R * (v / 100) * Math.sin(ang)] as const;
  };
  const polygon = (v: number | ((d: CompatDim) => number)) =>
    dims.map((d, i) => point(i, typeof v === "function" ? v(d) : v).join(",")).join(" ");
  return (
    <svg viewBox="0 0 280 236" className="mx-auto w-full max-w-[310px]" role="img"
      aria-label={`契合度雷达图，综合${overall}分：${dims.map((d) => `${d.name}${d.score}分`).join("，")}`}>
      {[25, 50, 75, 100].map((v) => (
        <polygon key={v} points={polygon(v)} fill="none" stroke="var(--border)" strokeWidth="1" />
      ))}
      {dims.map((d, i) => {
        const [x, y] = point(i, 100);
        return <line key={d.name} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--border)" strokeWidth="1" />;
      })}
      <polygon points={polygon((d) => d.score)} fill="color-mix(in srgb, var(--gold) 28%, transparent)"
        stroke="var(--gold)" strokeWidth="2" strokeLinejoin="round" />
      {dims.map((d, i) => {
        const [x, y] = point(i, d.score);
        const [lx, ly] = point(i, 118);
        return (
          <g key={d.name}>
            <circle cx={x} cy={y} r="3.5" fill="var(--gold-bright)" />
            <text x={lx} y={ly} textAnchor="middle" fontSize="11" fill="var(--text)">
              {d.name} <tspan fontWeight="bold" fill="var(--gold-bright)">{d.score}</tspan>
            </text>
          </g>
        );
      })}
      <text x={cx} y={cy - 2} textAnchor="middle" fontSize="26" fontWeight="bold" fill="var(--gold-bright)">
        {overall}
      </text>
      <text x={cx} y={cy + 15} textAnchor="middle" fontSize="10" fill="var(--dim)">综合契合</text>
    </svg>
  );
}

/* ---------- Canvas 导出通用 ---------- */

/* 海报色板与内部界面同一套令牌，导出时按当前主题读取 */
let INK = "#f3ecdc", DIM = "#b8b2a4", GOLD = "#d6bc8a", GOLD_LT = "#f2e3bb";
function refreshPosterPal() {
  INK = cssToken("--text", INK); DIM = cssToken("--dim", DIM);
  GOLD = cssToken("--gold", GOLD); GOLD_LT = cssToken("--gold-bright", GOLD_LT);
}
const SERIF = `"Noto Serif SC","Songti SC","SimSun",serif`;
const SANS = `"PingFang SC","Microsoft YaHei",sans-serif`;

function starDots(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, seed = 7) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, r = 0.8 + rnd() * 1.8;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = cssTokenRgba("--text", 0.15 + rnd() * 0.5, "226,222,210");
    ctx.fill();
  }
}

function cardBase(ctx: CanvasRenderingContext2D, w: number, h: number) {
  refreshPosterPal();
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, cssToken("--surface", "#211a12"));
  grad.addColorStop(0.55, cssToken("--bg", "#14100b"));
  grad.addColorStop(1, cssToken("--deep", "#191309"));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  starDots(ctx, w, h, Math.floor(w * h / 9000));
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(28, 28, w - 56, h - 56);
  ctx.strokeStyle = cssTokenRgba("--gold", 0.4, "214,188,138");
  ctx.lineWidth = 1;
  ctx.strokeRect(42, 42, w - 84, h - 84);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    if (!para) { lines.push(""); continue; }
    let line = "";
    for (const ch of para) {
      if (ctx.measureText(line + ch).width > maxWidth && line) {
        lines.push(line);
        line = ch;
      } else line += ch;
    }
    if (line) lines.push(line);
  }
  return lines;
}

function drawWrapped(ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
  maxWidth: number, lineHeight: number, align: CanvasTextAlign = "left"): number {
  ctx.textAlign = align;
  const lines = wrapLines(ctx, text, maxWidth);
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight));
  return y + lines.length * lineHeight;
}

function pill(ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
  fontSize: number, fill: string, fg: string): number {
  ctx.font = `bold ${fontSize}px ${SANS}`;
  const w = ctx.measureText(text).width + fontSize * 1.4;
  const h = fontSize * 1.9;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.fillText(text, x + w / 2, y + h / 2 + fontSize * 0.36);
  return w;
}

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, "image/png");
}

/* ---------- 每日运势卡 ---------- */

const PALACE_YI: Record<string, string> = {
  "命宫": "主动行动、展示自己", "兄弟宫": "联络朋友、团队协作", "夫妻宫": "陪伴伴侣、表达心意",
  "子女宫": "亲子时光、创意输出", "财帛宫": "谈钱理财、推进收款", "疾厄宫": "运动养生、规律作息",
  "迁移宫": "外出走动、见新客户", "仆役宫": "请人帮忙、拓展人脉", "官禄宫": "推进项目、争取机会",
  "田宅宫": "整理家居、处理资产", "福德宫": "放松充电、享受生活", "父母宫": "问候长辈、办文书手续",
};
const PALACE_JI: Record<string, string> = {
  "命宫": "冲动决定、硬扛到底", "兄弟宫": "借贷担保、口舌争执", "夫妻宫": "翻旧账、冷战赌气",
  "子女宫": "对晚辈发火、投机取巧", "财帛宫": "大额支出、冲动投资", "疾厄宫": "熬夜透支、忽视小恙",
  "迁移宫": "仓促远行、与人冲突", "仆役宫": "轻信他人、背后议论", "官禄宫": "顶撞上司、跳槽冲动",
  "田宅宫": "大动土木、房产纠纷", "福德宫": "钻牛角尖、过度消费", "父母宫": "与长辈争执、证件疏漏",
};
const STEM_LUCK: Record<string, { color: string; dir: string; num: string; element: string }> = {
  "甲": { color: "青绿", dir: "东方", num: "3、8", element: "木" },
  "乙": { color: "青绿", dir: "东方", num: "3、8", element: "木" },
  "丙": { color: "朱红", dir: "南方", num: "2、7", element: "火" },
  "丁": { color: "朱红", dir: "南方", num: "2、7", element: "火" },
  "戊": { color: "金黄", dir: "中央·西南", num: "5、0", element: "土" },
  "己": { color: "金黄", dir: "中央·西南", num: "5、0", element: "土" },
  "庚": { color: "月白", dir: "西方", num: "4、9", element: "金" },
  "辛": { color: "月白", dir: "西方", num: "4、9", element: "金" },
  "壬": { color: "玄黑·深蓝", dir: "北方", num: "1、6", element: "水" },
  "癸": { color: "玄黑·深蓝", dir: "北方", num: "1、6", element: "水" },
};

export interface DailyContent {
  yi: string[]; ji: string[]; line: string;
  luck: { color: string; dir: string; num: string; element: string };
  basis: string[];
}

export function dailyContent(daily: DailyData): DailyContent {
  const lu = daily.mutagen.find((m) => m.mutagen === "禄");
  const quan = daily.mutagen.find((m) => m.mutagen === "权");
  const ke = daily.mutagen.find((m) => m.mutagen === "科");
  const jiM = daily.mutagen.find((m) => m.mutagen === "忌");
  const yi: string[] = [];
  for (const m of [lu, ke, quan]) {
    const item = m ? PALACE_YI[m.palace] : undefined;
    if (item && !yi.includes(item)) yi.push(item);
  }
  const ji: string[] = [];
  if (jiM && PALACE_JI[jiM.palace]) ji.push(PALACE_JI[jiM.palace]!);
  const theme = PALACE_THEME[daily.palace] ?? "自身状态";
  const line = lu
    ? `流日命宫行至${daily.palace}，${lu.star}化禄入${lu.palace}——今天把力气用在${PALACE_THEME[lu.palace] ?? lu.palace}上，顺势而为。`
    : `流日命宫行至${daily.palace}，今日主题是${theme}，稳扎稳打即是进取。`;
  const stem = daily.stemBranch.slice(0, 1);
  const luck = STEM_LUCK[stem] ?? { color: "金黄", dir: "中央", num: "5", element: "土" };
  const basis = [
    `流日干支 ${daily.stemBranch}（流月 ${daily.monthlyStemBranch} · 流年 ${daily.yearlyStemBranch}）`,
    `流日命宫落在你的本命${daily.palace}（${theme}）`,
    ...daily.mutagen.map((m) => `流日${m.star}化${m.mutagen}入${m.palace}`),
    "宜取化禄/化科/化权落宫主题，忌取化忌落宫主题；幸运提示按流日天干五行（河图数）",
  ];
  return { yi: yi.slice(0, 3), ji: ji.slice(0, 2), line, luck, basis };
}

function drawDailyCard(canvas: HTMLCanvasElement, daily: DailyData, content: DailyContent) {
  const W = 1080, H = 1350;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  cardBase(ctx, W, H);
  const [y = "", mo = "", d = ""] = daily.date.split("-");
  const weekday = ["日", "一", "二", "三", "四", "五", "六"][
    new Date(Number(y), Number(mo) - 1, Number(d)).getDay()] ?? "";
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = `34px ${SANS}`;
  ctx.fillText("每 日 运 势", W / 2, 150);
  ctx.fillStyle = INK;
  ctx.font = `bold 64px ${SERIF}`;
  ctx.fillText(`${y} 年 ${Number(mo)} 月 ${Number(d)} 日`, W / 2, 238);
  ctx.fillStyle = DIM;
  ctx.font = `32px ${SANS}`;
  ctx.fillText(`星期${weekday} · 流日 ${daily.stemBranch} · 流日命宫在${daily.palace}`, W / 2, 300);

  // 一句话
  ctx.fillStyle = GOLD_LT;
  ctx.font = `bold 40px ${SERIF}`;
  let yPos = drawWrapped(ctx, content.line, W / 2, 400, W - 220, 58, "center");

  // 宜 / 忌
  yPos += 46;
  const colW = (W - 220) / 2;
  const drawCol = (title: string, items: string[], x: number, color: string) => {
    ctx.textAlign = "center";
    ctx.fillStyle = color;
    ctx.font = `bold 44px ${SERIF}`;
    ctx.fillText(title, x + colW / 2, yPos);
    ctx.fillStyle = INK;
    ctx.font = `34px ${SANS}`;
    items.forEach((item, i) => {
      drawWrapped(ctx, item, x + colW / 2, yPos + 66 + i * 92, colW - 30, 46, "center");
    });
  };
  drawCol("宜", content.yi.length ? content.yi : ["顺其自然"], 110, cssToken("--good", "#57b58a"));
  drawCol("慎", content.ji.length ? content.ji : ["无特别忌讳"], 110 + colW, cssToken("--ji", "#e0685c"));
  ctx.strokeStyle = cssTokenRgba("--gold", 0.35, "214,188,138");
  ctx.beginPath();
  ctx.moveTo(W / 2, yPos - 36);
  ctx.lineTo(W / 2, yPos + 66 + 2 * 92);
  ctx.stroke();
  yPos += 66 + 3 * 92 + 10;

  // 流日四化
  ctx.textAlign = "center";
  ctx.fillStyle = DIM;
  ctx.font = `30px ${SANS}`;
  ctx.fillText(
    daily.mutagen.map((m) => `${m.star}化${m.mutagen}→${m.palace}`).join("　"),
    W / 2, yPos,
  );
  yPos += 74;

  // 幸运提示
  const luckText = [
    `幸运色 ${content.luck.color}`, `幸运方位 ${content.luck.dir}`, `幸运数字 ${content.luck.num}`,
  ];
  ctx.font = `bold 32px ${SANS}`;
  const widths = luckText.map((t) => ctx.measureText(t).width + 64);
  let x = (W - widths.reduce((s, w) => s + w, 0) - 24) / 2;
  luckText.forEach((t, i) => {
    x += pill(ctx, t, x, yPos, 32, cssTokenRgba("--gold", 0.16, "214,188,138"), GOLD_LT) + 12;
    void i;
  });

  ctx.fillStyle = DIM;
  ctx.font = `26px ${SANS}`;
  ctx.textAlign = "center";
  ctx.fillText("紫微斗数 AI 命理 · 流日推算，传统文化参考", W / 2, H - 96);
}

/* ---------- 命盘海报 / 身份证 ---------- */

const STAR_TITLE: Record<string, string> = {
  "紫微": "帝星坐命 · 统御之才", "天机": "智多星 · 谋定后动", "太阳": "光明显达 · 热忱担当",
  "武曲": "财星坐命 · 刚毅果决", "天同": "福星坐命 · 温和知足", "廉贞": "次桃花 · 刚柔并济",
  "天府": "财库坐命 · 稳重守成", "太阴": "月朗星辉 · 细腻积富", "贪狼": "桃花才艺 · 多才多艺",
  "巨门": "口才立身 · 明辨是非", "天相": "印星佐才 · 正直协调", "天梁": "荫星坐命 · 老成持重",
  "七杀": "将星坐命 · 开创冲锋", "破军": "破而后立 · 敢为人先",
};

export function chartTitle(chart: Chart): { title: string; mingStars: string } {
  const ming = chart.palaces.find((p) => p.name === "命宫");
  const stars = ming?.majorStars.map((s) => s.name) ?? [];
  if (!stars.length) return { title: "借星安命 · 随境而明", mingStars: "命宫无主星，借对宫论" };
  const title = STAR_TITLE[stars[0]!] ?? `${stars[0]}坐命`;
  return {
    title: stars.length > 1 ? `${title.split(" · ")[0]} · ${stars.join("同宫")}` : title,
    mingStars: `${stars.join("、")}坐命宫（${chart.soulPalaceBranch}）`,
  };
}

export interface PosterOptions { showLunar: boolean; showPatterns: boolean; showSihua: boolean }

function drawPoster(canvas: HTMLCanvasElement, chart: Chart, conclusion: string, opts: PosterOptions) {
  const W = 1080, H = 1440;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  cardBase(ctx, W, H);
  const { title, mingStars } = chartTitle(chart);

  // 命宫主星亮星
  const sx = W / 2, sy = 250;
  const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, 130);
  grad.addColorStop(0, cssTokenRgba("--lu", 0.55, "220,188,114"));
  grad.addColorStop(1, cssTokenRgba("--lu", 0, "220,188,114"));
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(sx, sy, 130, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = GOLD_LT;
  ctx.beginPath(); ctx.arc(sx, sy, 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = cssTokenRgba("--gold-bright", 0.7, "242,227,187");
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx - 52, sy); ctx.lineTo(sx + 52, sy);
  ctx.moveTo(sx, sy - 52); ctx.lineTo(sx, sy + 52);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = `32px ${SANS}`;
  ctx.fillText("命 盘 身 份 证", W / 2, 150);
  ctx.fillStyle = INK;
  ctx.font = `bold 76px ${SERIF}`;
  drawWrapped(ctx, title, W / 2, 440, W - 200, 96, "center");
  ctx.fillStyle = DIM;
  ctx.font = `36px ${SANS}`;
  ctx.fillText(`${mingStars} · ${chart.fiveElementsClass}`, W / 2, 540);
  if (opts.showLunar) {
    ctx.fillText(`农历 ${chart.lunarDate} · ${chart.zodiac}／${chart.sign}`, W / 2, 596);
  }

  let yPos = opts.showLunar ? 680 : 640;
  if (opts.showPatterns && chart.patterns.length) {
    ctx.fillStyle = GOLD;
    ctx.font = `30px ${SANS}`;
    ctx.fillText("格 局 徽 章", W / 2, yPos);
    yPos += 28;
    const labels = chart.patterns.map((p) => `✦ ${p.name}格`);
    ctx.font = "bold 36px " + SANS;
    const widths = labels.map((t) => ctx.measureText(t).width + 36 * 1.4);
    let x = (W - widths.reduce((s, w) => s + w, 0) - (labels.length - 1) * 16) / 2;
    labels.forEach((t) => {
      x += pill(ctx, t, x, yPos, 36, GOLD, cssToken("--on-accent", "#171208")) + 16;
    });
    yPos += 110;
  }
  if (opts.showSihua && chart.sihua.length) {
    ctx.fillStyle = DIM;
    ctx.font = `34px ${SANS}`;
    ctx.textAlign = "center";
    ctx.fillText(
      chart.sihua.map((s) => `${s.star}${s.mutagen}→${s.palace}`).join("　"),
      W / 2, yPos + 20,
    );
    yPos += 96;
  }

  // 核心结论
  ctx.strokeStyle = cssTokenRgba("--gold", 0.4, "214,188,138");
  ctx.beginPath();
  ctx.moveTo(160, yPos);
  ctx.lineTo(W - 160, yPos);
  ctx.stroke();
  ctx.fillStyle = GOLD_LT;
  ctx.font = `bold 42px ${SERIF}`;
  drawWrapped(ctx, conclusion, W / 2, yPos + 84, W - 260, 62, "center");

  ctx.fillStyle = DIM;
  ctx.font = `26px ${SANS}`;
  ctx.textAlign = "center";
  ctx.fillText("紫微斗数 AI 命理 · 传统文化参考，不构成重大决策依据", W / 2, H - 96);
}

/* ---------- 问答长图 ---------- */

function drawLongImage(canvas: HTMLCanvasElement, question: string,
  reasoning: Reasoning, chart: Chart, chartB?: Chart) {
  const W = 1080;
  const margin = 96;
  const textW = W - margin * 2;
  // 先用临时画布量高
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) return;
  const blocks: { text: string; font: string; color: string; lh: number; gap: number; align?: CanvasTextAlign }[] = [];
  const { title } = chartTitle(chart);
  blocks.push({ text: chartB ? "紫微斗数 AI 命理 · 双人合盘问答" : "紫微斗数 AI 命理 · 问答记录", font: `30px ${SANS}`, color: GOLD, lh: 42, gap: 18, align: "center" });
  blocks.push({ text: chartB
      ? `甲方${chartTitle(chart).mingStars} × 乙方${chartTitle(chartB).mingStars}`
      : title,
    font: `bold 44px ${SERIF}`, color: INK, lh: 58, gap: 30, align: "center" });
  if (question) blocks.push({ text: `问：${question}`, font: `bold 38px ${SANS}`, color: GOLD_LT, lh: 54, gap: 26 });
  const summary = reasoning.summary || reasoning.conclusion.split("\n")[0] || "";
  if (summary) blocks.push({ text: summary, font: `bold 42px ${SERIF}`, color: GOLD_LT, lh: 62, gap: reasoning.summaryPlain ? 12 : 34 });
  if (reasoning.summaryPlain) blocks.push({
    text: `说人话：${reasoning.summaryPlain}`, font: `36px ${SANS}`, color: INK, lh: 54, gap: 34,
  });
  reasoning.sections.forEach((sec, i) => {
    blocks.push({
      text: `${i + 1}. ${sec.heading}（${sec.tone}）`,
      font: `bold 38px ${SANS}`, color: GOLD_LT, lh: 52, gap: 10,
    });
    if (sec.verdict) blocks.push({ text: sec.verdict, font: `36px ${SANS}`, color: INK, lh: 54, gap: 8 });
    if (sec.body) blocks.push({ text: sec.body, font: `33px ${SANS}`, color: cssToken("--dim", "#b8b2a4"), lh: 52, gap: 10 });
    if (sec.evidence.length) blocks.push({
      text: `依据：${sec.evidence.join("；")}`,
      font: `27px ${SANS}`, color: DIM, lh: 40, gap: 30,
    });
  });
  if (!reasoning.sections.length && reasoning.conclusion) {
    blocks.push({ text: reasoning.conclusion, font: `34px ${SANS}`, color: INK, lh: 54, gap: 30 });
  }
  for (const c of reasoning.cautions) {
    blocks.push({ text: `提醒：${c}`, font: `31px ${SANS}`, color: cssToken("--warn-text", "#f0b48c"), lh: 48, gap: 14 });
  }
  let height = 120;
  for (const b of blocks) {
    measure.font = b.font;
    height += wrapLines(measure, b.text, textW).length * b.lh + b.gap;
  }
  height += 210; // 页脚
  canvas.width = W;
  canvas.height = Math.min(height, 8000);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  cardBase(ctx, W, canvas.height);
  let y = 140;
  for (const b of blocks) {
    ctx.font = b.font;
    ctx.fillStyle = b.color;
    const x = b.align === "center" ? W / 2 : margin;
    y = drawWrapped(ctx, b.text, x, y, textW, b.lh, b.align ?? "left") + b.gap;
  }
  ctx.fillStyle = DIM;
  ctx.font = `26px ${SANS}`;
  ctx.textAlign = "center";
  ctx.fillText("结论由大模型基于知识图谱依据综合推理 · 传统文化参考", W / 2, canvas.height - 110);
  ctx.fillText("不构成医疗、投资、婚嫁等重大决策依据", W / 2, canvas.height - 66);
}

export function LongImageButton({ question, reasoning, chart, chartB }: {
  question: string; reasoning: Reasoning; chart: Chart; chartB?: Chart;
}) {
  const [done, setDone] = useState(false);
  const make = () => {
    const canvas = document.createElement("canvas");
    drawLongImage(canvas, question, reasoning, chart, chartB);
    downloadCanvas(canvas, chartB ? "双人合盘问答长图.png" : "紫微问答长图.png");
    setDone(true);
    setTimeout(() => setDone(false), 2600);
  };
  return (
    <button type="button" onClick={make}
      aria-label={chartB ? "把这次合盘问答生成图文长图并保存为图片" : "把这次问答生成图文长图并保存为图片"}
      className="rounded-full border border-[var(--gold)] px-3 py-1.5 text-[12px] font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)]">
      {done ? "长图已生成 ✓" : chartB ? "生成合盘问答长图" : "生成问答长图"}
    </button>
  );
}

/* ---------- 每日运势卡组件 ---------- */

export function DailyCard({ birth, onAsk }: {
  birth: BirthInput; onAsk?: (q: string) => void;
}) {
  const [daily, setDaily] = useState<DailyData | null>(null);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [saved, setSaved] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let alive = true;
    setDaily(null); setError(false);
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    api.dailyFortune({ ...birth, atDate: today })
      .then((d) => { if (alive) setDaily(d); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [birth, retryKey]);

  const content = daily ? dailyContent(daily) : null;
  useEffect(() => {
    if (daily && content && canvasRef.current) drawDailyCard(canvasRef.current, daily, content);
    // content 由 daily 派生，daily 变化即重绘
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daily]);

  return (
    <section aria-label="每日运势卡"
      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5">
      <h2 className="font-ziwei-serif text-base font-bold">
        每日运势卡 <span className="ml-1 text-[11px] font-normal text-[var(--dim)]">流日推算 · 可保存图片</span>
      </h2>
      {!daily && !error && <p className="mt-3 text-sm text-[var(--dim)]">正在推算今日流日…</p>}
      {error && (
        <div className="mt-3 text-sm">
          <p className="text-[var(--vermillion)]">今日运势推算失败。</p>
          <button type="button" onClick={() => setRetryKey((k) => k + 1)}
            className="mt-1.5 rounded-full border border-[var(--gold)] px-3 py-1 text-[13px] font-bold text-[var(--gold)]">
            重试
          </button>
        </div>
      )}
      {daily && content && (
        <>
          <canvas ref={canvasRef} role="img"
            aria-label={`今日运势卡：${daily.date}，流日${daily.stemBranch}，${content.line}宜${content.yi.join("、")}，慎${content.ji.join("、")}`}
            className="mx-auto mt-3 w-full max-w-[380px] rounded-lg border border-[var(--border)]" />
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            <button type="button"
              onClick={() => {
                if (canvasRef.current) downloadCanvas(canvasRef.current, `每日运势-${daily.date}.png`);
                setSaved(true);
                setTimeout(() => setSaved(false), 2600);
              }}
              className="rounded-full bg-[var(--gold)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]">
              {saved ? "已保存 ✓" : "保存为图片"}
            </button>
            {onAsk && (
              <button type="button" onClick={() => onAsk("结合我的命盘，详细说说我今天的运势和注意事项")}
                className="rounded-full border border-[var(--gold)] px-4 py-2 text-sm font-bold text-[var(--gold)]">
                让 Agent 详解今日
              </button>
            )}
          </div>
          <details className="mt-2.5">
            <summary className="cursor-pointer text-[11px] text-[var(--dim)]">运势依据（透明规则）</summary>
            <ul className="mt-1 space-y-0.5 text-[11px] leading-4 text-[var(--dim)]">
              {content.basis.map((r, i) => <li key={i}>· {r}</li>)}
            </ul>
          </details>
        </>
      )}
    </section>
  );
}

/* ---------- 命盘海报组件 ---------- */

export function PosterCard({ chart, conclusion }: { chart: Chart; conclusion: string }) {
  const [opts, setOpts] = useState<PosterOptions>({
    showLunar: false, showPatterns: true, showSihua: true,
  });
  const [saved, setSaved] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { title } = chartTitle(chart);

  useEffect(() => {
    if (canvasRef.current) drawPoster(canvasRef.current, chart, conclusion, opts);
  }, [chart, conclusion, opts]);

  const toggle = (key: keyof PosterOptions, label: string) => (
    <button type="button" role="switch" aria-checked={opts[key]}
      aria-label={`海报${label}${opts[key] ? "已显示" : "已隐藏"}`}
      onClick={() => setOpts((o) => ({ ...o, [key]: !o[key] }))}
      className="flex items-center gap-1.5 text-[12px] text-[var(--dim)]">
      <span aria-hidden="true"
        className={`relative inline-block h-5 w-9 rounded-full transition-colors ${opts[key] ? "bg-[var(--gold)]" : "bg-[var(--surface-2)] ring-1 ring-[var(--border)]"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full transition-all ${opts[key] ? "left-[18px] bg-[var(--on-accent)]" : "left-0.5 bg-[var(--dim)]"}`} />
      </span>
      {label}
    </button>
  );

  return (
    <section aria-label="命盘海报"
      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5">
      <h2 className="font-ziwei-serif text-base font-bold">
        命盘身份证 <span className="ml-1 text-[11px] font-normal text-[var(--dim)]">主星称号 · 格局徽章 · 可下载</span>
      </h2>
      <canvas ref={canvasRef} role="img"
        aria-label={`命盘海报：${title}，${conclusion}`}
        className="mx-auto mt-3 w-full max-w-[380px] rounded-lg border border-[var(--border)]" />
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        {toggle("showLunar", "显示农历生日")}
        {toggle("showPatterns", "格局徽章")}
        {toggle("showSihua", "生年四化")}
      </div>
      <p className="mt-1.5 text-center text-[11px] text-[var(--dim)]">
        默认不含完整出生信息；农历生日默认隐藏，打开前想清楚再分享。
      </p>
      <div className="mt-2.5 text-center">
        <button type="button"
          onClick={() => {
            if (canvasRef.current) downloadCanvas(canvasRef.current, "命盘身份证.png");
            setSaved(true);
            setTimeout(() => setSaved(false), 2600);
          }}
          className="rounded-full bg-[var(--gold)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]">
          {saved ? "已保存 ✓" : "下载海报图片"}
        </button>
      </div>
    </section>
  );
}

/* ---------- 合盘海报：双人版（合盘模式下替代单人命盘身份证） ---------- */

function drawHemingPoster(canvas: HTMLCanvasElement, chartA: Chart, chartB: Chart, conclusion: string) {
  const W = 1080, H = 1440;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  cardBase(ctx, W, H);
  const compat = computeCompatibility(chartA, chartB);
  const a = chartTitle(chartA), b = chartTitle(chartB);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = `32px ${SANS}`;
  ctx.fillText("双 人 合 盘", W / 2, 150);
  ctx.fillStyle = GOLD_LT;
  ctx.font = `bold 150px ${SERIF}`;
  ctx.fillText(String(compat.overall), W / 2, 360);
  ctx.fillStyle = DIM;
  ctx.font = `32px ${SANS}`;
  ctx.fillText("契合度参考分（透明规则，非断言）", W / 2, 420);
  ctx.fillStyle = INK;
  ctx.font = `bold 44px ${SERIF}`;
  drawWrapped(ctx, `甲方 ${a.mingStars}`, W / 2, 540, W - 200, 60, "center");
  drawWrapped(ctx, `乙方 ${b.mingStars}`, W / 2, 620, W - 200, 60, "center");
  ctx.font = `34px ${SANS}`;
  ctx.fillStyle = DIM;
  ctx.fillText(compat.dims.map((d) => `${d.name} ${d.score}`).join("　"), W / 2, 720);
  ctx.strokeStyle = cssTokenRgba("--gold", 0.4, "214,188,138");
  ctx.beginPath(); ctx.moveTo(160, 800); ctx.lineTo(W - 160, 800); ctx.stroke();
  ctx.fillStyle = GOLD_LT;
  ctx.font = `bold 42px ${SERIF}`;
  drawWrapped(ctx, conclusion, W / 2, 884, W - 260, 62, "center");
  ctx.fillStyle = DIM;
  ctx.font = `26px ${SANS}`;
  ctx.fillText("紫微斗数 AI 命理 · 只谈相处倾向，不作婚嫁断言", W / 2, H - 96);
}

export function HemingPosterCard({ chartA, chartB, conclusion }: {
  chartA: Chart; chartB: Chart; conclusion: string;
}) {
  const [saved, setSaved] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvasRef.current) drawHemingPoster(canvasRef.current, chartA, chartB, conclusion);
  }, [chartA, chartB, conclusion]);
  return (
    <section aria-label="合盘海报"
      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5">
      <h2 className="font-ziwei-serif text-base font-bold">
        合盘海报 <span className="ml-1 text-[11px] font-normal text-[var(--dim)]">双人契合度 · 双方命宫主星 · 可下载</span>
      </h2>
      <canvas ref={canvasRef} role="img"
        aria-label={`合盘海报：甲方${chartTitle(chartA).mingStars}，乙方${chartTitle(chartB).mingStars}，${conclusion}`}
        className="mx-auto mt-3 w-full max-w-[380px] rounded-lg border border-[var(--border)]" />
      <p className="mt-1.5 text-center text-[11px] text-[var(--dim)]">
        不含双方出生日期；契合度为透明规则参考分，不是关系成败的断言。
      </p>
      <div className="mt-2.5 text-center">
        <button type="button"
          onClick={() => {
            if (canvasRef.current) downloadCanvas(canvasRef.current, "双人合盘海报.png");
            setSaved(true);
            setTimeout(() => setSaved(false), 2600);
          }}
          className="rounded-full bg-[var(--gold)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]">
          {saved ? "已保存 ✓" : "下载合盘海报"}
        </button>
      </div>
    </section>
  );
}

/* ---------- 合盘卡：双盘 + 连线 + 雷达 + Agent 入口 ---------- */

export type HemingFocus = "overview" | "love" | "communication" | "wealth" | "yearly";
const HEMING_CHIPS: { focus: HemingFocus; label: string }[] = [
  { focus: "overview", label: "合盘总览" },
  { focus: "love", label: "感情契合" },
  { focus: "communication", label: "沟通方式" },
  { focus: "wealth", label: "财运互助" },
  { focus: "yearly", label: "今年相处运势" },
];
const LINE_COLOR: Record<CrossLine["kind"], string> = {
  match: "var(--gold-bright)", lu: "var(--ke-bright)", ji: "var(--ji)", ke: "var(--ke-bright)", quan: "var(--quan)",
};

export function HemingCard({ chartA, chartB, pending, onAnalyze, onSelectPalaceA }: {
  chartA: Chart; chartB: Chart; pending: boolean;
  onAnalyze: (focus: HemingFocus, label: string) => void;
  onSelectPalaceA: (name: string) => void;
}) {
  const compat = computeCompatibility(chartA, chartB);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<{ d: string; color: string; label: string }[]>([]);

  useEffect(() => {
    const measure = () => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const base = wrap.getBoundingClientRect();
      const center = (side: string, palace: string) => {
        const el = wrap.querySelector(`[data-hemin="${side}-${palace}"]`);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2 };
      };
      const next: { d: string; color: string; label: string }[] = [];
      for (const line of compat.lines) {
        const from = center(line.fromSide, line.fromPalace);
        const to = center(line.toSide, line.toPalace);
        if (!from || !to) continue;
        const bend = Math.max(30, Math.abs(to.x - from.x) / 3);
        const dir = to.x >= from.x ? 1 : -1;
        next.push({
          d: `M ${from.x} ${from.y} C ${from.x + bend * dir} ${from.y}, ${to.x - bend * dir} ${to.y}, ${to.x} ${to.y}`,
          color: LINE_COLOR[line.kind], label: line.label,
        });
      }
      setPaths(next);
    };
    const raf = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    const t = setTimeout(measure, 350);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      window.removeEventListener("resize", measure);
    };
    // compat 由双盘派生，盘不变则连线不变
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartA, chartB]);

  const scoresA = scorePalaces(chartA);
  const scoresB = scorePalaces(chartB);
  const highlight = new Set(["夫妻宫", "命宫", "福德宫"]);

  return (
    <section aria-label="双人合盘"
      className="rounded-[var(--radius)] border border-[var(--gold)]/50 bg-[var(--surface)] px-4 py-3.5">
      <h2 className="font-ziwei-serif text-base font-bold">
        双人合盘 <span className="ml-1 text-[11px] font-normal text-[var(--dim)]">
          夫妻宫互照 · 四化互入 · 契合度参考分
        </span>
      </h2>

      <div className="mt-3 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div ref={wrapRef} className="relative">
          <div className="grid gap-4 sm:grid-cols-2">
            <MiniChart title="甲方命盘" subtitle={`${chartTitle(chartA).title} · ${chartA.fiveElementsClass}`}
              chart={chartA} mode="natal" yearEntry={null} heatOn={false}
              palaceScores={scoresA} onSelectPalace={onSelectPalaceA}
              dataPrefix="a" highlightPalaces={highlight} />
            <MiniChart title="乙方命盘" subtitle={`${chartTitle(chartB).title} · ${chartB.fiveElementsClass}`}
              chart={chartB} mode="natal" yearEntry={null} heatOn={false}
              palaceScores={scoresB} onSelectPalace={() => undefined}
              dataPrefix="b" highlightPalaces={highlight} />
          </div>
          <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 h-full w-full">
            {paths.map((p, i) => (
              <g key={i}>
                <path d={p.d} fill="none" stroke={p.color} strokeWidth="2"
                  strokeDasharray="5 4" opacity="0.75" className="flow-line" />
              </g>
            ))}
          </svg>
        </div>

        <div>
          <RadarChart dims={compat.dims} overall={compat.overall} />
          <ul className="mt-1 space-y-1 text-[12px] leading-5 text-[var(--dim)]">
            {compat.notes.map((n, i) => <li key={i}>· {n}</li>)}
          </ul>
        </div>
      </div>

      <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5">
        <p className="text-[12px] font-bold text-[var(--gold)]">连线标注（盘面虚线）</p>
        <ul className="mt-1 grid gap-x-4 gap-y-0.5 text-[12px] leading-5 sm:grid-cols-2">
          {compat.lines.map((l, i) => (
            <li key={i} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block w-4 shrink-0 border-t-2 border-dashed"
                style={{ borderColor: LINE_COLOR[l.kind] }} />
              {l.label}
            </li>
          ))}
          {compat.lines.length === 0 && (
            <li className="text-[var(--dim)]">无互照命中且无化禄/化忌互入，星性互动较平淡。</li>
          )}
        </ul>
        <p className="mt-1.5 text-[11px] leading-4 text-[var(--dim)]">
          金线=夫妻宫互照，绿线=化禄互入（添顺遂），红线=化忌互入（课题所在）。
          高亮宫位为命宫、夫妻宫、福德宫（双宫联参）。
        </p>
      </div>

      <details className="mt-2.5">
        <summary className="cursor-pointer text-[12px] text-[var(--dim)]">
          契合度评分依据（透明规则，参考非断言）
        </summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {compat.dims.map((d) => (
            <div key={d.name} className="rounded-lg bg-[var(--bg)] px-2.5 py-2">
              <p className="text-[12px] font-bold">{d.name} {d.score} 分</p>
              <ul className="mt-0.5 space-y-0.5 text-[11px] leading-4 text-[var(--dim)]">
                {d.reasons.map((r, i) => <li key={i}>· {r}</li>)}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] leading-4 text-[var(--dim)]">
          评分由互照、双方宫位热力、命宫五行生克、四化互入逐项加减，只帮你看互动结构，
          不是关系成败的断言；深入判断请让 Agent 结合图谱合盘依据分析。
        </p>
      </details>

      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="合盘分析功能">
        {HEMING_CHIPS.map((c) => (
          <button key={c.focus} type="button" disabled={pending}
            onClick={() => onAnalyze(c.focus, c.label)}
            className="rounded-full border border-[var(--gold)] px-3 py-1.5 text-sm font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)] disabled:opacity-50">
            {c.label}
          </button>
        ))}
      </div>
    </section>
  );
}
