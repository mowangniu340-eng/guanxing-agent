// 用户账号层（CF/D1 版）：与 Space 版 server/src/auth.ts 同口径——
// 用户名/邮箱+密码、GitHub/Google authorization-code 跳转授权+PKCE。
// PBKDF2-SHA256 100k 轮（Workers 上限）+随机盐、会话只存 token 哈希、30 天过期、
// 连续失败 8 次锁定 10 分钟、停用即失效、每用户数据隔离、管理员管用户。
// 表在现有 D1 中幂等迁移（users 增 email/password_set，新增
// oauth_identities/app_config），不重导图谱；Client ID 存 app_config
// （或 wrangler vars 预置），Client Secret 只读 Worker secret
// GITHUB_CLIENT_SECRET / GOOGLE_CLIENT_SECRET，绝不入库、绝不下发前端。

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
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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
  email: u.email || "", hasPassword: (u.password_set ?? 1) === 1, providers,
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

export async function registerUser(db, input, displayNameArg, passwordArg) {
  await ensureAuthSchema(db);
  const args = typeof input === "object" && input !== null
    ? input : { username: input, displayName: displayNameArg, password: passwordArg };
  const email = String(args.email || "").trim();
  let name = String(args.username || "").trim();
  const password = String(args.password || "");
  if (email && (email.length > 254 || !EMAIL_RE.test(email)))
    return { ok: false, error: "邮箱格式不对，请检查后重试。" };
  if (!name && !email) return { ok: false, error: "请填写用户名或邮箱。" };
  if (name && !USERNAME_RE.test(name))
    return { ok: false, error: "用户名需为 3–20 个字符（中文、字母、数字、下划线或连字符）。" };
  if (password.length < 8)
    return { ok: false, error: "密码至少 8 位，建议字母+数字组合。" };
  if (email) {
    const hit = await db.prepare("SELECT id FROM users WHERE email_lower = ?")
      .bind(email.toLowerCase()).first();
    if (hit) return { ok: false, error: "这个邮箱已注册，直接用邮箱登录即可。" };
  }
  if (!name) name = await generateUsername(db, email.split("@")[0] || "");
  const lower = name.toLowerCase();
  const existing = await db.prepare("SELECT id FROM users WHERE username_lower = ?")
    .bind(lower).first();
  if (existing) return { ok: false, error: "这个用户名已被注册，换一个试试，或直接登录。" };
  const salt = randomHex(16);
  const user = {
    id: randomHex(16), username: name, username_lower: lower,
    display_name: String(args.displayName || "").trim().slice(0, 30) || name,
    email, email_lower: email.toLowerCase(), password_set: 1,
    password_hash: await hashPassword(password, salt), password_salt: salt,
    role: "member", status: "active", failed_count: 0, locked_until: 0,
    created_at: Date.now(), last_login_at: Date.now(),
  };
  await db.prepare(`INSERT INTO users(id,username,username_lower,display_name,email,email_lower,
    password_hash,password_salt,password_set,role,status,failed_count,locked_until,created_at,last_login_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(user.id, user.username, user.username_lower, user.display_name, user.email,
      user.email_lower, user.password_hash, user.password_salt, 1, user.role, user.status,
      0, 0, user.created_at, user.last_login_at).run();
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

export async function bindEmail(db, user, emailRaw, password) {
  await ensureAuthSchema(db);
  const email = String(emailRaw || "").trim();
  if (email.length > 254 || !EMAIL_RE.test(email))
    return { ok: false, error: "邮箱格式不对，请检查后重试。", user: null };
  if ((user.password_set ?? 1) === 1) {
    const hash = await hashPassword(String(password || ""), user.password_salt);
    if (!timingSafeEqual(hash, user.password_hash))
      return { ok: false, error: "密码不对，未绑定。", user: null };
  }
  const hit = await db.prepare("SELECT id FROM users WHERE email_lower = ?")
    .bind(email.toLowerCase()).first();
  if (hit && hit.id !== user.id)
    return { ok: false, error: "这个邮箱已被其他账号使用。", user: null };
  await db.prepare("UPDATE users SET email = ?, email_lower = ? WHERE id = ?")
    .bind(email, email.toLowerCase(), user.id).run();
  return { ok: true, error: "", user: await publicUser(db, { ...user, email }) };
}

async function purgeUser(db, userId) {
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM oauth_identities WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM user_data WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM saved_charts WHERE user_id = ?").bind(userId),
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
const CONFIG_KEYS = { github: "github_client_id", google: "google_client_id" };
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
export async function getAuthConfig(db, env = {}) {
  const map = await readConfigMap(db);
  const id = (provider) => map.get(CONFIG_KEYS[provider]) || env[CLIENT_ID_ENV[provider]] || "";
  return {
    githubClientId: id("github"),
    googleClientId: id("google"),
    githubSecretConfigured: !!env[SECRET_ENV.github],
    googleSecretConfigured: !!env[SECRET_ENV.google],
  };
}
export async function setAuthConfig(db, env, input) {
  const fail = async (error) => ({ ok: false, error, config: await getAuthConfig(db, env) });
  // Secret 不经本站保存：拒绝任何经接口提交/清空 Secret 的请求
  if (input.githubClientSecret || input.googleClientSecret
    || input.clearGithubSecret || input.clearGoogleSecret)
    return fail("Client Secret 不经本站保存：请在 Cloudflare 后台 Worker「guanxing」→ Settings → Variables and Secrets 以 Secret 类型填入 GITHUB_CLIENT_SECRET / GOOGLE_CLIENT_SECRET。");
  const github = String(input.githubClientId || "").trim();
  const google = String(input.googleClientId || "").trim();
  if ((github && !/^[A-Za-z0-9_-]{8,100}$/.test(github))
    || (google && !/^[A-Za-z0-9_.-]{8,200}$/.test(google)))
    return fail("Client ID 格式不对，请从 GitHub / Google 控制台原样复制。");
  await setConfigValue(db, CONFIG_KEYS.github, github);
  await setConfigValue(db, CONFIG_KEYS.google, google);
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
        await db.prepare("UPDATE users SET email = ?, email_lower = ? WHERE id = ?")
          .bind(profile.verifiedEmail, profile.verifiedEmail.toLowerCase(), linkUser.id).run();
        linkUser.email = profile.verifiedEmail;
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
      await db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").bind(now, hit.id).run();
      return { status: "ok", created: false, token: await createSession(db, hit.id),
        user: await publicUser(db, { ...hit, last_login_at: now }) };
    }
  }
  const username = await generateUsername(db, profile.usernameSeed);
  const salt = randomHex(16);
  const user = {
    id: randomHex(16), username, username_lower: username.toLowerCase(),
    display_name: String(profile.displayName || "").trim().slice(0, 30) || username,
    email: profile.verifiedEmail, email_lower: profile.verifiedEmail.toLowerCase(),
    password_hash: await hashPassword(randomHex(32), salt), password_salt: salt,
    password_set: 0, role: "member", status: "active",
    failed_count: 0, locked_until: 0, created_at: Date.now(), last_login_at: Date.now(),
  };
  await db.prepare(`INSERT INTO users(id,username,username_lower,display_name,email,email_lower,
    password_hash,password_salt,password_set,role,status,failed_count,locked_until,created_at,last_login_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(user.id, user.username, user.username_lower, user.display_name, user.email,
      user.email_lower, user.password_hash, user.password_salt, 0, user.role, user.status,
      0, 0, user.created_at, user.last_login_at).run();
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
