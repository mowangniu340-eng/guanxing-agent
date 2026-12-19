// 九期专业向子集前端：师承模式 / 情绪-运势日记 / 人生分叉模拟器
// （专业版）/ 流年放映厅（专业版）。全部以工具卡嵌入对话流（方案一），
// 盘面同步标注；学习进度与日记只存浏览器本地，不含出生信息原文。
import { useMemo, useState } from "react";
import { api, type ApiResponse } from "./api";

const FIELDS = { forkSimulator: { matter: { name: "matter", maxLength: 60 }, pathA: { name: "pathA", maxLength: 40 }, pathB: { name: "pathB", maxLength: 40 } } };
import {
  CitationsFold, DualSummary, PanelShell, PushRow, ScoreBar, usePanel,
  type AnnotateFn, type BirthInput,
} from "./phase8";

type Reasoning = ApiResponse<typeof api, "askAgent">["reasoning"];
type MentorResult = ApiResponse<typeof api, "mentorLesson">;
type ForkResult = ApiResponse<typeof api, "forkSimulator">;
type TheaterResult = ApiResponse<typeof api, "yearlyTheater">;

const goldBtn = "rounded-lg bg-[var(--gold)] px-4 py-2.5 text-sm font-bold text-[#131a2c] disabled:opacity-60";
const ghostBtn = "rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50";
const inputCls = "w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--gold)]";
const birthKey = (b: BirthInput) => `${b.date}|${b.time}|${b.gender}|${b.city ?? ""}`;
const todayStr = () => {
  const n = new Date();
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
};

/* ================= 1. 师承模式 ================= */
const LESSONS = [
  { id: "l1", episode: "第一集", title: "排盘根基" },
  { id: "l2", episode: "第二集", title: "十四主星" },
  { id: "l3", episode: "第三集", title: "三方四正" },
  { id: "l4", episode: "第四集", title: "四化动力学" },
  { id: "l5", episode: "第五集", title: "格局成破" },
  { id: "l6", episode: "第六集", title: "大限流年" },
  { id: "l7", episode: "第七集", title: "飞星入门" },
  { id: "l8", episode: "第八集", title: "断事与校验" },
] as const;
type LessonId = (typeof LESSONS)[number]["id"];
const MENTOR_KEY = "guanxing-mentor-v1";
interface MentorProgress { done: string[]; quiz: Record<string, number> }
const loadProgress = (): MentorProgress => {
  try {
    const raw = JSON.parse(localStorage.getItem(MENTOR_KEY) ?? "{}") as Partial<MentorProgress>;
    return { done: raw.done ?? [], quiz: raw.quiz ?? {} };
  } catch { return { done: [], quiz: {} }; }
};
const mentorCache = new Map<string, MentorResult>();

export function MentorPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean; onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const [lessonId, setLessonId] = useState<LessonId>("l1");
  const [progress, setProgress] = useState<MentorProgress>(() => loadProgress());
  const [picked, setPicked] = useState<Record<number, number>>({});
  const { result, loading, error, retry } = usePanel(
    mentorCache, `${birthKey(birth)}|${lessonId}`,
    () => api.mentorLesson({ ...birth, lessonId }),
    "师承课堂生成失败（可能是图谱首次加载较慢），请重试。");
  const saveProgress = (next: MentorProgress) => {
    setProgress(next);
    try { localStorage.setItem(MENTOR_KEY, JSON.stringify(next)); } catch { /* 忽略 */ }
  };
  const quizDone = result ? result.quiz.every((_, i) => picked[i] !== undefined) : false;
  const quizScore = result
    ? result.quiz.filter((q, i) => picked[i] === q.answer).length : 0;
  const markDone = () => {
    if (!result) return;
    saveProgress({
      done: [...new Set([...progress.done, lessonId])],
      quiz: { ...progress.quiz, [lessonId]: Math.max(progress.quiz[lessonId] ?? 0, quizScore) },
    });
  };
  return (
    <PanelShell title="师承模式" badge="倪师课堂八集 · 命盘实例对照 · 测验"
      intro="按倪师课堂体系八集学紫微：每集目标要点、拿你的命盘做实例、课堂笔记原文（CC-BY 署名，原话隔离不用）、测验小题。进度只存本地。"
      loading={loading} error={error} onRetry={retry}>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="选择课程集数">
        {LESSONS.map((l) => (
          <button key={l.id} type="button"
            onClick={() => { setLessonId(l.id); setPicked({}); }}
            aria-pressed={lessonId === l.id}
            aria-label={`${l.episode} ${l.title}${progress.done.includes(l.id) ? "，已完成" : ""}`}
            className={`rounded-full border px-3 py-1.5 text-[13px] ${lessonId === l.id
              ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[#131a2c]"
              : "border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
            {progress.done.includes(l.id) ? "✓ " : ""}{l.episode}·{l.title}
          </button>
        ))}
        <span className="ml-auto self-center text-[12px] text-[var(--dim)]" aria-live="polite">
          已完成 {progress.done.length}/8 集
        </span>
      </div>
      {result && (
        <div className="mt-3">
          <DualSummary reasoning={result.reasoning} />
          <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
            <p className="font-ziwei-serif text-base font-bold">
              {result.lesson.episode}《{result.lesson.title}》
              <span className="ml-2 text-[12px] font-normal text-[var(--gold)]">{result.lesson.theme}</span>
            </p>
            <p className="mt-2 text-[12px] font-bold text-[var(--dim)]">本集目标</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm leading-6">
              {result.lesson.objectives.map((o) => <li key={o}>{o}</li>)}
            </ul>
            <p className="mt-2.5 text-[12px] font-bold text-[var(--dim)]">要点（通识整理，非原话）</p>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm leading-6">
              {result.lesson.keyPoints.map((k) => <li key={k}>{k}</li>)}
            </ol>
          </div>
          <div className="mt-3 rounded-xl border border-[var(--gold)]/50 bg-[var(--surface-2)] px-3.5 py-3">
            <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
              拿你的命盘对照
              <button type="button" className={ghostBtn}
                onClick={() => onAnnotate(`${result.lesson.episode}实例宫位`, result.palaces)}
                aria-label="在盘面标注本集实例涉及的宫位">
                盘面标注
              </button>
            </p>
            <ul className="mt-1.5 space-y-1 text-sm leading-6">
              {result.instance.map((line) => <li key={line}>· {line}</li>)}
            </ul>
          </div>
          {result.classNotes.length > 0 && (
            <details className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
              <summary className="cursor-pointer text-sm font-bold text-[var(--gold)]">
                课堂笔记原文（{result.classNotes.length} 条，CC-BY-4.0 署名）
              </summary>
              <ul className="mt-2 space-y-2.5">
                {result.classNotes.map((c, i) => (
                  <li key={i} className="text-[13px] leading-5">
                    <span className="font-bold">{c.label}</span>
                    <span className="text-[var(--dim)]">：{c.text}</span>
                    <span className="block text-[11px] text-[var(--dim)]">来源：{c.source} · {c.license}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
            <p className="text-sm font-bold">测验小题
              <span className="ml-2 text-[12px] font-normal text-[var(--dim)]">
                {quizDone ? `答对 ${quizScore}/${result.quiz.length}` : "选完即出解析"}
              </span>
            </p>
            {result.quiz.map((q, qi) => (
              <div key={qi} className="mt-3">
                <p className="text-sm leading-6">
                  <span className="mr-1.5 rounded-full border border-[var(--gold)]/60 px-1.5 py-px text-[10px] font-bold text-[var(--gold)]">{q.kind}</span>
                  {q.q}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label={`第${qi + 1}题选项`}>
                  {q.options.map((opt, oi) => {
                    const chosen = picked[qi] === oi;
                    const revealed = picked[qi] !== undefined;
                    return (
                      <button key={opt} type="button" disabled={revealed}
                        onClick={() => setPicked((p) => ({ ...p, [qi]: oi }))}
                        aria-label={`选项：${opt}${revealed && oi === q.answer ? "，正确答案" : chosen ? "，你选的" : ""}`}
                        className={`rounded-full border px-3 py-1.5 text-[13px] disabled:opacity-100 ${revealed && oi === q.answer
                          ? "border-[#4d8a72] bg-[#4d8a72] font-bold text-white"
                          : chosen
                            ? "border-[var(--vermillion)] bg-[var(--vermillion)] font-bold text-white"
                            : "border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {picked[qi] !== undefined && (
                  <p className="mt-1.5 text-[13px] leading-5 text-[var(--dim)]" aria-live="polite">
                    {picked[qi] === q.answer ? "答对了。" : "不对。"} {q.explain}
                  </p>
                )}
              </div>
            ))}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" className={goldBtn} disabled={!quizDone} onClick={markDone}>
                {progress.done.includes(lessonId) ? "已完成本集（可重测刷新成绩）" : "完成本集，打卡"}
              </button>
              {!quizDone && <span className="text-[12px] text-[var(--dim)]">答完全部小题后打卡</span>}
              {progress.quiz[lessonId] !== undefined && (
                <span className="text-[12px] text-[var(--gold)]">最佳成绩 {progress.quiz[lessonId]}/{result.quiz.length}</span>
              )}
            </div>
          </div>
          <PushRow pending={pending} onPush={onPushReasoning}
            askText={`师承模式 ${result.lesson.episode}《${result.lesson.title}》`} reasoning={result.reasoning} />
          <CitationsFold citations={result.reasoning.citations} />
        </div>
      )}
    </PanelShell>
  );
}

/* ================= 2. 情绪-运势日记 ================= */
const MOOD_KEY = "guanxing-mood-v1";
const MOODS = ["低落", "偏低", "平稳", "不错", "很好"];
interface MoodEntry {
  date: string; mood: number; note: string;
  score: number; stemBranch: string; palace: string; hint: string;
}
const loadMoods = (): MoodEntry[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(MOOD_KEY) ?? "[]") as MoodEntry[];
    return Array.isArray(raw) ? raw : [];
  } catch { return []; }
};

export function MoodDiaryPanel({ birth, onAnnotate }: {
  birth: BirthInput; onAnnotate: AnnotateFn;
}) {
  const [entries, setEntries] = useState<MoodEntry[]>(() => loadMoods());
  const [date, setDate] = useState(todayStr());
  const [mood, setMood] = useState(3);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const persist = (next: MoodEntry[]) => {
    const sorted = [...next].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 400);
    setEntries(sorted);
    try { localStorage.setItem(MOOD_KEY, JSON.stringify(sorted)); } catch { /* 忽略 */ }
  };
  const save = async () => {
    if (!date) { setFormError("先选日期。"); return; }
    setFormError(""); setSaving(true);
    try {
      const day = await api.moodDiaryDay({ ...birth, diaryDate: date });
      persist([
        { date, mood, note: note.trim(), score: day.score,
          stemBranch: day.stemBranch, palace: day.palace, hint: day.hint },
        ...entries.filter((e) => e.date !== date),
      ]);
      setNote("");
      onAnnotate(`流日命宫落${day.palace}`, [day.palace, "福德宫"], true);
    } catch {
      setFormError("流日运势推算失败（可能是图谱首次加载较慢），请重试。");
    } finally { setSaving(false); }
  };
  const monthEntries = useMemo(
    () => entries.filter((e) => e.date.startsWith(month))
      .sort((a, b) => a.date.localeCompare(b.date)),
    [entries, month]);
  const review = useMemo(() => {
    const n = monthEntries.length;
    if (n < 2) return null;
    const mx = monthEntries.reduce((s, e) => s + e.score, 0) / n;
    const my = monthEntries.reduce((s, e) => s + e.mood, 0) / n;
    let num = 0, dx = 0, dy = 0;
    for (const e of monthEntries) {
      num += (e.score - mx) * (e.mood - my);
      dx += (e.score - mx) ** 2;
      dy += (e.mood - my) ** 2;
    }
    const corr = dx && dy ? num / Math.sqrt(dx * dy) : 0;
    const hi = monthEntries.filter((e) => e.score >= 55);
    const lo = monthEntries.filter((e) => e.score < 45);
    const avgMood = (arr: MoodEntry[]) =>
      arr.length ? Math.round((arr.reduce((s, e) => s + e.mood, 0) / arr.length) * 10) / 10 : null;
    return { n, corr: Math.round(corr * 100) / 100, hiAvg: avgMood(hi), loAvg: avgMood(lo),
      hiN: hi.length, loN: lo.length };
  }, [monthEntries]);
  const corrText = !review ? ""
    : review.n < 5 ? `本月已记 ${review.n} 天，样本还少（建议记满 10 天再看相关性），先看逐日对照。`
    : review.corr >= 0.5 ? `相关系数 ${review.corr}：流日运势分与你的心情明显同向，运势分对你有参考价值。`
    : review.corr >= 0.2 ? `相关系数 ${review.corr}：弱正相关，流日分能解释一部分心情波动，其余看事情本身。`
    : review.corr <= -0.2 ? `相关系数 ${review.corr}：呈负相关——运势分高的日子心情反而低，值得留意是期待落差还是记录口径问题。`
    : `相关系数 ${review.corr}：基本无关，你的心情主要由现实事件驱动，流日分对你参考有限——这也是校验结论。`;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-base font-bold">情绪-运势日记</h3>
        <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[#131a2c]">
          每日心情 × 流日运势对照
        </span>
      </div>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        每天记一句心情，系统按流日四化算当日运势分对照；记满一个月回看相关性——运势准不准，用自己的数据校验。只存浏览器本地，不含出生信息。
      </p>
      <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-[12px] text-[var(--dim)]">
            日期
            <input type="date" value={date} max={todayStr()} aria-label="日记日期"
              onChange={(e) => setDate(e.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <div>
            <span className="text-[12px] text-[var(--dim)]">今天心情</span>
            <div className="mt-1 flex flex-wrap gap-1" role="group" aria-label="选择心情档位">
              {MOODS.map((label, i) => (
                <button key={label} type="button" onClick={() => setMood(i + 1)}
                  aria-pressed={mood === i + 1} aria-label={`心情${label}，${i + 1}分`}
                  className={`rounded-full border px-2.5 py-1.5 text-[13px] ${mood === i + 1
                    ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[#131a2c]"
                    : "border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)]"}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <label className="mt-2 block text-[12px] text-[var(--dim)]">
          一句话记事（可选）
          <input value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="如：项目上线顺利，晚上和朋友吃饭很开心"
            aria-label="一句话记事" className={`${inputCls} mt-1`} />
        </label>
        {formError && <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">{formError}</p>}
        <button type="button" className={`${goldBtn} mt-3`} disabled={saving} onClick={() => void save()}>
          {saving ? "推算流日中…" : entries.some((e) => e.date === date) ? "更新这一天" : "记下这一天"}
        </button>
      </div>

      <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-bold">月度回顾</p>
          <input type="month" value={month} aria-label="选择回顾月份"
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]" />
          <span className="text-[12px] text-[var(--dim)]">已记 {monthEntries.length} 天</span>
        </div>
        {monthEntries.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--dim)]">这个月还没有记录，从今天开始记第一条。</p>
        ) : (
          <>
            <div className="mt-3 flex items-end gap-1" role="img"
              aria-label={`${month}逐日对照：柱高为流日运势分，圆点为心情档位`}>
              {monthEntries.map((e) => (
                <span key={e.date} className="flex min-w-0 flex-1 flex-col items-center gap-0.5"
                  title={`${e.date} 运势${e.score}分 心情${MOODS[e.mood - 1]}`}>
                  <span className="text-[10px] font-bold text-[var(--gold)]">{e.mood}</span>
                  <span className={`w-full rounded-t ${e.score >= 55 ? "bg-[#4d8a72]" : e.score < 45 ? "bg-[var(--vermillion)]/70" : "bg-[var(--surface-2)] ring-1 ring-[var(--border)]"}`}
                    style={{ height: `${Math.max(8, e.score * 0.7)}px` }} />
                  <span className="text-[9px] text-[var(--dim)]">{e.date.slice(8)}日</span>
                </span>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-[var(--dim)]">柱=流日运势分（绿顺/红紧），柱顶数字=心情档位（1低落–5很好）</p>
            {review && (
              <p className="mt-2 rounded-lg bg-[var(--surface-2)] px-3 py-2 text-[13px] leading-6" aria-live="polite">
                {corrText}
                {review.hiAvg !== null && review.loAvg !== null && (
                  <> 运势顺的日子（≥55分，{review.hiN}天）平均心情 {review.hiAvg}，偏紧的日子（&lt;45分，{review.loN}天）平均心情 {review.loAvg}。</>
                )}
              </p>
            )}
          </>
        )}
      </div>

      {entries.length > 0 && (
        <ul className="mt-3 space-y-2" aria-label="最近日记">
          {entries.slice(0, 10).map((e) => (
            <li key={e.date} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-bold">{e.date}</span>
                <span className="text-[var(--dim)]">流日{e.stemBranch} · 命宫落{e.palace}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${e.score >= 55 ? "bg-[#4d8a72] text-white" : e.score < 45 ? "bg-[var(--vermillion)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                  运势 {e.score} 分
                </span>
                <span className="rounded-full border border-[var(--gold)]/60 px-2 py-0.5 text-[11px] font-bold text-[var(--gold)]">
                  心情 {MOODS[e.mood - 1]}（{e.mood}/5）
                </span>
                <button type="button" aria-label={`删除${e.date}的日记`}
                  onClick={() => persist(entries.filter((x) => x.date !== e.date))}
                  className="ml-auto text-[12px] text-[var(--dim)] hover:text-[var(--vermillion)]">
                  删除
                </button>
              </p>
              {e.note && <p className="mt-1 text-sm leading-6">{e.note}</p>}
              <p className="mt-0.5 text-[12px] leading-5 text-[var(--dim)]">{e.hint}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ================= 3. 人生分叉模拟器（专业版） ================= */
const FORK_DOMAIN_OPTIONS = [
  { value: "career", label: "事业" }, { value: "wealth", label: "财运" },
  { value: "love", label: "感情家庭" }, { value: "health", label: "健康状态" },
  { value: "study", label: "学业名声" }, { value: "move", label: "迁移发展" },
  { value: "overall", label: "综合" },
] as const;
type ForkDomain = (typeof FORK_DOMAIN_OPTIONS)[number]["value"];

export function ForkPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean; onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const [matter, setMatter] = useState("");
  const [pathA, setPathA] = useState("");
  const [pathB, setPathB] = useState("");
  const [domainA, setDomainA] = useState<ForkDomain>("career");
  const [domainB, setDomainB] = useState<ForkDomain>("overall");
  const [horizon, setHorizon] = useState(10);
  const [result, setResult] = useState<ForkResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const run = async () => {
    if (!matter.trim()) { setFormError("先写下纠结的事项，如「要不要换城市发展」。"); return; }
    if (!pathA.trim() || !pathB.trim()) { setFormError("两条路径都要写，如 A「留在现公司晋升」B「跳槽去新城市」。"); return; }
    setFormError(""); setLoading(true);
    try {
      const r = await api.forkSimulator({
        ...birth, matter: matter.trim(), pathA: pathA.trim(), domainA,
        pathB: pathB.trim(), domainB, horizonYears: horizon,
      });
      setResult(r);
      onAnnotate("分叉推演涉及宫位", r.palaces, true);
    } catch {
      setFormError("分叉推演失败（可能是图谱首次加载较慢），请重试。");
    } finally { setLoading(false); }
  };
  const pathCard = (p: ForkResult["pathA"], tag: string) => (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
      <p className="text-sm font-bold">
        <span className="mr-1.5 rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[#131a2c]">{tag}</span>
        {p.name}
      </p>
      <p className="mt-1 text-[12px] text-[var(--dim)]">侧重{p.domain}（{p.targets.join("、")}）</p>
      <p className="mt-2"><ScoreBar value={p.avg} label={`${tag}均分`} danger={p.avg < 42} /></p>
      <ul className="mt-2 space-y-0.5 text-[13px] leading-5 text-[var(--dim)]">
        <li>高峰 {p.peakYear} 年（{p.peakScore} 分）· 风险 {p.riskYear} 年（{p.riskScore} 分）</li>
        <li>前3年均分 {p.earlyAvg} → 其后 {p.lateAvg}{p.lateAvg > p.earlyAvg ? "，后劲更足" : p.lateAvg < p.earlyAvg ? "，先甜后淡" : "，节奏平稳"}</li>
      </ul>
    </div>
  );
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-ziwei-serif text-base font-bold">人生分叉模拟器</h3>
        <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[#131a2c]">
          专业版 · 大限流年双路径推演
        </span>
      </div>
      <p className="mt-1 text-[13px] leading-5 text-[var(--dim)]">
        重大选择两条路径，在同一套大限流年运限下按各自侧重领域逐年推演对比：看时机分布、高峰与风险年份。给决策参考，不替你做决定。
      </p>
      <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
        <label className="block text-[12px] text-[var(--dim)]">
          纠结的事项
          <input {...FIELDS.forkSimulator.matter} value={matter} onChange={(e) => setMatter(e.target.value)}
            placeholder="如：要不要换城市发展" aria-label="纠结的事项" className={`${inputCls} mt-1`} />
        </label>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {([
            { tag: "路径A", value: pathA, set: setPathA, domain: domainA, setDomain: setDomainA, ph: "如：留在现公司晋升" },
            { tag: "路径B", value: pathB, set: setPathB, domain: domainB, setDomain: setDomainB, ph: "如：跳槽去新城市" },
          ]).map((f) => (
            <div key={f.tag}>
              <label className="block text-[12px] text-[var(--dim)]">
                {f.tag}
                <input {...(f.tag === "路径A" ? FIELDS.forkSimulator.pathA : FIELDS.forkSimulator.pathB)}
                  value={f.value} onChange={(e) => f.set(e.target.value)}
                  placeholder={f.ph} aria-label={f.tag} className={`${inputCls} mt-1`} />
              </label>
              <label className="mt-1.5 block text-[12px] text-[var(--dim)]">
                {f.tag}侧重领域
                <select value={f.domain} aria-label={`${f.tag}侧重领域`}
                  onChange={(e) => f.setDomain(e.target.value as ForkDomain)}
                  className={`${inputCls} mt-1`}>
                  {FORK_DOMAIN_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </label>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-[var(--dim)]">推演年限</span>
          {[5, 10, 15].map((y) => (
            <button key={y} type="button" onClick={() => setHorizon(y)} aria-pressed={horizon === y}
              aria-label={`推演未来${y}年`}
              className={`rounded-full border px-3 py-1.5 text-[13px] ${horizon === y
                ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[#131a2c]"
                : "border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)]"}`}>
              {y}年
            </button>
          ))}
          <button type="button" className={`${goldBtn} ml-auto`} disabled={loading} onClick={() => void run()}>
            {loading ? "推演中…" : "开始双路径推演"}
          </button>
        </div>
        {formError && <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">{formError}</p>}
      </div>
      {result && (
        <div className="mt-3">
          <p className="rounded-lg border border-[var(--gold)]/60 bg-[var(--surface-2)] px-3.5 py-2.5 text-sm leading-6">
            <span className="font-bold text-[var(--gold)]">推演结论</span>　{result.verdict}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {pathCard(result.pathA, "路径A")}
            {pathCard(result.pathB, "路径B")}
          </div>
          <div className="mt-3">
            <p className="text-sm font-bold">逐年对比
              <span className="ml-2 text-[11px] font-normal text-[var(--dim)]">
                金=A「{result.pathA.name}」绿=B「{result.pathB.name}」，点年份在盘面标注
              </span>
            </p>
            <div className="mt-2 flex items-end gap-1" role="group" aria-label="逐年双路径分数对比">
              {result.years.map((y) => (
                <button key={y.year} type="button"
                  onClick={() => onAnnotate(`${y.year}年流年命宫落${y.yearlyMing}`, [y.yearlyMing, y.decadePalace].filter(Boolean))}
                  aria-label={`${y.year}年，路径A ${y.scoreA}分，路径B ${y.scoreB}分，${y.lead === "持平" ? "持平" : `路径${y.lead}占优`}`}
                  className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
                  <span className="flex w-full items-end justify-center gap-px">
                    <span className="w-[42%] rounded-t bg-[var(--gold)]" style={{ height: `${Math.max(6, y.scoreA * 0.75)}px` }} />
                    <span className="w-[42%] rounded-t bg-[#4d8a72]" style={{ height: `${Math.max(6, y.scoreB * 0.75)}px` }} />
                  </span>
                  <span className="text-[9px] leading-3 text-[var(--dim)]">{String(y.year).slice(2)}年</span>
                </button>
              ))}
            </div>
            <ul className="mt-2 space-y-1.5">
              {result.years.map((y) => (
                <li key={y.year}>
                  <details className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
                    <summary className="cursor-pointer text-[13px]">
                      <span className="font-bold">{y.year}年</span>
                      <span className="text-[var(--dim)]"> {y.stemBranch} · {y.age}岁 · {y.decadePalace}大限</span>
                      <span className="ml-2 font-bold text-[var(--gold)]">A {y.scoreA}</span>
                      <span className="ml-1.5 font-bold text-[#7fbfa5]">B {y.scoreB}</span>
                      <span className="ml-2 text-[var(--dim)]">{y.lead === "持平" ? "持平" : `路径${y.lead}占优`}</span>
                    </summary>
                    <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">
                      A：{y.linesA.join("；") || "无四化直入侧重宫位"}<br />
                      B：{y.linesB.join("；") || "无四化直入侧重宫位"}
                    </p>
                  </details>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-3"><DualSummary reasoning={result.reasoning} /></div>
          <PushRow pending={pending} onPush={onPushReasoning}
            askText={`人生分叉推演：${result.matter}`} reasoning={result.reasoning} />
          <CitationsFold citations={result.reasoning.citations} />
        </div>
      )}
    </div>
  );
}

/* ================= 4. 流年放映厅（专业版） ================= */
const theaterCache = new Map<string, TheaterResult>();
const TAG_STYLE: Record<string, string> = {
  "进取年": "bg-[#4d8a72] text-white",
  "蓄力年": "bg-[var(--vermillion)] text-white",
  "大限交接": "bg-[var(--gold)] text-[#131a2c]",
  "化忌入命": "bg-[var(--vermillion)] text-white",
  "化禄入关键宫": "bg-[#4d8a72] text-white",
};

export function TheaterPanel({ birth, pending, onAnnotate, onPushReasoning }: {
  birth: BirthInput; pending: boolean; onAnnotate: AnnotateFn;
  onPushReasoning: (askText: string, reasoning: Reasoning) => void;
}) {
  const thisYear = new Date().getFullYear();
  const [startYear, setStartYear] = useState(thisYear);
  const { result, loading, error, retry } = usePanel(
    theaterCache, `${birthKey(birth)}|${startYear}`,
    () => api.yearlyTheater({ ...birth, startYear, spanYears: 10 }),
    "流年放映厅推演失败（可能是图谱首次加载较慢），请重试。");
  return (
    <PanelShell title="流年放映厅" badge="专业版 · 未来10年逐年推演 · 关键年标注"
      intro="逐年流年卡片序列：干支、大限、流年命宫、四化落宫与综合参考分；进取年、蓄力年、大限交接、化忌入命自动标注。点卡片在盘面标注该年宫位。"
      loading={loading} error={error} onRetry={retry}>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={ghostBtn} disabled={startYear <= thisYear}
          onClick={() => setStartYear((y) => Math.max(thisYear, y - 10))}
          aria-label="看前一个十年">← 前10年</button>
        <span className="text-sm font-bold" aria-live="polite">{startYear}–{startYear + 9} 年</span>
        <button type="button" className={ghostBtn}
          onClick={() => setStartYear((y) => y + 10)}
          aria-label="看后一个十年">后10年 →</button>
        {result && result.keyYears.length > 0 && (
          <span className="text-[12px] text-[var(--dim)]">
            关键年：{result.keyYears.map((k) => `${k.year}（${k.tags.join("/")}）`).join("、")}
          </span>
        )}
      </div>
      {result && (
        <div className="mt-3">
          <DualSummary reasoning={result.reasoning} />
          <ol className="mt-3 space-y-2" aria-label="逐年流年卡片">
            {result.cards.map((c) => (
              <li key={c.year}>
                <article className={`rounded-xl border px-3.5 py-3 ${c.isCurrent
                  ? "border-[var(--gold)] bg-[var(--surface-2)]"
                  : "border-[var(--border)] bg-[var(--bg)]"}`}>
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-ziwei-serif text-base font-bold">
                      {c.year} {c.stemBranch}年
                    </span>
                    <span className="text-[12px] text-[var(--dim)]">
                      {c.age}岁 · {c.decadePalace}大限（{c.decadeRange[0]}–{c.decadeRange[1]}岁）· 流年命宫落{c.yearlyMing}
                    </span>
                    {c.isCurrent && (
                      <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[#131a2c]">今年</span>
                    )}
                    {c.tags.map((t) => (
                      <span key={t} className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${TAG_STYLE[t] ?? "bg-[var(--surface-2)] text-[var(--dim)]"}`}>{t}</span>
                    ))}
                    <button type="button" className={`${ghostBtn} ml-auto`}
                      onClick={() => onAnnotate(
                        `${c.year}年流年命宫落${c.yearlyMing}`,
                        [c.yearlyMing, ...c.mutagen.map((m) => m.palace)].filter(Boolean))}
                      aria-label={`在盘面标注${c.year}年流年宫位`}>
                      盘面标注
                    </button>
                  </p>
                  <p className="mt-1.5"><ScoreBar value={c.score} label={`${c.year}年综合参考分`} danger={c.score < 42} /></p>
                  <p className="mt-1.5 text-sm leading-6">{c.headline}</p>
                  <p className="mt-1 flex flex-wrap gap-1.5">
                    {c.mutagen.map((m) => (
                      <span key={`${m.star}${m.mutagen}`}
                        className={`rounded-full border px-2 py-0.5 text-[11px] ${m.mutagen === "忌"
                          ? "border-[var(--vermillion)] text-[var(--vermillion)]"
                          : "border-[var(--gold)]/60 text-[var(--gold)]"}`}>
                        {m.star}化{m.mutagen}入{m.palace}
                      </span>
                    ))}
                  </p>
                  {c.lines.length > 0 && (
                    <details className="mt-1.5">
                      <summary className="cursor-pointer text-[12px] font-bold text-[var(--gold)]">评分依据</summary>
                      <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">{c.lines.join("；")}</p>
                    </details>
                  )}
                </article>
              </li>
            ))}
          </ol>
          <PushRow pending={pending} onPush={onPushReasoning}
            askText={`流年放映厅 ${startYear}–${startYear + 9}年`} reasoning={result.reasoning} />
          <CitationsFold citations={result.reasoning.citations} />
        </div>
      )}
    </PanelShell>
  );
}
