// 互动命盘剧场：案例盘（实例盘）大限流年逐年推进，事件在时间轴上发生，
// 关键年停下来让学员做选择，再对照盘面四化/宫位看「命盘怎么应」。
// 数据口径：fortuneTimeline（大限分段+逐年流年干支四化，与排盘运限一致）；
// 流年命宫按太岁地支落本命宫，四化星定位回本命落宫——全部确定性推导，
// 应验讲解只谈结构与倾向，不作健康/投资/婚嫁确定性断言。
import { useEffect, useMemo, useRef, useState } from "react";
import { api, type ApiResponse } from "./api";
import type { HallChart } from "./lecture-hall";
import type { BirthInput } from "./phase8";

type Timeline = ApiResponse<typeof api, "fortuneTimeline">;
type YearRow = Timeline["years"][number];
type Decade = Timeline["decades"][number];

const GRID_BRANCHES = ["巳", "午", "未", "申", "辰", "酉", "卯", "戌", "寅", "丑", "子", "亥"];
const PALACE_THEME: Record<string, string> = {
  "命宫": "自身状态与主轴", "兄弟宫": "手足与合伙", "夫妻宫": "感情与伴侣", "子女宫": "子女与作品",
  "财帛宫": "财运与现金流", "疾厄宫": "体质与状态", "迁移宫": "外出与环境变动", "仆役宫": "团队与人际",
  "官禄宫": "事业与成就", "田宅宫": "家宅与资产", "福德宫": "精神与享受", "父母宫": "长辈与文书",
};
const MUT_SEQ = ["化禄", "化权", "化科", "化忌"] as const;
const MUT_COLOR: Record<string, string> = {
  "化禄": "var(--lu)", "化权": "var(--quan)", "化科": "var(--ke-bright)", "化忌": "var(--ji)",
};
const CHOICES = [
  { id: "push", label: "顺势进取", hint: "主动出击、扩大投入" },
  { id: "hold", label: "稳守蓄力", hint: "守住基本盘、积蓄力量" },
  { id: "turn", label: "转圜调整", hint: "换赛道、换打法、做取舍" },
] as const;
type ChoiceId = (typeof CHOICES)[number]["id"];

interface YearScene {
  year: number; age: number; stemBranch: string;
  decade: Decade | null;
  yearlyMing: string;               // 流年命宫落入的本命宫
  mutagen: { mut: string; star: string; palace: string }[];
  tags: string[];
  isKey: boolean;
  score: number;                    // 盘势倾向分（规则透明，见 deriveScene）
}

const timelineCache = new Map<string, Timeline>();

function starPalace(chart: HallChart, star: string): string {
  const p = chart.palaces.find((x) =>
    [...x.majorStars, ...x.minorStars].some((s) => s.name === star)
    || x.adjectiveStars.includes(star));
  return p?.name ?? "";
}
function oppositePalace(chart: HallChart, name: string): string {
  const order = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  const p = chart.palaces.find((x) => x.name === name);
  if (!p) return "";
  const branch = order[(order.indexOf(p.branch) + 6) % 12];
  return chart.palaces.find((x) => x.branch === branch)?.name ?? "";
}

/** 逐年场景：大限/流年命宫/流年四化落宫 + 事件标签 + 盘势倾向分 */
function deriveScenes(chart: HallChart, tl: Timeline): YearScene[] {
  return tl.years.map((y: YearRow) => {
    const decade = tl.decades.find((d) => y.year >= d.startYear && y.year <= d.endYear) ?? null;
    const branch = y.stemBranch[1] ?? "";
    const yearlyMing = chart.palaces.find((p) => p.branch === branch)?.name ?? "";
    const mutagen = MUT_SEQ.flatMap((mut, i) => {
      const star = y.mutagen[i];
      if (!star) return [];
      return [{ mut, star, palace: starPalace(chart, star) }];
    });
    const tags: string[] = [];
    let score = 0;
    const at = (mut: string) => mutagen.find((m) => m.mut === mut)?.palace ?? "";
    if (decade && y.year === decade.startYear && decade.range[0] > 6)
      tags.push(`大限交接 · 进入${decade.palace}大限（${decade.range[0]}–${decade.range[1]}岁）`);
    if (yearlyMing && decade && yearlyMing === decade.palace) {
      tags.push("岁限并临 · 流年命宫叠大限命宫");
      score += 1;
    }
    for (const mut of ["化禄", "化权", "化科"] as const) {
      const palace = at(mut);
      if (palace === "命宫" || palace === yearlyMing) {
        tags.push(`${mut}入${palace === "命宫" ? "命宫" : "流年命宫"}`);
        score += 2;
      } else if (palace === "官禄宫" || palace === "财帛宫") {
        tags.push(`${mut}入${palace}`);
        score += 1;
      }
    }
    const ji = at("化忌");
    if (ji === "命宫" || ji === yearlyMing) {
      tags.push(`化忌入${ji === "命宫" ? "命宫" : "流年命宫"}`);
      score -= 2;
    } else if (ji && oppositePalace(chart, ji) === "命宫") {
      tags.push("化忌冲命宫");
      score -= 2;
    } else if (ji === "官禄宫" || ji === "财帛宫" || ji === "夫妻宫") {
      tags.push(`化忌入${ji}`);
      score -= 1;
    }
    if (at("化禄") && at("化禄") === ji) {
      tags.push("禄忌同宫 · 机会与纠结同源");
      score -= 1;
    }
    const isKey = y.age >= 8 && y.age <= 95 && tags.length > 0
      && (tags.some((t) => t.startsWith("大限交接") || t.startsWith("岁限并临")
        || t.includes("化忌入命") || t.includes("化忌冲命")
        || t.includes("化禄入命") || t.includes("禄忌同宫")));
    return {
      year: y.year, age: y.age, stemBranch: y.stemBranch,
      decade, yearlyMing, mutagen, tags, isKey, score,
    };
  });
}

/** 关键年选择应验：对照当年盘势给倾向讲解（结构语言，非断言） */
function judgeChoice(scene: YearScene, choice: ChoiceId): {
  verdict: "合盘势" | "逆盘势" | "中性"; text: string;
} {
  const decadeTheme = scene.decade
    ? `这十年大限行${scene.decade.palace}，主战场在${PALACE_THEME[scene.decade.palace] ?? scene.decade.palace}`
    : "此年尚在起运前";
  const mingTheme = scene.yearlyMing
    ? `流年命宫落${scene.yearlyMing}，这一年${PALACE_THEME[scene.yearlyMing] ?? scene.yearlyMing}被点亮`
    : "";
  const mutText = scene.mutagen
    .map((m) => `${m.star}${m.mut}入${m.palace || "—"}`).join("、");
  const base = `${decadeTheme}；${mingTheme}。流年四化：${mutText}。`;
  const turning = scene.tags.some((t) => t.startsWith("大限交接"));
  if (turning) {
    return choice === "turn"
      ? { verdict: "合盘势", text: `${base}大限交接年本就是换挡年——旧十年的打法开始失效，新大限的主题刚接棒。选「转圜调整」合盘势：先完成取舍与定位，再谈发力。` }
      : choice === "hold"
        ? { verdict: "中性", text: `${base}交接年稳守不算错，但要留意：守的是旧大限的惯性，还是新大限的根基？盘面倾向先调整结构，再决定守什么。` }
        : { verdict: "逆盘势", text: `${base}交接年强行进取，容易用旧十年的打法打新十年的仗。盘面倾向先换挡调整，站稳新大限再加速。` };
  }
  if (scene.score >= 2) {
    return choice === "push"
      ? { verdict: "合盘势", text: `${base}禄权科会照命财官一线，是盘面给的顺风年。选「顺势进取」合盘势：机会要主动接，窗口不等人。` }
      : choice === "hold"
        ? { verdict: "中性", text: `${base}这是顺风年，稳守不会出错，但容易错过窗口。盘面倾向把蓄力转为出手，至少试探性进取。` }
        : { verdict: "逆盘势", text: `${base}顺风年大转弯，等于把盘面给的势让掉。盘面倾向顺势而为，调整留到忌年再做。` };
  }
  if (scene.score <= -2) {
    return choice === "hold"
      ? { verdict: "合盘势", text: `${base}化忌压命一线，是盘面的逆风年。选「稳守蓄力」合盘势：少开新局、先补漏洞，忌年守得住就是赢。` }
      : choice === "turn"
        ? { verdict: "中性", text: `${base}逆风年做小调整可以，但大转圜成本高。盘面倾向先稳守，把调整拆小步走。` }
        : { verdict: "逆盘势", text: `${base}化忌当头还强行进取，等于逆风加速。盘面倾向收一收：忌年投入越重，纠结越深。` };
  }
  return {
    verdict: "中性",
    text: `${base}这一年盘势中性、没有强信号，三种选择都不逆势。紫微看运限的要点正在这里：无强信号的年份，靠的是大限的十年主线慢慢推进，不必年年大动作。`,
  };
}

export function ChartTheater({ birth, chart, instanceName }: {
  birth: BirthInput;
  chart: HallChart | null;
  instanceName: string;
}) {
  const birthKey = `${birth.date}|${birth.time}|${birth.gender}|${birth.city ?? ""}`;
  const [tl, setTl] = useState<Timeline | null>(() => timelineCache.get(birthKey) ?? null);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null); // 年份
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [pauseAtKey, setPauseAtKey] = useState(true);
  const [choices, setChoices] = useState<Record<number, ChoiceId>>({});
  const [pendingKey, setPendingKey] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (pendingKey !== null)
      pendingRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [pendingKey]);

  useEffect(() => {
    const cached = timelineCache.get(birthKey);
    if (cached) { setTl(cached); return; }
    let alive = true;
    setError("");
    api.fortuneTimeline(birth)
      .then((r) => { timelineCache.set(birthKey, r); if (alive) setTl(r); })
      .catch(() => { if (alive) setError("剧场运限加载失败，请重试。"); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [birthKey, retryKey]);

  const scenes = useMemo(
    () => (chart && tl ? deriveScenes(chart, tl) : []), [chart, tl]);
  const keyScenes = useMemo(() => scenes.filter((s) => s.isKey), [scenes]);
  const minYear = scenes[0]?.year ?? 0;
  const maxYear = scenes.length ? (scenes[scenes.length - 1]?.year ?? 0) : 0;
  const year = cursor ?? (tl ? Math.min(Math.max(tl.currentYear, minYear), maxYear) : minYear);
  const scene = scenes.find((s) => s.year === year) ?? null;
  const passedEvents = useMemo(
    () => scenes.filter((s) => s.year <= year && s.tags.length > 0).slice(-8).reverse(),
    [scenes, year]);
  const chosenList = keyScenes.filter((s) => choices[s.year]);
  const aligned = chosenList.filter((s) =>
    judgeChoice(s, choices[s.year] as ChoiceId).verdict === "合盘势").length;

  // 逐年推进播放；到关键年（未作答）自动停下等选择
  useEffect(() => {
    if (!playing) return;
    timer.current = setInterval(() => {
      setCursor((cur) => {
        const now = cur ?? year;
        const next = now + 1;
        if (next > maxYear) { setPlaying(false); return now; }
        const ns = scenes.find((s) => s.year === next);
        if (pauseAtKey && ns?.isKey && !choices[next]) {
          setPlaying(false);
          setPendingKey(next);
        }
        return next;
      });
    }, 1100 / speed);
    return () => { if (timer.current) clearInterval(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed, scenes, choices, pauseAtKey, maxYear]);

  if (!chart) return <p className="mt-4 text-sm text-[var(--dim)]" aria-live="polite">正在排实例盘…</p>;
  if (error) return (
    <p role="alert" className="mt-4 text-sm text-[var(--vermillion)]">{error}
      <button type="button" className="ml-2 font-bold text-[var(--gold)]"
        onClick={() => setRetryKey((k) => k + 1)}>重试</button>
    </p>
  );
  if (!tl || !scene) return <p className="mt-4 text-sm text-[var(--dim)]" aria-live="polite">正在铺大限流年时间轴…</p>;

  const jump = (y: number) => {
    setPlaying(false);
    setCursor(Math.max(minYear, Math.min(maxYear, y)));
    const s = scenes.find((x) => x.year === y);
    setPendingKey(s?.isKey && !choices[y] ? y : null);
  };
  const choose = (c: ChoiceId) => {
    if (pendingKey === null) return;
    setChoices((prev) => ({ ...prev, [pendingKey]: c }));
  };
  const pendingScene = pendingKey !== null
    ? scenes.find((s) => s.year === pendingKey) ?? null : null;
  const pendingChoice = pendingKey !== null ? choices[pendingKey] : undefined;
  const byBranch = new Map(chart.palaces.map((p) => [p.branch, p]));

  return (
    <section aria-label="互动命盘剧场">
      <h2 className="font-ziwei-serif text-lg font-black">互动命盘剧场</h2>
      <p className="mt-1 text-sm leading-6 text-[var(--dim)]">
        {instanceName}的一生在时间轴上演：大限十年一幕、流年逐年推进，盘面同步点亮
        大限命宫、流年命宫与流年四化落宫。播到关键年（大限交接、岁限并临、禄忌压命）
        会停下来——你先做选择，再看命盘怎么应。应验只谈结构与倾向，不作确定性断言。
      </p>

      {/* 播放控制 + 年份游标 */}
      <div className="mt-4 rounded-2xl border border-[var(--gold)]/45 bg-[var(--deep)] px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button"
            aria-label={playing ? "暂停剧场推进" : "播放剧场，逐年推进大限流年"}
            onClick={() => {
              if (!playing && year >= maxYear) setCursor(minYear);
              setPendingKey(null);
              setPlaying((v) => !v);
            }}
            className="rounded-full bg-[var(--gold)] px-5 py-2.5 text-sm font-black text-[var(--on-accent)] hover:brightness-110">
            {playing ? "❚❚ 暂停" : year >= maxYear ? "↺ 从头演" : "▶ 逐年推进"}
          </button>
          <button type="button" onClick={() => jump(year - 1)} disabled={year <= minYear}
            aria-label="退回上一年"
            className="rounded-full border border-[var(--border)] px-3.5 py-2 text-sm font-bold text-[var(--dim)] enabled:hover:border-[var(--gold)] enabled:hover:text-[var(--gold)] disabled:opacity-40">
            ← 上一年
          </button>
          <button type="button" onClick={() => jump(year + 1)} disabled={year >= maxYear}
            aria-label="推进到下一年"
            className="rounded-full border border-[var(--border)] px-3.5 py-2 text-sm font-bold text-[var(--dim)] enabled:hover:border-[var(--gold)] enabled:hover:text-[var(--gold)] disabled:opacity-40">
            下一年 →
          </button>
          <span className="flex items-center gap-1" role="group" aria-label="剧场播放速度">
            {[1, 2, 4].map((s) => (
              <button key={s} type="button" aria-pressed={speed === s}
                aria-label={`播放速度 ${s} 倍`} onClick={() => setSpeed(s)}
                className={`rounded-full border px-2.5 py-1 text-[12px] font-bold ${speed === s
                  ? "border-[var(--gold)] bg-[var(--gold)] text-[var(--on-accent)]"
                  : "border-[var(--border)] text-[var(--dim)]"}`}>
                {s}×
              </button>
            ))}
          </span>
          <button type="button" aria-pressed={pauseAtKey}
            aria-label={`关键年停下选择，当前${pauseAtKey ? "开启" : "关闭"}`}
            onClick={() => setPauseAtKey((v) => !v)}
            className={`rounded-full border px-2.5 py-1 text-[12px] font-bold ${pauseAtKey
              ? "border-[var(--gold)] bg-[var(--gold)]/20 text-[var(--gold)]"
              : "border-[var(--border)] text-[var(--dim)]"}`}>
            关键年停下选择 {pauseAtKey ? "开" : "关"}
          </button>
          <span className="ml-auto text-sm" aria-live="polite">
            <b className="font-ziwei-serif text-xl font-black text-[var(--gold)]">{scene.year}</b>
            <span className="ml-1.5 text-[var(--dim)]">
              {scene.stemBranch}年 · 虚岁{scene.age}
              {scene.year === tl.currentYear ? " · 今年" : ""}
            </span>
          </span>
        </div>
        <label className="mt-3 block">
          <span className="sr-only">拖动选择年份，{minYear} 到 {maxYear}</span>
          <input type="range" className="year-slider w-full"
            min={minYear} max={maxYear} step={1} value={year}
            aria-label={`年份游标，当前 ${scene.year} 年`}
            onChange={(e) => jump(Number(e.target.value))} />
        </label>
        {/* 大限幕带：十年一幕，点幕跳幕首 */}
        <div className="mt-1.5 grid grid-cols-6 gap-1 lg:flex" role="group" aria-label="大限分幕，点选跳转">
          {tl.decades.map((d) => {
            const active = scene.decade?.palace === d.palace
              && scene.decade?.startYear === d.startYear;
            return (
              <button key={`${d.palace}-${d.startYear}`} type="button"
                onClick={() => jump(d.startYear)}
                aria-pressed={active}
                aria-label={`${d.palace}大限，${d.range[0]}到${d.range[1]}岁，${d.startYear}到${d.endYear}年${active ? "，当前幕" : ""}`}
                className={`min-w-0 flex-1 rounded-lg border px-1 py-1.5 text-center transition-colors ${active
                  ? "border-[var(--gold)] bg-[var(--gold)] text-[var(--on-accent)]"
                  : "border-[var(--border)] bg-[var(--bg)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
                <span className="block truncate text-[11px] font-black">{d.palace.replace("宫", "")}</span>
                <span className="block text-[9.5px] leading-3 opacity-80">{d.range[0]}–{d.range[1]}岁</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        {/* 剧场盘面：大限/流年/四化同步点亮 */}
        <div className="rounded-2xl border border-[var(--gold)]/35 bg-[var(--deep)] px-3 py-3">
          <p className="flex flex-wrap items-center gap-x-2 px-0.5 text-[12px]">
            <span className="font-bold text-[var(--gold)]">剧场命盘</span>
            <span className="text-[var(--dim)]">
              {scene.decade
                ? `大限行${scene.decade.palace}（${scene.decade.range[0]}–${scene.decade.range[1]}岁）`
                : "尚未起运"}
              {scene.yearlyMing ? ` · 流年命宫落${scene.yearlyMing}` : ""}
            </span>
          </p>
          <div className="mx-auto mt-2 max-w-[430px]">
            <div className="grid grid-cols-4 grid-rows-4 gap-1" role="group"
              aria-label={`${scene.year}年剧场盘面，大限${scene.decade?.palace ?? "未起运"}，流年命宫${scene.yearlyMing || "—"}`}>
              {GRID_BRANCHES.map((branch, i) => {
                const p = byBranch.get(branch);
                if (!p) return <div key={branch} />;
                const isDecade = scene.decade?.palace === p.name;
                const isYearly = scene.yearlyMing === p.name;
                const muts = scene.mutagen.filter((m) => m.palace === p.name);
                const cell = (
                  <div key={branch}
                    className={`relative flex h-full min-h-[68px] flex-col rounded-lg border px-1.5 py-1.5 transition-all duration-500 lg:min-h-[80px] ${
                      isDecade && isYearly
                        ? "palace-active z-[6] border-[var(--gold-bright)] bg-[var(--gold)]/32 shadow-[0_0_0_2px_var(--gold),0_0_26px_color-mix(in_srgb,var(--gold)_60%,transparent)]"
                        : isDecade
                          ? "border-[var(--gold)] bg-[var(--gold)]/18 shadow-[0_0_0_1px_color-mix(in_srgb,var(--gold)_70%,transparent)]"
                          : isYearly
                            ? "border-[var(--vermillion)] bg-[var(--vermillion)]/16 shadow-[0_0_0_1px_color-mix(in_srgb,var(--vermillion)_70%,transparent)]"
                            : "border-[var(--border)] bg-[var(--bg)]/80 opacity-75"}`}>
                    <span className="flex items-baseline justify-between gap-1">
                      <span className={`text-[11px] font-bold ${isDecade ? "text-[var(--gold)]" : isYearly ? "text-[var(--bad)]" : ""}`}>
                        {p.name}
                      </span>
                      <span className="text-[9px] text-[var(--dim)]">{p.stemBranch}</span>
                    </span>
                    {(isDecade || isYearly) && (
                      <span className="mt-0.5 text-[9px] font-black leading-3">
                        {isDecade && <span className="text-[var(--gold-bright)]">大限命宫 </span>}
                        {isYearly && <span className="text-[var(--bad)]">流年命宫</span>}
                      </span>
                    )}
                    <span className="mt-0.5 text-[12px] font-bold leading-4">
                      {p.majorStars.map((s) => s.name).join(" ") || <span className="text-[var(--dim)]">—</span>}
                    </span>
                    {muts.length > 0 && (
                      <span className="mt-auto flex flex-wrap gap-0.5 pt-0.5">
                        {muts.map((m) => (
                          <span key={m.mut}
                            className="rounded-sm px-1 py-px text-[9.5px] font-black text-[var(--on-accent)]"
                            style={{ background: MUT_COLOR[m.mut] }}>
                            {m.star}{m.mut}
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                );
                if (i !== 5) return cell;
                return (
                  <div key="center" className="contents">
                    <div className="col-span-2 row-span-2 flex flex-col items-center justify-center rounded-lg border border-[var(--gold)]/50 bg-[var(--surface-2)] px-2 py-2 text-center">
                      <p className="font-ziwei-serif text-lg font-black text-[var(--gold)]">
                        {scene.year} {scene.stemBranch}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-4 text-[var(--dim)]">
                        虚岁{scene.age} · {chart.fiveElementsClass}<br />
                        {scene.decade
                          ? `${scene.decade.palace}大限 ${scene.decade.stemBranch}`
                          : "未起运"}
                      </p>
                      <p className="mt-1 text-[10px] leading-4">
                        {scene.mutagen.map((m) => (
                          <span key={m.mut} className="mr-1 font-bold" style={{ color: MUT_COLOR[m.mut] }}>
                            {m.star}{m.mut}→{m.palace.replace("宫", "")}
                          </span>
                        ))}
                      </p>
                    </div>
                    {cell}
                  </div>
                );
              })}
            </div>
          </div>
          <p className="mt-2.5 px-0.5 text-[12px] leading-5 text-[var(--dim)]" aria-live="polite">
            {scene.tags.length > 0
              ? <><b className="text-[var(--gold)]">本年事件：</b>{scene.tags.join("；")}。</>
              : "本年无强信号：大限主线平稳推进，看十年主题即可，不必年年找事件。"}
          </p>
        </div>

        {/* 右：关键年选择 + 事件流 + 战绩 */}
        <div className="min-w-0">
          {pendingScene ? (
            <section ref={pendingRef} aria-label={`${pendingScene.year}年关键年选择`}
              className="rounded-2xl border border-[var(--gold)]/60 bg-[var(--surface)] px-4 py-4">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-ziwei-serif text-[16px] font-black text-[var(--gold)]">
                  关键年 · {pendingScene.year}（{pendingScene.stemBranch}，虚岁{pendingScene.age}）
                </span>
                {pendingChoice && (
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                    judgeChoice(pendingScene, pendingChoice).verdict === "合盘势"
                      ? "bg-[var(--ke)] text-white"
                      : judgeChoice(pendingScene, pendingChoice).verdict === "逆盘势"
                        ? "bg-[var(--vermillion)] text-white"
                        : "bg-[var(--surface-2)] text-[var(--gold)]"}`}>
                    {judgeChoice(pendingScene, pendingChoice).verdict}
                  </span>
                )}
              </p>
              <p className="mt-1.5 text-sm leading-6 text-[var(--dim)]">
                盘面信号：{pendingScene.tags.join("；")}。
                {pendingScene.decade
                  ? `大限行${pendingScene.decade.palace}（主${PALACE_THEME[pendingScene.decade.palace] ?? ""}），`
                  : ""}
                流年命宫落{pendingScene.yearlyMing || "—"}。
                这一年你怎么走？先选，再看命盘怎么应。
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="关键年选择">
                {CHOICES.map((c) => (
                  <button key={c.id} type="button" onClick={() => choose(c.id)}
                    aria-pressed={pendingChoice === c.id}
                    aria-label={`选择${c.label}，${c.hint}`}
                    className={`rounded-xl border px-2 py-3 text-center transition-colors ${pendingChoice === c.id
                      ? "border-[var(--gold)] bg-[var(--gold)] text-[var(--on-accent)]"
                      : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--gold)]"}`}>
                    <span className="block text-[15px] font-black">{c.label}</span>
                    <span className={`mt-0.5 block text-[11px] leading-4 ${pendingChoice === c.id ? "text-[var(--on-accent)]/75" : "text-[var(--dim)]"}`}>
                      {c.hint}
                    </span>
                  </button>
                ))}
              </div>
              {pendingChoice && (
                <div className="card-expand mt-3 rounded-xl bg-[var(--bg)] px-3.5 py-3" aria-live="polite">
                  <p className="text-sm font-bold">
                    命盘应验 · 你选了「{CHOICES.find((c) => c.id === pendingChoice)?.label}」
                  </p>
                  <p className="mt-1 text-sm leading-6 text-[var(--text)]/95">
                    {judgeChoice(pendingScene, pendingChoice).text}
                  </p>
                  <p className="mt-2.5 flex flex-wrap gap-2">
                    <button type="button"
                      onClick={() => { setPendingKey(null); setPlaying(true); }}
                      aria-label="继续推进剧场到下一年"
                      className="rounded-full bg-[var(--gold)] px-4 py-2 text-sm font-black text-[var(--on-accent)] hover:brightness-110">
                      继续推进 →
                    </button>
                    <button type="button" onClick={() => setPendingKey(null)}
                      aria-label="关闭关键年选择，留在本年看盘"
                      className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-bold text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
                      留在本年看盘
                    </button>
                  </p>
                </div>
              )}
            </section>
          ) : (
            <section aria-label="剧场说明"
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
              <p className="font-ziwei-serif text-[15px] font-black text-[var(--gold)]">怎么看这场戏</p>
              <ul className="mt-2 space-y-1.5 text-sm leading-6 text-[var(--dim)]">
                <li>· <b className="text-[var(--text)]">金色宫</b>是大限命宫：这十年的主战场；<b className="text-[var(--text)]">红色宫</b>是流年命宫：这一年被点亮的领域。</li>
                <li>· 宫内彩色徽章是流年四化落点：禄绿、权紫、科蓝、忌红——先看忌落哪，再看禄落哪。</li>
                <li>· 关键年自动停下让你选择，选完对照盘势应验；也可以点下方关键年列表直接跳过去练。</li>
              </ul>
              {chosenList.length > 0 && (
                <p className="mt-3 rounded-lg bg-[var(--bg)] px-3 py-2 text-sm" aria-live="polite">
                  剧场战绩：已在 <b className="text-[var(--gold)]">{chosenList.length}</b> 个关键年做过选择，
                  其中 <b className="text-[var(--ke-bright)]">{aligned}</b> 次合盘势。
                  {aligned >= Math.ceil(chosenList.length * 0.6)
                    ? "读运限的手感不错——先看大限主线，再看流年信号。"
                    : "复盘一下逆势的年份：多半是忌年进取、或交接年没换挡。"}
                </p>
              )}
            </section>
          )}

          <section aria-label="关键年列表" className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5">
            <p className="text-sm font-bold">
              关键年（{keyScenes.length} 个）
              <span className="ml-2 text-[12px] font-normal text-[var(--dim)]">点任一年跳过去做选择</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {keyScenes.map((s) => (
                <button key={s.year} type="button" onClick={() => jump(s.year)}
                  aria-pressed={s.year === year}
                  aria-label={`${s.year}年关键年，${s.tags.join("；")}${choices[s.year] ? `，已选择${CHOICES.find((c) => c.id === choices[s.year])?.label}` : "，未选择"}`}
                  className={`rounded-full border px-2.5 py-1 text-[12px] font-bold ${s.year === year
                    ? "border-[var(--gold)] bg-[var(--gold)] text-[var(--on-accent)]"
                    : choices[s.year]
                      ? "border-[var(--ke)]/70 bg-[var(--ke)]/15 text-[var(--ke-bright)]"
                      : "border-[var(--border)] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]"}`}>
                  {s.year}·{s.age}岁{choices[s.year] ? " ✓" : ""}
                </button>
              ))}
              {keyScenes.length === 0 && (
                <span className="text-sm text-[var(--dim)]">这张盘未检出强信号关键年，逐年推进看大限主线即可。</span>
              )}
            </div>
          </section>

          <section aria-label="已发生的盘面事件" className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5">
            <p className="text-sm font-bold">事件流<span className="ml-2 text-[12px] font-normal text-[var(--dim)]">截至 {scene.year} 年最近的盘面事件</span></p>
            {passedEvents.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--dim)]">还没走到第一个事件年，点「逐年推进」开演。</p>
            ) : (
              <ol className="mt-2 space-y-1.5">
                {passedEvents.map((s) => (
                  <li key={s.year}>
                    <button type="button" onClick={() => jump(s.year)}
                      aria-label={`回到${s.year}年，${s.tags.join("；")}`}
                      className="flex w-full items-start gap-2.5 rounded-lg bg-[var(--bg)] px-3 py-2 text-left text-[13px] leading-5 hover:ring-1 hover:ring-[var(--gold)]/60">
                      <span className="shrink-0 font-black text-[var(--gold)]">{s.year}</span>
                      <span className="text-[var(--dim)]">虚岁{s.age} · {s.tags.join("；")}</span>
                      {choices[s.year] && (
                        <span className="ml-auto shrink-0 font-bold text-[var(--ke-bright)]">
                          你选了{CHOICES.find((c) => c.id === choices[s.year])?.label}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </section>
  );
}
