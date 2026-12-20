// 新用户功能引导：首次进入分步走一遍核心流程
// （排盘 → 看命盘 → 对话解读 → 工具菜单 → 时间层 → 大脑模式），
// 聚光灯高亮对应区域，可跳过、可上一步，完成后不再打扰，
// 可在账号管理（设置）或页眉「引导」按钮重看。
//
// 完成状态：登录用户按账号保存（storage 的 tour 类，同步服务端）；
// 游客存本机 localStorage（不记任何命盘/出生信息），同会话内
// 游客看完后注册登录会把完成状态带进新账号，不再重复打扰。

import { useEffect, useLayoutEffect, useRef, useState } from "react";

const GUEST_TOUR_KEY = "guanxing-tour-done-v1";
let guestTourDoneThisSession = false;

export function guestTourDone(): boolean {
  try {
    return localStorage.getItem(GUEST_TOUR_KEY) === "1";
  } catch { return guestTourDoneThisSession; }
}
export function markGuestTourDone(): void {
  guestTourDoneThisSession = true;
  try { localStorage.setItem(GUEST_TOUR_KEY, "1"); } catch { /* 本会话内仍生效 */ }
}
export const guestTourDoneInSession = () => guestTourDoneThisSession;

export interface TourStepDef {
  /** 高亮目标的 data-tour 值；找不到目标时卡片居中展示（内容照样讲清）。 */
  target: string;
  title: string;
  body: string;
}

export const TOUR_STEPS: TourStepDef[] = [
  {
    target: "cast-form",
    title: "第一步 · 排盘",
    body: "入口有三模式：单人排盘、双人合盘、师承模式。排盘输入出生日期、时间和性别（城市用于真太阳时校正），出生信息默认不保存；师承模式是独立教学空间，点即进入案例库与基础、进阶、专题课程，无需先排盘。",
  },
  {
    target: "chart",
    title: "第二步 · 看命盘",
    body: "十二宫命盘常驻在这里。点任意宫位会出菜单：解读此宫、飞星模拟、追踪星曜因果链；盘下有格局徽章和生年四化。解读时涉及的宫位会在盘面上同步亮起标注。",
  },
  {
    target: "chat",
    title: "第三步 · 对话解读",
    body: "对着命盘直接提问，或点下方常用入口（今日运势、命盘分析、流年）。回答先给结论、再展开关键点、最后附图谱依据原文，点关键点盘面同步标注因果。",
  },
  {
    target: "tools",
    title: "第四步 · 工具菜单",
    body: "输入框旁的「+」里是全部专业工具，按解读 / 运势 / 推演 / 决策 / 实战 / 留存 / 研习分组，结果以卡片进入对话流；也可以直接打字触发，如「一事一断」。师承模式不在工具卡里：点页眉「师承」或入口三模式进入独立教学空间。",
  },
  {
    target: "time-layer",
    title: "第五步 · 时间层",
    body: "命盘上方默认「三派结合」分析：三合看结构、星曜看表现、四化看变化性质、飞星看变化路径、限年看什么时候被触动，综合裁决，点三合/飞星/四化只是侧重加权、另两派仍同看。下方时间层横条可切换大限 → 流年 → 流月 → 流日 → 流时：先选大限，流年只列这十年内逐年；叠运守时间不越级，大限定气候、流年定触发、流月流日流时只定窗口强弱。点选即把该层四化叠加到盘面，也可点「解读此层」在对话里展开。",
  },
  {
    target: "brain",
    title: "第六步 · 大脑模式",
    body: "所有解读都先按实际看盘七步规划（定问题→定主问宫并以该宫为中心找三方四正→先读宫内星曜组合再合看四宫→标生年四化再分层运限四化→飞星追从哪来到哪里→叠大限流年→结论连依据），口诀是「三合看结构，星曜看表现，四化看变化性质，飞星看变化路径，限年看什么时候被触动」；答案下方是「推演舞台」，默认折叠不占版面，点「展开推演」看星轨七步，点任意一步（或推演播放）该步标注直接投影到左侧主命盘；证据星图就在舞台下方、同样默认折叠，点开在卡内看、也可点「全屏」（全屏含本步明细：四宫、四化账本、飞星路径、限年条件判断与完整性自检），星图随步分层展开节点与关系，点节点看断语/古籍/笔记原文、点宫位节点同步投影主盘；开启大脑模式另显式给出七步判语、分步权衡、置信度与案例类比；点「双版对比」可让同一问题出原模式与大脑模式两版并排，你来投票判好坏。引导到这里，开始用吧。",
  },
];

interface Rect { top: number; left: number; width: number; height: number }

const CARD_W = 348;
const CARD_H_EST = 216;

function measureTarget(target: string): Rect | null {
  const el = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return null;
  const pad = 6;
  const top = Math.max(4, r.top - pad);
  const left = Math.max(4, r.left - pad);
  return {
    top,
    left,
    width: Math.min(r.width + pad * 2, window.innerWidth - left - 4),
    height: Math.min(r.height + pad * 2, window.innerHeight - top - 4),
  };
}

export function TourOverlay({ step, total, def, nextLabel, extraAction, onNext, onBack, onSkip }: {
  step: number;
  total: number;
  def: TourStepDef;
  nextLabel: string;
  /** 第一步可选的次要动作（如「用示例盘走完引导」）。 */
  extraAction?: { label: string; run: () => void } | null;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}) {
  const [rect, setRect] = useState<Rect | null>(null);
  const [cardH, setCardH] = useState(CARD_H_EST);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  // 每步先把目标滚进视野，再量位置；窗口变化/滚动时跟随重测
  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-tour="${def.target}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const update = () => setRect(measureTarget(def.target));
    update();
    const t1 = setTimeout(update, 120);
    const t2 = setTimeout(update, 380);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      clearTimeout(t1); clearTimeout(t2);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [def.target, step]);

  useLayoutEffect(() => {
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [step, rect]);

  useEffect(() => { nextRef.current?.focus(); }, [step]);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onSkip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSkip]);

  const vw = typeof window !== "undefined" ? window.innerWidth : 390;
  const vh = typeof window !== "undefined" ? window.innerHeight : 700;
  const cardW = Math.min(CARD_W, vw - 24);
  let cardTop: number;
  let cardLeft = (vw - cardW) / 2;
  if (rect) {
    cardLeft = Math.min(Math.max(12, rect.left), Math.max(12, vw - cardW - 12));
    const below = vh - (rect.top + rect.height);
    if (below >= cardH + 18) cardTop = rect.top + rect.height + 12;
    else if (rect.top >= cardH + 18) cardTop = rect.top - cardH - 12;
    else cardTop = Math.max(12, vh - cardH - 16);
  } else {
    cardTop = Math.max(12, (vh - cardH) / 2);
  }

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true"
      aria-label={`功能引导第 ${step + 1} 步，共 ${total} 步：${def.title}`}>
      {/* 遮罩：有目标时用聚光灯挖洞高亮，无目标时整屏压暗 */}
      {rect ? (
        <div aria-hidden="true" className="pointer-events-none absolute rounded-xl border-2 border-[var(--gold)] transition-all duration-300"
          style={{
            top: rect.top, left: rect.left, width: rect.width, height: rect.height,
            boxShadow: "0 0 0 9999px rgba(4,4,6,0.66), 0 0 18px 2px color-mix(in srgb, var(--gold) 45%, transparent)",
          }} />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-[rgba(4,4,6,0.66)]" />
      )}
      <div ref={cardRef}
        className="absolute rounded-2xl border border-[var(--gold)]/70 bg-[var(--surface)] p-4 shadow-2xl transition-all duration-300"
        style={{ top: cardTop, left: cardLeft, width: cardW }}>
        <p className="flex items-center justify-between gap-2">
          <span className="font-ziwei-serif text-base font-black text-[var(--gold)]">{def.title}</span>
          <span className="text-[12px] tabular-nums text-[var(--dim)]">{step + 1} / {total}</span>
        </p>
        <p className="mt-1.5 text-sm leading-6">{def.body}</p>
        <div className="mt-3 flex items-center gap-1.5" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <span key={i}
              className={`h-1.5 rounded-full transition-all ${i === step
                ? "w-5 bg-[var(--gold)]" : i < step ? "w-1.5 bg-[var(--gold)]/60" : "w-1.5 bg-[var(--border)]"}`} />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={onSkip}
            className="rounded-full px-2 py-1.5 text-[13px] text-[var(--dim)] underline underline-offset-4 hover:text-[var(--text)]">
            跳过引导
          </button>
          <span className="flex-1" />
          {extraAction && (
            <button type="button" onClick={extraAction.run}
              className="rounded-full border border-[var(--gold)]/70 px-3 py-1.5 text-[13px] font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)]">
              {extraAction.label}
            </button>
          )}
          {step > 0 && (
            <button type="button" onClick={onBack}
              className="rounded-full border border-[var(--border)] px-3.5 py-1.5 text-[13px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
              上一步
            </button>
          )}
          <button type="button" ref={nextRef} onClick={onNext}
            className="rounded-full bg-[var(--gold)] px-4 py-1.5 text-sm font-bold text-[var(--on-accent)]">
            {nextLabel}
          </button>
        </div>
        <p className="mt-2 text-[11px] text-[var(--dim)]">
          完成后不再弹出；之后可在账号管理或页眉「?」里重看。
        </p>
      </div>
    </div>
  );
}

/** 第一步点「我来排盘」后收起遮罩的等待条：排盘完成自动继续下一步。 */
export function TourWaitingChip({ onSkip }: { onSkip: () => void }) {
  return (
    <div role="status"
      className="fixed inset-x-0 bottom-safe-offset-4 z-[70] flex justify-center px-4">
      <p className="flex items-center gap-2.5 rounded-full border border-[var(--gold)]/70 bg-[var(--surface)] py-1.5 pl-4 pr-1.5 text-[13px] shadow-2xl">
        <span><b className="text-[var(--gold)]">功能引导 1/{TOUR_STEPS.length}</b> · 排好盘后自动继续</span>
        <button type="button" onClick={onSkip}
          className="rounded-full border border-[var(--border)] px-3 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
          跳过
        </button>
      </p>
    </div>
  );
}
