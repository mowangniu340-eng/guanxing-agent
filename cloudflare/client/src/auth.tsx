// 登录界面 + 账号管理 + 管理员用户管理。
// 每个账号单独管理：命盘档案、预测账本、命理档案、情绪日记、师承进度
// 都按账号隔离；管理员账号由站长预置，可停用/恢复/重置密码/删除其他用户，普通注册为普通用户。
// 游客只能体验一次（排盘 + 一次完整解读，数据不保存），用完引导注册/登录；
// 计次与拦截在 guest-trial.ts + api.ts，登录用户不受限。
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { api, type ApiResponse } from "./api";

function SafeAreaTopScrim({ backgroundColor }: { backgroundColor?: string }) { return <div aria-hidden style={{ position: "fixed", inset: "0 0 auto 0", height: "env(safe-area-inset-top)", background: backgroundColor, zIndex: 50, pointerEvents: "none" }} />; }
const FIELDS = { authRegister: { username: { name: "username", maxLength: 20 }, displayName: { name: "displayName", maxLength: 30 }, password: { name: "password", maxLength: 72 } }, authLogin: { username: { name: "username", maxLength: 20 }, password: { name: "password", maxLength: 72 } }, authUpdateProfile: { displayName: { name: "displayName", maxLength: 30 } }, authChangePassword: { currentPassword: { name: "currentPassword", maxLength: 72 }, newPassword: { name: "newPassword", maxLength: 72 } }, authDeleteAccount: { password: { name: "password", maxLength: 72 } } };
import { getToken, readData } from "./storage";

export type AuthUser = NonNullable<ApiResponse<typeof api, "authMe">["user"]>;
type SavedChart = ApiResponse<typeof api, "savedChartsList">["charts"][number];
type AdminUser = ApiResponse<typeof api, "adminListUsers">["users"][number];

export interface BirthLike {
  date: string; time: string; gender: "male" | "female"; city?: string;
}

const inputCls = "mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--gold)]";
const goldBtn = "w-full rounded-lg bg-[var(--gold)] px-4 py-3 text-base font-bold text-[#131a2c] disabled:opacity-60";
const ghostBtn = "rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50";
const fmtDate = (ms: number | null) => ms
  ? new Date(ms).toLocaleDateString("zh-CN", { year: "numeric", month: "numeric", day: "numeric" })
  : "—";
const DATA_KIND_LABELS: Record<string, string> = {
  ledger: "预测账本", archive: "命理档案", mood: "情绪日记",
  mentor: "师承进度", brain: "大脑模式偏好", brainVotes: "双版对比投票",
};

export function UserChip({ user, onClick }: { user: AuthUser | null; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      aria-label={user ? `账号管理，当前用户${user.displayName}` : "游客模式，点击登录或注册"}
      className="flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] py-1 pl-1 pr-3 text-sm hover:border-[var(--gold)]">
      <span aria-hidden="true"
        className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--gold)] font-ziwei-serif text-[12px] font-black text-[#131a2c]">
        {user ? user.displayName.slice(0, 1) : "客"}
      </span>
      <span className="max-w-24 truncate font-bold">{user ? user.displayName : "游客"}</span>
      {user?.role === "admin" && (
        <span className="rounded-full bg-[var(--vermillion)] px-1.5 py-px text-[10px] font-bold text-white">管理员</span>
      )}
    </button>
  );
}

/* ================= 登录 / 注册界面 ================= */

export function LoginScreen({ starfield, onAuthed, onGuest, guestTrialUsed }: {
  starfield: ReactNode;
  onAuthed: (user: AuthUser, token: string, persist: boolean) => void;
  onGuest: () => void;
  /** 本机游客体验（排盘 + 一次完整解读）是否已用完，用完只引导注册/登录。 */
  guestTrialUsed: boolean;
}) {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [persist, setPersist] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = username.trim();
    if (name.length < 3) { setError("用户名至少 3 个字符。"); return; }
    if (password.length < 8) { setError("密码至少 8 位。"); return; }
    if (tab === "register" && password !== confirm) {
      setError("两次输入的密码不一致，请重新确认。"); return;
    }
    setError(""); setBusy(true);
    try {
      const r = tab === "register"
        ? await api.authRegister({ username: name, displayName: displayName.trim() || undefined, password })
        : await api.authLogin({ username: name, password });
      if (r.ok && r.user) onAuthed(r.user, r.token, persist);
      else setError(r.error || "操作失败，请重试。");
    } catch {
      setError("网络或服务暂时不可用，请稍后重试。");
    } finally { setBusy(false); }
  };

  const pwField = (id: string, label: string, value: string,
    set: (v: string) => void, autoComplete: string,
    field: typeof FIELDS.authLogin.password) => (
    <div className="mt-4">
      <label htmlFor={id} className="text-sm font-bold">{label}</label>
      <div className="relative">
        <input id={id} type={showPw ? "text" : "password"} value={value}
          autoComplete={autoComplete} {...field}
          onChange={(e) => set(e.target.value)} className={`${inputCls} pr-16`}
          placeholder={tab === "register" ? "至少 8 位，字母+数字更稳" : "输入密码"} />
        <button type="button" onClick={() => setShowPw((v) => !v)}
          aria-label={showPw ? "隐藏密码" : "显示密码"}
          className="absolute right-2 top-1/2 mt-0.5 -translate-y-1/2 rounded-full px-2 py-1 text-xs text-[var(--dim)] hover:text-[var(--gold)]">
          {showPw ? "隐藏" : "显示"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {starfield}
      <main className="relative z-10 mx-auto flex min-h-dvh-safe w-full max-w-md flex-col justify-center px-5 py-6 pb-safe">
        <div className="text-center">
          <div aria-hidden="true" className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-[var(--gold)] font-ziwei-serif text-2xl font-black text-[var(--gold)]">
            紫微
          </div>
          <h1 className="font-ziwei-serif text-2xl font-bold leading-snug">观星阁 · 登录</h1>
          <p className="mt-2 text-sm leading-6 text-[var(--dim)]">
            每位用户单独管理：你的命盘档案、预测账本、命理档案、情绪日记与师承进度
            都保存在自己的账号下，与其他用户互不相通。
          </p>
        </div>

        <form onSubmit={(e) => void submit(e)}
          className="mt-5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex justify-center" role="group" aria-label="登录或注册">
            <div className="flex rounded-full border border-[var(--border)] bg-[var(--bg)] p-1 text-sm">
              {([["login", "登录"], ["register", "注册新账号"]] as const).map(([t, label]) => (
                <button key={t} type="button" aria-pressed={tab === t}
                  onClick={() => { setTab(t); setError(""); }}
                  className={`rounded-full px-4 py-1.5 ${tab === t
                    ? "bg-[var(--gold)] font-bold text-[#131a2c]" : "text-[var(--dim)]"}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="auth-username" className="text-sm font-bold">用户名</label>
            <input id="auth-username" type="text" value={username} {...FIELDS.authRegister.username}
              autoComplete="username" autoCapitalize="none"
              onChange={(e) => setUsername(e.target.value)} className={inputCls}
              placeholder="3–20 个字符，中文/字母/数字均可" />
          </div>
          {tab === "register" && (
            <div className="mt-4">
              <label htmlFor="auth-display" className="text-sm font-bold">
                显示昵称 <span className="font-normal text-[var(--dim)]">（可选，默认用用户名）</span>
              </label>
              <input id="auth-display" type="text" value={displayName} {...FIELDS.authRegister.displayName}
                autoComplete="nickname"
                onChange={(e) => setDisplayName(e.target.value)} className={inputCls}
                placeholder="如：阿牛" />
            </div>
          )}
          {pwField("auth-password", "密码", password, setPassword,
            tab === "register" ? "new-password" : "current-password",
            tab === "register" ? FIELDS.authRegister.password : FIELDS.authLogin.password)}
          {tab === "register" && pwField("auth-confirm", "确认密码", confirm, setConfirm,
            "new-password", FIELDS.authRegister.password)}

          <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm text-[var(--dim)]">
            <input type="checkbox" checked={persist}
              onChange={(e) => setPersist(e.target.checked)}
              className="h-4 w-4 accent-[#c9a86a]" />
            保持登录 30 天（共用设备建议取消勾选）
          </label>

          {error && <p role="alert" className="mt-3 text-sm leading-5 text-[var(--vermillion)]">{error}</p>}
          <button type="submit" disabled={busy} className={`${goldBtn} mt-4`}>
            {busy ? (tab === "register" ? "正在创建账号…" : "正在登录…")
              : tab === "register" ? "注册并进入观星阁" : "登录进入观星阁"}
          </button>
          {tab === "register" && (
            <p className="mt-2.5 text-center text-[12px] leading-5 text-[var(--dim)]">
              注册后为普通用户；管理员可在「账号管理」里管理其他用户。
            </p>
          )}
          {guestTrialUsed ? (
            <p role="status"
              className="mt-2 rounded-lg border border-[var(--gold)]/60 bg-[var(--gold)]/10 px-3.5 py-2.5 text-center text-sm leading-6">
              游客体验已用完（每位游客可排盘体验一次完整解读）。
              <br />
              注册或登录后可继续使用，命盘与数据保存在自己的账号下。
            </p>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={onGuest}
                className="mt-2 w-full rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-60">
                游客体验一次（排盘 + 一次完整解读）
              </button>
              <p className="mt-1.5 text-center text-[12px] leading-5 text-[var(--dim)]">
                游客数据不保存；解读完成后请注册或登录继续使用。
              </p>
            </>
          )}
          <p className="mt-3 text-center text-[11px] leading-4 text-[var(--dim)]">
            密码加密存储；出生信息默认不保存，只有你主动点「保存命盘」才会存入账号。
          </p>
        </form>
      </main>
    </div>
  );
}

/* ================= 我的命盘档案（入口页） ================= */

export function SavedChartsSection({ onPick }: {
  onPick: (birth: BirthLike) => Promise<void>;
}) {
  const [charts, setCharts] = useState<SavedChart[] | null>(null);
  const [picking, setPicking] = useState("");
  useEffect(() => {
    let alive = true;
    api.savedChartsList({ token: getToken() })
      .then((r) => { if (alive) setCharts(r.ok ? r.charts : []); })
      .catch(() => { if (alive) setCharts([]); });
    return () => { alive = false; };
  }, []);
  if (!charts || charts.length === 0) return null;
  return (
    <section aria-label="我的命盘档案"
      className="mt-4 rounded-[var(--radius)] border border-[var(--gold)]/50 bg-[var(--surface)] p-4">
      <h2 className="font-ziwei-serif text-base font-bold text-[var(--gold)]">我的命盘档案</h2>
      <p className="mt-0.5 text-[12px] text-[var(--dim)]">点一张直接排盘对话，不用再输生日。</p>
      <ul className="mt-2.5 grid gap-2">
        {charts.map((c) => (
          <li key={c.id}>
            <button type="button" disabled={!!picking}
              aria-label={`用命盘档案${c.label || "未命名"}排盘`}
              onClick={() => {
                setPicking(c.id);
                void onPick({
                  date: c.date, time: c.time, gender: c.gender,
                  city: c.city || undefined,
                }).finally(() => setPicking(""));
              }}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-left hover:border-[var(--gold)] disabled:opacity-60">
              <span className="min-w-0">
                <span className="block truncate font-ziwei-serif text-[15px] font-bold">
                  {c.label || "未命名命盘"}
                </span>
                <span className="block text-[12px] text-[var(--dim)]">
                  {c.date} {c.time} · {c.gender === "male" ? "男" : "女"}{c.city ? ` · ${c.city}` : ""}
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-[var(--gold)] px-3 py-1 text-[12px] font-bold text-[#131a2c]">
                {picking === c.id ? "排盘中…" : "排盘 →"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ================= 账号管理面板 ================= */

export function AccountPanel({ user, currentBirth, onClose, onUserChange, onLogout, onReplayTour, onPickSaved }: {
  user: AuthUser;
  currentBirth: BirthLike | null;
  onClose: () => void;
  onUserChange: (user: AuthUser) => void;
  onLogout: () => void;
  onReplayTour: () => void;
  onPickSaved: (birth: BirthLike) => Promise<void>;
}) {
  const [tab, setTab] = useState<"account" | "charts" | "admin">("account");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const tabs: { key: typeof tab; label: string }[] = [
    { key: "account", label: "我的账号" },
    { key: "charts", label: "命盘档案" },
    ...(user.role === "admin" ? [{ key: "admin" as const, label: "用户管理" }] : []),
  ];
  const flash = (msg: string) => { setNotice(msg); setError(""); };
  const fail = (msg: string) => { setError(msg); setNotice(""); };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center"
      role="dialog" aria-modal="true" aria-label="账号管理"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] sm:rounded-2xl">
        <header className="flex shrink-0 items-center gap-3 border-b border-[var(--border)] px-4 py-3">
          <span aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--gold)] font-ziwei-serif text-base font-black text-[#131a2c]">
            {user.displayName.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-ziwei-serif text-base font-bold">
              {user.displayName}
              {user.role === "admin" && (
                <span className="ml-2 rounded-full bg-[var(--vermillion)] px-2 py-0.5 align-middle text-[11px] font-bold text-white">管理员</span>
              )}
            </p>
            <p className="truncate text-[12px] text-[var(--dim)]">
              用户名 {user.username} · 注册于 {fmtDate(user.createdAt)}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭账号管理"
            className="shrink-0 rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
            关闭
          </button>
        </header>

        <div className="flex shrink-0 gap-1.5 px-4 pt-3" role="group" aria-label="账号管理页签">
          {tabs.map((t) => (
            <button key={t.key} type="button" aria-pressed={tab === t.key}
              onClick={() => { setTab(t.key); setNotice(""); setError(""); }}
              className={`rounded-full px-3.5 py-1.5 text-sm ${tab === t.key
                ? "bg-[var(--gold)] font-bold text-[#131a2c]"
                : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 pb-safe">
          {notice && <p role="status" className="mb-3 rounded-lg border border-[#4d8a72] bg-[#4d8a72]/15 px-3 py-2 text-sm">{notice}</p>}
          {error && <p role="alert" className="mb-3 rounded-lg border border-[var(--vermillion)] bg-[var(--vermillion)]/10 px-3 py-2 text-sm">{error}</p>}
          {tab === "account" && (
            <AccountTab user={user} onUserChange={onUserChange}
              onLogout={onLogout} onReplayTour={onReplayTour} flash={flash} fail={fail} />
          )}
          {tab === "charts" && (
            <ChartsTab user={user} currentBirth={currentBirth}
              onPickSaved={async (b) => { onClose(); await onPickSaved(b); }}
              flash={flash} fail={fail} />
          )}
          {tab === "admin" && user.role === "admin" && (
            <AdminTab me={user} flash={flash} fail={fail} />
          )}
        </div>
      </div>
    </div>
  );
}

function countOf(kind: "ledger" | "archive" | "mood"): number {
  try {
    const raw = JSON.parse(readData(kind) ?? "[]") as unknown[];
    return Array.isArray(raw) ? raw.length : 0;
  } catch { return 0; }
}

function AccountTab({ user, onUserChange, onLogout, onReplayTour, flash, fail }: {
  user: AuthUser;
  onUserChange: (u: AuthUser) => void;
  onLogout: () => void;
  onReplayTour: () => void;
  flash: (m: string) => void;
  fail: (m: string) => void;
}) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [deletePw, setDeletePw] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState("");
  const [nameError, setNameError] = useState("");

  const saveName = async () => {
    if (!displayName.trim()) { setNameError("昵称不能为空，填一个再保存。"); return; }
    setNameError("");
    setBusy("name");
    try {
      const r = await api.authUpdateProfile({ token: getToken(), displayName: displayName.trim() });
      if (r.ok && r.user) { onUserChange(r.user); flash("昵称已更新。"); }
      else fail(r.error || "更新失败，请重试。");
    } catch { fail("更新失败，请稍后重试。"); } finally { setBusy(""); }
  };
  const savePw = async () => {
    if (newPw.length < 8) { fail("新密码至少 8 位。"); return; }
    setBusy("pw");
    try {
      const r = await api.authChangePassword({
        token: getToken(), currentPassword: currentPw, newPassword: newPw,
      });
      if (r.ok) { setCurrentPw(""); setNewPw(""); flash("密码已修改，下次登录用新密码。"); }
      else fail(r.error || "修改失败，请重试。");
    } catch { fail("修改失败，请稍后重试。"); } finally { setBusy(""); }
  };
  const deleteAccount = async () => {
    setBusy("delete");
    try {
      const r = await api.authDeleteAccount({ token: getToken(), password: deletePw });
      if (r.ok) onLogout();
      else fail(r.error || "注销失败，请重试。");
    } catch { fail("注销失败，请稍后重试。"); } finally { setBusy(""); }
  };

  const stats = [
    { label: "预测账本", value: `${countOf("ledger")} 条` },
    { label: "命理档案", value: `${countOf("archive")} 条` },
    { label: "情绪日记", value: `${countOf("mood")} 天` },
    { label: "最近登录", value: fmtDate(user.lastLoginAt) },
  ];

  return (
    <div>
      <div className="grid grid-cols-4 gap-2 text-center max-sm:grid-cols-2">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-2.5">
            <p className="font-ziwei-serif text-base font-bold text-[var(--gold)]">{s.value}</p>
            <p className="text-[11px] text-[var(--dim)]">{s.label}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12px] leading-5 text-[var(--dim)]">
        以上数据都保存在你的账号下，与其他用户隔离；换设备登录同一账号即可继续使用。
      </p>

      <div className="mt-4">
        <label htmlFor="profile-name" className="text-sm font-bold">显示昵称</label>
        <div className="flex gap-2">
          <input id="profile-name" type="text" value={displayName} {...FIELDS.authUpdateProfile.displayName}
            onChange={(e) => setDisplayName(e.target.value)} className={inputCls} />
          <button type="button" disabled={busy === "name"} onClick={() => void saveName()}
            className="mt-1 shrink-0 rounded-lg bg-[var(--gold)] px-4 text-sm font-bold text-[#131a2c] disabled:opacity-60">
            保存
          </button>
        </div>
        {nameError && <p role="alert" className="mt-1.5 text-sm text-[var(--vermillion)]">{nameError}</p>}
      </div>

      <div className="mt-5 border-t border-[var(--border)] pt-4">
        <p className="text-sm font-bold">修改密码</p>
        <label htmlFor="pw-current" className="mt-2 block text-[12px] text-[var(--dim)]">当前密码</label>
        <input id="pw-current" type="password" value={currentPw} {...FIELDS.authChangePassword.currentPassword}
          autoComplete="current-password"
          onChange={(e) => setCurrentPw(e.target.value)} className={inputCls} />
        <label htmlFor="pw-new" className="mt-2 block text-[12px] text-[var(--dim)]">新密码（至少 8 位）</label>
        <input id="pw-new" type="password" value={newPw} {...FIELDS.authChangePassword.newPassword}
          autoComplete="new-password"
          onChange={(e) => setNewPw(e.target.value)} className={inputCls} />
        <button type="button" disabled={busy === "pw" || !currentPw || !newPw}
          onClick={() => void savePw()} className={`${ghostBtn} mt-3`}>
          {busy === "pw" ? "修改中…" : "确认修改密码"}
        </button>
      </div>

      <div className="mt-6 flex items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5">
        <p className="min-w-0 flex-1 text-sm leading-5">
          <b>功能引导</b>
          <span className="block text-[12px] text-[var(--dim)]">
            分步重看：排盘 → 命盘 → 对话 → 工具菜单 → 时间层 → 大脑模式。
          </span>
        </p>
        <button type="button" onClick={onReplayTour}
          className="shrink-0 rounded-full border border-[var(--gold)]/70 px-3.5 py-1.5 text-sm font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[#131a2c]">
          重看引导
        </button>
      </div>

      <button type="button" onClick={onLogout}
        className="mt-4 w-full rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm font-bold hover:border-[var(--gold)] hover:text-[var(--gold)]">
        退出登录
      </button>

      <div className="mt-5 border-t border-[var(--border)] pt-4">
        {!confirmDelete ? (
          <button type="button" onClick={() => setConfirmDelete(true)}
            className="text-sm text-[var(--vermillion)] underline underline-offset-4">
            注销账号（删除全部个人数据）
          </button>
        ) : (
          <div className="rounded-lg border border-[var(--vermillion)]/60 bg-[var(--vermillion)]/5 p-3">
            <p className="text-sm leading-5">
              注销后账号、命盘档案、账本、档案、日记与进度全部删除，<b>不可恢复</b>。输入密码确认：
            </p>
            <label htmlFor="delete-pw" className="mt-2 block text-[12px] text-[var(--dim)]">账号密码</label>
            <input id="delete-pw" type="password" value={deletePw} {...FIELDS.authDeleteAccount.password}
              autoComplete="current-password"
              onChange={(e) => setDeletePw(e.target.value)} className={inputCls} />
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={busy === "delete" || !deletePw}
                onClick={() => void deleteAccount()}
                className="rounded-lg bg-[var(--vermillion)] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                {busy === "delete" ? "注销中…" : "确认注销"}
              </button>
              <button type="button" onClick={() => { setConfirmDelete(false); setDeletePw(""); }}
                className={ghostBtn}>取消</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ChartsTab({ user, currentBirth, onPickSaved, flash, fail }: {
  user: AuthUser;
  currentBirth: BirthLike | null;
  onPickSaved: (birth: BirthLike) => Promise<void>;
  flash: (m: string) => void;
  fail: (m: string) => void;
}) {
  const [charts, setCharts] = useState<SavedChart[] | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState("");

  const reload = async () => {
    try {
      const r = await api.savedChartsList({ token: getToken() });
      setCharts(r.ok ? r.charts : []);
    } catch { setCharts([]); }
  };
  useEffect(() => { void reload(); }, []);

  const saveCurrent = async () => {
    if (!currentBirth) return;
    setBusy("save");
    try {
      const r = await api.savedChartsAdd({
        token: getToken(),
        label: label.trim() || `${user.displayName}的命盘`,
        date: currentBirth.date, time: currentBirth.time,
        gender: currentBirth.gender, city: currentBirth.city,
      });
      if (r.ok) { setLabel(""); flash("命盘已保存到你的账号，下次登录一键排盘。"); await reload(); }
      else fail(r.error || "保存失败，请重试。");
    } catch { fail("保存失败，请稍后重试。"); } finally { setBusy(""); }
  };
  const remove = async (c: SavedChart) => {
    setBusy(c.id);
    try {
      await api.savedChartsDelete({ token: getToken(), chartId: c.id });
      flash(`已删除命盘档案「${c.label || "未命名"}」。`);
      await reload();
    } catch { fail("删除失败，请稍后重试。"); } finally { setBusy(""); }
  };

  return (
    <div>
      {currentBirth ? (
        <div className="rounded-lg border border-[var(--gold)]/50 bg-[var(--bg)] p-3">
          <p className="text-sm font-bold">保存当前命盘到账号</p>
          <p className="mt-0.5 text-[12px] text-[var(--dim)]">
            {currentBirth.date} {currentBirth.time} · {currentBirth.gender === "male" ? "男" : "女"}
            {currentBirth.city ? ` · ${currentBirth.city}` : ""}。只有你点保存，出生信息才会存入账号。
          </p>
          <label htmlFor="chart-label" className="mt-2 block text-[12px] text-[var(--dim)]">档案名称</label>
          <div className="flex gap-2">
            <input id="chart-label" type="text" value={label} {...FIELDS.savedChartsAdd.label}
              placeholder={`${user.displayName}的命盘`}
              onChange={(e) => setLabel(e.target.value)} className={inputCls} />
            <button type="button" disabled={busy === "save"} onClick={() => void saveCurrent()}
              className="mt-1 shrink-0 rounded-lg bg-[var(--gold)] px-4 text-sm font-bold text-[#131a2c] disabled:opacity-60">
              {busy === "save" ? "保存中…" : "保存"}
            </button>
          </div>
        </div>
      ) : (
        <p className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm leading-5 text-[var(--dim)]">
          排盘后回到这里，可把当前命盘保存到账号；也可以保存家人朋友的盘（在入口页分别排盘后保存）。
        </p>
      )}

      {charts === null ? (
        <p className="mt-4 text-sm text-[var(--dim)]">正在读取命盘档案…</p>
      ) : charts.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--dim)]">还没有保存的命盘档案（最多 20 张）。</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {charts.map((c) => (
            <li key={c.id}
              className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-ziwei-serif text-[15px] font-bold">
                  {c.label || "未命名命盘"}
                </span>
                <span className="block text-[12px] text-[var(--dim)]">
                  {c.date} {c.time} · {c.gender === "male" ? "男" : "女"}{c.city ? ` · ${c.city}` : ""}
                  {" · "}保存于 {fmtDate(c.createdAt)}
                </span>
              </span>
              <button type="button" aria-label={`用命盘档案${c.label || "未命名"}排盘`}
                onClick={() => void onPickSaved({
                  date: c.date, time: c.time, gender: c.gender, city: c.city || undefined,
                })}
                className="shrink-0 rounded-full bg-[var(--gold)] px-3 py-1.5 text-[12px] font-bold text-[#131a2c]">
                排盘
              </button>
              <button type="button" disabled={busy === c.id}
                aria-label={`删除命盘档案${c.label || "未命名"}`}
                onClick={() => void remove(c)}
                className="shrink-0 rounded-full border border-[var(--border)] px-3 py-1.5 text-[12px] text-[var(--dim)] hover:border-[var(--vermillion)] hover:text-[var(--vermillion)] disabled:opacity-50">
                删除
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AdminTab({ me, flash, fail }: {
  me: AuthUser;
  flash: (m: string) => void;
  fail: (m: string) => void;
}) {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [tempPw, setTempPw] = useState<{ username: string; password: string } | null>(null);

  const reload = async () => {
    try {
      const r = await api.adminListUsers({ token: getToken() });
      if (r.ok) setUsers(r.users);
      else { setUsers([]); fail(r.error || "读取用户列表失败。"); }
    } catch { setUsers([]); fail("读取用户列表失败，请稍后重试。"); }
  };
  useEffect(() => { void reload(); }, []);

  const act = async (key: string, fn: () => Promise<{ ok: boolean; error: string }>, done: string) => {
    setBusy(key);
    try {
      const r = await fn();
      if (r.ok) { flash(done); await reload(); }
      else fail(r.error || "操作失败，请重试。");
    } catch { fail("操作失败，请稍后重试。"); } finally { setBusy(""); }
  };
  const resetPw = async (u: AdminUser) => {
    setBusy(`pw-${u.id}`);
    try {
      const r = await api.adminResetUserPassword({ token: getToken(), targetId: u.id });
      if (r.ok) {
        setTempPw({ username: u.username, password: r.tempPassword });
        flash(`已为「${u.displayName}」重置密码，临时密码只显示这一次。`);
      } else fail(r.error || "重置失败，请重试。");
    } catch { fail("重置失败，请稍后重试。"); } finally { setBusy(""); }
  };

  const shown = (users ?? []).filter((u) =>
    !query.trim() || `${u.username}${u.displayName}`.includes(query.trim()));
  const activeCount = (users ?? []).filter((u) => u.status === "active").length;

  return (
    <div>
      <p className="text-sm leading-5 text-[var(--dim)]">
        共 {users?.length ?? 0} 位用户（正常 {activeCount} · 停用 {(users?.length ?? 0) - activeCount}）。
        每位用户的数据单独隔离；停用后对方不能登录且现有会话立即失效。
      </p>
      <label htmlFor="admin-search" className="mt-3 block text-[12px] font-bold text-[var(--dim)]">
        搜索用户
      </label>
      <input id="admin-search" type="text" value={query}
        placeholder="用户名或昵称"
        onChange={(e) => setQuery(e.target.value)} className={inputCls} />

      {tempPw && (
        <div className="mt-3 rounded-lg border border-[var(--gold)] bg-[var(--gold)]/10 px-3 py-2.5 text-sm leading-6">
          用户 <b>{tempPw.username}</b> 的临时密码：
          <code className="mx-1 rounded bg-[var(--bg)] px-2 py-0.5 font-mono font-bold text-[var(--gold)]">
            {tempPw.password}
          </code>
          请转告对方登录后立即修改。
          <button type="button" onClick={() => setTempPw(null)}
            className="ml-2 text-[12px] text-[var(--dim)] underline underline-offset-4">知道了</button>
        </div>
      )}

      {users === null ? (
        <p className="mt-4 text-sm text-[var(--dim)]">正在读取用户列表…</p>
      ) : shown.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--dim)]">没有符合条件的用户。</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {shown.map((u) => (
            <li key={u.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] font-ziwei-serif text-sm font-black text-[var(--gold)]">
                  {u.displayName.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-ziwei-serif text-[15px] font-bold">
                    {u.displayName}
                    <span className="ml-1.5 text-[12px] font-normal text-[var(--dim)]">@{u.username}</span>
                    {u.id === me.id && <span className="ml-1.5 text-[12px] text-[var(--gold)]">（我）</span>}
                  </span>
                  <span className="block text-[12px] leading-5 text-[var(--dim)]">
                    注册 {fmtDate(u.createdAt)} · 最近登录 {fmtDate(u.lastLoginAt)} · 命盘档案 {u.chartCount} 张
                    {u.dataKinds.length > 0 && (
                      <> · 已存{u.dataKinds.map((k) => DATA_KIND_LABELS[k] ?? k).join("、")}</>
                    )}
                  </span>
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${u.role === "admin"
                  ? "bg-[var(--vermillion)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                  {u.role === "admin" ? "管理员" : "普通用户"}
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${u.status === "active"
                  ? "bg-[#4d8a72] text-white" : "bg-[var(--surface-2)] text-[var(--vermillion)]"}`}>
                  {u.status === "active" ? "正常" : "已停用"}
                </span>
              </div>
              {u.id !== me.id && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {u.status === "active" ? (
                    <button type="button" disabled={!!busy}
                      aria-label={`停用用户${u.displayName}`}
                      onClick={() => void act(`status-${u.id}`,
                        () => api.adminSetUserStatus({ token: getToken(), targetId: u.id, status: "disabled" }),
                        `已停用「${u.displayName}」，对方会话已失效。`)}
                      className={ghostBtn}>停用</button>
                  ) : (
                    <button type="button" disabled={!!busy}
                      aria-label={`恢复用户${u.displayName}`}
                      onClick={() => void act(`status-${u.id}`,
                        () => api.adminSetUserStatus({ token: getToken(), targetId: u.id, status: "active" }),
                        `已恢复「${u.displayName}」，对方可重新登录。`)}
                      className={ghostBtn}>恢复</button>
                  )}
                  <button type="button" disabled={!!busy}
                    aria-label={u.role === "admin" ? `把${u.displayName}改为普通用户` : `把${u.displayName}设为管理员`}
                    onClick={() => void act(`role-${u.id}`,
                      () => api.adminSetUserRole({
                        token: getToken(), targetId: u.id,
                        role: u.role === "admin" ? "member" : "admin",
                      }),
                      u.role === "admin" ? `「${u.displayName}」已改为普通用户。` : `「${u.displayName}」已设为管理员。`)}
                    className={ghostBtn}>
                    {u.role === "admin" ? "改为普通用户" : "设为管理员"}
                  </button>
                  <button type="button" disabled={!!busy}
                    aria-label={`重置${u.displayName}的密码`}
                    onClick={() => void resetPw(u)}
                    className={ghostBtn}>重置密码</button>
                  {confirmDeleteId === u.id ? (
                    <>
                      <button type="button" disabled={!!busy}
                        aria-label={`确认删除用户${u.displayName}及其全部数据`}
                        onClick={() => {
                          setConfirmDeleteId("");
                          void act(`delete-${u.id}`,
                            () => api.adminDeleteUser({ token: getToken(), targetId: u.id }),
                            `已删除用户「${u.displayName}」及其全部数据。`);
                        }}
                        className="rounded-full bg-[var(--vermillion)] px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">
                        确认删除全部数据
                      </button>
                      <button type="button" onClick={() => setConfirmDeleteId("")}
                        className={ghostBtn}>取消</button>
                    </>
                  ) : (
                    <button type="button" disabled={!!busy}
                      aria-label={`删除用户${u.displayName}`}
                      onClick={() => setConfirmDeleteId(u.id)}
                      className="rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--vermillion)] hover:border-[var(--vermillion)] disabled:opacity-50">
                      删除用户
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
