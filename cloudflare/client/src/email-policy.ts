// 邮箱注册/绑定校验口径：只允许主流常用邮箱域名，拦截临时邮箱与名单外域名。
// 前后端各一份（client/src/email-policy.ts 与 src/email-policy.js），改名单须两处同步。

export const ALLOWED_EMAIL_DOMAINS: ReadonlySet<string> = new Set([
  "qq.com", "vip.qq.com", "foxmail.com", "163.com",
  "126.com", "yeah.net", "188.com", "vip.163.com",
  "vip.126.com", "gmail.com", "googlemail.com", "outlook.com",
  "hotmail.com", "live.com", "msn.com", "outlook.co.uk",
  "hotmail.co.uk", "live.cn", "msn.cn", "sina.com",
  "sina.cn", "sina.com.cn", "vip.sina.com", "sohu.com",
  "139.com", "189.cn", "aliyun.com", "yahoo.com",
  "yahoo.cn", "yahoo.com.tw", "yahoo.com.hk", "yahoo.co.jp",
  "icloud.com", "me.com", "mac.com", "proton.me",
  "protonmail.com", "protonmail.ch", "pm.me", "aol.com",
  "zoho.com", "zoho.com.cn", "yandex.com", "yandex.ru",
  "mail.com", "21cn.com", "tom.com", "263.net",
  "263.net.cn", "gmx.com", "gmx.net", "web.de",
  "mail.ru", "naver.com", "daum.net", "hanmail.net",
]);

export const BLOCKED_EMAIL_DOMAINS: ReadonlySet<string> = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.info", "guerrillamail.net",
  "guerrillamail.org", "guerrillamail.de", "guerrillamailblock.com", "10minutemail.com",
  "10minutemail.net", "tempmail.com", "tempmail.net", "tempmail.org",
  "temp-mail.org", "temp-mail.io", "yopmail.com", "yopmail.fr",
  "yopmail.net", "sharklasers.com", "getnada.com", "dispostable.com",
  "fakeinbox.com", "trashmail.com", "trashmail.net", "trashmail.org",
  "maildrop.cc", "throwawaymail.com", "moakt.com", "emailondeck.com",
  "tempinbox.com", "mailnesia.com", "mintemail.com", "mytemp.email",
  "tempmailo.com", "tmpmail.org", "mail.tm", "spamgourmet.com",
  "discard.email", "mailcatch.com", "inboxbear.com", "tempail.com",
  "guerrillamail.biz",
]);

export const EMAIL_DOMAIN_ERROR =
  "请使用 QQ、163、Gmail 等常用邮箱注册，不支持临时邮箱。";
export const EMAIL_FORMAT_ERROR = "邮箱格式不对，请检查后重试。";

// 临时邮箱域名特征（白名单之外的域名本就会被拒，这里再显式拦截，
// 防止日后扩白名单时误放行临时邮箱的子域名/变体）。
const TEMP_DOMAIN_RE =
  /(mailinator|guerrillamail|10minutemail|tempmail|temp-mail|yopmail|sharklasers|getnada|dispostable|fakeinbox|trashmail|maildrop|throwawaymail|moakt|emailondeck|tempinbox|mailnesia|mintemail|discard\.email)/;

const LOCAL_RE = /^[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~.]+$/;
const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

/** 校验邮箱格式 + 域名白名单。返回 { ok, email, error }，email 为 trim 后原样。 */
export function validateEmail(raw: unknown): { ok: boolean; email: string; error: string } {
  const email = String(raw ?? "").trim();
  const at = email.lastIndexOf("@");
  const local = at > 0 ? email.slice(0, at) : "";
  const domain = at > 0 ? email.slice(at + 1).toLowerCase() : "";
  if (
    !email || email.length > 254 || at <= 0 || at !== email.indexOf("@") ||
    local.length > 64 || !LOCAL_RE.test(local) ||
    local.startsWith(".") || local.endsWith(".") || local.includes("..") ||
    !DOMAIN_RE.test(domain) || !/\.[a-z]{2,}$/.test(domain)
  ) return { ok: false, email, error: EMAIL_FORMAT_ERROR };
  if (BLOCKED_EMAIL_DOMAINS.has(domain) || TEMP_DOMAIN_RE.test(domain) ||
      !ALLOWED_EMAIL_DOMAINS.has(domain))
    return { ok: false, email, error: EMAIL_DOMAIN_ERROR };
  return { ok: true, email, error: "" };
}
