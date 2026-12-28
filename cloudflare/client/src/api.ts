// CF 接口层：与 Muse Space 版同一套前端，只把 RPC 换成 fetch /api/actions。
// 返回结构与 Space actions 一致（见 src/actions.js 适配层）。
/* eslint-disable @typescript-eslint/no-explicit-any */
export type ApiResponse<_T, _K extends string> = any;
export type ApiRequest<_T, _K extends string> = any;
import {
  beginGuestReading, endGuestReading, isReadingAction,
} from "./guest-trial";

async function call(action: string, args: unknown): Promise<any> {
  const streaming = action === "askAgent";
  const r = await fetch("/api/actions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, args: streaming ? { ...(args as any), stream: true } : args }),
  });
  if (streaming && r.ok && r.body && (r.headers.get("content-type") || "").includes("ndjson")) {
    const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = "", final: any = null;
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
        const ev = JSON.parse(line);
        if (ev.type === "skeleton") window.dispatchEvent(new CustomEvent("guanxing:ask-skeleton", { detail: ev.reasoning }));
        if (ev.type === "final") final = ev;
      }
    }
    if (buf.trim()) { const ev = JSON.parse(buf); if (ev.type === "final") final = ev; }
    if (final) return final;
    throw new Error("AI 成文连接中断");
  }
  const data = await r.json().catch(() => null);
  const business = /^(auth|admin|savedCharts|userData)/.test(action);
  if (!r.ok || !data || (data.ok === false && !business)) {
    const err = new Error(data?.error || `请求失败 ${r.status}`) as Error & { status?: number };
    err.status = r.status;
    throw err;
  }
  return data;
}

const ACTIONS = [
  "castChart","fortuneTimeline","dailyFortune","explainPalace","analyzeTopic",
  "analyzeHeming","askAgent","calibrateChart","analyzeYingqi","compareSchools",
  "flyingStars","decisionSandbox","chooseDay","fortuneWarnings","jiTrace",
  "oneMatter","verifyDuanyu","relationshipTimeline","morningReport",
  "consultMasters","patternAtlas","sihuaChain","yingqiMonthly","timeLayers",
  "decadeHandover","careerMap","wealthCycle","healthMap","familyTree",
  "nobleRadar","annualReport","mentorLibrary","mentorLesson","mentorAsk","moodDiaryDay","forkSimulator",
  "yearlyTheater","authRegister","authLogin","authProviders","authSendEmailCode","authOAuthExchange","authMe","authLogout","authBindEmail",
  "authUpdateProfile","authChangePassword","authDeleteAccount","userDataGet",
  "userDataSet","savedChartsList","savedChartsAdd","savedChartsDelete",
  "adminListUsers","adminSetUserStatus","adminSetUserRole",
  "adminResetUserPassword","adminDeleteUser","adminGetAuthConfig","adminSetAuthConfig","adminTestEmail",
  "analyticsTrack","adminAnalytics","adminUserJourney",
] as const;

const rawApi: Record<string, (args: any) => Promise<any>> = {};
for (const name of ACTIONS) rawApi[name] = (args: any) => call(name, args);


/** 排盘人姓名只在本机标题展示，不发往服务端（与 Space 版一致）。 */
function stripChartName(args: unknown): unknown {
  if (!args || typeof args !== "object") return args;
  const isBirth = (v: Record<string, unknown>) =>
    typeof v.date === "string" && typeof v.gender === "string" && "name" in v;
  const out: Record<string, unknown> = { ...(args as Record<string, unknown>) };
  if (isBirth(out)) delete out.name;
  for (const key of ["a", "b"]) {
    const v = out[key];
    if (v && typeof v === "object" && isBirth(v as Record<string, unknown>)) {
      const copy: Record<string, unknown> = { ...(v as Record<string, unknown>) };
      delete copy.name;
      out[key] = copy;
    }
  }
  return out;
}

// 游客体验一次的统一拦截点（与 Space 版一致，见 guest-trial.ts）。
export const api: any = new Proxy(rawApi, {
  get(target, prop, receiver) {
    const fn = Reflect.get(target, prop, receiver) as unknown;
    if (typeof fn !== "function" || typeof prop !== "string") return fn;
    return async (rawArgs: unknown) => {
      const args = stripChartName(rawArgs);
      if (!isReadingAction(prop, args))
        return (fn as (a: unknown) => Promise<unknown>)(args);
      const ticket = beginGuestReading();
      try {
        const result = await (fn as (a: unknown) => Promise<unknown>)(args);
        endGuestReading(ticket, true);
        return result;
      } catch (err) {
        endGuestReading(ticket, false);
        throw err;
      }
    };
  },
});
