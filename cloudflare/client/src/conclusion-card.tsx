// 解读卡（一张卡读完整轮解读，对话与各期工具卡共用同一呈现）：
// 气质：高级大气、克制——大留白、宋体判语、发丝金线、毛玻璃一层、
// 顶边一道流光、命盘虚影水印、朱砂小印落款（样式见 theme.css
// 「答案卡」节）；入场慢而稳，炫酷只收在细节里。
// ① 批注——专业判语分行，星曜与四化关键词金标（化忌朱砂色）；
// ② 解释——把判语翻成日常语言，正文级字号，不再是小字注脚；
// ③ 要点讲解——条数按盘面实际情况（不固定三条），卡内发丝线分隔的行式排版，
//    不再是卡外一排独立小卡；每条可展开看分析与依据。
import { Children, type CSSProperties, type ReactNode } from "react";

const STARS = [
  // 十四主星
  "紫微", "天机", "太阳", "武曲", "天同", "廉贞", "天府", "太阴",
  "贪狼", "巨门", "天相", "天梁", "七杀", "破军",
  // 六吉六煞与禄马
  "左辅", "右弼", "文昌", "文曲", "天魁", "天钺", "禄存", "天马",
  "擎羊", "陀罗", "火星", "铃星", "地空", "地劫",
  // 常用杂曜
  "红鸾", "天喜", "天姚", "天刑", "阴煞", "天巫", "天月", "天虚",
  "天哭", "孤辰", "寡宿", "蜚廉", "破碎", "华盖", "咸池", "天德",
  "月德", "天才", "天寿", "三台", "八座", "恩光", "天贵", "台辅",
  "封诰", "天官", "天福", "天厨", "天伤", "天使", "旬空", "截空",
];
const KEYWORD_RE = new RegExp(
  `(?:${STARS.join("|")})(?:化[禄权科忌])?|化[禄权科忌]`,
  "g",
);

/** 把判语里的星曜/四化关键词渲染成金标（金色笔触下划+微光，化忌朱砂），其余文字原样。 */
function highlightKeywords(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const m of text.matchAll(KEYWORD_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) parts.push(text.slice(last, idx));
    const word = m[0];
    const isJi = word.includes("化忌");
    parts.push(
      <span key={key++}
        className={`keyword-mark mx-px whitespace-nowrap px-0.5 font-bold tracking-normal ${isJi ? "keyword-ji" : ""}`}>
        {word}
      </span>,
    );
    last = idx + word.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/** 判语分行：按分号/句号断成一句一行，去掉行尾标点，读起来像判词条目。 */
function verdictLines(summary: string): string[] {
  return summary
    .split(/[；;。]/)
    .map((s) => s.trim().replace(/[，、]$/, ""))
    .filter(Boolean);
}

/** 卡内分段小标题：金菱 + 字距拉开的标签 + 渐隐细线；右侧可带条数等注记。 */
export function CardSectionLabel({ label, note }: { label: string; note?: string }) {
  return (
    <div className="flex items-center gap-3.5">
      <span aria-hidden="true" className="h-[5px] w-[5px] shrink-0 rotate-45 bg-[var(--gold)]" />
      <p className="shrink-0 text-[11px] font-bold tracking-[0.5em] text-[var(--gold)]">{label}</p>
      <span aria-hidden="true"
        className="h-px flex-1 bg-gradient-to-r from-[var(--gold)]/45 via-[var(--gold)]/16 to-transparent" />
      {note && <span className="shrink-0 text-[11px] tabular-nums text-[var(--dim)]">{note}</span>}
    </div>
  );
}

export interface JudgmentSelfCheck {
  question: string;
  support: string;
  sihua: string;
  timeLayer: string;
  limiters: string;
  schoolEvidence: { sanhe: string; feixing: string; sihua: string };
  graphEvidence: string;
  realityFit: string;
}

export interface KeyPointSection {
  heading: string;
  verdict: string;
  tone: string;
  body: string;
  evidence?: string[];
  selfCheck?: JudgmentSelfCheck;
}

/** 每条判断的完整性自检：问题、宫星、四化、时间层、限制、三派来源、图谱出处、现实贴合。 */
export function SelfCheckView({ selfCheck }: { selfCheck?: JudgmentSelfCheck }) {
  if (!selfCheck) return null;
  const rows: [string, string][] = [
    ["对应问题", selfCheck.question],
    ["宫位星曜", selfCheck.support],
    ["四化影响", selfCheck.sihua],
    ["时间层次", selfCheck.timeLayer],
    ["限制线索", selfCheck.limiters],
    ["三合来源", selfCheck.schoolEvidence.sanhe],
    ["飞星来源", selfCheck.schoolEvidence.feixing],
    ["四化来源", selfCheck.schoolEvidence.sihua],
    ["图谱出处", selfCheck.graphEvidence],
    ["现实贴合", selfCheck.realityFit],
  ];
  return (
    <div className="mt-3 border-t border-[var(--border)]/70 pt-2.5" aria-label="完整性自检">
      <p className="text-[12px] font-bold tracking-[0.14em] text-[var(--gold)]">完整性自检</p>
      <dl className="mt-1.5 space-y-1 text-[12px] leading-5">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2">
            <dt className="font-bold text-[var(--dim)]">{label}</dt>
            <dd className="min-w-0 text-[var(--text)]/85">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export const TONE_PILL_STYLE: Record<string, string> = {
  "吉": "bg-[var(--good-bg)] text-[var(--good-text)]",
  "平": "bg-[var(--surface-2)] text-[var(--dim)]",
  "慎": "bg-[var(--bad-bg)] text-[var(--bad)]",
};

/**
 * 要点讲解（工具卡版）：条数随实际信号增减，行式排版、发丝线分隔，
 * 编号金圈 + 专业词标题 + 吉平慎标签 + 一句直白结论，点「展开分析」看因果。
 * 对话版要点在 App.tsx 内另有盘面标注联动，视觉与此保持一致。
 */
export function KeyPointRows({ sections, showEvidence = false }: {
  sections: KeyPointSection[];
  showEvidence?: boolean;
}) {
  if (sections.length === 0) return null;
  return (
    <div>
      <CardSectionLabel label="要点讲解" note={`${sections.length} 条`} />
      <ul className="mt-2">
        {sections.map((s, i) => (
          <li key={i}
            className={`answer-point ${i > 0 ? "border-t border-[var(--border)]/60" : ""}`}
            style={{ "--d": `${420 + i * 110}ms` } as CSSProperties}>
            <div className="keypoint-row flex items-start gap-3.5 py-3.5">
              <span aria-hidden="true"
                className="font-ziwei-serif mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--gold)]/45 text-[12px] font-bold tabular-nums text-[var(--gold)]">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-ziwei-serif text-base font-bold leading-7 tracking-[0.02em]">{s.heading}</span>
                  <span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${TONE_PILL_STYLE[s.tone] ?? ""}`}>
                    {s.tone}
                  </span>
                </p>
                <p className="mt-0.5 text-sm leading-7 text-[var(--text)]/88">{s.verdict}</p>
                <details className="mt-1">
                  <summary className="cursor-pointer text-[12px] font-bold tracking-[0.14em] text-[var(--gold)]">
                    展开分析
                  </summary>
                  <div className="answer-expand">
                    <p className="mt-1.5 text-[13px] leading-7 text-[var(--dim)]">{s.body}</p>
                    <SelfCheckView selfCheck={s.selfCheck} />
                    {showEvidence && (s.evidence?.length ?? 0) > 0 && (
                      <p className="mt-2 flex flex-wrap gap-1">
                        {s.evidence?.map((e) => (
                          <span key={e} className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--dim)]">{e}</span>
                        ))}
                      </p>
                    )}
                  </div>
                </details>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ConclusionCard({ summary, summaryPlain, className = "", children }: {
  summary: string;
  summaryPlain?: string;
  className?: string;
  /** 卡内附加内容（要点讲解、提醒等），渲染在解释之后、同一张卡内。 */
  children?: ReactNode;
}) {
  const lines = verdictLines(summary);
  const hasChildren = Children.toArray(children).length > 0;
  return (
    <div className={`answer-card conclusion-card rounded-[22px] px-5 py-7 sm:px-8 sm:py-8 ${className}`}>
      <div className="relative z-[1]">
        {/* ① 先总结说结论：宋体大判语逐行浮现，右上朱砂小印落款 */}
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <CardSectionLabel label="批注" />
            <div className="verdict-lines mt-5 space-y-3">
              {lines.map((line, i) => (
                <p key={i} className="answer-rise flex items-start gap-3.5"
                  style={{ "--d": `${140 + i * 160}ms` } as CSSProperties}>
                  <span aria-hidden="true"
                    className="mt-[1.08em] h-px w-4 shrink-0 bg-gradient-to-r from-[var(--gold)]/75 to-[var(--gold)]/25" />
                  <span className="verdict-text font-ziwei-serif text-[21px] font-medium leading-[1.9] tracking-[0.03em] text-[var(--text)] sm:text-[23px]">
                    {highlightKeywords(line)}
                  </span>
                </p>
              ))}
            </div>
          </div>
          <span aria-hidden="true"
            className="seal answer-seal mt-1 flex h-7 w-7 shrink-0 items-center justify-center text-[15px] leading-none">
            观
          </span>
        </div>

        {/* ② 再做直白的讲解：引言式大字排版，读起来是讲解不是注脚 */}
        {summaryPlain && (
          <div className="answer-rise explain-block mt-8"
            style={{ "--d": `${300 + lines.length * 120}ms` } as CSSProperties}>
            <CardSectionLabel label="解释" />
            <p className="explain-text mt-3.5 text-[15px] leading-[1.95] tracking-[0.01em] text-[var(--text)]/90 sm:text-base">
              {summaryPlain}
            </p>
          </div>
        )}

        {/* ③ 要点讲解等卡内内容（要点行自带依次入场） */}
        {hasChildren && <div className="conclusion-children mt-8">{children}</div>}
      </div>
    </div>
  );
}
