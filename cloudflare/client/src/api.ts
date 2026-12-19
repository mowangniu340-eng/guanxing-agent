// CF 接口层：与 Muse Space 版同一套前端，只把 RPC 换成 fetch /api/actions。
// 返回结构与 Space actions 一致（见 src/actions.js 适配层）。
/* eslint-disable @typescript-eslint/no-explicit-any */
export type ApiResponse<_T, _K extends string> = any;
export type ApiRequest<_T, _K extends string> = any;

async function call(action: string, args: unknown): Promise<any> {
  const r = await fetch("/api/actions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, args }),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data || data.ok === false) {
    throw new Error(data?.error || `请求失败 ${r.status}`);
  }
  return data;
}

export const api = {
  castChart: (args: any) => call("castChart", args),
  analyzeTopic: (args: any) => call("analyzeTopic", args),
  explainPalace: (args: any) => call("explainPalace", args),
  analyzeHeming: (args: any) => call("analyzeHeming", args),
  askAgent: (args: any) => call("askAgent", args),
  fortuneTimeline: (args: any) => call("fortuneTimeline", args),
  calibrateChart: (args: any) => call("calibrateChart", args),
  analyzeYingqi: (args: any) => call("analyzeYingqi", args),
  compareSchools: (args: any) => call("compareSchools", args),
  dailyFortune: (args: any) => call("dailyFortune", args),
  flyingStars: (args: any) => call("flyingStars", args),
  decisionSandbox: (args: any) => call("decisionSandbox", args),
  chooseDay: (args: any) => call("chooseDay", args),
  fortuneWarnings: (args: any) => call("fortuneWarnings", args),
  jiTrace: (args: any) => call("jiTrace", args),
  oneMatter: (args: any) => call("oneMatter", args),
  verifyDuanyu: (args: any) => call("verifyDuanyu", args),
  relationshipTimeline: (args: any) => call("relationshipTimeline", args),
  morningReport: (args: any) => call("morningReport", args),
  consultMasters: (args: any) => call("consultMasters", args),
  patternAtlas: (args: any) => call("patternAtlas", args),
  sihuaChain: (args: any) => call("sihuaChain", args),
  yingqiMonthly: (args: any) => call("yingqiMonthly", args),
  decadeHandover: (args: any) => call("decadeHandover", args),
  timeLayers: (args: any) => call("timeLayers", args),
  careerMap: (args: any) => call("careerMap", args),
  wealthCycle: (args: any) => call("wealthCycle", args),
  healthMap: (args: any) => call("healthMap", args),
  familyTree: (args: any) => call("familyTree", args),
  nobleRadar: (args: any) => call("nobleRadar", args),
  annualReport: (args: any) => call("annualReport", args),
  mentorLesson: (args: any) => call("mentorLesson", args),
  moodDiaryDay: (args: any) => call("moodDiaryDay", args),
  forkSimulator: (args: any) => call("forkSimulator", args),
  yearlyTheater: (args: any) => call("yearlyTheater", args),
};
