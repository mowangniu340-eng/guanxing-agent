// 由 Space 版 server/src/timing.ts 同源转译（逻辑不变），接口层见 cf-ctx.js。
import { fortuneTimeline } from "./cast-space.js";
const TOPIC_ROUTES = [
  {
    re: /子女|生孩子|生育|怀孕|备孕|要孩子|生娃|二胎|三胎|宝宝|当妈|当爸/,
    topic: {
      label: "\u5B50\u5973",
      palace: "\u5B50\u5973\u5BAB",
      related: ["\u798F\u5FB7\u5BAB", "\u75BE\u5384\u5BAB"],
      caution: "\u5B50\u5973\u7F18\u5206\u53EA\u8C08\u4F20\u7EDF\u89C6\u89D2\u7684\u7A97\u53E3\u503E\u5411\uFF0C\u8EAB\u4F53\u4E0E\u751F\u80B2\u5B89\u6392\u4EE5\u533B\u751F\u610F\u89C1\u548C\u73B0\u5B9E\u6761\u4EF6\u4E3A\u51C6\u3002"
    }
  },
  {
    re: /结婚|婚嫁|领证|订婚|出嫁|娶妻|嫁人|办婚礼/,
    topic: {
      label: "\u5A5A\u5AC1",
      palace: "\u592B\u59BB\u5BAB",
      related: ["\u798F\u5FB7\u5BAB", "\u547D\u5BAB"],
      caution: "\u5A5A\u5AC1\u53EA\u8C08\u503E\u5411\u4E0E\u7A97\u53E3\uFF0C\u4E0D\u4F5C\u786E\u5B9A\u6027\u65AD\u8A00\uFF0C\u611F\u60C5\u7ECF\u8425\u4E0E\u73B0\u5B9E\u6761\u4EF6\u66F4\u5173\u952E\u3002"
    }
  },
  {
    re: /恋爱|桃花|脱单|找对象|感情|相亲|表白/,
    topic: {
      label: "\u611F\u60C5",
      palace: "\u592B\u59BB\u5BAB",
      related: ["\u798F\u5FB7\u5BAB", "\u8FC1\u79FB\u5BAB"],
      caution: "\u611F\u60C5\u53EA\u8C08\u503E\u5411\uFF0C\u547D\u76D8\u7A97\u53E3\u4E0D\u80FD\u66FF\u4EE3\u73B0\u5B9E\u76F8\u5904\u4E0E\u6C9F\u901A\u3002"
    }
  },
  {
    re: /买房|置业|搬家|装修|房产|换房|安家/,
    topic: {
      label: "\u7F6E\u4E1A\u5B89\u5BB6",
      palace: "\u7530\u5B85\u5BAB",
      related: ["\u8D22\u5E1B\u5BAB", "\u798F\u5FB7\u5BAB"],
      caution: "\u7F6E\u4E1A\u53EA\u8C08\u4F20\u7EDF\u89C6\u89D2\u503E\u5411\uFF0C\u623F\u4EF7\u4E0E\u8D37\u6B3E\u7B49\u73B0\u5B9E\u56E0\u7D20\u8BF7\u53E6\u884C\u6838\u5B9E\uFF0C\u4E0D\u6784\u6210\u8D2D\u623F\u5EFA\u8BAE\u3002"
    }
  },
  {
    re: /创业|开店|开公司|做生意|自立门户|单干/,
    topic: {
      label: "\u521B\u4E1A",
      palace: "\u5B98\u7984\u5BAB",
      related: ["\u8D22\u5E1B\u5BAB", "\u8FC1\u79FB\u5BAB"],
      caution: "\u521B\u4E1A\u53EA\u8C08\u65F6\u673A\u503E\u5411\uFF0C\u4E0D\u6784\u6210\u7ECF\u8425\u6216\u6295\u8D44\u5EFA\u8BAE\uFF0C\u884C\u4E1A\u4E0E\u73B0\u91D1\u6D41\u8BF7\u53E6\u884C\u8BC4\u4F30\u3002"
    }
  },
  {
    re: /跳槽|升职|换工作|求职|晋升|转行|事业|工作|职业|入职|离职/,
    topic: {
      label: "\u4E8B\u4E1A",
      palace: "\u5B98\u7984\u5BAB",
      related: ["\u8D22\u5E1B\u5BAB", "\u8FC1\u79FB\u5BAB"],
      caution: "\u4E8B\u4E1A\u53EA\u8C08\u65F6\u673A\u503E\u5411\uFF0C\u5177\u4F53\u673A\u4F1A\u4E0E\u6761\u4EF6\u4EE5\u73B0\u5B9E offer \u4E3A\u51C6\u3002"
    }
  },
  {
    re: /赚钱|财运|投资|理财|收入|发财|进财|破财/,
    topic: {
      label: "\u8D22\u8FD0",
      palace: "\u8D22\u5E1B\u5BAB",
      related: ["\u7530\u5B85\u5BAB", "\u798F\u5FB7\u5BAB"],
      caution: "\u8D22\u8FD0\u53EA\u8C08\u4F20\u7EDF\u89C6\u89D2\u503E\u5411\uFF0C\u4E0D\u6784\u6210\u6295\u8D44\u5EFA\u8BAE\uFF0C\u4E0D\u9884\u6D4B\u5177\u4F53\u6536\u76CA\u3002"
    }
  },
  {
    re: /考试|升学|考研|考公|学业|留学|读书|考证|上岸/,
    topic: {
      label: "\u5B66\u4E1A\u8003\u8BD5",
      palace: "\u5B98\u7984\u5BAB",
      related: ["\u7236\u6BCD\u5BAB", "\u547D\u5BAB"],
      caution: "\u5B66\u4E1A\u53EA\u8C08\u72B6\u6001\u503E\u5411\uFF0C\u5907\u8003\u8282\u594F\u4E0E\u5B9E\u529B\u4ECD\u662F\u51B3\u5B9A\u56E0\u7D20\u3002"
    }
  },
  {
    re: /健康|手术|调理|养生|身体|康复/,
    topic: {
      label: "\u5065\u5EB7\u8C03\u7406",
      palace: "\u75BE\u5384\u5BAB",
      related: ["\u798F\u5FB7\u5BAB", "\u547D\u5BAB"],
      caution: "\u5065\u5EB7\u53EA\u4F5C\u4F53\u8D28\u503E\u5411\u7684\u4F20\u7EDF\u53C2\u8003\uFF0C\u4E0D\u80FD\u66FF\u4EE3\u533B\u5B66\u8BCA\u65AD\u4E0E\u6CBB\u7597\u5B89\u6392\u3002"
    }
  },
  {
    re: /出国|移民|远行|旅行|换城市|去外地|外派/,
    topic: {
      label: "\u5916\u51FA\u53D1\u5C55",
      palace: "\u8FC1\u79FB\u5BAB",
      related: ["\u547D\u5BAB", "\u5B98\u7984\u5BAB"],
      caution: "\u5916\u51FA\u53EA\u8C08\u503E\u5411\uFF0C\u7B7E\u8BC1\u3001\u673A\u4F1A\u4E0E\u5B89\u5168\u7B49\u73B0\u5B9E\u56E0\u7D20\u8BF7\u53E6\u884C\u6838\u5B9E\u3002"
    }
  },
  {
    re: /合伙|合作|搭档/,
    topic: {
      label: "\u5408\u4F5C\u5408\u4F19",
      palace: "\u5144\u5F1F\u5BAB",
      related: ["\u4EC6\u5F79\u5BAB", "\u8D22\u5E1B\u5BAB"],
      caution: "\u5408\u4F5C\u53EA\u8C08\u503E\u5411\uFF0C\u5408\u540C\u4E0E\u6743\u8D23\u5212\u5206\u8BF7\u843D\u5230\u7EB8\u9762\u3002"
    }
  },
  {
    re: /贵人|人脉|团队|下属/,
    topic: {
      label: "\u8D35\u4EBA\u4EBA\u8109",
      palace: "\u4EC6\u5F79\u5BAB",
      related: ["\u547D\u5BAB", "\u5B98\u7984\u5BAB"],
      caution: "\u8D35\u4EBA\u53EA\u8C08\u51FA\u73B0\u573A\u666F\u7684\u503E\u5411\uFF0C\u4E0D\u4FDD\u8BC1\u5177\u4F53\u4EBA\u7269\u3002"
    }
  },
  {
    re: /父母|长辈|孝顺/,
    topic: {
      label: "\u7236\u6BCD\u957F\u8F88",
      palace: "\u7236\u6BCD\u5BAB",
      related: ["\u798F\u5FB7\u5BAB", "\u7530\u5B85\u5BAB"],
      caution: "\u53EA\u8C08\u76F8\u5904\u503E\u5411\uFF0C\u957F\u8F88\u5065\u5EB7\u7B49\u5177\u4F53\u4E8B\u9879\u4EE5\u73B0\u5B9E\u60C5\u51B5\u4E3A\u51C6\u3002"
    }
  }
];
const TIMING_RE = /什么时候|何时|哪一年|哪年|什么时间|哪段时间|几年后|几年内|时机|应期|何年|几岁[^，。？?]{0,6}适合|适合[^，。？?]{0,8}(时候|时间|年份|哪年)/;
function detectTimingQuestion(question) {
  if (!TIMING_RE.test(question)) return null;
  if (/今天|今日|明天|明日|本周|这周|本月|这个月|今晚|今早/.test(question) && !/哪年|哪一年|几年|时机/.test(question)) return null;
  const hit = TOPIC_ROUTES.find((r) => r.re.test(question));
  if (hit) return hit.topic;
  return {
    label: "\u6574\u4F53\u8FD0\u52BF",
    palace: "\u547D\u5BAB",
    related: ["\u8FC1\u79FB\u5BAB", "\u798F\u5FB7\u5BAB"],
    caution: "\u53EA\u8C08\u4F20\u7EDF\u89C6\u89D2\u7684\u7A97\u53E3\u503E\u5411\uFF0C\u4E0D\u4F5C\u786E\u5B9A\u6027\u65AD\u8A00\u3002"
  };
}
const BRANCHES = ["\u5B50", "\u4E11", "\u5BC5", "\u536F", "\u8FB0", "\u5DF3", "\u5348", "\u672A", "\u7533", "\u9149", "\u620C", "\u4EA5"];
const MUTAGEN_SEQ = ["\u7984", "\u6743", "\u79D1", "\u5FCC"];
function trineOf(chart, palace) {
  const p = chart.palaces.find((x) => x.name === palace);
  if (!p) return { opposite: "", trines: [] };
  const idx = BRANCHES.indexOf(p.branch);
  const at = (off) => chart.palaces.find((x) => x.branch === BRANCHES[(idx + off + 12) % 12])?.name ?? "";
  return { opposite: at(6), trines: [at(4), at(8)].filter(Boolean) };
}
function starPalaceOf(chart, star) {
  return chart.palaces.find((p) => [...p.majorStars, ...p.minorStars].some((s) => s.name === star))?.name ?? "";
}
function locate(chart, stars) {
  return stars.flatMap((star, i) => {
    const palace = starPalaceOf(chart, star);
    const mutagen = MUTAGEN_SEQ[i];
    return palace && mutagen ? [{ star, mutagen, palace }] : [];
  });
}
const gradeOf = (score) => score >= 72 ? "\u4F18\u9009\u7A97\u53E3" : score >= 62 ? "\u8F83\u987A" : score >= 52 ? "\u5E73\u7A33" : score >= 42 ? "\u9700\u7559\u610F" : "\u8C28\u614E";
const YEARLY_WEIGHT = {
  "\u7984": { own: 18, trine: 10, opposite: 6 },
  "\u6743": { own: 12, trine: 7, opposite: 4 },
  "\u79D1": { own: 10, trine: 6, opposite: 4 },
  "\u5FCC": { own: -16, trine: -9, opposite: -12 }
};
const DECADE_WEIGHT = {
  "\u7984": { own: 10, trine: 6, opposite: 3 },
  "\u6743": { own: 7, trine: 4, opposite: 2 },
  "\u79D1": { own: 6, trine: 4, opposite: 2 },
  "\u5FCC": { own: -10, trine: -6, opposite: -8 }
};
function scanTiming(chart, topic, startYear, span = 10) {
  const timeline = fortuneTimeline({
    date: chart.input.date,
    time: chart.input.time,
    gender: chart.input.gender,
    city: chart.input.city ?? void 0
  });
  const { opposite, trines } = trineOf(chart, topic.palace);
  const sanfang = new Set([topic.palace, opposite, ...trines].filter(Boolean));
  const years = [];
  for (let i = 0; i < span; i++) {
    const year = startYear + i;
    const entry = timeline.years.find((y) => y.year === year);
    const decade = timeline.decades.find(
      (d) => year >= d.startYear && year <= d.endYear
    ) ?? null;
    const mutagen = entry ? locate(chart, entry.mutagen) : [];
    const yearlyMingPalace = entry?.stemBranch ? chart.palaces.find((p) => p.branch === entry.stemBranch.slice(-1))?.name ?? "" : "";
    let score = 50;
    const scored = [];
    const add = (text, delta) => {
      if (delta !== 0) {
        score += delta;
        scored.push({ text, delta });
      }
    };
    for (const m of mutagen) {
      const w = YEARLY_WEIGHT[m.mutagen];
      if (!w) continue;
      if (m.palace === topic.palace)
        add(`\u6D41\u5E74${m.star}\u5316${m.mutagen}\u5165${topic.palace}`, w.own);
      else if (trines.includes(m.palace))
        add(`\u6D41\u5E74${m.star}\u5316${m.mutagen}\u5165${m.palace}\u4F1A\u7167${topic.palace}`, w.trine);
      else if (m.palace === opposite)
        add(`\u6D41\u5E74${m.star}\u5316${m.mutagen}\u5165\u5BF9\u5BAB${opposite}${m.mutagen === "\u5FCC" ? `\u51B2${topic.palace}` : `\u7167${topic.palace}`}`, w.opposite);
      if (topic.palace !== "\u547D\u5BAB" && m.palace === "\u547D\u5BAB" && (m.mutagen === "\u7984" || m.mutagen === "\u5FCC"))
        add(`\u6D41\u5E74${m.star}\u5316${m.mutagen}\u5165\u547D\u5BAB`, m.mutagen === "\u7984" ? 5 : -5);
    }
    if (yearlyMingPalace === topic.palace)
      add(`\u6D41\u5E74\u547D\u843D${topic.palace}`, 12);
    else if (sanfang.has(yearlyMingPalace))
      add(`\u6D41\u5E74\u547D\u843D${yearlyMingPalace}\uFF08${topic.palace}\u4E09\u65B9\u56DB\u6B63\uFF09`, 6);
    if (decade) {
      if (decade.palace === topic.palace)
        add(`\u5927\u9650\u884C${topic.palace}`, 6);
      for (const m of locate(chart, decade.mutagen)) {
        const w = DECADE_WEIGHT[m.mutagen];
        if (!w) continue;
        if (m.palace === topic.palace)
          add(`\u5927\u9650${m.star}\u5316${m.mutagen}\u5165${topic.palace}`, w.own);
        else if (trines.includes(m.palace))
          add(`\u5927\u9650${m.star}\u5316${m.mutagen}\u5165${m.palace}\u4F1A\u7167${topic.palace}`, w.trine);
        else if (m.palace === opposite)
          add(`\u5927\u9650${m.star}\u5316${m.mutagen}\u5165\u5BF9\u5BAB${opposite}${m.mutagen === "\u5FCC" ? `\u51B2${topic.palace}` : `\u7167${topic.palace}`}`, w.opposite);
      }
    }
    score = Math.max(5, Math.min(98, Math.round(score)));
    scored.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    years.push({
      year,
      age: entry?.age ?? year - timeline.birthYear + 1,
      stemBranch: entry?.stemBranch ?? "",
      decadalStemBranch: decade?.stemBranch ?? "",
      decadalPalace: decade?.palace ?? "",
      yearlyMingPalace,
      mutagen,
      score,
      grade: gradeOf(score),
      rank: 0,
      reasons: scored.slice(0, 4).map(
        (s) => `${s.text}\uFF08${s.delta > 0 ? "+" : ""}${s.delta}\uFF09`
      )
    });
  }
  const ranked = [...years].sort((a, b) => b.score - a.score || a.year - b.year);
  ranked.forEach((y, i) => {
    y.rank = i + 1;
  });
  return {
    topicLabel: topic.label,
    palace: topic.palace,
    relatedPalaces: topic.related,
    startYear,
    endYear: startYear + span - 1,
    bestYears: ranked.slice(0, 3).map((y) => y.year),
    cautiousYears: ranked.slice(-2).map((y) => y.year),
    years,
    method: `\u9010\u5E74\u626B\u63CF ${startYear}\u2013${startYear + span - 1} \u5E74\u6D41\u5E74\uFF1A\u4EE5${topic.palace}\u4E09\u65B9\u56DB\u6B63\u4E3A\u9776\uFF0C\u6D41\u5E74\u56DB\u5316\u5165\u5BAB/\u4F1A\u7167/\u51B2\u5BF9\u5BAB\u3001\u6D41\u5E74\u547D\u5BAB\u843D\u70B9\u3001\u6240\u5904\u5927\u9650\u56DB\u5316\u53E0\u52A0\u6309\u900F\u660E\u89C4\u5219\u52A0\u51CF\u5206\uFF08\u57FA\u51C6 50\uFF09\uFF0C\u53C2\u8003\u5206\u53EA\u6392\u7A97\u53E3\u5148\u540E\uFF0C\u4E0D\u4F5C\u4E8B\u4EF6\u65AD\u8A00\u3002`
  };
}
function scanTimingDual(chartA, chartB, topic, startYear, span = 10) {
  const a = scanTiming(chartA, topic, startYear, span);
  const b = scanTiming(chartB, topic, startYear, span);
  const years = a.years.map((ya, i) => {
    const yb = b.years[i];
    const score = Math.round((ya.score + yb.score) / 2);
    return {
      ...ya,
      score,
      grade: gradeOf(score),
      rank: 0,
      reasons: [
        ...ya.reasons.slice(0, 2).map((r) => `\u7532\u65B9${r}`),
        ...yb.reasons.slice(0, 2).map((r) => `\u4E59\u65B9${r}`)
      ]
    };
  });
  const ranked = [...years].sort((x, y) => y.score - x.score || x.year - y.year);
  ranked.forEach((y, i) => {
    y.rank = i + 1;
  });
  return {
    ...a,
    bestYears: ranked.slice(0, 3).map((y) => y.year),
    cautiousYears: ranked.slice(-2).map((y) => y.year),
    years,
    method: `\u53CC\u65B9\u9010\u5E74\u626B\u63CF ${startYear}\u2013${startYear + span - 1} \u5E74\u6D41\u5E74\uFF0C\u4EE5${topic.palace}\u4E09\u65B9\u56DB\u6B63\u4E3A\u9776\u5206\u522B\u6253\u53C2\u8003\u5206\u540E\u53D6\u5E73\u5747\u5408\u5E76\u6392\u5E8F\uFF08\u57FA\u51C6 50\uFF09\uFF0C\u53EA\u6392\u7A97\u53E3\u5148\u540E\uFF0C\u4E0D\u4F5C\u4E8B\u4EF6\u65AD\u8A00\uFF1B\u76D8\u9762\u6807\u6CE8\u4EE5\u7532\u65B9\u76D8\u4E3A\u51C6\u3002`
  };
}
export {
  detectTimingQuestion,
  scanTiming,
  scanTimingDual,
  trineOf
};
