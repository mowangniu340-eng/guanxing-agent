// 用户账号层（CF/D1 版）：与 Space 版 server/src/auth.ts 同口径——
// PBKDF2-SHA256 100k 轮（Workers 上限）+随机盐、会话只存 token 哈希、30 天过期、
// 连续失败 8 次锁定 10 分钟、停用即失效、每用户数据隔离、管理员管用户。
// 表在现有 D1 中新增（users/sessions/user_data/saved_charts），不重导图谱；
// 首次调用幂等建表并预置管理员 niu（仅当该用户名不存在时写入，防抢注提升）。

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

const toPublic = (u) => ({
  id: u.id, username: u.username, displayName: u.display_name,
  role: u.role, status: u.status,
  createdAt: u.created_at, lastLoginAt: u.last_login_at,
});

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
export const publicUser = toPublic;

export async function registerUser(db, username, displayName, password) {
  await ensureAuthSchema(db);
  const name = String(username || "").trim();
  if (!USERNAME_RE.test(name))
    return { ok: false, error: "用户名需为 3–20 个字符（中文、字母、数字、下划线或连字符）。" };
  if (!password || password.length < 8)
    return { ok: false, error: "密码至少 8 位，建议字母+数字组合。" };
  const lower = name.toLowerCase();
  const existing = await db.prepare("SELECT id FROM users WHERE username_lower = ?")
    .bind(lower).first();
  if (existing) return { ok: false, error: "这个用户名已被注册，换一个试试，或直接登录。" };
  const salt = randomHex(16);
  const user = {
    id: randomHex(16), username: name, username_lower: lower,
    display_name: String(displayName || "").trim().slice(0, 30) || name,
    password_hash: await hashPassword(password, salt), password_salt: salt,
    role: "member", status: "active", failed_count: 0, locked_until: 0,
    created_at: Date.now(), last_login_at: Date.now(),
  };
  await db.prepare(`INSERT INTO users(id,username,username_lower,display_name,password_hash,
    password_salt,role,status,failed_count,locked_until,created_at,last_login_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(user.id, user.username, user.username_lower, user.display_name, user.password_hash,
      user.password_salt, user.role, user.status, 0, 0, user.created_at, user.last_login_at).run();
  return { ok: true, user: toPublic(user), token: await createSession(db, user.id) };
}

export async function loginUser(db, username, password) {
  await ensureAuthSchema(db);
  const lower = String(username || "").trim().toLowerCase();
  const user = await db.prepare("SELECT * FROM users WHERE username_lower = ?").bind(lower).first();
  if (!user) {
    await hashPassword(String(password || ""), "00".repeat(16));
    return { ok: false, error: "用户名或密码不对，请检查后重试。" };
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
      : "用户名或密码不对，请检查后重试。" };
  }
  await db.prepare("UPDATE users SET failed_count = 0, locked_until = 0, last_login_at = ? WHERE id = ?")
    .bind(now, user.id).run();
  return { ok: true, user: toPublic({ ...user, last_login_at: now }),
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
  const hash = await hashPassword(String(currentPassword || ""), user.password_salt);
  if (!timingSafeEqual(hash, user.password_hash)) return { ok: false, error: "当前密码不对。" };
  const salt = randomHex(16);
  await db.prepare(`UPDATE users SET password_hash = ?, password_salt = ?,
    failed_count = 0, locked_until = 0 WHERE id = ?`)
    .bind(await hashPassword(newPassword, salt), salt, user.id).run();
  return { ok: true, error: "" };
}

export async function updateProfile(db, user, displayName) {
  const name = String(displayName || "").trim().slice(0, 30) || user.username;
  await db.prepare("UPDATE users SET display_name = ? WHERE id = ?").bind(name, user.id).run();
  return toPublic({ ...user, display_name: name });
}

async function purgeUser(db, userId) {
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM user_data WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM saved_charts WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM users WHERE id = ?").bind(userId),
  ]);
}

export async function deleteOwnAccount(db, user, password) {
  const hash = await hashPassword(String(password || ""), user.password_salt);
  if (!timingSafeEqual(hash, user.password_hash)) return { ok: false, error: "密码不对，未注销。" };
  await purgeUser(db, user.id);
  return { ok: true, error: "" };
}

export const USER_DATA_KINDS = ["ledger", "archive", "mood", "mentor", "brain", "brainVotes", "tour", "avatar"];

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
  const chartMap = new Map(charts.map((c) => [c.user_id, c.n]));
  return users.map((u) => ({
    ...toPublic(u),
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
  await db.prepare(`UPDATE users SET password_hash = ?, password_salt = ?,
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
