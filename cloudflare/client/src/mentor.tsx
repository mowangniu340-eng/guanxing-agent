// 师承模式独立教学空间（入口三模式之一：单人排盘 / 双人合盘 / 师承模式）。
// 进入即案例：案例库（名人命盘 + 课堂命例 + 格局案例，图谱原文带来源）
// → 课程体系（基础八集/进阶四讲/专题六讲）→ 命盘实例对照（案例看点 vs 实例盘）→ 测验与进度。
// 实例盘默认用当前命盘（单人/合盘甲方），未排盘时用示例盘并明确标注，
// 也可在空间内输入生日换成自己的盘（只计算不保存）。学习进度按账号
// 隔离保存（storage 的 mentor 类），游客只放内存不保存。
import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
function SafeAreaTopScrim({ backgroundColor }: { backgroundColor?: string }) { return <div aria-hidden style={{ position: "fixed", inset: "0 0 auto 0", height: "env(safe-area-inset-top)", background: backgroundColor, zIndex: 50, pointerEvents: "none" }} />; }
import { api, type ApiResponse } from "./api";
import type { BirthInput } from "./phase8";
import {
LESSONS, LESSON_TIERS, MentorPanel, emptyMentorProgress, loadMentorProgress, saveMentorProgress,
type LessonId, type MentorProgress,
} from "./phase9";
import { downloadQuoteCard } from "./lecture-hall";
import { ChartTheater } from "./mentor-extras";
import { ThemeSwitcher } from "./theme";
import { DepthSky } from "./depth-sky";
import { AgentAvatar } from "./avatar";

const FIELDS: any = new Proxy({}, { get: () => new Proxy({}, { get: () => new Proxy({}, { get: () => ({}) }) }) });
type Chart = ApiResponse<typeof api, "castChart">["chart"];
type Library = ApiResponse<typeof api, "mentorLibrary">;
type MentorCase = Library["cases"][number];
type Tab = "cases" | "course" | "instance" | "theater" | "progress";
type KindFilter = "all" | MentorCase["kind"];

const EXAMPLE_BIRTH: Required<BirthInput> =
  { date: "1985-07-04", time: "20:10", gender: "male", city: "上海" };
const KIND_LABEL: Record<MentorCase["kind"], string> = {
  famous: "名人盘", classroom: "课堂命例", pattern: "格局案例",
};
const GRID_BRANCHES = ["巳", "午", "未", "申", "辰", "酉", "卯", "戌", "寅", "丑", "子", "亥"];
const PALACE_THEME: Record<string, string> = {
  "命宫": "自身状态", "兄弟宫": "手足合伙", "夫妻宫": "感情婚姻", "子女宫": "子女缘分",
  "财帛宫": "财运", "疾厄宫": "健康体质", "迁移宫": "外出发展", "仆役宫": "人际团队",
  "官禄宫": "事业", "田宅宫": "家宅资产", "福德宫": "精神享受", "父母宫": "长辈文书",
};
const goldBtn = "rounded-lg bg-[var(--gold)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60";
const ghostBtn = "rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50";
const inputCls = "w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--gold)]";

let libraryCache: Library | null = null;

const isLessonId = (v: string): v is LessonId =>
  LESSONS.some((l) => l.id === v);

/** 案例看点在实例盘上的对应位置（确定性对照，不编造案例盘面） */
function focusOnChart(chart: Chart, focus: string): string {
  const palace = chart.palaces.find((p) => p.name === focus);
  if (palace) {
    const stars = palace.majorStars.map((s) => s.name).join("、") || "无主星";
    return `实例盘${focus}（${PALACE_THEME[focus] ?? ""}）主星：${stars}`;
  }
  const starPalace = chart.palaces.find((p) =>
    [...p.majorStars, ...p.minorStars].some((s) => s.name === focus));
  if (starPalace) {
    const star = [...starPalace.majorStars, ...starPalace.minorStars]
      .find((s) => s.name === focus);
    return `实例盘${focus}在${starPalace.name}${star?.mutagen ? `，${star.mutagen}` : ""}${star?.brightness ? `（${star.brightness}）` : ""}`;
  }
  if (chart.patterns.some((p) => p.name === focus))
    return `实例盘命中格局「${focus}」，可对照成格条件逐项核对`;
  const sihua = chart.sihua.find((s) => s.mutagen === focus);
  if (sihua) return `实例盘生年${sihua.star}${sihua.mutagen}入${sihua.palace}`;
  if (focus === "三方四正") {
    const ming = chart.palaces.find((p) => p.name === "命宫");
    return `实例盘命宫在${ming?.stemBranch ?? ""}，三方四正为命宫+财帛宫+官禄宫+迁移宫`;
  }
  if (focus === "大限" || focus === "流年")
    return `实例盘${chart.fiveElementsClass}，${focus}叠加看课程第六集的运限层次`;
  return `实例盘未直接命中「${focus}」，对照时留意它缺席意味着什么`;
}

export function MentorSpace({ initialBirth, initialChart, instanceLabel, exitLabel,
  guest, guestTrialUsed, onExit, onLogin, animOn = true }: {
  /** 当前命盘出生信息（单人/合盘甲方）；未排盘为 null，空间内用示例盘 */
  initialBirth: BirthInput | null;
  initialChart: Chart | null;
  instanceLabel: string;
  exitLabel: string;
  guest: boolean;
  guestTrialUsed: boolean;
  onExit: () => void;
  onLogin?: () => void;
  /** 动画总开关（纵深星空视差/漂移），与主界面共用 */
  animOn?: boolean;
}) {
  const [tab, setTab] = useState<Tab>("cases");
  const [library, setLibrary] = useState<Library | null>(libraryCache);
  const [libraryError, setLibraryError] = useState("");
  const [libraryKey, setLibraryKey] = useState(0);
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [keyword, setKeyword] = useState("");
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [progress, setProgress] = useState<MentorProgress>(() => loadMentorProgress());
  const [lessonId, setLessonId] = useState<LessonId>(() => {
    const p = loadMentorProgress();
    if (isLessonId(p.lastLesson)) return p.lastLesson;
    const next = LESSONS.find((l) => !p.done.includes(l.id));
    return next?.id ?? "l1";
  });
  const [instanceBirth, setInstanceBirth] = useState<BirthInput>(initialBirth ?? EXAMPLE_BIRTH);
  const [instanceChart, setInstanceChart] = useState<Chart | null>(initialChart);
  const [instanceName, setInstanceName] = useState(
    initialBirth ? instanceLabel : "示例盘（1985-07-04 上海 男）");
  const [chartError, setChartError] = useState("");
  const [highlight, setHighlight] = useState<{ heading: string; palaces: string[] } | null>(null);
  const [showBirthForm, setShowBirthForm] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);
  const [showCount, setShowCount] = useState(24);
  const [askThread, setAskThread] = useState<AskTurn[]>([]);
  const [askOpen, setAskOpen] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  const persistProgress = (patch: Partial<MentorProgress>) => {
    const next = { ...loadMentorProgress(), ...patch };
    setProgress(next);
    saveMentorProgress(next);
  };

  useEffect(() => {
    if (libraryCache) { setLibrary(libraryCache); return; }
    let alive = true;
    setLibraryError("");
    api.mentorLibrary({})
      .then((r) => { libraryCache = r; if (alive) setLibrary(r); })
      .catch(() => { if (alive) setLibraryError("案例库加载失败（可能是图谱首次加载较慢），请重试。"); });
    return () => { alive = false; };
  }, [libraryKey]);

  useEffect(() => {
    if (instanceChart) return;
    let alive = true;
    api.castChart(instanceBirth)
      .then((r) => { if (alive) setInstanceChart(r.chart); })
      .catch(() => { if (alive) setChartError("实例盘排盘失败，请重试或换一张盘。"); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goTab = (next: Tab) => {
    setTab(next);
    requestAnimationFrame(() =>
      topRef.current?.scrollIntoView({ behavior: "auto", block: "start" }));
  };
  const openCase = (c: MentorCase) => {
    setSelectedCaseId(c.id);
    const cur = loadMentorProgress();
    if (!cur.viewedCases.includes(c.id))
      persistProgress({ viewedCases: [...cur.viewedCases, c.id] });
    goTab("cases");
  };
  const openLesson = (id: string) => {
    if (!isLessonId(id)) return;
    setLessonId(id);
    persistProgress({ lastLesson: id });
    goTab("course");
  };
  const annotate = (heading: string, palaces: string[]) => {
    setHighlight({ heading, palaces });
    goTab("instance");
  };

  const selectedCase = library?.cases.find((c) => c.id === selectedCaseId) ?? null;
  const filteredCases = useMemo(() => {
    if (!library) return [];
    const kw = keyword.trim();
    return library.cases.filter((c) =>
      (kindFilter === "all" || c.kind === kindFilter)
      && (!kw || c.title.includes(kw) || c.desc.includes(kw)
        || c.focus.some((f) => f.includes(kw))));
  }, [library, kindFilter, keyword]);
  const nextLesson = LESSONS.find((l) => !progress.done.includes(l.id)) ?? null;
  const donePct = Math.round((progress.done.length / LESSONS.length) * 100);
  const quizTotal = Object.values(progress.quiz).reduce((s, v) => s + v, 0);
  const noteEntries = LESSONS.filter((l) => progress.notes[l.id]?.trim());
  const wrongPending = progress.wrong.filter((w) => !w.mastered);
  const wrongMastered = progress.wrong.filter((w) => w.mastered);

  const useBirth = async (birth: BirthInput, name: string) => {
    setChartError("");
    try {
      const r = await api.castChart(birth);
      setInstanceBirth(birth);
      setInstanceChart(r.chart);
      setInstanceName(name);
      setHighlight(null);
      setShowBirthForm(false);
    } catch {
      setChartError("排盘失败，请检查出生日期时间后重试。");
    }
  };

  // 问老师无处不在：悬浮按钮常驻师承空间，抽屉自动带当前页签上下文
  // （课程页带本讲，案例/实例页带所选案例，其余带最近一讲）。
  const askCase = (tab === "cases" || tab === "instance") ? selectedCase : null;
  const askLessonLabel = `${LESSONS.find((l) => l.id === lessonId)?.episode ?? ""}·${LESSONS.find((l) => l.id === lessonId)?.title ?? ""}`;
  const askContextLabel = askCase
    ? `${askLessonLabel} · 案例「${askCase.title}」` : askLessonLabel;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <DepthSky animOn={animOn} />
      <div ref={topRef} />
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 lg:px-8">
          <button type="button" onClick={onExit}
            aria-label={`${exitLabel}，离开师承模式教学空间`}
            className="btn-ghost shrink-0 px-1 py-1.5 text-sm font-bold">
            ← {exitLabel}
          </button>
          <p className="min-w-0 flex-1 truncate">
            <span className="seal mr-2.5 align-middle text-[11px]" style={{ width: 26, height: 26 }}>师承</span><span className="font-ziwei-serif align-middle text-[17px] font-black tracking-[0.14em]">师承模式</span>
            <span className="ml-2 hidden text-[12px] text-[var(--dim)] sm:inline">
              倪师课堂 · 案例库 / 课堂笔记原文 / 实例对照 / 笔记错题本 · 不懂随时问老师
            </span>
          </p>
          <span className="shrink-0 rounded-full border border-[var(--gold)]/50 px-2.5 py-1 text-[11px] font-bold text-[var(--gold)]"
            aria-label={`学习进度，已完成 ${progress.done.length} 讲，共 ${LESSONS.length} 讲`}>
            {progress.done.length}/{LESSONS.length} 讲
          </span>
          <ThemeSwitcher compact />
        </div>
        <nav className="mx-auto flex w-full max-w-6xl gap-6 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:px-8"
          aria-label="师承模式教学空间页签">
          {([
            ["cases", `案例库${library ? ` · ${library.counts.total}` : ""}`],
            ["course", "课程体系"],
            ["instance", "实例对照"],
            ["theater", "命盘剧场"],
            ["progress", "测验与进度"],
          ] as [Tab, string][]).map(([t, label]) => (
            <button key={t} type="button" onClick={() => goTab(t)} aria-pressed={tab === t}
              aria-label={`${label}${tab === t ? "，当前页签" : ""}`}
              className={`relative shrink-0 whitespace-nowrap pb-2.5 font-ziwei-serif text-[15px] font-bold tracking-[0.1em] transition-colors ${tab === t
                ? "text-[var(--gold-bright)] after:absolute after:inset-x-0 after:-bottom-px after:h-[2px] after:bg-[var(--gold)]"
                : "text-[var(--dim)] hover:text-[var(--text)]"}`}>
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-28 pt-6 lg:px-8">
        {guest && (
          <div role="status" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[13px] leading-5 text-[var(--dim)]">
            <p className="min-w-0 flex-1">
              游客可自由浏览案例库与实例对照；课程实例解读计入游客的一次完整解读，
              {guestTrialUsed ? "本次体验已用完，注册或登录后继续上课并保存进度。" : "学习进度只放本机内存、不保存。"}
            </p>
            {onLogin && (
              <button type="button" onClick={onLogin}
                className="shrink-0 rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-sm font-bold text-[var(--on-accent)]">
                登录 / 注册
              </button>
            )}
          </div>
        )}

        {tab === "cases" && (
          <section aria-label="师承案例库">
            <div className="rounded-2xl border border-[var(--gold)]/50 bg-[var(--surface)] px-4 py-4">
              <h1 className="font-ziwei-serif text-xl font-black leading-snug">
                进师承，先看案例
              </h1>
              <p className="mt-1.5 text-sm leading-6 text-[var(--dim)]">
                名人命盘、课堂命例、格局案例全部来自知识图谱原文并标注来源；点开任一案例看局面—推理—结论拆解与失效条件，
                再拿{instanceName}逐项对照，最后去关联课程把方法学透。
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-[12px] text-[var(--dim)]" aria-live="polite">
                  {library
                    ? `名人盘 ${library.counts.famous} · 课堂命例 ${library.counts.classroom} · 格局案例 ${library.counts.pattern}`
                    : "正在加载案例库…"}
                </span>
                <span className="flex-1" />
                {nextLesson ? (
                  <button type="button" className={goldBtn} onClick={() => openLesson(nextLesson.id)}
                    aria-label={`继续学习，${nextLesson.episode} ${nextLesson.title}`}>
                    继续学习：{nextLesson.episode}·{nextLesson.title}
                  </button>
                ) : (
                  <span className="rounded-full bg-[var(--ke)] px-3 py-1.5 text-sm font-bold text-white">
                    全部课程已完成
                  </span>
                )}
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-2)]"
                role="progressbar" aria-valuenow={donePct} aria-valuemin={0} aria-valuemax={100}
                aria-label={`课程完成进度 ${donePct}%`}>
                <div className="h-full rounded-full bg-[var(--gold)] transition-all" style={{ width: `${donePct}%` }} />
              </div>
            </div>

            {selectedCase ? (
              <CaseDetail c={selectedCase} chart={instanceChart} instanceName={instanceName}
                onBack={() => setSelectedCaseId(null)}
                onCompare={() => goTab("instance")}
                onAsk={() => { if (isLessonId(selectedCase.lessonId)) { setLessonId(selectedCase.lessonId); persistProgress({ lastLesson: selectedCase.lessonId }); } setAskOpen(true); }}
                onLesson={() => openLesson(selectedCase.lessonId)} />
            ) : (
              <>
                <div className="mt-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="按案例类型筛选">
                  {([
                    ["all", "全部案例"], ["famous", "名人盘"],
                    ["classroom", "课堂命例"], ["pattern", "格局案例"],
                  ] as [KindFilter, string][]).map(([k, label]) => (
                    <button key={k} type="button" onClick={() => { setKindFilter(k); setShowCount(24); }} aria-pressed={kindFilter === k}
                      aria-label={`筛选${label}`}
                      className={`rounded-full border px-3.5 py-1.5 text-sm ${kindFilter === k
                        ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                        : "border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
                      {label}
                    </button>
                  ))}
                  <label className="ml-auto min-w-40 flex-1 sm:max-w-60">
                    <span className="sr-only">搜索案例（星曜、宫位、格局或关键词）</span>
                    <input value={keyword} onChange={(e) => { setKeyword(e.target.value); setShowCount(24); }}
                      placeholder="搜星曜 / 宫位 / 格局，如 七杀"
                      aria-label="搜索案例，星曜、宫位、格局或关键词"
                      className={inputCls} />
                  </label>
                </div>
                {libraryError && (
                  <p role="alert" className="mt-4 text-sm text-[var(--vermillion)]">
                    {libraryError}
                    <button type="button" className="ml-2 font-bold text-[var(--gold)]"
                      onClick={() => setLibraryKey((k) => k + 1)}>重试</button>
                  </p>
                )}
                {!library && !libraryError && (
                  <p className="mt-6 text-sm text-[var(--dim)]" aria-live="polite">正在查图谱案例库…</p>
                )}
                {library && filteredCases.length === 0 && (
                  <p className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-5 text-sm leading-6 text-[var(--dim)]">
                    没有匹配「{keyword}」的案例。换个星曜、宫位或格局名试试，如「紫微」「夫妻宫」「杀破狼」。
                  </p>
                )}
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredCases.slice(0, showCount).map((c) => (
                    <button key={c.id} type="button" onClick={() => openCase(c)}
                      aria-label={`打开案例 ${c.title}，${KIND_LABEL[c.kind]}${progress.viewedCases.includes(c.id) ? "，已看过" : ""}`}
                      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-left hover:border-[var(--gold)]">
                      <p className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${c.kind === "famous"
                          ? "bg-[var(--gold)] text-[var(--on-accent)]"
                          : c.kind === "classroom"
                            ? "bg-[var(--ke)] text-white"
                            : "bg-[var(--surface-2)] text-[var(--gold)] ring-1 ring-[var(--gold)]/50"}`}>
                          {KIND_LABEL[c.kind]}
                        </span>
                        {progress.viewedCases.includes(c.id) && (
                          <span className="text-[11px] font-bold text-[var(--ke-bright)]">✓ 已看</span>
                        )}
                        <span className="ml-auto text-[11px] text-[var(--dim)]">{c.lessonLabel}</span>
                      </p>
                      <p className="mt-2 font-ziwei-serif text-base font-bold leading-snug">{c.title}</p>
                      <p className="mt-1 line-clamp-3 text-[13px] leading-5 text-[var(--dim)]">{c.desc}</p>
                      {c.focus.length > 0 && (
                        <p className="mt-2 flex flex-wrap gap-1">
                          {c.focus.slice(0, 5).map((f) => (
                            <span key={f} className="rounded-full border border-[var(--gold)]/50 px-2 py-px text-[11px] text-[var(--gold)]">
                              {f}
                            </span>
                          ))}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
                {filteredCases.length > showCount && (
                  <p className="mt-4 text-center">
                    <button type="button" className={ghostBtn}
                      onClick={() => setShowCount((n) => n + 24)}
                      aria-label={`显示更多案例，已显示 ${Math.min(showCount, filteredCases.length)} 个，共 ${filteredCases.length} 个`}>
                      显示更多案例（已显示 {Math.min(showCount, filteredCases.length)}/{filteredCases.length}）
                    </button>
                  </p>
                )}
                {library && (
                  <p className="mt-4 text-[11px] leading-4 text-[var(--dim)]">
                    案例来源：名人命盘与格局条目来自图谱上游资料（MIT），课堂命例为课堂笔记中讲具体命盘且带推理的条目（CC-BY-4.0 署名，过滤画面描述与元话语）；
                    倪师原话（CC-BY-NC-SA）已隔离不展示。名人盘图谱只有条目简述、无出生数据，看点只提取原文提到的星曜宫位，不补造盘面。
                  </p>
                )}
              </>
            )}
          </section>
        )}

        {tab === "course" && (
          <section aria-label="师承课程体系，基础进阶专题三层">
            <h2 className="font-ziwei-serif text-lg font-black">课程体系 · 基础 → 进阶 → 专题</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--dim)]">
              不止八集：基础八集打基本功，进阶四讲深挖飞星、四化、格局、运限，专题六讲按合盘、应期、健康、财运、事业、感情实战。
              每讲进沉浸式讲堂：命盘在左、讲解卡在右，讲到哪一宫盘面就高亮哪一宫，四化飞箭头跟着走；可开语音讲堂听老师逐句讲（字幕同步、盘面同步定位、可连播下一节），每节先看金句与要点、展开全文细读，节末「你来断」点盘作答，金句可收藏成卡，整讲还有一图流知识地图星图复习；其后案例推演、实例盘练习与新手错误对照；想看运限怎么演，去「命盘剧场」逐年推进大限流年、关键年做选择看应验；不懂随时点右下角「问老师」追问（自动带本讲上下文，答疑检索知识图谱依据），笔记与错题本随学随记。
              当前实例盘：{instanceName}（可在「实例对照」换成自己的盘）。
            </p>
            <p className="mt-2">
              <button type="button" className={ghostBtn} onClick={() => setAskOpen(true)}
                aria-label="问老师本讲不懂的问题，打开答疑抽屉">
                本讲没听懂？问老师
              </button>
            </p>
            {LESSON_TIERS.map(({ tier, label, hint }) => (
              <div key={tier} className="mt-5">
                <h3 className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-ziwei-serif text-base font-black text-[var(--gold)]">{label}</span>
                  <span className="text-[12px] text-[var(--dim)]">{hint}</span>
                  <span className="ml-auto text-[12px] text-[var(--dim)]">
                    已完成 {LESSONS.filter((l) => l.tier === tier && progress.done.includes(l.id)).length}
                    /{LESSONS.filter((l) => l.tier === tier).length} 讲
                  </span>
                </h3>
                <ol className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label={`${label}课程列表`}>
                  {LESSONS.filter((l) => l.tier === tier).map((l) => {
                    const done = progress.done.includes(l.id);
                    const active = lessonId === l.id;
                    const num = LESSONS.findIndex((x) => x.id === l.id) + 1;
                    return (
                      <li key={l.id}>
                        <button type="button" onClick={() => openLesson(l.id)} aria-pressed={active}
                          aria-label={`${label}，${l.episode} ${l.title}${done ? "，已完成" : ""}${progress.quiz[l.id] !== undefined ? `，测验最佳 ${progress.quiz[l.id]} 分` : ""}`}
                          className={`w-full rounded-2xl border px-3.5 py-3 text-left ${active
                            ? "border-[var(--gold)] bg-[var(--surface-2)]"
                            : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--gold)]"}`}>
                          <p className="flex items-center gap-2">
                            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-black ${done
                              ? "bg-[var(--ke)] text-white"
                              : active ? "bg-[var(--gold)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                              {done ? "✓" : num}
                            </span>
                            <span className="text-[12px] font-bold text-[var(--gold)]">{l.episode}</span>
                            {progress.quiz[l.id] !== undefined && (
                              <span className="ml-auto text-[11px] text-[var(--dim)]">测验最佳 {progress.quiz[l.id]}</span>
                            )}
                          </p>
                          <p className="mt-1.5 font-ziwei-serif text-[15px] font-bold leading-snug">{l.title}</p>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
            <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
              <MentorPanel birth={instanceBirth} chart={instanceChart} instanceName={instanceName} lessonId={lessonId} hidePicker
                onLessonChange={(id) => { setLessonId(id); persistProgress({ lastLesson: id }); }}
                onAnnotate={annotate}
                onProgressChange={setProgress} />
            </div>
          </section>
        )}

        {tab === "instance" && (
          <section aria-label="命盘实例对照">
            <h2 className="font-ziwei-serif text-lg font-black">命盘实例对照</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--dim)]">
              当前实例盘：<b className="text-[var(--text)]">{instanceName}</b>
              {instanceChart && <> · {instanceChart.lunarDate} · {instanceChart.fiveElementsClass}</>}
              。案例看点逐项落到这张盘上对照；换盘只做计算，不保存出生信息。
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {initialBirth && (
                <button type="button" className={ghostBtn}
                  onClick={() => void useBirth(initialBirth, instanceLabel)}
                  aria-label={`用${instanceLabel}作实例盘`}>
                  用{instanceLabel}
                </button>
              )}
              <button type="button" className={ghostBtn}
                onClick={() => void useBirth(EXAMPLE_BIRTH, "示例盘（1985-07-04 上海 男）")}
                aria-label="用示例盘作实例盘">
                用示例盘
              </button>
              <button type="button" className={ghostBtn} aria-expanded={showBirthForm}
                onClick={() => setShowBirthForm((v) => !v)}
                aria-label="输入生日，换成自己的命盘作实例">
                输入生日换我的盘
              </button>
              <button type="button" className={ghostBtn} onClick={() => goTab("cases")}
                aria-label="去案例库选一个案例对照">
                去案例库选案例
              </button>
              <button type="button" className={ghostBtn} onClick={() => setAskOpen(true)}
                aria-label="问老师实例对照不懂的问题，打开答疑抽屉">
                对照看不懂？问老师
              </button>
            </div>
            {showBirthForm && (
              <InstanceBirthForm onSubmit={(b) => void useBirth(b, "我的命盘（空间内输入）")} />
            )}
            {chartError && <p role="alert" className="mt-3 text-sm text-[var(--vermillion)]">{chartError}</p>}
            {!instanceChart && !chartError && (
              <p className="mt-4 text-sm text-[var(--dim)]" aria-live="polite">正在排实例盘…</p>
            )}
            {instanceChart && (
              <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                    十二宫实例盘
                    {highlight && (
                      <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">
                        已标注：{highlight.heading}
                      </span>
                    )}
                  </p>
                  <InstanceGrid chart={instanceChart} highlight={highlight?.palaces ?? []} />
                  <ul className="mt-3 space-y-1 text-sm leading-6">
                    <li>· 命宫主星：{instanceChart.palaces.find((p) => p.name === "命宫")?.majorStars.map((s) => s.name).join("、") || "无主星（借对宫）"}
                      ，身宫落{instanceChart.palaces.find((p) => p.isBodyPalace)?.name ?? "—"}，{instanceChart.fiveElementsClass}。</li>
                    <li>· 生年四化：{instanceChart.sihua.map((s) => `${s.star}${s.mutagen}入${s.palace}`).join("；")}。</li>
                    <li>· 命中格局：{instanceChart.patterns.length
                      ? instanceChart.patterns.map((p) => p.name).join("、")
                      : "未命中大格局（看四化落点与三方会照）"}。</li>
                  </ul>
                </div>
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
                  {selectedCase ? (
                    <>
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">
                          {KIND_LABEL[selectedCase.kind]}
                        </span>
                        <span className="font-ziwei-serif text-base font-bold">{selectedCase.title}</span>
                      </p>
                      <p className="mt-2 text-sm leading-6 text-[var(--dim)]">{selectedCase.desc}</p>
                      <p className="mt-3 text-sm font-bold">看点对照（案例 → 实例盘）</p>
                      {selectedCase.focus.length > 0 ? (
                        <ul className="mt-1.5 space-y-1.5">
                          {selectedCase.focus.map((f) => (
                            <li key={f} className="rounded-lg bg-[var(--bg)] px-3 py-2 text-sm leading-6">
                              <span className="mr-1.5 rounded-full border border-[var(--gold)]/60 px-2 py-px text-[11px] font-bold text-[var(--gold)]">{f}</span>
                              {focusOnChart(instanceChart, f)}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1.5 text-sm text-[var(--dim)]">此案例原文未提取到星曜宫位看点，先读原文再去关联课程。</p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" className={goldBtn}
                          onClick={() => openLesson(selectedCase.lessonId)}
                          aria-label={`学关联课程，${selectedCase.lessonLabel}`}>
                          学关联课程：{selectedCase.lessonLabel}
                        </button>
                        <button type="button" className={ghostBtn} onClick={() => goTab("cases")}
                          aria-label="换一个案例对照">
                          换个案例
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="font-ziwei-serif text-base font-bold">还没选案例</p>
                      <p className="mt-1.5 text-sm leading-6 text-[var(--dim)]">
                        去案例库点开任一名人盘、课堂命例或格局案例，这里会把案例的教学看点逐项落到实例盘上对照；
                        也可以先上课程体系，基础、进阶、专题每讲都有实例对照练习与测验。
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" className={goldBtn} onClick={() => goTab("cases")}
                          aria-label="去案例库选案例">去案例库</button>
                        <button type="button" className={ghostBtn} onClick={() => goTab("course")}
                          aria-label="去课程体系">去课程体系</button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {tab === "theater" && (
          <ChartTheater birth={instanceBirth} chart={instanceChart} instanceName={instanceName} />
        )}

        {tab === "progress" && (
          <section aria-label="测验与学习进度">
            <h2 className="font-ziwei-serif text-lg font-black">测验与进度</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--dim)]">
              {guest
                ? "游客进度只放本机内存，离开或刷新即清；注册登录后进度保存在自己的账号下。"
                : "进度保存在你的账号下，换设备登录也能继续。"}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4 text-center">
                <p className="font-ziwei-serif text-3xl font-black text-[var(--gold)]">{progress.done.length}/{LESSONS.length}</p>
                <p className="mt-1 text-[13px] text-[var(--dim)]">已完成讲数（{donePct}%）</p>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4 text-center">
                <p className="font-ziwei-serif text-3xl font-black text-[var(--gold)]">{quizTotal}</p>
                <p className="mt-1 text-[13px] text-[var(--dim)]">测验最佳成绩总分</p>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4 text-center">
                <p className="font-ziwei-serif text-3xl font-black text-[var(--gold)]">{progress.viewedCases.length}</p>
                <p className="mt-1 text-[13px] text-[var(--dim)]">看过的案例</p>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4 text-center">
                <p className="font-ziwei-serif text-3xl font-black text-[var(--gold)]">{noteEntries.length}</p>
                <p className="mt-1 text-[13px] text-[var(--dim)]">写了笔记的讲数</p>
              </div>
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4 text-center">
                <p className="font-ziwei-serif text-3xl font-black text-[var(--gold)]">{wrongPending.length}</p>
                <p className="mt-1 text-[13px] text-[var(--dim)]">错题待复习（已掌握 {wrongMastered.length}）</p>
              </div>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-2)]"
              role="progressbar" aria-valuenow={donePct} aria-valuemin={0} aria-valuemax={100}
              aria-label={`课程完成进度 ${donePct}%`}>
              <div className="h-full rounded-full bg-[var(--gold)] transition-all" style={{ width: `${donePct}%` }} />
            </div>
            <ol className="mt-4 space-y-2" aria-label="每讲学习状态">
              {LESSONS.map((l, i) => {
                const done = progress.done.includes(l.id);
                return (
                  <li key={l.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-black ${done
                      ? "bg-[var(--ke)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                      {done ? "✓" : i + 1}
                    </span>
                    <span className="min-w-0 flex-1 text-sm">
                      <b>{l.episode} · {l.title}</b><span className="ml-1.5 rounded-full border border-[var(--gold)]/50 px-1.5 py-px text-[10px] font-bold text-[var(--gold)]">{l.tier}</span>
                      <span className="ml-2 text-[12px] text-[var(--dim)]">
                        {done ? "已完成" : "未完成"}
                        {progress.quiz[l.id] !== undefined ? ` · 测验最佳 ${progress.quiz[l.id]} 分` : " · 测验未答"}
                      </span>
                    </span>
                    <button type="button" className={ghostBtn} onClick={() => openLesson(l.id)}
                      aria-label={`${done ? "重学" : "学习"}${l.episode} ${l.title}`}>
                      {done ? "重学本讲" : "学本讲"}
                    </button>
                  </li>
                );
              })}
            </ol>
            {progress.viewedCases.length > 0 && library && (
              <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
                <p className="text-sm font-bold">看过的案例</p>
                <p className="mt-2 flex flex-wrap gap-1.5">
                  {progress.viewedCases.map((id) => {
                    const c = library.cases.find((x) => x.id === id);
                    if (!c) return null;
                    return (
                      <button key={id} type="button" className={ghostBtn} onClick={() => openCase(c)}
                        aria-label={`重看案例 ${c.title}`}>
                        {c.title}
                      </button>
                    );
                  })}
                </p>
              </div>
            )}
            <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
              <p className="text-sm font-bold">学习笔记
                <span className="ml-2 text-[12px] font-normal text-[var(--dim)]">在每讲课程页底部记录，这里汇总回看</span>
              </p>
              {noteEntries.length === 0 ? (
                <p className="mt-2 text-sm leading-6 text-[var(--dim)]">
                  还没有笔记。学完一讲后，把理解、疑问和实例盘观察记下来，复习时最有用。
                </p>
              ) : (
                <ul className="mt-2 space-y-2.5">
                  {noteEntries.map((l) => (
                    <li key={l.id} className="rounded-lg bg-[var(--bg)] px-3 py-2.5">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                        {l.episode} · {l.title}
                        <button type="button" className={`${ghostBtn} ml-auto`}
                          onClick={() => openLesson(l.id)}
                          aria-label={`去${l.episode}继续学习并编辑笔记`}>
                          去本讲编辑
                        </button>
                      </p>
                      <p className="mt-1 whitespace-pre-line text-sm leading-6 text-[var(--dim)]">
                        {progress.notes[l.id]}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="mt-4 rounded-2xl border border-[var(--gold)]/45 bg-[var(--surface)] px-4 py-4">
              <p className="text-sm font-bold">金句集
                <span className="ml-2 text-[12px] font-normal text-[var(--dim)]">
                  讲堂里收藏的金句（{progress.quotes.length} 张），可下载成金句卡图片
                </span>
              </p>
              {progress.quotes.length === 0 ? (
                <p className="mt-2 text-sm leading-6 text-[var(--dim)]">
                  还没有收藏。进课程讲堂，读到戳中你的那句，点「收藏金句」收进来。
                </p>
              ) : (
                <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {progress.quotes.map((q) => (
                    <li key={q.id} className="relative overflow-hidden rounded-xl border border-[var(--gold)]/35 px-4 py-3.5"
                      style={{ background: "var(--hero-card)" }}>
                      <p className="text-[11px] tracking-[0.2em] text-[var(--gold)]">
                        {q.lessonLabel} · {q.heading}
                      </p>
                      <p className="font-ziwei-serif mt-2 text-[15px] font-bold leading-7 text-[var(--gold-bright)]">
                        {q.quote}
                      </p>
                      <p className="mt-3 flex flex-wrap gap-1.5">
                        <button type="button" className={ghostBtn}
                          onClick={() => downloadQuoteCard(q)}
                          aria-label={`下载金句卡：${q.heading}`}>
                          ↓ 下载金句卡
                        </button>
                        <button type="button" className={ghostBtn}
                          onClick={() => openLesson(q.lessonId)}
                          aria-label={`回${q.lessonLabel}重读这一节`}>
                          回本讲
                        </button>
                        <button type="button" className={ghostBtn}
                          onClick={() => persistProgress({
                            quotes: loadMentorProgress().quotes.filter((x) => x.id !== q.id),
                          })}
                          aria-label={`从金句集删除：${q.heading}`}>
                          删除
                        </button>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="mt-4 rounded-2xl border border-[var(--vermillion)]/40 bg-[var(--surface)] px-4 py-4">
              <p className="text-sm font-bold">错题本
                <span className="ml-2 text-[12px] font-normal text-[var(--dim)]">
                  答错自动收录；回本讲重答对或手动标记已掌握
                </span>
              </p>
              {progress.wrong.length === 0 ? (
                <p className="mt-2 text-sm leading-6 text-[var(--dim)]">
                  暂无错题。去课程页答测验与进阶推演题，答错的题会自动收进这里。
                </p>
              ) : (
                <ul className="mt-2 space-y-2.5">
                  {[...wrongPending, ...wrongMastered].map((w) => (
                    <li key={w.id} className={`rounded-lg bg-[var(--bg)] px-3 py-2.5 ${w.mastered ? "opacity-60" : ""}`}>
                      <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--dim)]">
                        <span className="rounded-full border border-[var(--gold)]/60 px-2 py-px font-bold text-[var(--gold)]">{w.kind}</span>
                        <span>{w.lessonLabel}</span>
                        <span>{new Date(w.at).toLocaleDateString("zh-CN")}</span>
                        {w.mastered && <span className="font-bold text-[var(--ke-bright)]">✓ 已掌握</span>}
                      </p>
                      <p className="mt-1.5 text-sm leading-6">{w.q}</p>
                      <p className="mt-1 text-[13px] leading-5">
                        <span className="text-[var(--vermillion)]">你选：{w.pickedText}</span>
                        <span className="ml-2 text-[var(--ke-bright)]">正解：{w.answerText}</span>
                      </p>
                      <p className="mt-0.5 text-[13px] leading-5 text-[var(--dim)]">{w.explain}</p>
                      <p className="mt-2 flex flex-wrap gap-1.5">
                        <button type="button" className={ghostBtn}
                          onClick={() => openLesson(w.lessonId)}
                          aria-label={`回${w.lessonLabel}重做这道错题`}>
                          回本讲重做
                        </button>
                        <button type="button" className={ghostBtn}
                          onClick={() => persistProgress({
                            wrong: loadMentorProgress().wrong.map((x) =>
                              x.id === w.id ? { ...x, mastered: !x.mastered } : x),
                          })}
                          aria-label={w.mastered ? "把这道错题改回待复习" : "把这道错题标记为已掌握"}>
                          {w.mastered ? "改回待复习" : "标记已掌握"}
                        </button>
                        <button type="button" className={ghostBtn}
                          onClick={() => persistProgress({
                            wrong: loadMentorProgress().wrong.filter((x) => x.id !== w.id),
                          })}
                          aria-label="从错题本删除这道题">
                          删除
                        </button>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {nextLesson && (
                <button type="button" className={goldBtn} onClick={() => openLesson(nextLesson.id)}
                  aria-label={`继续学习，${nextLesson.episode} ${nextLesson.title}`}>
                  继续学习：{nextLesson.episode}·{nextLesson.title}
                </button>
              )}
              {resetArmed ? (
                <>
                  <span className="text-sm text-[var(--vermillion)]" role="alert">
                    确认清空全部师承进度（讲数、测验、案例记录、学习笔记与错题本）？
                  </span>
                  <button type="button" className={goldBtn}
                    onClick={() => {
                      const next = emptyMentorProgress();
                      setProgress(next);
                      saveMentorProgress(next);
                      setResetArmed(false);
                    }}
                    aria-label="确认清空师承学习进度">
                    确认清空
                  </button>
                  <button type="button" className={ghostBtn} onClick={() => setResetArmed(false)}
                    aria-label="取消清空进度">
                    取消
                  </button>
                </>
              ) : (
                <button type="button" className={ghostBtn} onClick={() => setResetArmed(true)}
                  aria-label="清空师承学习进度">
                  清空进度
                </button>
              )}
            </div>
          </section>
        )}

        <p className="mt-8 text-center text-[11px] leading-4 text-[var(--dim)]">
          师承模式为传统文化教学：案例与课程只谈结构与倾向，健康、投资、婚嫁不作确定性断言。
        </p>
      </main>

      {!askOpen && (
        <button type="button" onClick={() => setAskOpen(true)}
          aria-label={`问老师，打开答疑抽屉，当前上下文 ${askContextLabel}`}
          className="fixed bottom-safe-offset-4 right-4 z-40 flex items-center gap-2 rounded-full bg-[var(--gold)] py-3 pl-3.5 pr-5 text-[15px] font-black text-[var(--on-accent)] shadow-[0_8px_28px_rgba(0,0,0,0.55)] ring-1 ring-[var(--on-accent)]/30 hover:brightness-110 lg:right-6">
          <span aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--on-accent)] font-ziwei-serif text-sm font-black text-[var(--gold)]">
            ?
          </span>
          问老师
        </button>
      )}
      {askOpen && (
        <AskDrawer birth={instanceBirth} lessonId={lessonId}
          lessonLabel={askLessonLabel} selectedCase={askCase}
          contextLabel={askContextLabel}
          thread={askThread} setThread={setAskThread}
          guest={guest} onLogin={onLogin}
          onClose={() => setAskOpen(false)} />
      )}
    </div>
  );
}

function CaseDetail({ c, chart, instanceName, onBack, onCompare, onAsk, onLesson }: {
  c: MentorCase;
  chart: Chart | null;
  instanceName: string;
  onBack: () => void;
  onCompare: () => void;
  onAsk: () => void;
  onLesson: () => void;
}) {
  return (
    <article className="mt-4 rounded-2xl border border-[var(--gold)]/50 bg-[var(--surface)] px-4 py-4"
      aria-label={`案例详情 ${c.title}`}>
      <button type="button" onClick={onBack} className={ghostBtn}
        aria-label="返回案例库列表">
        ← 返回案例库
      </button>
      <p className="mt-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">
          {KIND_LABEL[c.kind]}
        </span>
        <span className="text-[12px] text-[var(--dim)]">{c.subtitle}</span>
        <span className="ml-auto text-[12px] font-bold text-[var(--gold)]">关联课程：{c.lessonLabel}</span>
      </p>
      <h2 className="mt-2 font-ziwei-serif text-xl font-black leading-snug">{c.title}</h2>
      <p className="mt-2 whitespace-pre-line text-[15px] leading-7">{c.desc}</p>
      {c.focus.length > 0 && (
        <>
          <p className="mt-4 text-sm font-bold">教学看点（原文提到）</p>
          <p className="mt-1.5 flex flex-wrap gap-1.5">
            {c.focus.map((f) => (
              <span key={f} className="rounded-full border border-[var(--gold)]/60 px-2.5 py-1 text-[12px] font-bold text-[var(--gold)]">
                {f}
              </span>
            ))}
          </p>
          {chart && (
            <>
              <p className="mt-4 text-sm font-bold">与{instanceName}对照</p>
              <ul className="mt-1.5 space-y-1.5">
                {c.focus.map((f) => (
                  <li key={f} className="rounded-lg bg-[var(--bg)] px-3 py-2 text-sm leading-6">
                    <span className="mr-1.5 font-bold text-[var(--gold)]">{f}</span>
                    {focusOnChart(chart, f)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <div className="mt-4 rounded-xl border border-[var(--gold)]/40 bg-[var(--bg)] px-3.5 py-3">
        <p className="text-sm font-bold">推理拆解 · 局面 → 推理 → 结论</p>
        <p className="mt-1.5 text-sm leading-6">{c.breakdown.situation}</p>
        <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm leading-6">
          {c.breakdown.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
        <p className="mt-2 rounded-lg bg-[var(--surface-2)] px-3 py-2 text-sm leading-6">{c.breakdown.conclusion}</p>
        <p className="mt-1.5 text-[13px] leading-5 text-[var(--vermillion)]">{c.breakdown.failure}</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={goldBtn} onClick={onCompare}
          aria-label="去实例对照页看十二宫盘面与本案例对照">
          去实例对照看盘面
        </button>
        <button type="button" className={ghostBtn} onClick={onLesson}
          aria-label={`学关联课程，${c.lessonLabel}`}>
          学关联课程：{c.lessonLabel}
        </button>
        <button type="button" className={ghostBtn} onClick={onAsk}
          aria-label={`问老师这个案例，${c.title}`}>
          问老师这个案例
        </button>
      </div>
      <p className="mt-3 text-[11px] leading-4 text-[var(--dim)]">
        来源：{c.source} · {c.license}
        {c.kind === "famous" && "。图谱只有条目简述、无出生数据，以上看点只取原文，不补造名人盘面。"}
      </p>
    </article>
  );
}

function InstanceGrid({ chart, highlight }: { chart: Chart; highlight: string[] }) {
  const byBranch = new Map(chart.palaces.map((p) => [p.branch, p]));
  return (
    <div className="chart-3d-wrap mt-3 mb-4"><div className="chart-3d-stage grid grid-cols-4 gap-1" role="img"
      aria-label={`实例命盘十二宫，命宫主星${chart.palaces.find((p) => p.name === "命宫")?.majorStars.map((s) => s.name).join("、") || "无主星"}${highlight.length ? `，已标注${highlight.join("、")}` : ""}`}>
      {GRID_BRANCHES.map((branch, i) => {
        const p = byBranch.get(branch);
        if (!p) return <div key={branch} />;
        const lit = highlight.includes(p.name);
        const cell = (
          <div key={branch}
            className={`palace-3d relative min-h-20 rounded-lg border px-1.5 py-1.5 ${lit ? "palace-raised" : ""} ${lit
              ? "border-[var(--gold)] bg-[color-mix(in_srgb,var(--gold)_18%,var(--surface))] shadow-[0_0_0_2px_var(--gold)]"
              : p.name === "命宫"
                ? "border-[var(--gold)]/55 bg-[var(--surface)]"
                : "border-[var(--border)] bg-[var(--surface)]"}`}>
            <p className="flex items-baseline justify-between gap-1">
              <span className={`text-[11px] font-bold ${p.name === "命宫" ? "text-[var(--gold)]" : ""}`}>{p.name}</span>
              <span className="text-[10px] text-[var(--dim)]">{p.stemBranch}</span>
            </p>
            <p className="mt-0.5 text-[12px] font-bold leading-4">
              {p.majorStars.map((s) => s.name).join(" ") || "—"}
            </p>
            <p className="text-[10px] leading-3.5 text-[var(--dim)]">
              {p.minorStars.slice(0, 4).map((s) => s.name).join(" ")}
              {p.isBodyPalace ? " · 身宫" : ""}
            </p>
          </div>
        );
        // 中央 2×2 信息格插在辰（i=4）之后、酉（i=5）之前
        if (i !== 5) return cell;
        return (
          <Fragment key="center-and-you">
            <div className="chart-center-3d col-span-2 row-span-2 flex flex-col items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-3 text-center">
              <p className="font-ziwei-serif text-sm font-black text-[var(--gold)]">{chart.fiveElementsClass}</p>
              <p className="mt-0.5 text-[11px] leading-4 text-[var(--dim)]">
                命主{chart.soulStar} · 身主{chart.bodyStar}<br />{chart.zodiac}／{chart.sign}
              </p>
            </div>
            {cell}
          </Fragment>
        );
      })}
    </div></div>
  );
}

function InstanceBirthForm({ onSubmit }: { onSubmit: (birth: BirthInput) => void }) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "">("");
  const [city, setCity] = useState("");
  const [error, setError] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!date) { setError("先选出生日期（公历）。"); return; }
    if (!time) { setError("先填出生时间；只知时辰可填时辰中点，如午时填 11:30。"); return; }
    if (!gender) { setError("请选择性别，排盘大限顺逆以此为准。"); return; }
    setError("");
    onSubmit({ date, time, gender, city: city.trim() || undefined });
  };
  return (
    <form onSubmit={submit} className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4"
      aria-label="输入生日换实例盘">
      <p className="text-sm font-bold">换成我的命盘作实例</p>
      <p className="mt-0.5 text-[12px] text-[var(--dim)]">出生信息只用于本次排盘计算，不保存；城市用于真太阳时校正。</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-[12px] text-[var(--dim)]">
          出生日期（公历）
          <input {...FIELDS.castChart.date} type="date" value={date} aria-label="出生日期"
            onChange={(e) => setDate(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        <label className="block text-[12px] text-[var(--dim)]">
          出生时间
          <input {...FIELDS.castChart.time} type="time" value={time} aria-label="出生时间"
            onChange={(e) => setTime(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        <div>
          <span className="text-[12px] text-[var(--dim)]">性别</span>
          <div className="mt-1 grid grid-cols-2 gap-1.5" role="group" aria-label="性别">
            {([["male", "男"], ["female", "女"]] as const).map(([g, label]) => (
              <button key={g} type="button" onClick={() => setGender(g)} aria-pressed={gender === g}
                aria-label={`性别${label}`}
                className={`rounded-lg border py-2.5 ${gender === g
                  ? "border-[var(--gold)] bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                  : "border-[var(--border)] bg-[var(--bg)]"}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <label className="block text-[12px] text-[var(--dim)]">
          出生城市（可选）
          <input {...FIELDS.castChart.city} value={city} aria-label="出生城市"
            onChange={(e) => setCity(e.target.value)} placeholder="如：上海"
            className={`${inputCls} mt-1`} />
        </label>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-[var(--vermillion)]">{error}</p>}
      <button type="submit" className={`${goldBtn} mt-3`} aria-label="排盘并设为实例盘">
        排盘，设为实例盘
      </button>
    </form>
  );
}

type AskResult = ApiResponse<typeof api, "mentorAsk">;
type AskTurn =
  | { role: "user"; text: string }
  | { role: "teacher"; result: AskResult };

/**
 * 问老师答疑抽屉：师承空间内无处不在——右下角悬浮按钮（及案例/课程/
 * 实例页的就地入口）点击即开，自动带当前课程/案例上下文与图谱依据答疑，
 * 可连续追问；关闭抽屉不丢对话，再打开接着问。
 */
function AskDrawer({ birth, lessonId, lessonLabel, selectedCase, contextLabel,
  thread, setThread, guest, onLogin, onClose }: {
  birth: BirthInput;
  lessonId: LessonId;
  lessonLabel: string;
  selectedCase: MentorCase | null;
  contextLabel: string;
  thread: AskTurn[];
  setThread: (next: AskTurn[] | ((prev: AskTurn[]) => AskTurn[])) => void;
  guest: boolean;
  onLogin?: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread, asking]);

  const suggestions = selectedCase
    ? [
        "这个案例最值得学的看点是什么？",
        `案例里的${selectedCase.focus[0] ?? "结构"}，放到我的实例盘上怎么看？`,
        "这个案例的断法什么时候会失效？",
      ]
    : [
        `${lessonLabel}最容易理解错的是哪一点？`,
        "能拿我的实例盘举个例子讲吗？",
        "这一讲和上一讲是什么关系？",
      ];
  const ask = async (raw: string) => {
    const question = raw.trim();
    if (!question) { setAskError("先写下不懂的问题，如「化忌入夫妻宫为什么不是必离婚」。"); return; }
    if (asking) return;
    setAskError("");
    setDraft("");
    const history = thread.slice(-8).map((t) => t.role === "user"
      ? { role: "user" as const, text: t.text }
      : { role: "agent" as const, text: t.result.paragraphs.join("\n") });
    setThread((prev) => [...prev, { role: "user", text: question }]);
    setAsking(true);
    try {
      const result = await api.mentorAsk({
        ...birth, question, lessonId,
        ...(selectedCase ? {
          caseTitle: selectedCase.title,
          caseDesc: selectedCase.desc,
          caseFocus: selectedCase.focus,
        } : {}),
        history,
      });
      setThread((prev) => [...prev, { role: "teacher", result }]);
    } catch (err) {
      setAskError(err instanceof Error && err.message
        ? err.message : "老师答疑失败（可能是图谱首次加载较慢），请重试。");
    } finally { setAsking(false); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); void ask(draft); };

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true"
      aria-label={`问老师答疑抽屉，当前上下文 ${contextLabel}`}>
      <button type="button" aria-label="关闭问老师答疑抽屉" onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-black/60" />
      <aside className="absolute inset-y-0 right-0 flex w-full flex-col border-l border-[var(--gold)]/50 bg-[var(--bg)] shadow-[-16px_0_48px_rgba(0,0,0,0.6)] sm:max-w-md">
        <header className="flex items-start gap-3 border-b border-[var(--border)] px-4 pb-3 pt-safe">
          <div className="pt-3"><AgentAvatar size={40} /></div>
          <div className="min-w-0 flex-1 pt-3">
            <h2 className="font-ziwei-serif text-lg font-black leading-tight">问老师</h2>
            <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">
              正在结合
              <b className="text-[var(--gold)]"> {contextLabel} </b>
              与图谱依据（课堂笔记、古籍条目）答疑；切到别的课程或案例再打开，上下文自动跟上。依据不足会明说，不编造。
              {guest ? "游客体验含一次答疑，登录后不限次追问。" : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭答疑抽屉，回到师承空间"
            className="mt-3 shrink-0 rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
            关闭 ✕
          </button>
        </header>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {thread.length === 0 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="推荐问题">
              {suggestions.map((q) => (
                <button key={q} type="button" className={ghostBtn} disabled={asking}
                  onClick={() => void ask(q)} aria-label={`问老师：${q}`}>
                  {q}
                </button>
              ))}
            </div>
          )}
          <div className="space-y-3" aria-live="polite">
            {thread.map((turn, i) => turn.role === "user" ? (
              <div key={i} className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-[var(--gold)] px-3.5 py-2.5 text-sm font-bold leading-6 text-[var(--on-accent)]">
                {turn.text}
              </div>
            ) : (
              <article key={i} aria-label={`老师答疑，上下文 ${turn.result.contextLabel}`}
                className="mr-auto w-fit max-w-[94%] rounded-2xl rounded-bl-md border border-[var(--gold)]/50 bg-[var(--surface)] px-4 py-3">
                <p className="text-[11px] font-bold text-[var(--gold)]">
                  老师 · {turn.result.contextLabel}
                  {turn.result.mode === "template" ? " · 依据原文直答" : ""}
                </p>
                {turn.result.paragraphs.map((para) => (
                  <p key={para} className="mt-1.5 text-sm leading-7">{para}</p>
                ))}
                {turn.result.citations.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[12px] font-bold text-[var(--gold)]">
                      答疑依据（{turn.result.citations.length} 条，图谱原文）
                    </summary>
                    <ul className="mt-1.5 space-y-1.5">
                      {turn.result.citations.map((c, ci) => (
                        <li key={ci} className="text-[12px] leading-5 text-[var(--dim)]">
                          <span className="font-bold text-[var(--text)]">{c.label}</span>：{c.text}
                          <span className="block text-[11px]">来源：{c.source} · {c.license}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {turn.result.followUps.length > 0 && i === thread.length - 1 && (
                  <p className="mt-2.5 flex flex-wrap gap-1.5">
                    {turn.result.followUps.map((q) => (
                      <button key={q} type="button" className={ghostBtn} disabled={asking}
                        onClick={() => void ask(q)} aria-label={`追问老师：${q}`}>
                        追问：{q}
                      </button>
                    ))}
                  </p>
                )}
              </article>
            ))}
            {asking && (
              <p className="text-sm text-[var(--dim)]" role="status">
                老师正在查课程与图谱依据<span className="typing-dots"><span>.</span><span>.</span><span>.</span></span>
              </p>
            )}
          </div>
          {thread.length > 0 && (
            <p className="mt-3">
              <button type="button" className={ghostBtn} disabled={asking}
                onClick={() => { setThread([]); setAskError(""); }}
                aria-label="清空问老师对话，重新提问">
                清空对话
              </button>
            </p>
          )}
        </div>

        <div className="border-t border-[var(--border)] px-4 pb-safe pt-3">
          {askError && (
            <p role="alert" className="mb-2 text-sm leading-6 text-[var(--vermillion)]">
              {askError}
              {guest && onLogin && (
                <button type="button" onClick={onLogin}
                  className="ml-2 rounded-full bg-[var(--gold)] px-3 py-1 text-sm font-bold text-[var(--on-accent)]">
                  登录 / 注册
                </button>
              )}
            </p>
          )}
          <form onSubmit={submit} className="flex items-end gap-2" aria-label="向老师提问">
            <label className="min-w-0 flex-1">
              <span className="sr-only">向老师提问（结合{contextLabel}）</span>
              <textarea {...FIELDS.mentorAsk.question} ref={inputRef}
                value={draft} rows={2}
                aria-label={`向老师提问，结合${contextLabel}`}
                placeholder={`哪里没听懂就问哪里——${contextLabel}`}
                onChange={(e) => { setDraft(e.target.value); setAskError(""); }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void ask(draft);
                  }
                }}
                className={`${inputCls} resize-none leading-6`} />
            </label>
            <button type="submit" className={goldBtn} disabled={asking}
              aria-label="发送问题给老师">
              {asking ? "答疑中…" : "问老师"}
            </button>
          </form>
          <p className="mt-1.5 text-[11px] text-[var(--dim)]">回车发送，Shift+回车换行；关闭抽屉对话不丢。</p>
        </div>
      </aside>
    </div>
  );
}
