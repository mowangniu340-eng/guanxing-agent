// 管理员运营观测（CF/D1 版）：匿名行为埋点 + 管理员聚合查询。
// 隐私红线：只存受控枚举（事件类型/分类/标签/分档）与计数，
// 绝不存出生日期时辰出生地、问题/回答全文、命盘、账本断语；
// 匿名 session id 入库前 SHA-256 哈希；登录用户只记 user_id 供
// 管理员看每用户活跃计数；事件保留 180 天，超期自动清理。
// 埋点失败不影响主流程（前端静默、服务端校验拒绝不抛错给业务）。

export const ANALYTICS_EVENT_TYPES = new Set([
  "register", "login", "guest_enter", "chart_cast", "question_submit",
  "answer_complete", "answer_failed", "keypoint_expand", "ledger_save",
  "ledger_review", "tool_open", "theme_switch", "external_click",
]);

// category 受控枚举：问题分类 / 功能域，不接受任意文本。
const CATEGORIES = new Set([
  "", "general", "career", "wealth", "love", "health", "family", "timing",
  "heming", "overview", "yearly", "decadal", "pattern", "auth", "guest",
  "chart", "answer", "ledger", "tool", "theme", "external",
]);
// value_bucket 受控枚举：字数档 / 耗时档，不存原文与精确值。
const VALUE_BUCKETS = new Set([
  "", "lt10", "10_30", "31_80", "81_200", "gt200",
  "lt3s", "3_10s", "10_30s", "30_60s", "gt60s",
]);
const PLATFORMS = new Set(["cloudflare", "space", "web"]);
const DEVICES = new Set(["mobile", "tablet", "desktop", "unknown"]);
// label 只允许小写标识符字符集（工具 key / 主题 id / 登录方式 /
// 回答模式 / 回访结果等），长度上限 48，杜绝把自由文本塞进埋点。
const LABEL_RE = /^[a-z0-9][a-z0-9_:\-]{0,47}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_RE = /^[A-Za-z0-9_\-]{8,64}$/;

export const ANALYTICS_RETENTION_DAYS = 180;
const MAX_BATCH = 50;
const MAX_EVENT_COUNT = 100;

const encoder = new TextEncoder();
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Asia/Shanghai 日期（UTC+8，无夏令时）：埋点 day 口径。 */
export function shanghaiDay(now = Date.now()) {
  return new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
function dayOffset(day, offsetDays) {
  const t = Date.parse(`${day}T00:00:00Z`) + offsetDays * 24 * 60 * 60 * 1000;
  return new Date(t).toISOString().slice(0, 10);
}

let schemaReady = null;
export function ensureAnalyticsSchema(db) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await db.batch([
        db.prepare(`CREATE TABLE IF NOT EXISTS analytics_events(
          id TEXT PRIMARY KEY,
          event_type TEXT NOT NULL,
          session_id_hash TEXT NOT NULL,
          user_id TEXT,
          platform TEXT NOT NULL DEFAULT 'cloudflare',
          device TEXT NOT NULL DEFAULT 'unknown',
          category TEXT NOT NULL DEFAULT '',
          label TEXT NOT NULL DEFAULT '',
          value_bucket TEXT NOT NULL DEFAULT '',
          event_count INTEGER NOT NULL DEFAULT 1,
          created_at INTEGER NOT NULL,
          day TEXT NOT NULL)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_analytics_day
          ON analytics_events(day)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_analytics_type_day
          ON analytics_events(event_type, day)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_analytics_user
          ON analytics_events(user_id)`),
      ]);
    })().catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

// 180 天保留清理：上报/查询时顺带执行，进程内节流（每小时至多一次），
// 清理失败静默（下次再试），不影响上报与查询结果。
let lastCleanupAt = 0;
async function cleanupOldEvents(db) {
  const now = Date.now();
  if (now - lastCleanupAt < 60 * 60 * 1000) return;
  lastCleanupAt = now;
  try {
    const cutoff = dayOffset(shanghaiDay(now), -ANALYTICS_RETENTION_DAYS);
    await db.prepare("DELETE FROM analytics_events WHERE day < ?")
      .bind(cutoff).run();
  } catch { lastCleanupAt = 0; }
}

function sanitizeEvent(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const id = String(raw.id ?? "");
  const eventType = String(raw.event_type ?? raw.eventType ?? "");
  const sessionId = String(raw.session_id ?? raw.sessionId ?? "");
  const category = String(raw.category ?? "");
  const label = String(raw.label ?? "");
  const valueBucket = String(raw.value_bucket ?? raw.valueBucket ?? "");
  const platform = String(raw.platform ?? "cloudflare");
  const device = String(raw.device ?? "unknown");
  if (!UUID_RE.test(id)) return null;
  if (!ANALYTICS_EVENT_TYPES.has(eventType)) return null;
  if (!SESSION_RE.test(sessionId)) return null;
  if (!CATEGORIES.has(category)) return null;
  if (label !== "" && !LABEL_RE.test(label)) return null;
  if (!VALUE_BUCKETS.has(valueBucket)) return null;
  if (!PLATFORMS.has(platform) || !DEVICES.has(device)) return null;
  let count = Math.floor(Number(raw.event_count ?? raw.eventCount ?? 1));
  if (!Number.isFinite(count) || count < 1) count = 1;
  if (count > MAX_EVENT_COUNT) count = MAX_EVENT_COUNT;
  return { id, eventType, sessionId, category, label, valueBucket,
    platform, device, count };
}

/**
 * 批量上报。user 为已登录用户（actions 层用 token 解析），无则游客。
 * 返回 { status, ok, accepted, inserted, duplicates, rejected }：
 * 非法事件逐条拒绝计数；整批全非法返回 400；重复 UUID 靠主键
 * INSERT OR IGNORE 防重，inserted 只计真正落库条数。
 */
export async function trackAnalyticsEvents(db, user, args) {
  if (!db) return { status: 503, ok: false, error: "埋点存储未绑定。" };
  const rawEvents = Array.isArray(args?.events) ? args.events : null;
  if (!rawEvents) return { status: 400, ok: false, error: "events 必须是数组。" };
  await ensureAnalyticsSchema(db);
  await cleanupOldEvents(db);
  const batch = rawEvents.slice(0, MAX_BATCH);
  let rejected = rawEvents.length - batch.length;
  const valid = [];
  for (const raw of batch) {
    const ev = sanitizeEvent(raw);
    if (ev) valid.push(ev); else rejected += 1;
  }
  if (!valid.length) {
    return { status: 400, ok: false, error: "没有合法的埋点事件。",
      accepted: 0, inserted: 0, duplicates: 0, rejected };
  }
  const now = Date.now();
  const day = shanghaiDay(now);
  const userId = user?.id ?? null;
  const statements = [];
  for (const ev of valid) {
    statements.push(db.prepare(
      `INSERT OR IGNORE INTO analytics_events(
        id,event_type,session_id_hash,user_id,platform,device,
        category,label,value_bucket,event_count,created_at,day)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(ev.id, ev.eventType, await sha256Hex(ev.sessionId), userId,
        ev.platform, ev.device, ev.category, ev.label, ev.valueBucket,
        ev.count, now, day));
  }
  const results = await db.batch(statements);
  const inserted = (results || [])
    .reduce((sum, r) => sum + (r?.meta?.changes ?? 0), 0);
  return { status: 200, ok: true, accepted: valid.length, inserted,
    duplicates: valid.length - inserted, rejected };
}

const DURATION_MIDPOINT_SEC = {
  lt3s: 1.5, "3_10s": 6.5, "10_30s": 20, "30_60s": 45, gt60s: 75,
};
function durationBucketLabel(avgSec) {
  if (avgSec === null) return "暂无数据";
  if (avgSec < 3) return "3秒内档";
  if (avgSec < 10) return "3–10秒档";
  if (avgSec < 30) return "10–30秒档";
  if (avgSec < 60) return "30–60秒档";
  return "60秒以上档";
}

const num = (v) => Number(v ?? 0) || 0;

/**
 * 管理员运营聚合（调用方已校验 role=admin）。
 * 口径：活跃=匿名会话去重；总览计数给今日/近7日/保留期累计；
 * 漏斗近30日会话去重；趋势近14日；每用户计数供用户列表合并。
 * 不返回密码哈希/盐/token/session 原文。
 */
export async function adminAnalytics(db) {
  await ensureAnalyticsSchema(db);
  await cleanupOldEvents(db);
  const today = shanghaiDay();
  const weekStart = dayOffset(today, -6);
  const funnelStart = dayOffset(today, -29);
  const trendStart = dayOffset(today, -13);

  const [userTotal, overview, funnelRows, clickRows, trendRows,
    userRows, durationRows] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS n FROM users").first()
      .catch(() => ({ n: 0 })),
    db.prepare(`SELECT
      COUNT(DISTINCT CASE WHEN day = ? THEN session_id_hash END) AS today_sessions,
      COUNT(DISTINCT CASE WHEN day >= ? THEN session_id_hash END) AS week_sessions,
      COUNT(DISTINCT CASE WHEN day = ? AND user_id IS NULL THEN session_id_hash END) AS today_guest_sessions,
      COUNT(DISTINCT CASE WHEN day >= ? AND user_id IS NULL THEN session_id_hash END) AS week_guest_sessions,
      COALESCE(SUM(CASE WHEN event_type = 'chart_cast' AND day = ? THEN event_count END), 0) AS today_casts,
      COALESCE(SUM(CASE WHEN event_type = 'chart_cast' AND day >= ? THEN event_count END), 0) AS week_casts,
      COALESCE(SUM(CASE WHEN event_type = 'chart_cast' THEN event_count END), 0) AS total_casts,
      COALESCE(SUM(CASE WHEN event_type = 'question_submit' AND day = ? THEN event_count END), 0) AS today_questions,
      COALESCE(SUM(CASE WHEN event_type = 'question_submit' AND day >= ? THEN event_count END), 0) AS week_questions,
      COALESCE(SUM(CASE WHEN event_type = 'question_submit' THEN event_count END), 0) AS total_questions,
      COALESCE(SUM(CASE WHEN event_type = 'answer_complete' AND day >= ? THEN event_count END), 0) AS week_answer_complete,
      COALESCE(SUM(CASE WHEN event_type = 'answer_complete' AND label = 'ai' AND day >= ? THEN event_count END), 0) AS week_answer_ai,
      COALESCE(SUM(CASE WHEN event_type = 'answer_failed' AND day >= ? THEN event_count END), 0) AS week_answer_failed,
      COALESCE(SUM(CASE WHEN event_type = 'register' AND day >= ? THEN event_count END), 0) AS week_registers,
      COALESCE(SUM(CASE WHEN event_type = 'login' AND day >= ? THEN event_count END), 0) AS week_logins
      FROM analytics_events`)
      .bind(today, weekStart, today, weekStart, today, weekStart,
        today, weekStart, weekStart, weekStart, weekStart, weekStart,
        weekStart).first(),
    db.prepare(`SELECT event_type,
        COUNT(DISTINCT session_id_hash) AS sessions,
        COALESCE(SUM(event_count), 0) AS events
      FROM analytics_events
      WHERE day >= ? AND event_type IN
        ('guest_enter','chart_cast','question_submit','ledger_save','ledger_review')
      GROUP BY event_type`).bind(funnelStart).all(),
    db.prepare(`SELECT event_type, label,
        COALESCE(SUM(event_count), 0) AS n
      FROM analytics_events
      WHERE day >= ? AND event_type IN
        ('tool_open','external_click','theme_switch','keypoint_expand')
      GROUP BY event_type, label ORDER BY n DESC LIMIT 30`)
      .bind(funnelStart).all(),
    db.prepare(`SELECT day,
        COUNT(DISTINCT session_id_hash) AS sessions,
        COALESCE(SUM(CASE WHEN event_type = 'question_submit'
          THEN event_count END), 0) AS questions,
        COALESCE(SUM(CASE WHEN event_type = 'chart_cast'
          THEN event_count END), 0) AS casts
      FROM analytics_events WHERE day >= ? GROUP BY day ORDER BY day ASC`)
      .bind(trendStart).all(),
    db.prepare(`SELECT user_id,
        MAX(created_at) AS last_active_at,
        COALESCE(SUM(CASE WHEN event_type = 'chart_cast' THEN event_count END), 0) AS casts,
        COALESCE(SUM(CASE WHEN event_type = 'question_submit' THEN event_count END), 0) AS questions,
        COALESCE(SUM(CASE WHEN event_type = 'ledger_save' THEN event_count END), 0) AS ledger_saves,
        COALESCE(SUM(CASE WHEN event_type = 'ledger_review' THEN event_count END), 0) AS ledger_reviews,
        COALESCE(SUM(CASE WHEN event_type = 'login' THEN event_count END), 0) AS logins
      FROM analytics_events WHERE user_id IS NOT NULL
      GROUP BY user_id ORDER BY last_active_at DESC LIMIT 500`).all(),
    db.prepare(`SELECT value_bucket,
        COALESCE(SUM(event_count), 0) AS n
      FROM analytics_events
      WHERE day >= ? AND event_type IN ('answer_complete','answer_failed')
        AND value_bucket <> ''
      GROUP BY value_bucket`).bind(weekStart).all(),
  ]);

  const o = overview || {};
  const weekComplete = num(o.week_answer_complete);
  const weekAi = num(o.week_answer_ai);
  const weekFailed = num(o.week_answer_failed);
  const answerTotal = weekComplete + weekFailed;

  let durationWeighted = 0, durationCount = 0;
  for (const r of durationRows?.results || []) {
    const mid = DURATION_MIDPOINT_SEC[r.value_bucket];
    if (mid) { durationWeighted += mid * num(r.n); durationCount += num(r.n); }
  }
  const avgDurationSec = durationCount
    ? Math.round((durationWeighted / durationCount) * 10) / 10 : null;

  const funnelMap = new Map((funnelRows?.results || [])
    .map((r) => [r.event_type, r]));
  const funnelStages = [
    ["guest_enter", "游客进入"], ["chart_cast", "完成排盘"],
    ["question_submit", "提交提问"], ["ledger_save", "记入账本"],
    ["ledger_review", "账本回访"],
  ];
  let prevSessions = null, firstSessions = null;
  const funnel = funnelStages.map(([type, label]) => {
    const sessions = num(funnelMap.get(type)?.sessions);
    if (firstSessions === null) firstSessions = sessions;
    const row = {
      eventType: type, label, sessions,
      events: num(funnelMap.get(type)?.events),
      conversionFromPrev: prevSessions
        ? Math.round((sessions / prevSessions) * 1000) / 10 : null,
      conversionFromFirst: firstSessions
        ? Math.round((sessions / firstSessions) * 1000) / 10 : null,
    };
    prevSessions = sessions;
    return row;
  });

  const clickTotal = (clickRows?.results || [])
    .reduce((s, r) => s + num(r.n), 0);
  const clicks = (clickRows?.results || []).map((r) => ({
    eventType: r.event_type, label: r.label, count: num(r.n),
    share: clickTotal ? Math.round((num(r.n) / clickTotal) * 1000) / 10 : 0,
  }));

  const trendMap = new Map((trendRows?.results || []).map((r) => [r.day, r]));
  const trend = Array.from({ length: 14 }, (_, i) => {
    const day = dayOffset(trendStart, i);
    const r = trendMap.get(day);
    return { day, sessions: num(r?.sessions),
      questions: num(r?.questions), casts: num(r?.casts) };
  });

  return {
    ok: true, error: "", generatedAt: Date.now(),
    retentionDays: ANALYTICS_RETENTION_DAYS, today,
    overview: {
      registeredUsers: num(userTotal?.n),
      todaySessions: num(o.today_sessions),
      weekSessions: num(o.week_sessions),
      todayGuestSessions: num(o.today_guest_sessions),
      weekGuestSessions: num(o.week_guest_sessions),
      todayCasts: num(o.today_casts), weekCasts: num(o.week_casts),
      totalCasts: num(o.total_casts),
      todayQuestions: num(o.today_questions),
      weekQuestions: num(o.week_questions),
      totalQuestions: num(o.total_questions),
      weekRegisters: num(o.week_registers),
      weekLogins: num(o.week_logins),
      weekAnswerComplete: weekComplete,
      weekAnswerAi: weekAi,
      weekAnswerFailed: weekFailed,
      // AI 成文率：mode=ai 完成数 /（完成+失败）；模板回退不算 AI 成功
      aiSuccessRate: answerTotal
        ? Math.round((weekAi / answerTotal) * 1000) / 10 : null,
      answerSuccessRate: answerTotal
        ? Math.round((weekComplete / answerTotal) * 1000) / 10 : null,
      avgDurationSec,
      avgDurationBucket: durationBucketLabel(avgDurationSec),
    },
    funnel, clicks, trend,
    users: (userRows?.results || []).map((r) => ({
      userId: r.user_id, lastActiveAt: num(r.last_active_at) || null,
      chartCasts: num(r.casts), questions: num(r.questions),
      ledgerSaves: num(r.ledger_saves),
      ledgerReviews: num(r.ledger_reviews), logins: num(r.logins),
    })),
  };
}
