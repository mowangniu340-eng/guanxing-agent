// 由 Space 版 server/src/cast.ts 同源转译（逻辑不变），接口层见 cf-ctx.js。
import { astro } from "iztro";
const HOUR_NAMES = ["\u5B50", "\u4E11", "\u5BC5", "\u536F", "\u8FB0", "\u5DF3", "\u5348", "\u672A", "\u7533", "\u9149", "\u620C", "\u4EA5"];
const CITY_LONGITUDE = {
  "\u5317\u4EAC": 116.4,
  "\u4E0A\u6D77": 121.47,
  "\u5E7F\u5DDE": 113.26,
  "\u6DF1\u5733": 114.06,
  "\u6210\u90FD": 104.07,
  "\u897F\u5B89": 108.94,
  "\u6B66\u6C49": 114.3,
  "\u676D\u5DDE": 120.21,
  "\u5357\u4EAC": 118.8,
  "\u91CD\u5E86": 106.55,
  "\u5929\u6D25": 117.2,
  "\u957F\u6C99": 112.94,
  "\u90D1\u5DDE": 113.65,
  "\u6C88\u9633": 123.43,
  "\u54C8\u5C14\u6EE8": 126.63,
  "\u4E4C\u9C81\u6728\u9F50": 87.62,
  "\u62C9\u8428": 91.14,
  "\u6606\u660E": 102.71,
  "\u53F0\u5317": 121.56,
  "\u9999\u6E2F": 114.17
};
const CITY_LIST = Object.keys(CITY_LONGITUDE);
function equationOfTime(date) {
  const start = new Date(date.getFullYear(), 0, 0);
  const doy = Math.floor((date.getTime() - start.getTime()) / 864e5);
  const B = 2 * Math.PI / 365 * (doy - 81);
  return 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
}
function trueSolarTime(date, longitude) {
  const offsetMin = (longitude - 120) * 4 + equationOfTime(date);
  return { corrected: new Date(date.getTime() + offsetMin * 6e4), offsetMin: Math.round(offsetMin * 10) / 10 };
}
function hourIndex(hour) {
  return Math.floor((hour + 1) % 24 / 2);
}
const CHINESE_LUNAR_MONTHS = {
  "\u6B63\u6708": 1,
  "\u4E00\u6708": 1,
  "\u4E8C\u6708": 2,
  "\u4E09\u6708": 3,
  "\u56DB\u6708": 4,
  "\u4E94\u6708": 5,
  "\u516D\u6708": 6,
  "\u4E03\u6708": 7,
  "\u516B\u6708": 8,
  "\u4E5D\u6708": 9,
  "\u5341\u6708": 10,
  // Intl 中国历把十一月写成「十一月」，产品文案则称「冬月」，两者都认。
  "\u5341\u4E00\u6708": 11,
  "\u51AC\u6708": 11,
  "\u5341\u4E8C\u6708": 12,
  "\u814A\u6708": 12
};
function parseChineseLunarMonth(value) {
  const clean = value?.trim() ?? "";
  if (!clean || clean.startsWith("\u95F0")) return 0;
  const numeric = Number(clean.replace(/月$/, ""));
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= 12) return numeric;
  return CHINESE_LUNAR_MONTHS[clean] ?? 0;
}
const BRANCH_ORDER = ["\u5B50", "\u4E11", "\u5BC5", "\u536F", "\u8FB0", "\u5DF3", "\u5348", "\u672A", "\u7533", "\u9149", "\u620C", "\u4EA5"];
function patternContext(palaces, sihua) {
  const sorted = [...palaces].sort((a, b) => BRANCH_ORDER.indexOf(a.stemBranch.slice(-1)) - BRANCH_ORDER.indexOf(b.stemBranch.slice(-1)));
  const idx = Object.fromEntries(sorted.map((p, i) => [p.name, i]));
  const at = (palace, off) => sorted[(idx[palace] + off + 12) % 12].name;
  const major = {}, minor = {}, all = {}, starPalace = {}, brightness = {};
  palaces.forEach((p) => {
    major[p.name] = p.majorStars.map((s) => s.name);
    minor[p.name] = p.minorStars.map((s) => s.name);
    all[p.name] = [...major[p.name], ...minor[p.name], ...p.adjectiveStars || []];
    [...p.majorStars, ...p.minorStars].forEach((s) => {
      starPalace[s.name] = p.name;
      if (s.brightness) brightness[s.name] = s.brightness;
    });
  });
  const sihuaPalace = Object.fromEntries(sihua.map((s) => [s.mutagen, s.palace]));
  return {
    major,
    minor,
    all,
    starPalace,
    brightness,
    sihuaPalace,
    sanfang: (p) => [p, at(p, 4), at(p, 8), at(p, 6)],
    neighbors: (p) => [at(p, 1), at(p, 11)],
    inSanfang: (p, star) => [p, at(p, 4), at(p, 8), at(p, 6)].some((x) => (all[x] || []).includes(star)),
    samePalace: (a, b) => !!starPalace[a] && starPalace[a] === starPalace[b],
    mingHas: (star) => (all["\u547D\u5BAB"] || []).includes(star),
    mingBranchIn: (branches) => branches.includes(sorted[idx["\u547D\u5BAB"]].stemBranch.slice(-1))
  };
}
const bright = (ctx, star) => ["\u5E99", "\u65FA"].includes(ctx.brightness[star] ?? "");
const PATTERN_RULES = [
  {
    name: "\u6740\u7834\u72FC",
    desc: "\u4E03\u6740\u7834\u519B\u8D2A\u72FC\u4F1A\u7167\u547D\u5BAB\u4E09\u65B9\uFF0C\u4E3B\u53D8\u52A8\u5F00\u521B",
    test: (c) => ["\u4E03\u6740", "\u7834\u519B", "\u8D2A\u72FC"].every((s) => c.inSanfang("\u547D\u5BAB", s)) || ["\u4E03\u6740", "\u7834\u519B", "\u8D2A\u72FC"].some((s) => c.mingHas(s))
  },
  {
    name: "\u673A\u6708\u540C\u6881",
    desc: "\u673A\u6708\u540C\u6881\u4F1A\u7167\u547D\u5BAB\u4E09\u65B9\uFF0C\u5B9C\u6587\u804C\u7B56\u5212",
    test: (c) => ["\u5929\u673A", "\u592A\u9634", "\u5929\u540C", "\u5929\u6881"].filter((s) => c.inSanfang("\u547D\u5BAB", s)).length >= 3
  },
  { name: "\u7D2B\u5E9C\u540C\u5BAB", desc: "\u7D2B\u5FAE\u5929\u5E9C\u540C\u5BAB\uFF0C\u7A33\u91CD\u5B88\u6210", test: (c) => c.samePalace("\u7D2B\u5FAE", "\u5929\u5E9C") },
  {
    name: "\u65E5\u6708\u5E76\u660E",
    desc: "\u592A\u9633\u592A\u9634\u5E99\u65FA\u4F1A\u7167\uFF0C\u4E3B\u540D\u58F0\u663E\u8FBE",
    test: (c) => bright(c, "\u592A\u9633") && bright(c, "\u592A\u9634")
  },
  {
    name: "\u5E9C\u76F8\u671D\u57A3",
    desc: "\u5929\u5E9C\u5929\u76F8\u4F1A\u7167\u547D\u5BAB\u4E09\u65B9\uFF0C\u7A33\u91CD\u5F97\u52A9",
    test: (c) => c.inSanfang("\u547D\u5BAB", "\u5929\u5E9C") && c.inSanfang("\u547D\u5BAB", "\u5929\u76F8")
  },
  { name: "\u7A7A\u5BAB\u501F\u661F", desc: "\u547D\u5BAB\u65E0\u4E3B\u661F\uFF0C\u501F\u5BF9\u5BAB\u8BBA", test: (c) => (c.major["\u547D\u5BAB"] || []).length === 0 },
  {
    name: "\u541B\u81E3\u5E86\u4F1A",
    desc: "\u7D2B\u5FAE\u5750\u547D\u5F97\u8F85\u5F3C\u4F1A\u7167\uFF0C\u683C\u5C40\u663E\u8FBE",
    test: (c) => c.mingHas("\u7D2B\u5FAE") && c.inSanfang("\u547D\u5BAB", "\u5DE6\u8F85") && c.inSanfang("\u547D\u5BAB", "\u53F3\u5F3C")
  },
  {
    name: "\u8F85\u5F3C\u5939\u547D",
    desc: "\u5DE6\u8F85\u53F3\u5F3C\u5939\u547D\u5BAB\uFF0C\u8D35\u4EBA\u6276\u52A9",
    test: (c) => {
      const n = c.neighbors("\u547D\u5BAB");
      return n.some((p) => (c.all[p] || []).includes("\u5DE6\u8F85")) && n.some((p) => (c.all[p] || []).includes("\u53F3\u5F3C"));
    }
  },
  {
    name: "\u660C\u66F2\u5939\u547D",
    desc: "\u6587\u660C\u6587\u66F2\u5939\u547D\u5BAB\uFF0C\u6587\u91C7\u5B66\u4E1A",
    test: (c) => {
      const n = c.neighbors("\u547D\u5BAB");
      return n.some((p) => (c.all[p] || []).includes("\u6587\u660C")) && n.some((p) => (c.all[p] || []).includes("\u6587\u66F2"));
    }
  },
  {
    name: "\u9B41\u94BA\u5939\u547D",
    desc: "\u5929\u9B41\u5929\u94BA\u5939\u547D\u5BAB\uFF0C\u8D35\u4EBA\u63D0\u643A",
    test: (c) => {
      const n = c.neighbors("\u547D\u5BAB");
      return n.some((p) => (c.all[p] || []).includes("\u5929\u9B41")) && n.some((p) => (c.all[p] || []).includes("\u5929\u94BA"));
    }
  },
  {
    name: "\u7984\u9A6C\u4EA4\u9A70",
    desc: "\u7984\u5B58\u5929\u9A6C\u540C\u4F1A\uFF0C\u5954\u6CE2\u751F\u8D22",
    test: (c) => c.samePalace("\u7984\u5B58", "\u5929\u9A6C") || c.inSanfang("\u547D\u5BAB", "\u7984\u5B58") && c.inSanfang("\u547D\u5BAB", "\u5929\u9A6C")
  },
  {
    name: "\u53CC\u7984\u671D\u57A3",
    desc: "\u5316\u7984\u7984\u5B58\u540C\u4F1A\u547D\u5BAB\u4E09\u65B9\uFF0C\u8D22\u7984\u4E30\u539A",
    test: (c) => !!c.sihuaPalace["\u5316\u7984"] && c.sanfang("\u547D\u5BAB").includes(c.sihuaPalace["\u5316\u7984"]) && c.inSanfang("\u547D\u5BAB", "\u7984\u5B58")
  },
  {
    name: "\u4E09\u5947\u5609\u4F1A",
    desc: "\u5316\u7984\u5316\u6743\u5316\u79D1\u540C\u4F1A\u547D\u5BAB\u4E09\u65B9\uFF0C\u540D\u5229\u6743\u4FF1\u5F97",
    test: (c) => ["\u5316\u7984", "\u5316\u6743", "\u5316\u79D1"].every((h) => c.sihuaPalace[h] && c.sanfang("\u547D\u5BAB").includes(c.sihuaPalace[h]))
  },
  { name: "\u706B\u8D2A\u683C", desc: "\u8D2A\u72FC\u706B\u661F\u540C\u5BAB\uFF0C\u4E3B\u7206\u53D1\u6A2A\u53D1", test: (c) => c.samePalace("\u8D2A\u72FC", "\u706B\u661F") },
  { name: "\u94C3\u8D2A\u683C", desc: "\u8D2A\u72FC\u94C3\u661F\u540C\u5BAB\uFF0C\u4E3B\u7A81\u53D1\u673A\u9047", test: (c) => c.samePalace("\u8D2A\u72FC", "\u94C3\u661F") },
  { name: "\u6B66\u8D2A\u540C\u5BAB", desc: "\u6B66\u66F2\u8D2A\u72FC\u540C\u5BAB\uFF0C\u5B9C\u5546\u573A\u5F00\u521B", test: (c) => c.samePalace("\u6B66\u66F2", "\u8D2A\u72FC") },
  { name: "\u5DE8\u65E5\u540C\u5BAB", desc: "\u5DE8\u95E8\u592A\u9633\u540C\u5BAB\uFF0C\u4EE5\u53E3\u624D\u540D\u58F0\u7ACB\u8EAB", test: (c) => c.samePalace("\u5DE8\u95E8", "\u592A\u9633") },
  {
    name: "\u65E5\u4E3D\u4E2D\u5929",
    desc: "\u592A\u9633\u5750\u547D\u5348\u5BAB\uFF0C\u5149\u660E\u663E\u8FBE",
    test: (c) => c.mingHas("\u592A\u9633") && c.mingBranchIn(["\u5348"])
  },
  {
    name: "\u6708\u6717\u5929\u95E8",
    desc: "\u592A\u9634\u5750\u547D\u4EA5\u5BAB\uFF0C\u6E05\u8D35\u79EF\u5BCC",
    test: (c) => c.mingHas("\u592A\u9634") && c.mingBranchIn(["\u4EA5"])
  },
  {
    name: "\u77F3\u4E2D\u9690\u7389",
    desc: "\u5DE8\u95E8\u5750\u547D\u5B50\u5348\uFF0C\u624D\u534E\u5185\u8574",
    test: (c) => c.mingHas("\u5DE8\u95E8") && c.mingBranchIn(["\u5B50", "\u5348"])
  },
  {
    name: "\u96C4\u5BBF\u671D\u5143",
    desc: "\u5EC9\u8D1E\u5750\u547D\u5BC5\u7533\uFF0C\u521A\u6BC5\u6709\u4E3A",
    test: (c) => c.mingHas("\u5EC9\u8D1E") && c.mingBranchIn(["\u5BC5", "\u7533"])
  },
  {
    name: "\u82F1\u661F\u5165\u5E99",
    desc: "\u7834\u519B\u5750\u547D\u5B50\u5348\uFF0C\u5F00\u521B\u6709\u6210",
    test: (c) => c.mingHas("\u7834\u519B") && c.mingBranchIn(["\u5B50", "\u5348"])
  },
  {
    name: "\u4E03\u6740\u671D\u6597",
    desc: "\u4E03\u6740\u5750\u547D\u5BC5\u7533\u5B50\u5348\uFF0C\u5C06\u5E05\u4E4B\u624D",
    test: (c) => c.mingHas("\u4E03\u6740") && c.mingBranchIn(["\u5BC5", "\u7533", "\u5B50", "\u5348"])
  },
  {
    name: "\u8D22\u836B\u5939\u5370",
    desc: "\u5929\u76F8\u90BB\u5BAB\u89C1\u5929\u5E9C\u5929\u6881\uFF0C\u8D22\u836B\u53CC\u5168",
    test: (c) => {
      const p = c.starPalace["\u5929\u76F8"];
      if (!p) return false;
      const n = c.neighbors(p);
      return n.some((x) => (c.all[x] || []).includes("\u5929\u5E9C")) && n.some((x) => (c.all[x] || []).includes("\u5929\u6881"));
    }
  },
  {
    name: "\u7F8A\u9640\u5939\u5FCC",
    desc: "\u5316\u5FCC\u5BAB\u90BB\u5BAB\u89C1\u64CE\u7F8A\u9640\u7F57\uFF0C\u8BE5\u9886\u57DF\u6CE2\u6298",
    test: (c) => {
      const p = c.sihuaPalace["\u5316\u5FCC"];
      if (!p) return false;
      const n = c.neighbors(p);
      return n.some((x) => (c.all[x] || []).includes("\u64CE\u7F8A")) && n.some((x) => (c.all[x] || []).includes("\u9640\u7F57"));
    }
  },
  {
    name: "\u7A7A\u52AB\u5939\u547D",
    desc: "\u5730\u7A7A\u5730\u52AB\u5939\u547D\u5BAB\uFF0C\u7406\u60F3\u4E0E\u6CE2\u6298\u5E76\u5B58",
    test: (c) => {
      const n = c.neighbors("\u547D\u5BAB");
      return n.some((p) => (c.all[p] || []).includes("\u5730\u7A7A")) && n.some((p) => (c.all[p] || []).includes("\u5730\u52AB"));
    }
  },
  {
    name: "\u9A6C\u5934\u5E26\u7BAD",
    desc: "\u64CE\u7F8A\u5750\u547D\u5348\u5BAB\uFF0C\u51B2\u52B2\u5A01\u731B",
    test: (c) => c.mingHas("\u64CE\u7F8A") && c.mingBranchIn(["\u5348"])
  },
  { name: "\u7984\u5B58\u5B88\u547D", desc: "\u7984\u5B58\u5750\u547D\uFF0C\u7A33\u5B9A\u79EF\u84C4", test: (c) => c.mingHas("\u7984\u5B58") }
];
function buildAstrolabe(input) {
  const { date, time = "12:00", gender, city, longitude, fixLeap = true } = input || {};
  if (!date || !gender) throw new Error("\u51FA\u751F\u65E5\u671F\u4E0E\u6027\u522B\u5FC5\u586B");
  const [y = 1970, mo = 1, d = 1] = date.split("-").map(Number);
  const [hh = 12, mm = 0] = time.split(":").map(Number);
  const lon = longitude ?? (city ? CITY_LONGITUDE[city] : void 0) ?? 120;
  const clock = new Date(y, mo - 1, d, hh, mm || 0);
  const { corrected, offsetMin } = trueSolarTime(clock, lon);
  const chartDate = new Date(corrected);
  if (corrected.getHours() === 23) chartDate.setDate(chartDate.getDate() + 1);
  const hIdx = hourIndex(corrected.getHours());
  const dateStr = `${chartDate.getFullYear()}-${chartDate.getMonth() + 1}-${chartDate.getDate()}`;
  const a = astro.bySolar(dateStr, hIdx, gender === "male" ? "\u7537" : "\u5973", fixLeap, "zh-CN");
  return { a, date, time, gender, city, lon, corrected, offsetMin, hIdx, dateStr, birthYear: y };
}
function castChart(input) {
  const { a, date, time, gender, city, lon, corrected, offsetMin, hIdx, dateStr } = buildAstrolabe(input);
  const palaces = a.palaces.map((p) => ({
    name: p.name.endsWith("\u5BAB") ? p.name : p.name + "\u5BAB",
    stemBranch: p.heavenlyStem + p.earthlyBranch,
    branch: p.earthlyBranch,
    isBodyPalace: !!p.isBodyPalace,
    isOriginalPalace: !!p.isOriginalPalace,
    majorStars: p.majorStars.map((s) => ({ name: s.name, brightness: s.brightness || null, mutagen: s.mutagen || null })),
    minorStars: p.minorStars.map((s) => ({ name: s.name, brightness: s.brightness || null, mutagen: s.mutagen || null })),
    adjectiveStars: (p.adjectiveStars || []).map((s) => s.name),
    decadal: p.decadal ? { range: p.decadal.range, stemBranch: p.decadal.heavenlyStem + p.decadal.earthlyBranch } : null,
    ages: p.ages || []
  }));
  const sihua = [];
  palaces.forEach((p) => [...p.majorStars, ...p.minorStars].forEach((s) => {
    if (s.mutagen) sihua.push({ star: s.name, mutagen: "\u5316" + s.mutagen, palace: p.name });
  }));
  const ctx = patternContext(palaces, sihua);
  const patterns = PATTERN_RULES.filter((r) => {
    try {
      return r.test(ctx);
    } catch {
      return false;
    }
  }).map((r) => ({ name: r.name, desc: r.desc, note: "\u53EF\u6267\u884C\u7B80\u5316\u5224\u5B9A\uFF08\u901A\u8BC6\u6574\u7406\uFF09\uFF0C\u5B8C\u6574\u683C\u5C40\u5E93\u5F85\u53E4\u7C4D\u6444\u5165\u6269\u5145" }));
  const at = input.atDate ? new Date(input.atDate) : /* @__PURE__ */ new Date();
  let horoscope = null;
  try {
    const h = a.horoscope(at);
    horoscope = {
      atDate: at.toISOString().slice(0, 10),
      decadal: h.decadal ? { index: h.decadal.index, stemBranch: h.decadal.heavenlyStem + h.decadal.earthlyBranch, mutagen: h.decadal.mutagen || [] } : null,
      yearly: h.yearly ? { stemBranch: h.yearly.heavenlyStem + h.yearly.earthlyBranch, mutagen: h.yearly.mutagen || [] } : null
    };
  } catch (e) {
    horoscope = { error: e instanceof Error ? e.message : String(e) };
  }
  return {
    input: { date, time, gender, city: city || null, longitude: lon },
    trueSolar: {
      correctedTime: corrected.toISOString(),
      offsetMinutes: offsetMin,
      hourName: HOUR_NAMES[hIdx] + "\u65F6",
      hourIndex: hIdx,
      chartDate: dateStr
    },
    solarDate: a.solarDate,
    lunarDate: a.lunarDate,
    chineseDate: a.chineseDate,
    zodiac: a.zodiac,
    sign: a.sign,
    fiveElementsClass: a.fiveElementsClass,
    soulPalaceBranch: a.earthlyBranchOfSoulPalace,
    bodyPalaceBranch: a.earthlyBranchOfBodyPalace,
    soulStar: a.soul,
    bodyStar: a.body,
    palaces,
    sihua,
    patterns,
    horoscope,
    engine: "iztro (MIT) + true-solar correction; \u53C2\u8003 Renhuai123/ziwei-doushu (MIT)"
  };
}
function fortuneTimeline(input) {
  const { a, birthYear } = buildAstrolabe(input);
  const palaceNames = a.palaces.map((p) => p.name.endsWith("\u5BAB") ? p.name : p.name + "\u5BAB");
  const years = [];
  for (let age = 1; age <= 121; age++) {
    const year = birthYear + age - 1;
    let entry = {
      year,
      age,
      stemBranch: "",
      mutagen: [],
      decadalIndex: null,
      decadalStemBranch: null
    };
    try {
      const h = a.horoscope(new Date(year, 5, 15));
      entry = {
        year,
        age,
        stemBranch: h.yearly ? h.yearly.heavenlyStem + h.yearly.earthlyBranch : "",
        mutagen: h.yearly?.mutagen || [],
        decadalIndex: h.decadal ? h.decadal.index : null,
        decadalStemBranch: h.decadal ? h.decadal.heavenlyStem + h.decadal.earthlyBranch : null
      };
    } catch {
    }
    years.push(entry);
  }
  const decades = a.palaces.map((p, i) => ({ p, i })).filter(({ p }) => !!p.decadal).map(({ p, i }) => {
    const range = p.decadal.range;
    const startYear = birthYear + range[0] - 1;
    return {
      palace: palaceNames[i] ?? "",
      palaceIndex: i,
      range,
      stemBranch: p.decadal.heavenlyStem + p.decadal.earthlyBranch,
      mutagen: [],
      // 下方按大限中段年份补齐
      startYear,
      endYear: birthYear + range[1] - 1
    };
  }).sort((x, y) => x.range[0] - y.range[0]);
  for (const dec of decades) {
    try {
      const h = a.horoscope(new Date(dec.startYear + 4, 5, 15));
      dec.mutagen = h.decadal?.mutagen || [];
    } catch {
      dec.mutagen = [];
    }
  }
  return { birthYear, currentYear: (/* @__PURE__ */ new Date()).getFullYear(), decades, years };
}
function periodFortune(input, atDate, atHour = 12) {
  const { a } = buildAstrolabe(input);
  const at = atDate ? /* @__PURE__ */ new Date(`${atDate}T${String(atHour).padStart(2, "0")}:30:00`) : /* @__PURE__ */ new Date();
  const h = a.horoscope(at);
  const palaceNames = a.palaces.map((p) => p.name.endsWith("\u5BAB") ? p.name : p.name + "\u5BAB");
  const starPalace = /* @__PURE__ */ new Map();
  a.palaces.forEach((p, i) => {
    [...p.majorStars, ...p.minorStars].forEach((s) => {
      if (!starPalace.has(s.name)) starPalace.set(s.name, palaceNames[i] ?? "");
    });
  });
  const seq = ["\u7984", "\u6743", "\u79D1", "\u5FCC"];
  const layer = (scope) => {
    if (!scope) return null;
    return {
      stemBranch: scope.heavenlyStem + scope.earthlyBranch,
      palace: scope.index !== void 0 ? palaceNames[scope.index] ?? "" : "",
      mutagen: (scope.mutagen || []).flatMap((star, i) => {
        const palace = starPalace.get(star);
        const m = seq[i];
        return palace && m ? [{ star, mutagen: m, palace }] : [];
      })
    };
  };
  const pad = (n) => String(n).padStart(2, "0");
  return {
    date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
    decadal: layer(h.decadal),
    yearly: layer(h.yearly),
    monthly: layer(h.monthly),
    daily: layer(h.daily),
    hourly: layer(h.hourly)
  };
}
function dailyFortune(input, atDate) {
  const p = periodFortune(input, atDate);
  return {
    date: p.date,
    stemBranch: p.daily?.stemBranch ?? "",
    palace: p.daily?.palace ?? "",
    mutagen: p.daily?.mutagen ?? [],
    monthlyStemBranch: p.monthly?.stemBranch ?? "",
    yearlyStemBranch: p.yearly?.stemBranch ?? ""
  };
}
export {
  CITY_LIST,
  CITY_LONGITUDE,
  HOUR_NAMES,
  castChart,
  dailyFortune,
  fortuneTimeline,
  hourIndex,
  parseChineseLunarMonth,
  periodFortune,
  trueSolarTime
};
