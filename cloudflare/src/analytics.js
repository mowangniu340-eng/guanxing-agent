// 管理员运营观测 v2（CF/D1 版）：匿名行为埋点 + 管理员聚合查询。
// 隐私红线：只存受控枚举（事件类型/分类/标签/分档/清洗后的归因）与计数，
// 绝不存出生日期时辰出生地、问题/回答全文、命盘、账本断语；
// 匿名 session id 入库前 SHA-256 哈希；登录用户只记 user_id 供
// 管理员看每用户活跃计数；事件保留 180 天，超期自动清理。
// 埋点失败不影响主流程（前端静默、服务端校验拒绝不抛错给业务）。

export const ANALYTICS_EVENT_TYPES = new Set([
  "session_enter", "register", "login", "guest_enter", "chart_cast",
  "question_submit", "answer_complete", "answer_failed", "keypoint_expand",
  "ledger_save", "ledger_review", "tool_open", "theme_switch",
  "external_click", "guest_blocked", "archive_save",
]);

export const ANALYTICS_TRACKING_START_DAY = "2026-12-25";

// category 受控枚举：问题分类 / 功能域，不接受任意文本。
const CATEGORIES = new Set([
  "", "session", "general", "career", "wealth", "love", "relationship",
  "health", "family", "timing", "heming", "overview", "yearly", "decadal",
  "pattern", "auth", "guest", "chart", "answer", "ledger", "tool", "theme",
  "external", "password", "email", "github", "google", "ai", "template",
  "hit", "partial", "miss", "reference",
]);
// value_bucket 受控枚举：字数档 / 耗时档，不存原文与精确值。
const VALUE_BUCKETS = new Set([
  "", "lt10", "10_30", "31_80", "81_200", "gt200",
  "len_1_10", "len_11_30", "len_31_80", "len_81_200", "len_200_plus",
  "lt3s", "3_10s", "10_30s", "30_60s", "gt60s",
]);
const PLATFORMS = new Set(["cloudflare", "space", "web"]);
const DEVICES = new Set(["mobile", "tablet", "desktop", "unknown"]);
const REFERRER_BUCKETS = new Set([
  "", "direct", "xiaohongshu", "v2ex", "github", "qq", "wechat", "douyin",
  "zhihu", "google", "baidu", "other",
]);
const SOURCE_ALIASES = {
  xhs: "xiaohongshu", rednote: "xiaohongshu", xiaohongshu: "xiaohongshu",
  v2ex: "v2ex", github: "github", qq: "qq", qq_group: "qq",
  wechat: "wechat", wx: "wechat", douyin: "douyin", tiktok: "douyin",
  zhihu: "zhihu", google: "google", baidu: "baidu",
};
// label 只允许小写标识符字符集（工具 key / 主题 id / 登录方式 /
// 回答模式 / 回访结果等），长度上限 48，杜绝把自由文本塞进埋点。
const LABEL_RE = /^[a-z0-9][a-z0-9_:\-]{0,47}$/;
const ATTRIBUTION_RE = /^[a-z0-9][a-z0-9_\-]{0,31}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_RE = /^[A-Za-z0-9_\-]{8,64}$/;

export const ANALYTICS_RETENTION_DAYS = 180;
const MAX_BATCH = 50;
const MAX_EVENT_COUNT = 100;
const MAX_ADMIN_ROWS = 200000;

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
function dayDiff(a, b) {
  return Math.round((Date.parse(`${a}T00:00:00Z`) -
    Date.parse(`${b}T00:00:00Z`)) / 86400000);
}
function shanghaiParts(ms) {
  const d = new Date(ms + 8 * 60 * 60 * 1000);
  return { day: d.toISOString().slice(0, 10), hour: d.getUTCHours(),
    weekday: d.getUTCDay() }; // 0=周日
}
function mondayOf(day) {
  const d = new Date(Date.parse(`${day}T00:00:00Z`));
  const shift = (d.getUTCDay() + 6) % 7;
  return dayOffset(day, -shift);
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
          day TEXT NOT NULL,
          source TEXT NOT NULL DEFAULT '',
          medium TEXT NOT NULL DEFAULT '',
          campaign TEXT NOT NULL DEFAULT '',
          referrer_bucket TEXT NOT NULL DEFAULT '')`),
      ]);
      // v1 表升级：补归因列（已存在则跳过），不重建表、不丢数据。
      const cols = await db.prepare(
        "PRAGMA table_info(analytics_events)").all();
      const have = new Set((cols?.results || []).map((r) => r.name));
      const adds = [
        ["source", "TEXT NOT NULL DEFAULT ''"],
        ["medium", "TEXT NOT NULL DEFAULT ''"],
        ["campaign", "TEXT NOT NULL DEFAULT ''"],
        ["referrer_bucket", "TEXT NOT NULL DEFAULT ''"],
      ].filter(([name]) => !have.has(name));
      if (adds.length) {
        await db.batch(adds.map(([name, def]) =>
          db.prepare(`ALTER TABLE analytics_events ADD COLUMN ${name} ${def}`)));
      }
      await db.batch([
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_analytics_day
          ON analytics_events(day)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_analytics_type_day
          ON analytics_events(event_type, day)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_analytics_user
          ON analytics_events(user_id)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_analytics_created
          ON analytics_events(created_at)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_analytics_source_day
          ON analytics_events(source, day)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_analytics_session_created
          ON analytics_events(session_id_hash, created_at)`),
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

function sanitizeAttribution(raw, { source = false } = {}) {
  const v = String(raw ?? "").trim().toLowerCase();
  if (!v || v === "direct") return source ? "direct" : "";
  if (!ATTRIBUTION_RE.test(v)) return null;
  return SOURCE_ALIASES[v] || v;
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
  const source = sanitizeAttribution(
    raw.source ?? raw.utm_source ?? raw.utmSource, { source: true });
  const medium = sanitizeAttribution(raw.medium ?? raw.utm_medium ?? raw.utmMedium);
  const campaign = sanitizeAttribution(
    raw.campaign ?? raw.utm_campaign ?? raw.utmCampaign);
  const referrerBucket = String(
    raw.referrer_bucket ?? raw.referrerBucket ?? "");
  if (!UUID_RE.test(id)) return null;
  if (!ANALYTICS_EVENT_TYPES.has(eventType)) return null;
  if (!SESSION_RE.test(sessionId)) return null;
  if (!CATEGORIES.has(category)) return null;
  if (label !== "" && !LABEL_RE.test(label)) return null;
  if (!VALUE_BUCKETS.has(valueBucket)) return null;
  if (!PLATFORMS.has(platform) || !DEVICES.has(device)) return null;
  if (source === null || medium === null || campaign === null) return null;
  if (!REFERRER_BUCKETS.has(referrerBucket)) return null;
  let count = Math.floor(Number(raw.event_count ?? raw.eventCount ?? 1));
  if (!Number.isFinite(count) || count < 1) count = 1;
  if (count > MAX_EVENT_COUNT) count = MAX_EVENT_COUNT;
  return { id, eventType, sessionId, category, label, valueBucket,
    platform, device, count, source, medium, campaign, referrerBucket };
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
        category,label,value_bucket,event_count,created_at,day,
        source,medium,campaign,referrer_bucket)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(ev.id, ev.eventType, await sha256Hex(ev.sessionId), userId,
        ev.platform, ev.device, ev.category, ev.label, ev.valueBucket,
        ev.count, now, day, ev.source, ev.medium, ev.campaign,
        ev.referrerBucket));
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
const pct1 = (n, d) => d > 0 ? Math.round((n / d) * 1000) / 10 : null;
const sumCount = (rows) => rows.reduce((s, r) => s + num(r.event_count), 0);
const distinctSessions = (rows) =>
  new Set(rows.map((r) => r.session_id_hash)).size;

function periodMetrics(rows) {
  const of = (t) => rows.filter((r) => r.event_type === t);
  const complete = sumCount(of("answer_complete"));
  const ai = sumCount(of("answer_complete").filter((r) =>
    ["ai", "sensenova", "jarvis", "workers-ai-llama", "unknown-ai"].includes(r.label) ||
    r.category === "ai"));
  const modelBreakdown = (() => {
    const m = {};
    for (const r of of("answer_complete")) {
      const k = r.label || "unknown";
      m[k] = (m[k] || 0) + num(r.event_count);
    }
    return m;
  })();
  const failed = sumCount(of("answer_failed"));
  const answerTotal = complete + failed;
  let durationWeighted = 0, durationCount = 0;
  for (const r of [...of("answer_complete"), ...of("answer_failed")]) {
    const mid = DURATION_MIDPOINT_SEC[r.value_bucket];
    if (mid) { durationWeighted += mid * num(r.event_count); durationCount += num(r.event_count); }
  }
  const avgDurationSec = durationCount
    ? Math.round((durationWeighted / durationCount) * 10) / 10 : null;
  return {
    sessions: distinctSessions(rows),
    guestSessions: distinctSessions(rows.filter((r) =>
      r.event_type === "guest_enter" || !r.user_id)),
    casts: sumCount(of("chart_cast")),
    questions: sumCount(of("question_submit")),
    registers: sumCount(of("register")),
    logins: sumCount(of("login")),
    ledgerSaves: sumCount(of("ledger_save")),
    ledgerReviews: sumCount(of("ledger_review")),
    answerComplete: complete, answerAi: ai, answerFailed: failed,
    guestBlocked: sumCount(of("guest_blocked")),
    modelBreakdown,
    failureBreakdown: (() => {
      const m = {};
      for (const r of of("answer_failed")) {
        const k = String(r.label || "error").replace(/^error_?/, "") || "unknown";
        m[k] = (m[k] || 0) + num(r.event_count);
      }
      return m;
    })(),
    aiSuccessRate: pct1(ai, answerTotal),
    answerSuccessRate: pct1(complete, answerTotal),
    avgDurationSec,
    avgDurationBucket: durationBucketLabel(avgDurationSec),
  };
}

function comparison(current, previous, previousHasData) {
  const hasBaseline = previousHasData && previous > 0;
  return {
    current, previous: previousHasData ? previous : null,
    change: previousHasData ? current - previous : null,
    changePct: hasBaseline
      ? Math.round(((current - previous) / previous) * 1000) / 10 : null,
    hasBaseline,
    label: !previousHasData ? "无基期"
      : previous === 0 ? (current > 0 ? "基期为 0" : "无变化")
      : `${current >= previous ? "▲" : "▼"} ${Math.abs(Math.round(((current - previous) / previous) * 1000) / 10)}%`,
  };
}
function comparePeriods(cur, prev, prevHasData) {
  const out = {};
  for (const key of ["sessions", "guestSessions", "casts", "questions",
    "registers", "logins", "ledgerSaves", "ledgerReviews"]) {
    out[key] = comparison(cur[key], prev[key], prevHasData);
  }
  return out;
}

const FUNNEL_STAGES = [
  { key: "entry", label: "进入会话",
    types: new Set(["session_enter", "guest_enter", "login", "register"]) },
  { key: "chart_cast", label: "完成排盘", types: new Set(["chart_cast"]) },
  { key: "question_submit", label: "提交提问",
    types: new Set(["question_submit"]) },
  { key: "ledger_save", label: "记入账本", types: new Set(["ledger_save"]) },
  { key: "ledger_review", label: "账本回访",
    types: new Set(["ledger_review"]) },
];

function sequentialFunnel(rows) {
  const bySession = new Map();
  for (const r of rows) {
    if (!bySession.has(r.session_id_hash)) bySession.set(r.session_id_hash, []);
    bySession.get(r.session_id_hash).push(r);
  }
  const reached = FUNNEL_STAGES.map(() => 0);
  const stageEvents = FUNNEL_STAGES.map(() => 0);
  for (const events of bySession.values()) {
    events.sort((a, b) => num(a.created_at) - num(b.created_at));
    let stage = 0;
    for (const e of events) {
      if (stage < FUNNEL_STAGES.length &&
          FUNNEL_STAGES[stage].types.has(e.event_type)) {
        stageEvents[stage] += num(e.event_count);
        stage += 1;
        if (stage >= FUNNEL_STAGES.length) break;
      }
    }
    for (let i = 0; i < stage; i += 1) reached[i] += 1;
  }
  return FUNNEL_STAGES.map((s, i) => ({
    eventType: s.key, label: s.label, sessions: reached[i],
    events: stageEvents[i],
    lostFromPrev: i === 0 ? 0 : Math.max(0, reached[i - 1] - reached[i]),
    conversionFromPrev: i === 0 ? null
      : Math.min(100, pct1(reached[i], reached[i - 1]) ?? 0),
    conversionFromFirst: Math.min(100, pct1(reached[i], reached[0]) ?? 0),
  }));
}

function channelOfSession(events) {
  const sorted = [...events].sort((a, b) => num(a.created_at) - num(b.created_at));
  const attributed = sorted.find((r) =>
    (r.source && r.source !== "direct") ||
    (r.referrer_bucket && r.referrer_bucket !== "direct"));
  const first = attributed || sorted[0] || {};
  const source = first.source && first.source !== "direct"
    ? first.source
    : first.referrer_bucket && first.referrer_bucket !== "direct"
      ? first.referrer_bucket : "direct";
  return { source, medium: first.medium || "", campaign: first.campaign || "",
    referrerBucket: first.referrer_bucket || "" };
}

function buildChannels(rows) {
  const bySession = new Map();
  for (const r of rows) {
    if (!bySession.has(r.session_id_hash)) bySession.set(r.session_id_hash, []);
    bySession.get(r.session_id_hash).push(r);
  }
  const map = new Map();
  for (const events of bySession.values()) {
    const ch = channelOfSession(events);
    const key = `${ch.source}|${ch.medium}|${ch.campaign}`;
    const cur = map.get(key) || { ...ch, sessions: 0, registers: 0,
      casts: 0, ledgerSaves: 0, questions: 0 };
    cur.sessions += 1;
    if (events.some((e) => e.event_type === "register")) cur.registers += 1;
    if (events.some((e) => e.event_type === "chart_cast")) cur.casts += 1;
    if (events.some((e) => e.event_type === "question_submit")) cur.questions += 1;
    if (events.some((e) => e.event_type === "ledger_save")) cur.ledgerSaves += 1;
    map.set(key, cur);
  }
  return [...map.values()]
    .map((c) => ({ ...c,
      registerRate: pct1(c.registers, c.sessions),
      castRate: pct1(c.casts, c.sessions),
      ledgerRate: pct1(c.ledgerSaves, c.sessions) }))
    .sort((a, b) => b.sessions - a.sessions || b.registers - a.registers)
    .slice(0, 30);
}

function buildCohorts(users, rows, today) {
  const activeDaysByUser = new Map();
  for (const r of rows) {
    if (!r.user_id) continue;
    if (!activeDaysByUser.has(r.user_id)) activeDaysByUser.set(r.user_id, new Set());
    activeDaysByUser.get(r.user_id).add(r.day);
  }
  const cohorts = new Map();
  for (const u of users) {
    const createdDay = shanghaiDay(num(u.created_at));
    const week = mondayOf(createdDay);
    if (!cohorts.has(week)) cohorts.set(week, []);
    cohorts.get(week).push({ ...u, createdDay });
  }
  return [...cohorts.entries()].sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 8)
    .map(([weekStart, members]) => {
      const retention = {};
      for (const offset of [1, 7, 30]) {
        const eligible = members.filter((m) =>
          dayDiff(today, m.createdDay) >= offset);
        const retained = eligible.filter((m) =>
          activeDaysByUser.get(m.id)?.has(dayOffset(m.createdDay, offset))).length;
        retention[`d${offset}`] = {
          eligible: eligible.length, retained,
          rate: pct1(retained, eligible.length),
          insufficient: eligible.length < 5,
          mature: eligible.length > 0,
        };
      }
      return { weekStart, users: members.length, retention };
    });
}

function buildAlerts(rows, now) {
  const hour = 60 * 60 * 1000;
  const lastHour = rows.filter((r) => num(r.created_at) >= now - hour);
  const prevHours = rows.filter((r) =>
    num(r.created_at) >= now - 6 * hour && num(r.created_at) < now - hour);
  const prevDay = rows.filter((r) =>
    num(r.created_at) >= now - 24 * hour && num(r.created_at) < now - hour);
  const count = (list, type) =>
    sumCount(list.filter((r) => r.event_type === type));
  const complete = count(lastHour, "answer_complete");
  const ai = sumCount(lastHour.filter((r) =>
    r.event_type === "answer_complete" && (r.label === "ai" || r.category === "ai")));
  const failed = count(lastHour, "answer_failed");
  const answerTotal = complete + failed;
  const aiRate = pct1(ai, answerTotal);
  const alerts = [];
  if (answerTotal >= 5 && aiRate !== null && aiRate < 80) {
    alerts.push({ level: "warning", code: "ai_rate_low",
      title: "AI 成文率偏低",
      detail: `近1小时 AI 成文率 ${aiRate}%（样本 ${answerTotal}），低于 80% 阈值。` });
  }
  const prevFailedHourly = count(prevHours, "answer_failed") / 5;
  if (failed >= 5 && failed > prevFailedHourly * 3 + 2) {
    alerts.push({ level: "warning", code: "answer_failed_surge",
      title: "回答失败激增",
      detail: `近1小时失败 ${failed} 次，前5小时均值 ${Math.round(prevFailedHourly * 10) / 10} 次/小时。` });
  }
  const registers = count(lastHour, "register");
  const prevRegisterHourly = count(prevDay, "register") / 23;
  if (registers >= 10 && registers > prevRegisterHourly * 3 + 5) {
    alerts.push({ level: "info", code: "register_surge",
      title: "注册突增",
      detail: `近1小时新注册 ${registers}，前23小时均值 ${Math.round(prevRegisterHourly * 10) / 10} 人/小时。` });
  }
  return alerts;
}

/**
 * 管理员运营聚合 v2（调用方已校验 role=admin）。
 * 口径：活跃=匿名会话去重；漏斗为同一会话顺序到达的子集，转化封顶100%；
 * 环比基期在埋点上线日之前时显示无基期；趋势上线日前标注无数据。
 * 不返回密码哈希/盐/token/session 原文/问题全文/命盘/出生信息。
 */
export async function adminAnalytics(db) {
  await ensureAnalyticsSchema(db);
  await cleanupOldEvents(db);
  const now = Date.now();
  const today = shanghaiDay(now);
  const yesterday = dayOffset(today, -1);
  const weekStart = dayOffset(today, -6);
  const prevWeekStart = dayOffset(today, -13);
  const prevWeekEnd = dayOffset(today, -7);
  const funnelStart = dayOffset(today, -29);
  const trendStart = dayOffset(today, -13);
  const retentionStart = dayOffset(today, -179);

  const [userRowsAll, eventRows] = await Promise.all([
    db.prepare(`SELECT id, created_at FROM users ORDER BY created_at DESC`)
      .all().catch(() => ({ results: [] })),
    db.prepare(`SELECT event_type, session_id_hash, user_id, platform, device,
        category, label, value_bucket, event_count, created_at, day,
        source, medium, campaign, referrer_bucket
      FROM analytics_events WHERE day >= ?
      ORDER BY created_at ASC LIMIT ?`)
      .bind(retentionStart, MAX_ADMIN_ROWS).all(),
  ]);
  const usersAll = userRowsAll?.results || [];
  const rows = eventRows?.results || [];
  const inRange = (from, to = today) =>
    rows.filter((r) => r.day >= from && r.day <= to);
  const todayM = periodMetrics(inRange(today));
  const yesterdayM = periodMetrics(inRange(yesterday, yesterday));
  const weekM = periodMetrics(inRange(weekStart));
  const prevWeekM = periodMetrics(inRange(prevWeekStart, prevWeekEnd));
  const totalM = periodMetrics(rows);
  const funnelRows = inRange(funnelStart);
  const trend = Array.from({ length: 14 }, (_, i) => {
    const day = dayOffset(trendStart, i);
    const dayRows = rows.filter((r) => r.day === day);
    const m = periodMetrics(dayRows);
    return { day, hasData: day >= ANALYTICS_TRACKING_START_DAY,
      sessions: m.sessions, questions: m.questions, casts: m.casts,
      registers: m.registers, logins: m.logins };
  });

  const clickRows = funnelRows.filter((r) =>
    ["tool_open", "external_click", "theme_switch", "keypoint_expand"]
      .includes(r.event_type));
  const clickMap = new Map();
  for (const r of clickRows) {
    const key = `${r.event_type}|${r.label}`;
    const cur = clickMap.get(key) ||
      { eventType: r.event_type, label: r.label, count: 0 };
    cur.count += num(r.event_count);
    clickMap.set(key, cur);
  }
  const clickTotal = [...clickMap.values()].reduce((s, c) => s + c.count, 0);
  const clicks = [...clickMap.values()].sort((a, b) => b.count - a.count)
    .slice(0, 30)
    .map((c) => ({ ...c, share: pct1(c.count, clickTotal) ?? 0 }));

  // 热力图：近30日每个星期×小时的活跃会话（同会话同格只计一次）
  const heatSets = Array.from({ length: 7 }, () =>
    Array.from({ length: 24 }, () => new Set()));
  for (const r of funnelRows) {
    const p = shanghaiParts(num(r.created_at));
    heatSets[p.weekday][p.hour].add(r.session_id_hash);
  }
  const heatCells = heatSets.map((row) => row.map((s) => s.size));
  const heatMax = Math.max(0, ...heatCells.flat());

  const onlineSessions = distinctSessions(
    rows.filter((r) => num(r.created_at) >= now - 5 * 60 * 1000));
  const lastHourRows = rows.filter((r) => num(r.created_at) >= now - 3600000);
  const eventStream = [...lastHourRows]
    .sort((a, b) => num(b.created_at) - num(a.created_at))
    .slice(0, 50)
    .map((r) => ({
      at: num(r.created_at), eventType: r.event_type, category: r.category,
      label: r.label, valueBucket: r.value_bucket, count: num(r.event_count),
      sessionCode: String(r.session_id_hash).slice(0, 8),
      userId: r.user_id || null, platform: r.platform, device: r.device,
      source: r.source || "direct",
    }));

  const byUser = new Map();
  const sessionsByUser = new Map();
  for (const r of rows) {
    if (!r.user_id) continue;
    const cur = byUser.get(r.user_id) || {
      userId: r.user_id, lastActiveAt: null, chartCasts: 0, questions: 0,
      ledgerSaves: 0, ledgerReviews: 0, logins: 0, source: "direct",
    };
    cur.lastActiveAt = Math.max(cur.lastActiveAt || 0, num(r.created_at));
    if (r.event_type === "chart_cast") cur.chartCasts += num(r.event_count);
    if (r.event_type === "question_submit") cur.questions += num(r.event_count);
    if (r.event_type === "ledger_save") cur.ledgerSaves += num(r.event_count);
    if (r.event_type === "ledger_review") cur.ledgerReviews += num(r.event_count);
    if (r.event_type === "login") cur.logins += num(r.event_count);
    if (cur.source === "direct" && r.source && r.source !== "direct")
      cur.source = r.source;
    byUser.set(r.user_id, cur);
    if (!sessionsByUser.has(r.user_id)) sessionsByUser.set(r.user_id, new Set());
    sessionsByUser.get(r.user_id).add(r.session_id_hash);
  }

  return {
    ok: true, error: "", version: 2, generatedAt: now,
    retentionDays: ANALYTICS_RETENTION_DAYS, today,
    trackingStartDay: ANALYTICS_TRACKING_START_DAY,
    truncated: rows.length >= MAX_ADMIN_ROWS,
    overview: {
      registeredUsers: usersAll.length,
      todaySessions: todayM.sessions, weekSessions: weekM.sessions,
      todayGuestSessions: todayM.guestSessions,
      weekGuestSessions: weekM.guestSessions,
      todayCasts: todayM.casts, weekCasts: weekM.casts,
      totalCasts: totalM.casts,
      todayQuestions: todayM.questions, weekQuestions: weekM.questions,
      totalQuestions: totalM.questions,
      weekRegisters: weekM.registers, weekLogins: weekM.logins,
      weekAnswerComplete: weekM.answerComplete, weekAnswerAi: weekM.answerAi,
      weekAnswerFailed: weekM.answerFailed,
      weekGuestBlocked: weekM.guestBlocked,
      weekFailureBreakdown: weekM.failureBreakdown,
      weekModelBreakdown: weekM.modelBreakdown,
      aiSuccessRate: weekM.aiSuccessRate,
      answerSuccessRate: weekM.answerSuccessRate,
      avgDurationSec: weekM.avgDurationSec,
      avgDurationBucket: weekM.avgDurationBucket,
    },
    comparisons: {
      todayVsYesterday: comparePeriods(
        todayM, yesterdayM, yesterday >= ANALYTICS_TRACKING_START_DAY),
      weekVsPrevWeek: comparePeriods(
        weekM, prevWeekM, prevWeekStart >= ANALYTICS_TRACKING_START_DAY),
    },
    realtime: {
      onlineSessions,
      lastHourSessions: distinctSessions(lastHourRows),
      lastHourEvents: sumCount(lastHourRows),
      eventStream,
    },
    alerts: buildAlerts(rows, now),
    funnel: sequentialFunnel(funnelRows),
    clicks,
    trend,
    heatmap: { max: heatMax, cells: heatCells },
    cohorts: buildCohorts(usersAll, rows, today),
    channels: buildChannels(funnelRows),
    users: [...byUser.values()]
      .map((u) => ({ ...u, sessions: sessionsByUser.get(u.userId)?.size || 0 }))
      .sort((a, b) => (b.lastActiveAt || 0) - (a.lastActiveAt || 0))
      .slice(0, 500),
  };
}

/** 单用户旅程（调用方已校验管理员）：只返回受控枚举事件，不含敏感内容。 */
export async function adminUserJourney(db, targetId) {
  await ensureAnalyticsSchema(db);
  const user = await db.prepare(
    `SELECT id, username, display_name, role, status, created_at, last_login_at
     FROM users WHERE id = ?`).bind(String(targetId || "")).first()
    .catch(() => null);
  if (!user) return { ok: false, error: "用户不存在。", user: null, events: [] };
  const rows = await db.prepare(
    `SELECT event_type, session_id_hash, platform, device, category, label,
       value_bucket, event_count, created_at, day, source, medium, campaign,
       referrer_bucket
     FROM analytics_events WHERE user_id = ?
     ORDER BY created_at DESC LIMIT 200`).bind(user.id).all();
  return {
    ok: true, error: "",
    user: { id: user.id, username: user.username,
      displayName: user.display_name, role: user.role, status: user.status,
      createdAt: num(user.created_at), lastLoginAt: num(user.last_login_at) || null },
    events: (rows?.results || []).map((r) => ({
      at: num(r.created_at), day: r.day, eventType: r.event_type,
      category: r.category, label: r.label, valueBucket: r.value_bucket,
      count: num(r.event_count), platform: r.platform, device: r.device,
      sessionCode: String(r.session_id_hash).slice(0, 8),
      source: r.source || "direct", medium: r.medium || "",
      campaign: r.campaign || "", referrerBucket: r.referrer_bucket || "",
    })),
  };
}
