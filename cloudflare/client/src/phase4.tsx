// 四期专业壁垒前端：定盘校正问答流 / 应期推演面板 / 多流派对照（对话内三派对照视图）。
// 视觉与三层回答口径与前三期一致（深色墨底+金色、专业判语+说人话、依据可展开）。
import { useState } from "react";
import { api, type ApiResponse } from "./api";
import { toolErrorText } from "./error-text";
import { SelfCheckView } from "./conclusion-card";

const FIELDS: any = new Proxy({}, { get: () => new Proxy({}, { get: () => new Proxy({}, { get: () => ({}) }) }) });

export interface BirthInput { date: string; time: string; gender: "male" | "female"; city?: string }
type Chart = ApiResponse<typeof api, "castChart">["chart"];
type Reasoning = ApiResponse<typeof api, "askAgent">["reasoning"];
type CalibrateResult = ApiResponse<typeof api, "calibrateChart">;
type YingqiResult = ApiResponse<typeof api, "analyzeYingqi">;
export type SchoolsResult = ApiResponse<typeof api, "compareSchools">;

const SHICHEN_NAMES = ["子时", "丑时", "寅时", "卯时", "辰时", "巳时", "午时", "未时", "申时", "酉时", "戌时", "亥时"];
const SHICHEN_RANGES = ["23–1点", "1–3点", "3–5点", "5–7点", "7–9点", "9–11点", "11–13点", "13–15点", "15–17点", "17–19点", "19–21点", "21–23点"];

const goldBtn = "rounded-lg bg-[var(--gold)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60";
const ghostBtn = "rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50";
const inputCls = "w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--gold)]";

function ScoreBar({ value, label }: { value: number; label: string }) {
  return (
    <span className="flex items-center gap-2" aria-label={`${label} ${value}%`}>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface-2)]">
        <span className="block h-full rounded-full bg-[var(--gold)] transition-all duration-500"
          style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
      </span>
      <span className="w-10 shrink-0 text-right text-sm font-bold tabular-nums text-[var(--gold)]">{value}%</span>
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

/* ================= 定盘校正 ================= */

export function CalibrateFlow({ date, gender, city, startHourIndex, endHourIndex, onCast, onBack }: {
  date: string; gender: "male" | "female"; city?: string;
  startHourIndex: number; endHourIndex: number;
  onCast: (b: BirthInput, c: Chart) => void;
  onBack: () => void;
}) {
  const [answers, setAnswers] = useState<{ questionId: string; optionId: string }[]>([]);
  const [result, setResult] = useState<CalibrateResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [casting, setCasting] = useState(false);

  const run = async (nextAnswers: typeof answers, force = false) => {
    setLoading(true); setError("");
    try {
      const r = await api.calibrateChart({
        date, gender, city, startHourIndex, endHourIndex,
        answers: nextAnswers, forceConclusion: force,
      });
      setAnswers(nextAnswers);
      setResult(r);
    } catch {
      setError("定盘计算失败，请重试。");
    } finally { setLoading(false); }
  };

  const castWith = async (midTime: string) => {
    setCasting(true); setError("");
    try {
      const birth: BirthInput = { date, time: midTime, gender, city };
      const { chart } = await api.castChart(birth);
      onCast(birth, chart);
    } catch {
      setError("排盘失败，请重试。");
    } finally { setCasting(false); }
  };

  if (!result) {
    return (
      <div className="mt-4 rounded-[var(--radius)] border border-[var(--gold)]/60 bg-[var(--surface)] p-4">
        <h2 className="font-ziwei-serif text-lg font-bold">定盘校正</h2>
        <p className="mt-1.5 text-sm leading-6 text-[var(--dim)]">
          你只记得大概在 {SHICHEN_NAMES[startHourIndex]}（{SHICHEN_RANGES[startHourIndex]}）到 {SHICHEN_NAMES[endHourIndex]}（{SHICHEN_RANGES[endHourIndex]}）之间出生。
          我会给每个候选时辰各排一张盘，逐轮问你一个问题（性格、家庭、经历…），
          按你的回答给候选盘打分，收敛出最可能的时辰。答不上来选「说不清」即可，不扣分。
        </p>
        {error && <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">{error}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={loading} onClick={() => void run([])} className={goldBtn}>
            {loading ? "正在给候选时辰排盘…" : "开始定盘校正"}
          </button>
          <button type="button" onClick={onBack} className={ghostBtn}>返回改时段</button>
        </div>
      </div>
    );
  }

  const ranked = [...result.candidates].sort((a, b) => b.confidence - a.confidence);
  return (
    <div className="mt-4 rounded-[var(--radius)] border border-[var(--gold)]/60 bg-[var(--surface)] p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-ziwei-serif text-lg font-bold">定盘校正</h2>
        <span className="text-xs text-[var(--dim)]">
          {result.done ? "已得出结论" : `第 ${result.answeredCount + 1} 题 · 已答 ${result.answeredCount} 题`}
        </span>
      </div>

      {/* 候选时辰置信条 */}
      <ul className="mt-3 space-y-2" aria-label="候选时辰置信度">
        {ranked.map((c, i) => (
          <li key={c.hourIndex} className={`rounded-lg border px-3 py-2 ${i === 0
            ? "border-[var(--gold)] bg-[var(--surface-2)]" : "border-[var(--border)] bg-[var(--bg)]"}`}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-bold">
                {c.hourName}<span className="ml-1 font-normal text-[var(--dim)]">{c.rangeLabel}</span>
                {i === 0 && result.answeredCount > 0 && (
                  <span className="ml-2 rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">目前最像</span>
                )}
              </span>
              <span className="text-xs text-[var(--dim)]">
                命宫{c.mingStars} · 身宫在{c.bodyPalace}
                {c.patterns.length ? ` · ${c.patterns.join("、")}` : ""}
              </span>
            </div>
            <div className="mt-1.5"><ScoreBar value={c.confidence} label={`${c.hourName}置信度`} /></div>
          </li>
        ))}
      </ul>

      {error && <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">{error}</p>}

      {!result.done && result.question && (
        <div className="mt-4">
          <p className="text-[12px] font-bold text-[var(--gold)]">{result.question.dimension}</p>
          <p className="mt-1 text-base font-bold leading-6">{result.question.text}</p>
          <div className="mt-2.5 space-y-2" role="group" aria-label="定盘问题选项">
            {result.question.options.map((opt) => (
              <button key={opt.id} type="button" disabled={loading}
                onClick={() => void run([...answers, { questionId: result.question!.id, optionId: opt.id }])}
                className="block w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 text-left text-sm leading-6 hover:border-[var(--gold)] disabled:opacity-50">
                {opt.label}
              </button>
            ))}
            <button type="button" disabled={loading}
              onClick={() => void run([...answers, { questionId: result.question!.id, optionId: "unsure" }])}
              className="block w-full rounded-lg border border-dashed border-[var(--border)] px-3.5 py-2.5 text-left text-sm text-[var(--dim)] hover:border-[var(--gold)] disabled:opacity-50">
              说不清 / 都不太像（不计分，换一题）
            </button>
          </div>
          {loading && <p className="mt-2 text-sm text-[var(--dim)]" aria-live="polite">正在按你的回答重新打分…</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {result.answeredCount >= 2 && (
              <button type="button" disabled={loading} onClick={() => void run(answers, true)} className={ghostBtn}>
                不答了，直接看结论
              </button>
            )}
            <button type="button" onClick={onBack} className={ghostBtn}>返回改时段</button>
          </div>
        </div>
      )}

      {result.done && result.conclusion && (
        <div className="mt-4">
          <div className="rounded-lg border border-[var(--gold)] bg-[var(--surface-2)] px-3.5 py-3">
            <p className="text-[12px] font-bold text-[var(--gold)]">
              最可能时辰 · {result.conclusion.hourName}（置信约 {result.conclusion.confidence}%）
            </p>
            <p className="mt-1.5 font-ziwei-serif text-base font-bold leading-6">{result.conclusion.summary}</p>
            <p className="mt-1.5 text-sm leading-6 text-[var(--dim)]">
              <span className="mr-1.5 rounded bg-[var(--gold)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">说人话</span>
              {result.conclusion.summaryPlain}
            </p>
          </div>
          {result.conclusion.reasons.length > 0 && (
            <ul className="mt-3 space-y-1 text-[13px] leading-5 text-[var(--dim)]" aria-label="定盘打分理由">
              {result.conclusion.reasons.map((r, i) => <li key={i}>· {r}</li>)}
            </ul>
          )}
          <p className="mt-2 text-[12px] leading-5 text-[var(--dim)]">{result.conclusion.caution}</p>
          <CitationsFold citations={result.citations} title="定盘图谱依据" />
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={casting}
              onClick={() => void castWith(result.conclusion!.midTime)} className={goldBtn}>
              {casting ? "排盘中…" : `一键用${result.conclusion.hourName}排盘，进入对话`}
            </button>
            <button type="button" disabled={loading} onClick={() => void run([])} className={ghostBtn}>
              重新定盘
            </button>
            <button type="button" onClick={onBack} className={ghostBtn}>返回改时段</button>
          </div>
          <details className="mt-3 text-[12px] leading-5 text-[var(--dim)]">
            <summary className="cursor-pointer font-bold">打分规则（透明可核对）</summary>
            <ul className="mt-1 space-y-0.5">
              {result.steps.map((s, i) => <li key={i}>· {s}</li>)}
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

/* ================= 应期推演 ================= */

const EVENT_TYPES = ["升学", "工作变动", "婚恋", "搬家", "健康", "财运", "家庭", "其他"] as const;
type EventType = (typeof EVENT_TYPES)[number];
interface EventRow { year: string; type: EventType; note: string }

export function YingqiPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean;
  onAnnotate: (heading: string, palaces: string[]) => void;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const [rows, setRows] = useState<EventRow[]>([{ year: "", type: "工作变动", note: "" }]);
  const [result, setResult] = useState<YingqiResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const events = rows
      .filter((r) => /^\d{4}$/.test(r.year.trim()))
      .map((r) => ({ year: Number(r.year), type: r.type, note: r.note.trim() || undefined }));
    if (!events.length) { setError("请至少填一条大事的年份（4 位数字，如 2016）。"); return; }
    setLoading(true); setError("");
    try {
      setResult(await api.analyzeYingqi({ ...birth, events }));
    } catch (err) {
      setError(toolErrorText(err, "应期推演"));
    } finally { setLoading(false); }
  };

  return (
    <div>
      <h3 className="font-ziwei-serif text-base font-bold">应期推演</h3>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        把过去的大事年份告诉我，我逐条校验那年的大限/流年四化有没有「应象」到相关宫位，
        对得上说明盘面可信；再推未来 5 年的关键窗口。只谈倾向，不预测具体事件。
      </p>
      <div className="mt-3 space-y-2">
        {rows.map((row, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input aria-label={`第${i + 1}条大事年份`} placeholder="年份，如 2016" inputMode="numeric"
              {...FIELDS.analyzeYingqi.events.year} value={row.year}
              onChange={(e) => setRows(rows.map((r, j) => j === i ? { ...r, year: e.target.value.replace(/\D/g, "") } : r))}
              className={`${inputCls} w-32`} />
            <select aria-label={`第${i + 1}条大事类型`} value={row.type}
              onChange={(e) => setRows(rows.map((r, j) => j === i ? { ...r, type: e.target.value as EventType } : r))}
              className={`${inputCls} w-32`}>
              {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input aria-label={`第${i + 1}条大事备注（可选）`} placeholder="备注（可选）"
              {...FIELDS.analyzeYingqi.events.note} value={row.note}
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
            { year: "2020", type: "搬家", note: "示例大事，可改" },
          ])}
          className={ghostBtn}>填入示例大事（仅演示，可改）</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">{error}</p>}
      <button type="button" disabled={loading} onClick={() => void submit()} className={`${goldBtn} mt-3`}>
        {loading ? "正在校验应象并推未来窗口…" : "开始应期推演"}
      </button>

      {result && (
        <div className="mt-4">
          <div className="rounded-lg border border-[var(--gold)] bg-[var(--surface-2)] px-3.5 py-3">
            <p className="text-[12px] font-bold text-[var(--gold)]">
              过去大事应象命中均分 {result.overallScore} 分
            </p>
            {result.reasoning.summary ? (
              <>
                <p className="mt-1.5 font-ziwei-serif text-base font-bold leading-6">{result.reasoning.summary}</p>
                {result.reasoning.summaryPlain && (
                  <p className="mt-1.5 text-sm leading-6 text-[var(--dim)]">
                    <span className="mr-1.5 rounded bg-[var(--gold)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">说人话</span>
                    {result.reasoning.summaryPlain}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-1.5 whitespace-pre-line text-sm leading-6">{result.reasoning.conclusion}</p>
            )}
            {result.reasoning.aiNote && (
              <p className="mt-1.5 text-[12px] text-[var(--dim)]">{result.reasoning.aiNote}</p>
            )}
          </div>

          <h4 className="mt-4 text-sm font-bold text-[var(--gold)]">逐条校验（点卡片在盘面标注对应宫位）</h4>
          <div className="mt-2 grid gap-2 lg:grid-cols-2">
            {result.validations.map((v, i) => (
              <button key={i} type="button"
                onClick={() => onAnnotate(`${v.year}年${v.type}应象`, v.palaces.length ? v.palaces : v.targetPalaces)}
                aria-label={`在盘面标注${v.year}年${v.type}对应宫位`}
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 text-left hover:border-[var(--gold)]">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-bold">{v.year} 年 · {v.type}{v.note ? `（${v.note}）` : ""}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${v.score >= 35
                    ? "bg-[var(--gold)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                    {v.verdict} {v.score} 分
                  </span>
                </span>
                <span className="mt-1 block text-xs text-[var(--dim)]">
                  虚岁 {v.age} · 流年{v.stemBranch} · 流年命宫落{v.yearlyMing} · 相关宫 {v.targetPalaces.join("、")}
                </span>
                <span className="mt-1.5 block"><ScoreBar value={v.score} label={`${v.year}年应象评分`} /></span>
                <span className="mt-2 block space-y-1">
                  {v.lines.map((l, j) => (
                    <span key={j} className="block text-[13px] leading-5 text-[var(--dim)]">· {l}</span>
                  ))}
                </span>
              </button>
            ))}
          </div>

          <h4 className="mt-4 text-sm font-bold text-[var(--gold)]">未来 5 年关键应期窗口（点卡片标注盘面）</h4>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {result.future.map((f) => (
              <button key={f.year} type="button"
                onClick={() => onAnnotate(`${f.year}年应期窗口`, f.palaces)}
                aria-label={`在盘面标注${f.year}年应期窗口宫位`}
                className={`rounded-lg border px-3.5 py-3 text-left hover:border-[var(--gold)] ${f.isKeyWindow
                  ? "border-[var(--gold)] bg-[var(--surface-2)]" : "border-[var(--border)] bg-[var(--bg)]"}`}>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-ziwei-serif text-lg font-bold">{f.year} 年</span>
                  <span className="text-xs text-[var(--dim)]">流年{f.stemBranch} · 命宫落{f.yearlyMing}</span>
                </span>
                {f.isKeyWindow && (
                  <span className="mt-1 inline-block rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">
                    关键窗口
                  </span>
                )}
                {f.decadeChange && (
                  <span className="ml-1.5 mt-1 inline-block rounded-full border border-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--gold)]">
                    {f.decadeChange}
                  </span>
                )}
                <span className="mt-2 block"><ScoreBar value={f.intensity} label={`${f.year}年触发强度`} /></span>
                <span className="mt-2 block space-y-1">
                  {f.themes.map((t, j) => (
                    <span key={j} className="block text-[13px] leading-5">· {t}</span>
                  ))}
                </span>
                <span className="mt-1.5 block text-[12px] leading-5 text-[var(--dim)]">注意事项：{f.caution}</span>
              </button>
            ))}
          </div>

          <CitationsFold citations={result.reasoning.citations} title="应期图谱依据" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending}
              onClick={() => onPushReasoning("帮我做应期推演：过去大事对不对得上，未来几年关键窗口在哪", result.reasoning)}
              className={ghostBtn}>
              在对话中详解（带盘面标注）
            </button>
          </div>
          <details className="mt-3 text-[12px] leading-5 text-[var(--dim)]">
            <summary className="cursor-pointer font-bold">评分规则（透明可核对）</summary>
            <ul className="mt-1 space-y-0.5">
              {result.reasoning.steps.map((s, i) => <li key={i}>· {s}</li>)}
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

/* ================= 多流派对照（AI 对话内 · 同题竞答高级交互） =================
   点对话「多流派对照」直接在对话里出三派同题竞答：
   - 顶部流派切换胶囊：对照 / 天纪体系 / 飞星派 / 三合派；
   - 默认「对照」视图：三卡横向滑动并排，一致结论金色高亮、分歧点红色标记（点开看依据）；
   - 点某张流派卡（或胶囊）切到该派：展开其完整三层回答（判语→关键点→依据），
     同时盘面同步切换该派标注视角——天纪=生年四化因果箭头、飞星=宫干飞化箭头、
     三合=三方四正光网（视角换算在 App 的 schoolsPerspectiveAnnotation）；
   - 底部固定一句话共识结论。专业判语+说人话成对，图谱依据折叠可核对。 */

export const SCHOOL_PRESETS = ["命盘总览：整体格局与人生主线", "事业财运怎么看", "感情婚姻怎么看", "今年运势怎么看"];

/** 每派在盘面上的标注视角说明（与 App 的视角换算一一对应） */
const SCHOOL_LENS: Record<string, string> = {
  "天纪体系": "盘面视角：生年四化因果——四化落宫与对宫照冲的因果箭头",
  "飞星派": "盘面视角：宫干飞化——命/官/财/夫妻四宫飞禄、飞忌的流向箭头",
  "三合派": "盘面视角：三方四正光网——命宫与对宫、三合宫的会照光网",
};

type School = SchoolsResult["schools"][number];

function SchoolPoints({ school }: { school: School }) {
  return (
    <ul className="mt-3 space-y-2.5">
      {school.points.map((p, i) => (
        <li key={i} className="rounded-lg bg-[var(--surface)] px-3 py-2.5">
          <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
            {p.heading}
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${p.tone === "吉"
              ? "bg-[var(--ke)] text-white" : p.tone === "慎"
                ? "bg-[var(--vermillion)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
              {p.tone}
            </span>
          </p>
          <p className="mt-1 text-sm leading-6">{p.verdict}</p>
          <details className="mt-1">
            <summary className="cursor-pointer text-[12px] font-bold text-[var(--gold)]">
              展开分析与依据
            </summary>
            <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">{p.detail}</p>
            <SelfCheckView selfCheck={p.selfCheck} />
            {p.evidence.length > 0 && (
              <p className="mt-1.5 flex flex-wrap gap-1">
                {p.evidence.map((e, j) => (
                  <span key={j} className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--dim)]">{e}</span>
                ))}
              </p>
            )}
          </details>
        </li>
      ))}
    </ul>
  );
}

function SchoolSummaryBlock({ school }: { school: School }) {
  return (
    <>
      <p className="font-ziwei-serif text-[15px] font-bold leading-6">{school.summary}</p>
      <p className="mt-1.5 text-sm leading-6 text-[var(--dim)]">
        <span className="mr-1.5 rounded bg-[var(--gold)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">说人话</span>
        {school.summaryPlain}
      </p>
    </>
  );
}

export function SchoolsComparisonView({ result, pending, onAnnotate, onSelectSchool, onSelectCompare, onShowChart, onPreset }: {
  result: SchoolsResult;
  pending?: boolean;
  onAnnotate: (heading: string, palaces: string[]) => void;
  /** 切到某派视角（展开完整回答 + 盘面同步换该派标注） */
  onSelectSchool?: (schoolIdx: number) => void;
  /** 回到对照视角（盘面恢复综合标注） */
  onSelectCompare?: () => void;
  onShowChart?: () => void;
  onPreset?: (question: string) => void;
}) {
  const [view, setView] = useState<"compare" | number>("compare");
  const [openDiv, setOpenDiv] = useState<number | null>(null);
  const consensus = result.reasoning.summaryPlain || result.agreements[0] || "";

  const pickSchool = (i: number) => { setView(i); onSelectSchool?.(i); };
  const pickCompare = () => { setView("compare"); onSelectCompare?.(); };
  const activeSchool = typeof view === "number" ? result.schools[view] : undefined;

  const capsuleCls = (active: boolean) =>
    `shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition-colors ${active
      ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[var(--on-accent)]"
      : "border-[var(--border)] bg-[var(--bg)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-sm font-bold text-[var(--gold)]">多流派对照 · 三派结合裁决</h3>
        <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[10px] font-bold text-[var(--on-accent)]">
          天纪 · 飞星 · 三合
        </span>
        {result.reasoning.mode !== "ai" && (
          <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] text-[var(--dim)]">
            图谱模板对照
          </span>
        )}
      </div>
      <p className="mt-1.5 text-sm leading-6 text-[var(--dim)]">
        同一个问题，三派各答一遍再综合裁决：<span className="font-bold text-[var(--text)]">{result.question}</span>
        {result.reasoning.aiNote && <span className="ml-2 text-[12px]">{result.reasoning.aiNote}</span>}
      </p>

      {/* 流派切换胶囊 */}
      <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="流派视角切换">
        <button type="button" role="tab" aria-selected={view === "compare"}
          onClick={pickCompare} className={capsuleCls(view === "compare")}>
          三派结合
        </button>
        {result.schools.map((s, i) => (
          <button key={s.name} type="button" role="tab" aria-selected={view === i}
            onClick={() => pickSchool(i)} className={capsuleCls(view === i)}>
            {s.name.replace("体系", "")}
          </button>
        ))}
      </div>

      {view === "compare" ? (
        <>
          {/* 三派结合综合裁决：结构+因果+能量合看的主调，先给结论 */}
          <div className="mt-2.5 rounded-xl border border-[var(--gold)] bg-[color-mix(in_srgb,var(--gold)_12%,transparent)] px-3.5 py-3"
            aria-label="三派结合综合裁决">
            <h4 className="text-sm font-bold text-[var(--gold)]">
              三派结合综合裁决 · {result.synthesis.agreement}
            </h4>
            <p className="font-ziwei-serif mt-1 text-[15px] font-bold leading-6">{result.synthesis.verdict}</p>
            <ul className="mt-1.5 space-y-0.5 text-[13px] leading-5 text-[var(--dim)]">
              <li>· 三合看结构：{result.synthesis.sanhe}</li>
              <li>· 飞星看变化路径：{result.synthesis.feixing}</li>
              <li>· 四化看变化性质：{result.synthesis.sihua}</li>
            </ul>
            <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">{result.synthesis.arbitration}</p>
          </div>
          {/* 对照视图：三卡横向滑动（手机）／并排（宽屏） */}
          <div className="mt-2 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 lg:snap-none lg:overflow-visible"
            role="group" aria-label="三派对照卡，点卡展开该派完整回答">
            {result.schools.map((school, i) => (
              <article key={school.name}
                className="w-[86%] shrink-0 snap-start rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 sm:w-[62%] lg:w-auto lg:flex-1">
                <button type="button" onClick={() => pickSchool(i)}
                  aria-label={`展开${school.name}完整回答，盘面切换为${school.name}标注视角`}
                  className="block w-full text-left">
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true"
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--gold)] text-[11px] font-bold text-[var(--on-accent)]">
                      {i + 1}
                    </span>
                    <span className="font-ziwei-serif text-lg font-bold leading-6 text-[var(--gold)]">{school.name}</span>
                  </span>
                  <span className="mt-0.5 block text-[12px] leading-5 text-[var(--dim)]">{school.focus}</span>
                  <span className="mt-2.5 block"><SchoolSummaryBlock school={school} /></span>
                  {school.points[0] && (
                    <span className="mt-2.5 block rounded-lg bg-[var(--surface)] px-3 py-2 text-[13px] leading-5">
                      <span className="font-bold">{school.points[0].heading}</span>
                      <span className="text-[var(--dim)]">：{school.points[0].verdict}</span>
                    </span>
                  )}
                  <span className="mt-2.5 block text-[12px] font-bold text-[var(--gold)]">
                    点卡展开完整回答 · 盘面同步换{school.name.replace("体系", "")}视角 →
                  </span>
                </button>
              </article>
            ))}
          </div>
          <p className="text-[11px] text-[var(--dim)] lg:hidden">← 横滑看三派，点任意一张卡展开该派 →</p>

          {/* 一致结论：金色高亮 */}
          <div className="mt-3 rounded-xl border border-[var(--gold)] bg-[color-mix(in_srgb,var(--gold)_12%,transparent)] px-3.5 py-3">
            <h4 className="flex items-center gap-1.5 text-sm font-bold text-[var(--gold)]">
              <span aria-hidden="true">✦</span>一致结论 · 三派都这么看
            </h4>
            <ul className="mt-1.5 space-y-1 text-sm leading-6">
              {result.agreements.map((a, i) => <li key={i}>· {a}</li>)}
            </ul>
          </div>

          {/* 分歧点：红色标记，点开看依据 */}
          <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3">
            <h4 className="text-sm font-bold">
              分歧点 <span className="ml-1 rounded-full bg-[var(--vermillion)] px-2 py-0.5 text-[10px] font-bold text-white">各派看法不同</span>
            </h4>
            <ul className="mt-2 space-y-2">
              {result.divergences.map((d, i) => {
                const open = openDiv === i;
                return (
                  <li key={i} className="rounded-lg bg-[var(--bg)] px-3 py-2.5">
                    <button type="button" aria-expanded={open}
                      onClick={() => setOpenDiv(open ? null : i)}
                      aria-label={`分歧点：${d.topic}，${open ? "收起" : "展开"}看各派依据`}
                      className="flex w-full items-start gap-2 text-left">
                      <span aria-hidden="true"
                        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--vermillion)] text-[10px] font-bold text-white">!</span>
                      <span className="min-w-0 flex-1">
                        <span className="text-sm font-bold">{d.topic}</span>
                        <span className="mt-0.5 block text-[13px] leading-5">{d.views}</span>
                      </span>
                      <span aria-hidden="true" className="mt-1 shrink-0 text-xs text-[var(--dim)]">{open ? "▲" : "▼"}</span>
                    </button>
                    {open && (
                      <div className="mt-2 border-t border-[var(--border)] pt-2 text-[12px] leading-5 text-[var(--dim)]">
                        <p><span className="font-bold text-[var(--vermillion)]">各自依据</span>　{d.basis}</p>
                        <p className="mt-1">展开上方对应流派卡，可逐条核对该派的图谱依据原文。</p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      ) : activeSchool && (
        /* 单派视角：完整三层回答 + 盘面视角说明 */
        <article aria-label={`${activeSchool.name}完整回答`}
          className="flip-in mt-2 rounded-xl border border-[var(--gold)]/70 bg-[var(--bg)] px-3.5 py-3">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h4 className="font-ziwei-serif text-lg font-bold text-[var(--gold)]">{activeSchool.name}</h4>
            <span className="text-[12px] text-[var(--dim)]">{activeSchool.focus}</span>
          </div>
          <p className="mt-1.5 rounded-lg bg-[var(--surface)] px-2.5 py-1.5 text-[12px] leading-5 text-[var(--gold)]">
            {SCHOOL_LENS[activeSchool.name] ?? ""}——点下方按钮跳到盘面看标注。
          </p>
          <div className="mt-2.5"><SchoolSummaryBlock school={activeSchool} /></div>
          <SchoolPoints school={activeSchool} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => { onSelectSchool?.(view as number); onShowChart?.(); }}
              aria-label={`在盘面看${activeSchool.name}标注视角`}
              className="rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-[13px] font-bold text-[var(--on-accent)]">
              在盘面看{activeSchool.name.replace("体系", "")}视角
            </button>
            <button type="button" onClick={() => onAnnotate(`${activeSchool.name}视角`, activeSchool.palaces)}
              aria-label={`在盘面标注${activeSchool.name}涉及宫位`}
              className={ghostBtn}>
              标注该派宫位
            </button>
            <button type="button" onClick={pickCompare} className={ghostBtn}>
              回到三派结合
            </button>
          </div>
          <CitationsFold citations={activeSchool.citations} title={`${activeSchool.name}图谱依据`} />
          {/* 快速切换另外两派 */}
          <div className="mt-3 border-t border-[var(--border)] pt-2.5">
            <p className="text-[11px] tracking-wide text-[var(--dim)]">同题再看另外两派</p>
            <div className="mt-1.5 space-y-1.5">
              {result.schools.map((s, i) => i !== view && (
                <button key={s.name} type="button" onClick={() => pickSchool(i)}
                  aria-label={`切换到${s.name}视角`}
                  className="flex w-full items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-left hover:border-[var(--gold)]">
                  <span className="font-ziwei-serif shrink-0 text-sm font-bold text-[var(--gold)]">{s.name}</span>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--dim)]">{s.summary}</span>
                  <span aria-hidden="true" className="shrink-0 text-[var(--gold)]">→</span>
                </button>
              ))}
            </div>
          </div>
        </article>
      )}

      {/* 底部：一句话共识结论 */}
      {consensus && (
        <div className="mt-3 rounded-xl border border-[var(--gold)] bg-[var(--surface-2)] px-3.5 py-3">
          <p className="text-[11px] font-bold tracking-wide text-[var(--gold)]">一句话共识 · 三派合看</p>
          <p className="font-ziwei-serif mt-1 text-[15px] font-bold leading-6">{consensus}</p>
        </div>
      )}

      {onPreset && (
        <div className="mt-3">
          <p className="text-[11px] tracking-wide text-[var(--dim)]">换个问题，三派再竞答一次</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="多流派对照换个问题">
            {SCHOOL_PRESETS.filter((p) => p !== result.question).map((p) => (
              <button key={p} type="button" disabled={pending} onClick={() => onPreset(p)}
                className="rounded-full border border-[var(--gold)]/60 px-3 py-1.5 text-[13px] text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)] disabled:opacity-50">
                {p}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[12px] leading-5 text-[var(--dim)]">
            也可以直接在下方输入框问，如「多流派对照看看我的事业」，三派会就这个问题同题竞答。
          </p>
        </div>
      )}
    </div>
  );
}
