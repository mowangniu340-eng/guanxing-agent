// 用户账号层（CF/D1 版）：与 Space 版 server/src/auth.ts 同口径——
// 注册只用邮箱（主流域名白名单，拦截临时邮箱，见 email-policy.js）；
// 已有账号仍可用户名/邮箱+密码登录，GitHub/Google authorization-code 跳转授权+PKCE 不变。
// PBKDF2-SHA256 100k 轮（Workers 上限）+随机盐、会话只存 token 哈希、30 天过期、
// 连续失败 8 次锁定 10 分钟、停用即失效、每用户数据隔离、管理员管用户。
// 表在现有 D1 中幂等迁移（users 增 email/password_set/email_verified_at，
// 新增 oauth_identities/app_config/email_verification_codes），不重导图谱；
// Client ID 存 app_config（或 wrangler vars 预置），Client Secret 只读
// Worker secret GITHUB_CLIENT_SECRET / GOOGLE_CLIENT_SECRET，绝不入库、
// 绝不下发前端。邮箱验证码发信密钥由管理员在后台填写、AES-256-GCM
// 加密存 app_config（只写不回显，与 Space 版同口径），Worker secret
// MAIL_API_KEY（Resend）/ BREVO_API_KEY（备用）作兜底；发信人后台
// 可填、MAIL_FROM 兜底，默认 noreply@damengmeng.us.ci。强制验码由
// 后台开关 email_code_required 控制、默认关：关时即使已配置 Brevo/
// Resend Key 也不验码（Key 保留，后台测试发信照常）；管理员在后台
// 勾选开启且发信已配置后，注册/绑邮箱才强制验码。

import { validateEmail } from "./email-policy.js";

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const LOCK_MS = 10 * 60 * 1000;
const MAX_FAILED = 8;
const PBKDF2_ITERATIONS = 100_000; // Workers WebCrypto 上限 100000
const ADMIN_USERNAME = "niu";
const ADMIN_INITIAL_PASSWORD = "guanxing2026";

const encoder = new TextEncoder();
const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex) => {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
};
const randomHex = (n) => toHex(crypto.getRandomValues(new Uint8Array(n)));

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return toHex(new Uint8Array(digest));
}
async function hashPassword(password, saltHex) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: fromHex(saltHex), iterations: PBKDF2_ITERATIONS }, key, 256);
  return toHex(new Uint8Array(bits));
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export const USERNAME_RE = /^[\p{L}\p{N}_-]{3,20}$/u;

let schemaReady = null;
export function ensureAuthSchema(db) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await db.batch([
        db.prepare(`CREATE TABLE IF NOT EXISTS users(
          id TEXT PRIMARY KEY, username TEXT NOT NULL,
          username_lower TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL DEFAULT '',
          password_hash TEXT NOT NULL, password_salt TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'member', status TEXT NOT NULL DEFAULT 'active',
          failed_count INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL, last_login_at INTEGER)`),
        db.prepare(`CREATE TABLE IF NOT EXISTS sessions(
          token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL,
          created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)`),
        db.prepare(`CREATE TABLE IF NOT EXISTS user_data(
          user_id TEXT NOT NULL, kind TEXT NOT NULL,
          payload TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL,
          PRIMARY KEY(user_id, kind))`),
        db.prepare(`CREATE TABLE IF NOT EXISTS saved_charts(
          id TEXT PRIMARY KEY, user_id TEXT NOT NULL, label TEXT NOT NULL DEFAULT '',
          birth_date TEXT NOT NULL, birth_time TEXT NOT NULL,
          gender TEXT NOT NULL, city TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL)`),
      ]);
      // 登录新版迁移：旧 users 表补列（幂等），新增第三方身份与站点配置表
      const cols = ((await db.prepare("PRAGMA table_info(users)").all()).results || [])
        .map((c) => c.name);
      for (const [col, ddl] of [
        ["email", "ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''"],
        ["email_lower", "ALTER TABLE users ADD COLUMN email_lower TEXT NOT NULL DEFAULT ''"],
        ["password_set", "ALTER TABLE users ADD COLUMN password_set INTEGER NOT NULL DEFAULT 1"],
        // 存量账号 email_verified_at 为空=未验证，不强制补验；新注册/新绑验码后写入
        ["email_verified_at", "ALTER TABLE users ADD COLUMN email_verified_at INTEGER"],
      ]) if (!cols.includes(col)) await db.prepare(ddl).run();
      await db.batch([
        db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique
          ON users(email_lower) WHERE email_lower <> ''`),
        db.prepare(`CREATE TABLE IF NOT EXISTS oauth_identities(
          provider TEXT NOT NULL, provider_user_id TEXT NOT NULL,
          user_id TEXT NOT NULL, provider_email TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL,
          PRIMARY KEY(provider, provider_user_id))`),
        db.prepare(`CREATE TABLE IF NOT EXISTS app_config(
          key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '')`),
        // 邮箱验证码：只存加盐哈希；ip_hash 供 CF 端 IP 限频（1 小时<=20）
        db.prepare(`CREATE TABLE IF NOT EXISTS email_verification_codes(
          id TEXT PRIMARY KEY, email_lower TEXT NOT NULL, purpose TEXT NOT NULL,
          user_id TEXT NOT NULL DEFAULT '', code_hash TEXT NOT NULL,
          salt TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
          expires_at INTEGER NOT NULL, consumed_at INTEGER,
          ip_hash TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_email_codes_email_created
          ON email_verification_codes(email_lower, created_at)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_email_codes_lookup
          ON email_verification_codes(email_lower, purpose, consumed_at, expires_at)`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_email_codes_ip_created
          ON email_verification_codes(ip_hash, created_at)`),
      ]);
      const existing = await db.prepare(
        "SELECT id FROM users WHERE username_lower = ?").bind(ADMIN_USERNAME).first();
      if (!existing) {
        const salt = randomHex(16);
        await db.prepare(`INSERT INTO users(id,username,username_lower,display_name,
          password_hash,password_salt,role,status,failed_count,locked_until,created_at,last_login_at)
          VALUES(?,?,?,?,?,?, 'admin','active',0,0,?,NULL)`)
          .bind("preset-admin-niu", ADMIN_USERNAME, ADMIN_USERNAME, ADMIN_USERNAME,
            await hashPassword(ADMIN_INITIAL_PASSWORD, salt), salt, Date.now()).run();
      }
    })().catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

const toPublic = (u, providers = []) => ({
  id: u.id, username: u.username, displayName: u.display_name,
  email: u.email || "", emailVerifiedAt: u.email_verified_at ?? null,
  hasPassword: (u.password_set ?? 1) === 1, providers,
  role: u.role, status: u.status,
  createdAt: u.created_at, lastLoginAt: u.last_login_at,
});
export async function publicUser(db, u) {
  await ensureAuthSchema(db);
  const rows = (await db.prepare(
    "SELECT provider FROM oauth_identities WHERE user_id = ?").bind(u.id).all()).results || [];
  return toPublic(u, rows.map((r) => r.provider));
}

async function createSession(db, userId) {
  const token = randomHex(32);
  const now = Date.now();
  await db.prepare("INSERT INTO sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)")
    .bind(await sha256Hex(token), userId, now, now + SESSION_MS).run();
  await db.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now).run();
  return token;
}

export async function requireUser(db, token) {
  if (!token) return null;
  await ensureAuthSchema(db);
  const tokenHash = await sha256Hex(token);
  const session = await db.prepare("SELECT * FROM sessions WHERE token_hash = ?")
    .bind(tokenHash).first();
  if (!session) return null;
  if (session.expires_at < Date.now()) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  const user = await db.prepare("SELECT * FROM users WHERE id = ?").bind(session.user_id).first();
  if (!user || user.status !== "active") return null;
  return user;
}

async function generateUsername(db, seed) {
  let base = String(seed || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 14);
  if (base.length < 3) base = `user${base}`;
  for (let i = 0; i < 20; i++) {
    const candidate = i === 0 ? base : `${base}${randomHex(2)}`;
    const hit = await db.prepare("SELECT id FROM users WHERE username_lower = ?")
      .bind(candidate).first();
    if (!hit) return candidate;
  }
  return `user${randomHex(5)}`;
}

export async function registerUser(db, env, input) {
  await ensureAuthSchema(db);
  const args = typeof input === "object" && input !== null ? input : {};
  // 注册只收邮箱：带 username 的用户名注册请求一律拒绝（与 Space 版同口径），
  // 内部用户名由邮箱前缀自动生成，仅作账号标识，已有账号登录不受影响。
  if (String(args.username || "").trim())
    return { ok: false, error: "注册只能使用邮箱。请使用 QQ、163、Gmail 等常用邮箱注册，不支持临时邮箱。" };
  const check = validateEmail(args.email);
  if (!check.ok) return { ok: false, error: check.error };
  const email = check.email;
  const password = String(args.password || "");
  if (password.length < 8)
    return { ok: false, error: "密码至少 8 位，建议字母+数字组合。" };
  const hit = await db.prepare("SELECT id FROM users WHERE email_lower = ?")
    .bind(email.toLowerCase()).first();
  if (hit) return { ok: false, error: "这个邮箱已注册，直接用邮箱登录即可。" };
  // 开关开且发信已配置才强制验码（验码在查重之后，重复注册不烧码）；
  // 开关关/未配置时 verifyEmailCode 直接放行、required=false（不锁死注册）。
  const verified = await verifyEmailCode(
    db, env, email, "register", String(args.emailCode || ""), "");
  if (!verified.ok) return { ok: false, error: verified.error };
  const name = await generateUsername(db, email.split("@")[0] || "");
  const salt = randomHex(16);
  const user = {
    id: randomHex(16), username: name, username_lower: name.toLowerCase(),
    display_name: String(args.displayName || "").trim().slice(0, 30) || name,
    email, email_lower: email.toLowerCase(),
    email_verified_at: verified.required ? Date.now() : null, password_set: 1,
    password_hash: await hashPassword(password, salt), password_salt: salt,
    role: "member", status: "active", failed_count: 0, locked_until: 0,
    created_at: Date.now(), last_login_at: Date.now(),
  };
  await db.prepare(`INSERT INTO users(id,username,username_lower,display_name,email,email_lower,
    email_verified_at,password_hash,password_salt,password_set,role,status,failed_count,locked_until,created_at,last_login_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(user.id, user.username, user.username_lower, user.display_name, user.email,
      user.email_lower, user.email_verified_at, user.password_hash, user.password_salt, 1,
      user.role, user.status, 0, 0, user.created_at, user.last_login_at).run();
  return { ok: true, user: toPublic(user), token: await createSession(db, user.id) };
}

export async function loginUser(db, identifier, password) {
  await ensureAuthSchema(db);
  const lower = String(identifier || "").trim().toLowerCase();
  const user = await db.prepare(lower.includes("@")
    ? "SELECT * FROM users WHERE email_lower = ?"
    : "SELECT * FROM users WHERE username_lower = ?").bind(lower).first();
  if (!user) {
    await hashPassword(String(password || ""), "00".repeat(16));
    return { ok: false, error: "账号或密码不对，请检查后重试。" };
  }
  if (user.status !== "active")
    return { ok: false, error: "这个账号已被管理员停用，请联系管理员恢复。" };
  const now = Date.now();
  if (user.locked_until > now) {
    const mins = Math.max(1, Math.ceil((user.locked_until - now) / 60000));
    return { ok: false, error: `登录失败次数过多，账号已临时锁定，请约 ${mins} 分钟后再试。` };
  }
  const hash = await hashPassword(String(password || ""), user.password_salt);
  if (!timingSafeEqual(hash, user.password_hash)) {
    const failed = user.failed_count + 1;
    await db.prepare("UPDATE users SET failed_count = ?, locked_until = ? WHERE id = ?")
      .bind(failed >= MAX_FAILED ? 0 : failed,
        failed >= MAX_FAILED ? now + LOCK_MS : user.locked_until, user.id).run();
    return { ok: false, error: failed >= MAX_FAILED
      ? "登录失败次数过多，账号已临时锁定 10 分钟。"
      : "账号或密码不对，请检查后重试。若账号是第三方一键注册的，请用 GitHub / Google 登录。" };
  }
  await db.prepare("UPDATE users SET failed_count = 0, locked_until = 0, last_login_at = ? WHERE id = ?")
    .bind(now, user.id).run();
  return { ok: true, user: await publicUser(db, { ...user, last_login_at: now }),
    token: await createSession(db, user.id) };
}

export async function logoutUser(db, token) {
  if (!token) return;
  await ensureAuthSchema(db);
  await db.prepare("DELETE FROM sessions WHERE token_hash = ?")
    .bind(await sha256Hex(token)).run();
}

export async function changePassword(db, user, currentPassword, newPassword) {
  if (!newPassword || newPassword.length < 8) return { ok: false, error: "新密码至少 8 位。" };
  if ((user.password_set ?? 1) === 1) {
    const hash = await hashPassword(String(currentPassword || ""), user.password_salt);
    if (!timingSafeEqual(hash, user.password_hash)) return { ok: false, error: "当前密码不对。" };
  }
  const salt = randomHex(16);
  await db.prepare(`UPDATE users SET password_hash = ?, password_salt = ?, password_set = 1,
    failed_count = 0, locked_until = 0 WHERE id = ?`)
    .bind(await hashPassword(newPassword, salt), salt, user.id).run();
  return { ok: true, error: "" };
}

export async function updateProfile(db, user, displayName) {
  const name = String(displayName || "").trim().slice(0, 30) || user.username;
  await db.prepare("UPDATE users SET display_name = ? WHERE id = ?").bind(name, user.id).run();
  return publicUser(db, { ...user, display_name: name });
}

export async function bindEmail(db, env, user, emailRaw, password, emailCode = "") {
  await ensureAuthSchema(db);
  // 绑定/更换邮箱与注册同一校验：格式 + 主流域名白名单，拦截临时邮箱。
  const check = validateEmail(emailRaw);
  if (!check.ok) return { ok: false, error: check.error, user: null };
  const email = check.email;
  if ((user.password_set ?? 1) === 1) {
    const hash = await hashPassword(String(password || ""), user.password_salt);
    if (!timingSafeEqual(hash, user.password_hash))
      return { ok: false, error: "密码不对，未绑定。", user: null };
  }
  const hit = await db.prepare("SELECT id FROM users WHERE email_lower = ?")
    .bind(email.toLowerCase()).first();
  if (hit && hit.id !== user.id)
    return { ok: false, error: "这个邮箱已被其他账号使用。", user: null };
  // 变更邮箱：开关开且发信已配置时须验码（purpose=bind，码须由当前账号请求）；
  // 同邮箱重绑免码；开关关/未配置时保持可用，新邮箱记为未验证。
  const sameEmail = (user.email_lower || "") === email.toLowerCase();
  const verified = sameEmail
    ? { ok: true, error: "", required: false }
    : await verifyEmailCode(db, env, email, "bind", String(emailCode || ""), user.id);
  if (!verified.ok) return { ok: false, error: verified.error, user: null };
  const emailVerifiedAt = verified.required
    ? Date.now()
    : sameEmail ? (user.email_verified_at ?? null) : null;
  await db.prepare(
    "UPDATE users SET email = ?, email_lower = ?, email_verified_at = ? WHERE id = ?")
    .bind(email, email.toLowerCase(), emailVerifiedAt, user.id).run();
  return { ok: true, error: "",
    user: await publicUser(db, { ...user, email, email_verified_at: emailVerifiedAt }) };
}

async function purgeUser(db, userId) {
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM oauth_identities WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM user_data WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM saved_charts WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM email_verification_codes WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM users WHERE id = ?").bind(userId),
  ]);
}

export async function deleteOwnAccount(db, user, password) {
  if ((user.password_set ?? 1) === 1) {
    const hash = await hashPassword(String(password || ""), user.password_salt);
    if (!timingSafeEqual(hash, user.password_hash)) return { ok: false, error: "密码不对，未注销。" };
  }
  await purgeUser(db, user.id);
  return { ok: true, error: "" };
}

export const USER_DATA_KINDS = ["ledger", "charts", "archive", "mood", "mentor", "brain", "brainVotes", "tour", "avatar"];

export async function getUserData(db, userId) {
  const r = await db.prepare(
    "SELECT kind, payload, updated_at AS updatedAt FROM user_data WHERE user_id = ?")
    .bind(userId).all();
  return r.results || [];
}

export async function setUserData(db, userId, kind, payload) {
  await db.prepare(`INSERT INTO user_data(user_id,kind,payload,updated_at) VALUES(?,?,?,?)
    ON CONFLICT(user_id,kind) DO UPDATE SET payload = excluded.payload,
    updated_at = excluded.updated_at`)
    .bind(userId, kind, payload, Date.now()).run();
}

export async function listSavedCharts(db, userId) {
  const r = await db.prepare(`SELECT id, label, birth_date AS date, birth_time AS time,
    gender, city, created_at AS createdAt FROM saved_charts
    WHERE user_id = ? ORDER BY created_at DESC`).bind(userId).all();
  return r.results || [];
}

export async function addSavedChart(db, userId, input) {
  const existing = await listSavedCharts(db, userId);
  if (existing.length >= 20)
    return { ok: false, error: "命盘档案最多保存 20 张，先删掉不用的再存。", chart: null };
  const dup = existing.find((c) =>
    c.date === input.date && c.time === input.time && c.gender === input.gender);
  if (dup) return { ok: false, error: `这张命盘已保存为「${dup.label || "未命名"}」，不用重复存。`, chart: null };
  const chart = {
    id: randomHex(12), label: String(input.label || "").trim().slice(0, 30),
    date: input.date, time: input.time, gender: input.gender,
    city: String(input.city || "").slice(0, 20), createdAt: Date.now(),
  };
  await db.prepare(`INSERT INTO saved_charts(id,user_id,label,birth_date,birth_time,gender,city,created_at)
    VALUES(?,?,?,?,?,?,?,?)`)
    .bind(chart.id, userId, chart.label, chart.date, chart.time, chart.gender,
      chart.city, chart.createdAt).run();
  return { ok: true, error: "", chart };
}

export async function deleteSavedChart(db, userId, chartId) {
  await db.prepare("DELETE FROM saved_charts WHERE id = ? AND user_id = ?")
    .bind(chartId, userId).run();
}

export async function adminListUsers(db) {
  const users = (await db.prepare("SELECT * FROM users ORDER BY created_at ASC").all()).results || [];
  const charts = (await db.prepare(
    "SELECT user_id, COUNT(*) AS n FROM saved_charts GROUP BY user_id").all()).results || [];
  const data = (await db.prepare("SELECT user_id, kind, payload FROM user_data").all()).results || [];
  const identities = (await db.prepare(
    "SELECT user_id, provider FROM oauth_identities").all()).results || [];
  const chartMap = new Map(charts.map((c) => [c.user_id, c.n]));
  return users.map((u) => ({
    ...toPublic(u, identities.filter((i) => i.user_id === u.id).map((i) => i.provider)),
    chartCount: chartMap.get(u.id) ?? 0,
    dataKinds: data.filter((d) => d.user_id === u.id).map((d) => d.kind),
    avatar: data.find((d) => d.user_id === u.id && d.kind === "avatar")?.payload ?? "",
  }));
}

export async function adminSetStatus(db, admin, targetId, status) {
  if (targetId === admin.id) return { ok: false, error: "不能停用自己的管理员账号。" };
  await db.prepare("UPDATE users SET status = ? WHERE id = ?").bind(status, targetId).run();
  if (status === "disabled")
    await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(targetId).run();
  return { ok: true, error: "" };
}

export async function adminSetRole(db, admin, targetId, role) {
  if (targetId === admin.id) return { ok: false, error: "不能修改自己的角色，避免把自己锁在门外。" };
  await db.prepare("UPDATE users SET role = ? WHERE id = ?").bind(role, targetId).run();
  return { ok: true, error: "" };
}

export async function adminResetPassword(db, targetId) {
  const row = await db.prepare("SELECT id FROM users WHERE id = ?").bind(targetId).first();
  if (!row) return { ok: false, error: "用户不存在。", tempPassword: "" };
  const tempPassword = `Gx${randomHex(5)}`;
  const salt = randomHex(16);
  await db.prepare(`UPDATE users SET password_hash = ?, password_salt = ?, password_set = 1,
    failed_count = 0, locked_until = 0 WHERE id = ?`)
    .bind(await hashPassword(tempPassword, salt), salt, targetId).run();
  await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(targetId).run();
  return { ok: true, error: "", tempPassword };
}

export async function adminDeleteUser(db, admin, targetId) {
  if (targetId === admin.id) return { ok: false, error: "不能删除自己的管理员账号。" };
  await purgeUser(db, targetId);
  return { ok: true, error: "" };
}

export function isValidAvatarPayload(payload) {
  if (payload === "") return true;
  if (typeof payload !== "string" || payload.length > 260_000) return false;
  try {
    const v = JSON.parse(payload);
    if (v.kind === "upload")
      return typeof v.dataUrl === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v.dataUrl);
    if (v.kind === "preset") return typeof v.id === "string" && /^[a-z]{3,12}$/.test(v.id);
    if (v.kind === "glyph")
      return typeof v.text === "string" && [...v.text.trim()].length >= 1
        && [...v.text.trim()].length <= 2
        && typeof v.palette === "string" && /^[a-z]{3,12}$/.test(v.palette);
    return false;
  } catch { return false; }
}

// ---------- 第三方一键登录（authorization-code 跳转 + PKCE） ----------
// Client ID：app_config 优先，wrangler vars 预置兜底。
// Client Secret：只读 Worker secret，绝不入库/下发/写日志。
const CONFIG_KEYS = {
  github: "github_client_id", google: "google_client_id",
  masterKey: "oauth_secret_master_key",
  emailFrom: "email_from",
  resendKeyEnc: "resend_api_key_enc",
  brevoKeyEnc: "brevo_api_key_enc",
  emailCodeRequired: "email_code_required",
};
const SECRET_ENV = { github: "GITHUB_CLIENT_SECRET", google: "GOOGLE_CLIENT_SECRET" };
const CLIENT_ID_ENV = { github: "GITHUB_CLIENT_ID", google: "GOOGLE_CLIENT_ID" };
const PROVIDER_NAME = { github: "GitHub", google: "Google" };

async function readConfigMap(db) {
  await ensureAuthSchema(db);
  const rows = (await db.prepare("SELECT key, value FROM app_config").all()).results || [];
  return new Map(rows.map((r) => [r.key, r.value]));
}
async function setConfigValue(db, key, value) {
  await db.prepare(`INSERT INTO app_config(key,value) VALUES(?,?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(key, value).run();
}
/** 强制验码开关（后台可调）：app_config 无此行/非 "1" 一律视为关（默认关）。 */
const emailCodeRequiredFromMap = (map) =>
  map.get(CONFIG_KEYS.emailCodeRequired) === "1";

// 发信 API Key 加密存储（与 Space 版同格式 v1.<iv>.<ct>、同主密钥键名）：
// 主密钥首次保存时随机生成单独存一行；库里只有密文，Key 只在发信时
// 于服务端内存短暂出现，不下发前端、不写日志、后台只报已配置/未配置。
const bytesToB64url = (bytes) => {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const b64urlToBytes = (s) => {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/")
    + "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
async function masterKey(db, map, create) {
  let raw = map.get(CONFIG_KEYS.masterKey) || "";
  if (!raw) {
    if (!create) return null;
    raw = bytesToB64url(crypto.getRandomValues(new Uint8Array(32)));
    await setConfigValue(db, CONFIG_KEYS.masterKey, raw);
    map.set(CONFIG_KEYS.masterKey, raw);
  }
  try {
    const bytes = b64urlToBytes(raw);
    if (bytes.length !== 32) return null;
    return await crypto.subtle.importKey("raw", bytes, "AES-GCM", false,
      ["encrypt", "decrypt"]);
  } catch { return null; }
}
async function encryptSecret(db, map, secret) {
  const key = await masterKey(db, map, true);
  if (!key) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, key, encoder.encode(secret));
  return `v1.${bytesToB64url(iv)}.${bytesToB64url(new Uint8Array(ct))}`;
}
async function decryptConfigSecret(db, map, configKey) {
  const enc = map.get(configKey) || "";
  if (!enc) return "";
  const [ver, ivPart, ctPart] = enc.split(".");
  if (ver !== "v1" || !ivPart || !ctPart) return "";
  const key = await masterKey(db, map, false);
  if (!key) return "";
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64urlToBytes(ivPart) }, key,
      b64urlToBytes(ctPart));
    return new TextDecoder().decode(plain);
  } catch { return ""; }
}
/** 发信人格式：纯邮箱，或 名称 <邮箱>（名称不含尖括号/换行）；空串合法=默认。 */
function validEmailFrom(raw) {
  if (!raw) return true;
  if (raw.length > 254 || /[\r\n]/.test(raw)) return false;
  const m = raw.match(/^(?:[^<>]{1,60}<)?([^<>\s]+@[^<>\s]+)>?$/);
  if (!m) return false;
  if (raw.includes("<") !== raw.endsWith(">")) return false;
  return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(m[1] || "");
}
export async function getAuthConfig(db, env = {}) {
  const map = await readConfigMap(db);
  const id = (provider) => map.get(CONFIG_KEYS[provider]) || env[CLIENT_ID_ENV[provider]] || "";
  const mail = await readMailConfig(db, env, map);
  return {
    githubClientId: id("github"),
    googleClientId: id("google"),
    githubSecretConfigured: !!env[SECRET_ENV.github],
    googleSecretConfigured: !!env[SECRET_ENV.google],
    // 邮箱验证码：发信人可回显（非密钥，空=默认），密钥只报是否已配置
    emailFrom: map.get(CONFIG_KEYS.emailFrom) || "",
    resendConfigured: !!mail.resendKey,
    brevoConfigured: !!mail.brevoKey,
    // 开关状态（后台勾选，默认关）与实际是否强制验码分开报：
    // emailCodeEnabled=true 才表示注册/绑邮箱须验码（开关开且发信已配置）
    emailCodeRequired: emailCodeRequiredFromMap(map),
    emailCodeEnabled: emailCodeRequiredFromMap(map)
      && !!(mail.resendKey || mail.brevoKey),
  };
}
export async function setAuthConfig(db, env, input) {
  const fail = async (error) => ({ ok: false, error, config: await getAuthConfig(db, env) });
  // Secret 不经本站保存：拒绝任何经接口提交/清空 Secret 的请求
  if (input.githubClientSecret || input.googleClientSecret
    || input.clearGithubSecret || input.clearGoogleSecret)
    return fail("Client Secret 不经本站保存：请在 Cloudflare 后台 Worker「guanxing」→ Settings → Variables and Secrets 以 Secret 类型填入 GITHUB_CLIENT_SECRET / GOOGLE_CLIENT_SECRET。");
  // 缺省=保持原样（发信区单独保存不能清掉 Client ID，反之亦然）
  const github = input.githubClientId === undefined
    ? undefined : String(input.githubClientId || "").trim();
  const google = input.googleClientId === undefined
    ? undefined : String(input.googleClientId || "").trim();
  if ((github && !/^[A-Za-z0-9_-]{8,100}$/.test(github))
    || (google && !/^[A-Za-z0-9_.-]{8,200}$/.test(google)))
    return fail("Client ID 格式不对，请从 GitHub / Google 控制台原样复制。");
  const emailFrom = input.emailFrom === undefined
    ? undefined : String(input.emailFrom || "").trim();
  // 强制验码开关：缺省=保持原样；只接受布尔（后台勾选），默认关
  const emailCodeRequired = input.emailCodeRequired === undefined
    ? undefined : input.emailCodeRequired;
  if (emailCodeRequired !== undefined && typeof emailCodeRequired !== "boolean")
    return fail("邮箱验证码开关格式不对，请在后台勾选后保存。");
  if (emailFrom !== undefined && !validEmailFrom(emailFrom))
    return fail("发信人格式不对：填纯邮箱，或「观星阁 <noreply@damengmeng.us.ci>」这种形式。");
  const secrets = [
    { label: "Resend API Key", key: CONFIG_KEYS.resendKeyEnc,
      secret: String(input.resendApiKey || "").trim(), clear: !!input.clearResendKey },
    { label: "Brevo API Key", key: CONFIG_KEYS.brevoKeyEnc,
      secret: String(input.brevoApiKey || "").trim(), clear: !!input.clearBrevoKey },
  ];
  for (const { label, secret, clear } of secrets) {
    if (secret && clear)
      return fail(`${label} 不能同时填写和清空，请只选一种。`);
    if (secret && (secret.length < 8 || secret.length > 200 || /\s/.test(secret)))
      return fail(`${label} 格式不对，请从控制台原样复制（不要带空格）。`);
  }
  const map = await readConfigMap(db);
  if (github !== undefined) await setConfigValue(db, CONFIG_KEYS.github, github);
  if (google !== undefined) await setConfigValue(db, CONFIG_KEYS.google, google);
  if (emailFrom !== undefined)
    await setConfigValue(db, CONFIG_KEYS.emailFrom, emailFrom);
  if (emailCodeRequired !== undefined)
    await setConfigValue(db, CONFIG_KEYS.emailCodeRequired,
      emailCodeRequired ? "1" : "0");
  for (const { key, secret, clear } of secrets) {
    if (clear) await setConfigValue(db, key, "");
    else if (secret) {
      const enc = await encryptSecret(db, map, secret);
      if (!enc) return fail("密钥加密保存失败，请稍后重试。");
      await setConfigValue(db, key, enc);
    }
  }
  return { ok: true, error: "", config: await getAuthConfig(db, env) };
}

async function settleOAuth(db, profile, linkToken) {
  await ensureAuthSchema(db);
  const linked = await db.prepare(
    "SELECT * FROM oauth_identities WHERE provider = ? AND provider_user_id = ?")
    .bind(profile.provider, profile.providerUserId).first();
  const linkUser = linkToken ? await requireUser(db, linkToken) : null;
  if (linked) {
    if (linkUser && linked.user_id !== linkUser.id)
      return { status: "error", error: "这个第三方账号已绑定其他观星阁账号。" };
    const user = await db.prepare("SELECT * FROM users WHERE id = ?")
      .bind(linked.user_id).first();
    if (!user) return { status: "error", error: "绑定的账号不存在，请联系管理员。" };
    if (user.status !== "active")
      return { status: "error", error: "这个账号已被管理员停用，请联系管理员恢复。" };
    const now = Date.now();
    await db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").bind(now, user.id).run();
    return { status: "ok", created: false,
      token: linkUser ? linkToken : await createSession(db, user.id),
      user: await publicUser(db, { ...user, last_login_at: now }) };
  }
  const insertIdentity = (userId) => db.prepare(
    `INSERT INTO oauth_identities(provider,provider_user_id,user_id,provider_email,created_at)
     VALUES(?,?,?,?,?)`)
    .bind(profile.provider, profile.providerUserId, userId, profile.verifiedEmail, Date.now()).run();
  if (linkUser) {
    await insertIdentity(linkUser.id);
    if (!linkUser.email && profile.verifiedEmail) {
      const hit = await db.prepare("SELECT id FROM users WHERE email_lower = ?")
        .bind(profile.verifiedEmail.toLowerCase()).first();
      if (!hit) {
        // provider 已验证邮箱：记 email_verified_at
        const verifiedAt = Date.now();
        await db.prepare(
          "UPDATE users SET email = ?, email_lower = ?, email_verified_at = ? WHERE id = ?")
          .bind(profile.verifiedEmail, profile.verifiedEmail.toLowerCase(),
            verifiedAt, linkUser.id).run();
        linkUser.email = profile.verifiedEmail;
        linkUser.email_verified_at = verifiedAt;
      }
    }
    return { status: "ok", created: false, token: linkToken,
      user: await publicUser(db, linkUser) };
  }
  if (profile.verifiedEmail) {
    // verifiedEmail 仅来自 provider 已验证邮箱（Google email_verified / GitHub verified），
    // 同邮箱视为同一人：自动绑定到已有账号并登录，不再报错让用户手动绑定。
    const hit = await db.prepare("SELECT * FROM users WHERE email_lower = ?")
      .bind(profile.verifiedEmail.toLowerCase()).first();
    if (hit) {
      if (hit.status !== "active")
        return { status: "error", error: "这个账号已被管理员停用，请联系管理员恢复。" };
      await insertIdentity(hit.id);
      const now = Date.now();
      const emailVerifiedAt = hit.email_verified_at ?? now;
      await db.prepare(
        "UPDATE users SET last_login_at = ?, email_verified_at = ? WHERE id = ?")
        .bind(now, emailVerifiedAt, hit.id).run();
      return { status: "ok", created: false, token: await createSession(db, hit.id),
        user: await publicUser(db,
          { ...hit, last_login_at: now, email_verified_at: emailVerifiedAt }) };
    }
  }
  const username = await generateUsername(db, profile.usernameSeed);
  const salt = randomHex(16);
  const user = {
    id: randomHex(16), username, username_lower: username.toLowerCase(),
    display_name: String(profile.displayName || "").trim().slice(0, 30) || username,
    email: profile.verifiedEmail, email_lower: profile.verifiedEmail.toLowerCase(),
    email_verified_at: profile.verifiedEmail ? Date.now() : null,
    password_hash: await hashPassword(randomHex(32), salt), password_salt: salt,
    password_set: 0, role: "member", status: "active",
    failed_count: 0, locked_until: 0, created_at: Date.now(), last_login_at: Date.now(),
  };
  await db.prepare(`INSERT INTO users(id,username,username_lower,display_name,email,email_lower,
    email_verified_at,password_hash,password_salt,password_set,role,status,failed_count,locked_until,created_at,last_login_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(user.id, user.username, user.username_lower, user.display_name, user.email,
      user.email_lower, user.email_verified_at, user.password_hash, user.password_salt, 0,
      user.role, user.status, 0, 0, user.created_at, user.last_login_at).run();
  await insertIdentity(user.id);
  return { status: "ok", created: true, token: await createSession(db, user.id),
    user: await publicUser(db, user) };
}

async function fetchJson(url, init) {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(12_000) });
    const data = await res.json().catch(() => null);
    return data && typeof data === "object" ? data : null;
  } catch { return null; }
}
const str = (v) => (typeof v === "string" ? v : "");

function validRedirectUri(provider, raw) {
  try {
    const u = new URL(raw);
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    if (u.protocol !== "https:" && !(local && u.protocol === "http:")) return false;
    if (u.hash) return false;
    return u.searchParams.get("oauth_provider") === provider;
  } catch { return false; }
}
function exchangeError(provider, code) {
  const name = PROVIDER_NAME[provider];
  if (code === "redirect_uri_mismatch")
    return `${name} 回调地址与应用登记的不一致，请管理员在「用户管理 → 第三方一键登录」核对回调 URL 后到 ${name} 控制台登记。`;
  if (["incorrect_client_credentials", "invalid_client", "unauthorized_client"].includes(code))
    return `站点 ${name} 登录配置有误（Client ID 与 Worker secret 中的 Client Secret 不匹配），请管理员检查后重试。`;
  if (["bad_verification_code", "invalid_grant", "expired_token"].includes(code))
    return `${name} 授权已失效，请重新点 ${name} 登录。`;
  if (code === "access_denied") return `你已取消 ${name} 授权。`;
  return `${name} 授权失败，请重新点 ${name} 登录。`;
}
async function githubProfile(accessToken) {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "Guanxing",
  };
  const me = await fetchJson("https://api.github.com/user", { headers });
  if (!me || typeof me.id !== "number") return null;
  let verifiedEmail = "";
  try {
    const res = await fetch("https://api.github.com/user/emails",
      { headers, signal: AbortSignal.timeout(12_000) });
    const emails = await res.json().catch(() => null);
    const pick = Array.isArray(emails)
      ? emails.find((e) => e.primary === true && e.verified === true)
        ?? emails.find((e) => e.verified === true)
      : undefined;
    verifiedEmail = str(pick?.email);
  } catch { /* 拿不到邮箱也能建号 */ }
  return { provider: "github", providerUserId: String(me.id), verifiedEmail,
    displayName: str(me.name) || str(me.login), usernameSeed: str(me.login) };
}

export async function oauthExchange(db, env, input) {
  const provider = input.provider;
  const name = PROVIDER_NAME[provider];
  if (!name) return { status: "error", error: "不支持的第三方登录。" };
  const config = await getAuthConfig(db, env);
  const clientId = provider === "github" ? config.githubClientId : config.googleClientId;
  const clientSecret = env[SECRET_ENV[provider]] || "";
  if (!clientId || !clientSecret)
    return { status: "error",
      error: `${name} 一键登录尚未配置完整：管理员在「用户管理 → 第三方一键登录」确认 Client ID，并在 Cloudflare Worker secret ${SECRET_ENV[provider]} 填入 Client Secret 后即可启用。` };
  if (!validRedirectUri(provider, input.redirectUri))
    return { status: "error", error: `${name} 回调地址不合法，请重新点 ${name} 登录。` };

  if (provider === "github") {
    const data = await fetchJson("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        client_id: clientId, client_secret: clientSecret,
        code: input.code, redirect_uri: input.redirectUri,
        code_verifier: input.codeVerifier,
      }),
    });
    if (!data) return { status: "error", error: "连不上 GitHub，请检查网络后重试。" };
    const accessToken = str(data.access_token);
    if (!accessToken) return { status: "error", error: exchangeError(provider, str(data.error)) };
    const profile = await githubProfile(accessToken);
    if (!profile) return { status: "error", error: "读取 GitHub 账号失败，请重试。" };
    return settleOAuth(db, profile, input.linkToken || "");
  }

  const tokenData = await fetchJson("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: input.code, client_id: clientId, client_secret: clientSecret,
      redirect_uri: input.redirectUri, grant_type: "authorization_code",
      code_verifier: input.codeVerifier,
    }).toString(),
  });
  if (!tokenData) return { status: "error", error: "连不上 Google，请检查网络后重试。" };
  const idToken = str(tokenData.id_token);
  if (!idToken) return { status: "error", error: exchangeError(provider, str(tokenData.error)) };
  const data = await fetchJson(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!data) return { status: "error", error: "连不上 Google 校验服务，请重试。" };
  if (str(data.aud) !== clientId || !str(data.sub))
    return { status: "error", error: "Google 登录校验未通过，请重试。" };
  const exp = Number(str(data.exp));
  if (!exp || exp * 1000 < Date.now())
    return { status: "error", error: "Google 登录已过期，请重新点 Google 登录。" };
  if (!input.nonce || str(data.nonce) !== input.nonce)
    return { status: "error", error: "Google 登录校验未通过，请重新点 Google 登录。" };
  const email = str(data.email);
  const verified = data.email_verified === true || data.email_verified === "true";
  return settleOAuth(db, {
    provider: "google", providerUserId: str(data.sub),
    verifiedEmail: verified ? email : "",
    displayName: str(data.name) || email.split("@")[0] || "",
    usernameSeed: email.split("@")[0] || "",
  }, input.linkToken || "");
}

// ---------- 邮箱验证码（注册 / 绑定邮箱） ----------
//
// 与 Space 版 server/src/auth.ts 同口径：6 位数字码，10 分钟有效，
// 库里只存加盐 SHA-256 哈希（salt + purpose + email_lower + code），
// 明文只出现在发出的邮件里；验错 attempts+1，>=5 作废；验对即
// consumed，一次性。发码限流按单邮箱（不分 purpose）：60 秒冷却、
// 1 小时<=5、1 天<=10；CF 端另加 IP 限频 1 小时<=20（ip_hash 只存哈希）。
// 发信走 Resend API（优先），失败或未配置时备用 Brevo；Key 由管理员
// 后台填写加密存 app_config，Worker secret MAIL_API_KEY /
// BREVO_API_KEY 兜底；发信人后台可填、MAIL_FROM 兜底，默认
// noreply@damengmeng.us.ci。关键口径：强制验码开关默认关，不锁死
// 注册——关时 sendEmailCode 明确报已关闭且不发码，register/bind
// 直接可用（Key 保留）；管理员后台开启且发信已配置后才强制验码。
// 发送前先过邮箱白名单，不合规不发信。

const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
const EMAIL_CODE_COOLDOWN_MS = 60 * 1000;
const EMAIL_CODE_MAX_ATTEMPTS = 5;
const EMAIL_CODE_HOUR_LIMIT = 5;
const EMAIL_CODE_DAY_LIMIT = 10;
const EMAIL_CODE_IP_HOUR_LIMIT = 20;
const DEFAULT_EMAIL_FROM = "noreply@damengmeng.us.ci";

export const EMAIL_CODE_NOT_CONFIGURED =
  "邮箱验证码发信尚未配置：管理员登录后在「用户管理 → 邮箱验证码」填入 Brevo（或 Resend）API Key 并勾选开启强制验码后启用；未启用期间可直接注册/绑定邮箱。";

/** 后台加密存的 Key 优先，Worker secret 兜底；发信人同理。 */
async function readMailConfig(db, env = {}, map) {
  const config = map || await readConfigMap(db);
  const storedFrom = String(config.get(CONFIG_KEYS.emailFrom) || "").trim();
  const envFrom = String(env.MAIL_FROM || "").trim();
  const from = validEmailFrom(storedFrom) && storedFrom ? storedFrom
    : validEmailFrom(envFrom) && envFrom ? envFrom : DEFAULT_EMAIL_FROM;
  return {
    from,
    resendKey: (await decryptConfigSecret(db, config, CONFIG_KEYS.resendKeyEnc))
      || String(env.MAIL_API_KEY || "").trim(),
    brevoKey: (await decryptConfigSecret(db, config, CONFIG_KEYS.brevoKeyEnc))
      || String(env.BREVO_API_KEY || "").trim(),
  };
}

/** 是否强制验码：后台开关开（默认关）且发信已配置（Key/secret 任一可用）。 */
export async function emailCodeEnabled(db, env = {}) {
  const map = await readConfigMap(db);
  if (!emailCodeRequiredFromMap(map)) return false;
  const mail = await readMailConfig(db, env, map);
  return !!(mail.resendKey || mail.brevoKey);
}

const codeHash = (salt, purpose, emailLower, code) =>
  sha256Hex(`${salt}:${purpose}:${emailLower}:${code}`);

function randomEmailCode() {
  // 拒绝采样去模偏差：只接受 < 4294000000 的 32 位随机数
  const buf = new Uint32Array(1);
  do { crypto.getRandomValues(buf); } while ((buf[0] ?? 0) >= 4_294_000_000);
  return String((buf[0] ?? 0) % 1_000_000).padStart(6, "0");
}

function parseFrom(from) {
  const m = from.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  if (m) return { name: (m[1] ?? "").trim(), email: (m[2] ?? "").trim() };
  return { name: "", email: from.trim() };
}

async function providerError(provider, res) {
  let detail = "";
  try {
    const body = await res.text();
    try { const j = JSON.parse(body); detail = [j.code, j.message || j.error].filter(Boolean).join(": "); }
    catch { detail = body; }
  } catch {}
  detail = String(detail || "").replace(/\s+/g, " ").trim().slice(0, 300);
  console.error(`[mail] ${provider} send failed status=${res.status} detail=${detail}`);
  return { ok: false, provider, status: res.status, detail };
}
async function sendViaResend(mail, to, subject, text, html) {
  try {
    const sender = parseFrom(mail.from);
    const from = sender.name ? mail.from : `观星阁 <${sender.email}>`;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${mail.resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
      signal: AbortSignal.timeout(12_000),
    });
    return res.ok ? { ok: true, provider: "Resend", status: res.status, detail: "" }
      : providerError("Resend", res);
  } catch (e) {
    console.error(`[mail] Resend send exception ${e?.message || e}`);
    return { ok: false, provider: "Resend", status: 0, detail: String(e?.message || e).slice(0, 300) };
  }
}
async function sendViaBrevo(mail, to, subject, text, html) {
  try {
    const sender = parseFrom(mail.from);
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": mail.brevoKey, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: { name: sender.name || "观星阁", email: sender.email },
        to: [{ email: to }], subject, textContent: text, htmlContent: html,
      }),
      signal: AbortSignal.timeout(12_000),
    });
    return res.ok ? { ok: true, provider: "Brevo", status: res.status, detail: "" }
      : providerError("Brevo", res);
  } catch (e) {
    console.error(`[mail] Brevo send exception ${e?.message || e}`);
    return { ok: false, provider: "Brevo", status: 0, detail: String(e?.message || e).slice(0, 300) };
  }
}
async function deliverMail(mail, to, subject, text, html) {
  const errors = [];
  if (mail.resendKey) { const r = await sendViaResend(mail, to, subject, text, html); if (r.ok) return r; errors.push(r); }
  if (mail.brevoKey) { const r = await sendViaBrevo(mail, to, subject, text, html); if (r.ok) return r; errors.push(r); }
  return { ok: false, errors };
}
export async function adminTestEmail(db, env, user, toRaw) {
  const mail = await readMailConfig(db, env);
  if (!mail.resendKey && !mail.brevoKey) return { ok: false, error: EMAIL_CODE_NOT_CONFIGURED };
  const to = String(toRaw || user?.email || "").trim();
  const check = validateEmail(to);
  if (!check.ok) return { ok: false, error: check.error };
  const r = await deliverMail(mail, check.email, "观星阁发信测试",
    "这是一封观星阁邮箱验证码发信测试邮件，收到即说明发信通道正常。",
    "<p>这是一封观星阁邮箱验证码发信测试邮件，收到即说明发信通道正常。</p>");
  if (r.ok) return { ok: true, error: "", provider: r.provider, from: mail.from, to: check.email };
  const detail = r.errors.map(e => `${e.provider} ${e.status || ""} ${e.detail}`.trim()).join("；");
  return { ok: false, error: `测试邮件发送失败（发件人 ${mail.from}）：${detail}`, from: mail.from, to: check.email };
}

/**
 * 发送邮箱验证码。purpose=register 无需登录（邮箱已注册则明确报错，
 * 与注册接口口径一致）；purpose=bind 须传已登录 user，码绑定该账号。
 * 开关关时明确报已关闭、不发码；开关开但未配置密钥时报未配置，绝不假装已发送。
 */
export async function sendEmailCode(db, env, input) {
  await ensureAuthSchema(db);
  const fail = (error, configured = true, retryAfterSeconds = 0) => ({
    ok: false, error, configured, retryAfterSeconds,
    expiresInSeconds: EMAIL_CODE_TTL_MS / 1000,
  });
  // 发送前先过邮箱白名单（QQ/163/Gmail 等、拦临时邮箱），不合规不发信
  const check = validateEmail(input.email);
  if (!check.ok) return fail(check.error);
  const email = check.email;
  if (input.purpose === "bind" && !input.user)
    return fail("登录已失效，请重新登录后再绑定邮箱。");

  // 开关关（默认）时不发码、不烧额度：明确告知可直接注册/绑定。
  // configured=false 与前端口径一致（不强制填码）；后台测试发信不受影响。
  const map = await readConfigMap(db);
  if (!emailCodeRequiredFromMap(map))
    return fail("邮箱验证码当前已关闭，可直接注册/绑定邮箱，无需验证码。", false);
  const mail = await readMailConfig(db, env, map);
  if (!mail.resendKey && !mail.brevoKey)
    return fail(EMAIL_CODE_NOT_CONFIGURED, false);

  const emailLower = email.toLowerCase();
  const hit = await db.prepare("SELECT id FROM users WHERE email_lower = ?")
    .bind(emailLower).first();
  if (input.purpose === "register" && hit)
    return fail("这个邮箱已注册，直接用邮箱登录即可。");
  if (input.purpose === "bind" && hit && hit.id !== input.user?.id)
    return fail("这个邮箱已被其他账号使用。");

  const now = Date.now();
  const recent = (await db.prepare(
    `SELECT created_at FROM email_verification_codes
     WHERE email_lower = ? AND created_at >= ? ORDER BY created_at DESC`)
    .bind(emailLower, now - 24 * 60 * 60 * 1000).all()).results || [];
  const latest = recent[0]?.created_at ?? 0;
  if (now - latest < EMAIL_CODE_COOLDOWN_MS) {
    const wait = Math.ceil((EMAIL_CODE_COOLDOWN_MS - (now - latest)) / 1000);
    return fail(`验证码刚发送过，请 ${wait} 秒后再试。`, true, wait);
  }
  const hourCount = recent.filter(
    (r) => r.created_at >= now - 60 * 60 * 1000).length;
  if (hourCount >= EMAIL_CODE_HOUR_LIMIT)
    return fail("这个邮箱 1 小时内发送次数已达上限（5 次），请稍后再试。", true, 3600);
  if (recent.length >= EMAIL_CODE_DAY_LIMIT)
    return fail("这个邮箱今天发送次数已达上限（10 次），请明天再试。", true, 86400);

  // CF 端另加 IP 限频：同一 IP 1 小时最多发 20 次（防轰炸烧额度）
  const ipHash = input.ip ? await sha256Hex(`ip:${input.ip}`) : "";
  if (ipHash) {
    const ipRow = await db.prepare(
      `SELECT COUNT(*) AS n FROM email_verification_codes
       WHERE ip_hash = ? AND created_at >= ?`)
      .bind(ipHash, now - 60 * 60 * 1000).first();
    if ((ipRow?.n ?? 0) >= EMAIL_CODE_IP_HOUR_LIMIT)
      return fail("发送太频繁，请稍后再试。", true, 3600);
  }

  // 新码作废同邮箱同 purpose 的旧未用码（过期置为 now）
  await db.prepare(
    `UPDATE email_verification_codes SET expires_at = ?
     WHERE email_lower = ? AND purpose = ? AND consumed_at IS NULL AND expires_at >= ?`)
    .bind(now, emailLower, input.purpose, now).run();
  // 顺手清掉 7 天前的历史码，表不无限膨胀（限流只需近 1 天）
  await db.prepare(
    "DELETE FROM email_verification_codes WHERE email_lower = ? AND created_at < ?")
    .bind(emailLower, now - 7 * 24 * 60 * 60 * 1000).run();

  const code = randomEmailCode();
  const salt = randomHex(16);
  const id = randomHex(16);
  await db.prepare(
    `INSERT INTO email_verification_codes
     (id,email_lower,purpose,user_id,code_hash,salt,attempts,expires_at,consumed_at,ip_hash,created_at)
     VALUES(?,?,?,?,?,?,0,?,NULL,?,?)`)
    .bind(id, emailLower, input.purpose,
      input.purpose === "bind" ? (input.user?.id ?? "") : "",
      await codeHash(salt, input.purpose, emailLower, code), salt,
      now + EMAIL_CODE_TTL_MS, ipHash, now).run();

  const actionLabel = input.purpose === "register" ? "注册" : "绑定邮箱";
  const subject = `${actionLabel}验证码：${code}`;
  const text = `你正在观星阁${actionLabel}，验证码是 ${code}，10 分钟内有效。\n`
    + "请勿把验证码告诉任何人；若非本人操作，忽略这封邮件即可。";
  const html = `<div style="font-family:sans-serif;line-height:1.7;color:#222">`
    + `<p>你正在观星阁${actionLabel}，验证码是：</p>`
    + `<p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p>`
    + `<p>10 分钟内有效。请勿把验证码告诉任何人；若非本人操作，忽略这封邮件即可。</p></div>`;

  const sent = await deliverMail(mail, email, subject, text, html);
  if (!sent.ok) {
    // 发信失败不烧限流额度：删掉刚插入的码，用户改好配置可立即重试
    await db.prepare("DELETE FROM email_verification_codes WHERE id = ?")
      .bind(id).run();
    const detail = sent.errors.map(e => `${e.provider} ${e.status || ""} ${e.detail}`.trim()).join("；");
    return fail(`验证码邮件发送失败（发件人 ${mail.from}）：${detail}。请管理员检查 API Key、发信域名与账号状态。`);
  }
  return {
    ok: true, error: "", configured: true,
    retryAfterSeconds: EMAIL_CODE_COOLDOWN_MS / 1000,
    expiresInSeconds: EMAIL_CODE_TTL_MS / 1000,
  };
}

/**
 * 校验邮箱验证码。开关关（默认）或未配置发信时 required=false
 * 直接放行（不锁死注册，Key 配置保留）；开关开且已配置时强制验码：
 * 无码/过期/attempts>=5 明确报错，验错计数，
 * 验对即消费（一次性）。bind 码须由同一账号请求。
 */
export async function verifyEmailCode(db, env, email, purpose, codeRaw, userId) {
  await ensureAuthSchema(db);
  if (!(await emailCodeEnabled(db, env)))
    return { ok: true, error: "", required: false };
  const code = String(codeRaw || "").trim();
  if (!/^\d{6}$/.test(code))
    return {
      ok: false, required: true,
      error: "请先点「发送验证码」，再填写邮件里的 6 位验证码。",
    };
  const emailLower = String(email || "").trim().toLowerCase();
  const row = await db.prepare(
    `SELECT * FROM email_verification_codes
     WHERE email_lower = ? AND purpose = ? AND consumed_at IS NULL
     ORDER BY created_at DESC LIMIT 1`)
    .bind(emailLower, purpose).first();
  if (!row || row.expires_at <= Date.now())
    return {
      ok: false, required: true,
      error: "验证码已过期或不存在，请重新获取。",
    };
  if (purpose === "bind" && row.user_id && row.user_id !== userId)
    return {
      ok: false, required: true,
      error: "这个验证码不是当前账号请求的，请重新获取。",
    };
  if (row.attempts >= EMAIL_CODE_MAX_ATTEMPTS)
    return {
      ok: false, required: true,
      error: "验证码错误次数过多已作废，请重新获取。",
    };
  const hash = await codeHash(row.salt, purpose, emailLower, code);
  if (!timingSafeEqual(hash, row.code_hash)) {
    const attempts = row.attempts + 1;
    await db.prepare(
      "UPDATE email_verification_codes SET attempts = ? WHERE id = ?")
      .bind(attempts, row.id).run();
    return {
      ok: false, required: true,
      error: attempts >= EMAIL_CODE_MAX_ATTEMPTS
        ? "验证码错误次数过多已作废，请重新获取。"
        : `验证码不对，还可试 ${EMAIL_CODE_MAX_ATTEMPTS - attempts} 次。`,
    };
  }
  await db.prepare(
    "UPDATE email_verification_codes SET consumed_at = ? WHERE id = ?")
    .bind(Date.now(), row.id).run();
  return { ok: true, error: "", required: true };
}
