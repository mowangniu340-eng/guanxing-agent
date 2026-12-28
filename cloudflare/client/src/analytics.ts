// 运营埋点（CF 版）：匿名 session + 队列批量上报，失败静默。
// 只上报受控枚举：事件类型/分类/标签/字数与耗时分档 + 计数。
// 绝不采集出生日期时辰出生地、问题/回答全文、命盘、账本断语；
// session id 为本机随机 UUID，服务端哈希后存储；游客匿名聚合，
// 登录后事件带账号 token 由服务端记 user_id（供管理员看活跃计数）。
import { getToken } from "./storage";

export type AnalyticsEventType =
  | "session_enter" | "register" | "login" | "guest_enter" | "chart_cast" | "question_submit"
  | "answer_complete" | "answer_failed" | "keypoint_expand" | "ledger_save"
  | "ledger_review" | "tool_open" | "theme_switch" | "external_click"
  | "guest_blocked" | "archive_save";

interface QueuedEvent {
  id: string;
  event_type: AnalyticsEventType;
  session_id: string;
  platform: "cloudflare";
  device: "mobile" | "tablet" | "desktop";
  category: string;
  label: string;
  value_bucket: string;
  source: string;
  medium: string;
  campaign: string;
  referrer_bucket: string;
  event_count: number;
  attempts: number;
}

const SESSION_KEY = "guanxing-analytics-session";
const ATTRIBUTION_KEY = "guanxing-analytics-first-touch";
const SESSION_ENTER_KEY = "guanxing-analytics-session-entered";
const FLUSH_INTERVAL_MS = 5000;
const FLUSH_AT_COUNT = 20;
const MAX_ATTEMPTS = 3;

let sessionId = "";
function getSessionId(): string {
  if (sessionId) return sessionId;
  try {
    sessionId = localStorage.getItem(SESSION_KEY) ?? "";
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(sessionId)) {
      sessionId = crypto.randomUUID();
      localStorage.setItem(SESSION_KEY, sessionId);
    }
  } catch {
    if (!sessionId) sessionId = crypto.randomUUID();
  }
  return sessionId;
}


interface Attribution {
  source: string; medium: string; campaign: string; referrer_bucket: string;
}
const DIRECT_ATTRIBUTION: Attribution = {
  source: "direct", medium: "", campaign: "", referrer_bucket: "direct",
};
function cleanAttributionPart(v: string | null): string {
  const s = String(v ?? "").trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{0,31}$/.test(s) ? s : "";
}
function referrerBucket(): string {
  try {
    if (!document.referrer) return "direct";
    const host = new URL(document.referrer).hostname.toLowerCase();
    if (host === location.hostname) return "direct";
    if (host.includes("xiaohongshu") || host.includes("xhslink")) return "xiaohongshu";
    if (host.includes("v2ex")) return "v2ex";
    if (host.includes("github")) return "github";
    if (host.includes("qq.com") || host.includes("qzone")) return "qq";
    if (host.includes("weixin") || host.includes("wechat")) return "wechat";
    if (host.includes("douyin") || host.includes("tiktok")) return "douyin";
    if (host.includes("zhihu")) return "zhihu";
    if (host.includes("google")) return "google";
    if (host.includes("baidu")) return "baidu";
    return "other";
  } catch { return "direct"; }
}
/**
 * 首触归因：只保存清洗后的 UTM 标识与 referrer 域名档，不保存完整 URL、
 * referrer 路径或任意自由文本。首次非 direct 来源锁定，后续不覆盖。
 */
function firstTouchAttribution(): Attribution {
  try {
    const saved = localStorage.getItem(ATTRIBUTION_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<Attribution>;
      const source = cleanAttributionPart(parsed.source ?? null);
      if (source && source !== "direct") {
        return {
          source,
          medium: cleanAttributionPart(parsed.medium ?? null),
          campaign: cleanAttributionPart(parsed.campaign ?? null),
          referrer_bucket: cleanAttributionPart(parsed.referrer_bucket ?? null) || "direct",
        };
      }
    }
    const params = new URLSearchParams(location.search);
    const source = cleanAttributionPart(params.get("utm_source"));
    const ref = referrerBucket();
    const attribution: Attribution = {
      source: source || (ref !== "direct" ? ref : "direct"),
      medium: cleanAttributionPart(params.get("utm_medium")),
      campaign: cleanAttributionPart(params.get("utm_campaign")),
      referrer_bucket: ref,
    };
    if (attribution.source !== "direct") {
      localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(attribution));
    }
    return attribution;
  } catch { return DIRECT_ATTRIBUTION; }
}

function deviceOf(): QueuedEvent["device"] {
  const w = window.innerWidth || 1024;
  return w < 768 ? "mobile" : w < 1024 ? "tablet" : "desktop";
}

/** 问题字数档（只记档位，不记全文）。 */
export function lengthBucket(text: string): string {
  const n = [...String(text ?? "")].length;
  return n < 10 ? "lt10" : n <= 30 ? "10_30" : n <= 80 ? "31_80"
    : n <= 200 ? "81_200" : "gt200";
}

/** 回答耗时档（只记档位，不记精确毫秒）。 */
export function durationBucket(ms: number): string {
  return ms < 3000 ? "lt3s" : ms < 10000 ? "3_10s" : ms < 30000 ? "10_30s"
    : ms < 60000 ? "30_60s" : "gt60s";
}

/** 问题分类（本地关键词粗分，只上报分类枚举，不上报问题文本）。 */
export function questionCategory(text: string): string {
  const q = String(text ?? "");
  if (/合盘|我们|两个人|对方/.test(q)) return "heming";
  if (/事业|工作|职场|升职|跳槽|创业|官禄/.test(q)) return "career";
  if (/财|钱|收入|投资|生意|买房/.test(q)) return "wealth";
  if (/感情|婚姻|婚|桃花|恋爱|夫妻|复合|离婚/.test(q)) return "love";
  if (/健康|身体|疾病|疾厄/.test(q)) return "health";
  if (/父母|子女|孩子|家人|家族|兄弟/.test(q)) return "family";
  if (/什么时候|哪年|时机|今年|明年|流年|运势|大限|应期/.test(q)) return "timing";
  if (/格局/.test(q)) return "pattern";
  if (/命盘分析|总览|整体/.test(q)) return "overview";
  return "general";
}

const queue = new Map<string, QueuedEvent>();
let timer: ReturnType<typeof setInterval> | null = null;
let listenersBound = false;

function payloadOf(events: QueuedEvent[]): string {
  let token = "";
  try { token = getToken(); } catch { token = ""; }
  return JSON.stringify({
    action: "analyticsTrack",
    args: {
      token: token || undefined,
      events: events.map(({ attempts: _attempts, ...ev }) => ev),
    },
  });
}

function requeue(events: QueuedEvent[]): void {
  for (const ev of events) {
    if (ev.attempts >= MAX_ATTEMPTS) continue;
    const key = `${ev.event_type}|${ev.category}|${ev.label}|${ev.value_bucket}|${ev.source}|${ev.medium}|${ev.campaign}`;
    const hit = queue.get(key);
    if (hit) hit.event_count += ev.event_count;
    else queue.set(key, ev);
  }
}

/** 批量上报队列；beacon=true 时优先 sendBeacon（页面隐藏/关闭补发）。 */
export function flushAnalytics(beacon = false): void {
  try {
    if (!queue.size) return;
    const events = [...queue.values()];
    queue.clear();
    const body = payloadOf(events);
    if (beacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
      const ok = navigator.sendBeacon(
        "/api/actions", new Blob([body], { type: "application/json" }));
      if (ok) return;
    }
    void fetch("/api/actions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    }).then((r) => {
      if (!r.ok) {
        for (const ev of events) ev.attempts += 1;
        requeue(events);
      }
    }).catch(() => {
      for (const ev of events) ev.attempts += 1;
      requeue(events);
    });
  } catch { /* 埋点失败静默，不影响主流程 */ }
}

function ensureRuntime(): void {
  if (!timer) timer = setInterval(() => flushAnalytics(), FLUSH_INTERVAL_MS);
  if (listenersBound || typeof document === "undefined") return;
  listenersBound = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushAnalytics(true);
  });
  window.addEventListener("pagehide", () => flushAnalytics(true));
}

/**
 * 记一条埋点。高频同类点击按 type+category+label+分档合并计数；
 * 队列每 5 秒或累计 20 条批量上报，页面隐藏/关闭时补发。
 */
export function track(
  eventType: AnalyticsEventType,
  opts: { category?: string; label?: string; valueBucket?: string } = {},
): void {
  try {
    ensureRuntime();
    const category = opts.category ?? "";
    const label = opts.label ?? "";
    const valueBucket = opts.valueBucket ?? "";
    const attribution = firstTouchAttribution();
    const key = `${eventType}|${category}|${label}|${valueBucket}|${attribution.source}|${attribution.medium}|${attribution.campaign}`;
    const hit = queue.get(key);
    if (hit) hit.event_count += 1;
    else {
      queue.set(key, {
        id: crypto.randomUUID(),
        event_type: eventType,
        session_id: getSessionId(),
        platform: "cloudflare",
        device: deviceOf(),
        category, label, value_bucket: valueBucket,
        ...attribution,
        event_count: 1, attempts: 0,
      });
    }
    const total = [...queue.values()]
      .reduce((s, ev) => s + ev.event_count, 0);
    if (total >= FLUSH_AT_COUNT) flushAnalytics();
  } catch { /* 埋点失败静默，不影响主流程 */ }
}


/** 应用启动埋点：每个浏览器标签会话记一次入口，并锁定首触归因。 */
export function initAnalytics(): void {
  try {
    firstTouchAttribution();
    if (sessionStorage.getItem(SESSION_ENTER_KEY)) return;
    sessionStorage.setItem(SESSION_ENTER_KEY, "1");
    track("session_enter", { category: "session", label: "enter" });
  } catch { /* 埋点失败静默 */ }
}

/** 回答失败错误分类（只记类别枚举，不记错误原文/问题全文）。
    label 记 error_<kind>，运营观测按 label 分桶看根因。 */
export type AnswerErrorKind =
  | "guest_limit" | "rate_limited" | "unavailable" | "unauthorized"
  | "timeout" | "network" | "unknown";

export function classifyAnswerError(err: unknown): AnswerErrorKind {
  const e = err as { message?: unknown; status?: unknown; name?: unknown } | null;
  const msg = typeof e?.message === "string" ? e.message : String(err ?? "");
  const status = typeof e?.status === "number" ? e.status : 0;
  if (/游客的一次完整解读已完成/.test(msg)) return "guest_limit";
  if (status === 429 || /\b429\b|rate.?limit|限流|请求过于频繁|稍后再试/.test(msg))
    return "rate_limited";
  if (status === 401 || status === 403
    || /\b40[13]\b|未登录|登录已过期|unauthorized/i.test(msg))
    return "unauthorized";
  if (status === 503 || status === 502 || status === 504
    || /\b50[234]\b|service_paused|服务不可用|服务暂时|维护/.test(msg))
    return "unavailable";
  if (e?.name === "AbortError" || /timeout|timed out|超时/i.test(msg))
    return "timeout";
  if (/failed to fetch|network|连接中断|网络/i.test(msg)) return "network";
  return "unknown";
}

export const answerErrorLabel = (kind: AnswerErrorKind): string =>
  `error_${kind}`;

/** 失败时给用户看的人话（限流/不可用明确说稍后再试，不透传原始报错）。 */
export function answerErrorText(kind: AnswerErrorKind, detail = ""): string {
  if (kind === "rate_limited")
    return "现在问的人有点多，服务限流了。稍等一会儿再点下方重试，或换个问法。";
  if (kind === "unavailable")
    return "成文服务暂时不可用，稍后再试。点下方重试，或换个问法。";
  if (kind === "unauthorized")
    return "登录状态已失效，请重新登录后再问。";
  if (kind === "timeout")
    return "这一轮等太久没答上来。点下方重试，或把问题问得更具体些。";
  if (kind === "network")
    return "网络连接中断了。检查网络后点下方重试。";
  return `这一轮没答上来${detail}。点下方重试，或换个问法。`;
}
