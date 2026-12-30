// 八期实战与留存前端：事业命盘地图 / 财运周期表 / 健康宫位图 /
// 家族命盘树 / 贵人雷达 / 预测账本 / 年度报告 / 命理档案馆。
// 全部以工具卡嵌入对话流（方案一），盘面同步标注；预测账本与档案馆
// 按当前账号隔离存储（登录同步到账号下，游客账本本地保存并提示、登录迁入账号），不含出生信息原文，家人出生信息不保存。
import { useEffect, useRef, useState } from "react";
import { cssToken } from "./theme";
import { api, type ApiResponse } from "./api";
import { toolErrorText } from "./error-text";
import { ConclusionCard, KeyPointRows } from "./conclusion-card";
import { downloadCanvas } from "./phase3";
import { readData, writeData, isLoggedInScope, getToken } from "./storage";
import { track } from "./analytics";
import type { Chart } from "./fortune";

export interface BirthInput { date: string; time: string; gender: "male" | "female"; city?: string }
type Reasoning = ApiResponse<typeof api, "askAgent">["reasoning"];
export type AnnotateFn = (heading: string, palaces: string[], silent?: boolean) => void;
type CareerResult = ApiResponse<typeof api, "careerMap">;
type WealthResult = ApiResponse<typeof api, "wealthCycle">;
type HealthResult = ApiResponse<typeof api, "healthMap">;
type FamilyResult = ApiResponse<typeof api, "familyTree">;
type NobleResult = ApiResponse<typeof api, "nobleRadar">;
type AnnualResult = ApiResponse<typeof api, "annualReport">;

const goldBtn = "rounded-lg bg-[var(--gold)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60";
const ghostBtn = "rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50";
const inputCls = "w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--gold)]";
const birthKey = (b: BirthInput) => `${b.date}|${b.time}|${b.gender}|${b.city ?? ""}`;
const TONE_PILL: Record<string, string> = {
  "吉": "bg-[var(--ke)] text-white", "平": "bg-[var(--surface-2)] text-[var(--dim)]",
  "慎": "bg-[var(--vermillion)] text-white",
};

export function ScoreBar({ value, label, danger }: { value: number; label: string; danger?: boolean }) {
  return (
    <span className="flex items-center gap-2" aria-label={`${label} ${value}分`}>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface-2)]">
        <span className={`block h-full rounded-full transition-all duration-500 ${danger ? "bg-[var(--vermillion)]" : "bg-[var(--gold)]"}`}
          style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
      </span>
      <span className={`w-12 shrink-0 text-right text-sm font-bold tabular-nums ${danger ? "text-[var(--vermillion)]" : "text-[var(--gold)]"}`}>
        {value}分
      </span>
    </span>
  );
}

export function DualSummary({ reasoning }: { reasoning: Reasoning }) {
  if (!reasoning.summary) {
    return (
      <div className="rounded-lg border border-[var(--gold)] bg-[var(--surface-2)] px-3.5 py-3">
        <p className="whitespace-pre-line text-sm leading-6">{reasoning.conclusion}</p>
        {reasoning.aiNote && <p className="mt-1.5 text-[12px] text-[var(--dim)]">{reasoning.aiNote}</p>}
      </div>
    );
  }
  return (
    <ConclusionCard summary={reasoning.summary} summaryPlain={reasoning.summaryPlain}>
      <KeyPointRows sections={reasoning.sections} showEvidence />
      {reasoning.cautions.length > 0 && (
        <p className="mt-1 border-t border-[var(--border)]/70 pt-3 text-[12px] leading-5 text-[var(--dim)]">
          <span className="font-bold text-[var(--vermillion)]">提醒</span>　{reasoning.cautions.join("；")}
        </p>
      )}
    </ConclusionCard>
  );
}

export function CitationsFold({ citations }: { citations: Reasoning["citations"] }) {
  if (!citations.length) return null;
  return (
    <details className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
      <summary className="cursor-pointer text-sm font-bold text-[var(--gold)]">
        图谱依据（{citations.length} 条，点开核对原文）
      </summary>
      <ul className="mt-2 space-y-2.5">
        {citations.map((c, i) => (
          <li key={i} className="text-[13px] leading-5">
            <span className="font-bold">{c.label}</span>
            <span className="text-[var(--dim)]">：{c.text}</span>
            <span className="block text-[11px] text-[var(--dim)]">来源：{c.source} · {c.license}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function PanelShell({ title, badge, intro, loading, error, onRetry, children,
  retryLabel = "重新推演", loadingLabel = "推演中…", loadingText = "正在查图谱依据并推演…",
  hideRetry = false }: {
  title: string; badge: string; intro: string;
  loading: boolean; error: string; onRetry: () => void; children: React.ReactNode;
  hideRetry?: boolean;
  retryLabel?: string; loadingLabel?: string; loadingText?: string;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-base font-bold">{title}</h3>
        <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">{badge}</span>
        {!hideRetry && (
          <button type="button" disabled={loading} onClick={onRetry}
            className="ml-auto rounded-full border border-[var(--border)] px-3 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
            {loading ? loadingLabel : retryLabel}
          </button>
        )}
      </div>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">{intro}</p>
      {loading && <p className="mt-3 text-sm text-[var(--dim)]" aria-live="polite">{loadingText}</p>}
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">
          {error}
          <button type="button" onClick={onRetry} className="ml-2 font-bold text-[var(--gold)]">重试</button>
        </p>
      )}
      {children}
    </div>
  );
}

export function usePanel<T>(cache: Map<string, T>, key: string, load: () => Promise<T>, errText: string) {
  const [result, setResult] = useState<T | null>(() => cache.get(key) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const run = async (force = false) => {
    if (!force && cache.has(key)) { setResult(cache.get(key)!); return; }
    setLoading(true); setError("");
    try {
      const r = await load();
      cache.set(key, r);
      setResult(r);
    } catch (err) { setError(toolErrorText(err, errText)); }
    finally { setLoading(false); }
  };
  useEffect(() => { void run(); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { result, loading: loading && !result, error, retry: () => void run(true) };
}

type PalaceCardData = CareerResult["cards"][number];
function PalaceCards({ cards, onAnnotate }: { cards: PalaceCardData[]; onAnnotate: AnnotateFn }) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="宫位卡，点卡在盘面标注">
      {cards.map((c) => (
        <button key={c.palace} type="button"
          onClick={() => onAnnotate(`${c.palace}·${c.role}`, [c.palace])}
          aria-label={`在盘面标注${c.palace}，${c.role}，参考分${c.score}`}
          className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-left hover:border-[var(--gold)]">
          <span className="flex items-baseline justify-between gap-1">
            <span className="font-ziwei-serif text-sm font-bold">{c.palace}</span>
            <span className="text-[11px] text-[var(--dim)]">{c.stemBranch}</span>
          </span>
          <span className="block text-[11px] text-[var(--gold)]">{c.role} · {c.theme}</span>
          <span className="mt-1 block text-[13px] font-bold">
            {c.majorStars.join("、") || "无主星"}{c.borrowed ? "（借对宫）" : ""}
          </span>
          {c.minorStars.length > 0 && (
            <span className="block text-[11px] leading-4 text-[var(--dim)]">{c.minorStars.join("、")}</span>
          )}
          {c.sihua.length > 0 && (
            <span className="block text-[11px] font-bold text-[var(--gold)]">{c.sihua.join("、")}</span>
          )}
          <span className="mt-1.5 block"><ScoreBar value={c.score} label={`${c.palace}参考分`} danger={c.score < 42} /></span>
          {c.reasons.length > 0 && (
            <span className="mt-1 block text-[10px] leading-4 text-[var(--dim)]">{c.reasons.join("；")}</span>
          )}
        </button>
      ))}
    </div>
  );
}

type DecadeData = CareerResult["decades"][number];
function DecadeCurve({ decades, label, onAnnotate }: {
  decades: DecadeData[]; label: string; onAnnotate: AnnotateFn;
}) {
  const max = Math.max(...decades.map((d) => d.score), 1);
  return (
    <div className="mt-3">
      <p className="text-sm font-bold">{label} <span className="text-[11px] font-normal text-[var(--dim)]">点柱在盘面标注该大限宫位，分数为透明规则参考分</span></p>
      <div className="mt-2 flex items-end gap-1" role="group" aria-label={label}>
        {decades.map((d) => (
          <button key={d.startYear} type="button"
            onClick={() => onAnnotate(`${d.range[0]}–${d.range[1]}岁 ${d.palace}大限`, [d.palace])}
            aria-label={`${d.range[0]}到${d.range[1]}岁行${d.palace}大限，${d.startYear}到${d.endYear}年，参考分${d.score}${d.isCurrent ? "，当前大限" : ""}`}
            className="group flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className={`text-[10px] font-bold tabular-nums ${d.isCurrent ? "text-[var(--gold)]" : "text-[var(--dim)]"}`}>{d.score}</span>
            <span className={`w-full rounded-t ${d.isCurrent ? "bg-[var(--gold)]" : d.score >= 62 ? "bg-[var(--ke)]" : d.score < 42 ? "bg-[var(--vermillion)]/70" : "bg-[var(--surface-2)] ring-1 ring-[var(--border)]"} group-hover:opacity-80`}
              style={{ height: `${Math.max(10, (d.score / max) * 72)}px` }} />
            <span className={`text-[10px] leading-3 ${d.isCurrent ? "font-bold text-[var(--gold)]" : "text-[var(--dim)]"}`}>
              {d.range[0]}–{d.range[1]}岁
            </span>
            <span className="hidden text-[10px] leading-3 text-[var(--dim)] sm:block">{d.palace.replace("宫", "")}</span>
          </button>
        ))}
      </div>
      {decades.filter((d) => d.isCurrent).map((d) => (
        <p key={d.startYear} className="mt-2 rounded-lg bg-[var(--bg)] px-3 py-2 text-[13px] leading-5">
          <span className="font-bold text-[var(--gold)]">当前大限</span> {d.range[0]}–{d.range[1]}岁行{d.palace}（{d.startYear}–{d.endYear}，{d.stemBranch}），参考分 {d.score}
          {d.lines.length > 0 && <span className="text-[var(--dim)]">：{d.lines.join("；")}</span>}
        </p>
      ))}
    </div>
  );
}

export function PushRow({ pending, onPush, askText, reasoning, extra }: {
  pending: boolean; onPush: (askText: string, reasoning: Reasoning) => void;
  askText: string; reasoning: Reasoning; extra?: React.ReactNode;
}) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" disabled={pending} onClick={() => onPush(askText, reasoning)} className={ghostBtn}>
        把结论推入对话详解
      </button>
      {extra}
    </div>
  );
}

/* ================= 1. 事业命盘地图 ================= */
const careerCache = new Map<string, CareerResult>();
export function CareerMapPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean; onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const { result, loading, error, retry } = usePanel(careerCache, birthKey(birth),
    () => api.careerMap({ ...birth }), "事业命盘地图");
  return (
    <PanelShell title="事业命盘地图" badge="官禄三方四正 · 行业方向 · 高峰期"
      intro="官禄宫三方四正逐宫看强弱，主星词典给适合行业方向，大限事业分找高峰期。只谈倾向，不替你做职业决定。"
      loading={loading} error={error} onRetry={retry}>
      {result && (
        <div className="mt-3">
          <DualSummary reasoning={result.reasoning} />
          <PalaceCards cards={result.cards} onAnnotate={onAnnotate} />
          {result.industries.length > 0 && (
            <div className="mt-3 space-y-2">
              <p className="text-sm font-bold">适合行业方向 <span className="text-[11px] font-normal text-[var(--dim)]">官禄宫+命宫主星词典（通识整理）</span></p>
              {result.industries.map((x) => (
                <div key={x.star} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
                  <p className="text-sm"><span className="font-bold text-[var(--gold)]">{x.star}</span>
                    <span className="text-[var(--dim)]"> 在{x.palace}</span></p>
                  <p className="mt-1 flex flex-wrap gap-1.5">
                    {x.industries.map((ind) => (
                      <span key={ind} className="rounded-full border border-[var(--gold)]/60 px-2.5 py-0.5 text-[12px] text-[var(--gold)]">{ind}</span>
                    ))}
                  </p>
                  <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">{x.style}</p>
                </div>
              ))}
            </div>
          )}
          {result.peak && (
            <p className="mt-3 rounded-lg border border-[var(--gold)]/60 bg-[var(--surface-2)] px-3.5 py-2.5 text-sm leading-6">
              <span className="font-bold text-[var(--gold)]">事业高峰期</span> {result.peak.range[0]}–{result.peak.range[1]}岁
              （{result.peak.startYear}–{result.peak.endYear}，行{result.peak.palace}大限）参考分 {result.peak.score}，提前蓄力、到时主动争取。
            </p>
          )}
          <DecadeCurve decades={result.decades} label="大限事业曲线" onAnnotate={onAnnotate} />
          <PushRow pending={pending} onPush={onPushReasoning} askText="事业命盘地图" reasoning={result.reasoning} />
          <CitationsFold citations={result.reasoning.citations} />
        </div>
      )}
    </PanelShell>
  );
}

/* ================= 2. 财运周期表 ================= */
const wealthCache = new Map<string, WealthResult>();
export function WealthCyclePanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean; onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const { result, loading, error, retry } = usePanel(wealthCache, birthKey(birth),
    () => api.wealthCycle({ ...birth }), "财运周期表");
  const windowStyle: Record<string, string> = {
    "进财窗口": "bg-[var(--ke)] text-white", "破财留意": "bg-[var(--vermillion)] text-white",
    "禄忌交战": "bg-[var(--gold)] text-[var(--on-accent)]", "平稳": "bg-[var(--surface-2)] text-[var(--dim)]",
  };
  return (
    <PanelShell title="财运周期表" badge="财帛宫 · 大限曲线 · 进财/破财窗口"
      intro="财帛/田宅/福德三宫看底盘，大限与流年财运分画周期，进财窗口与破财留意年份单独标注。只谈倾向，不构成投资建议。"
      loading={loading} error={error} onRetry={retry}>
      {result && (
        <div className="mt-3">
          <DualSummary reasoning={result.reasoning} />
          <PalaceCards cards={result.cards} onAnnotate={onAnnotate} />
          <DecadeCurve decades={result.decades} label="大限财运曲线" onAnnotate={onAnnotate} />
          <p className="mt-3 text-sm font-bold">流年财运表 <span className="text-[11px] font-normal text-[var(--dim)]">点年份在盘面标注流年命宫与四化落宫</span></p>
          <ul className="mt-2 space-y-1.5">
            {result.years.map((y) => (
              <li key={y.year}>
                <button type="button"
                  onClick={() => onAnnotate(`${y.year}年财运（${y.window}）`,
                    [...new Set([y.yearlyMing, ...y.mutagen.map((m) => m.palace)])].filter(Boolean))}
                  aria-label={`${y.year}年流年${y.stemBranch}，财运参考分${y.score}，${y.window}${y.isCurrent ? "，今年" : ""}`}
                  className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left hover:border-[var(--gold)] ${y.isCurrent ? "border-[var(--gold)] bg-[var(--surface-2)]" : "border-[var(--border)] bg-[var(--bg)]"}`}>
                  <span className="w-16 shrink-0 text-sm font-bold tabular-nums">{y.year}{y.isCurrent ? " · 今年" : ""}</span>
                  <span className="hidden w-20 shrink-0 text-[12px] text-[var(--dim)] sm:block">{y.stemBranch} · {y.age}岁</span>
                  <span className="min-w-0 flex-1"><ScoreBar value={y.score} label={`${y.year}财运`} danger={y.window === "破财留意"} /></span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${windowStyle[y.window] ?? ""}`}>{y.window}</span>
                </button>
                {y.lines.length > 0 && (
                  <p className="px-3 pt-0.5 text-[11px] leading-4 text-[var(--dim)]">{y.lines.join("；")}</p>
                )}
              </li>
            ))}
          </ul>
          <PushRow pending={pending} onPush={onPushReasoning} askText="财运周期表" reasoning={result.reasoning} />
          <CitationsFold citations={result.reasoning.citations} />
        </div>
      )}
    </PanelShell>
  );
}

/* ================= 3. 健康宫位图 ================= */
const healthCache = new Map<string, HealthResult>();
export function HealthMapPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean; onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const { result, loading, error, retry } = usePanel(healthCache, birthKey(birth),
    () => api.healthMap({ ...birth }), "健康宫位图");
  return (
    <PanelShell title="健康宫位图" badge="疾厄宫 · 传统部位提醒 · 不确诊"
      intro="疾厄宫星曜按传统对应给体质倾向提醒，三方四正联动看，未来10年化忌触发年份单独标出。不是医学诊断，不适请就医。"
      loading={loading} error={error} onRetry={retry}>
      {result && (
        <div className="mt-3">
          <DualSummary reasoning={result.reasoning} />
          <PalaceCards cards={result.cards} onAnnotate={onAnnotate} />
          {result.starTips.length > 0 && (
            <div className="mt-3 space-y-2">
              <p className="text-sm font-bold">疾厄宫星曜 · 传统部位对应</p>
              {result.starTips.map((t) => (
                <div key={t.star} className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] font-ziwei-serif text-[12px] font-black text-[var(--gold)]">
                    {t.star.slice(0, 2)}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">{t.star}{t.brightness ? `（${t.brightness}）` : ""} → {t.part}</span>
                    <span className="block text-[13px] leading-5 text-[var(--dim)]">{t.tip}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
          <p className="mt-3 text-sm font-bold">未来10年健康留意年份</p>
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="未来10年健康留意年份">
            {result.watchYears.map((y) => (
              <button key={y.year} type="button"
                onClick={() => onAnnotate(`${y.year}年健康留意`, ["疾厄宫"])}
                aria-label={`${y.year}年${y.stemBranch}，${y.level}${y.lines.length ? `：${y.lines.join("、")}` : ""}`}
                title={y.lines.join("、") || "平稳"}
                className={`rounded-full px-2.5 py-1 text-[12px] font-bold tabular-nums ${y.level === "多留意"
                  ? "bg-[var(--vermillion)] text-white"
                  : y.level === "有信号" ? "bg-[var(--gold)] text-[var(--on-accent)]"
                  : "border border-[var(--border)] text-[var(--dim)]"}`}>
                {y.year}
              </button>
            ))}
          </div>
          {result.watchYears.filter((y) => y.lines.length).map((y) => (
            <p key={y.year} className="mt-1 text-[12px] leading-5 text-[var(--dim)]">
              {y.year}（{y.stemBranch}）：{y.lines.join("、")}
            </p>
          ))}
          <p className="mt-3 rounded-lg bg-[var(--bg)] px-3 py-2 text-[12px] leading-5 text-[var(--dim)]">
            护栏：以上为传统命理体质倾向提醒，不确诊、不替代体检与医生意见；身体不适请及时就医。
          </p>
          <PushRow pending={pending} onPush={onPushReasoning} askText="健康宫位图" reasoning={result.reasoning} />
          <CitationsFold citations={result.reasoning.citations} />
        </div>
      )}
    </PanelShell>
  );
}

/* ================= 4. 家族命盘树 ================= */
interface FamilyFormMember {
  name: string; relation: Relation; date: string; time: string;
  gender: "male" | "female"; city: string;
}
const RELATIONS = ["父亲", "母亲", "配偶", "伴侣", "子女", "儿子", "女儿", "兄弟", "姐妹", "手足", "其他"] as const;
type Relation = (typeof RELATIONS)[number];
const emptyMember = (): FamilyFormMember => ({
  name: "", relation: "母亲", date: "", time: "12:00", gender: "female", city: "",
});

export function FamilyTreePanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean; onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const [members, setMembers] = useState<FamilyFormMember[]>([emptyMember()]);
  const [result, setResult] = useState<FamilyResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const update = (i: number, patch: Partial<FamilyFormMember>) =>
    setMembers((prev) => prev.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  const run = async () => {
    const bad = members.findIndex((m) => !m.name.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(m.date));
    if (bad >= 0) {
      setError(`第 ${bad + 1} 位家人还没填完整：称呼和出生日期（YYYY-MM-DD）必填，时间不确定可先填 12:00。`);
      return;
    }
    setLoading(true); setError("");
    try {
      const r = await api.familyTree({
        ...birth,
        members: members.map((m) => ({
          name: m.name.trim(), relation: m.relation,
          date: m.date, time: m.time || "12:00", gender: m.gender,
          city: m.city.trim() || undefined,
        })),
      });
      setResult(r);
      onAnnotate("家族命盘树", r.palaces, true);
    } catch (err) {
      setError(`${toolErrorText(err, "家族命盘树")}（也请核对家人出生日期）`);
    } finally { setLoading(false); }
  };
  return (
    <PanelShell title="家族命盘树" badge="家人排盘 · 缘分对应 · 不落库"
      intro="录入家人出生信息逐人排盘，与你的盘做命宫星曜落点和四化互入交叉，生成家族关系图。所有出生信息只在当次计算、不保存。"
      loading={loading} error={error} onRetry={() => void run()}>
      <div className="mt-3 space-y-3">
        {members.map((m, i) => (
          <fieldset key={i} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
            <legend className="px-1 text-sm font-bold text-[var(--gold)]">家人 {i + 1}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <label className="block text-[12px] text-[var(--dim)]">称呼
                <input aria-label={`家人${i + 1}称呼`} value={m.name} maxLength={12}
                  onChange={(e) => update(i, { name: e.target.value })}
                  placeholder="如：妈妈" className={`${inputCls} mt-1`} />
              </label>
              <label className="block text-[12px] text-[var(--dim)]">与你的关系
                <select aria-label={`家人${i + 1}关系`} value={m.relation}
                  onChange={(e) => update(i, { relation: e.target.value as Relation })}
                  className={`${inputCls} mt-1`}>
                  {RELATIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </label>
              <label className="block text-[12px] text-[var(--dim)]">性别
                <select aria-label={`家人${i + 1}性别`} value={m.gender}
                  onChange={(e) => update(i, { gender: e.target.value as "male" | "female" })}
                  className={`${inputCls} mt-1`}>
                  <option value="female">女</option>
                  <option value="male">男</option>
                </select>
              </label>
              <label className="block text-[12px] text-[var(--dim)]">出生日期
                <input aria-label={`家人${i + 1}出生日期`} type="date" value={m.date}
                  onChange={(e) => update(i, { date: e.target.value })}
                  className={`${inputCls} mt-1`} />
              </label>
              <label className="block text-[12px] text-[var(--dim)]">出生时间（不确定填12:00）
                <input aria-label={`家人${i + 1}出生时间`} type="time" value={m.time}
                  onChange={(e) => update(i, { time: e.target.value })}
                  className={`${inputCls} mt-1`} />
              </label>
              <label className="block text-[12px] text-[var(--dim)]">出生城市（可选）
                <input aria-label={`家人${i + 1}出生城市`} value={m.city} maxLength={20}
                  onChange={(e) => update(i, { city: e.target.value })}
                  placeholder="如：上海" className={`${inputCls} mt-1`} />
              </label>
            </div>
            {members.length > 1 && (
              <button type="button" onClick={() => setMembers((prev) => prev.filter((_, j) => j !== i))}
                aria-label={`删除家人${i + 1}`}
                className="mt-2 text-[12px] font-bold text-[var(--vermillion)]">删除这位家人</button>
            )}
          </fieldset>
        ))}
        <div className="flex flex-wrap gap-2">
          {members.length < 6 && (
            <button type="button" onClick={() => setMembers((prev) => [...prev, emptyMember()])} className={ghostBtn}>
              + 再加一位家人（最多6位）
            </button>
          )}
          <button type="button" disabled={loading || pending} onClick={() => void run()} className={goldBtn}>
            {loading ? "排盘生成中…" : "生成家族命盘树"}
          </button>
        </div>
      </div>
      {result && (
        <div className="mt-4">
          <DualSummary reasoning={result.reasoning} />
          {/* 家族树：本人居中，家人环绕，连线粗细随缘分参考分 */}
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-4" aria-label="家族命盘树关系图">
            <div className="mx-auto w-fit rounded-2xl border-2 border-[var(--gold)] bg-[var(--surface-2)] px-5 py-3 text-center">
              <p className="font-ziwei-serif text-base font-black text-[var(--gold)]">我</p>
              <p className="text-[12px] text-[var(--dim)]">
                命宫{result.self.mingStars.join("、") || "无主星"} · {result.self.fiveElementsClass}
              </p>
              {result.self.patterns.length > 0 && (
                <p className="text-[11px] text-[var(--gold)]">{result.self.patterns.join("、")}</p>
              )}
            </div>
            <div aria-hidden="true" className="mx-auto h-5 w-px bg-[var(--gold)]/60" />
            <div className={`grid gap-2 ${result.members.length > 2 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"}`}>
              {result.members.map((m) => (
                <button key={`${m.name}-${m.relation}`} type="button"
                  onClick={() => onAnnotate(`家族树·${m.name}（${m.relation}）`, [m.relationPalace, "命宫"])}
                  aria-label={`${m.name}，${m.relation}，命宫${m.mingStars.join("、") || "无主星"}，缘分参考分${m.affinity}，点看盘面标注`}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-left hover:border-[var(--gold)]"
                  style={{ borderTopWidth: 2 + Math.round(m.affinity / 25), borderTopColor: "var(--gold)" }}>
                  <span className="flex items-baseline justify-between gap-1">
                    <span className="font-ziwei-serif text-sm font-bold">{m.name}</span>
                    <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] text-[var(--gold)]">{m.relation}</span>
                  </span>
                  <span className="mt-0.5 block text-[12px] text-[var(--dim)]">
                    命宫{m.mingStars.join("、") || "无主星"} · {m.fiveElementsClass} · 身宫{m.bodyPalace}
                  </span>
                  {m.patterns.length > 0 && (
                    <span className="block text-[11px] text-[var(--gold)]">{m.patterns.join("、")}</span>
                  )}
                  <span className="mt-1.5 block"><ScoreBar value={m.affinity} label={`${m.name}缘分参考分`} /></span>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-3 space-y-2">
            {result.members.map((m) => (
              <details key={`links-${m.name}-${m.relation}`} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
                <summary className="cursor-pointer text-sm font-bold">
                  {m.name}（{m.relation}）与你的星曜对应 · 缘分参考分 {m.affinity}
                </summary>
                <ul className="mt-1.5 space-y-1 text-[13px] leading-5 text-[var(--dim)]">
                  {m.links.map((l, i) => <li key={i}>· {l}</li>)}
                  <li>· {m.name}生年四化：{m.sihua.map((s) => `${s.star}${s.mutagen}入${s.palace}`).join("、")}</li>
                </ul>
              </details>
            ))}
          </div>
          <PushRow pending={pending} onPush={onPushReasoning} askText="家族命盘树" reasoning={result.reasoning} />
          <CitationsFold citations={result.reasoning.citations} />
        </div>
      )}
    </PanelShell>
  );
}

/* ================= 5. 贵人雷达 ================= */
const nobleCache = new Map<string, NobleResult>();
export function NobleRadarPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean; onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const { result, loading, error, retry } = usePanel(nobleCache, birthKey(birth),
    () => api.nobleRadar({ ...birth }), "贵人雷达");
  return (
    <PanelShell title="贵人雷达" badge="魁钺辅弼 · 类型/方位/时机"
      intro="天魁天钺左辅右弼落宫定位贵人类型、出现场景与传统方位，再扫未来10年贵人触发年份。方位只作传统参考，不必刻意改向。"
      loading={loading} error={error} onRetry={retry}>
      {result && (
        <div className="mt-3">
          <DualSummary reasoning={result.reasoning} />
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label="四位贵人星，点卡在盘面标注">
            {result.nobles.map((n) => (
              <button key={n.star} type="button"
                onClick={() => onAnnotate(`贵人雷达·${n.star}在${n.palace}`, [n.palace, "命宫"])}
                aria-label={`${n.star}落${n.palace}，${n.kind}，方位${n.direction}`}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 text-left hover:border-[var(--gold)]">
                <span className="flex items-center gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--gold)] font-ziwei-serif text-[12px] font-black text-[var(--on-accent)]">
                    {n.star.slice(1)}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">{n.star} · {n.kind}</span>
                    <span className="block text-[12px] text-[var(--gold)]">
                      落{n.palace}（{n.branch}宫）· 方位{n.direction}
                      {n.neighborsMing ? " · 夹命宫" : n.trineOfMing ? " · 命宫三方四正" : ""}
                    </span>
                  </span>
                </span>
                <span className="mt-1.5 block text-[13px] leading-5 text-[var(--dim)]">{n.desc}。{n.scene}。</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm font-bold">贵人出现时机（未来10年）</p>
          {result.timingYears.length ? (
            <ul className="mt-2 space-y-1.5">
              {result.timingYears.map((y) => (
                <li key={y.year} className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[13px] leading-5 ${y.strong ? "border-[var(--gold)] bg-[var(--surface-2)]" : "border-[var(--border)] bg-[var(--bg)]"}`}>
                  <span className="shrink-0 font-bold tabular-nums text-[var(--gold)]">{y.year}</span>
                  <span className="text-[var(--dim)]">{y.stemBranch} · {y.lines.join("；")}{y.strong ? "（双触发，贵人缘强）" : ""}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-[var(--dim)]">未来10年无明显贵人触发年份，先把专业与口碑做厚，贵人缘以日常经营为主。</p>
          )}
          <PushRow pending={pending} onPush={onPushReasoning} askText="贵人雷达" reasoning={result.reasoning} />
          <CitationsFold citations={result.reasoning.citations} />
        </div>
      )}
    </PanelShell>
  );
}

/* ================= 6. 预测账本（信任闭环） =================
   条目一经保存内容不可修改；回访确认后状态锁定；删除整条需二次确认。
   登录用户按账号隔离并同步服务端（D1 账号数据）；游客本地保存并显著提示，
   登录时迁入账号。不存出生日期时辰：保存前剥离出生信息文本。 */
export interface LedgerEntry {
  id: string; claim: string; confidence: number; dueDate: string;
  createdAt: string; status: "pending" | "hit" | "partial" | "miss";
  note: string; source: string;
  // v2 扩展（旧条目缺省，读取时以 dueDate 兜底窗口终点）
  windowStart?: string; windowEnd?: string; basis?: string;
  sourceQuestion?: string; sourceSummary?: string;
  reviewNote?: string; reviewedAt?: string;
  category?: string; referenceOnly?: boolean;
  annualYear?: number; // 年度报告预留
  chartLabel?: string; // 所属命盘（档案馆分组）
}
export interface LedgerDraft {
  claim: string; confidence: number; windowStart: string; windowEnd: string;
  basis?: string; sourceQuestion?: string; sourceSummary?: string; source?: string;
  chartLabel?: string;
}
const REFERENCE_RE = /健康|疾病|生病|手术|怀孕|生育|寿命|投资|股票|基金|理财|赚钱|财运|破财|结婚|婚嫁|离婚|复合|桃花|感情|婚姻/;
export function ledgerCategory(text: string): { category: string; referenceOnly: boolean } {
  if (/健康|疾病|生病|手术|怀孕|生育|寿命/.test(text)) return { category: "健康", referenceOnly: true };
  if (/投资|股票|基金|理财|赚钱|财运|破财/.test(text)) return { category: "财务", referenceOnly: true };
  if (/结婚|婚嫁|离婚|复合|桃花|感情|婚姻/.test(text)) return { category: "婚恋", referenceOnly: true };
  if (/事业|工作|晋升|跳槽|创业|职场/.test(text)) return { category: "事业", referenceOnly: false };
  return { category: "综合", referenceOnly: false };
}
/** 出生信息剥离（复用 agent/ledger.js 黑名单思路的文本版） */
export function stripBirthText(text: string): string {
  return String(text ?? "")
    .replace(/(出生|生日|生于)[^，。；\n]{0,24}/g, "")
    .replace(/\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?/g, "")
    .replace(/\d{1,2}[:：]\d{2}/g, "")
    .replace(/[子丑寅卯辰巳午未申酉戌亥]时/g, "")
    .replace(/\s{2,}/g, " ").trim();
}
function normalizeEntry(e: LedgerEntry): LedgerEntry {
  return { ...e, windowEnd: e.windowEnd ?? e.dueDate, windowStart: e.windowStart ?? e.createdAt,
    reviewNote: e.reviewNote ?? e.note ?? "" };
}
export function loadLedger(): LedgerEntry[] {
  try {
    const raw = JSON.parse(readData("ledger") ?? "[]") as LedgerEntry[];
    return Array.isArray(raw) ? raw.filter((e) => e && e.claim).map(normalizeEntry) : [];
  } catch { return []; }
}
function saveLedger(entries: LedgerEntry[]) {
  writeData("ledger", JSON.stringify(entries.slice(0, 200)));
  try { window.dispatchEvent(new CustomEvent("guanxing:ledger-changed")); } catch { /* 忽略 */ }
}
export function addLedgerDraft(draft: LedgerDraft): LedgerEntry[] {
  const claim = stripBirthText(draft.claim).slice(0, 200);
  const basis = stripBirthText(draft.basis ?? "").slice(0, 300);
  const sourceQuestion = stripBirthText(draft.sourceQuestion ?? "").slice(0, 200);
  const { category, referenceOnly } = ledgerCategory(`${claim} ${sourceQuestion}`);
  const entry: LedgerEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    claim, confidence: Math.max(5, Math.min(95, draft.confidence)),
    dueDate: draft.windowEnd, windowStart: draft.windowStart, windowEnd: draft.windowEnd,
    createdAt: new Date().toISOString().slice(0, 10),
    status: "pending", note: "", source: draft.source ?? "解读记账",
    basis, sourceQuestion,
    sourceSummary: stripBirthText(draft.sourceSummary ?? "").slice(0, 300),
    reviewNote: "", category, referenceOnly,
    chartLabel: stripBirthText(draft.chartLabel ?? "").slice(0, 40) || undefined,
  };
  const next = [entry, ...loadLedger()];
  saveLedger(next);
  // 运营埋点：只记分类与来源枚举，不记断语/问题原文
  track("ledger_save", {
    category: ({ "事业": "career", "财务": "wealth", "婚恋": "love",
      "健康": "health" } as Record<string, string>)[category] ?? "general",
    label: entry.source === "手动记录" ? "manual"
      : entry.source === "解读要点" ? "keypoint"
      : /年度报告/.test(entry.source) ? "annual" : "reading",
  });
  return next;
}
export function addLedgerEntry(claim: string, confidence: number, dueDate: string, source: string): LedgerEntry[] {
  return addLedgerDraft({ claim, confidence, windowStart: new Date().toISOString().slice(0, 10),
    windowEnd: dueDate, source });
}
export function reviewLedgerEntry(id: string, status: "hit" | "partial" | "miss", reviewNote: string): LedgerEntry[] {
  const before = loadLedger();
  const target = before.find((e) => e.id === id && e.status === "pending");
  const next = before.map((e) => (e.id === id && e.status === "pending"
    ? { ...e, status, reviewNote: stripBirthText(reviewNote).slice(0, 200),
        reviewedAt: new Date().toISOString().slice(0, 10) } : e));
  saveLedger(next);
  // 运营埋点：只记回访结果枚举，不记断语/备注原文
  if (target) track("ledger_review", { category: "ledger", label: status });
  return next;
}
export function deleteLedgerEntry(id: string): LedgerEntry[] {
  const next = loadLedger().filter((e) => e.id !== id);
  saveLedger(next);
  return next;
}
export function ledgerStats(entries: LedgerEntry[]) {
  const counted = entries.filter((e) => !e.referenceOnly);
  const resolved = counted.filter((e) => e.status !== "pending");
  const hits = resolved.filter((e) => e.status === "hit").length;
  const partials = resolved.filter((e) => e.status === "partial").length;
  const misses = resolved.filter((e) => e.status === "miss").length;
  const hitRate = resolved.length
    ? Math.round(((hits + partials * 0.5) / resolved.length) * 100) : null;
  return { resolved: resolved.length, hits, partials, misses, hitRate,
    referenceCount: entries.filter((e) => e.referenceOnly).length };
}
const STATUS_LABEL: Record<LedgerEntry["status"], string> = {
  pending: "待回访", hit: "应验", partial: "部分应验", miss: "未应验",
};
const STATUS_STYLE: Record<LedgerEntry["status"], string> = {
  pending: "bg-[var(--surface-2)] text-[var(--dim)]",
  hit: "bg-[var(--ke)] text-white", partial: "bg-[var(--gold)] text-[var(--on-accent)]",
  miss: "bg-[var(--vermillion)] text-white",
};
function useLedgerEntries(): [LedgerEntry[], (next: LedgerEntry[]) => void] {
  const [entries, setEntries] = useState<LedgerEntry[]>(() => loadLedger());
  useEffect(() => {
    const reload = () => setEntries(loadLedger());
    window.addEventListener("guanxing:ledger-changed", reload);
    return () => window.removeEventListener("guanxing:ledger-changed", reload);
  }, []);
  return [entries, setEntries];
}
function ReviewButtons({ entry, onDone }: { entry: LedgerEntry; onDone?: (next: LedgerEntry[]) => void }) {
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState<"hit" | "partial" | "miss" | null>(null);
  if (entry.status !== "pending") return null;
  return (
    <div className="mt-2">
      <input aria-label={`回访备注：${entry.claim}`} value={note} maxLength={200}
        onChange={(e) => setNote(e.target.value)} placeholder="回访备注（可选，一句话）"
        className={`${inputCls} !py-2 text-sm`} />
      <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label={`回访断语：${entry.claim}`}>
        {(["hit", "partial", "miss"] as const).map((s) => (
          <button key={s} type="button"
            onClick={() => (confirming === s
              ? onDone?.(reviewLedgerEntry(entry.id, s, note))
              : setConfirming(s))}
            className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${confirming === s
              ? STATUS_STYLE[s] : "border border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)]"}`}>
            {confirming === s ? `确认${STATUS_LABEL[s]}（锁定）` : STATUS_LABEL[s]}
          </button>
        ))}
      </div>
      {confirming && <p className="mt-1 text-[11px] text-[var(--dim)]">再点一次确认，确认后状态锁定、不可改回。</p>}
    </div>
  );
}
/** 到期回访提醒卡：嵌入对话流顶部，不新增栏位/抽屉。 */
export function LedgerDueReminder() {
  const [entries, setEntries] = useLedgerEntries();
  const today = new Date().toISOString().slice(0, 10);
  const due = entries.filter((e) => e.status === "pending" && (e.windowEnd ?? e.dueDate) <= today);
  if (!due.length) return null;
  return (
    <div className="rounded-2xl border border-[var(--vermillion)]/60 bg-[var(--surface-2)] px-4 py-3.5"
      aria-label="预测账本到期回访提醒">
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-ziwei-serif text-sm font-bold">预测账本 · 到期回访</span>
        <span className="rounded-full bg-[var(--vermillion)] px-2 py-0.5 text-[11px] font-bold text-white">{due.length} 条到期</span>
      </p>
      <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">到期断语请核对是否应验，确认后锁定并计入命中率统计。</p>
      <ul className="mt-2 space-y-2">
        {due.slice(0, 3).map((e) => (
          <li key={e.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
            <p className="text-sm font-bold leading-6">{e.claim}</p>
            <p className="text-[12px] text-[var(--dim)]">应期 {e.windowStart} 至 {e.windowEnd} · 置信度 {e.confidence}%{e.referenceOnly ? " · 仅供参考，不计入命中率" : ""}</p>
            <ReviewButtons entry={e} onDone={setEntries} />
          </li>
        ))}
      </ul>
      {due.length > 3 && <p className="mt-2 text-[12px] text-[var(--dim)]">另有 {due.length - 3} 条到期，在工具菜单打开「预测账本」继续回访。</p>}
    </div>
  );
}
/** 回答卡要点旁「记入账本」：用户确认应期窗口与置信度后保存，不自动落库。 */
export function LedgerSaveButton({ claim, basis, sourceQuestion, sourceSummary, defaultConfidence, chartLabel }: {
  claim: string; basis?: string; sourceQuestion?: string; sourceSummary?: string;
  defaultConfidence?: number; chartLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const [windowStart, setWindowStart] = useState(today);
  const [windowEnd, setWindowEnd] = useState("");
  const [confidence, setConfidence] = useState(defaultConfidence ?? 70);
  const [error, setError] = useState("");
  const { referenceOnly } = ledgerCategory(`${claim} ${sourceQuestion ?? ""}`);
  if (saved) return <span className="rounded-full border border-[var(--ke)] px-2.5 py-1 text-[12px] font-bold text-[var(--ke)]">已记入账本 ✓</span>;
  if (!open) return (
    <button type="button" onClick={() => setOpen(true)}
      className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
      记入账本
    </button>
  );
  const save = () => {
    if (!windowEnd) { setError("选应期窗口结束日，到期回来核对。"); return; }
    if (windowStart > windowEnd) { setError("应期窗口开始不能晚于结束。"); return; }
    addLedgerDraft({ claim, confidence, windowStart, windowEnd, basis,
      sourceQuestion, sourceSummary, source: "解读要点", chartLabel });
    setSaved(true);
  };
  return (
    <div className="mt-2 w-full rounded-xl border border-[var(--gold)]/50 bg-[var(--bg)] px-3.5 py-3">
      <p className="text-[13px] font-bold">记入预测账本（保存后内容不可修改）</p>
      <p className="mt-1 text-[13px] leading-5">{stripBirthText(claim)}</p>
      {basis && <p className="mt-0.5 text-[12px] leading-5 text-[var(--dim)]">依据：{stripBirthText(basis)}</p>}
      {referenceOnly && <p className="mt-1 text-[12px] font-bold text-[var(--vermillion)]">仅供参考，不作确定性断言；本条不计入命中率统计。</p>}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="block text-[12px] text-[var(--dim)]">应期开始
          <input aria-label="应期窗口开始" type="date" value={windowStart}
            onChange={(e) => setWindowStart(e.target.value)} className={`${inputCls} mt-1 !py-2`} />
        </label>
        <label className="block text-[12px] text-[var(--dim)]">应期结束（回访日）
          <input aria-label="应期窗口结束" type="date" value={windowEnd}
            onChange={(e) => setWindowEnd(e.target.value)} className={`${inputCls} mt-1 !py-2`} />
        </label>
      </div>
      <label className="mt-2 block text-[12px] text-[var(--dim)]">置信度 {confidence}%
        <input aria-label="断语置信度" type="range" min={5} max={95} step={5} value={confidence}
          onChange={(e) => setConfidence(Number(e.target.value))} className="year-slider mt-1 w-full" />
      </label>
      {error && <p role="alert" className="mt-1 text-[13px] text-[var(--vermillion)]">{error}</p>}
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={save} className={goldBtn}>确认记入账本</button>
        <button type="button" onClick={() => setOpen(false)} className={ghostBtn}>取消</button>
      </div>
      <p className="mt-1.5 text-[11px] text-[var(--dim)]">不保存出生日期时辰；游客仅存本机，登录后同步到账号。</p>
    </div>
  );
}

export function LedgerPanel() {
  const [entries, setEntries] = useLedgerEntries();
  const [claim, setClaim] = useState("");
  const [confidence, setConfidence] = useState(70);
  const [windowStart, setWindowStart] = useState(new Date().toISOString().slice(0, 10));
  const [windowEnd, setWindowEnd] = useState("");
  const [basis, setBasis] = useState("");
  const [formError, setFormError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const stats = ledgerStats(entries);
  const dueCount = entries.filter((e) => e.status === "pending" && (e.windowEnd ?? e.dueDate) <= today).length;
  const guest = !isLoggedInScope();
  const add = () => {
    if (!claim.trim()) { setFormError("先写下断语内容，如「2027年事业有晋升机会」。"); return; }
    if (!windowEnd) { setFormError("选应期窗口结束日，到期回来核对是否应验。"); return; }
    if (windowStart > windowEnd) { setFormError("应期窗口开始不能晚于结束。"); return; }
    setFormError("");
    setEntries(addLedgerDraft({ claim, confidence, windowStart, windowEnd, basis, source: "手动记录" }));
    setClaim(""); setBasis(""); setWindowEnd("");
  };
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-base font-bold">预测账本</h3>
        <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">断语 · 置信度 · 到期回访 · 命中率</span>
      </div>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        把每次断语记下来，到期回来核对命中与否——命理准不准，账本说了算。条目保存后不可修改，回访确认后锁定；不含出生信息。
      </p>
      {guest && (
        <p role="status" className="mt-2 rounded-lg border border-[var(--gold)]/60 bg-[var(--surface-2)] px-3 py-2 text-[13px] font-bold text-[var(--gold)]">
          游客账本仅存本机，登录后同步到账号；换设备或清浏览器数据会丢失。
        </p>
      )}
      <div className="mt-3 grid grid-cols-3 gap-2 text-center" aria-label="账本统计">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-2.5">
          <p className="font-ziwei-serif text-xl font-black text-[var(--gold)]">{entries.length}</p>
          <p className="text-[11px] text-[var(--dim)]">已记断语</p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-2.5">
          <p className="font-ziwei-serif text-xl font-black text-[var(--gold)]">{stats.hitRate === null ? "—" : `${stats.hitRate}%`}</p>
          <p className="text-[11px] text-[var(--dim)]">加权命中率（已回访{stats.resolved}条）</p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-2.5">
          <p className={`font-ziwei-serif text-xl font-black ${dueCount ? "text-[var(--vermillion)]" : "text-[var(--gold)]"}`}>{dueCount}</p>
          <p className="text-[11px] text-[var(--dim)]">到期未回访</p>
        </div>
      </div>
      <p className="mt-2 text-[12px] leading-5 text-[var(--dim)]">
        统计口径：应验 {stats.hits} 条 · 部分应验 {stats.partials} 条（按 0.5 计）· 未应验 {stats.misses} 条；
        健康/财务/婚恋类仅供参考 {stats.referenceCount} 条，不计入命中率。
        {stats.resolved < 10 ? "已回访少于 10 条，样本太少、不具统计意义，不作准确率宣传。" : ""}
      </p>
      <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
        <label className="block text-[12px] font-bold text-[var(--dim)]" htmlFor="ledger-claim">记一条断语</label>
        <input id="ledger-claim" value={claim} maxLength={200}
          onChange={(e) => setClaim(e.target.value)}
          placeholder="如：2027年事业有晋升/跳槽窗口，化禄入官禄"
          className={`${inputCls} mt-1`} />
        <input aria-label="断语依据" value={basis} maxLength={300}
          onChange={(e) => setBasis(e.target.value)}
          placeholder="依据（可选）：宫位 / 星曜 / 四化，如 官禄宫化禄、三方四正同会"
          className={`${inputCls} mt-2`} />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="block text-[12px] text-[var(--dim)]">应期开始
            <input aria-label="应期窗口开始" type="date" value={windowStart}
              onChange={(e) => setWindowStart(e.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-[12px] text-[var(--dim)]">应期结束（回访日）
            <input aria-label="应期窗口结束" type="date" value={windowEnd}
              onChange={(e) => setWindowEnd(e.target.value)} className={`${inputCls} mt-1`} />
          </label>
        </div>
        <label className="mt-2 block text-[12px] text-[var(--dim)]">置信度 {confidence}%
          <input aria-label="断语置信度" type="range" min={5} max={95} step={5}
            value={confidence} onChange={(e) => setConfidence(Number(e.target.value))}
            className="year-slider mt-1 w-full" />
        </label>
        {formError && <p role="alert" className="mt-1.5 text-[13px] text-[var(--vermillion)]">{formError}</p>}
        <button type="button" onClick={add} className={`${goldBtn} mt-2.5`}>记入账本</button>
      </div>
      {entries.length === 0 ? (
        <p className="mt-3 rounded-lg bg-[var(--bg)] px-3 py-3 text-sm leading-6 text-[var(--dim)]">
          账本还是空的。在解读要点旁点「记入账本」，或把关键断语手动记一条，设好应期窗口；到期回来确认应验/部分应验/未应验，命中率会自动统计。
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {entries.map((e) => {
            const overdue = e.status === "pending" && (e.windowEnd ?? e.dueDate) <= today;
            return (
              <li key={e.id} className={`rounded-xl border px-3.5 py-3 ${overdue ? "border-[var(--vermillion)] bg-[var(--surface-2)]" : "border-[var(--border)] bg-[var(--bg)]"}`}>
                <p className="flex flex-wrap items-start gap-2">
                  <span className="min-w-0 flex-1 text-sm font-bold leading-6">{e.claim}</span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLE[e.status]}`}>
                    {overdue ? "到期回访" : STATUS_LABEL[e.status]}
                  </span>
                </p>
                <p className="mt-0.5 text-[12px] leading-5 text-[var(--dim)]">
                  {e.category ?? "综合"} · 置信度 {e.confidence}% · 记于 {e.createdAt} · 应期 {e.windowStart} 至 {e.windowEnd} · 来源 {e.source}
                  {e.referenceOnly ? " · 仅供参考，不作确定性断言，不计入命中率" : ""}
                </p>
                {e.basis && <p className="mt-0.5 text-[12px] leading-5 text-[var(--dim)]">依据：{e.basis}</p>}
                {e.sourceQuestion && <p className="mt-0.5 text-[12px] leading-5 text-[var(--dim)]">来源问题：{e.sourceQuestion}</p>}
                {e.sourceSummary && <p className="mt-0.5 text-[12px] leading-5 text-[var(--dim)]">解读摘要：{e.sourceSummary}</p>}
                <span className="mt-1 block"><ScoreBar value={e.confidence} label="置信度" /></span>
                {e.status === "pending" ? (
                  <ReviewButtons entry={e} onDone={setEntries} />
                ) : (
                  <p className="mt-2 text-[12px] leading-5 text-[var(--dim)]">
                    已回访锁定{e.reviewedAt ? `（${e.reviewedAt}）` : ""}，不可改回待回访。
                    {e.reviewNote ? `备注：${e.reviewNote}` : ""}
                  </p>
                )}
                <div className="mt-2 flex justify-end">
                  {confirmDelete === e.id ? (
                    <span className="flex gap-1.5">
                      <button type="button" onClick={() => { setEntries(deleteLedgerEntry(e.id)); setConfirmDelete(null); }}
                        className="rounded-full bg-[var(--vermillion)] px-2.5 py-1 text-[12px] font-bold text-white">确认删除整条</button>
                      <button type="button" onClick={() => setConfirmDelete(null)}
                        className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[12px] font-bold text-[var(--dim)]">取消</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirmDelete(e.id)}
                      aria-label={`删除断语：${e.claim}`}
                      className="rounded-full px-2.5 py-1 text-[12px] font-bold text-[var(--vermillion)]">删除</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ================= 7. 年度运势报告（2027 传播钩子） =================
   复用 annualReport 服务端（流年/大限四化、四象限参考分、逐月流月）：
   全年总览判语+说人话、四象限、关键应期月（只标触发不作吉凶断言）、
   大限流年叠宫；竖版长图海报 Canvas 本地绘制（盘面缩略+四象限+应期轴
   +站点短链 UTM），隐藏出生信息（不画日期/时间/城市/姓名）。
   游客简版：总览+一象限+应期轴+简版海报，完整版引导注册。 */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxWidth && line) { lines.push(line); line = ch; }
    else line += ch;
  }
  if (line) lines.push(line);
  return lines;
}

export const ANNUAL_YEAR = 2027;
const ANNUAL_SHARE_URL =
  "guanxing.damengmeng.us.ci/?utm_source=poster&utm_medium=share&utm_campaign=annual2027";
const DOMAIN_PLAIN: Record<string, string> = {
  "事业": "换工作、升职、职责变化看这里",
  "财运": "收入、存款、置业节奏看这里",
  "感情": "关系推进与相处模式看这里",
  "健康": "体质倾向与作息提醒，只提醒不诊断",
};

/** CF 接口适配：服务端未返回展示分/等级判语/大限四化时按同一公式
    补齐（原始分 5–95 → 展示分 60–98，等级分段与 Space 服务端一致）；
    服务端补齐字段后以服务端值为准。 */
const annualDisplayScore = (raw: number): number =>
  Math.round(60 + (Math.max(5, Math.min(95, raw)) - 5) / 90 * 38);
function annualGrade(display: number): { grade: string; verdict: string } {
  if (display >= 90) return { grade: "甲等", verdict: "进取年" };
  if (display >= 82) return { grade: "乙等", verdict: "稳进年" };
  if (display >= 74) return { grade: "丙等", verdict: "蓄力年" };
  if (display >= 66) return { grade: "丁等", verdict: "守成年" };
  return { grade: "戊等", verdict: "沉潜年" };
}
function normalizeAnnual(r: AnnualResult): AnnualResult {
  const domains = (r.domains ?? []).map((d: AnnualResult["domains"][number]) => {
    if (typeof d.displayScore === "number" && d.grade) return d;
    const displayScore = annualDisplayScore(d.score ?? 50);
    const { grade, verdict } = annualGrade(displayScore);
    return { ...d, displayScore, grade, verdict: verdict.replace(/年$/, "") };
  });
  const overallDisplay = typeof r.overallDisplay === "number"
    ? r.overallDisplay : annualDisplayScore(r.overall ?? 50);
  const g = annualGrade(overallDisplay);
  return {
    ...r, domains, overallDisplay,
    overallGrade: r.overallGrade || g.grade,
    overallVerdict: r.overallVerdict || g.verdict,
    decadalMutagen: r.decadalMutagen ?? [],
  };
}

/** 关键应期月：按流月四化触发强度（偏离中位+落宫信号数）取前四，只标触发。 */
function triggerMonths(r: AnnualResult) {
  return [...r.months]
    .map((m) => ({ ...m, strength: Math.abs(m.score - 50) + m.lines.length * 6 }))
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 4)
    .sort((a, b) => a.month - b.month);
}

const GRID_BRANCHES_ANNUAL = ["巳", "午", "未", "申", "辰", "酉", "卯", "戌", "寅", "丑", "子", "亥"];
const GRID_POS: Record<string, [number, number]> = {
  "巳": [0, 0], "午": [1, 0], "未": [2, 0], "申": [3, 0],
  "辰": [0, 1], "酉": [3, 1], "卯": [0, 2], "戌": [3, 2],
  "寅": [0, 3], "丑": [1, 3], "子": [2, 3], "亥": [3, 3],
};

function drawAnnualPoster(
  canvas: HTMLCanvasElement, r: AnnualResult, chart: Chart,
  size: "9:16" | "3:4", guest: boolean,
) {
  const W = 1080, H = size === "9:16" ? 1920 : 1440;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const BG = cssToken("--bg", "#14100b"), GOLD = cssToken("--gold", "#d6bc8a"),
    INK = cssToken("--text", "#f3ecdc"), DIM = cssToken("--dim", "#b8b2a4"),
    TRACK = cssToken("--border", "#2c2a24"), PANEL = cssToken("--surface-2", "#2d2417"),
    KE = cssToken("--ke", "#4d8a72"), JI = cssToken("--vermillion", "#d4655a");
  const SERIF = "'Noto Serif SC', 'Songti SC', serif";
  const triggers = triggerMonths(r);
  const triggerSet = new Set(triggers.map((m) => m.month));
  const topDomain = [...r.domains].sort((a, b) => b.score - a.score)[0];

  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, W - 72, H - 72);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = `700 32px ${SERIF}`;
  ctx.fillText("观 星 阁 · GUANXING", W / 2, 112);
  ctx.fillStyle = INK;
  ctx.font = `900 ${size === "9:16" ? 84 : 72}px ${SERIF}`;
  ctx.fillText(`${r.year} 年度运势报告`, W / 2, size === "9:16" ? 212 : 196);
  ctx.fillStyle = DIM;
  const subtitle =
    `流年${r.yearlyStemBranch} · 流年命宫落${r.yearlyMing} · 大限${r.decadalRange[0]}–${r.decadalRange[1]}岁行${r.decadalPalace}`;
  let subtitleSize = 30;
  ctx.font = `400 ${subtitleSize}px sans-serif`;
  while (ctx.measureText(subtitle).width > W - 180 && subtitleSize > 18) {
    subtitleSize -= 1;
    ctx.font = `400 ${subtitleSize}px sans-serif`;
  }
  ctx.fillText(subtitle, W / 2, size === "9:16" ? 266 : 244);

  /* 版式预算（防重叠）：页脚先预留固定区（域名+说明钉在底部 176px 内，
     应期行基线不得进入），应期轴区固定 140px；摘要按实际行数占高，
     剩余高度再分给盘面格与四象限框——内容超高先压盘面、再压象限框，
     还不够才逐级减少摘要行数。短摘要时反向放大盘面/象限框填满，
     余量留作应期轴上方间距，任何情况下各区不重叠。 */
  const tall = size === "9:16";
  const footerTop = H - 176;
  const yingqiH = 140;
  const y0 = tall ? 330 : 292;
  const summaryFont = tall ? 32 : 29, summaryLh = tall ? 44 : 40;
  const plainFont = tall ? 27 : 25, plainLh = tall ? 40 : 36;
  const summary = r.reasoning.summary || r.reasoning.conclusion.split("\n")[0] || "";
  const plain = r.reasoning.summaryPlain ? `说人话：${r.reasoning.summaryPlain}` : "";
  const gapGrid = tall ? 36 : 24;
  let gapQuad = tall ? 36 : 24;
  const gridNominal = tall ? 600 : 452, boxNominal = tall ? 168 : 132;
  const gridMin = tall ? 520 : 330, boxMin = tall ? 142 : 110;
  const gridCap = tall ? 640 : 470, boxCap = tall ? 182 : 140;
  const preferredTotal = gridMin + boxMin * 2 + 20;
  let summaryLines: string[] = [], plainLines: string[] = [], summaryBlock = 0, remaining = 0;
  for (const [capS, capP] of [[3, 3], [3, 2], [2, 2], [2, 1], [1, 1]] as const) {
    ctx.font = `700 ${summaryFont}px ${SERIF}`;
    summaryLines = wrapText(ctx, summary, 560).slice(0, capS);
    ctx.font = `400 ${plainFont}px sans-serif`;
    plainLines = plain ? wrapText(ctx, plain, 560).slice(0, capP) : [];
    summaryBlock = Math.max(tall ? 140 : 132,
      8 + summaryLines.length * summaryLh + plainLines.length * plainLh + 18);
    remaining = footerTop - (y0 + summaryBlock) - yingqiH - gapGrid - gapQuad;
    if (remaining >= preferredTotal || (capS === 1 && capP === 1)) break;
  }
  let grid = gridNominal, boxH = boxNominal;
  const nominalTotal = gridNominal + boxNominal * 2 + 20;
  if (remaining < nominalTotal) {
    let deficit = nominalTotal - remaining;
    const gridCut = Math.min(deficit, grid - gridMin);
    grid -= gridCut; deficit -= gridCut;
    const boxCut = Math.min(Math.ceil(deficit / 2), boxH - boxMin);
    boxH -= boxCut; deficit -= boxCut * 2;
    if (deficit > 0) {
      const cut2 = Math.min(deficit, grid - 300);
      grid -= cut2; deficit -= cut2;
    }
    if (deficit > 0) boxH = Math.max(96, boxH - Math.ceil(deficit / 2));
  } else if (remaining > nominalTotal) {
    let extra = remaining - nominalTotal;
    const gridAdd = Math.min(extra, gridCap - grid);
    grid += gridAdd; extra -= gridAdd;
    const boxAdd = Math.min(Math.floor(extra / 2), boxCap - boxH);
    boxH += boxAdd; extra -= boxAdd * 2;
  }
  // 余量（或极端压缩后的缺口）并入象限框与应期轴间距，应期区始终锚在页脚预留区上方
  const leftover = remaining - (grid + boxH * 2 + 20);
  gapQuad = Math.max(12, gapQuad + leftover);

  // 全年总览：综合分 + 判语 + 说人话
  let y = y0;
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD; ctx.font = `900 64px ${SERIF}`;
  ctx.fillText(String(r.overallDisplay), W / 2 - 300, y + 58);
  ctx.font = "400 24px sans-serif"; ctx.fillStyle = DIM;
  ctx.fillText("综合参考分", W / 2 - 300, y + 96);
  ctx.fillStyle = GOLD;
  const gradeText = `${r.overallGrade} · ${r.overallVerdict}`;
  let gradeSize = 26;
  ctx.font = `700 ${gradeSize}px ${SERIF}`;
  while (ctx.measureText(gradeText).width > 260 && gradeSize > 16) {
    gradeSize -= 1;
    ctx.font = `700 ${gradeSize}px ${SERIF}`;
  }
  ctx.fillText(gradeText, W / 2 - 300, y + 132);
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD; ctx.font = `700 ${summaryFont}px ${SERIF}`;
  let sy = y + 8;
  for (const line of summaryLines) {
    ctx.fillText(line, W / 2 - 160, sy); sy += summaryLh;
  }
  if (plainLines.length > 0) {
    ctx.fillStyle = INK; ctx.font = `400 ${plainFont}px sans-serif`;
    for (const line of plainLines) {
      ctx.fillText(line, W / 2 - 160, sy + 6); sy += plainLh;
    }
  }
  y = y0 + summaryBlock;

  // 盘面缩略：十二宫格（只画宫名与主星，不含出生信息；格内字号随格边缩放）
  const cell = grid / 4;
  const gx = (W - grid) / 2;
  const byBranch = new Map(chart.palaces.map((p) => [p.branch, p]));
  ctx.textAlign = "center";
  for (const branch of GRID_BRANCHES_ANNUAL) {
    const pos = GRID_POS[branch];
    const p = byBranch.get(branch);
    if (!pos || !p) continue;
    const x = gx + pos[0] * cell, yy = y + pos[1] * cell;
    const isYearly = p.name === r.yearlyMing;
    const isDecadal = p.name === r.decadalPalace;
    ctx.fillStyle = isYearly ? PANEL : BG;
    ctx.fillRect(x + 3, yy + 3, cell - 6, cell - 6);
    ctx.strokeStyle = isYearly ? GOLD : TRACK;
    ctx.lineWidth = isYearly ? 3 : 1.5;
    ctx.strokeRect(x + 3, yy + 3, cell - 6, cell - 6);
    ctx.fillStyle = isYearly ? GOLD : INK;
    ctx.font = `700 ${Math.min(27, Math.round(cell * 0.2))}px ${SERIF}`;
    ctx.fillText(p.name, x + cell / 2, yy + cell * 0.34);
    ctx.fillStyle = DIM;
    const stars = (p.majorStars.map((s) => s.name).join("·") || "借对宫").slice(0, 7);
    let starSize = Math.min(23, Math.round(cell * 0.17));
    ctx.font = `400 ${starSize}px sans-serif`;
    while (ctx.measureText(stars).width > cell - 14 && starSize > 11) {
      starSize -= 1;
      ctx.font = `400 ${starSize}px sans-serif`;
    }
    ctx.fillText(stars, x + cell / 2, yy + cell * 0.58);
    if (isYearly || isDecadal) {
      const tag = isYearly && isDecadal ? "流年命宫 · 大限" : isYearly ? "流年命宫" : "大限宫";
      let tagSize = Math.min(21, Math.round(cell * 0.16));
      ctx.fillStyle = GOLD; ctx.font = `700 ${tagSize}px sans-serif`;
      while (ctx.measureText(tag).width > cell - 12 && tagSize > 10) {
        tagSize -= 1;
        ctx.font = `700 ${tagSize}px sans-serif`;
      }
      ctx.fillText(tag, x + cell / 2, yy + cell * 0.82);
    }
  }
  // 中央格
  ctx.fillStyle = PANEL;
  ctx.fillRect(gx + cell + 3, y + cell + 3, cell * 2 - 6, cell * 2 - 6);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
  ctx.strokeRect(gx + cell + 3, y + cell + 3, cell * 2 - 6, cell * 2 - 6);
  ctx.fillStyle = GOLD;
  ctx.font = `900 ${Math.min(54, Math.round(grid * 0.1))}px ${SERIF}`;
  ctx.fillText(`${r.year}`, W / 2, y + grid / 2 - 6);
  ctx.fillStyle = DIM;
  const centerSub = `${chart.fiveElementsClass} · 命宫${chart.soulPalaceBranch}`;
  let centerSubSize = 24;
  ctx.font = `400 ${centerSubSize}px sans-serif`;
  while (ctx.measureText(centerSub).width > cell * 2 - 28 && centerSubSize > 12) {
    centerSubSize -= 1;
    ctx.font = `400 ${centerSubSize}px sans-serif`;
  }
  ctx.fillText(centerSub, W / 2, y + grid / 2 + 38);
  y += grid + gapGrid;

  // 四象限 2×2（游客简版只亮一象限，其余锁定；框高由版式预算定，内部
  // 标题/进度条/等级行按框高排布，进度条随框压缩上移，不压等级文字）
  const boxW = (W - 220 - 24) / 2;
  r.domains.forEach((d, i) => {
    const x = 110 + (i % 2) * (boxW + 24);
    const yy = y + Math.floor(i / 2) * (boxH + 20);
    const locked = guest && topDomain !== undefined && d.name !== topDomain.name;
    ctx.fillStyle = PANEL;
    ctx.beginPath(); ctx.roundRect(x, yy, boxW, boxH, 18); ctx.fill();
    ctx.strokeStyle = TRACK; ctx.lineWidth = 1.5; ctx.stroke();
    const titleSize = boxH >= 150 ? 34 : boxH >= 125 ? 31 : 28;
    const scoreSize = boxH >= 150 ? 44 : boxH >= 125 ? 40 : 36;
    ctx.textAlign = "left";
    ctx.fillStyle = INK; ctx.font = `700 ${titleSize}px ${SERIF}`;
    ctx.fillText(d.name, x + 28, yy + titleSize + 14);
    ctx.textAlign = "right";
    ctx.fillStyle = locked ? DIM : GOLD; ctx.font = `900 ${scoreSize}px ${SERIF}`;
    ctx.fillText(locked ? "？" : String(d.displayScore), x + boxW - 28, yy + scoreSize + 10);
    ctx.textAlign = "left";
    if (locked) {
      ctx.fillStyle = DIM; ctx.font = "400 25px sans-serif";
      ctx.fillText("注册解锁完整版", x + 28, yy + Math.min(102, boxH - 24));
    } else {
      // 进度条按框高定位（3:4 框高 132 时条顶 57，原固定 72 会压等级行）
      const barTop = yy + Math.round(boxH * 0.43);
      const barH = boxH >= 140 ? 16 : 14;
      ctx.fillStyle = TRACK;
      ctx.beginPath(); ctx.roundRect(x + 28, barTop, boxW - 56, barH, barH / 2); ctx.fill();
      ctx.fillStyle = d.displayScore >= 82 ? KE : d.displayScore < 66 ? JI : GOLD;
      ctx.beginPath();
      ctx.roundRect(x + 28, barTop,
        Math.max(barH, (boxW - 56) * (d.displayScore - 60) / 38), barH, barH / 2);
      ctx.fill();
      const gradeFont = boxH >= 140 ? 24 : 22;
      const gradeY = yy + boxH - 20;
      ctx.fillStyle = GOLD; ctx.font = `700 ${gradeFont}px ${SERIF}`;
      const domainGrade = `${d.grade} · ${d.verdict}`;
      ctx.fillText(domainGrade, x + 28, gradeY);
      // 提示语接在等级文字之后，按剩余宽度截断，不越框不压字
      const hintX = x + 28 + ctx.measureText(domainGrade).width + 18;
      ctx.fillStyle = DIM; ctx.font = `400 ${gradeFont}px sans-serif`;
      let hint = DOMAIN_PLAIN[d.name] ?? "";
      while (hint && ctx.measureText(hint).width > x + boxW - 28 - hintX) {
        hint = hint.slice(0, -1);
      }
      if (hint && hint !== (DOMAIN_PLAIN[d.name] ?? "")) {
        while (hint && ctx.measureText(`${hint}…`).width > x + boxW - 28 - hintX) {
          hint = hint.slice(0, -1);
        }
        hint = `${hint}…`;
      }
      if (hint) ctx.fillText(hint, hintX, gradeY);
    }
  });
  y += boxH * 2 + 20 + gapQuad;

  // 应期轴：12 月触发强度点，只标触发
  ctx.textAlign = "left";
  ctx.fillStyle = DIM; ctx.font = "400 26px sans-serif";
  ctx.fillText("关键应期月 · 只标触发，不作吉凶断言", 110, y);
  y += 44;
  const axisW = W - 220;
  ctx.strokeStyle = TRACK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(110, y); ctx.lineTo(110 + axisW, y); ctx.stroke();
  ctx.textAlign = "center";
  r.months.forEach((m, i) => {
    const x = 110 + (axisW / 11) * i;
    const hot = triggerSet.has(m.month);
    ctx.beginPath(); ctx.arc(x, y, hot ? 13 : 7, 0, Math.PI * 2);
    ctx.fillStyle = hot ? GOLD : DIM; ctx.fill();
    ctx.fillStyle = hot ? GOLD : DIM;
    ctx.font = `${hot ? "700" : "400"} 23px sans-serif`;
    ctx.fillText(`${m.month}月`, x, y + 44);
  });
  y += 84;
  ctx.fillStyle = GOLD; ctx.font = `700 30px ${SERIF}`;
  ctx.fillText(`应期触发：${triggers.map((m) => `${m.month}月`).join(" · ")}`, W / 2, y);

  // 页脚：站点短链 UTM + 隐藏出生信息
  ctx.fillStyle = INK;
  let linkSize = 27;
  ctx.font = `700 ${linkSize}px sans-serif`;
  while (ctx.measureText(ANNUAL_SHARE_URL).width > W - 180 && linkSize > 16) {
    linkSize -= 1;
    ctx.font = `700 ${linkSize}px sans-serif`;
  }
  ctx.fillText(ANNUAL_SHARE_URL, W / 2, H - 108);
  ctx.fillStyle = DIM;
  const footerNote = "排一次盘，看全年事业财运感情应期 · 已隐藏出生信息 · 传统文化参考，只谈倾向";
  let noteSize = 23;
  ctx.font = `400 ${noteSize}px sans-serif`;
  while (ctx.measureText(footerNote).width > W - 160 && noteSize > 14) {
    noteSize -= 1;
    ctx.font = `400 ${noteSize}px sans-serif`;
  }
  ctx.fillText(footerNote, W / 2, H - 64);
}

const annualCache = new Map<string, AnnualResult>();
export function AnnualReportPanel({ birth, chart, guest, onLogin, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; chart: Chart; guest?: boolean; onLogin?: () => void;
  pending: boolean; onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const [year, setYear] = useState(ANNUAL_YEAR);
  const [saved, setSaved] = useState("");
  const [ledgerNote, setLedgerNote] = useState("");
  const [shareNote, setShareNote] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const key = `${birthKey(birth)}|${year}`;
  const { result, loading, error, retry } = usePanel(annualCache, key,
    () => api.annualReport({ ...birth, year }).then(normalizeAnnual), "年度运势报告");
  useEffect(() => {
    if (result && canvasRef.current)
      drawAnnualPoster(canvasRef.current, result, chart, "9:16", !!guest);
  }, [result, chart, guest]);

  const downloadPoster = (size: "9:16" | "3:4") => {
    if (!result) return;
    const off = document.createElement("canvas");
    drawAnnualPoster(off, result, chart, size, !!guest);
    downloadCanvas(off, `${result.year}年度运势报告-${size === "9:16" ? "竖版长图" : "小红书3比4"}.png`);
    setSaved(size);
    setTimeout(() => setSaved(""), 2600);
  };
  const copyShare = async () => {
    if (!result) return;
    const text = `我刚排了 ${result.year} 年度运势报告：综合参考分 ${result.overallDisplay}（${result.overallGrade}·${result.overallVerdict}），四象限和关键应期月都有，盘面已隐藏出生信息。`
      + `你也来排一次盘看看 → https://${ANNUAL_SHARE_URL}`;
    try {
      await navigator.clipboard.writeText(text);
      setShareNote("分享文案已复制，粘贴到小红书/朋友圈即可。");
    } catch {
      setShareNote(text);
    }
  };

  const triggers = result ? triggerMonths(result) : [];
  const triggerSet = new Set(triggers.map((m) => m.month));
  const topDomain = result
    ? [...result.domains].sort((a, b) => b.score - a.score)[0] : undefined;

  return (
    <PanelShell title={`${ANNUAL_YEAR} 年度运势报告`} badge="AI 综合分析"
      intro={guest
        ? "游客简版：全年总览 + 一象限 + 关键应期月，简版海报可直接保存分享；注册后解锁完整四象限、叠宫细节与完整版海报。"
        : "全年总览判语+说人话、事业/财运/感情/健康四象限、关键应期月（只标触发）、大限流年叠宫；竖版长图海报一键保存，已隐藏出生信息。"}
      loading={loading} error={error} onRetry={retry} hideRetry={!!guest && !!result}
      loadingText="正在叠大限流年、查图谱依据并生成年度报告…">
      {!guest && (
        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="选择报告年份">
          {[ANNUAL_YEAR - 1, ANNUAL_YEAR, ANNUAL_YEAR + 1].map((yy) => (
            <button key={yy} type="button" onClick={() => setYear(yy)} aria-pressed={year === yy}
              className={`rounded-full px-3.5 py-1.5 text-sm font-bold tabular-nums ${year === yy
                ? "bg-[var(--gold)] text-[var(--on-accent)]"
                : "border border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)]"}`}>
              {yy}年{yy === ANNUAL_YEAR ? "（年度报告）" : ""}
            </button>
          ))}
        </div>
      )}
      {result && (
        <div className="mt-3">
          <p className="mb-2 text-[12px] font-bold tracking-[0.2em] text-[var(--gold)]">
            全年总览 · 综合参考分 {result.overallDisplay} · {result.overallGrade} · {result.overallVerdict}
          </p>
          <DualSummary reasoning={result.reasoning} />

          {/* 大限流年叠宫 */}
          <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
            <p className="text-sm font-bold">大限 × 流年叠宫
              <span className="ml-2 text-[11px] font-normal text-[var(--dim)]">点宫名在左侧盘面标注</span>
            </p>
            <div className="mt-2 grid gap-2 text-[13px] leading-6 sm:grid-cols-2">
              <p>
                <button type="button" className="font-bold text-[var(--gold)] underline decoration-[var(--gold)]/40 underline-offset-4"
                  aria-label={`在盘面标注流年命宫${result.yearlyMing}`}
                  onClick={() => onAnnotate(`${result.year}流年命宫`, [result.yearlyMing].filter(Boolean))}>
                  流年{result.yearlyStemBranch}命宫落{result.yearlyMing}
                </button>
                <span className="block text-[var(--dim)]">
                  流年四化：{result.yearlyMutagen.map((m) => `${m.star}化${m.mutagen}入${m.palace}`).join("、") || "—"}
                </span>
              </p>
              <p>
                <button type="button" className="font-bold text-[var(--gold)] underline decoration-[var(--gold)]/40 underline-offset-4"
                  aria-label={`在盘面标注大限宫${result.decadalPalace}`}
                  onClick={() => onAnnotate("当前大限", [result.decadalPalace].filter(Boolean))}>
                  大限{result.decadalRange[0]}–{result.decadalRange[1]}岁行{result.decadalPalace}
                  {result.decadalStemBranch ? `（${result.decadalStemBranch}）` : ""}
                </button>
                <span className="block text-[var(--dim)]">
                  大限四化：{result.decadalMutagen.map((m) => `${m.star}化${m.mutagen}入${m.palace}`).join("、") || "—"}
                </span>
              </p>
            </div>
          </div>

          {/* 四象限 */}
          <p className="mt-4 text-sm font-bold">四象限
            <span className="ml-2 text-[11px] font-normal text-[var(--dim)]">参考分只谈倾向，点卡在盘面标注对应宫位</span>
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="事业财运感情健康四象限">
            {result.domains.map((d) => {
              const locked = !!guest && topDomain !== undefined && d.name !== topDomain.name;
              if (locked) {
                return (
                  <div key={d.name}
                    className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] px-3 py-3">
                    <span className="flex items-baseline justify-between">
                      <span className="font-ziwei-serif text-sm font-bold">{d.name}</span>
                      <span className="text-[11px] text-[var(--dim)]">{d.targets.join("+")}</span>
                    </span>
                    <p className="mt-2 text-[12px] leading-5 text-[var(--dim)]">
                      {DOMAIN_PLAIN[d.name]}——完整解读注册后解锁。
                    </p>
                    {onLogin && (
                      <button type="button" onClick={onLogin}
                        aria-label={`注册解锁${d.name}象限完整解读`}
                        className="mt-2 rounded-full border border-[var(--gold)]/60 px-3 py-1 text-[12px] font-bold text-[var(--gold)]">
                        注册解锁
                      </button>
                    )}
                  </div>
                );
              }
              return (
                <button key={d.name} type="button"
                  onClick={() => onAnnotate(`${result.year}年${d.name}`, d.targets)}
                  aria-label={`${result.year}年${d.name}参考分${d.displayScore}，${d.grade}${d.verdict}，${DOMAIN_PLAIN[d.name] ?? ""}`}
                  className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-left hover:border-[var(--gold)]">
                  <span className="flex items-baseline justify-between">
                    <span className="font-ziwei-serif text-sm font-bold">{d.name}</span>
                    <span className="text-[11px] text-[var(--dim)]">{d.targets.join("+")}</span>
                  </span>
                  <span className="mt-1.5 block"><ScoreBar value={d.displayScore} label={`${d.name}参考分`} danger={d.displayScore < 66} /></span>
                  <span className="mt-1 block text-[12px] font-bold text-[var(--gold)]">{d.grade} · {d.verdict}</span>
                  <span className="mt-1 block text-[11px] leading-4 text-[var(--dim)]">{DOMAIN_PLAIN[d.name]}</span>
                  {d.lines.length > 0 && (
                    <span className="mt-1 block text-[10px] leading-4 text-[var(--dim)]">{d.lines.join("；")}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* 关键应期月：应期轴只标触发 */}
          <p className="mt-4 text-sm font-bold">关键应期月
            <span className="ml-2 text-[11px] font-normal text-[var(--dim)]">
              金点为流月四化触发较强的月份，只标触发位置，不作吉凶断言；点月份标注流月命宫
            </span>
          </p>
          <div className="mt-2 flex items-end gap-1" role="group" aria-label="逐月应期触发轴">
            {result.months.map((m) => (
              <button key={m.month} type="button"
                onClick={() => onAnnotate(`${result.year}年${m.month}月流月`, [m.monthlyMing].filter(Boolean))}
                aria-label={`${m.label}流月${m.stemBranch}，流月命宫${m.monthlyMing}${triggerSet.has(m.month) ? "，关键应期月（触发较强）" : ""}`}
                className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className={`text-[10px] font-bold ${triggerSet.has(m.month) ? "text-[var(--gold)]" : "text-[var(--dim)]"}`}>
                  {triggerSet.has(m.month) ? "触发" : "·"}
                </span>
                <span className={`w-full rounded-t ${triggerSet.has(m.month)
                  ? "bg-[var(--gold)]"
                  : "bg-[var(--surface-2)] ring-1 ring-[var(--border)]"}`}
                  style={{ height: `${Math.max(10, Math.abs(m.score - 50) * 1.1 + m.lines.length * 7)}px` }} />
                <span className="text-[10px] text-[var(--dim)]">{m.month}月</span>
              </button>
            ))}
          </div>
          {!guest && (
            <ul className="mt-2 space-y-1 text-[12px] leading-5 text-[var(--dim)]">
              {triggers.map((m) => (
                <li key={m.month}>
                  <b className="text-[var(--gold)]">{m.month}月</b>
                  {" "}流月{m.stemBranch}命宫落{m.monthlyMing}
                  {m.mutagen.length > 0 && `，${m.mutagen.map((x) => `${x.star}化${x.mutagen}入${x.palace}`).join("、")}`}
                  {m.lines.length > 0 && `；${m.lines.join("；")}`}
                </li>
              ))}
            </ul>
          )}

          {!guest && (result.yi.length > 0 || result.shen.length > 0) && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--ke)]/60 bg-[var(--bg)] px-3.5 py-2.5">
                <p className="text-sm font-bold text-[var(--good)]">今年可借势（倾向）</p>
                <ul className="mt-1 space-y-0.5 text-[13px] leading-5 text-[var(--dim)]">
                  {result.yi.map((t) => <li key={t}>· {t}</li>)}
                </ul>
              </div>
              <div className="rounded-xl border border-[var(--vermillion)]/60 bg-[var(--bg)] px-3.5 py-2.5">
                <p className="text-sm font-bold text-[var(--vermillion)]">今年需留余地</p>
                <ul className="mt-1 space-y-0.5 text-[13px] leading-5 text-[var(--dim)]">
                  {result.shen.map((t) => <li key={t}>· {t}</li>)}
                </ul>
              </div>
            </div>
          )}

          {guest && onLogin && (
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[var(--gold)]/60 bg-[var(--gold)]/10 px-3.5 py-3">
              <p className="min-w-0 flex-1 text-sm leading-6">
                <b className="font-ziwei-serif text-[var(--gold)]">这是简版报告。</b>
                注册后解锁完整四象限、应期月细节、宜与慎和完整版海报，还能把年度断语记入预测账本到期回访。
              </p>
              <button type="button" onClick={onLogin}
                className="shrink-0 rounded-full bg-[var(--gold)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]">
                注册 / 登录看完整版
              </button>
            </div>
          )}

          {/* 竖版长图海报 */}
          <canvas ref={canvasRef} role="img"
            aria-label={`${result.year}年度运势报告${guest ? "简版" : ""}海报：综合参考分${result.overallDisplay}（${result.overallGrade}·${result.overallVerdict}），四象限与关键应期月${triggers.map((m) => `${m.month}月`).join("、")}，已隐藏出生信息`}
            className="mx-auto mt-4 w-full max-w-[360px] rounded-lg border border-[var(--border)]" />
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={() => downloadPoster("9:16")}
              aria-label="下载竖版长图海报，9比16，适合朋友圈"
              className={goldBtn}>
              {saved === "9:16" ? "已保存 ✓" : `保存${guest ? "简版" : ""}长图海报（9:16）`}
            </button>
            <button type="button" onClick={() => downloadPoster("3:4")}
              aria-label="下载小红书尺寸海报，3比4"
              className={ghostBtn}>
              {saved === "3:4" ? "已保存 ✓" : "小红书版（3:4）"}
            </button>
            <button type="button" onClick={() => void copyShare()} className={ghostBtn}>
              复制分享文案
            </button>
            {!guest && (
              <button type="button"
                onClick={() => {
                  const claim = result.reasoning.summary || `${result.year}年综合参考分${result.overall}`;
                  addLedgerEntry(claim, Math.max(50, Math.min(85, result.overall)),
                    `${result.year}-12-31`, `${result.year}年度运势报告`);
                  setLedgerNote(`已记入预测账本，回访日 ${result.year}-12-31，到期在账本里核对命中。`);
                }}
                className={ghostBtn}>
                把年度断语记入预测账本
              </button>
            )}
          </div>
          <p className="mt-2 text-center text-[11px] leading-5 text-[var(--dim)]">
            海报含盘面缩略、四象限与应期轴，已隐藏出生日期、时间、城市与姓名。
          </p>
          {shareNote && <p className="mt-2 text-center text-[13px] leading-6 text-[var(--gold)]" aria-live="polite">{shareNote}</p>}
          {ledgerNote && <p className="mt-2 text-center text-[13px] text-[var(--gold)]" aria-live="polite">{ledgerNote}</p>}
          {!guest && (
            <PushRow pending={pending} onPush={onPushReasoning}
              askText={`${result.year}年度运势报告`} reasoning={result.reasoning} />
          )}
          <CitationsFold citations={result.reasoning.citations} />
        </div>
      )}
    </PanelShell>
  );
}

/* ================= 8. 命理档案馆（本地） ================= */
export interface ArchiveEntry {
  id: string; date: string; title: string;
  summary: string; summaryPlain: string;
  points: string[]; cautions: string[];
  chartLabel?: string; // 所属命盘（档案馆分组，旧条目缺省归未分组）
}
export interface ChartArchiveItem {
  id: string; label: string; tag: string;
  date: string; time: string; gender: "male" | "female"; city?: string;
  createdAt?: string;
}
const CHART_TAGS = ["自己", "家人", "客户", "朋友", "其他"] as const;
function splitChartLabel(label: string): { tag: string; name: string } {
  const m = label.match(/^【(.+?)】(.+)$/);
  return m ? { tag: m[1]!, name: m[2]! } : { tag: "自己", name: label };
}
function loadGuestCharts(): ChartArchiveItem[] {
  try {
    const raw = JSON.parse(readData("charts") ?? "[]") as ChartArchiveItem[];
    return Array.isArray(raw) ? raw.filter((c) => c && c.date && c.time) : [];
  } catch { return []; }
}
/** 归档前剥除疑似出生信息原文（日期/时间），档案只留解读结论 */
const stripBirthLike = (text: string) =>
  text.replace(/\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?/g, "〔日期已隐去〕")
    .replace(/\d{1,2}[:：]\d{2}/g, "〔时间已隐去〕");
export function loadArchive(): ArchiveEntry[] {
  try {
    const raw = JSON.parse(readData("archive") ?? "[]") as ArchiveEntry[];
    return Array.isArray(raw) ? raw.filter((e) => e && e.title) : [];
  } catch { return []; }
}
export function archiveReasoning(reasoning: Reasoning, chartLabel?: string): void {
  if (!reasoning.summary && !reasoning.conclusion) return;
  const entry: ArchiveEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    date: new Date().toISOString().slice(0, 10),
    title: stripBirthLike(reasoning.title || "解读"),
    summary: stripBirthLike(reasoning.summary || reasoning.conclusion.split("\n")[0] || ""),
    summaryPlain: stripBirthLike(reasoning.summaryPlain || ""),
    points: reasoning.sections.map((s) => stripBirthLike(`${s.heading}：${s.verdict}`)).slice(0, 6),
    cautions: reasoning.cautions.map(stripBirthLike).slice(0, 4),
    chartLabel: chartLabel ? stripBirthLike(chartLabel).slice(0, 40) : undefined,
  };
  const prev = loadArchive();
  if (prev[0] && prev[0].title === entry.title && prev[0].summary === entry.summary) return;
  writeData("archive", JSON.stringify([entry, ...prev].slice(0, 100)));
}

export function ArchivePanel({ currentBirth, loggedIn, onPickChart }: {
  currentBirth?: { date: string; time: string; gender: "male" | "female"; city?: string; name?: string } | null;
  loggedIn?: boolean;
  onPickChart?: (birth: { date: string; time: string; gender: "male" | "female"; city?: string; name?: string }) => Promise<void>;
} = {}) {
  const [entries, setEntries] = useState<ArchiveEntry[]>(() => loadArchive());
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("全部");
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [charts, setCharts] = useState<ChartArchiveItem[]>([]);
  const [chartsLoading, setChartsLoading] = useState(true);
  const [saveName, setSaveName] = useState("");
  const [saveTag, setSaveTag] = useState<string>("自己");
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const persist = (next: ArchiveEntry[]) => {
    setEntries(next);
    writeData("archive", JSON.stringify(next));
  };
  const reloadCharts = async () => {
    setChartsLoading(true);
    try {
      if (loggedIn) {
        const r = await api.savedChartsList({ token: getToken() });
        setCharts(r.ok ? r.charts.map((c: any) => ({
          id: c.id, ...splitChartLabel(c.label || "未命名命盘"),
          label: c.label || "未命名命盘", date: c.date, time: c.time,
          gender: c.gender, city: c.city || undefined, createdAt: c.createdAt,
        })) : []);
      } else {
        setCharts(loadGuestCharts());
      }
    } catch { setCharts(loggedIn ? [] : loadGuestCharts()); }
    finally { setChartsLoading(false); }
  };
  useEffect(() => { void reloadCharts(); }, [loggedIn]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveCurrent = async () => {
    if (!currentBirth || !consent) return;
    const name = saveName.trim() || currentBirth.name || "未命名命盘";
    const label = `【${saveTag}】${name}`;
    setBusy("save");
    try {
      if (loggedIn) {
        const r = await api.savedChartsAdd({ token: getToken(), label,
          date: currentBirth.date, time: currentBirth.time,
          gender: currentBirth.gender, city: currentBirth.city });
        if (!r.ok) { setNotice(r.error || "保存失败，请重试。"); return; }
      } else {
        const item: ChartArchiveItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          label, tag: saveTag, date: currentBirth.date, time: currentBirth.time,
          gender: currentBirth.gender, city: currentBirth.city,
          createdAt: new Date().toISOString().slice(0, 10),
        };
        writeData("charts", JSON.stringify([item, ...loadGuestCharts()].slice(0, 20)));
      }
      setSaveName(""); setConsent(false);
      setNotice(loggedIn ? "命盘已保存到你的账号。" : "命盘已仅存本机，登录后自动同步到账号。");
      track("tool_open", { category: "tool", label: "archive_save" });
      await reloadCharts();
    } catch { setNotice("保存失败，请稍后重试。"); }
    finally { setBusy(""); }
  };
  const removeChart = async (c: ChartArchiveItem) => {
    setBusy(c.id);
    try {
      if (loggedIn) await api.savedChartsDelete({ token: getToken(), chartId: c.id });
      else writeData("charts", JSON.stringify(loadGuestCharts().filter((x) => x.id !== c.id)));
      setConfirmDeleteId("");
      setNotice(`已删除命盘档案「${c.label}」。`);
      await reloadCharts();
    } catch { setNotice("删除失败，请稍后重试。"); }
    finally { setBusy(""); }
  };
  const groups = ["全部", ...new Set(entries.map((e) => e.chartLabel || "未分组"))];
  const ledgerByChart = loadLedger().reduce<Record<string, number>>((acc, e) => {
    const k = e.chartLabel || "未分组"; acc[k] = (acc[k] ?? 0) + 1; return acc;
  }, {});
  const shown = entries.filter((e) =>
    (group === "全部" || (e.chartLabel || "未分组") === group)
    && (!query.trim() || `${e.title}${e.summary}${e.summaryPlain}${e.points.join("")}`.includes(query.trim())));
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-base font-bold">命盘档案馆</h3>
        <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">多盘管理 · 解读归档 · 账本分组</span>
        <button type="button" onClick={() => { setEntries(loadArchive()); void reloadCharts(); }}
          className="ml-auto rounded-full border border-[var(--border)] px-3 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
          刷新档案
        </button>
      </div>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        保存多张命盘（自己/家人/客户）点开直接续聊；历次解读结论按命盘归档，预测账本按命盘分组。
        出生信息默认不保存，只有你主动保存命盘时才{loggedIn ? "存入账号" : "仅存本机，登录后同步到账号"}。
      </p>
      {notice && <p role="status" className="mt-2 text-[13px] font-bold text-[var(--gold)]">{notice}</p>}

      <h4 className="mt-4 text-sm font-bold text-[var(--gold)]">我的命盘（{charts.length}/20）</h4>
      {chartsLoading ? (
        <p className="mt-2 text-sm text-[var(--dim)]">正在读取命盘档案…</p>
      ) : charts.length === 0 ? (
        <p className="mt-2 rounded-lg bg-[var(--bg)] px-3 py-3 text-sm leading-6 text-[var(--dim)]">
          还没有保存的命盘。排盘后在下方命名保存，之后点开直接续聊，不用再输生日。
        </p>
      ) : (
        <ul className="mt-2 grid gap-2">
          {charts.map((c) => (
            <li key={c.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
              <p className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-bold text-[var(--gold)]">{c.tag}</span>
                <span className="font-ziwei-serif text-[15px] font-bold">{splitChartLabel(c.label).name}</span>
                <span className="text-[12px] tabular-nums text-[var(--dim)]">
                  {c.date} {c.time} · {c.gender === "male" ? "男" : "女"}{c.city ? ` · ${c.city}` : ""}
                </span>
                <span className="ml-auto flex shrink-0 gap-1.5">
                  <button type="button" disabled={!onPickChart || busy === c.id}
                    aria-label={`打开命盘档案${c.label}续聊`}
                    onClick={() => { setBusy(c.id); void onPickChart?.({
                      date: c.date, time: c.time, gender: c.gender, city: c.city,
                      name: splitChartLabel(c.label).name,
                    }).finally(() => setBusy("")); }}
                    className="rounded-full bg-[var(--gold)] px-3 py-1.5 text-[12px] font-bold text-[var(--on-accent)] disabled:opacity-50">
                    {busy === c.id ? "排盘中…" : "打开续聊"}
                  </button>
                  {confirmDeleteId === c.id ? (
                    <>
                      <button type="button" onClick={() => void removeChart(c)}
                        className="rounded-full bg-[var(--vermillion)] px-3 py-1.5 text-[12px] font-bold text-white">确认删除</button>
                      <button type="button" onClick={() => setConfirmDeleteId("")} className={ghostBtn}>取消</button>
                    </>
                  ) : (
                    <button type="button" onClick={() => setConfirmDeleteId(c.id)}
                      aria-label={`删除命盘档案${c.label}`}
                      className="rounded-full border border-[var(--border)] px-3 py-1.5 text-[12px] text-[var(--dim)] hover:border-[var(--vermillion)] hover:text-[var(--vermillion)]">
                      删除
                    </button>
                  )}
                </span>
              </p>
            </li>
          ))}
        </ul>
      )}

      {currentBirth && (
        <div className="mt-3 rounded-xl border border-[var(--gold)]/50 bg-[var(--bg)] px-3.5 py-3">
          <p className="text-sm font-bold">保存当前命盘</p>
          <p className="mt-0.5 text-[12px] leading-5 text-[var(--dim)]">
            当前盘 {currentBirth.date} {currentBirth.time} · {currentBirth.gender === "male" ? "男" : "女"}
            {currentBirth.city ? ` · ${currentBirth.city}` : ""}。
            {loggedIn ? "保存后出生信息存入你的账号，可随时删除。" : "游客保存仅存本机浏览器，登录后自动同步到账号，可随时删除。"}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input aria-label="命盘档案名称" value={saveName} maxLength={30}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder={currentBirth.name || "档案名称，如：妈妈"}
              className={`${inputCls} min-w-36 flex-1 !py-2`} />
            <select aria-label="命盘标签" value={saveTag} onChange={(e) => setSaveTag(e.target.value)}
              className={`${inputCls} w-28 !py-2`}>
              {CHART_TAGS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <label className="mt-2 flex items-start gap-2 text-[12px] leading-5 text-[var(--dim)]">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5" />
            我确认保存这张命盘的出生信息{loggedIn ? "到账号" : "到本机"}，用于下次一键排盘续聊。
          </label>
          <button type="button" disabled={!consent || busy === "save"} onClick={() => void saveCurrent()}
            className={`${goldBtn} mt-2 !py-2`}>
            {busy === "save" ? "保存中…" : "保存命盘档案"}
          </button>
        </div>
      )}

      <h4 className="mt-5 text-sm font-bold text-[var(--gold)]">解读归档（{entries.length} 条）</h4>
      {Object.keys(ledgerByChart).length > 0 && (
        <p className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-[var(--dim)]">
          账本分组：
          {Object.entries(ledgerByChart).map(([k, n]) => (
            <span key={k} className="rounded-full bg-[var(--surface-2)] px-2 py-0.5">{k} · {n} 条断语</span>
          ))}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <select aria-label="按命盘分组筛选解读档案" value={group} onChange={(e) => setGroup(e.target.value)}
          className={`${inputCls} w-36 !py-2`}>
          {groups.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <input aria-label="搜索解读档案" value={query} maxLength={40}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索：事业 / 化忌 / 流年" className={`${inputCls} min-w-36 flex-1 !py-2`} />
      </div>
      {entries.length === 0 ? (
        <p className="mt-3 rounded-lg bg-[var(--bg)] px-3 py-3 text-sm leading-6 text-[var(--dim)]">
          解读归档还是空的。做一次命盘分析后，核心结论会自动归档到这里（不含出生原文）。
        </p>
      ) : shown.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--dim)]">该分组下没有匹配档案，换个分组或关键词试试。</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {shown.map((e) => (
            <li key={e.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
              <p className="flex flex-wrap items-baseline gap-2">
                <span className="font-ziwei-serif text-sm font-bold">{e.title}</span>
                {e.chartLabel && (
                  <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] text-[var(--gold)]">{e.chartLabel}</span>
                )}
                <span className="text-[11px] tabular-nums text-[var(--dim)]">{e.date}</span>
                {confirmDeleteId === e.id ? (
                  <span className="ml-auto flex gap-1.5">
                    <button type="button" onClick={() => { persist(entries.filter((x) => x.id !== e.id)); setConfirmDeleteId(""); }}
                      className="rounded-full bg-[var(--vermillion)] px-2.5 py-1 text-[12px] font-bold text-white">确认删除</button>
                    <button type="button" onClick={() => setConfirmDeleteId("")} className={ghostBtn}>取消</button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirmDeleteId(e.id)}
                    aria-label={`删除解读档案：${e.title}`}
                    className="ml-auto text-[12px] font-bold text-[var(--vermillion)]">删除</button>
                )}
              </p>
              <p className="mt-1 text-sm font-bold leading-6 text-[var(--gold)]">{e.summary}</p>
              {e.summaryPlain && <p className="mt-0.5 text-[13px] leading-5 opacity-90">说人话：{e.summaryPlain}</p>}
              {e.points.length > 0 && (
                <details className="mt-1">
                  <summary className="cursor-pointer text-[12px] font-bold text-[var(--gold)]">关键点（{e.points.length}）</summary>
                  <ul className="mt-1 space-y-0.5 text-[13px] leading-5 text-[var(--dim)]">
                    {e.points.map((pt, i) => <li key={i}>· {pt}</li>)}
                  </ul>
                  {e.cautions.length > 0 && (
                    <p className="mt-1 text-[12px] text-[var(--dim)]">提醒：{e.cautions.join("；")}</p>
                  )}
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      {entries.length > 0 && (
        <div className="mt-3">
          {confirmClear ? (
            <span className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-[var(--vermillion)]">确定清空全部 {entries.length} 条解读归档？不可恢复。</span>
              <button type="button" onClick={() => { persist([]); setConfirmClear(false); }}
                className="rounded-full bg-[var(--vermillion)] px-3 py-1.5 text-sm font-bold text-white">确定清空</button>
              <button type="button" onClick={() => setConfirmClear(false)} className={ghostBtn}>取消</button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirmClear(true)}
              className="text-[13px] font-bold text-[var(--vermillion)]">清空全部解读归档</button>
          )}
        </div>
      )}
    </div>
  );
}
