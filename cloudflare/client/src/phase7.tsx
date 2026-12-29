// 七期专业天花板前端：命理师会诊（对话内三轮发言+质证+共识）/
// 格局活体图鉴（卡牌+条件逐项点亮+破格标注+古籍出处）/
// 四化因果链追踪（单步推进+盘面联动）/ 应期精确到月 / 大限交接推演。
// 视觉与三层回答口径与前六期一致（深色墨底+金色、专业判语+说人话、
// 依据可展开、盘面因果标注联动）。分数为透明规则参考分，只谈倾向。
import { useEffect, useState } from "react";
import { api, type ApiResponse } from "./api";
import { ConclusionCard, KeyPointRows, SelfCheckView } from "./conclusion-card";

const FIELDS: any = new Proxy({}, { get: () => new Proxy({}, { get: () => new Proxy({}, { get: () => ({}) }) }) });

export interface BirthInput { date: string; time: string; gender: "male" | "female"; city?: string }
type Reasoning = ApiResponse<typeof api, "askAgent">["reasoning"];
export type ConsultResult = ApiResponse<typeof api, "consultMasters">;
type AtlasResult = ApiResponse<typeof api, "patternAtlas">;
type ChainResult = ApiResponse<typeof api, "sihuaChain">;
type MonthlyResult = ApiResponse<typeof api, "yingqiMonthly">;
type HandoverResult = ApiResponse<typeof api, "decadeHandover">;
export type AnnotateFn = (heading: string, palaces: string[], silent?: boolean) => void;

const goldBtn = "rounded-lg bg-[var(--gold)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60";
const ghostBtn = "rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50";
const inputCls = "rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--gold)]";
const MUTAGEN_PILL: Record<string, string> = {
  "禄": "bg-[var(--lu)] text-[var(--on-lu)]", "权": "bg-[var(--quan)] text-[var(--on-quan)]",
  "科": "bg-[var(--ke)] text-white", "忌": "bg-[var(--vermillion)] text-white",
};
const TONE_PILL: Record<string, string> = {
  "吉": "bg-[var(--ke)] text-white",
  "平": "bg-[var(--surface-2)] text-[var(--dim)]",
  "慎": "bg-[var(--vermillion)] text-white",
};
const fmtInputDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const birthKey = (b: BirthInput) => `${b.date}|${b.time}|${b.gender}|${b.city ?? ""}`;

function ScoreBar({ value, label, danger }: { value: number; label: string; danger?: boolean }) {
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

function CitationsFold({ citations, title = "图谱依据" }: {
  citations: { label: string; text: string; source: string; license: string }[];
  title?: string;
}) {
  if (!citations.length) return null;
  return (
    <details className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
      <summary className="cursor-pointer text-sm font-bold text-[var(--gold)]">
        {title}（{citations.length} 条，点开核对原文）
      </summary>
      <ul className="mt-2 space-y-2.5">
        {citations.map((c, i) => (
          <li key={i} className="text-[13px] leading-5">
            <span className="font-bold text-[var(--text)]">{c.label}</span>
            <span className="text-[var(--dim)]">：{c.text}</span>
            <span className="block text-[11px] text-[var(--dim)]">来源：{c.source} · {c.license}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function DualSummary({ reasoning }: { reasoning: Reasoning }) {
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
      <KeyPointRows sections={reasoning.sections} />
      {reasoning.cautions.length > 0 && (
        <p className="mt-1 border-t border-[var(--border)]/70 pt-3 text-[12px] leading-5 text-[var(--dim)]">
          <span className="font-bold text-[var(--vermillion)]">提醒</span>　{reasoning.cautions.join("；")}
        </p>
      )}
    </ConclusionCard>
  );
}

function RulesFold({ steps }: { steps: string[] }) {
  return (
    <details className="mt-3 text-[12px] leading-5 text-[var(--dim)]">
      <summary className="cursor-pointer font-bold">推演规则（透明可核对）</summary>
      <ul className="mt-1 space-y-0.5">
        {steps.map((s, i) => <li key={i}>· {s}</li>)}
      </ul>
    </details>
  );
}

function PanelShell({ title, badge, intro, loading, error, onRetry, children }: {
  title: string; badge?: string; intro: string;
  loading: boolean; error: string; onRetry: () => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-base font-bold">{title}</h3>
        {badge && (
          <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">{badge}</span>
        )}
        <button type="button" disabled={loading} onClick={onRetry}
          className="ml-auto rounded-full border border-[var(--border)] px-3 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
          {loading ? "推演中…" : "重新推演"}
        </button>
      </div>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">{intro}</p>
      {loading && <p className="mt-3 text-sm text-[var(--dim)]" aria-live="polite">正在查图谱依据并推演…</p>}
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

/* ================= 1. 命理师会诊（对话内） ================= */

const MASTER_STYLE: Record<string, { color: string; initial: string }> = {
  "天纪传人": { color: "var(--gold)", initial: "天" },
  "飞星高手": { color: "var(--quan)", initial: "飞" },
  "三合派老师傅": { color: "var(--ke-bright)", initial: "三" },
};
export const CONSULT_PRESETS = [
  "命盘总览：整体格局与人生主线", "事业财运怎么看，适合创业还是打工",
  "感情婚姻怎么看", "今年运势怎么看",
];

export function ConsultView({ result, pending, onAnnotate, onFollowUp, onPreset }: {
  result: ConsultResult; pending?: boolean;
  onAnnotate: AnnotateFn;
  onFollowUp?: (q: string) => void;
  onPreset?: (q: string) => void;
}) {
  const [roundIdx, setRoundIdx] = useState(0);
  const consensus = result.consensus;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-base font-bold text-[var(--gold)]">命理师会诊</h3>
        <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">
          三位围桌 · 逐轮质证
        </span>
        <span className="text-[12px] text-[var(--dim)]">议题：{result.question}</span>
      </div>
      {result.reasoning.aiNote && (
        <p className="mt-1 text-[12px] text-[var(--dim)]">{result.reasoning.aiNote}</p>
      )}

      {/* 三位命理师名牌：点名牌在盘面标注该派视角宫位 */}
      <div className="mt-2.5 grid grid-cols-3 gap-2" role="group" aria-label="三位命理师，点名牌标注盘面">
        {result.masters.map((m) => {
          const style = MASTER_STYLE[m.name] ?? { color: "var(--gold)", initial: "师" };
          return (
            <button key={m.name} type="button"
              onClick={() => onAnnotate(`会诊·${m.name}视角`, m.palaces)}
              aria-label={`在盘面标注${m.name}（${m.school}）视角宫位：${m.palaces.join("、")}`}
              className="rounded-xl border bg-[var(--bg)] px-2.5 py-2.5 text-left hover:border-[var(--gold)]"
              style={{ borderColor: `color-mix(in srgb, ${style.color} 53%, transparent)` }}>
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-ziwei-serif text-[11px] font-black text-[var(--on-accent)]"
                  style={{ backgroundColor: style.color }}>
                  {style.initial}
                </span>
                <span className="text-[11px] font-bold" style={{ color: style.color }}>{m.school}</span>
              </span>
              <span className="mt-1 block text-[13px] font-bold leading-4">{m.name}</span>
              <span className="block text-[10px] leading-4 text-[var(--dim)]">{m.title}</span>
            </button>
          );
        })}
      </div>

      {/* 轮次切换 */}
      <div className="mt-3 flex gap-1.5" role="tablist" aria-label="会诊轮次">
        {result.rounds.map((r, i) => (
          <button key={r.title} type="button" role="tab" aria-selected={roundIdx === i}
            onClick={() => setRoundIdx(i)}
            className={`flex-1 rounded-full px-2 py-1.5 text-[13px] ${roundIdx === i
              ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]"
              : "border border-[var(--border)] text-[var(--dim)] hover:text-[var(--gold)]"}`}>
            {i + 1}. {r.title}
          </button>
        ))}
        <button type="button" role="tab" aria-selected={roundIdx === result.rounds.length}
          onClick={() => setRoundIdx(result.rounds.length)}
          className={`flex-1 rounded-full px-2 py-1.5 text-[13px] ${roundIdx === result.rounds.length
            ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]"
            : "border border-[var(--gold)]/60 text-[var(--gold)]"}`}>
          共识结论
        </button>
      </div>

      {roundIdx < result.rounds.length ? (
        <div className="mt-3 space-y-2.5">
          {(result.rounds[roundIdx]?.speeches ?? []).map((s, i) => {
            const style = MASTER_STYLE[s.master] ?? { color: "var(--gold)", initial: "师" };
            const master = result.masters.find((m) => m.name === s.master);
            return (
              <article key={i} className="flex items-start gap-2.5">
                <span aria-hidden="true"
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-ziwei-serif text-xs font-black text-[var(--on-accent)]"
                  style={{ backgroundColor: style.color }}>
                  {style.initial}
                </span>
                <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
                  <p className="flex flex-wrap items-center gap-1.5 text-[12px]">
                    <span className="font-bold" style={{ color: style.color }}>{s.master}</span>
                    <span className="text-[var(--dim)]">{master?.school}</span>
                    {s.replyTo && (
                      <span className="rounded-full border border-[var(--vermillion)]/60 px-1.5 py-px text-[10px] font-bold text-[var(--vermillion)]">
                        质证 {s.replyTo}
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-sm leading-6">{s.text}</p>
                  {s.quote && (
                    <details className="mt-1.5">
                      <summary className="cursor-pointer text-[12px] font-bold text-[var(--gold)]">
                        引图谱原文 · {s.quote.label}
                      </summary>
                      <p className="mt-1 rounded-lg bg-[var(--surface)] px-2.5 py-2 text-[12px] leading-5 text-[var(--dim)]">
                        {s.quote.text}
                        <span className="block text-[11px]">来源：{s.quote.source} · {s.quote.license}</span>
                      </p>
                    </details>
                  )}
                </div>
              </article>
            );
          })}
          <div className="flex gap-2">
            {roundIdx > 0 && (
              <button type="button" onClick={() => setRoundIdx(roundIdx - 1)} className={ghostBtn}>
                上一轮
              </button>
            )}
            <button type="button" onClick={() => setRoundIdx(roundIdx + 1)}
              className="rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-sm font-bold text-[var(--on-accent)]">
              {roundIdx === result.rounds.length - 1 ? "看共识结论 →" : "下一轮 →"}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3">
          <div className="rounded-xl border border-[var(--gold)]/60 bg-[var(--surface-2)] px-3.5 py-3">
            <p className="text-[11px] tracking-wide text-[var(--gold)]">会诊共识</p>
            <p className="font-ziwei-serif mt-0.5 text-[16px] font-bold leading-snug text-[var(--gold)]">
              {consensus.summary}
            </p>
            {consensus.summaryPlain && (
              <p className="mt-2 flex items-start gap-2 border-t border-[var(--border)] pt-2 text-sm leading-6">
                <span className="mt-0.5 shrink-0 rounded-full border border-[var(--gold)]/60 px-1.5 py-px text-[10px] font-bold text-[var(--gold)]">
                  说人话
                </span>
                <span className="opacity-90">{consensus.summaryPlain}</span>
              </p>
            )}
          </div>
          <ul className="mt-2 space-y-2">
            {consensus.points.map((p, i) => (
              <li key={i} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
                <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                  <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--gold)] text-[11px] font-bold text-[var(--on-accent)]">
                    {i + 1}
                  </span>
                  {p.heading}
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${TONE_PILL[p.tone] ?? ""}`}>{p.tone}</span>
                </p>
                <p className="mt-1 text-sm leading-5 opacity-85">{p.verdict}</p>
                <details className="mt-1">
                  <summary className="cursor-pointer text-[12px] font-bold text-[var(--gold)]">展开分析与依据</summary>
                  <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">{p.detail}</p>
                  <SelfCheckView selfCheck={p.selfCheck} />
                  {p.evidence.length > 0 && (
                    <p className="mt-1 flex flex-wrap gap-1">
                      {p.evidence.map((e) => (
                        <span key={e} className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--dim)]">{e}</span>
                      ))}
                    </p>
                  )}
                </details>
              </li>
            ))}
          </ul>
          {consensus.cautions.length > 0 && (
            <p className="mt-2.5 text-[12px] leading-5 text-[var(--dim)]">
              <span className="font-bold text-[var(--vermillion)]">提醒</span>　{consensus.cautions.join("；")}
            </p>
          )}
          <button type="button" onClick={() => setRoundIdx(0)} className={`${ghostBtn} mt-2.5`}>
            回看三轮发言
          </button>
        </div>
      )}

      {/* 追问会诊：预设议题 + 共识追问建议，都走新一轮会诊 */}
      {onPreset && (
        <div className="mt-3">
          <p className="text-[11px] tracking-wide text-[var(--dim)]">换个议题再会诊</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="会诊预设议题">
            {CONSULT_PRESETS.map((q) => (
              <button key={q} type="button" disabled={pending} onClick={() => onPreset(q)}
                className="rounded-full border border-[var(--gold)]/60 px-2.5 py-1 text-[12px] text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)] disabled:opacity-50">
                {q}
              </button>
            ))}
          </div>
        </div>
      )}
      {onFollowUp && consensus.followUps.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="追问会诊">
          {consensus.followUps.map((q) => (
            <button key={q} type="button" disabled={pending} onClick={() => onFollowUp(q)}
              className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
              {q}
            </button>
          ))}
        </div>
      )}
      <CitationsFold citations={result.reasoning.citations} title="会诊全部图谱依据" />
      <RulesFold steps={result.reasoning.steps} />
    </div>
  );
}

/* ================= 2. 格局活体图鉴 ================= */

const atlasCache = new Map<string, AtlasResult>();

export function PatternAtlasPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean;
  onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const cacheKey = birthKey(birth);
  const [result, setResult] = useState<AtlasResult | null>(() => atlasCache.get(cacheKey) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openName, setOpenName] = useState<string | null>(null);
  const [litStep, setLitStep] = useState(0);

  const load = async (force = false) => {
    if (!force && atlasCache.has(cacheKey)) { setResult(atlasCache.get(cacheKey)!); return; }
    setLoading(true); setError("");
    try {
      const r = await api.patternAtlas({ ...birth });
      atlasCache.set(cacheKey, r);
      setResult(r);
      setOpenName(r.patterns[0]?.name ?? null);
      setLitStep(0);
    } catch {
      setError("格局图鉴生成失败（可能是图谱首次加载较慢），请重试。");
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [cacheKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = result?.patterns.find((p) => p.name === openName) ?? null;
  const lightNext = () => {
    if (!open) return;
    const next = Math.min(litStep + 1, open.conditions.length);
    setLitStep(next);
    const palaces = [...new Set(open.conditions.slice(0, next).map((c) => c.palace))];
    onAnnotate(`格局图鉴·${open.name} 条件${next}/${open.conditions.length}`, palaces, true);
  };

  return (
    <PanelShell title="格局活体图鉴" badge="成格条件 · 破格点 · 古籍出处"
      intro="命中格局生成卡牌：点开卡牌，成格条件在盘上逐项点亮；破格点单独标注看减损；古籍出处来自知识图谱的古籍原文节点，查不到明说、不编造。成格强度为透明规则参考分。"
      loading={loading && !result} error={error} onRetry={() => void load(true)}>
      {result && (
        <div className="mt-3">
          <DualSummary reasoning={result.reasoning} />
          {result.note && <p className="mt-3 text-sm text-[var(--dim)]">{result.note}</p>}
          {result.patterns.length > 0 && (
            <>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="格局卡牌">
                {result.patterns.map((p) => {
                  const active = openName === p.name;
                  return (
                    <button key={p.name} type="button" aria-pressed={active}
                      onClick={() => {
                        setOpenName(active ? null : p.name);
                        setLitStep(0);
                        // 点格局卡即同步标注主盘（成格宫位+三方四正+各层四化），
                        // 收起则传空宫位恢复默认标注
                        if (active) onAnnotate(`格局图鉴·${p.name}收起`, [], true);
                        else onAnnotate(`格局图鉴·${p.name}成格宫位`,
                          [...new Set(p.conditions.map((c) => c.palace))], true);
                      }}
                      aria-label={`格局卡牌${p.name}格，成格强度${p.score}分，${active ? "收起并恢复默认标注" : "点开看成格条件与破格点并在盘面同步标注"}`}
                      className={`rounded-2xl border px-3.5 py-3 text-left transition-all ${active
                        ? "border-[var(--gold)] bg-[var(--surface-2)] shadow-[0_0_16px_color-mix(in_srgb,var(--gold)_30%,transparent)]"
                        : "border-[var(--gold)]/40 bg-[var(--bg)] hover:border-[var(--gold)]"}`}>
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-ziwei-serif text-lg font-black text-[var(--gold)]">
                          ✦ {p.name}格
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${p.score >= 72
                          ? "bg-[var(--gold)] text-[var(--on-accent)]"
                          : p.score >= 55 ? "bg-[var(--surface-2)] text-[var(--gold)]"
                          : "bg-[var(--bad-bg)] text-[var(--bad)]"}`}>
                          {p.level} {p.score}分
                        </span>
                      </span>
                      <span className="mt-1 block text-[13px] leading-5 text-[var(--dim)]">{p.desc}</span>
                      <span className="mt-2 block"><ScoreBar value={p.score} label={`${p.name}成格强度`} /></span>
                      <span className="mt-1.5 flex flex-wrap gap-1 text-[11px] text-[var(--dim)]">
                        <span className="rounded-full border border-[var(--border)] px-1.5 py-px">条件 {p.conditions.length} 项</span>
                        <span className={`rounded-full border px-1.5 py-px ${p.breakPoints.length
                          ? "border-[var(--vermillion)]/60 text-[var(--vermillion)]" : "border-[var(--ke)]/60 text-[var(--good)]"}`}>
                          破格点 {p.breakPoints.length}
                        </span>
                        <span className="rounded-full border border-[var(--border)] px-1.5 py-px">古籍 {p.ancient.length} 段</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {open && (
                <div className="flip-in mt-3 rounded-2xl border border-[var(--gold)]/50 bg-[var(--bg)] px-3.5 py-3"
                  aria-label={`${open.name}格详情`}>
                  <p className="font-ziwei-serif text-base font-bold">
                    {open.name}格
                    <span className="ml-2 text-[12px] font-normal text-[var(--dim)]">{open.desc} · {open.note}</span>
                  </p>
                  {open.graphDesc && (
                    <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">图谱释义：{open.graphDesc}</p>
                  )}

                  <h4 className="mt-3 text-sm font-bold text-[var(--gold)]">
                    成格条件（逐项点亮盘面 {litStep}/{open.conditions.length}）
                  </h4>
                  <ol className="mt-1.5 space-y-1.5">
                    {open.conditions.map((c, i) => {
                      const lit = i < litStep;
                      return (
                        <li key={`${c.label}-${i}`}
                          className={`flex items-start gap-2 rounded-lg px-2.5 py-2 text-[13px] leading-5 transition-colors ${lit
                            ? "bg-[var(--gold)]/15 ring-1 ring-[var(--gold)]/60" : "bg-[var(--surface)]"}`}>
                          <span aria-hidden="true"
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${lit
                              ? "bg-[var(--gold)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                            {i + 1}
                          </span>
                          <span className="min-w-0">
                            <span className="font-bold">{c.label}</span>
                            <span className={`ml-1.5 rounded-full px-1.5 py-px text-[10px] font-bold ${c.status === "成立"
                              ? "bg-[var(--ke)] text-white" : "bg-[var(--bad-bg)] text-[var(--bad)]"}`}>
                              {c.status}
                            </span>
                            <span className="block text-[12px] text-[var(--dim)]">{c.detail}</span>
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" onClick={lightNext} disabled={litStep >= open.conditions.length}
                      aria-label={`逐项点亮${open.name}格成格条件，下一步`}
                      className="rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-[13px] font-bold text-[var(--on-accent)] disabled:opacity-50">
                      {litStep === 0 ? "开始逐项点亮 →" : litStep >= open.conditions.length ? "条件已全部点亮" : `点亮第 ${litStep + 1} 项 →`}
                    </button>
                    {litStep > 0 && (
                      <button type="button" aria-label="重置点亮并恢复默认标注"
                        onClick={() => { setLitStep(0); onAnnotate(`格局图鉴·${open.name}重置`, [], true); }}
                        className={ghostBtn}>重置点亮 · 恢复默认</button>
                    )}
                    <button type="button"
                      onClick={() => onAnnotate(`格局图鉴·${open.name}成格宫位`,
                        [...new Set(open.conditions.map((c) => c.palace))])}
                      aria-label={`在主命盘标注${open.name}格全部成格宫位`}
                      className={ghostBtn}>
                      在主盘看全部条件
                    </button>
                  </div>

                  <h4 className="mt-4 text-sm font-bold text-[var(--vermillion)]">
                    破格点（{open.breakPoints.length} 处减损）
                  </h4>
                  {open.breakPoints.length === 0 ? (
                    <p className="mt-1 text-[13px] text-[var(--good)]">未见明显破格点，格局力量较完整。</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1.5">
                      {open.breakPoints.map((b, i) => (
                        <li key={`${b.label}-${i}`}
                          className="rounded-lg border border-[var(--vermillion)]/40 bg-[var(--surface)] px-2.5 py-2 text-[13px] leading-5">
                          <span className="font-bold text-[var(--vermillion)]">{b.label}</span>
                          <span className={`ml-1.5 rounded-full px-1.5 py-px text-[10px] font-bold ${b.severity === "高"
                            ? "bg-[var(--vermillion)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                            减损{b.severity}
                          </span>
                          <span className="block text-[12px] text-[var(--dim)]">{b.detail}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {open.breakPoints.length > 0 && (
                    <button type="button"
                      onClick={() => onAnnotate(`格局图鉴·${open.name}破格点`,
                        [...new Set(open.breakPoints.map((b) => b.palace))])}
                      aria-label={`在主命盘标注${open.name}格破格点宫位`}
                      className="mt-2 rounded-full border border-[var(--vermillion)] px-3.5 py-1.5 text-[13px] font-bold text-[var(--vermillion)]">
                      在主盘标注破格点
                    </button>
                  )}

                  <h4 className="mt-4 text-sm font-bold text-[var(--gold)]">古籍出处</h4>
                  {open.ancient.length > 0 ? (
                    <ul className="mt-1.5 space-y-2">
                      {open.ancient.map((a, i) => (
                        <li key={i} className="rounded-lg bg-[var(--surface)] px-3 py-2.5 text-[13px] leading-5">
                          <span className="font-ziwei-serif font-bold text-[var(--gold)]">{a.label}</span>
                          <span className="mt-0.5 block text-[var(--dim)]">{a.text}</span>
                          <span className="mt-0.5 block text-[11px] text-[var(--dim)]">来源：{a.source} · {a.license}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[13px] text-[var(--dim)]">{open.ancientNote}</p>
                  )}
                </div>
              )}
            </>
          )}
          <CitationsFold citations={result.reasoning.citations} title="图鉴图谱依据" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending}
              onClick={() => onPushReasoning("帮我解读格局活体图鉴：成格条件、破格点与古籍出处", result.reasoning)}
              className={ghostBtn}>
              在对话中详解（带盘面标注）
            </button>
          </div>
          <RulesFold steps={result.reasoning.steps} />
        </div>
      )}
    </PanelShell>
  );
}

/* ================= 3. 四化因果链追踪 ================= */

const chainCache = new Map<string, ChainResult>();

export function SihuaChainPanel({ birth, star, onStarChange, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; star: string; onStarChange: (star: string) => void;
  pending: boolean;
  onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const cacheKey = `${birthKey(birth)}|${star}|${fmtInputDate(new Date())}`;
  const [result, setResult] = useState<ChainResult | null>(() => chainCache.get(cacheKey) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [stepIdx, setStepIdx] = useState(0);

  const load = async (force = false) => {
    if (!force && chainCache.has(cacheKey)) { setResult(chainCache.get(cacheKey)!); return; }
    setLoading(true); setError("");
    // 自动重试一次；两次都失败按真实原因分类报错，不再一律误报图谱加载
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await api.sihuaChain({ ...birth, star: star || undefined, today: fmtInputDate(new Date()) });
        chainCache.set(cacheKey, r);
        setResult(r);
        setStepIdx(0);
        lastErr = null;
        break;
      } catch (e) {
        lastErr = e;
        if (attempt === 0) await new Promise((res) => setTimeout(res, 800));
      }
    }
    if (lastErr) {
      const status = (lastErr as { status?: number })?.status;
      const msg = String((lastErr as Error)?.message || "");
      setError(status === 429
        ? "因果链追踪失败：现在问的人有点多，服务限流了，稍等一会儿再重试。"
        : status === 401 || status === 403
          ? "因果链追踪失败：登录状态已失效，请重新登录后再试。"
          : /超时|timeout|abort/i.test(msg)
            ? "因果链追踪失败：本轮推演超时，请重试。"
            : "因果链追踪失败：服务暂时不可用，请重试。");
    }
    setLoading(false);
  };
  useEffect(() => { void load(); }, [cacheKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const gotoStep = (idx: number) => {
    if (!result) return;
    const clamped = Math.max(0, Math.min(idx, result.steps.length - 1));
    setStepIdx(clamped);
    const step = result.steps[clamped];
    if (step) onAnnotate(`因果链·${result.star} ${step.title}`, step.palaces, true);
  };
  const step = result?.steps[stepIdx];

  return (
    <PanelShell title="四化因果链追踪" badge={result ? `${result.star} · ${result.palace}` : undefined}
      intro="点任意星曜单步追踪：谁生它（生年四化/宫干飞化入/运限引动）→ 落哪宫 → 冲谁照谁 → 三方会照 → 应期年份。每一步盘面同步标注，点宫位翻牌也能选星追踪。"
      loading={loading && !result} error={error} onRetry={() => void load(true)}>
      {result && (
        <div className="mt-3">
          {/* 选星：主星 chips（四化星带徽标），辅星折叠 */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="选择要追踪的星曜">
            {result.starsAvailable.filter((s) => s.major).map((s) => (
              <button key={s.name} type="button" aria-pressed={result.star === s.name}
                onClick={() => onStarChange(s.name)}
                aria-label={`追踪${s.name}因果链（在${s.palace}${s.mutagen ? `，生年化${s.mutagen}` : ""}）`}
                className={`rounded-full px-2.5 py-1 text-[13px] ${result.star === s.name
                  ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                  : "border border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
                {s.name}
                {s.mutagen && (
                  <span className={`ml-1 rounded px-1 py-px text-[10px] font-bold ${MUTAGEN_PILL[s.mutagen] ?? ""}`}>
                    化{s.mutagen}
                  </span>
                )}
              </button>
            ))}
          </div>
          <details className="mt-1.5">
            <summary className="cursor-pointer text-[12px] font-bold text-[var(--gold)]">
              辅星也能追踪（{result.starsAvailable.filter((s) => !s.major).length} 颗）
            </summary>
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="选择要追踪的辅星">
              {result.starsAvailable.filter((s) => !s.major).map((s) => (
                <button key={s.name} type="button" aria-pressed={result.star === s.name}
                  onClick={() => onStarChange(s.name)}
                  aria-label={`追踪${s.name}因果链（在${s.palace}）`}
                  className={`rounded-full px-2.5 py-1 text-[12px] ${result.star === s.name
                    ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                    : "border border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
                  {s.name}·{s.palace.replace("宫", "")}
                </button>
              ))}
            </div>
          </details>

          {/* 选宫位追踪：选宫自动追踪该宫化忌星（无则第一颗主星） */}
          <div className="mt-2.5">
            <p className="text-[11px] font-bold text-[var(--dim)]">或选宫位追踪（自动选该宫化忌星，无化忌选主星）</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="选择要追踪的宫位">
              {[...new Set(result.starsAvailable.map((x) => x.palace))].map((palace) => {
                const inPalace = result.starsAvailable.filter((x) => x.palace === palace);
                const target = inPalace.find((x) => x.mutagen === "忌")
                  ?? inPalace.find((x) => x.major) ?? inPalace[0];
                return (
                  <button key={palace} type="button" aria-pressed={result.palace === palace}
                    disabled={!target}
                    onClick={() => target && onStarChange(target.name)}
                    aria-label={`追踪${palace}因果链${target ? `（${target.name}${target.mutagen ? `化${target.mutagen}` : ""}）` : ""}`}
                    className={`rounded-full px-2.5 py-1 text-[12px] ${result.palace === palace
                      ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                      : "border border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
                    {palace}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 链路图：源头 → 落宫 → 冲照 → 限年引动，点节点同步单步标注 */}
          <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3"
            aria-label="四化因果链路图">
            <p className="text-[11px] font-bold text-[var(--dim)]">链路图（确定性计算 · 点节点在主盘高亮）</p>
            <div className="mt-2 flex flex-wrap items-stretch gap-1.5">
              {[
                { title: "源头", body: result.incoming.length
                    ? result.incoming.slice(0, 3).map((x) => x.label).join("、")
                    : "无飞化入 · 偏静态", step: 0 },
                { title: "落宫", body: `${result.star} 入 ${result.palace}`, step: Math.min(1, result.steps.length - 1) },
                { title: "冲照", body: `${result.palace} 冲 ${result.opposite} · 三方会照`,
                  step: Math.min(2, result.steps.length - 1) },
                { title: "限年引动", body: result.yingqiYears.length
                    ? result.yingqiYears.slice(0, 4).map((y) => `${y.year}化${y.mutagen}`).join("、")
                    : "未来12年未直接引动", step: result.steps.length - 1 },
              ].map((node, i, arr) => (
                <span key={node.title} className="flex min-w-0 flex-1 items-stretch gap-1.5">
                  <button type="button" onClick={() => gotoStep(node.step)}
                    aria-label={`因果链节点${node.title}：${node.body}，点看主盘标注`}
                    className={`min-w-28 flex-1 rounded-xl border px-2.5 py-2 text-left transition-colors ${stepIdx === node.step
                      ? "border-[var(--gold)] bg-[var(--surface-2)]"
                      : "border-[var(--border)] hover:border-[var(--gold)]"}`}>
                    <span className="block text-[10px] font-bold tracking-wide text-[var(--gold)]">{node.title}</span>
                    <span className="mt-0.5 block text-[12px] leading-5">{node.body}</span>
                  </button>
                  {i < arr.length - 1 && (
                    <span aria-hidden="true" className="self-center shrink-0 font-bold text-[var(--gold)]">→</span>
                  )}
                </span>
              ))}
            </div>
            <p className="mt-1.5 text-[10px] leading-4 text-[var(--dim)]">
              链路为排盘确定性计算（生年四化/宫干飞化/运限引动），图谱依据见下方折叠；结论分专业判语与通俗解释两层。
            </p>
          </div>

          <div className="mt-3">
            <DualSummary reasoning={result.reasoning} />
          </div>

          {/* 单步追踪 */}
          <div className="mt-3 rounded-2xl border border-[var(--gold)]/50 bg-[var(--bg)] px-3.5 py-3">
            <div className="flex items-center gap-1.5" role="group" aria-label="因果链步骤进度">
              {result.steps.map((s, i) => (
                <button key={s.title} type="button" onClick={() => gotoStep(i)}
                  aria-label={`因果链第${i + 1}步：${s.title}`} aria-current={i === stepIdx ? "step" : undefined}
                  className={`h-2 flex-1 rounded-full transition-colors ${i <= stepIdx ? "bg-[var(--gold)]" : "bg-[var(--surface-2)]"}`} />
              ))}
            </div>
            {step && (
              <div key={stepIdx} className="flip-in mt-2.5">
                <p className="text-[11px] tracking-wide text-[var(--dim)]">
                  第 {stepIdx + 1} / {result.steps.length} 步 · 标注宫位 {step.palaces.join("、")}
                </p>
                <h4 className="font-ziwei-serif mt-0.5 text-base font-bold text-[var(--gold)]">{step.title}</h4>
                <p className="mt-1 text-sm leading-6">{step.detail}</p>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={stepIdx === 0} onClick={() => gotoStep(stepIdx - 1)}
                className={`${ghostBtn} disabled:opacity-40`}>
                ← 上一步
              </button>
              <button type="button" disabled={stepIdx >= result.steps.length - 1}
                onClick={() => gotoStep(stepIdx + 1)}
                className="rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-40">
                下一步追踪 →
              </button>
              {step && (
                <button type="button"
                  onClick={() => onAnnotate(`因果链·${result.star} ${step.title}`, step.palaces)}
                  aria-label="在主命盘标注当前因果链步骤宫位"
                  className={ghostBtn}>
                  在主盘看这一步
                </button>
              )}
            </div>
          </div>

          {/* 谁生它 / 飞化去向 / 应期 */}
          <div className="mt-3 grid gap-2 lg:grid-cols-2">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
              <h4 className="text-sm font-bold text-[var(--gold)]">谁生它（{result.incoming.length} 条源头）</h4>
              <ul className="mt-1.5 space-y-1.5">
                {result.incoming.map((x, i) => (
                  <li key={i} className="text-[13px] leading-5">
                    <span className={`mr-1.5 rounded px-1.5 py-0.5 text-[11px] font-bold ${MUTAGEN_PILL[x.mutagen] ?? ""}`}>
                      化{x.mutagen}
                    </span>
                    <span className="font-bold">{x.label}</span>
                    <span className="block text-[12px] text-[var(--dim)]">{x.kind} · {x.detail}</span>
                  </li>
                ))}
                {result.incoming.length === 0 && (
                  <li className="text-[13px] text-[var(--dim)]">无生年四化、无宫干飞化入，这颗星偏静态。</li>
                )}
              </ul>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
              <h4 className="text-sm font-bold text-[var(--gold)]">
                {result.palace}飞化去向 · 冲{result.opposite}
              </h4>
              <ul className="mt-1.5 space-y-1.5">
                {result.outgoing.map((o, i) => (
                  <li key={i} className="text-[13px] leading-5">
                    <span className={`mr-1.5 rounded px-1.5 py-0.5 text-[11px] font-bold ${MUTAGEN_PILL[o.mutagen] ?? ""}`}>
                      化{o.mutagen}
                    </span>
                    <span className="font-bold">{o.label}</span>
                    <span className="ml-1.5 text-[11px] text-[var(--dim)]">（{o.kind}）</span>
                  </li>
                ))}
              </ul>
              <h4 className="mt-3 text-sm font-bold text-[var(--gold)]">应期年份（流年引动）</h4>
              {result.yingqiYears.length > 0 ? (
                <p className="mt-1.5 flex flex-wrap gap-1.5">
                  {result.yingqiYears.map((y) => (
                    <span key={y.year} title={y.note}
                      className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${y.mutagen === "忌"
                        ? "bg-[var(--bad-bg)] text-[var(--bad)]" : "bg-[var(--gold)] text-[var(--on-accent)]"}`}>
                      {y.year} 化{y.mutagen}
                    </span>
                  ))}
                </p>
              ) : (
                <p className="mt-1 text-[13px] text-[var(--dim)]">未来 12 年流年未直接引动这颗星。</p>
              )}
              {result.yingqiDecades.length > 0 && (
                <ul className="mt-1.5 space-y-1">
                  {result.yingqiDecades.slice(0, 3).map((d, i) => (
                    <li key={i} className="text-[12px] leading-5 text-[var(--dim)]">· {d.note}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <CitationsFold citations={result.reasoning.citations} title="因果链图谱依据" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending}
              onClick={() => onPushReasoning(`追踪${result.star}的四化因果链：谁生它、冲谁、应期何时`, result.reasoning)}
              className={ghostBtn}>
              在对话中详解（带盘面标注）
            </button>
          </div>
          <RulesFold steps={result.reasoning.steps} />
        </div>
      )}
    </PanelShell>
  );
}

/* ================= 4. 应期精确到月 ================= */

const EVENT_TYPES = ["升学", "工作变动", "婚恋", "搬家", "健康", "财运", "家庭", "其他"] as const;
type EventType = (typeof EVENT_TYPES)[number];
interface MonthEventRow { year: string; type: EventType; note: string }

function MonthStrip({ months, bestLabels, onPick }: {
  months: { label: string; month: number; score: number; palaces: string[] }[];
  bestLabels: Set<string>;
  onPick: (m: { label: string; score: number; palaces: string[] }) => void;
}) {
  return (
    <div className="mt-2 flex items-end gap-1" role="group" aria-label="逐月应象强度，点月份标注盘面">
      {months.map((m) => {
        const best = bestLabels.has(m.label);
        return (
          <button key={m.label} type="button" onClick={() => onPick(m)}
            aria-label={`${m.label}应象${m.score}分${best ? "，最应象月份" : ""}，点看盘面标注`}
            className="group flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className={`text-[10px] tabular-nums ${best ? "font-bold text-[var(--gold)]" : "text-[var(--dim)]"}`}>
              {m.score}
            </span>
            <span className={`w-full rounded-t transition-all ${best
              ? "bg-[var(--gold)]" : "bg-[var(--surface-2)] group-hover:bg-[var(--gold)]/50"}`}
              style={{ height: `${Math.max(6, m.score * 0.7)}px` }} />
            <span className={`text-[10px] tabular-nums ${best ? "font-bold text-[var(--gold)]" : "text-[var(--dim)]"}`}>
              {m.month}月
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function YingqiMonthlyPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean;
  onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const [rows, setRows] = useState<MonthEventRow[]>([{ year: "", type: "工作变动", note: "" }]);
  const [result, setResult] = useState<MonthlyResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const events = rows
      .filter((r) => /^\d{4}$/.test(r.year.trim()))
      .map((r) => ({ year: Number(r.year), type: r.type, note: r.note.trim() || undefined }));
    if (!events.length) { setError("请至少填一条大事的年份（4 位数字，如 2016），我逐月扫描那年的流月应象。"); return; }
    setLoading(true); setError("");
    try {
      setResult(await api.yingqiMonthly({ ...birth, events, today: fmtInputDate(new Date()) }));
    } catch {
      setError("应期到月推演失败（可能是图谱首次加载较慢），请重试。");
    } finally { setLoading(false); }
  };

  return (
    <div>
      <h3 className="font-ziwei-serif text-base font-bold">
        应期精确到月
        <span className="ml-2 rounded-full bg-[var(--gold)] px-2 py-0.5 align-middle text-[11px] font-bold text-[var(--on-accent)]">
          流月应象 · 未来窗口月
        </span>
      </h3>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        四期应期推演细化到流月：过去大事逐月扫描当年 12 个流月，看哪个月四化最应象到事件相关宫
        （流月以农历月计，公历月份为约数）；再扫未来 12 个月，给出关键窗口月份。只谈倾向，不预测具体事件。
      </p>
      <div className="mt-3 space-y-2">
        {rows.map((row, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input aria-label={`第${i + 1}条大事年份`} placeholder="年份，如 2016" inputMode="numeric"
              {...FIELDS.yingqiMonthly.events.year} value={row.year}
              onChange={(e) => setRows(rows.map((r, j) => j === i ? { ...r, year: e.target.value.replace(/\D/g, "") } : r))}
              className={`${inputCls} w-32`} />
            <select aria-label={`第${i + 1}条大事类型`} value={row.type}
              onChange={(e) => setRows(rows.map((r, j) => j === i ? { ...r, type: e.target.value as EventType } : r))}
              className={`${inputCls} w-32`}>
              {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input aria-label={`第${i + 1}条大事备注（可选）`} placeholder="备注（可选）"
              {...FIELDS.yingqiMonthly.events.note} value={row.note}
              onChange={(e) => setRows(rows.map((r, j) => j === i ? { ...r, note: e.target.value } : r))}
              className={`${inputCls} min-w-36 flex-1`} />
            {rows.length > 1 && (
              <button type="button" aria-label={`删除第${i + 1}条大事`}
                onClick={() => setRows(rows.filter((_, j) => j !== i))} className={ghostBtn}>删除</button>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {rows.length < 6 && (
          <button type="button" onClick={() => setRows([...rows, { year: "", type: "婚恋", note: "" }])}
            className={ghostBtn}>＋ 再加一条大事</button>
        )}
        <button type="button"
          onClick={() => setRows([
            { year: "2010", type: "工作变动", note: "示例大事，可改" },
            { year: "2016", type: "婚恋", note: "示例大事，可改" },
          ])}
          className={ghostBtn}>填入示例大事（仅演示，可改）</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">{error}</p>}
      <button type="button" disabled={loading} onClick={() => void submit()} className={`${goldBtn} mt-3`}>
        {loading ? "正在逐月扫描流月应象…" : "开始应期到月推演"}
      </button>

      {result && (
        <div className="mt-4">
          <DualSummary reasoning={result.reasoning} />

          {result.events.map((ev, i) => (
            <div key={i} className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
              <p className="flex flex-wrap items-baseline gap-2">
                <span className="font-ziwei-serif text-base font-bold">
                  {ev.year} 年 · {ev.type}{ev.note ? `（${ev.note}）` : ""}
                </span>
                <span className="text-[12px] text-[var(--dim)]">
                  虚岁 {ev.age} · 相关宫 {ev.targetPalaces.join("、")}
                </span>
                <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold ${ev.verdict.includes("强")
                  ? "bg-[var(--gold)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                  {ev.verdict}
                </span>
              </p>
              <MonthStrip months={ev.months}
                bestLabels={new Set(ev.bestMonths.map((m) => m.label))}
                onPick={(m) => onAnnotate(`${m.label}${ev.type}应象`,
                  m.palaces.length ? m.palaces : ev.targetPalaces)} />
              <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                {ev.bestMonths.map((m) => (
                  <button key={m.label} type="button"
                    onClick={() => onAnnotate(`${m.label}${ev.type}应象`,
                      m.palaces.length ? m.palaces : ev.targetPalaces)}
                    aria-label={`在盘面标注${m.label}应象宫位`}
                    className="rounded-lg border border-[var(--gold)]/50 bg-[var(--surface)] px-3 py-2.5 text-left hover:border-[var(--gold)]">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-bold text-[var(--gold)]">{m.label}</span>
                      <span className="text-[11px] text-[var(--dim)]">流月{m.stemBranch} · 命宫落{m.monthlyMing}</span>
                    </span>
                    <span className="mt-1 block"><ScoreBar value={m.score} label={`${m.label}应象评分`} /></span>
                    <span className="mt-1.5 block space-y-0.5">
                      {m.lines.slice(0, 3).map((l, j) => (
                        <span key={j} className="block text-[12px] leading-5 text-[var(--dim)]">· {l}</span>
                      ))}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}

          <h4 className="mt-4 text-sm font-bold text-[var(--gold)]">未来 12 个月关键窗口（点月份标注盘面）</h4>
          <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
            <MonthStrip months={result.futureMonths}
              bestLabels={new Set(result.bestFuture.map((m) => m.label))}
              onPick={(m) => onAnnotate(`${m.label}应期窗口`, m.palaces.length ? m.palaces : ["命宫"])} />
            <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
              {result.bestFuture.map((m) => (
                <button key={m.label} type="button"
                  onClick={() => onAnnotate(`${m.label}应期窗口`, m.palaces.length ? m.palaces : ["命宫"])}
                  aria-label={`在盘面标注${m.label}关键窗口宫位`}
                  className="rounded-lg border border-[var(--gold)]/50 bg-[var(--surface)] px-3 py-2.5 text-left hover:border-[var(--gold)]">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-bold text-[var(--gold)]">{m.label}</span>
                    <span className="text-[11px] text-[var(--dim)]">流月{m.stemBranch} · 命宫落{m.monthlyMing}</span>
                  </span>
                  <span className="mt-1 block"><ScoreBar value={m.score} label={`${m.label}触发强度`} /></span>
                  <span className="mt-1.5 block space-y-0.5">
                    {m.lines.slice(0, 3).map((l, j) => (
                      <span key={j} className="block text-[12px] leading-5 text-[var(--dim)]">· {l}</span>
                    ))}
                  </span>
                  <span className="mt-1 block text-[12px] leading-5 text-[var(--dim)]">注意事项：{m.caution}</span>
                </button>
              ))}
            </div>
          </div>

          <CitationsFold citations={result.reasoning.citations} title="应期图谱依据" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending}
              onClick={() => onPushReasoning("帮我把应期精确到月：大事最应象在哪个流月，未来12个月窗口在哪", result.reasoning)}
              className={ghostBtn}>
              在对话中详解（带盘面标注）
            </button>
          </div>
          <RulesFold steps={result.reasoning.steps} />
        </div>
      )}
    </div>
  );
}

/* ================= 5. 大限交接推演 ================= */

const handoverCache = new Map<string, HandoverResult>();

export function DecadeHandoverPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean;
  onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const [startYear, setStartYear] = useState<number | undefined>(undefined);
  const cacheKey = `${birthKey(birth)}|${startYear ?? "next"}|${fmtInputDate(new Date())}`;
  const [result, setResult] = useState<HandoverResult | null>(() => handoverCache.get(cacheKey) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async (force = false, year = startYear) => {
    const key = `${birthKey(birth)}|${year ?? "next"}|${fmtInputDate(new Date())}`;
    if (!force && handoverCache.has(key)) { setResult(handoverCache.get(key)!); return; }
    setLoading(true); setError("");
    try {
      const r = await api.decadeHandover({ ...birth, startYear: year, today: fmtInputDate(new Date()) });
      handoverCache.set(key, r);
      setResult(r);
    } catch {
      setError("大限交接推演失败（可能是图谱首次加载较慢），请重试。");
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [cacheKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickHandover = (year: number) => {
    setStartYear(year);
    void load(false, year);
  };

  return (
    <PanelShell title="大限交接推演"
      badge={result ? `${result.newDecade.startYear}年换${result.newDecade.palace}大限` : undefined}
      intro="换大限前后各三年是转折带：旧限尾声收尾、交接年主题切换、新限开局起势。逐年推演流年四化强度，新旧大限对照领域重心与化禄化忌落点，给交接建议。只谈倾向。"
      loading={loading && !result} error={error} onRetry={() => void load(true)}>
      {result && (
        <div className="mt-3">
          <DualSummary reasoning={result.reasoning} />

          {result.handovers.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="选择大限交接年">
              {result.handovers.map((h) => {
                const active = result.newDecade.startYear === h.startYear;
                return (
                  <button key={h.startYear} type="button" aria-pressed={active} disabled={loading}
                    onClick={() => pickHandover(h.startYear)}
                    aria-label={`推演${h.startYear}年大限交接：${h.fromPalace}换${h.toPalace}${h.isNext ? "，下一次换大限" : ""}`}
                    className={`rounded-full px-3 py-1.5 text-[13px] disabled:opacity-50 ${active
                      ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                      : "border border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
                    {h.startYear} {h.fromPalace.replace("宫", "")}→{h.toPalace.replace("宫", "")}
                    {h.isNext && <span className="ml-1 text-[10px] font-bold">下一次</span>}
                  </button>
                );
              })}
            </div>
          )}

          {/* 新旧大限对照 */}
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {([["旧大限", result.oldDecade], ["新大限", result.newDecade]] as const).map(([label, d]) => (
              <article key={label}
                className={`rounded-2xl border px-3.5 py-3 ${label === "新大限"
                  ? "border-[var(--gold)]/60 bg-[var(--surface-2)]" : "border-[var(--border)] bg-[var(--bg)]"}`}>
                <p className="flex flex-wrap items-baseline gap-2">
                  <span className="text-[11px] font-bold tracking-wide text-[var(--dim)]">{label}</span>
                  <span className="font-ziwei-serif text-lg font-black text-[var(--gold)]">{d.palace}</span>
                  <span className="text-[12px] text-[var(--dim)]">
                    {d.range[0]}–{d.range[1]}岁 · {d.startYear}–{d.endYear}年 · {d.stemBranch}
                  </span>
                </p>
                <p className="mt-1 text-[13px] leading-5">
                  主题{label === "新大限" ? "转向" : "是"}{d.theme}，{d.borrowed ? "无主星借对宫" : "主星"}{d.majorStars.join("、")}
                </p>
                <p className="mt-1.5 flex flex-wrap gap-1">
                  {d.mutagen.map((m) => (
                    <span key={m.star + m.mutagen}
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${MUTAGEN_PILL[m.mutagen] ?? ""}`}>
                      {m.star}化{m.mutagen}→{m.palace}
                    </span>
                  ))}
                </p>
                <p className="mt-2"><ScoreBar value={d.strength} label={`${d.palace}宫位强弱`} /></p>
                <p className="mt-1 text-[11px] leading-4 text-[var(--dim)]">
                  强弱依据：{d.strengthReasons.join("；") || "结构中性"}
                </p>
              </article>
            ))}
          </div>
          <div className="mt-2 overflow-hidden rounded-xl border border-[var(--border)]">
            {result.contrast.map((c) => (
              <div key={c.label} className="grid grid-cols-[76px_1fr] gap-2 border-b border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[13px] leading-5 last:border-b-0 sm:grid-cols-[110px_1fr_1fr]">
                <span className="font-bold text-[var(--gold)]">{c.label}</span>
                <span className="text-[var(--dim)]">{c.oldText}</span>
                <span className="col-span-2 sm:col-span-1">{c.newText}</span>
              </div>
            ))}
          </div>

          {/* 转折带逐年 */}
          <h4 className="mt-4 text-sm font-bold text-[var(--gold)]">
            转折带逐年（交接前后各三年，点年份卡标注盘面）
          </h4>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {result.years.map((y) => (
              <button key={y.year} type="button"
                onClick={() => onAnnotate(`${y.year}年${y.phase}`, y.palaces)}
                aria-label={`在盘面标注${y.year}年${y.phase}宫位`}
                className={`rounded-xl border px-3.5 py-3 text-left hover:border-[var(--gold)] ${y.phase === "交接年"
                  ? "border-[var(--gold)] bg-[var(--surface-2)] shadow-[0_0_14px_color-mix(in_srgb,var(--gold)_25%,transparent)]"
                  : "border-[var(--border)] bg-[var(--bg)]"}`}>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-ziwei-serif text-lg font-bold">{y.year} 年</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${y.phase === "交接年"
                    ? "bg-[var(--gold)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                    {y.phase}
                  </span>
                </span>
                <span className="mt-0.5 block text-[12px] text-[var(--dim)]">
                  流年{y.stemBranch} · 命宫落{y.yearlyMing} · 行{y.decadalPalace}大限
                </span>
                <span className="mt-2 block"><ScoreBar value={y.intensity} label={`${y.year}年触发强度`} /></span>
                <span className="mt-2 block space-y-0.5">
                  {y.themes.map((t, j) => (
                    <span key={j} className="block text-[13px] leading-5">· {t}</span>
                  ))}
                </span>
                <span className="mt-1.5 block text-[12px] leading-5 text-[var(--dim)]">注意事项：{y.caution}</span>
              </button>
            ))}
          </div>

          <div className="mt-3 rounded-xl border border-[var(--ke)]/60 bg-[var(--surface-2)] px-3.5 py-3">
            <h4 className="text-sm font-bold text-[var(--good)]">交接建议</h4>
            <ul className="mt-1 space-y-1">
              {result.advice.map((a, i) => (
                <li key={i} className="text-[13px] leading-5">· {a}</li>
              ))}
            </ul>
          </div>

          <CitationsFold citations={result.reasoning.citations} title="交接图谱依据" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button"
              onClick={() => onAnnotate(`大限交接·${result.newDecade.startYear}年`, result.palaces)}
              aria-label="在主命盘标注新旧大限与新限化禄化忌落宫"
              className="rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-[13px] font-bold text-[var(--on-accent)]">
              在主盘标注交接宫位
            </button>
            <button type="button" disabled={pending}
              onClick={() => onPushReasoning(
                `帮我做大限交接推演：${result.newDecade.startYear}年换${result.newDecade.palace}大限，前后三年怎么走`,
                result.reasoning)}
              className={ghostBtn}>
              在对话中详解（带盘面标注）
            </button>
          </div>
          <RulesFold steps={result.reasoning.steps} />
        </div>
      )}
    </PanelShell>
  );
}

/* ================= 基础能力：三派结合 + 时间层选择器 =================
   顶部默认三派结合（三合看结构、星曜看表现、四化看变化性质、飞星看变化路径、限年看触发，综合裁决），
   单派只作侧重加权；大限（童限+各大限岁数干支
   宫位）/流年（年份岁数干支）/流月（正月-腊月）/流日（初一-三十）/
   流时（子-亥）逐层点选，选中层四化与重排宫名叠加盘面，解读随层变。 */
export type SchoolLens = "combined" | "feixing" | "sanhe" | "sihua";
export type TimeLayerKey = "decadal" | "yearly" | "monthly" | "daily" | "hourly";
export type TimeLayersResult = ApiResponse<typeof api, "timeLayers">;
export interface LayerSelection {
  layer: TimeLayerKey; year: number; lunarMonth: number; lunarDay: number; hourIndex: number;
}
export const SCHOOLS: { key: SchoolLens; label: string; hint: string }[] = [
  { key: "combined", label: "三派结合", hint: "三合看结构、星曜看表现、四化看变化性质、飞星看变化路径、限年看触发，综合裁决（默认）" },
  { key: "sanhe", label: "三合", hint: "侧重三方四正会照与结构，另两派仍同看校验" },
  { key: "feixing", label: "飞星", hint: "侧重宫干飞化因果，另两派仍同看校验" },
  { key: "sihua", label: "四化", hint: "侧重禄权科忌能量叠加，另两派仍同看校验" },
];
const LAYER_META: { key: TimeLayerKey; label: string; color: string; hint: string }[] = [
  { key: "decadal", label: "大限", color: "var(--ke)", hint: "点击切换大限" },
  { key: "yearly", label: "流年", color: "var(--gold)", hint: "点击任一年切换" },
  { key: "monthly", label: "流月", color: "var(--quan)", hint: "看某个月的盘面 · 点击切换" },
  { key: "daily", label: "流日", color: "var(--vermillion)", hint: "看某一天的盘面 · 点击切换" },
  { key: "hourly", label: "流时", color: "var(--ke-bright)", hint: "看某个时辰的盘面 · 点击切换" },
];
const LUNAR_MONTHS = ["正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "腊月"];
const LUNAR_DAYS = ["初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
  "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
  "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"];
const HOUR_LABELS = ["子时", "丑时", "寅时", "卯时", "辰时", "巳时", "午时", "未时", "申时", "酉时", "戌时", "亥时"];

const CHINESE_LUNAR_MONTHS: Record<string, number> = {
  "正月": 1, "一月": 1, "二月": 2, "三月": 3, "四月": 4, "五月": 5,
  "六月": 6, "七月": 7, "八月": 8, "九月": 9, "十月": 10,
  // Intl 中国历把十一月写成「十一月」，界面文案则称「冬月」，两者都认。
  "十一月": 11, "冬月": 11, "十二月": 12, "腊月": 12,
};

/** Intl 中国历月份 → 1-12；闰月或无法识别返回 0，供调用方明确跳过。 */
export function parseChineseLunarMonth(value: string | undefined): number {
  const clean = value?.trim() ?? "";
  if (!clean || clean.startsWith("闰")) return 0;
  const numeric = Number(clean.replace(/月$/, ""));
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= 12) return numeric;
  return CHINESE_LUNAR_MONTHS[clean] ?? 0;
}

export function SchoolSwitch({ school, onChange }: {
  school: SchoolLens; onChange: (s: SchoolLens) => void;
}) {
  return (
    <div className="flex items-center gap-1"
      role="group" aria-label="三派结合分析，默认三派综合裁决，单派只作侧重">
      {SCHOOLS.map((s) => (
        <button key={s.key} type="button" aria-pressed={school === s.key}
          aria-label={s.key === "combined" ? `三派结合分析，${s.hint}` : `侧重${s.label}，${s.hint}`}
          title={s.hint}
          onClick={() => onChange(s.key)}
          className={`relative px-2 py-1 font-ziwei-serif text-[14px] font-bold transition-colors ${
            school === s.key ? "text-[var(--gold-bright)] after:absolute after:inset-x-2 after:-bottom-0.5 after:h-[2px] after:rounded-full after:bg-[var(--gold)]" : "text-[var(--dim)] hover:text-[var(--text)]"}`}>
          {s.label}
        </button>
      ))}
    </div>
  );
}

interface DecadeLite { palace: string; range: [number, number]; startYear: number; endYear: number; stemBranch: string }
interface YearLite { year: number; age: number; stemBranch: string }

/** 某农历年某月的实际天数（29/30），Intl 中国历扫描、跳闰月，与服务端定位口径一致 */
const lunarMonthLenCache = new Map<string, number>();
function lunarMonthLength(year: number, month: number): number {
  const key = `${year}-${month}`;
  const hit = lunarMonthLenCache.get(key);
  if (hit) return hit;
  let len = 30;
  try {
    // relatedYear 为农历年，限定目标农历年内，避免正月/腊月混入相邻年同名月
    const fmt = new Intl.DateTimeFormat("zh-CN-u-ca-chinese",
      { year: "numeric", month: "numeric", day: "numeric" });
    const start = new Date(year, 0, 1).getTime();
    let max = 0;
    for (let i = 0; i < 430; i++) {
      const parts = fmt.formatToParts(new Date(start + i * 86400000));
      const ry = Number(parts.find((x) => (x.type as string) === "relatedYear")?.value);
      const m = parseChineseLunarMonth(parts.find((x) => x.type === "month")?.value);
      const d = Number(parts.find((x) => x.type === "day")?.value);
      if (ry === year && m === month && d > max) max = d;
    }
    if (max >= 29) len = max;
  } catch { /* 兜底 30 天 */ }
  lunarMonthLenCache.set(key, len);
  return len;
}

export function TimeLayerSelector({ decades, years, birthYear, currentYear, school, sel, result, loading, onSelect, onInterpret }: {
  decades: DecadeLite[]; years: YearLite[]; birthYear: number; currentYear: number;
  school: SchoolLens;
  sel: LayerSelection; result: TimeLayersResult | null; loading: boolean;
  onSelect: (sel: LayerSelection) => void; onInterpret: () => void;
}) {
  const firstDecade = decades[0];
  const childEnd = firstDecade ? firstDecade.range[0] - 1 : 0;
  const ageInYear = sel.year - birthYear + 1;
  const inChild = firstDecade ? ageInYear < firstDecade.range[0] : false;
  const curDecade = decades.find((d) => sel.year >= d.startYear && sel.year <= d.endYear);
  /* 逐层限定：流年只列所选大限内的每一年（童限列起限前逐年），
     流月为所选年内十二月，流日为所选月实际天数，流时为所选日内十二时辰 */
  const yearWindow = curDecade
    ? years.filter((y) => y.year >= curDecade.startYear && y.year <= curDecade.endYear)
    : years.filter((y) => y.age >= 1 && y.age <= Math.max(childEnd, 1));
  const monthLen = lunarMonthLength(sel.year, sel.lunarMonth);
  const clampDay = (year: number, month: number, day: number) =>
    Math.min(day, lunarMonthLength(year, month));
  const chip = (on: boolean, ctx = false) =>
    `shrink-0 rounded-xl border px-2.5 py-2 text-center transition-colors ${
      on ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[var(--on-accent)] shadow-[0_10px_24px_-12px_color-mix(in_srgb,var(--gold)_80%,transparent)]"
        : ctx ? "border-[var(--gold)]/60 bg-[var(--surface-2)] font-bold text-[var(--gold)]"
        : "border-[var(--border)] bg-[var(--surface)]/60 text-[var(--text)] hover:border-[var(--gold)]/70"}`;
  const rowContext: Record<TimeLayerKey, string> = {
    decadal: "先选一段十年运",
    yearly: curDecade
      ? `只列${curDecade.range[0]}–${curDecade.range[1]}岁大限内逐年`
      : `只列童限（1–${childEnd}岁）内逐年`,
    monthly: `${sel.year}年内逐月`,
    daily: `${sel.year}年${LUNAR_MONTHS[sel.lunarMonth - 1] ?? ""}内逐日，本月${monthLen}天`,
    hourly: `${LUNAR_MONTHS[sel.lunarMonth - 1] ?? ""}${LUNAR_DAYS[sel.lunarDay - 1] ?? ""}内逐时辰`,
  };
  const selMeta = LAYER_META.find((m) => m.key === sel.layer)!;
  const selData = result?.layers[sel.layer];
  const selDetail = sel.layer === "yearly" || sel.layer === "decadal"
    ? `${sel.year}年`
    : sel.layer === "monthly" ? `${sel.year}年${LUNAR_MONTHS[sel.lunarMonth - 1] ?? ""}`
    : sel.layer === "daily" ? `${LUNAR_MONTHS[sel.lunarMonth - 1] ?? ""}${LUNAR_DAYS[sel.lunarDay - 1] ?? ""}`
    : HOUR_LABELS[sel.hourIndex] ?? "";
  const schoolLabel = SCHOOLS.find((x) => x.key === school)?.label ?? "";
  const scrollRow = "flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
  return (
    <section aria-label="时间层横条，大限流年流月流日流时点选叠加盘面"
      className="mt-4 border-t border-[var(--border)] pt-3">
      {/* 紧凑横条：层级页签一行，点选即叠加盘面 */}
      <div className="flex items-center gap-1" role="group" aria-label="选择时间层">
        <span className="shrink-0 text-[11px] font-bold tracking-[0.3em] text-[var(--gold)]">时间层</span>
        {LAYER_META.map((m) => (
          <button key={m.key} type="button" aria-pressed={sel.layer === m.key}
            aria-label={`${m.label}层，${m.hint}，点选叠加盘面`}
            onClick={() => onSelect({ ...sel, layer: m.key })}
            className={`relative min-w-0 flex-1 px-1 py-1.5 font-ziwei-serif text-[14px] font-bold transition-colors ${
              sel.layer === m.key
                ? "text-[var(--gold-bright)] after:absolute after:inset-x-3 after:-bottom-0.5 after:h-[2px] after:rounded-full after:bg-[var(--gold)]"
                : "text-[var(--dim)] hover:text-[var(--text)]"}`}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="mt-1 truncate text-[11px] text-[var(--dim)]"
        title={result && selData
          ? `${rowContext[sel.layer]} · ${selMeta.label}命落本命${selData.palace}，四化${selData.mutagen.map((m) => `${m.star}化${m.mutagen}入${m.palace}`).join("、")}`
          : rowContext[sel.layer]}>
        {rowContext[sel.layer]}
        {selData && <> · <span className="font-bold text-[var(--gold)]">{selMeta.label}命落{selData.palace}</span>
          {" · "}{selData.mutagen.map((m) => `${m.star}化${m.mutagen}入${m.palace}`).join("、")}</>}
        {result && !selData && " · 该层无数据（童限未起大限）"}
      </p>

      {/* 只展开当前层一行选项，横滑点选 */}
      {sel.layer === "decadal" && (
        <div className={`mt-1.5 ${scrollRow}`} role="group" aria-label="选择大限">
          {childEnd >= 1 && (
            <button type="button" aria-pressed={inChild}
              aria-label={`童限，1到${childEnd}岁，起限前`}
              onClick={() => onSelect({ ...sel, layer: "decadal", year: birthYear,
                lunarDay: clampDay(birthYear, sel.lunarMonth, sel.lunarDay) })}
              className={chip(inChild)}>
              <span className="block font-ziwei-serif text-[12px] font-bold">童限</span>
              <span className="block text-[10px] opacity-75">1~{childEnd}岁</span>
            </button>
          )}
          {decades.map((d) => {
            const inDecade = curDecade?.startYear === d.startYear;
            const isCur = currentYear >= d.startYear && currentYear <= d.endYear;
            const pickYear = isCur ? currentYear : d.startYear;
            return (
              <button key={d.startYear} type="button" aria-pressed={inDecade}
                aria-label={`大限${d.range[0]}到${d.range[1]}岁，${d.stemBranch}，${d.palace}${isCur ? "，当前大限" : ""}，流年只列此大限内逐年`}
                onClick={() => onSelect({ ...sel, layer: "decadal", year: pickYear,
                  lunarDay: clampDay(pickYear, sel.lunarMonth, sel.lunarDay) })}
                className={`${chip(inDecade)} ${isCur && !inDecade ? "border-[var(--ke)]" : ""}`}>
                <span className="block font-ziwei-serif text-[12px] font-bold">{d.stemBranch}·{d.palace.replace("宫", "")}</span>
                <span className="block text-[10px] opacity-75">{d.range[0]}~{d.range[1]}岁{isCur ? " · 当前" : ""}</span>
              </button>
            );
          })}
        </div>
      )}
      {sel.layer === "yearly" && (
        <div className={`mt-1.5 ${scrollRow}`} role="group" aria-label="选择流年">
          {yearWindow.map((y) => (
            <button key={y.year} type="button" aria-pressed={sel.year === y.year}
              aria-label={`流年${y.year}年，${y.age}岁，${y.stemBranch}${y.year === currentYear ? "，今年" : ""}`}
              onClick={() => onSelect({ ...sel, layer: "yearly", year: y.year,
                lunarDay: clampDay(y.year, sel.lunarMonth, sel.lunarDay) })}
              className={`${chip(sel.year === y.year)} ${y.year === currentYear && sel.year !== y.year ? "border-[var(--gold)]" : ""}`}>
              <span className="block text-[12px] font-bold">{y.year}{y.year === currentYear ? "·今年" : ""}</span>
              <span className="block text-[10px] opacity-75">{y.age}岁 · {y.stemBranch}</span>
            </button>
          ))}
        </div>
      )}
      {sel.layer === "monthly" && (
        <div className={`mt-1.5 ${scrollRow}`} role="group" aria-label="选择流月">
          {LUNAR_MONTHS.map((m, i) => (
            <button key={m} type="button" aria-pressed={sel.lunarMonth === i + 1}
              aria-label={`流月${sel.year}年${m}，本月${lunarMonthLength(sel.year, i + 1)}天`}
              onClick={() => onSelect({ ...sel, layer: "monthly", lunarMonth: i + 1,
                lunarDay: clampDay(sel.year, i + 1, sel.lunarDay) })}
              className={`${chip(sel.lunarMonth === i + 1)} px-2.5 font-ziwei-serif text-[13px] font-bold`}>{m}</button>
          ))}
        </div>
      )}
      {sel.layer === "daily" && (
        <div className={`mt-1.5 ${scrollRow}`} role="group" aria-label="选择流日">
          {LUNAR_DAYS.slice(0, monthLen).map((d, i) => (
            <button key={d} type="button" aria-pressed={sel.lunarDay === i + 1}
              aria-label={`流日${LUNAR_MONTHS[sel.lunarMonth - 1] ?? ""}${d}`}
              onClick={() => onSelect({ ...sel, layer: "daily", lunarDay: i + 1 })}
              className={`${chip(sel.lunarDay === i + 1)} px-2 py-1 text-[12px]`}>{d}</button>
          ))}
        </div>
      )}
      {sel.layer === "hourly" && (
        <div className={`mt-1.5 ${scrollRow}`} role="group" aria-label="选择流时">
          {HOUR_LABELS.map((h, i) => (
            <button key={h} type="button" aria-pressed={sel.hourIndex === i} aria-label={`流时${h}`}
              onClick={() => onSelect({ ...sel, layer: "hourly", hourIndex: i })}
              className={`${chip(sel.hourIndex === i)} px-2.5 font-ziwei-serif text-[13px] font-bold`}>{h}</button>
          ))}
        </div>
      )}

      <button type="button" onClick={onInterpret} disabled={loading}
        aria-label={`解读此层，按${school === "combined" ? "三派结合综合裁决" : `侧重${schoolLabel}、三派同看`}解读选中的${selMeta.label}${selDetail}，在对话里生成分析`}
        className="btn-primary mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 font-ziwei-serif text-[15px] font-black tracking-[0.14em] disabled:opacity-60">
        <span aria-hidden="true">✦</span>
        {loading ? "正在解读这一层…"
          : `解读此层 · ${school === "combined" ? "三派结合" : `侧重${schoolLabel}`} · ${selMeta.label}${selDetail ? ` ${selDetail}` : ""}${selData ? `（${selData.stemBranch}）` : ""}`}
      </button>
    </section>
  );
}
