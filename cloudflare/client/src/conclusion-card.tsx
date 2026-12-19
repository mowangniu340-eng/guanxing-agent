// 核心结论卡（对话三层回答与各期工具卡共用同一呈现）：
// 专业判语按分号/句号分行排版，星曜与四化关键词金色标签高亮（化忌朱砂色），
// 细线分隔，说人话弱化为小字注脚；深色墨底 + 金色细线的高级质感。
import { Children, type ReactNode } from "react";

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

/** 把判语里的星曜/四化关键词渲染成金色小标签，其余文字原样。 */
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
        className={`mx-px whitespace-nowrap rounded-[4px] border px-1 py-px align-baseline text-[0.92em] font-bold tracking-normal ${isJi
          ? "border-[#d4655a]/55 bg-[#d4655a]/10 text-[#eba79e]"
          : "border-[#c9a86a]/45 bg-[#c9a86a]/10 text-[#e6cd96]"}`}>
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

export function ConclusionCard({ summary, summaryPlain, className = "", children }: {
  summary: string;
  summaryPlain?: string;
  className?: string;
  /** 卡内附加内容（如各期工具卡的关键点列表），渲染在说人话注脚之后。 */
  children?: ReactNode;
}) {
  const lines = verdictLines(summary);
  return (
    <div className={`rounded-2xl border border-[#c9a86a]/35 px-5 py-5 shadow-[inset_0_1px_0_rgba(230,205,150,0.16),0_12px_32px_rgba(0,0,0,0.35)] [background:linear-gradient(160deg,#1b2442_0%,#141c33_55%,#10182c_100%)] ${className}`}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rotate-45 bg-[var(--gold)]" />
        <p className="shrink-0 text-[11px] font-bold tracking-[0.42em] text-[var(--gold)]">核心结论</p>
        <span aria-hidden="true"
          className="h-px flex-1 bg-gradient-to-r from-[#c9a86a]/55 via-[#c9a86a]/20 to-transparent" />
      </div>

      <div className="mt-4 space-y-2">
        {lines.map((line, i) => (
          <p key={i} className="flex items-start gap-3">
            <span aria-hidden="true" className="mt-[0.92em] h-px w-3.5 shrink-0 bg-[#c9a86a]/60" />
            <span className="font-ziwei-serif text-[17px] font-medium leading-[1.85] tracking-[0.03em] text-[#f2e9d5] sm:text-[18px]">
              {highlightKeywords(line)}
            </span>
          </p>
        ))}
      </div>

      {summaryPlain && (
        <>
          <div aria-hidden="true"
            className="mt-5 h-px bg-gradient-to-r from-transparent via-[#c9a86a]/35 to-transparent" />
          <div className="mt-3.5 flex items-start gap-2.5">
            <span className="shrink-0 pt-[3px] text-[10px] font-bold tracking-[0.32em] text-[#c9a86a]/75">
              说人话
            </span>
            <p className="text-[12.5px] leading-6 tracking-[0.01em] text-[var(--dim)]">
              {summaryPlain}
            </p>
          </div>
        </>
      )}

      {Children.toArray(children).length > 0 && <div className="mt-4">{children}</div>}
    </div>
  );
}
