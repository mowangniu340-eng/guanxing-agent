// 客户端错误统一分桶（游客/限流/服务不可用/未授权/超时/网络/未知）：
// 工具卡、自由提问、时间层解读共用同一套人话文案，
// 不再一律误报图谱加载慢。埋点分桶口径与此一致（analytics 转出）。

export type AnswerErrorKind =
  | "guest_limit" | "rate_limited" | "unavailable" | "unauthorized"
  | "timeout" | "network" | "unknown";

export function classifyAnswerError(err: unknown): AnswerErrorKind {
  const e = (err && typeof err === "object" ? err : {}) as {
    status?: unknown; statusCode?: unknown; code?: unknown;
    name?: unknown; message?: unknown;
  };
  const status = [e.status, e.statusCode, e.code]
    .map((v) => (typeof v === "number" ? v
      : typeof v === "string" && /^\d{3}$/.test(v) ? Number(v) : NaN))
    .find((v) => Number.isFinite(v));
  const text = [
    typeof e.name === "string" ? e.name : "",
    typeof e.message === "string" ? e.message : "",
    typeof err === "string" ? err : "",
  ].join(" ");
  if (/游客的一次完整解读已完成|guest[_ ]?limit/i.test(text)) return "guest_limit";
  if (status === 429 || /\b429\b|rate[_ -]?limit|too many requests|限流|请求过于频繁/i.test(text))
    return "rate_limited";
  if (status === 503 || status === 502 || status === 504
    || /\b50[234]\b|service unavailable|服务暂不可用|服务不可用|维护中|service_paused/i.test(text))
    return "unavailable";
  if (status === 401 || status === 403 || /\b40[13]\b|unauthorized|未授权|未登录|登录已失效|登录状态已失效|会话已失效/i.test(text))
    return "unauthorized";
  if (/aborterror|timeouterror|timed? ?out|超时/i.test(text)) return "timeout";
  if (/typeerror|failed to fetch|fetch failed|network|err_[a-z_]+|网络|连接失败|连接中断|断网/i.test(text))
    return "network";
  return "unknown";
}

/** 只对瞬时故障自动重试：超时/网络/服务不可用/未知；
    游客拦截、限流、未授权重试只会再撞一次，不重试。 */
export const isRetryableError = (err: unknown): boolean => {
  const kind = classifyAnswerError(err);
  return kind === "timeout" || kind === "network"
    || kind === "unavailable" || kind === "unknown";
};

/** 失败时给用户看的人话；subject 为功能名（如「事业命盘地图」）。
    guest_limit 由注册/登录引导承接，文案只作兜底。 */
export function answerErrorText(kind: AnswerErrorKind, subject = "这一轮"): string {
  switch (kind) {
    case "guest_limit":
      return "游客的一次完整解读已完成，注册或登录后可继续使用。";
    case "rate_limited":
      return `${subject}被限流了，现在问的人有点多——稍后再试，不用反复点重试。`;
    case "unavailable":
      return "解读服务暂时不可用——稍后再试，你的命盘还在，不用重新排盘。";
    case "unauthorized":
      return "登录状态已失效，重新登录后再试一次。";
    case "timeout":
      return `${subject}想得太久超时了。点重试，或换个问法。`;
    case "network":
      return "网络好像断了一下，检查连接后点重试。";
    default:
      return `${subject}没完成。点重试，或换个问法。`;
  }
}

/** 工具卡失败文案：按分桶出人话，不透传接口原文、不误报图谱加载。 */
export const toolErrorText = (err: unknown, subject: string): string =>
  answerErrorText(classifyAnswerError(err), subject);
