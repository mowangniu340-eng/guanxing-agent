// 每用户独立存储：账本/档案/日记/师承/偏好按当前账号隔离。
//
// - 登录用户：localStorage 用 `基础键:u:<用户id>` 作本地缓存，
//   写入同时同步到服务端账号下（userDataSet），换设备登录自动拉回；
// - 游客（体验一次）：除预测账本外数据只放内存；账本本地保存并显著提示
//   「仅存本机，登录后同步到账号」，登录时合并迁入账号；
// - 历史数据（登录功能上线前的无后缀键）在首次登录时迁入该账号，
//   迁完删除旧键，避免下一个账号重复认领。游客数据不迁入账号。

import { api } from "./api";

export type DataKind = "ledger" | "charts" | "archive" | "mood" | "mentor" | "brain" | "brainVotes" | "tour" | "avatar";

export const BASE_KEYS: Record<DataKind, string> = {
  ledger: "guanxing-ledger-v1",
  charts: "guanxing-charts-v1",
  archive: "guanxing-archive-v1",
  mood: "guanxing-mood-v1",
  mentor: "guanxing-mentor-v1",
  brain: "guanxing-brain",
  brainVotes: "guanxing-brain-votes",
  tour: "guanxing-tour-v1",
  avatar: "guanxing-avatar-v1",
};

export const TOKEN_KEY = "guanxing-session-token";
const LEGACY_CLAIMED_KEY = "guanxing-legacy-claimed";

let scope = "guest";
let token = "";
const syncTimers = new Map<DataKind, ReturnType<typeof setTimeout>>();

export const getToken = () => {
  if (token) return token;
  try {
    return localStorage.getItem(TOKEN_KEY)
      ?? sessionStorage.getItem(TOKEN_KEY) ?? "";
  } catch { return token; }
};
/** persist=true 保持登录30天（localStorage）；false 只保留到关闭页面（sessionStorage）。 */
export const setToken = (t: string, persist = true) => {
  token = t;
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    if (t) (persist ? localStorage : sessionStorage).setItem(TOKEN_KEY, t);
  } catch { /* 忽略 */ }
};

/** 切换数据作用域：登录传用户 id，游客/退出传 null。 */
export const setScope = (userId: string | null) => {
  scope = userId ? `u:${userId}` : "guest";
};
export const currentScope = () => scope;
export const isLoggedInScope = () => scope.startsWith("u:");

const scopedKey = (kind: DataKind) => `${BASE_KEYS[kind]}:${scope}`;

/** 游客数据只存内存：账本/档案/日记/师承/偏好都不落盘，离开即清。 */
const guestMemory = new Map<DataKind, string>();

export function readData(kind: DataKind): string | null {
  if (!isLoggedInScope()) {
    if (kind === "ledger" || kind === "charts") {
      try { return localStorage.getItem(scopedKey(kind)) ?? guestMemory.get(kind) ?? null; }
      catch { return guestMemory.get(kind) ?? null; }
    }
    return guestMemory.get(kind) ?? null;
  }
  try { return localStorage.getItem(scopedKey(kind)); } catch { return null; }
}

export function writeData(kind: DataKind, value: string): void {
  if (!isLoggedInScope()) {
    guestMemory.set(kind, value);
    if (kind === "ledger" || kind === "charts") {
      try { localStorage.setItem(scopedKey(kind), value); } catch { /* 忽略 */ }
    }
    return;
  }
  try { localStorage.setItem(scopedKey(kind), value); } catch { /* 忽略 */ }
  if (isLoggedInScope() && getToken()) {
    const prev = syncTimers.get(kind);
    if (prev) clearTimeout(prev);
    syncTimers.set(kind, setTimeout(() => {
      void api.userDataSet({ token: getToken(), kind, payload: value }).catch(() => { /* 下次写入再同步 */ });
    }, 600));
  }
}

/**
 * 登录后拉取账号数据到本地缓存；服务端没有而本机有历史（无后缀）数据时，
 * 把历史数据迁入账号并上传。返回是否发生了历史迁移（供界面提示）。
 */
export async function hydrateUserData(): Promise<boolean> {
  const t = getToken();
  if (!t || !isLoggedInScope()) return false;
  let migrated = false;
  try {
    const { ok, items } = await api.userDataGet({ token: t });
    if (!ok) return false;
    const serverKinds = new Set(items.map((i) => i.kind));
    for (const item of items) {
      const kind = item.kind as DataKind;
      if (kind in BASE_KEYS) {
        try { localStorage.setItem(scopedKey(kind), item.payload); } catch { /* 忽略 */ }
      }
    }
    // 游客账本迁入账号：按 id 合并（账号已有优先），迁完清游客本地键
    try {
      const guestRaw = localStorage.getItem(`${BASE_KEYS.ledger}:guest`);
      if (guestRaw) {
        const guestEntries = JSON.parse(guestRaw) as Array<{ id?: string }>;
        const localRaw = localStorage.getItem(scopedKey("ledger"));
        const localEntries = localRaw ? JSON.parse(localRaw) as Array<{ id?: string }> : [];
        const ids = new Set(localEntries.map((e) => e.id));
        const merged = [...localEntries, ...guestEntries.filter((e) => e && e.id && !ids.has(e.id))].slice(0, 200);
        const payload = JSON.stringify(merged);
        localStorage.setItem(scopedKey("ledger"), payload);
        void api.userDataSet({ token: t, kind: "ledger", payload }).catch(() => { /* 下次写入再同步 */ });
        localStorage.removeItem(`${BASE_KEYS.ledger}:guest`);
        migrated = true;
      }
    } catch { /* 游客账本迁移失败保留本地键，下次登录再试 */ }
    // 游客命盘档案迁入账号 saved_charts：逐张保存，迁完清游客本地键
    try {
      const guestChartsRaw = localStorage.getItem(`${BASE_KEYS.charts}:guest`);
      if (guestChartsRaw) {
        const guestCharts = JSON.parse(guestChartsRaw) as Array<Record<string, string>>;
        for (const c of guestCharts.slice(0, 20)) {
          if (c && c.date && c.time && c.gender) {
            await api.savedChartsAdd({ token: t, label: c.label || "未命名命盘",
              date: c.date, time: c.time, gender: c.gender, city: c.city || undefined })
              .catch(() => { /* 单张失败不阻断 */ });
          }
        }
        localStorage.removeItem(`${BASE_KEYS.charts}:guest`);
        migrated = true;
      }
    } catch { /* 游客命盘迁移失败保留本地键 */ }
    let claimed = false;
    try { claimed = localStorage.getItem(LEGACY_CLAIMED_KEY) === "1"; } catch { /* 忽略 */ }
    if (!claimed) {
      for (const kind of Object.keys(BASE_KEYS) as DataKind[]) {
        if (serverKinds.has(kind)) continue;
        let legacy: string | null = null;
        try {
          legacy = localStorage.getItem(BASE_KEYS[kind]);
        } catch { /* 忽略 */ }
        const value = legacy;
        if (value) {
          try { localStorage.setItem(scopedKey(kind), value); } catch { /* 忽略 */ }
          void api.userDataSet({ token: t, kind, payload: value }).catch(() => { /* 忽略 */ });
          migrated = true;
        }
        try { localStorage.removeItem(BASE_KEYS[kind]); } catch { /* 忽略 */ }
      }
      try { localStorage.setItem(LEGACY_CLAIMED_KEY, "1"); } catch { /* 忽略 */ }
    }
  } catch { /* 拉取失败保留本地缓存 */ }
  return migrated;
}

/** 清掉游客的内存数据与旧版本遗留的本地 guest 键（游客数据不保存）。 */
export function clearGuestData(): void {
  guestMemory.clear();
  for (const kind of Object.keys(BASE_KEYS) as DataKind[]) {
    if (kind === "ledger" || kind === "charts") continue; // 游客账本/命盘本地保存，登录时迁入账号
    try { localStorage.removeItem(`${BASE_KEYS[kind]}:guest`); } catch { /* 忽略 */ }
  }
}

/** 退出登录时清掉该账号的本地缓存（服务端仍有副本），共用设备不留痕。 */
export function clearScopeCache(): void {
  for (const kind of Object.keys(BASE_KEYS) as DataKind[]) {
    try { localStorage.removeItem(scopedKey(kind)); } catch { /* 忽略 */ }
  }
}
