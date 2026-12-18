// 五期推演决策工具前端：飞星模拟器（整盘飞星网络可视化）/ 决策沙盘（选项对比卡）/
// 择日助手（吉日排名+择日卡）/ 运势预警（未来12个月页签列表）。
// 视觉与三层回答口径与前四期一致（深色墨底+金色、专业判语+说人话、依据可展开、
// 盘面因果标注联动）。所有分数为透明规则参考分，界面明示非断言。
import { useEffect, useRef, useState } from "react";
import { api, type ApiResponse } from "./api";
import { downloadCanvas } from "./phase3";

const FIELDS = { decisionSandbox: { matter: { name: "matter", maxLength: 80 }, options: { name: "options", maxLength: 40 } } };

export interface BirthInput { date: string; time: string; gender: "male" | "female"; city?: string }
type Chart = ApiResponse<typeof api, "castChart">["chart"];
type Reasoning = ApiResponse<typeof api, "askAgent">["reasoning"];
type FlyingResult = ApiResponse<typeof api, "flyingStars">;
type DecisionResult = ApiResponse<typeof api, "decisionSandbox">;
type ZeriResult = ApiResponse<typeof api, "chooseDay">;
type WarningResult = ApiResponse<typeof api, "fortuneWarnings">;
export type FlyEdge = FlyingResult["flies"][number];

const goldBtn = "rounded-lg bg-[var(--gold)] px-4 py-2.5 text-sm font-bold text-[#131a2c] disabled:opacity-60";
const ghostBtn = "rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50";
const inputCls = "w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--gold)]";
const MUTAGEN_COLOR: Record<string, string> = {
  "禄": "#d9b45c", "权": "#6b93d6", "科": "#57b58a", "忌": "#e0685c",
};
const MUTAGEN_PILL: Record<string, string> = {
  "禄": "bg-[var(--gold)] text-[#131a2c]", "权": "bg-[#5b7fb8] text-white",
  "科": "bg-[#4d8a72] text-white", "忌": "bg-[var(--vermillion)] text-white",
};
const GRID_BRANCHES = ["巳", "午", "未", "申", "辰", "酉", "卯", "戌", "寅", "丑", "子", "亥"];
const PALACE_ORDER = ["命宫", "兄弟宫", "夫妻宫", "子女宫", "财帛宫", "疾厄宫",
  "迁移宫", "仆役宫", "官禄宫", "田宅宫", "福德宫", "父母宫"];

function cellCenter(branch: string): { x: number; y: number } {
  const pos: Record<string, [number, number]> = {
    "巳": [0, 0], "午": [1, 0], "未": [2, 0], "申": [3, 0],
    "辰": [0, 1], "酉": [3, 1], "卯": [0, 2], "戌": [3, 2],
    "寅": [0, 3], "丑": [1, 3], "子": [2, 3], "亥": [3, 3],
  };
  const [col = 0, row = 0] = pos[branch] ?? [0, 0];
  return { x: (col + 0.5) * 100, y: (row + 0.5) * 100 };
}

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

/** 专业判语 + 说人话双层结论卡（与对话三层回答同口径） */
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

/* ================= 1. 飞星模拟器 =================
   左：整盘飞星网络（12 宫格 + 飞化箭头光流，可切单宫/整盘）；
   右：选中宫的飞化逐条（自化/化入/冲宫）、化入本宫、双层讲解。
   点任意宫位格或宫位胶囊切换推演宫位；结果可标注回主盘、推入对话。 */

export function FlyingStarsPanel({ birth, chart, palace, onPalaceChange, pending,
  onAnnotateFlies, onPushReasoning }: {
  birth: BirthInput; chart: Chart;
  palace: string; onPalaceChange: (name: string) => void;
  pending: boolean;
  onAnnotateFlies: (heading: string, flies: FlyEdge[]) => void;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const [cache, setCache] = useState<Record<string, FlyingResult>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [networkMode, setNetworkMode] = useState(false);
  const result = cache[palace];

  useEffect(() => {
    if (cache[palace]) return;
    let alive = true;
    setLoading(true); setError("");
    api.flyingStars({ ...birth, palace })
      .then((r) => { if (alive) setCache((prev) => ({ ...prev, [palace]: r })); })
      .catch(() => { if (alive) setError("飞星推演失败（可能是图谱首次加载较慢），点宫位重试。"); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [palace, birth.date, birth.time, birth.gender, birth.city]);

  const byBranch = new Map(chart.palaces.map((p) => [p.branch, p]));
  const branchOf = (name: string) => chart.palaces.find((p) => p.name === name)?.branch ?? "";
  const edges: FlyEdge[] = result
    ? (networkMode ? result.network : result.flies)
    : [];
  const incomingTo = new Set(result?.incoming.map((e) => e.fromPalace) ?? []);

  const edgePath = (e: FlyEdge): string | null => {
    const a = cellCenter(branchOf(e.fromPalace));
    const b = cellCenter(branchOf(e.toPalace));
    if (e.fromPalace === e.toPalace) {
      // 自化：宫位格右上角小环
      return `M ${a.x + 18} ${a.y - 30} a 13 13 0 1 1 13 13`;
    }
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const bend = Math.min(46, len * 0.22);
    const mx = (a.x + b.x) / 2 - uy * bend;
    const my = (a.y + b.y) / 2 + ux * bend;
    return `M ${a.x + ux * 24} ${a.y + uy * 24} Q ${mx} ${my} ${b.x - ux * 30} ${b.y - uy * 30}`;
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-base font-bold">飞星模拟器</h3>
        <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[10px] font-bold text-[#131a2c]">
          宫干飞化 · 能量流向
        </span>
        <span className="ml-auto flex rounded-full border border-[var(--border)] p-0.5" role="group" aria-label="飞星网络显示方式">
          {([["单宫飞化", false], ["整盘网络", true]] as const).map(([label, mode]) => (
            <button key={label} type="button" aria-pressed={networkMode === mode}
              onClick={() => setNetworkMode(mode)}
              className={`rounded-full px-3 py-1 text-[12px] font-bold ${networkMode === mode
                ? "bg-[var(--gold)] text-[#131a2c]" : "text-[var(--dim)]"}`}>
              {label}
            </button>
          ))}
        </span>
      </div>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        点任意宫位，动态推演该宫宫干飞化四化落到哪里、冲照谁；箭头光流即能量流向
        （<span className="font-bold" style={{ color: MUTAGEN_COLOR["禄"] }}>化禄</span>/
        <span className="font-bold" style={{ color: MUTAGEN_COLOR["权"] }}>化权</span>/
        <span className="font-bold" style={{ color: MUTAGEN_COLOR["科"] }}>化科</span>/
        <span className="font-bold" style={{ color: MUTAGEN_COLOR["忌"] }}>化忌</span>）。
        切「整盘网络」看 12 宫 48 条飞化全貌。
      </p>

      <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="选择推演宫位">
        {PALACE_ORDER.map((name) => (
          <button key={name} type="button" aria-pressed={palace === name}
            onClick={() => onPalaceChange(name)}
            className={`rounded-full border px-2.5 py-1 text-[12px] ${palace === name
              ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[#131a2c]"
              : "border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
            {name}
          </button>
        ))}
      </div>

      <div className="mt-3 grid items-start gap-4 lg:grid-cols-2">
        {/* 飞星网络盘面 */}
        <div className="relative mx-auto aspect-square w-full max-w-[440px]">
          <div className="grid h-full grid-cols-4 grid-rows-4 gap-1" role="grid" aria-label="飞星网络盘面，点宫位切换推演">
            <div className="col-span-2 col-start-2 row-span-2 row-start-2 flex flex-col items-center justify-center rounded-lg border border-[var(--gold)] bg-[var(--surface-2)] p-1 text-center">
              <p className="font-ziwei-serif text-[13px] font-bold leading-4">
                {networkMode ? "整盘飞星网络" : `${palace}飞化`}
              </p>
              <p className="mt-0.5 text-[10px] leading-3.5 text-[var(--dim)]">
                {result
                  ? networkMode
                    ? `12 宫 ${result.network.length} 条飞化边 · 高亮为${palace}`
                    : `${palace}宫干${result.stem}飞四化 · ${result.theme}`
                  : "推演中…"}
              </p>
              {result && !networkMode && (
                <p className="mt-1 flex flex-wrap justify-center gap-0.5">
                  {result.flies.map((f) => (
                    <span key={f.mutagen} className={`rounded px-1 text-[9px] font-bold leading-3.5 ${MUTAGEN_PILL[f.mutagen] ?? ""}`}>
                      {f.star}化{f.mutagen}→{f.toPalace.replace("宫", "")}
                    </span>
                  ))}
                </p>
              )}
            </div>
            {GRID_BRANCHES.map((branch) => {
              const p = byBranch.get(branch);
              if (!p) return <div key={branch} className="rounded-lg bg-[var(--surface)]" />;
              const isFocus = p.name === palace;
              const isTarget = result?.flies.some((f) => f.toPalace === p.name && f.fromPalace !== p.name);
              const isIncoming = incomingTo.has(p.name);
              return (
                <button key={branch} type="button" onClick={() => onPalaceChange(p.name)}
                  aria-pressed={isFocus}
                  aria-label={`${p.name} ${p.stemBranch}，点击推演${p.name}宫干飞化${isTarget ? `，${palace}有飞化落入此宫` : ""}${isIncoming ? `，此宫有飞化入${palace}` : ""}`}
                  className={`relative overflow-hidden rounded-lg border p-1 text-left align-top ${isFocus
                    ? "border-[var(--gold)] bg-[var(--surface-2)] ring-2 ring-[var(--gold)]"
                    : isTarget
                      ? "border-[var(--gold)]/70 bg-[var(--surface)]"
                      : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--gold)]"}`}>
                  <span className="flex items-baseline justify-between gap-0.5">
                    <span className={`font-ziwei-serif whitespace-nowrap text-[11px] font-bold leading-3.5 ${p.name === "命宫" ? "text-[var(--vermillion)]" : ""}`}>
                      {p.name}
                    </span>
                    <span className="text-[9px] text-[var(--dim)]">{p.stemBranch}</span>
                  </span>
                  <span className="block text-[11px] font-bold leading-3.5">
                    {p.majorStars.map((s) => s.name).join(" ") || <span className="text-[9px] font-normal text-[var(--dim)]">无主星</span>}
                  </span>
                  {isFocus && (
                    <span className="absolute bottom-0.5 left-0.5 rounded bg-[var(--gold)] px-1 text-[9px] font-bold leading-3.5 text-[#131a2c]">
                      推演中
                    </span>
                  )}
                  {!isFocus && isIncoming && !networkMode && (
                    <span className="absolute bottom-0.5 left-0.5 rounded border border-[var(--border)] px-1 text-[9px] leading-3.5 text-[var(--dim)]">
                      化入{palace.replace("宫", "")}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {result && (
            <svg viewBox="0 0 400 400" preserveAspectRatio="none" aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 h-full w-full">
              <defs>
                {Object.entries(MUTAGEN_COLOR).map(([m, color]) => (
                  <marker key={m} id={`fly-arrow-${m}`} viewBox="0 0 10 10" refX="8" refY="5"
                    markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                    <path d="M0,0 L10,5 L0,10 z" fill={color} />
                  </marker>
                ))}
              </defs>
              {edges.map((e, i) => {
                const d = edgePath(e);
                if (!d) return null;
                const focus = e.fromPalace === palace;
                const color = MUTAGEN_COLOR[e.mutagen] ?? "#c9a86a";
                return (
                  <g key={`${e.fromPalace}-${e.mutagen}-${i}`} opacity={focus ? 1 : 0.16}>
                    <path d={d} fill="none" stroke={color}
                      strokeWidth={focus ? 2.4 : 1.4}
                      strokeDasharray={e.kind === "冲宫" ? "6 4" : undefined}
                      markerEnd={`url(#fly-arrow-${e.mutagen})`} />
                    {focus && (
                      <>
                        <path d={d} fill="none" stroke={color} strokeWidth="2.8"
                          strokeDasharray="2 11" strokeLinecap="round" className="flow-line" />
                        <circle r="3.2" fill={color}>
                          <animateMotion dur="1.6s" repeatCount="indefinite" path={d} />
                        </circle>
                      </>
                    )}
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        {/* 推演讲解 */}
        <div className="min-w-0">
          {loading && !result && (
            <p className="text-sm text-[var(--dim)]" aria-live="polite">正在推演{palace}宫干飞化并查图谱依据…</p>
          )}
          {error && <p role="alert" className="text-sm text-[var(--vermillion)]">{error}</p>}
          {result && (
            <>
              <h4 className="text-sm font-bold text-[var(--gold)]">
                {result.palace}宫干{result.stem}飞化逐条（{result.theme}）
              </h4>
              <ul className="mt-2 space-y-2">
                {result.flies.map((f) => (
                  <li key={f.mutagen} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                      <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${MUTAGEN_PILL[f.mutagen] ?? ""}`}>
                        {f.star}化{f.mutagen}
                      </span>
                      <span aria-hidden="true" className="text-[var(--dim)]">→</span>
                      {f.toPalace}
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${f.kind === "自化"
                        ? "bg-[var(--surface-2)] text-[var(--gold)] ring-1 ring-[var(--gold)]"
                        : f.kind === "冲宫"
                          ? "bg-[#4a2e2a] text-[#f0a49c]"
                          : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                        {f.kind}
                      </span>
                    </p>
                    <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">{f.note}</p>
                  </li>
                ))}
              </ul>
              <h4 className="mt-3.5 text-sm font-bold text-[var(--gold)]">化入{result.palace}（谁把能量送进来）</h4>
              {result.incoming.length ? (
                <ul className="mt-1.5 space-y-1 text-[13px] leading-5">
                  {result.incoming.map((e, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-1.5">
                      <button type="button" onClick={() => onPalaceChange(e.fromPalace)}
                        aria-label={`切换推演${e.fromPalace}飞化`}
                        className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[12px] font-bold hover:border-[var(--gold)] hover:text-[var(--gold)]">
                        {e.fromPalace}
                      </button>
                      <span>飞{e.star}化{e.mutagen}入{result.palace}</span>
                      <span className="text-[var(--dim)]">
                        {e.mutagen === "忌" ? "——课题多由该领域引动"
                          : e.mutagen === "禄" ? "——机会资源从该领域来"
                          : e.mutagen === "权" ? "——该领域带来掌控力"
                          : "——该领域带来名声贵人"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-[13px] text-[var(--dim)]">无其他宫飞化落入{result.palace}，该宫相对独立。</p>
              )}

              <div className="mt-3.5"><DualSummary reasoning={result.reasoning} /></div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => onAnnotateFlies(`${result.palace}飞化`, result.flies)}
                  aria-label={`在主命盘上标注${result.palace}飞化箭头`}
                  className="rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-[13px] font-bold text-[#131a2c]">
                  在主盘标注飞化
                </button>
                <button type="button" disabled={pending}
                  onClick={() => onPushReasoning(`用飞星模拟器讲讲我的${result.palace}飞化`, result.reasoning)}
                  className={ghostBtn}>
                  在对话中详解
                </button>
              </div>
              <CitationsFold citations={result.reasoning.citations} title="飞星图谱依据" />
              <RulesFold steps={result.reasoning.steps} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================= 2. 决策沙盘 ================= */

const MATTER_PRESETS: { matter: string; options: string[] }[] = [
  { matter: "要不要换工作", options: ["跳槽去新公司", "留在现公司继续发展"] },
  { matter: "要不要创业", options: ["辞职创业", "继续打工观望"] },
  { matter: "结婚时机", options: ["今年结婚", "再等一两年"] },
  { matter: "要不要买房", options: ["今年买房", "继续租房观望"] },
  { matter: "要不要搬家去新城市", options: ["搬去新城市发展", "留在现在的城市"] },
];

export function DecisionPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean;
  onAnnotate: (heading: string, palaces: string[]) => void;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const [matter, setMatter] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [windowYears, setWindowYears] = useState(3);
  const [result, setResult] = useState<DecisionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const opts = options.map((o) => o.trim()).filter(Boolean);
    if (!matter.trim()) { setError("先写下你纠结的事，如「要不要换工作」。"); return; }
    if (opts.length < 2) { setError("至少填两个选项，才能对比推演。"); return; }
    setLoading(true); setError("");
    try {
      setResult(await api.decisionSandbox({
        ...birth, matter: matter.trim(), options: opts, windowYears,
      }));
    } catch {
      setError("决策推演失败（可能是图谱首次加载较慢），请重试。");
    } finally { setLoading(false); }
  };

  const bestAvg = result ? Math.max(...result.options.map((o) => o.avgScore)) : 0;

  return (
    <div>
      <h3 className="font-ziwei-serif text-base font-bold">决策沙盘</h3>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        把纠结的事和几个选项放进沙盘，结合大限流年逐年推演每个选项的时机：
        哪几年相对顺、哪几年要留余地。参考分是透明规则的相对比较，不是成功率，
        不替你做决定——重大决定请结合现实信息。
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="常见纠结事项示例">
        {MATTER_PRESETS.map((p) => (
          <button key={p.matter} type="button"
            onClick={() => { setMatter(p.matter); setOptions(p.options); }}
            className="rounded-full border border-[var(--gold)]/60 px-3 py-1.5 text-[13px] text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[#131a2c]">
            {p.matter}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-sm font-bold" htmlFor="decision-matter">纠结事项</label>
      <input id="decision-matter" placeholder="如：要不要换工作 / 今年结婚还是再等等"
        {...FIELDS.decisionSandbox.matter} value={matter}
        onChange={(e) => setMatter(e.target.value)} className={`${inputCls} mt-1`} />
      <p className="mt-3 text-sm font-bold">选项（2–4 个）</p>
      <div className="mt-1.5 space-y-2">
        {options.map((opt, i) => (
          <div key={i} className="flex items-center gap-2">
            <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-[12px] font-bold text-[var(--gold)]">
              {i + 1}
            </span>
            <input aria-label={`选项${i + 1}`} placeholder={i === 0 ? "如：跳槽去新公司" : i === 1 ? "如：留在现公司" : "再加一个选项"}
              {...FIELDS.decisionSandbox.options} value={opt}
              onChange={(e) => setOptions(options.map((o, j) => j === i ? e.target.value : o))}
              className={inputCls} />
            {options.length > 2 && (
              <button type="button" aria-label={`删除选项${i + 1}`}
                onClick={() => setOptions(options.filter((_, j) => j !== i))} className={ghostBtn}>删除</button>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {options.length < 4 && (
          <button type="button" onClick={() => setOptions([...options, ""])} className={ghostBtn}>
            ＋ 再加一个选项
          </button>
        )}
        <span className="ml-auto flex items-center gap-1.5 text-sm text-[var(--dim)]">
          时间窗
          <span className="flex rounded-full border border-[var(--border)] p-0.5" role="group" aria-label="推演时间窗">
            {[1, 3, 5].map((y) => (
              <button key={y} type="button" aria-pressed={windowYears === y}
                onClick={() => setWindowYears(y)}
                className={`rounded-full px-3 py-1 text-[12px] font-bold ${windowYears === y
                  ? "bg-[var(--gold)] text-[#131a2c]" : "text-[var(--dim)]"}`}>
                未来{y}年
              </button>
            ))}
          </span>
        </span>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">{error}</p>}
      <button type="button" disabled={loading} onClick={() => void submit()} className={`${goldBtn} mt-3`}>
        {loading ? "正在结合大限流年逐年推演…" : "开始沙盘推演"}
      </button>

      {result && (
        <div className="mt-4">
          <DualSummary reasoning={result.reasoning} />
          <h4 className="mt-4 text-sm font-bold text-[var(--gold)]">
            选项对比 · {result.routeLabel}（相关宫 {result.targetPalaces.join("、")}）
          </h4>
          <div className={`mt-2 grid gap-3 ${result.options.length > 2 ? "lg:grid-cols-2" : "sm:grid-cols-2"}`}>
            {result.options.map((o) => {
              const lead = o.avgScore === bestAvg && result.options.length > 1;
              return (
                <article key={o.text}
                  className={`rounded-xl border px-3.5 py-3 ${lead
                    ? "border-[var(--gold)] bg-[var(--surface-2)]"
                    : "border-[var(--border)] bg-[var(--bg)]"}`}>
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-ziwei-serif text-base font-bold">{o.text}</span>
                    <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] font-bold text-[var(--gold)] ring-1 ring-[var(--gold)]/50">
                      {o.style}
                    </span>
                    {lead && (
                      <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[#131a2c]">
                        时间窗内相对更顺
                      </span>
                    )}
                  </p>
                  <div className="mt-2"><ScoreBar value={o.avgScore} label={`「${o.text}」平均参考分`} /></div>
                  <p className="mt-2 text-[13px] leading-5">
                    <span className="font-bold text-[var(--gold)]">最佳窗口</span>　{o.bestYears.join("、")} 年
                  </p>
                  <div className="mt-2 space-y-1.5" aria-label={`「${o.text}」逐年参考分`}>
                    {o.yearScores.map((y) => (
                      <div key={y.year} className="flex items-center gap-2 text-[12px]">
                        <span className="w-24 shrink-0 tabular-nums text-[var(--dim)]">
                          {y.year}年{y.stemBranch}
                        </span>
                        <span className="flex-1"><ScoreBar value={y.score} label={`${y.year}年参考分`} danger={y.score < 45} /></span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2.5 space-y-1 text-[13px] leading-5">
                    {o.pros.map((p, i) => (
                      <p key={i}><span className="font-bold text-[#57b58a]">利</span>　{p}</p>
                    ))}
                    {o.risks.map((r, i) => (
                      <p key={i}><span className="font-bold text-[var(--vermillion)]">险</span>　{r}</p>
                    ))}
                  </div>
                  <button type="button"
                    onClick={() => onAnnotate(`决策沙盘·${o.text}`, o.palaces.length ? o.palaces : result.targetPalaces)}
                    aria-label={`在主命盘标注「${o.text}」相关宫位`}
                    className={`${ghostBtn} mt-2.5`}>
                    在盘面标注相关宫位
                  </button>
                </article>
              );
            })}
          </div>
          <CitationsFold citations={result.reasoning.citations} title="决策图谱依据" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending}
              onClick={() => onPushReasoning(`决策沙盘：${result.matter}（${result.options.map((o) => o.text).join(" / ")}）`, result.reasoning)}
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

/* ================= 3. 择日助手 ================= */

const ZERI_TYPES = ["结婚", "开业", "签约", "搬家", "入职", "出行", "其他"] as const;
type ZeriType = (typeof ZERI_TYPES)[number];

const fmtInputDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function drawZeriCard(canvas: HTMLCanvasElement, result: ZeriResult, day: ZeriResult["top"][number]) {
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
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 130; i++) {
    ctx.beginPath();
    ctx.arc(rnd() * W, rnd() * H, 0.8 + rnd() * 1.8, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(220,228,255,${0.15 + rnd() * 0.5})`;
    ctx.fill();
  }
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; ctx.strokeRect(28, 28, W - 56, H - 56);
  ctx.strokeStyle = "rgba(201,168,106,0.4)"; ctx.lineWidth = 1; ctx.strokeRect(42, 42, W - 84, H - 84);

  ctx.textAlign = "center";
  ctx.fillStyle = GOLD; ctx.font = `34px ${SANS}`;
  ctx.fillText("择 日 卡", W / 2, 150);
  ctx.fillStyle = INK; ctx.font = `bold 44px ${SERIF}`;
  ctx.fillText(`${result.eventType} · ${result.routeLabel}`, W / 2, 222);
  const [y = "", mo = "", d = ""] = day.date.split("-");
  ctx.font = `bold 76px ${SERIF}`; ctx.fillStyle = GOLD_LT;
  ctx.fillText(`${y} 年 ${Number(mo)} 月 ${Number(d)} 日`, W / 2, 330);
  ctx.fillStyle = DIM; ctx.font = `32px ${SANS}`;
  ctx.fillText(`${day.weekday} · 流日 ${day.stemBranch} · 流日命宫在${day.dailyMing}`, W / 2, 392);

  // 参考分圆环
  const cx = W / 2, cy = 560, r = 92;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(201,168,106,0.25)"; ctx.lineWidth = 14; ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * day.score) / 100);
  ctx.strokeStyle = GOLD; ctx.lineCap = "round"; ctx.stroke();
  ctx.fillStyle = INK; ctx.font = `bold 64px ${SERIF}`;
  ctx.fillText(String(day.score), cx, cy + 12);
  ctx.fillStyle = DIM; ctx.font = `26px ${SANS}`;
  ctx.fillText("吉日参考分", cx, cy + 52);
  ctx.fillStyle = GOLD; ctx.font = `bold 30px ${SANS}`;
  ctx.fillText(`候选范围内第 ${day.rank} 名`, cx, cy + r + 56);

  // 理由
  let yPos = cy + r + 130;
  ctx.font = `32px ${SANS}`;
  for (const reason of day.reasons.slice(0, 4)) {
    const text = reason.replace(/（[+-]?\d+）$/, "");
    // 简单折行：按宽度切
    let line = "";
    const lines: string[] = [];
    for (const ch of text) {
      if (ctx.measureText(line + ch).width > W - 240 && line) { lines.push(line); line = ch; }
      else line += ch;
    }
    if (line) lines.push(line);
    ctx.fillStyle = INK;
    lines.forEach((l, i) => ctx.fillText((i === 0 ? "· " : "　") + l, W / 2, yPos + i * 46));
    yPos += lines.length * 46 + 14;
  }

  ctx.fillStyle = DIM; ctx.font = `30px ${SANS}`;
  ctx.fillText(
    day.mutagen.map((m) => `${m.star}化${m.mutagen}→${m.palace}`).join("　"),
    W / 2, H - 170,
  );
  ctx.font = `26px ${SANS}`;
  ctx.fillText("紫微斗数 AI 命理 · 按命盘逐日推算，传统文化参考", W / 2, H - 100);
}

export function ZeriPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean;
  onAnnotate: (heading: string, palaces: string[]) => void;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const today = new Date();
  const in30 = new Date(today); in30.setDate(in30.getDate() + 30);
  const [eventType, setEventType] = useState<ZeriType>("开业");
  const [startDate, setStartDate] = useState(fmtInputDate(today));
  const [endDate, setEndDate] = useState(fmtInputDate(in30));
  const [result, setResult] = useState<ZeriResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cardDay, setCardDay] = useState<ZeriResult["top"][number] | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (result && cardDay && canvasRef.current) drawZeriCard(canvasRef.current, result, cardDay);
  }, [result, cardDay]);

  const submit = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      setError("请选择候选日期范围（起始与结束日期）。");
      return;
    }
    setLoading(true); setError("");
    try {
      const r = await api.chooseDay({ ...birth, eventType, startDate, endDate });
      setResult(r);
      setCardDay(r.top[0] ?? null);
    } catch {
      setError("择日推演失败（可能是图谱首次加载较慢），请重试。");
    } finally { setLoading(false); }
  };

  return (
    <div>
      <h3 className="font-ziwei-serif text-base font-bold">择日助手</h3>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        选事项与候选日期范围，我按你的命盘逐日推算流日四化落宫，给每一天打分排序。
        参考分是相对比较，不是黄历宜忌的替代；大事请结合现实安排与传统黄历。
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="择日事项">
        {ZERI_TYPES.map((t) => (
          <button key={t} type="button" aria-pressed={eventType === t}
            onClick={() => setEventType(t)}
            className={`rounded-full border px-3.5 py-1.5 text-sm ${eventType === t
              ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[#131a2c]"
              : "border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
            {t}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="block text-sm font-bold">
          起始日期
          <input type="date" aria-label="候选起始日期" value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className={`${inputCls} mt-1 w-44`} />
        </label>
        <label className="block text-sm font-bold">
          结束日期
          <input type="date" aria-label="候选结束日期" value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className={`${inputCls} mt-1 w-44`} />
        </label>
        <span className="flex gap-1.5 pb-1" role="group" aria-label="快捷范围">
          {[7, 30, 60].map((n) => (
            <button key={n} type="button"
              onClick={() => {
                const s = new Date(); const e = new Date();
                e.setDate(e.getDate() + n - 1);
                setStartDate(fmtInputDate(s)); setEndDate(fmtInputDate(e));
              }}
              className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
              未来{n}天
            </button>
          ))}
        </span>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">{error}</p>}
      <button type="button" disabled={loading} onClick={() => void submit()} className={`${goldBtn} mt-3`}>
        {loading ? "正在逐日推算流日四化…" : `为「${eventType}」择吉日`}
      </button>

      {result && (
        <div className="mt-4">
          <DualSummary reasoning={result.reasoning} />
          <h4 className="mt-4 text-sm font-bold text-[var(--gold)]">
            吉日排名 · {result.startDate} 至 {result.endDate}（推算 {result.scannedDays} 天
            {result.capped ? "，范围超 62 天只推算前 62 天" : ""}，点卡片标注盘面）
          </h4>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {result.top.map((d) => (
              <button key={d.date} type="button"
                onClick={() => { setCardDay(d); onAnnotate(`${result.eventType}择日·${d.date}`, d.palaces.length ? d.palaces : result.targetPalaces); }}
                aria-label={`第${d.rank}名 ${d.date} ${d.weekday}，参考分${d.score}，点选生成择日卡并标注盘面`}
                className={`rounded-xl border px-3.5 py-3 text-left hover:border-[var(--gold)] ${cardDay?.date === d.date
                  ? "border-[var(--gold)] bg-[var(--surface-2)]"
                  : "border-[var(--border)] bg-[var(--bg)]"}`}>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-ziwei-serif text-base font-bold">
                    <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--gold)] align-middle text-[11px] font-bold text-[#131a2c]">
                      {d.rank}
                    </span>
                    {d.date} {d.weekday}
                  </span>
                  <span className="text-xs text-[var(--dim)]">流日{d.stemBranch} · 命宫落{d.dailyMing}</span>
                </span>
                <span className="mt-2 block"><ScoreBar value={d.score} label={`${d.date}吉日参考分`} /></span>
                <span className="mt-2 block space-y-1">
                  {d.reasons.map((r, i) => (
                    <span key={i} className="block text-[13px] leading-5 text-[var(--dim)]">· {r}</span>
                  ))}
                </span>
                <span className="mt-2 flex flex-wrap gap-1">
                  {d.mutagen.map((m) => (
                    <span key={m.mutagen} className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${MUTAGEN_PILL[m.mutagen] ?? ""}`}>
                      {m.star}化{m.mutagen}→{m.palace}
                    </span>
                  ))}
                </span>
              </button>
            ))}
          </div>

          {result.avoid.length > 0 && (
            <>
              <h4 className="mt-4 text-sm font-bold text-[var(--vermillion)]">相对避开</h4>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {result.avoid.map((d) => (
                  <div key={d.date} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
                    <p className="flex items-baseline justify-between gap-2">
                      <span className="font-bold">{d.date} {d.weekday}</span>
                      <span className="text-xs text-[var(--dim)]">流日{d.stemBranch}</span>
                    </p>
                    <div className="mt-2"><ScoreBar value={d.score} label={`${d.date}参考分`} danger /></div>
                    <p className="mt-1.5 text-[12px] leading-5 text-[var(--dim)]">{d.reasons[0]}</p>
                  </div>
                ))}
              </div>
            </>
          )}

          {cardDay && (
            <div className="mx-auto mt-4 max-w-sm">
              <h4 className="text-center text-sm font-bold text-[var(--gold)]">
                择日卡 · {cardDay.date}（第 {cardDay.rank} 名）
              </h4>
              <canvas ref={canvasRef} aria-label={`${result.eventType}择日卡预览，${cardDay.date}，参考分${cardDay.score}`}
                className="mt-2 w-full rounded-xl border border-[var(--gold)]/50" />
              <button type="button"
                onClick={() => canvasRef.current && downloadCanvas(canvasRef.current, `择日卡-${result.eventType}-${cardDay.date}.png`)}
                className={`${goldBtn} mt-2.5 w-full`}>
                保存择日卡 PNG
              </button>
              <p className="mt-1.5 text-center text-[11px] text-[var(--dim)]">
                点上方任意吉日卡切换择日卡日期；卡面本地生成，不上传。
              </p>
            </div>
          )}

          <CitationsFold citations={result.reasoning.citations} title="择日图谱依据" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending}
              onClick={() => onPushReasoning(`择日助手：为${result.eventType}在 ${result.startDate} 至 ${result.endDate} 择吉日`, result.reasoning)}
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

/* ================= 4. 运势预警 ================= */

// 面板切页签会卸载，缓存当次结果避免重复调用大模型（出生信息只作缓存键、不落库）
const warningCache = new Map<string, WarningResult>();

export function WarningPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean;
  onAnnotate: (heading: string, palaces: string[]) => void;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const cacheKey = `${birth.date}|${birth.time}|${birth.gender}|${birth.city ?? ""}`;
  const [result, setResult] = useState<WarningResult | null>(() => warningCache.get(cacheKey) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [openMonth, setOpenMonth] = useState<string | null>(null);

  const load = async (force = false) => {
    if (!force && warningCache.has(cacheKey)) { setResult(warningCache.get(cacheKey)!); return; }
    setLoading(true); setError("");
    try {
      const now = new Date();
      const today = fmtInputDate(now);
      const r = await api.fortuneWarnings({ ...birth, today });
      warningCache.set(cacheKey, r);
      setResult(r);
      const firstWarn = r.months.find((m) => m.level === "需留意" || m.level === "平中有慎");
      setOpenMonth(firstWarn?.label ?? r.months[0]?.label ?? null);
    } catch {
      setError("运势预警推演失败（可能是图谱首次加载较慢），请重试。");
    } finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [cacheKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const LEVEL_STYLE: Record<string, string> = {
    "需留意": "bg-[var(--vermillion)] text-white",
    "平中有慎": "bg-[#8a6a3b] text-white",
    "顺势月": "bg-[#4d8a72] text-white",
    "平稳": "bg-[var(--surface-2)] text-[var(--dim)]",
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-base font-bold">运势预警 · 未来 12 个月</h3>
        {result && (
          <>
            <span className="rounded-full bg-[var(--vermillion)] px-2 py-0.5 text-[11px] font-bold text-white">
              预警月 {result.warnCount}
            </span>
            <span className="rounded-full bg-[#4d8a72] px-2 py-0.5 text-[11px] font-bold text-white">
              顺势月 {result.goodCount}
            </span>
          </>
        )}
        <button type="button" disabled={loading} onClick={() => void load(true)}
          className="ml-auto rounded-full border border-[var(--border)] px-3 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
          {loading ? "推演中…" : "重新推演"}
        </button>
      </div>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        逐月推算流月四化：化忌入命/疾厄/夫妻/财帛/官禄或冲命的月份提前预警，
        化禄入财/官/命的月份适合顺势推进重要事项。预警是倾向提醒，不是灾祸预测；
        纯当次计算，不保存出生信息与结果。
      </p>
      {loading && !result && (
        <p className="mt-3 text-sm text-[var(--dim)]" aria-live="polite">正在逐月推算未来 12 个月流月四化并查图谱依据…</p>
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
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="list" aria-label="未来12个月预警列表">
            {result.months.map((m) => {
              const open = openMonth === m.label;
              return (
                <article key={m.label} role="listitem"
                  className={`rounded-xl border px-3.5 py-3 ${m.level === "需留意"
                    ? "border-[var(--vermillion)]/70 bg-[var(--surface-2)]"
                    : m.level === "顺势月"
                      ? "border-[#4d8a72]/70 bg-[var(--surface-2)]"
                      : "border-[var(--border)] bg-[var(--bg)]"}`}>
                  <button type="button" aria-expanded={open}
                    onClick={() => setOpenMonth(open ? null : m.label)}
                    aria-label={`${m.label}，${m.level}，${open ? "收起" : "展开"}预警详情`}
                    className="block w-full text-left">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-ziwei-serif text-base font-bold">{m.label}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${LEVEL_STYLE[m.level] ?? ""}`}>
                        {m.level}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs text-[var(--dim)]">
                      流月{m.stemBranch} · 命宫落{m.monthlyMing}
                    </span>
                    <span className="mt-2 block">
                      <ScoreBar value={m.score} label={`${m.label}参考分`} danger={m.level === "需留意"} />
                    </span>
                    <span className="mt-1.5 block text-[12px] leading-5 text-[var(--dim)]">
                      {m.caution}
                    </span>
                    <span aria-hidden="true" className="mt-1 block text-right text-xs text-[var(--dim)]">
                      {open ? "收起 ▲" : "展开详情 ▼"}
                    </span>
                  </button>
                  {open && (
                    <div className="mt-2 border-t border-[var(--border)] pt-2">
                      {m.alerts.length > 0 && (
                        <ul className="space-y-1.5">
                          {m.alerts.map((a, i) => (
                            <li key={i} className="flex items-start gap-1.5 text-[13px] leading-5">
                              <span aria-hidden="true"
                                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${a.level === "高" ? "bg-[var(--vermillion)]" : "bg-[#8a6a3b]"}`}>
                                !
                              </span>
                              <span><span className="font-bold">{a.level}预警</span>　{a.text}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {m.opportunities.length > 0 && (
                        <ul className="mt-1.5 space-y-1">
                          {m.opportunities.map((o, i) => (
                            <li key={i} className="text-[13px] leading-5">
                              <span className="font-bold text-[#57b58a]">机会</span>　{o}
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="mt-2 flex flex-wrap gap-1">
                        {m.mutagen.map((x) => (
                          <span key={x.mutagen} className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${MUTAGEN_PILL[x.mutagen] ?? ""}`}>
                            {x.star}化{x.mutagen}→{x.palace}
                          </span>
                        ))}
                      </p>
                      <button type="button"
                        onClick={() => onAnnotate(`${m.label}运势预警`, m.palaces)}
                        aria-label={`在主命盘标注${m.label}预警宫位`}
                        className={`${ghostBtn} mt-2.5`}>
                        在盘面标注
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          <CitationsFold citations={result.reasoning.citations} title="预警图谱依据" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending}
              onClick={() => onPushReasoning("帮我看未来12个月的运势预警，哪些月份要留意、哪些月份顺势", result.reasoning)}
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
