// 第三方一键登录（GitHub / Google）：标准 authorization-code 跳转授权。
//
// 点按钮直接跳授权页（不再输授权码、不加载 GIS 组件），授权后回调
// 应用根路径 ?oauth_provider=<provider>&code=…&state=…。发起前生成
// state + PKCE code_verifier（S256 challenge 随授权请求发出，Google
// 另带 nonce），暂存本机 localStorage（10 分钟有效，回调校验后即清）；
// 回调时 App 校验 state，再把 code + verifier 交服务端换令牌
// （Client Secret 只在服务端，见 server/src/auth.ts）。
// 暂存用 localStorage 而非 sessionStorage：内嵌环境里授权页在新窗口
// 打开、回调落在新窗口，需要跨窗口共享这份待校验状态。

export type OAuthProviderId = "github" | "google";

export const OAUTH_PROVIDER_NAME: Record<OAuthProviderId, string> = {
  github: "GitHub",
  google: "Google",
};

const PENDING_KEY = "guanxing-oauth-pending";
export const OAUTH_PENDING_TTL_MS = 10 * 60 * 1000;

export interface OAuthPending {
  provider: OAuthProviderId;
  state: string;
  verifier: string;
  nonce: string;
  /** 非空=绑定到当前已登录账号。 */
  linkToken: string;
  /** 登录成功后是否保持登录 30 天（登录页勾选状态）。 */
  persist: boolean;
  redirectUri: string;
  createdAt: number;
}

/** 当前站点需登记到 provider 控制台的完整回调 URL（根路径 + provider 参数）。
    每个域名各登记一份：GitHub 填 Authorization callback URL，
    Google 填「已获授权的重定向 URI」。 */
export function oauthCallbackUrl(provider: OAuthProviderId): string {
  return `${window.location.origin}${window.location.pathname}?oauth_provider=${provider}`;
}

const b64url = (bytes: Uint8Array): string => {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const randomB64url = (n: number) =>
  b64url(crypto.getRandomValues(new Uint8Array(n)));

async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(digest));
}

/** 生成待校验状态并拼授权页地址；调用方负责跳转/开新窗口。 */
export async function buildAuthorizeUrl(
  provider: OAuthProviderId,
  clientId: string,
  opts: { linkToken: string; persist: boolean },
): Promise<string> {
  const pending: OAuthPending = {
    provider,
    state: randomB64url(32),
    verifier: randomB64url(48),
    nonce: provider === "google" ? randomB64url(32) : "",
    linkToken: opts.linkToken,
    persist: opts.persist,
    redirectUri: oauthCallbackUrl(provider),
    createdAt: Date.now(),
  };
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch { /* 存不下则回调校验会失败并提示重试 */ }
  const challenge = await pkceChallenge(pending.verifier);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: pending.redirectUri,
    state: pending.state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  if (provider === "github") {
    params.set("scope", "read:user user:email");
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }
  params.set("response_type", "code");
  params.set("scope", "openid email profile");
  params.set("nonce", pending.nonce);
  params.set("access_type", "online");
  params.set("prompt", "select_account");
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function readOAuthPending(): OAuthPending | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<OAuthPending>;
    if ((v.provider !== "github" && v.provider !== "google")
      || typeof v.state !== "string" || typeof v.verifier !== "string"
      || typeof v.redirectUri !== "string"
      || typeof v.createdAt !== "number")
      return null;
    return {
      provider: v.provider,
      state: v.state,
      verifier: v.verifier,
      nonce: typeof v.nonce === "string" ? v.nonce : "",
      linkToken: typeof v.linkToken === "string" ? v.linkToken : "",
      persist: v.persist !== false,
      redirectUri: v.redirectUri,
      createdAt: v.createdAt,
    };
  } catch { return null; }
}

export function clearOAuthPending(): void {
  try { localStorage.removeItem(PENDING_KEY); } catch { /* 忽略 */ }
}

export interface OAuthCallback {
  provider: OAuthProviderId;
  code: string;
  state: string;
  error: string;
}

/** 当前 URL 是否为授权回调（带 oauth_provider 且有 code 或 error）。 */
export function parseOAuthCallback(): OAuthCallback | null {
  const params = new URLSearchParams(window.location.search);
  const provider = params.get("oauth_provider");
  if (provider !== "github" && provider !== "google") return null;
  const code = params.get("code") ?? "";
  const error = params.get("error") ?? "";
  if (!code && !error) return null;
  return { provider, code, state: params.get("state") ?? "", error };
}

/** 回调处理后把地址栏恢复为根路径，不让 code/state 留在 URL 里。 */
export function cleanOAuthCallbackUrl(): void {
  try {
    window.history.replaceState(
      null, "", `${window.location.pathname}${window.location.hash}`);
  } catch { /* 忽略 */ }
}
