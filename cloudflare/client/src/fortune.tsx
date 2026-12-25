// 二期理解力包：大限流年时间轴 / 人生K线 / 吉凶热力 / 双盘对照。
// 评分是透明的规则参考分（非断言）：宫位热力由主星亮度、吉煞星、生年四化
// 落点加减而成；大限分在此基础上叠加三方四正均分与大限四化落宫；
// 流年分再叠加流年四化落宫。每项加减都列出理由，用户可核对。
import { useState } from "react";
import type { ApiResponse } from "./api";
import type { api } from "./api";

export type Chart = ApiResponse<typeof api, "castChart">["chart"];
export type Timeline = ApiResponse<typeof api, "fortuneTimeline">;
export type FortuneDecade = Timeline["decades"][number];
export type FortuneYear = Timeline["years"][number];

export const MUTAGEN_SEQ = ["禄", "权", "科", "忌"] as const;
const MUTAGEN_PILL: Record<string, string> = {
  "禄": "bg-[var(--lu)] text-[var(--on-lu)]", "权": "bg-[var(--quan)] text-[var(--on-quan)]",
  "科": "bg-[var(--ke)] text-white", "忌": "bg-[var(--vermillion)] text-white",
};
const MUTAGEN_COLOR: Record<string, string> = {
  "禄": "var(--lu)", "权": "var(--quan)", "科": "var(--ke-bright)", "忌": "var(--ji)",
};
const GRID_BRANCHES = ["巳", "午", "未", "申", "辰", "酉", "卯", "戌", "寅", "丑", "子", "亥"];
const BRANCH_ORDER = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const PALACE_SEQ = ["命宫", "兄弟宫", "夫妻宫", "子女宫", "财帛宫", "疾厄宫",
  "迁移宫", "仆役宫", "官禄宫", "田宅宫", "福德宫", "父母宫"];
const PALACE_THEME: Record<string, string> = {
  "命宫": "自身状态", "兄弟宫": "手足合伙", "夫妻宫": "感情婚姻", "子女宫": "子女缘分",
  "财帛宫": "财运", "疾厄宫": "健康体质", "迁移宫": "外出发展", "仆役宫": "人际团队",
  "官禄宫": "事业", "田宅宫": "家宅资产", "福德宫": "精神享受", "父母宫": "长辈文书",
};

/* ---------- 透明参考评分 ---------- */

const LUCKY_STARS = new Set(["左辅", "右弼", "文昌", "文曲", "天魁", "天钺", "禄存", "天马"]);
const SHA_STARS = new Set(["擎羊", "陀罗", "火星", "铃星", "地空", "地劫"]);
const BRIGHTNESS_SCORE: Record<string, number> = {
  "庙": 8, "旺": 6, "得": 3, "利": 1, "平": 0, "不": -3, "陷": -6,
};
const clampScore = (n: number) => Math.max(5, Math.min(95, Math.round(n)));
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export function scoreLevel(score: number): string {
  if (score >= 68) return "偏强";
  if (score >= 55) return "较顺";
  if (score >= 45) return "平稳";
  if (score >= 35) return "偏弱";
  return "需留意";
}

export interface PalaceScore { palace: string; score: number; level: string; reasons: string[] }

/** 宫位吉凶热力：基准 50，主星亮度、吉星/煞星、生年四化落点逐项加减。 */
export function scorePalaces(chart: Chart): Map<string, PalaceScore> {
  const out = new Map<string, PalaceScore>();
  for (const p of chart.palaces) {
    let score = 50;
    const reasons: string[] = ["基准 50 分"];
    if (p.majorStars.length === 0) {
      score -= 4;
      reasons.push("无主星借对宫 −4");
    }
    for (const s of p.majorStars) {
      const v = s.brightness ? BRIGHTNESS_SCORE[s.brightness] ?? 0 : 0;
      if (v !== 0) {
        score += v;
        reasons.push(`${s.name}${s.brightness} ${signed(v)}`);
      }
    }
    for (const s of p.minorStars) {
      if (LUCKY_STARS.has(s.name)) { score += 4; reasons.push(`吉星${s.name} +4`); }
      else if (SHA_STARS.has(s.name)) { score -= 5; reasons.push(`煞星${s.name} −5`); }
    }
    for (const s of [...p.majorStars, ...p.minorStars]) {
      if (!s.mutagen) continue;
      const v = s.mutagen === "禄" ? 10 : s.mutagen === "权" ? 7 : s.mutagen === "科" ? 6 : -12;
      score += v;
      reasons.push(`生年${s.name}化${s.mutagen}入此宫 ${signed(v)}`);
    }
    const final = clampScore(score);
    out.set(p.name, { palace: p.name, score: final, level: scoreLevel(final), reasons });
  }
  return out;
}

/** 热力底色：与宫位底色实色混合（不再混透明发灰发浅），五档深浅与色相都拉开——
    偏强深绿、较顺浅一档绿、平稳暖灰、偏弱橙棕、需留意朱红；
    混合比控制在文字（主星/辅星/小字）仍可读的范围，深浅主题都成立。 */
export function heatTint(score: number): string {
  if (score >= 68) return "color-mix(in srgb, var(--good) 36%, var(--surface))";
  if (score >= 55) return "color-mix(in srgb, var(--good) 21%, var(--surface))";
  if (score >= 45) return "color-mix(in srgb, var(--dim) 27%, var(--surface))";
  if (score >= 35) return "color-mix(in srgb, var(--warn-text) 33%, var(--surface))";
  return "color-mix(in srgb, var(--ji) 37%, var(--surface))";
}
export function heatChip(score: number): string {
  if (score >= 68)
    return "bg-[color-mix(in_srgb,var(--good)_52%,var(--surface))] text-[var(--text)] ring-1 ring-[var(--good)]";
  if (score >= 55)
    return "bg-[color-mix(in_srgb,var(--good)_34%,var(--surface))] text-[var(--text)]";
  if (score >= 45)
    return "bg-[color-mix(in_srgb,var(--dim)_38%,var(--surface))] text-[var(--text)]";
  if (score >= 35)
    return "bg-[color-mix(in_srgb,var(--warn-text)_46%,var(--surface))] text-[var(--text)]";
  return "bg-[color-mix(in_srgb,var(--ji)_50%,var(--surface))] text-[var(--text)] ring-1 ring-[var(--ji)]";
}

export interface MutagenLanding { star: string; mutagen: string; palace: string }

/** 把一组四化星（禄权科忌序）定位回本命盘落宫。 */
export function locateMutagen(chart: Chart, stars: string[]): MutagenLanding[] {
  return stars.flatMap((star, i) => {
    const mutagen = MUTAGEN_SEQ[i];
    if (!mutagen) return [];
    const palace = chart.palaces.find((p) =>
      [...p.majorStars, ...p.minorStars].some((s) => s.name === star))?.name;
    return palace ? [{ star, mutagen, palace }] : [];
  });
}

const KEY_PALACES = new Set(["命宫", "官禄宫", "财帛宫", "疾厄宫"]);
/** 四化落宫的加减分（大限/流年共用，流年再乘 0.7 权重）。 */
export function mutagenEffect(landings: MutagenLanding[], label: string): { points: number; reasons: string[] } {
  let points = 0;
  const reasons: string[] = [];
  for (const l of landings) {
    const key = KEY_PALACES.has(l.palace);
    const v = l.mutagen === "禄" ? (key ? 10 : 8)
      : l.mutagen === "权" ? (key ? 8 : 6)
      : l.mutagen === "科" ? (key ? 6 : 5)
      : (key ? -12 : -8);
    points += v;
    reasons.push(`${label}${l.star}化${l.mutagen}入${l.palace}（${PALACE_THEME[l.palace] ?? ""}）${signed(v)}`);
  }
  return { points, reasons };
}

function trineNames(chart: Chart, palaceName: string): string[] {
  const focus = chart.palaces.find((p) => p.name === palaceName);
  if (!focus) return [];
  const idx = BRANCH_ORDER.indexOf(focus.branch);
  if (idx < 0) return [];
  return [6, 4, 8]
    .map((off) => BRANCH_ORDER[(idx + off) % 12])
    .map((branch) => chart.palaces.find((p) => p.branch === branch)?.name)
    .filter((n): n is string => !!n);
}

export interface DecadeScore { decade: FortuneDecade; score: number; reasons: string[] }

/** 大限参考分 = 50 + (大限宫热力−50)×0.6 + (三方四正均分−50)×0.25 + 大限四化落宫加减。 */
export function scoreDecades(
  chart: Chart, timeline: Timeline, palaceScores: Map<string, PalaceScore>,
): DecadeScore[] {
  return timeline.decades.map((decade) => {
    const heat = palaceScores.get(decade.palace)?.score ?? 50;
    const trine = trineNames(chart, decade.palace)
      .map((n) => palaceScores.get(n)?.score ?? 50);
    const trineAvg = trine.length ? trine.reduce((a, b) => a + b, 0) / trine.length : 50;
    const eff = mutagenEffect(locateMutagen(chart, decade.mutagen), "大限");
    const score = clampScore(50 + (heat - 50) * 0.6 + (trineAvg - 50) * 0.25 + eff.points);
    return {
      decade, score,
      reasons: [
        `大限行至本命${decade.palace}，该宫热力 ${heat} 分（权重 0.6）`,
        `三方四正宫位热力均分 ${Math.round(trineAvg)} 分（权重 0.25）`,
        ...eff.reasons,
      ],
    };
  });
}

/** 流年参考分 = 所处大限分 + 流年四化落宫加减 ×0.7。 */
export function scoreYear(
  chart: Chart, year: FortuneYear, decadeScore: number | null,
): { score: number; reasons: string[] } {
  const eff = mutagenEffect(locateMutagen(chart, year.mutagen), "流年");
  const base = decadeScore ?? 50;
  return {
    score: clampScore(base + eff.points * 0.7),
    reasons: [`所处大限参考分 ${base} 分`, ...eff.reasons.map((r) => `${r}（流年权重 0.7）`)],
  };
}

export const SCORE_DISCLAIMER =
  "参考评分由透明规则算出（主星亮度、吉煞星、四化落宫逐项加减，依据可展开核对），只帮你一眼看强弱分布，不是命运断言；具体判断请让 Agent 结合图谱依据分析。";

/* ---------- 通用小件 ---------- */

export function ScoreBadge({ score, suffix = "分" }: { score: number; suffix?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${heatChip(score)}`}>
      {score}{suffix} · {scoreLevel(score)}
    </span>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label}
      onClick={() => onChange(!on)}
      className="flex shrink-0 items-center gap-1.5 text-[12px] text-[var(--dim)]">
      <span aria-hidden="true"
        className={`relative inline-block h-5 w-9 rounded-full transition-colors ${on ? "bg-[var(--gold)]" : "bg-[var(--surface-2)] ring-1 ring-[var(--border)]"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full transition-all ${on ? "left-[18px] bg-[var(--on-accent)]" : "left-0.5 bg-[var(--dim)]"}`} />
      </span>
      {label}
    </button>
  );
}

export function HeatLegend() {
  const items: [number, string][] = [[75, "偏强"], [60, "较顺"], [50, "平稳"], [40, "偏弱"], [25, "需留意"]];
  return (
    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-[var(--dim)]" aria-label="吉凶热力图例">
      {items.map(([score, label]) => (
        <span key={label} className="flex items-center gap-1">
          <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm ring-1 ring-[var(--text)]/35"
            style={{ backgroundColor: heatTint(score) }} />
          {label}
        </span>
      ))}
      <span>数字为宫位参考分，点宫位看加减依据</span>
    </p>
  );
}

function MutagenChips({ landings, prefix }: { landings: MutagenLanding[]; prefix: string }) {
  return (
    <p className="flex flex-wrap gap-1.5">
      {landings.map((l) => (
        <span key={`${l.star}${l.mutagen}`}
          className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px]">
          <span className={`mr-1 rounded px-1 font-bold ${MUTAGEN_PILL[l.mutagen] ?? ""}`}>{prefix}{l.mutagen}</span>
          {l.star}化{l.mutagen}→{l.palace}
        </span>
      ))}
    </p>
  );
}

/* ---------- 1. 大限流年时间轴 ---------- */

export interface TimelineLedgerEntry {
  id: string; claim: string; status: "pending" | "hit" | "partial" | "miss";
  windowStart?: string; windowEnd?: string; dueDate: string;
}
export function TimelineCard({ chart, timeline, error, onRetry, selectedYear, onSelectYear,
  overlayOn, onOverlayChange, pending, onAnalyzeYear, onShowDual, palaceScores,
  ledgerEntries = [], onOpenLedger, onSelectMonth }: {
  chart: Chart; timeline: Timeline | null; error: boolean; onRetry: () => void;
  selectedYear: number; onSelectYear: (year: number) => void;
  overlayOn: boolean; onOverlayChange: (v: boolean) => void;
  pending: boolean; onAnalyzeYear: (year: number) => void; onShowDual: () => void;
  palaceScores: Map<string, PalaceScore>;
  ledgerEntries?: TimelineLedgerEntry[];
  onOpenLedger?: () => void;
  onSelectMonth?: (year: number, lunarMonth: number) => void;
}) {
  const [monthsOpen, setMonthsOpen] = useState(false);
  const [pickedMonth, setPickedMonth] = useState(0);
  const yearEntry = timeline?.years.find((y) => y.year === selectedYear);
  const decadeScores = timeline ? scoreDecades(chart, timeline, palaceScores) : [];
  const currentDecade = timeline?.decades.find(
    (d) => timeline.currentYear >= d.startYear && timeline.currentYear <= d.endYear);
  const selectedDecade = timeline?.decades.find(
    (d) => selectedYear >= d.startYear && selectedYear <= d.endYear);
  const decadeScore = decadeScores.find((s) => s.decade === selectedDecade)?.score ?? null;
  const yearScore = yearEntry ? scoreYear(chart, yearEntry, decadeScore) : null;
  const landings = yearEntry ? locateMutagen(chart, yearEntry.mutagen) : [];
  // 应期日历：所选大限内逐年流年点 + 确定性关键应期标记
  // （流年四化落入命/官/财/夫妻/疾厄，或化忌落入任一宫，逐项列依据）
  const decadeYears = timeline && selectedDecade
    ? timeline.years.filter((y) => y.year >= selectedDecade.startYear && y.year <= selectedDecade.endYear)
    : [];
  const keyMarks = decadeYears.flatMap((y) => {
    const hits = locateMutagen(chart, y.mutagen).filter(
      (l) => KEY_PALACES.has(l.palace) || l.palace === "夫妻宫" || l.mutagen === "忌");
    return hits.length ? [{ year: y.year, hits }] : [];
  });
  const keyYearSet = new Set(keyMarks.map((k) => k.year));
  const todayStr = new Date().toISOString().slice(0, 10);
  const yearLedger = ledgerEntries.filter((e) => {
    const start = (e.windowStart ?? e.dueDate).slice(0, 4);
    const end = (e.windowEnd ?? e.dueDate).slice(0, 4);
    return String(selectedYear) >= start && String(selectedYear) <= end;
  });
  const ledgerState = (e: TimelineLedgerEntry) => e.status !== "pending"
    ? ({ hit: "已回访·应验", partial: "已回访·部分应验", miss: "已回访·未应验" } as const)[e.status]
    : (e.windowEnd ?? e.dueDate) <= todayStr ? "已到期·待回访" : "待回访";

  const pickDecade = (d: FortuneDecade) => {
    if (!timeline) return;
    if (selectedYear >= d.startYear && selectedYear <= d.endYear) return;
    onSelectYear(timeline.currentYear >= d.startYear && timeline.currentYear <= d.endYear
      ? timeline.currentYear : d.startYear);
  };

  return (
    <section aria-label="大限流年时间轴"
      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-ziwei-serif text-sm font-bold">
          应期日历 · 人生时间轴 <span className="ml-1 text-[11px] font-normal text-[var(--dim)]">大限分段 · 流年点 · 展开流月 · 账本挂轴</span>
        </h2>
        <Switch on={overlayOn} onChange={onOverlayChange} label="盘面叠加流年四化" />
      </div>

      {!timeline && !error && (
        <p className="mt-3 text-sm text-[var(--dim)]" aria-live="polite">正在推算大限与逐年流年…</p>
      )}
      {error && (
        <div className="mt-3 text-sm">
          <p className="text-[var(--vermillion)]">时间轴推算失败。</p>
          <button type="button" onClick={onRetry}
            className="mt-1.5 rounded-full border border-[var(--gold)] px-3 py-1 text-[13px] font-bold text-[var(--gold)]">
            重试
          </button>
        </div>
      )}

      {timeline && (
        <>
          <div className="mt-2.5 grid grid-cols-4 gap-1" role="group" aria-label="大限分段">
            {decadeScores.map(({ decade: d, score }) => {
              const isCurrent = d === currentDecade;
              const isSelected = d === selectedDecade;
              return (
                <button key={d.palace + d.range[0]} type="button" onClick={() => pickDecade(d)}
                  aria-pressed={isSelected}
                  aria-label={`大限${d.range[0]}到${d.range[1]}岁，行至${d.palace}，${d.startYear}到${d.endYear}年，参考分${score}${isCurrent ? "，当前大限" : ""}`}
                  className={`relative rounded-lg border px-1 py-1.5 text-center transition-colors ${isSelected
                    ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                    : isCurrent
                      ? "border-[var(--gold)] bg-[var(--surface-2)] text-[var(--gold)]"
                      : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--gold)]"}`}>
                  <span className="block text-[12px] leading-4">{d.palace.replace("宫", "")}限</span>
                  <span className={`block text-[10px] leading-3.5 ${isSelected ? "" : "text-[var(--dim)]"}`}>
                    {d.range[0]}–{d.range[1]}岁 · {score}分
                  </span>
                  {isCurrent && (
                    <span className={`absolute -top-1.5 right-1 rounded-full px-1 text-[9px] font-bold ${isSelected ? "bg-[var(--on-accent)] text-[var(--gold)]" : "bg-[var(--gold)] text-[var(--on-accent)]"}`}>
                      当前
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button type="button" aria-label="上一年"
              onClick={() => onSelectYear(Math.max(timeline.birthYear, selectedYear - 1))}
              className="h-9 w-9 shrink-0 rounded-full border border-[var(--border)] text-base hover:border-[var(--gold)]">−</button>
            <input type="range" className="year-slider min-w-0 flex-1"
              aria-label="选择年份（拖动查看该年流年）"
              min={timeline.birthYear} max={timeline.birthYear + 120} step={1}
              value={selectedYear}
              onChange={(e) => onSelectYear(Number(e.target.value))} />
            <button type="button" aria-label="下一年"
              onClick={() => onSelectYear(Math.min(timeline.birthYear + 120, selectedYear + 1))}
              className="h-9 w-9 shrink-0 rounded-full border border-[var(--border)] text-base hover:border-[var(--gold)]">+</button>
          </div>
          <p className="mt-0.5 flex justify-between text-[10px] text-[var(--dim)]">
            <span>{timeline.birthYear} 出生</span>
            <button type="button" onClick={() => onSelectYear(timeline.currentYear)}
              className="font-bold text-[var(--gold)]">
              回到今年 {timeline.currentYear}
            </button>
            <span>{timeline.birthYear + 120}</span>
          </p>

          {decadeYears.length > 0 && (
            <div className="mt-2.5">
              <p className="text-[11px] font-bold text-[var(--dim)]">
                {selectedDecade?.palace}大限逐年流年点（金点=关键应期年，点年份投影主盘）
              </p>
              <div className="mt-1.5 grid grid-cols-5 gap-1 sm:grid-cols-10" role="group" aria-label="大限内逐年流年">
                {decadeYears.map((y) => (
                  <button key={y.year} type="button" onClick={() => onSelectYear(y.year)}
                    aria-pressed={y.year === selectedYear}
                    aria-label={`${y.year}年流年${y.stemBranch}${keyYearSet.has(y.year) ? "，关键应期年" : ""}${y.year === timeline.currentYear ? "，今年" : ""}`}
                    className={`relative rounded-lg border px-1 py-1.5 text-center text-[12px] tabular-nums transition-colors ${y.year === selectedYear
                      ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                      : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--gold)]"}`}>
                    {y.year}
                    {keyYearSet.has(y.year) && (
                      <span aria-hidden="true" className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${y.year === selectedYear ? "bg-[var(--on-accent)]" : "bg-[var(--gold)]"}`} />
                    )}
                    {y.year === timeline.currentYear && (
                      <span className="block text-[9px] leading-3">今年</span>
                    )}
                  </button>
                ))}
              </div>
              {keyMarks.length > 0 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-[11px] font-bold text-[var(--gold)]">
                    本大限关键应期 {keyMarks.length} 年（确定性标记，展开看依据）
                  </summary>
                  <ul className="mt-1 space-y-1">
                    {keyMarks.map((k) => (
                      <li key={k.year}>
                        <button type="button" onClick={() => onSelectYear(k.year)}
                          className="text-left text-[12px] leading-5 text-[var(--dim)] hover:text-[var(--gold)]">
                          <span className="font-bold text-[var(--text)]">{k.year} 年</span>
                          {" · "}{k.hits.map((h) => `流年${h.star}化${h.mutagen}入${h.palace}`).join("、")}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-[10px] leading-4 text-[var(--dim)]">
                    标记口径：流年四化落入命宫/官禄/财帛/夫妻/疾厄，或化忌落入任一宫；只标触发点，不作吉凶断言。
                  </p>
                </details>
              )}
            </div>
          )}

          <div className="mt-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5">
            <p className="flex flex-wrap items-center gap-2 text-[12px] font-bold">
              账本挂轴 · {selectedYear} 年
              <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] text-[var(--dim)]">{yearLedger.length} 条</span>
              {onOpenLedger && (
                <button type="button" onClick={onOpenLedger}
                  className="ml-auto text-[12px] font-bold text-[var(--gold)]">打开预测账本 →</button>
              )}
            </p>
            {yearLedger.length === 0 ? (
              <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">这一年应期窗口内没有账本断语。解读要点可「记入账本」，到期后在这里回访对照。</p>
            ) : (
              <ul className="mt-1.5 space-y-1.5">
                {yearLedger.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[12px] leading-5">
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${e.status === "hit"
                      ? "bg-[var(--ke)] text-white" : e.status === "miss"
                        ? "bg-[var(--vermillion)] text-white" : e.status === "partial"
                          ? "bg-[var(--gold)] text-[var(--on-accent)]"
                          : (e.windowEnd ?? e.dueDate) <= todayStr
                            ? "bg-[var(--vermillion)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                      {ledgerState(e)}
                    </span>
                    <span className="min-w-0 flex-1">{e.claim}</span>
                    <span className="shrink-0 tabular-nums text-[var(--dim)]">{e.windowStart ?? ""} 至 {e.windowEnd ?? e.dueDate}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {yearEntry && (
            <div className="mt-2.5 rounded-lg border border-[var(--gold)]/40 bg-[var(--surface-2)] px-3 py-2.5">
              <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-ziwei-serif text-lg font-black">{selectedYear} 年</span>
                <span className="text-[13px] text-[var(--dim)]">
                  流年{yearEntry.stemBranch || "—"} · 虚岁{yearEntry.age}
                  {selectedDecade && <> · {selectedDecade.palace}大限 {selectedDecade.range[0]}–{selectedDecade.range[1]}岁</>}
                  {selectedYear === timeline.currentYear && <span className="ml-1 font-bold text-[var(--gold)]">今年</span>}
                </span>
                {yearScore && <ScoreBadge score={yearScore.score} />}
              </p>
              <div className="mt-1.5">
                {landings.length > 0
                  ? <MutagenChips landings={landings} prefix="年" />
                  : <p className="text-[12px] text-[var(--dim)]">该年流年四化数据不可用。</p>}
              </div>
              <p className="mt-1.5 text-[11px] leading-4 text-[var(--dim)]">
                {overlayOn
                  ? "上方主命盘已叠加该年流年四化（年禄/年权/年科/年忌）、流年命宫金框与大限徽章，拖动年份实时同步。"
                  : "开启「盘面叠加流年四化」后，上方主命盘会标出该年四化落宫。"}
                流年以农历年计，年份指公历年份对应的流年。
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button type="button" disabled={pending} onClick={() => onAnalyzeYear(selectedYear)}
                  className="rounded-full bg-[var(--gold)] px-3 py-1.5 text-[13px] font-bold text-[var(--on-accent)] disabled:opacity-50">
                  分析 {selectedYear} 年运势
                </button>
                <button type="button" onClick={onShowDual}
                  className="rounded-full border border-[var(--gold)] px-3 py-1.5 text-[13px] font-bold text-[var(--gold)]">
                  本命 × {selectedYear} 双盘对照
                </button>
              </div>
              {onSelectMonth && (
                <div className="mt-2.5">
                  <button type="button" aria-expanded={monthsOpen}
                    onClick={() => setMonthsOpen(!monthsOpen)}
                    className="rounded-full border border-[var(--gold)] px-3 py-1.5 text-[13px] font-bold text-[var(--gold)]">
                    {monthsOpen ? `收起 ${selectedYear} 流月` : `展开 ${selectedYear} 流月（精确到月）`}
                  </button>
                  {monthsOpen && (
                    <>
                      <div className="mt-2 grid grid-cols-4 gap-1 sm:grid-cols-6" role="group" aria-label={`${selectedYear}年逐流月`}>
                        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                          <button key={m} type="button"
                            aria-pressed={pickedMonth === m}
                            aria-label={`${selectedYear}年农历${m}月流月，点选投影主盘`}
                            onClick={() => { setPickedMonth(m); onSelectMonth(selectedYear, m); }}
                            className={`rounded-lg border px-1 py-1.5 text-[12px] transition-colors ${pickedMonth === m
                              ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                              : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--gold)]"}`}>
                            农历{m}月
                          </button>
                        ))}
                      </div>
                      <p className="mt-1 text-[10px] leading-4 text-[var(--dim)]">
                        点流月后左侧主盘同步投影该月流月命宫与四化（时间层切到流月）；再点年份或「回到今年」恢复流年层。流月以农历月计。
                      </p>
                    </>
                  )}
                </div>
              )}
              {yearScore && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-[11px] text-[var(--dim)]">参考分依据</summary>
                  <ul className="mt-1 space-y-0.5 text-[11px] leading-4 text-[var(--dim)]">
                    {yearScore.reasons.map((r, i) => <li key={i}>· {r}</li>)}
                  </ul>
                </details>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ---------- 2. 人生K线（大限参考评分曲线） ---------- */

export function KLineCard({ chart, timeline, selectedYear, onSelectDecade, pending,
  onAnalyzeDecade, onShowChart, palaceScores }: {
  chart: Chart; timeline: Timeline | null; selectedYear: number;
  onSelectDecade: (d: FortuneDecade) => void; pending: boolean;
  onAnalyzeDecade: (d: FortuneDecade) => void;
  /** 三联动舞台里主命盘已同屏常驻，不传则不显示「在盘面看标注」 */
  onShowChart?: () => void;
  palaceScores: Map<string, PalaceScore>;
}) {
  const scores = timeline ? scoreDecades(chart, timeline, palaceScores) : [];
  const current = timeline?.decades.find(
    (d) => timeline.currentYear >= d.startYear && timeline.currentYear <= d.endYear);
  const selected = scores.find(
    (s) => selectedYear >= s.decade.startYear && selectedYear <= s.decade.endYear) ?? scores[0];

  const W = 720, H = 280, PL = 38, PR = 18, PT = 22, PB = 46;
  const minYear = scores[0]?.decade.startYear ?? 0;
  const maxYear = scores[scores.length - 1]?.decade.endYear ?? 1;
  const x = (year: number) => PL + ((year - minYear) / Math.max(1, maxYear - minYear)) * (W - PL - PR);
  const y = (score: number) => PT + (1 - score / 100) * (H - PT - PB);
  const pts = scores.map((s) => ({
    s, cx: x((s.decade.startYear + s.decade.endYear) / 2), cy: y(s.score),
  }));
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`).join(" ");
  const area = pts.length
    ? `${line} L ${pts[pts.length - 1]!.cx.toFixed(1)} ${y(0)} L ${pts[0]!.cx.toFixed(1)} ${y(0)} Z`
    : "";

  return (
    <section aria-label="人生K线"
      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5">
      <h2 className="font-ziwei-serif text-base font-bold">
        人生K线 <span className="ml-1 text-[11px] font-normal text-[var(--dim)]">每步大限一个点，点曲线段切到该大限</span>
      </h2>
      {!timeline && <p className="mt-3 text-sm text-[var(--dim)]">大限推算中…</p>}
      {timeline && selected && (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full" role="group"
            aria-label={`大限参考评分曲线，共${scores.length}步大限，当前选中${selected.decade.palace}大限${selected.score}分`}>
            {[25, 50, 75].map((v) => (
              <g key={v}>
                <line x1={PL} x2={W - PR} y1={y(v)} y2={y(v)}
                  stroke="var(--border)" strokeWidth="1" strokeDasharray="3 4" />
                <text x={PL - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--dim)">{v}</text>
              </g>
            ))}
            <path d={area} fill="color-mix(in srgb, var(--gold) 10%, transparent)" />
            <path d={line} fill="none" stroke="var(--gold)" strokeWidth="2.4" strokeLinejoin="round" />
            {pts.map(({ s, cx, cy }) => {
              const isSel = s === selected;
              const isCur = s.decade === current;
              return (
                <g key={s.decade.palace + s.decade.range[0]}>
                  {isCur && <circle cx={cx} cy={cy} r="11" fill="none" stroke="var(--gold)" strokeWidth="1.4" strokeDasharray="3 3" />}
                  <circle cx={cx} cy={cy} r={isSel ? 6.5 : 4.5}
                    fill={isSel ? "var(--gold-bright)" : "var(--surface)"} stroke="var(--gold)" strokeWidth="2" />
                  <text x={cx} y={cy - 12} textAnchor="middle" fontSize="12" fontWeight="bold"
                    fill={isSel ? "var(--gold-bright)" : "var(--dim)"}>{s.score}</text>
                  <text x={cx} y={H - 26} textAnchor="middle" fontSize="11" fill="var(--dim)">
                    {s.decade.range[0]}–{s.decade.range[1]}岁
                  </text>
                  <text x={cx} y={H - 10} textAnchor="middle" fontSize="11"
                    fill={isSel ? "var(--gold-bright)" : "var(--dim)"}>
                    {s.decade.palace.replace("宫", "")}限{isCur ? "·今" : ""}
                  </text>
                  <circle cx={cx} cy={cy} r="17" fill="transparent" className="cursor-pointer"
                    role="button" tabIndex={0}
                    aria-label={`切到${s.decade.range[0]}到${s.decade.range[1]}岁${s.decade.palace}大限，参考分${s.score}`}
                    onClick={() => onSelectDecade(s.decade)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelectDecade(s.decade); } }} />
                </g>
              );
            })}
          </svg>

          <div className="rounded-lg border border-[var(--gold)]/40 bg-[var(--surface-2)] px-3 py-2.5">
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-ziwei-serif text-[15px] font-bold">
                {selected.decade.range[0]}–{selected.decade.range[1]}岁 · {selected.decade.palace}大限
              </span>
              <span className="text-[12px] text-[var(--dim)]">
                {selected.decade.startYear}–{selected.decade.endYear}年 · 大限干支{selected.decade.stemBranch}
                {selected.decade === current && <span className="ml-1 font-bold text-[var(--gold)]">当前大限</span>}
              </span>
              <ScoreBadge score={selected.score} />
            </p>
            <div className="mt-1.5">
              <MutagenChips landings={locateMutagen(chart, selected.decade.mutagen)} prefix="限" />
            </div>
            <ul className="mt-1.5 space-y-0.5 text-[11px] leading-4 text-[var(--dim)]">
              {selected.reasons.map((r, i) => <li key={i}>· {r}</li>)}
            </ul>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" disabled={pending} onClick={() => onAnalyzeDecade(selected.decade)}
                className="rounded-full bg-[var(--gold)] px-3 py-1.5 text-[13px] font-bold text-[var(--on-accent)] disabled:opacity-50">
                让 Agent 分析这步大限
              </button>
              {onShowChart && (
                <button type="button" onClick={onShowChart}
                  className="rounded-full border border-[var(--gold)] px-3 py-1.5 text-[13px] font-bold text-[var(--gold)]">
                  在盘面看标注
                </button>
              )}
            </div>
          </div>
          <p className="mt-2 text-[11px] leading-4 text-[var(--dim)]">{SCORE_DISCLAIMER}</p>
        </>
      )}
    </section>
  );
}

/* ---------- 4. 双盘对照（本命 × 流年） ---------- */

function cellCenter(branch: string): { x: number; y: number } {
  const pos: Record<string, [number, number]> = {
    "巳": [0, 0], "午": [1, 0], "未": [2, 0], "申": [3, 0],
    "辰": [0, 1], "酉": [3, 1], "卯": [0, 2], "戌": [3, 2],
    "寅": [0, 3], "丑": [1, 3], "子": [2, 3], "亥": [3, 3],
  };
  const [col = 0, row = 0] = pos[branch] ?? [0, 0];
  return { x: (col + 0.5) * 100, y: (row + 0.5) * 100 };
}

/** 流年宫名：流年命宫落在流年地支宫，其余宫名按序逆排。 */
export function yearlyPalaceName(yearBranch: string, palaceBranch: string): string {
  const yi = BRANCH_ORDER.indexOf(yearBranch);
  const pi = BRANCH_ORDER.indexOf(palaceBranch);
  if (yi < 0 || pi < 0) return "";
  return PALACE_SEQ[(yi - pi + 12) % 12] ?? "";
}

export function MiniChart({ title, subtitle, chart, mode, yearEntry, heatOn, palaceScores, onSelectPalace,
  dataPrefix, highlightPalaces, decadePalace }: {
  title: string; subtitle: string; chart: Chart; mode: "natal" | "yearly" | "overlay";
  yearEntry: FortuneYear | null; heatOn: boolean;
  palaceScores: Map<string, PalaceScore>; onSelectPalace: (name: string) => void;
  /** 合盘连线定位：宫位格带 data-hemin="{prefix}-{宫名}" */
  dataPrefix?: string;
  highlightPalaces?: Set<string>;
  /** 当前选中年份所处大限宫：格内标「大限」徽章，随时间轴/K线联动移动 */
  decadePalace?: string | null;
}) {
  const byBranch = new Map(chart.palaces.map((p) => [p.branch, p]));
  const yearBranch = yearEntry?.stemBranch.slice(-1) ?? "";
  const yearlyMing = mode !== "natal"
    ? chart.palaces.find((p) => p.branch === yearBranch) : undefined;
  const yearLandings = mode !== "natal" && yearEntry ? locateMutagen(chart, yearEntry.mutagen) : [];
  const natalLandings = mode !== "yearly"
    ? chart.sihua.map((s) => ({ star: s.star, mutagen: s.mutagen.replace(/^化/, ""), palace: s.palace }))
    : [];
  const badges = new Map<string, { label: string; mutagen: string }[]>();
  for (const l of natalLandings) {
    const arr = badges.get(l.palace) ?? [];
    arr.push({ label: `生${l.mutagen}`, mutagen: l.mutagen });
    badges.set(l.palace, arr);
  }
  for (const l of yearLandings) {
    const arr = badges.get(l.palace) ?? [];
    arr.push({ label: `年${l.mutagen}`, mutagen: l.mutagen });
    badges.set(l.palace, arr);
  }
  const from = yearlyMing ? cellCenter(yearlyMing.branch) : null;

  return (
    <div>
      <p className="mb-1.5 flex flex-wrap items-baseline gap-x-2">
        <span className="font-ziwei-serif text-sm font-bold">{title}</span>
        <span className="text-[11px] text-[var(--dim)]">{subtitle}</span>
      </p>
      <div className="relative aspect-square w-full">
        <div className="grid h-full grid-cols-4 grid-rows-4 gap-1" role="grid" aria-label={title}>
          <div className="col-span-2 col-start-2 row-span-2 row-start-2 flex flex-col items-center justify-center rounded-lg border border-[var(--gold)] bg-[var(--surface-2)] p-1 text-center">
            <p className="font-ziwei-serif text-[13px] font-bold leading-4">{title}</p>
            <p className="mt-0.5 text-[10px] leading-3.5 text-[var(--dim)]">{subtitle}</p>
            {yearlyMing && (
              <p className="mt-1 text-[10px] leading-3.5 text-[var(--gold)]">
                流年命宫在{yearlyMing.branch}（本命{yearlyMing.name}）
              </p>
            )}
          </div>
          {GRID_BRANCHES.map((branch) => {
            const p = byBranch.get(branch);
            if (!p) return <div key={branch} className="rounded-lg bg-[var(--surface)]" />;
            const displayName = mode === "natal" ? p.name
              : `流年${yearlyPalaceName(yearBranch, p.branch).replace("宫", "")}宫`;
            const score = palaceScores.get(p.name);
            const cellBadges = badges.get(p.name) ?? [];
            return (
              <button key={branch} type="button" onClick={() => onSelectPalace(p.name)}
                data-hemin={dataPrefix ? `${dataPrefix}-${p.name}` : undefined}
                aria-label={`${displayName}，本命${p.name}${decadePalace === p.name ? "，当前大限宫" : ""}${yearlyMing?.name === p.name ? "，流年命宫" : ""}${cellBadges.length ? `，${cellBadges.map((b) => b.label).join("、")}` : ""}${heatOn && score ? `，热力${score.score}分${score.level}` : ""}，点击在主盘翻牌详解`}
                style={heatOn && score ? { backgroundColor: heatTint(score.score) } : undefined}
                className={`heat-fade relative overflow-hidden rounded-lg border p-1 text-left align-top ${yearlyMing?.name === p.name || highlightPalaces?.has(p.name)
                  ? "border-[var(--gold)] bg-[color-mix(in_srgb,var(--gold)_16%,var(--surface))] ring-2 ring-[var(--gold)]"
                  : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--text)]/35"}`}>
                <span className="flex items-baseline justify-between gap-0.5">
                  <span className={`font-ziwei-serif whitespace-nowrap text-[11px] font-bold leading-3.5 ${p.name === "命宫" && mode === "natal" ? "text-[var(--vermillion)]" : ""}`}>
                    {displayName}
                  </span>
                  <span className="hidden text-[9px] text-[var(--dim)] min-[480px]:inline">{p.stemBranch}</span>
                </span>
                {mode !== "natal" && (
                  <span className="block text-[9px] leading-3 text-[var(--dim)]">本命{p.name}</span>
                )}
                <span className="block text-[11px] font-bold leading-3.5">
                  {p.majorStars.map((s) => s.name).join(" ") || <span className="text-[9px] font-normal text-[var(--dim)]">无主星</span>}
                </span>
                <span className="block text-[9px] leading-3 text-[var(--dim)]">
                  {p.minorStars.map((s) => s.name).join(" ")}
                </span>
                {cellBadges.length > 0 && (
                  <span className="absolute bottom-0.5 left-0.5 flex flex-wrap gap-0.5">
                    {cellBadges.map((b) => (
                      <span key={b.label} className={`rounded px-1 text-[9px] font-bold leading-3.5 ${MUTAGEN_PILL[b.mutagen] ?? ""}`}>
                        {b.label}
                      </span>
                    ))}
                  </span>
                )}
                {decadePalace === p.name && (
                  <span className="absolute right-0.5 top-0.5 rounded-full border border-[var(--gold)] bg-[var(--bg)]/85 px-1 text-[9px] font-bold leading-3.5 text-[var(--gold)]">
                    大限
                  </span>
                )}
                {heatOn && score && (
                  <span className={`absolute bottom-0.5 right-0.5 rounded-full px-1 text-[9px] font-bold leading-3.5 ${heatChip(score.score)}`}>
                    {score.score}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {/* 流年四化变化连线：流年命宫 → 四化落宫 */}
        {from && yearLandings.length > 0 && (
          <svg viewBox="0 0 400 400" preserveAspectRatio="none" aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 h-full w-full">
            <defs>
              {MUTAGEN_SEQ.map((m) => (
                <marker key={m} id={`dual-arrow-${m}`} viewBox="0 0 10 10" refX="8" refY="5"
                  markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M0,0 L10,5 L0,10 z" fill={MUTAGEN_COLOR[m]} />
                </marker>
              ))}
            </defs>
            {yearLandings.map((l) => {
              const target = chart.palaces.find((p) => p.name === l.palace);
              if (!target || target.name === yearlyMing?.name) return null;
              const to = cellCenter(target.branch);
              const dx = to.x - from.x, dy = to.y - from.y;
              const len = Math.hypot(dx, dy) || 1;
              const ux = dx / len, uy = dy / len;
              return (
                <line key={`${l.star}${l.mutagen}`}
                  x1={from.x + ux * 26} y1={from.y + uy * 26}
                  x2={to.x - ux * 30} y2={to.y - uy * 30}
                  stroke={MUTAGEN_COLOR[l.mutagen]} strokeWidth="2" opacity="0.65"
                  strokeDasharray="5 4" markerEnd={`url(#dual-arrow-${l.mutagen})`} />
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}

export function DualChartCard({ chart, timeline, selectedYear, heatOn, palaceScores, onSelectPalace,
  mode, onModeChange }: {
  chart: Chart; timeline: Timeline | null; selectedYear: number; heatOn: boolean;
  palaceScores: Map<string, PalaceScore>; onSelectPalace: (name: string) => void;
  mode: "side" | "overlay"; onModeChange: (m: "side" | "overlay") => void;
}) {
  const yearEntry = timeline?.years.find((y) => y.year === selectedYear) ?? null;
  const yearLandings = yearEntry ? locateMutagen(chart, yearEntry.mutagen) : [];
  const natalByMutagen = new Map(chart.sihua.map((s) => [s.mutagen.replace(/^化/, ""), s]));

  return (
    <section aria-label="双盘对照"
      className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-ziwei-serif text-base font-bold">
          双盘对照 <span className="ml-1 text-[11px] font-normal text-[var(--dim)]">本命 × {selectedYear} 流年</span>
        </h2>
        <div className="flex rounded-full border border-[var(--border)] p-0.5 text-xs" role="group" aria-label="对照方式">
          {([["side", "并排对照"], ["overlay", "叠加标注"]] as const).map(([m, label]) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => onModeChange(m)}
              className={`rounded-full px-2.5 py-1 ${mode === m ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]" : "text-[var(--dim)]"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {!timeline && <p className="mt-3 text-sm text-[var(--dim)]">流年推算中…</p>}
      {timeline && yearEntry && (
        <>
          {mode === "side" ? (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <MiniChart title="本命盘" subtitle={`${chart.lunarDate} · ${chart.fiveElementsClass}`}
                chart={chart} mode="natal" yearEntry={yearEntry} heatOn={heatOn}
                palaceScores={palaceScores} onSelectPalace={onSelectPalace} />
              <MiniChart title={`${selectedYear} 流年盘`}
                subtitle={`流年${yearEntry.stemBranch} · 虚岁${yearEntry.age} · 宫名按流年命宫重排`}
                chart={chart} mode="yearly" yearEntry={yearEntry} heatOn={heatOn}
                palaceScores={palaceScores} onSelectPalace={onSelectPalace} />
            </div>
          ) : (
            <div className="mx-auto mt-3 max-w-md">
              <MiniChart title={`本命 × ${selectedYear} 叠加`}
                subtitle={`生年四化（生）与流年四化（年）同盘标注 · 流年${yearEntry.stemBranch}`}
                chart={chart} mode="overlay" yearEntry={yearEntry} heatOn={heatOn}
                palaceScores={palaceScores} onSelectPalace={onSelectPalace} />
            </div>
          )}

          <div className="mt-3 overflow-hidden rounded-lg border border-[var(--border)]">
            <table className="w-full text-left text-[12px] leading-5">
              <caption className="sr-only">生年四化与{selectedYear}年流年四化落宫对照</caption>
              <thead>
                <tr className="bg-[var(--surface-2)] text-[var(--dim)]">
                  <th scope="col" className="px-2.5 py-1.5 font-bold">四化</th>
                  <th scope="col" className="px-2.5 py-1.5 font-bold">生年（本命）</th>
                  <th scope="col" className="px-2.5 py-1.5 font-bold">{selectedYear} 流年</th>
                </tr>
              </thead>
              <tbody>
                {MUTAGEN_SEQ.map((m) => {
                  const natal = natalByMutagen.get(m);
                  const yearly = yearLandings.find((l) => l.mutagen === m);
                  const samePalace = !!natal && !!yearly && natal.palace === yearly.palace;
                  return (
                    <tr key={m} className="border-t border-[var(--border)]">
                      <th scope="row" className="px-2.5 py-1.5">
                        <span className={`rounded px-1.5 py-0.5 font-bold ${MUTAGEN_PILL[m]}`}>化{m}</span>
                      </th>
                      <td className="px-2.5 py-1.5">{natal ? `${natal.star}→${natal.palace}` : "—"}</td>
                      <td className="px-2.5 py-1.5">
                        {yearly ? `${yearly.star}→${yearly.palace}` : "—"}
                        {samePalace && (
                          <span className="ml-1.5 rounded-full bg-[var(--gold)] px-1.5 py-px text-[10px] font-bold text-[var(--on-accent)]">
                            与生年同宫叠加
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] leading-4 text-[var(--dim)]">
            流年盘星曜位置与本命相同，变化在宫名重排与流年四化落点：虚线箭头从流年命宫指向
            {selectedYear}年四化落宫（金禄、蓝权、绿科、红忌）。在时间轴拖动年份，这里同步切换；点任意宫位回主盘翻牌详解。
          </p>
        </>
      )}
    </section>
  );
}
