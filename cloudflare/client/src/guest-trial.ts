// 游客体验一次：游客可排盘并完成一次完整解读，之后引导注册/登录。
//
// - 「一次完整解读」= 一轮解读类接口调用（对话追问、命盘分析、合盘分析、
//   多流派/会诊/一事一断、时间层解读，以及工具卡生成的解读报告等）。
//   排盘（castChart）、时间轴与时间层叠加（不解读）、定盘校正不计次，
//   游客排盘后可先看盘面再决定把这一次用在哪个问题上。
// - 师承模式案例库（mentorLibrary）是图谱教学内容浏览、无个人解读，
//   不计次；课程实例解读（mentorLesson，含 AI 成文）与问老师答疑
//   （mentorAsk）计入这一次。
// - 同一轮并行调用（如双版对比同时跑两版）算一次；解读失败不扣次，可重试。
// - 用完标记只存本机 localStorage（不存任何命盘/出生信息）；游客的账本、
//   档案、日记等数据只放内存（见 storage.ts），刷新或离开即消失，不保存。
// - 登录用户不受限：只有游客模式开启时才计次拦截。

const TRIAL_KEY = "guanxing-guest-trial-v1";

/** 解读类 action：游客模式下计入「一次完整解读」。 */
const READING_ACTIONS = new Set([
  "generateReport", "explainNode", "askGraph", "explainPalace",
  "analyzeTopic", "analyzeHeming", "dailyFortune", "askAgent",
  "analyzeYingqi", "compareSchools", "flyingStars", "decisionSandbox",
  "chooseDay", "fortuneWarnings", "jiTrace", "oneMatter", "verifyDuanyu",
  "relationshipTimeline", "morningReport", "consultMasters", "patternAtlas",
  "sihuaChain", "yingqiMonthly", "decadeHandover", "careerMap",
  "wealthCycle", "healthMap", "familyTree", "nobleRadar", "annualReport",
  "mentorLesson", "mentorAsk", "moodDiaryDay", "forkSimulator", "yearlyTheater",
]);

export function isReadingAction(name: string, args: unknown): boolean {
  if (name === "timeLayers")
    return typeof args === "object" && args !== null
      && (args as { interpret?: unknown }).interpret === true;
  return READING_ACTIONS.has(name);
}

export type GuestTrialEvent = "consumed" | "blocked";
type Listener = (event: GuestTrialEvent) => void;
const listeners = new Set<Listener>();

export function subscribeGuestTrial(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
const notify = (event: GuestTrialEvent) => {
  for (const fn of listeners) fn(event);
};

/** 本机游客体验是否已用完（只记是否用过，不记任何命盘信息）。 */
export function guestTrialUsed(): boolean {
  try {
    const raw = localStorage.getItem(TRIAL_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { used?: unknown };
    return parsed.used === true;
  } catch { return false; }
}

function markGuestTrialUsed(): void {
  try {
    localStorage.setItem(TRIAL_KEY, JSON.stringify({ used: true, usedAt: Date.now() }));
  } catch { /* 忽略：本次会话内仍由内存状态拦截 */ }
}

let guestMode = false;
let inFlight = 0;
let batchSucceeded = false;

/** 进入/离开游客模式时调用；登录用户始终为 false，不受限。 */
export function setGuestMode(on: boolean): void {
  guestMode = on;
  if (!on) { inFlight = 0; batchSucceeded = false; }
}
export const isGuestMode = () => guestMode;

export interface GuestReadingTicket { guest: boolean }

/**
 * 解读类调用前登记。非游客返回不计次的票；游客已用完则抛错拦截
 * （并通知界面弹出注册/登录引导）；同一轮并行调用共用这一次。
 */
export function beginGuestReading(): GuestReadingTicket {
  if (!guestMode) return { guest: false };
  if (inFlight === 0 && guestTrialUsed()) {
    notify("blocked");
    throw new Error("游客的一次完整解读已完成，注册或登录后可继续使用。");
  }
  inFlight += 1;
  return { guest: true };
}

/** 解读类调用结束后结算：整轮至少一次成功才扣掉游客体验，失败可重试。 */
export function endGuestReading(ticket: GuestReadingTicket, ok: boolean): void {
  if (!ticket.guest) return;
  if (ok) batchSucceeded = true;
  inFlight = Math.max(0, inFlight - 1);
  if (inFlight > 0) return;
  const succeeded = batchSucceeded;
  batchSucceeded = false;
  if (succeeded && !guestTrialUsed()) {
    markGuestTrialUsed();
    notify("consumed");
  }
}
