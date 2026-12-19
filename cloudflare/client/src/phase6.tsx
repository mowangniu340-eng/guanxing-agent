// 六期看命人真实需求前端：化忌溯源倒计时 / 一事一断（对话内呈现）/
// 断语鉴定 / 关系时间线（合盘）/ 每日晨报卡 / 年龄段智能推荐。
// 视觉与三层回答口径与前五期一致（深色墨底+金色、专业判语+说人话、
// 依据可展开、盘面因果标注联动）。坏消息带转机，分数为透明规则参考分。
import { useEffect, useRef, useState } from "react";
import { api, type ApiResponse } from "./api";
import { downloadCanvas } from "./phase3";

const FIELDS = { oneMatter: { matter: { name: "matter", maxLength: 80 } }, verifyDuanyu: { claim: { name: "claim", maxLength: 80 } } };

export interface BirthInput { date: string; time: string; gender: "male" | "female"; city?: string }
type Reasoning = ApiResponse<typeof api, "askAgent">["reasoning"];
type JiResult = ApiResponse<typeof api, "jiTrace">;
export type OneMatterResult = ApiResponse<typeof api, "oneMatter">;
type DuanyuResult = ApiResponse<typeof api, "verifyDuanyu">;
type RelResult = ApiResponse<typeof api, "relationshipTimeline">;
type MorningResult = ApiResponse<typeof api, "morningReport">;

const goldBtn = "rounded-lg bg-[var(--gold)] px-4 py-2.5 text-sm font-bold text-[#131a2c] disabled:opacity-60";
const ghostBtn = "rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50";
const inputCls = "w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--gold)]";
const MUTAGEN_PILL: Record<string, string> = {
  "禄": "bg-[var(--gold)] text-[#131a2c]", "权": "bg-[#5b7fb8] text-white",
  "科": "bg-[#4d8a72] text-white", "忌": "bg-[var(--vermillion)] text-white",
};
const fmtInputDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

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
    <div className="rounded-lg border border-[var(--gold)] bg-[var(--surface-2)] px-3.5 py-3">
      <p className="text-[11px] tracking-wide text-[var(--gold)]">核心结论</p>
      <p className="font-ziwei-serif mt-0.5 text-base font-bold leading-6 text-[var(--gold)]">{reasoning.summary}</p>
      {reasoning.summaryPlain && (
        <p className="mt-2 flex items-start gap-2 border-t border-[var(--border)] pt-2 text-sm leading-6">
          <span className="mt-0.5 shrink-0 rounded-full border border-[var(--gold)]/60 px-1.5 py-px text-[10px] font-bold text-[var(--gold)]">说人话</span>
          <span className="opacity-90">{reasoning.summaryPlain}</span>
        </p>
      )}
      {reasoning.sections.length > 0 && (
        <ul className="mt-2.5 space-y-2">
          {reasoning.sections.map((s, i) => (
            <li key={i} className="rounded-lg bg-[var(--bg)] px-3 py-2.5">
              <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                {s.heading}
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${s.tone === "吉"
                  ? "bg-[#4d8a72] text-white" : s.tone === "慎"
                    ? "bg-[var(--vermillion)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                  {s.tone}
                </span>
              </p>
              <p className="mt-0.5 text-sm leading-5 opacity-85">{s.verdict}</p>
              <details className="mt-1">
                <summary className="cursor-pointer text-[12px] font-bold text-[var(--gold)]">展开分析</summary>
                <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">{s.body}</p>
              </details>
            </li>
          ))}
        </ul>
      )}
      {reasoning.cautions.length > 0 && (
        <p className="mt-2 text-[12px] leading-5 text-[var(--dim)]">
          <span className="font-bold text-[var(--vermillion)]">提醒</span>　{reasoning.cautions.join("；")}
        </p>
      )}
    </div>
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

/* ================= 年龄段智能推荐 =================
   按出生日期算周岁，自动推荐该年龄段最关心的解读重点与问题按钮。
   只在本地计算年龄，不保存。 */

const AGE_BANDS: {
  max: number; label: string; focus: string; questions: string[];
}[] = [
  { max: 19, label: "少年期", focus: "学业方向 · 性格天赋 · 与父母相处",
    questions: ["我的学业和天赋适合什么方向？", "我的性格优势和短板是什么？", "我和父母相处要注意什么？"] },
  { max: 29, label: "20+ 闯荡期", focus: "事业方向 · 桃花时机 · 要不要去大城市",
    questions: ["我适合什么事业方向，创业还是打工？", "我的桃花和结婚时机倾向如何？", "我适合去大城市发展还是留在家乡？", "我未来三年的运势窗口在哪？"] },
  { max: 39, label: "30+ 立业期", focus: "结婚时机 · 买房置业 · 创业还是打工 · 子女",
    questions: ["我的结婚时机和感情经营要注意什么？", "我适合买房置业的时机倾向如何？", "我适合创业还是继续打工？", "我的子女缘分和家庭运势如何？"] },
  { max: 49, label: "40+ 守成期", focus: "事业天花板 · 健康提醒 · 父母 · 婚姻经营",
    questions: ["我的事业天花板在哪，还能冲多高？", "给我健康方面的提醒（只作体质倾向参考）", "我和父母、家庭的关系运势如何？", "我的婚姻经营要注意什么？"] },
  { max: 200, label: "50+ 安享期", focus: "退休规划 · 子女 · 晚年运势 · 健康作息",
    questions: ["我的晚年运势和退休节奏如何？", "我和子女相处要注意什么？", "给我健康作息方面的提醒（只作体质倾向参考）", "我当前大限的运势如何？"] },
];

export function ageBandOf(birthDate: string): { age: number; label: string; focus: string; questions: string[] } {
  const [y = 1970, m = 1, d = 1] = birthDate.split("-").map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  const band = AGE_BANDS.find((b) => age <= b.max) ?? AGE_BANDS[AGE_BANDS.length - 1]!;
  return { age, label: band.label, focus: band.focus, questions: band.questions };
}

export function AgeRecommendations({ birthDate, pending, onAsk }: {
  birthDate: string; pending: boolean; onAsk: (q: string) => void;
}) {
  const band = ageBandOf(birthDate);
  // 默认只留一行摘要，推荐问题点开再看，不挤占对话区
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-1.5" aria-label={`年龄段智能推荐，${band.label}`}>
      <button type="button" aria-expanded={open}
        aria-label={`${band.label}推荐解读重点：${band.focus}。${open ? "收起" : "展开"}推荐问题`}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full min-w-0 items-center gap-2 rounded-lg px-1 py-1 text-left text-[12px] hover:bg-[var(--bg)]">
        <span className="shrink-0 rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[#131a2c]">
          {band.label}
        </span>
        <span className="min-w-0 flex-1 truncate text-[var(--dim)]">
          <span className="font-bold text-[var(--gold)]">推荐重点</span> {band.focus}
        </span>
        <span aria-hidden="true" className="shrink-0 text-[11px] text-[var(--dim)]">
          {open ? "收起 ▴" : "推荐问题 ▾"}
        </span>
      </button>
      {open && (
        <div className="mt-1 flex flex-wrap gap-1.5 px-1" role="group" aria-label="年龄段推荐问题">
          {band.questions.map((q) => (
            <button key={q} type="button" disabled={pending} onClick={() => onAsk(q)}
              className="rounded-full border border-[var(--gold)]/60 px-2.5 py-1 text-[12px] text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[#131a2c] disabled:opacity-50">
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ================= 1. 化忌溯源倒计时 ================= */

const jiCache = new Map<string, JiResult>();

export function JiTracePanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean;
  onAnnotate: (heading: string, palaces: string[]) => void;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const cacheKey = `${birth.date}|${birth.time}|${birth.gender}|${birth.city ?? ""}|${fmtInputDate(new Date())}`;
  const [result, setResult] = useState<JiResult | null>(() => jiCache.get(cacheKey) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async (force = false) => {
    if (!force && jiCache.has(cacheKey)) { setResult(jiCache.get(cacheKey)!); return; }
    setLoading(true); setError("");
    try {
      const r = await api.jiTrace({ ...birth, today: fmtInputDate(new Date()) });
      jiCache.set(cacheKey, r);
      setResult(r);
    } catch {
      setError("化忌溯源失败（可能是图谱首次加载较慢），请重试。");
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [cacheKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-base font-bold">化忌溯源 · 倒计时与转机</h3>
        {result && (
          <span className="rounded-full bg-[var(--vermillion)] px-2 py-0.5 text-[11px] font-bold text-white">
            最卡领域：{result.focusPalace}（{result.focusTheme}）
          </span>
        )}
        <button type="button" disabled={loading} onClick={() => void load(true)}
          className="ml-auto rounded-full border border-[var(--border)] px-3 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
          {loading ? "溯源中…" : "重新溯源"}
        </button>
      </div>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        「最近为什么这么倒霉」——把生年、大限、流年、流月四层化忌逐层定位：
        卡在哪个领域、还要持续多久、何时转运、怎么化解。化忌是课题的传统读法，
        不是灾祸预测；坏消息一定带转机。
      </p>
      {loading && !result && (
        <p className="mt-3 text-sm text-[var(--dim)]" aria-live="polite">正在逐层定位四层化忌并扫描转机窗口…</p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">
          {error}
          <button type="button" onClick={() => void load(true)} className="ml-2 font-bold text-[var(--gold)]">重试</button>
        </p>
      )}
      {result && (
        <div className="mt-3">
          <DualSummary reasoning={result.reasoning} />
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {result.layers.map((l) => (
              <article key={l.layer}
                className={`rounded-xl border px-3.5 py-3 ${l.palace === result.focusPalace
                  ? "border-[var(--vermillion)]/70 bg-[var(--surface-2)]"
                  : "border-[var(--border)] bg-[var(--bg)]"}`}>
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                  {l.layer}
                  <span className="rounded bg-[var(--vermillion)] px-1.5 py-0.5 text-[11px] font-bold text-white">
                    {l.star}化忌→{l.palace}
                  </span>
                  <span className="text-[12px] font-normal text-[var(--dim)]">冲{l.opposite} · {l.theme}</span>
                </p>
                <p className="mt-1.5 text-[13px] leading-5">{l.impact}</p>
                <p className="mt-1 text-[12px] leading-5 text-[var(--gold)]">
                  <span className="font-bold">倒计时</span>　{l.countdown}；{l.remaining}
                </p>
                <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">
                  <span className="font-bold text-[#57b58a]">化解</span>　{l.remedy}
                </p>
                <button type="button"
                  onClick={() => onAnnotate(`化忌溯源·${l.layer}`, [l.palace, l.opposite].filter(Boolean))}
                  aria-label={`在主命盘标注${l.layer}化忌落${l.palace}冲${l.opposite}`}
                  className={`${ghostBtn} mt-2`}>
                  在盘面标注
                </button>
              </article>
            ))}
          </div>

          {result.relief && (
            <div className="mt-3 rounded-xl border border-[#4d8a72]/70 bg-[var(--surface-2)] px-3.5 py-3">
              <p className="text-sm font-bold text-[#57b58a]">
                转机窗口 · {result.relief.label}（约 {result.relief.monthsAway} 个月后）
              </p>
              <p className="mt-1 text-[13px] leading-5">{result.relief.note}。把重要事项尽量排到这个窗口之后推进。</p>
              {result.nextYear && (
                <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
                  明年（{result.nextYear.year}）流年{result.nextYear.stemBranch}化忌转入{result.nextYear.jiPalace}
                  {result.nextYear.luPalace && `，${result.nextYear.luStar}化禄入${result.nextYear.luPalace}可借势`}。
                </p>
              )}
            </div>
          )}

          <details className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
            <summary className="cursor-pointer text-sm font-bold text-[var(--gold)]">
              未来 12 个月化忌落点（逐月看转机）
            </summary>
            <ul className="mt-2 space-y-1.5">
              {result.months.map((m) => (
                <li key={m.label} className="flex flex-wrap items-baseline gap-x-2 text-[13px] leading-5">
                  <span className="w-24 shrink-0 font-bold tabular-nums">{m.label}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${m.relief
                    ? "bg-[#4d8a72] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                    {m.relief ? "舒缓月" : "留意月"}
                  </span>
                  <span className="text-[var(--dim)]">{m.note}</span>
                </li>
              ))}
            </ul>
          </details>

          <CitationsFold citations={result.reasoning.citations} title="化忌图谱依据" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button"
              onClick={() => onAnnotate("化忌溯源·四层叠加", result.palaces)}
              aria-label="在主命盘标注四层化忌落宫与冲宫"
              className="rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-[13px] font-bold text-[#131a2c]">
              在主盘标注化忌叠加
            </button>
            <button type="button" disabled={pending}
              onClick={() => onPushReasoning("化忌溯源：我最近为什么这么倒霉，何时转运", result.reasoning)}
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

/* ================= 2. 一事一断（输入面板 + 对话内结果卡） ================= */

const ONE_MATTER_PRESETS = [
  "今年换工作能成吗", "这段感情能修成正果吗", "今年买房时机合适吗",
  "创业这件事能做成吗", "考研上岸的倾向如何", "搬去新城市发展顺利吗",
];

export function OneMatterPanel({ pending, onRun }: {
  pending: boolean;
  onRun: (matter: string, horizonYears: number) => void;
}) {
  const [matter, setMatter] = useState("");
  const [horizonYears, setHorizonYears] = useState(3);
  const [error, setError] = useState("");
  const submit = () => {
    if (!matter.trim()) { setError("先写下你只想问的那一件事，如「今年换工作能成吗」。"); return; }
    setError("");
    onRun(matter.trim(), horizonYears);
  };
  return (
    <div>
      <h3 className="font-ziwei-serif text-base font-bold">一事一断</h3>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        心里只装着一件事时用这个：输入一件事，我结合本命根基与未来大限流年，
        在对话里给出成败倾向、应期窗口、变数与建议。倾向参考分不是成功率，
        不替你做决定。
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="一事一断示例">
        {ONE_MATTER_PRESETS.map((p) => (
          <button key={p} type="button" onClick={() => setMatter(p)}
            className="rounded-full border border-[var(--gold)]/60 px-3 py-1.5 text-[13px] text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[#131a2c]">
            {p}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-sm font-bold" htmlFor="one-matter-input">你想问的那一件事</label>
      <input id="one-matter-input" placeholder="如：今年换工作能成吗 / 这段感情能修成正果吗"
        {...FIELDS.oneMatter.matter} value={matter}
        onChange={(e) => setMatter(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
        className={`${inputCls} mt-1`} />
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-sm text-[var(--dim)]">
          推演时间窗
          <span className="flex rounded-full border border-[var(--border)] p-0.5" role="group" aria-label="一事一断时间窗">
            {[1, 3, 5].map((y) => (
              <button key={y} type="button" aria-pressed={horizonYears === y}
                onClick={() => setHorizonYears(y)}
                className={`rounded-full px-3 py-1 text-[12px] font-bold ${horizonYears === y
                  ? "bg-[var(--gold)] text-[#131a2c]" : "text-[var(--dim)]"}`}>
                未来{y}年
              </button>
            ))}
          </span>
        </span>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">{error}</p>}
      <button type="button" disabled={pending} onClick={submit} className={`${goldBtn} mt-3`}>
        {pending ? "正在推演这一件事…" : "一事一断（在对话里出答案）"}
      </button>
      <p className="mt-2 text-[12px] text-[var(--dim)]">
        也可以直接在对话输入框打「一事一断：今年换工作能成吗」。
      </p>
    </div>
  );
}

/** 一事一断结构化结果卡（对话内呈现，reasoning 三层回答在卡下方） */
export function OneMatterCard({ result, onAnnotate }: {
  result: OneMatterResult;
  onAnnotate?: (heading: string, palaces: string[]) => void;
}) {
  const danger = result.tendencyScore < 45;
  return (
    <div className="rounded-xl border border-[var(--gold)]/60 bg-[var(--surface-2)] px-3.5 py-3"
      aria-label={`一事一断结果，${result.matter}，${result.tendency}`}>
      <p className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[#131a2c]">一事一断</span>
        <span className="font-ziwei-serif text-base font-bold">{result.matter}</span>
        <span className="text-[12px] text-[var(--dim)]">{result.routeLabel} · 相关宫 {result.targetPalaces.join("、")}</span>
      </p>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
        <span className={`font-ziwei-serif text-xl font-black ${danger ? "text-[var(--vermillion)]" : "text-[var(--gold)]"}`}>
          {result.tendency}
        </span>
        <span className="text-[12px] text-[var(--dim)]">倾向参考分（非成功率）· 本命根基 {result.baseScore} 分</span>
      </p>
      <div className="mt-1.5"><ScoreBar value={result.tendencyScore} label="成败倾向参考分" danger={danger} /></div>
      {result.baseLines.length > 0 && (
        <p className="mt-1.5 text-[12px] leading-5 text-[var(--dim)]">本命根基：{result.baseLines.join("；")}</p>
      )}
      <div className="mt-2.5 space-y-1.5" aria-label="逐年参考分">
        {result.years.map((y) => (
          <div key={y.year} className="flex items-center gap-2 text-[12px]">
            <span className="w-24 shrink-0 tabular-nums text-[var(--dim)]">
              {y.year}年{y.stemBranch}{result.bestYears.includes(y.year) ? " · 窗口" : ""}
            </span>
            <span className="flex-1"><ScoreBar value={y.score} label={`${y.year}年参考分`} danger={y.score < 45} /></span>
          </div>
        ))}
      </div>
      <p className="mt-2.5 text-[13px] leading-5">
        <span className="font-bold text-[var(--gold)]">应期窗口</span>　
        {result.bestYears.join("、")} 年相对最顺；近一年优先 {result.bestMonths.map((m) => `${m.label}（${m.score}分）`).join("、")}。
      </p>
      <div className="mt-1.5 space-y-1 text-[13px] leading-5">
        {result.variables.map((v, i) => (
          <p key={i}><span className="font-bold text-[var(--vermillion)]">变数</span>　{v}</p>
        ))}
        {result.advice.map((a, i) => (
          <p key={i}><span className="font-bold text-[#57b58a]">建议</span>　{a}</p>
        ))}
      </div>
      {onAnnotate && (
        <button type="button"
          onClick={() => onAnnotate(`一事一断·${result.matter}`, result.palaces)}
          aria-label="在主命盘标注一事一断相关宫位"
          className={`${ghostBtn} mt-2.5`}>
          在盘面标注相关宫位
        </button>
      )}
    </div>
  );
}

/* ================= 3. 断语鉴定 ================= */

const DUANYU_PRESETS = [
  "别人说我克夫", "有人说我命里破财、守不住财", "算命的说我婚姻不顺会离婚",
  "有人说我怀才不遇、事业无成", "别人说我小人多", "有人说我晚婚",
];

export function DuanyuPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean;
  onAnnotate: (heading: string, palaces: string[]) => void;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const [claim, setClaim] = useState("");
  const [result, setResult] = useState<DuanyuResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (text?: string) => {
    const c = (text ?? claim).trim();
    if (!c) { setError("先写下别人给你的那句断语，如「别人说我克夫」。"); return; }
    setClaim(c);
    setLoading(true); setError("");
    try {
      setResult(await api.verifyDuanyu({ ...birth, claim: c }));
    } catch {
      setError("断语鉴定失败（可能是图谱首次加载较慢），请重试。");
    } finally { setLoading(false); }
  };

  const verdictStyle = result && result.verdict.includes("不支持")
    ? "border-[#4d8a72]/70 text-[#57b58a]"
    : result && (result.verdict.includes("薄弱") || result.verdict.includes("依据不足"))
      ? "border-[var(--gold)]/70 text-[var(--gold)]"
      : "border-[var(--vermillion)]/70 text-[#f0a49c]";

  return (
    <div>
      <h3 className="font-ziwei-serif text-base font-bold">断语鉴定</h3>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        别人给你一句吓人的断语（克夫、破财、婚姻不顺…），先别慌：
        我逐项核查你的盘是否真有此象，并在知识图谱里检索这句断法的原文出处，
        给出分级鉴定结论。查不到出处会明说，绝不照搬吓人结论。
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="常见断语示例">
        {DUANYU_PRESETS.map((p) => (
          <button key={p} type="button" disabled={loading} onClick={() => void submit(p)}
            className="rounded-full border border-[var(--gold)]/60 px-3 py-1.5 text-[13px] text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[#131a2c] disabled:opacity-50">
            {p}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-sm font-bold" htmlFor="duanyu-claim">待鉴定的断语</label>
      <input id="duanyu-claim" placeholder="如：别人说我克夫 / 算命的说我破财"
        {...FIELDS.verifyDuanyu.claim} value={claim}
        onChange={(e) => setClaim(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
        className={`${inputCls} mt-1`} />
      {error && <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">{error}</p>}
      <button type="button" disabled={loading} onClick={() => void submit()} className={`${goldBtn} mt-3`}>
        {loading ? "正在逐项核查盘面并检索图谱出处…" : "鉴定这句断语"}
      </button>

      {result && (
        <div className="mt-4">
          <div className={`rounded-xl border bg-[var(--surface-2)] px-3.5 py-3 ${verdictStyle}`}>
            <p className="text-[11px] tracking-wide text-[var(--dim)]">
              鉴定结论 · {result.claimLabel} · 核查相关宫 {result.targetPalaces.join("、")}
            </p>
            <p className="font-ziwei-serif mt-0.5 text-lg font-black">{result.verdict}</p>
            <p className="mt-1 text-[13px] leading-5 text-[var(--text)]">
              支持项命中 {result.supportHits} 项 · 反证项命中 {result.counterHits} 项 ·
              图谱原文{result.graphHitCount > 0 ? `命中 ${result.graphHitCount} 条` : "未检索到出处"}
            </p>
            <p className="mt-1.5 flex items-start gap-2 text-sm leading-6 text-[var(--text)]">
              <span className="mt-0.5 shrink-0 rounded-full border border-[var(--gold)]/60 px-1.5 py-px text-[10px] font-bold text-[var(--gold)]">说人话</span>
              <span className="opacity-90">{result.reframe}</span>
            </p>
          </div>

          <h4 className="mt-3.5 text-sm font-bold text-[var(--gold)]">逐项核查（透明可核对）</h4>
          <ul className="mt-2 space-y-1.5">
            {result.checks.map((c, i) => (
              <li key={i} className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-[13px] leading-5">
                <span aria-hidden="true"
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${c.kind === "反证"
                    ? "bg-[#4d8a72]" : c.hit ? "bg-[var(--vermillion)]" : "bg-[var(--surface-2)] !text-[var(--dim)]"}`}>
                  {c.kind === "反证" ? "✓" : c.hit ? "!" : "—"}
                </span>
                <span>
                  <span className="font-bold">{c.kind}项 · {c.label}</span>
                  <span className={c.hit ? "" : " text-[var(--dim)]"}>　{c.hit ? "命中" : "未命中"}——{c.detail}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3"><DualSummary reasoning={result.reasoning} /></div>
          <CitationsFold citations={result.reasoning.citations} title="断语图谱出处与依据" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button"
              onClick={() => onAnnotate(`断语鉴定·${result.claimLabel}`, result.palaces)}
              aria-label="在主命盘标注断语鉴定相关宫位"
              className="rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-[13px] font-bold text-[#131a2c]">
              在盘面标注相关宫位
            </button>
            <button type="button" disabled={pending}
              onClick={() => onPushReasoning(`断语鉴定：「${result.claim}」`, result.reasoning)}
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

/* ================= 4. 关系时间线（合盘） ================= */

const relCache = new Map<string, RelResult>();

export function RelationshipTimelinePanel({ birthA, birthB, pending, onAnnotate, onPushReasoning }: {
  birthA: BirthInput; birthB: BirthInput; pending: boolean;
  onAnnotate: (heading: string, palaces: string[]) => void;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const cacheKey = `${birthA.date}|${birthA.time}|${birthB.date}|${birthB.time}|${new Date().getFullYear()}`;
  const [result, setResult] = useState<RelResult | null>(() => relCache.get(cacheKey) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openYear, setOpenYear] = useState<number | null>(null);

  const load = async (force = false) => {
    if (!force && relCache.has(cacheKey)) { setResult(relCache.get(cacheKey)!); return; }
    setLoading(true); setError("");
    try {
      const r = await api.relationshipTimeline({ a: birthA, b: birthB });
      relCache.set(cacheKey, r);
      setResult(r);
      setOpenYear(r.sweetestYear);
    } catch {
      setError("关系时间线推演失败（可能是图谱首次加载较慢），请重试。");
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [cacheKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const W = 640, H = 190, PAD = 34;
  const points = result?.years.map((y, i) => ({
    x: PAD + (i * (W - PAD * 2)) / Math.max(1, result.years.length - 1),
    y: H - 30 - ((y.score - 5) / 90) * (H - 70),
    ...y,
  })) ?? [];
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-base font-bold">关系时间线 · 未来 10 年</h3>
        {result && (
          <>
            <span className="rounded-full bg-[#4d8a72] px-2 py-0.5 text-[11px] font-bold text-white">
              最甜 {result.sweetestYear} 年
            </span>
            <span className="rounded-full bg-[var(--vermillion)] px-2 py-0.5 text-[11px] font-bold text-white">
              最需经营 {result.hardestYear} 年
            </span>
          </>
        )}
        <button type="button" disabled={loading} onClick={() => void load(true)}
          className="ml-auto rounded-full border border-[var(--border)] px-3 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
          {loading ? "推演中…" : "重新推演"}
        </button>
      </div>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        双方未来 10 年逐年流年四化入夫妻/福德/命宫合并打分，画成关系曲线：
        哪年最甜、哪年最需要经营，逐年给相处提示。曲线是相对比较，只谈倾向，
        不作分离与否的断言。
      </p>
      {loading && !result && (
        <p className="mt-3 text-sm text-[var(--dim)]" aria-live="polite">正在逐年推演双方流年四化…</p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">
          {error}
          <button type="button" onClick={() => void load(true)} className="ml-2 font-bold text-[var(--gold)]">重试</button>
        </p>
      )}
      {result && (
        <div className="mt-3">
          <DualSummary reasoning={result.reasoning} />
          <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 py-2">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img"
              aria-label={`关系曲线：${result.years.map((y) => `${y.year}年${y.score}分${y.level}`).join("，")}`}>
              <line x1={PAD} y1={H - 30 - ((50 - 5) / 90) * (H - 70)} x2={W - PAD}
                y2={H - 30 - ((50 - 5) / 90) * (H - 70)}
                stroke="rgba(201,168,106,0.35)" strokeDasharray="4 4" />
              <path d={path} fill="none" stroke="#c9a86a" strokeWidth="2.5" strokeLinejoin="round" />
              {points.map((p) => (
                <g key={p.year}>
                  <circle cx={p.x} cy={p.y} r={p.year === result.sweetestYear || p.year === result.hardestYear ? 6 : 4}
                    fill={p.year === result.sweetestYear ? "#57b58a"
                      : p.year === result.hardestYear ? "#e0685c" : "#c9a86a"}
                    stroke="#131a2c" strokeWidth="1.5" />
                  <text x={p.x} y={p.y - 11} textAnchor="middle" fontSize="12" fontWeight="bold"
                    fill={p.year === result.sweetestYear ? "#57b58a"
                      : p.year === result.hardestYear ? "#e0685c" : "#ece5d3"}>
                    {p.score}
                  </text>
                  <text x={p.x} y={H - 10} textAnchor="middle" fontSize="11" fill="#98a1ba">
                    {String(p.year).slice(2)}年
                  </text>
                </g>
              ))}
            </svg>
            <p className="px-2 pb-1 text-[11px] text-[var(--dim)]">
              虚线为 50 分中线 · 绿点最甜年 · 红点最需要经营的年份 · 点下方年份卡展开逐年明细
            </p>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {result.years.map((y) => {
              const open = openYear === y.year;
              return (
                <article key={y.year}
                  className={`rounded-xl border px-3.5 py-3 ${y.year === result.sweetestYear
                    ? "border-[#4d8a72]/70 bg-[var(--surface-2)]"
                    : y.year === result.hardestYear
                      ? "border-[var(--vermillion)]/70 bg-[var(--surface-2)]"
                      : "border-[var(--border)] bg-[var(--bg)]"}`}>
                  <button type="button" aria-expanded={open}
                    onClick={() => setOpenYear(open ? null : y.year)}
                    aria-label={`${y.year}年关系${y.level}，参考分${y.score}，${open ? "收起" : "展开"}明细`}
                    className="block w-full text-left">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-ziwei-serif text-base font-bold">
                        {y.year} 年
                        {y.year === result.sweetestYear && <span className="ml-1.5 text-[12px] text-[#57b58a]">最甜</span>}
                        {y.year === result.hardestYear && <span className="ml-1.5 text-[12px] text-[var(--vermillion)]">最需经营</span>}
                      </span>
                      <span className="text-xs text-[var(--dim)]">甲方{y.stemBranchA} · 乙方{y.stemBranchB}</span>
                    </span>
                    <span className="mt-1.5 block">
                      <ScoreBar value={y.score} label={`${y.year}年关系参考分`} danger={y.score < 45} />
                    </span>
                    <span className="mt-1 block text-[12px] font-bold text-[var(--gold)]">{y.level}</span>
                    <span aria-hidden="true" className="block text-right text-xs text-[var(--dim)]">
                      {open ? "收起 ▲" : "展开明细 ▼"}
                    </span>
                  </button>
                  {open && (
                    <div className="mt-1.5 border-t border-[var(--border)] pt-2">
                      <ul className="space-y-1 text-[13px] leading-5 text-[var(--dim)]">
                        {y.lines.map((l, i) => <li key={i}>· {l}</li>)}
                      </ul>
                      <p className="mt-1.5 text-[13px] leading-5">
                        <span className="font-bold text-[#57b58a]">经营提示</span>　{y.tip}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <CitationsFold citations={result.reasoning.citations} title="合盘图谱依据" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button"
              onClick={() => onAnnotate("关系时间线·夫妻福德命宫", result.palaces)}
              aria-label="在甲方命盘标注夫妻宫福德宫命宫"
              className="rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-[13px] font-bold text-[#131a2c]">
              在盘面标注关系宫位
            </button>
            <button type="button" disabled={pending}
              onClick={() => onPushReasoning("关系时间线：我们未来10年哪年最甜、哪年最需要经营", result.reasoning)}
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

/* ================= 5. 每日晨报 ================= */

const morningCache = new Map<string, MorningResult>();

function drawMorningCard(canvas: HTMLCanvasElement, r: MorningResult) {
  const W = 1080, H = 1350;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const INK = "#ece5d3", DIM = "#98a1ba", GOLD = "#c9a86a", GOLD_LT = "#e8c87a";
  const SERIF = `"Noto Serif SC","Songti SC","SimSun",serif`;
  const SANS = `"PingFang SC","Microsoft YaHei",sans-serif`;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#141c33"); grad.addColorStop(0.55, "#0d111d"); grad.addColorStop(1, "#10182c");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  let seed = 23;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 130; i++) {
    ctx.beginPath();
    ctx.arc(rnd() * W, rnd() * H, 0.8 + rnd() * 1.8, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(220,228,255,${0.15 + rnd() * 0.5})`;
    ctx.fill();
  }
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; ctx.strokeRect(28, 28, W - 56, H - 56);
  ctx.strokeStyle = "rgba(201,168,106,0.4)"; ctx.lineWidth = 1; ctx.strokeRect(42, 42, W - 84, H - 84);

  const wrap = (text: string, cx: number, y: number, maxW: number, lh: number) => {
    let line = "";
    const lines: string[] = [];
    for (const ch of text) {
      if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; }
      else line += ch;
    }
    if (line) lines.push(line);
    lines.forEach((l, i) => ctx.fillText(l, cx, y + i * lh));
    return y + lines.length * lh;
  };

  ctx.textAlign = "center";
  ctx.fillStyle = GOLD; ctx.font = `34px ${SANS}`;
  ctx.fillText("每 日 晨 报", W / 2, 140);
  const [y = "", mo = "", d = ""] = r.date.split("-");
  ctx.fillStyle = INK; ctx.font = `bold 64px ${SERIF}`;
  ctx.fillText(`${y} 年 ${Number(mo)} 月 ${Number(d)} 日`, W / 2, 228);
  ctx.fillStyle = DIM; ctx.font = `32px ${SANS}`;
  ctx.fillText(`${r.weekday} · 流日 ${r.stemBranch} · 流日命宫在${r.dailyMing}`, W / 2, 288);

  // 参考分圆环
  const cx = W / 2, cy = 440, rad = 84;
  ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(201,168,106,0.25)"; ctx.lineWidth = 14; ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * r.score) / 100);
  ctx.strokeStyle = GOLD; ctx.lineCap = "round"; ctx.stroke();
  ctx.fillStyle = INK; ctx.font = `bold 60px ${SERIF}`;
  ctx.fillText(String(r.score), cx, cy + 10);
  ctx.fillStyle = DIM; ctx.font = `25px ${SANS}`;
  ctx.fillText(`今日参考分 · ${r.level}`, cx, cy + 48);

  // 寄语
  ctx.fillStyle = GOLD_LT; ctx.font = `bold 38px ${SERIF}`;
  let yPos = wrap(r.message, W / 2, cy + rad + 86, W - 220, 56);

  // 宜 / 慎
  yPos += 40;
  const colW = (W - 220) / 2;
  const drawCol = (title: string, items: string[], x: number, color: string) => {
    ctx.textAlign = "center";
    ctx.fillStyle = color; ctx.font = `bold 44px ${SERIF}`;
    ctx.fillText(title, x + colW / 2, yPos);
    ctx.fillStyle = INK; ctx.font = `33px ${SANS}`;
    items.forEach((item, i) => wrap(item, x + colW / 2, yPos + 64 + i * 88, colW - 30, 44));
  };
  drawCol("宜", r.yi.length ? r.yi : ["顺其自然"], 110, "#57b58a");
  drawCol("慎", r.shen.length ? r.shen : ["无特别忌讳"], 110 + colW, "#e0685c");
  ctx.strokeStyle = "rgba(201,168,106,0.35)";
  ctx.beginPath();
  ctx.moveTo(W / 2, yPos - 36);
  ctx.lineTo(W / 2, yPos + 64 + 2 * 88);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = DIM; ctx.font = `30px ${SANS}`;
  ctx.fillText(r.mutagen.map((m) => `${m.star}化${m.mutagen}→${m.palace}`).join("　"), W / 2, H - 170);
  ctx.font = `26px ${SANS}`;
  ctx.fillText("紫微斗数 AI 命理 · 流日推算，传统文化参考", W / 2, H - 100);
}

export function MorningPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean;
  onAnnotate: (heading: string, palaces: string[]) => void;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const cacheKey = `${birth.date}|${birth.time}|${birth.gender}|${birth.city ?? ""}|${fmtInputDate(new Date())}`;
  const [result, setResult] = useState<MorningResult | null>(() => morningCache.get(cacheKey) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const load = async (force = false) => {
    if (!force && morningCache.has(cacheKey)) { setResult(morningCache.get(cacheKey)!); return; }
    setLoading(true); setError("");
    try {
      const r = await api.morningReport({ ...birth, today: fmtInputDate(new Date()) });
      morningCache.set(cacheKey, r);
      setResult(r);
    } catch {
      setError("晨报生成失败（可能是图谱首次加载较慢），请重试。");
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [cacheKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (result && canvasRef.current) drawMorningCard(canvasRef.current, result);
  }, [result]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-base font-bold">每日晨报</h3>
        {result && (
          <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[#131a2c]">
            {result.date} {result.weekday} · {result.level} {result.score}分
          </span>
        )}
        <button type="button" disabled={loading} onClick={() => void load(true)}
          className="ml-auto rounded-full border border-[var(--border)] px-3 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
          {loading ? "生成中…" : "重新生成"}
        </button>
      </div>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        每天早上看一眼：流日四化落到哪里、今日宜什么慎什么、一句寄语。
        晨报卡可保存 PNG；参考分是流日触发的相对比较，不是吉凶断言。
      </p>
      {loading && !result && (
        <p className="mt-3 text-sm text-[var(--dim)]" aria-live="polite">正在推算今日流日四化并生成晨报…</p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">
          {error}
          <button type="button" onClick={() => void load(true)} className="ml-2 font-bold text-[var(--gold)]">重试</button>
        </p>
      )}
      {result && (
        <div className="mt-3 grid items-start gap-4 lg:grid-cols-2">
          <div>
            <DualSummary reasoning={result.reasoning} />
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-[#4d8a72]/60 bg-[var(--bg)] px-3.5 py-3">
                <p className="font-ziwei-serif text-base font-bold text-[#57b58a]">今日宜</p>
                <ul className="mt-1.5 space-y-1 text-[13px] leading-5">
                  {(result.yi.length ? result.yi : ["顺其自然"]).map((item, i) => <li key={i}>· {item}</li>)}
                </ul>
              </div>
              <div className="rounded-xl border border-[var(--vermillion)]/60 bg-[var(--bg)] px-3.5 py-3">
                <p className="font-ziwei-serif text-base font-bold text-[var(--vermillion)]">今日慎</p>
                <ul className="mt-1.5 space-y-1 text-[13px] leading-5">
                  {(result.shen.length ? result.shen : ["无特别忌讳"]).map((item, i) => <li key={i}>· {item}</li>)}
                </ul>
              </div>
            </div>
            <p className="mt-3 flex flex-wrap gap-1" aria-label="流日四化落宫">
              {result.mutagen.map((m) => (
                <span key={m.mutagen} className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${MUTAGEN_PILL[m.mutagen] ?? ""}`}>
                  {m.star}化{m.mutagen}→{m.palace}
                </span>
              ))}
              <span className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px] text-[var(--dim)]">
                流日命宫在{result.dailyMing} · 流月{result.monthlyStemBranch} · 流年{result.yearlyStemBranch}
              </span>
            </p>
            <CitationsFold citations={result.reasoning.citations} title="晨报图谱依据" />
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button"
                onClick={() => onAnnotate(`每日晨报·${result.date}`, result.palaces)}
                aria-label="在主命盘标注今日流日四化落宫"
                className="rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-[13px] font-bold text-[#131a2c]">
                在盘面标注今日四化
              </button>
              <button type="button" disabled={pending}
                onClick={() => onPushReasoning("给我今天的每日晨报", result.reasoning)}
                className={ghostBtn}>
                在对话中详解（带盘面标注）
              </button>
            </div>
            <RulesFold steps={result.reasoning.steps} />
          </div>
          <div className="mx-auto w-full max-w-sm">
            <h4 className="text-center text-sm font-bold text-[var(--gold)]">晨报卡 · {result.date}</h4>
            <canvas ref={canvasRef} aria-label={`每日晨报卡预览，${result.date}，参考分${result.score}`}
              className="mt-2 w-full rounded-xl border border-[var(--gold)]/50" />
            <button type="button"
              onClick={() => canvasRef.current && downloadCanvas(canvasRef.current, `晨报卡-${result.date}.png`)}
              className={`${goldBtn} mt-2.5 w-full`}>
              保存晨报卡 PNG
            </button>
            <p className="mt-1.5 text-center text-[11px] text-[var(--dim)]">卡面本地生成，不上传；不含完整生日。</p>
          </div>
        </div>
      )}
    </div>
  );
}
