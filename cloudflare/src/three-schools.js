// 由 Space 版 server/src/three-schools.ts 同源转译（逻辑不变），接口层见 cf-ctx.js。
const STEM_SIHUA = {
  "\u7532": ["\u5EC9\u8D1E", "\u7834\u519B", "\u6B66\u66F2", "\u592A\u9633"],
  "\u4E59": ["\u5929\u673A", "\u5929\u6881", "\u7D2B\u5FAE", "\u592A\u9634"],
  "\u4E19": ["\u5929\u540C", "\u5929\u673A", "\u6587\u660C", "\u5EC9\u8D1E"],
  "\u4E01": ["\u592A\u9634", "\u5929\u540C", "\u5929\u673A", "\u5DE8\u95E8"],
  "\u620A": ["\u8D2A\u72FC", "\u592A\u9634", "\u53F3\u5F3C", "\u5929\u673A"],
  "\u5DF1": ["\u6B66\u66F2", "\u8D2A\u72FC", "\u5929\u6881", "\u6587\u66F2"],
  "\u5E9A": ["\u592A\u9633", "\u6B66\u66F2", "\u592A\u9634", "\u5929\u540C"],
  "\u8F9B": ["\u5DE8\u95E8", "\u592A\u9633", "\u6587\u66F2", "\u6587\u660C"],
  "\u58EC": ["\u5929\u6881", "\u7D2B\u5FAE", "\u5DE6\u8F85", "\u6B66\u66F2"],
  "\u7678": ["\u7834\u519B", "\u5DE8\u95E8", "\u592A\u9634", "\u8D2A\u72FC"]
};
const MUTAGEN_SEQ = ["\u7984", "\u6743", "\u79D1", "\u5FCC"];
function starPalaceOf(chart, star) {
  return chart.palaces.find((p) => [...p.majorStars, ...p.minorStars].some((s) => s.name === star))?.name ?? "";
}
function flyingMutagen(chart, palaceName) {
  const p = chart.palaces.find((x) => x.name === palaceName);
  if (!p) return [];
  const stem = p.stemBranch.slice(0, 1);
  const stars = STEM_SIHUA[stem] ?? [];
  return stars.map((star, i) => ({
    fromPalace: palaceName,
    stem,
    star,
    mutagen: MUTAGEN_SEQ[i] ?? "",
    toPalace: starPalaceOf(chart, star)
  })).filter((f) => f.toPalace);
}
const BRANCHES = ["\u5B50", "\u4E11", "\u5BC5", "\u536F", "\u8FB0", "\u5DF3", "\u5348", "\u672A", "\u7533", "\u9149", "\u620C", "\u4EA5"];
const AUSPICIOUS = ["\u5DE6\u8F85", "\u53F3\u5F3C", "\u5929\u9B41", "\u5929\u94BA", "\u6587\u660C", "\u6587\u66F2", "\u7984\u5B58", "\u5929\u9A6C"];
const MALEFIC = ["\u64CE\u7F8A", "\u9640\u7F57", "\u706B\u661F", "\u94C3\u661F", "\u5730\u7A7A", "\u5730\u52AB"];
const PALACE_THEME = {
  "\u547D\u5BAB": "\u81EA\u8EAB\u6027\u683C\u4E0E\u4EBA\u751F\u4E3B\u8F74",
  "\u5144\u5F1F\u5BAB": "\u624B\u8DB3\u4E0E\u5408\u4F19",
  "\u592B\u59BB\u5BAB": "\u611F\u60C5\u5A5A\u59FB",
  "\u5B50\u5973\u5BAB": "\u5B50\u5973\u7F18\u5206",
  "\u8D22\u5E1B\u5BAB": "\u8D22\u8FD0\u6536\u5165",
  "\u75BE\u5384\u5BAB": "\u5065\u5EB7\u4F53\u8D28",
  "\u8FC1\u79FB\u5BAB": "\u5916\u51FA\u53D1\u5C55",
  "\u4EC6\u5F79\u5BAB": "\u4EBA\u9645\u56E2\u961F",
  "\u5B98\u7984\u5BAB": "\u4E8B\u4E1A",
  "\u7530\u5B85\u5BAB": "\u5BB6\u5EAD\u8D44\u4EA7",
  "\u798F\u5FB7\u5BAB": "\u7CBE\u795E\u72B6\u6001",
  "\u7236\u6BCD\u5BAB": "\u957F\u8F88\u6587\u4E66\u5B66\u4E1A"
};
const palaceOf = (chart, name) => chart.palaces.find((p) => p.name === name);
const themeOf = (name) => PALACE_THEME[name] ?? name;
const round1 = (n) => Math.round(n * 10) / 10;
function relationsOf(chart, name) {
  const p = palaceOf(chart, name);
  if (!p) return { opposite: "", trines: [] };
  const idx = BRANCHES.indexOf(p.branch);
  const at = (off) => chart.palaces.find((x) => x.branch === BRANCHES[(idx + off + 12) % 12])?.name ?? "";
  return { opposite: at(6), trines: [at(4), at(8)].filter(Boolean) };
}
const directionOf = (score, hasPos, hasNeg) => score >= 1.5 ? "\u5229\u597D" : score <= -1.5 ? "\u963B\u529B" : hasPos && hasNeg ? "\u4EA4\u6218" : "\u4E2D\u6027";
function sanheVerdict(chart, mainPalace, linePalaces) {
  const rel = relationsOf(chart, mainPalace);
  const main = palaceOf(chart, mainPalace);
  let score = 0;
  const facts = [];
  const majors = main?.majorStars ?? [];
  const brightScore = { "\u5E99": 2, "\u65FA": 1.5, "\u5F97": 0.5, "\u5229": 0.5, "\u5E73": 0, "\u4E0D": -1, "\u9677": -2 };
  const starText = (name) => {
    const palace = palaceOf(chart, name);
    const major = palace?.majorStars.map((s) => `${s.name}${s.brightness ? `(${s.brightness})` : ""}${s.mutagen ? `\u5316${s.mutagen}` : ""}`).join("\u3001");
    const minor = palace?.minorStars.map((s) => `${s.name}${s.brightness ? `(${s.brightness})` : ""}${s.mutagen ? `\u5316${s.mutagen}` : ""}`).join("\u3001");
    const adjective = palace?.adjectiveStars.slice(0, 5).join("\u3001");
    return `\u4E3B\u661F${major || "\u65E0"}${minor ? `\uFF0C\u8F85\u715E${minor}` : ""}${adjective ? `\uFF0C\u6742\u66DC${adjective}` : ""}`;
  };
  if (majors.length) {
    for (const s of majors) score += brightScore[s.brightness ?? "\u5E73"] ?? 0;
    facts.push(`\u4E09\u5408\xB7\u5148\u8BFB\u5BAB\u5185\u7EC4\u5408\uFF1A${mainPalace}\uFF08${themeOf(mainPalace)}\uFF09${starText(mainPalace)}\uFF1B\u661F\u66DC\u770B\u8868\u73B0\uFF0C\u5148\u770B\u672C\u5BAB\u7EC4\u5408\u5982\u4F55\u843D\u5230\u672C\u9898\uFF0C\u518D\u770B\u4F1A\u7167\u3002`);
  } else {
    score -= 0.5;
    facts.push(`\u4E09\u5408\xB7\u5148\u8BFB\u5BAB\u5185\u7EC4\u5408\uFF1A${mainPalace}\uFF08${themeOf(mainPalace)}\uFF09${starText(mainPalace)}\uFF1B\u672C\u5BAB\u65E0\u4E3B\u661F\uFF0C\u501F\u5BF9\u5BAB${rel.opposite}\u661F\u66DC\u53C2\u770B\uFF0C\u4F46\u4ECD\u4EE5${mainPalace}\u4E3B\u9898\u843D\u8C61\uFF0C\u4E0D\u6539\u5957\u5BF9\u5BAB\u6216\u547D\u5BAB\u7EC4\u5408\u3002`);
  }
  facts.push(`\u4E09\u5408\xB7\u518D\u5408\u770B\u56DB\u5BAB\uFF1A\u4EE5${mainPalace}\u4E3A\u4E2D\u5FC3\uFF0C\u5BF9\u5BAB${rel.opposite}\uFF08${starText(rel.opposite)}\uFF09\u4E3B\u5BF9\u51B2\u4E0E\u4E92\u7167\uFF0C\u4E09\u5408${rel.trines.map((name) => `${name}\uFF08${starText(name)}\uFF09`).join("\u3001")}\u4E3B\u4F1A\u7167\u652F\u63F4\uFF1B\u56DB\u5BAB\u5408\u770B\u624D\u5B9A\u7ED3\u6784\u627F\u63A5\u529B\u3002`);
  const lineStars = (names) => linePalaces.flatMap((name) => {
    const p = palaceOf(chart, name);
    const all = [...p?.majorStars ?? [], ...p?.minorStars ?? []].map((s) => s.name).concat(p?.adjectiveStars ?? []);
    return all.filter((s) => names.includes(s)).map((s) => `${s}\u5728${name}`);
  });
  const auspicious = lineStars(AUSPICIOUS);
  const malefic = lineStars(MALEFIC);
  score += Math.min(2.4, auspicious.length * 0.6);
  for (const m of malefic) score -= m.endsWith(`\u5728${mainPalace}`) ? 1.2 : 0.6;
  facts.push(`\u4E09\u5408\xB7\u5BAB\u7EBF\u5409\u8F85${auspicious.length ? auspicious.slice(0, 5).join("\u3001") : "\u65E0"}\uFF1B\u715E\u661F${malefic.length ? malefic.slice(0, 5).join("\u3001") : "\u65E0"}\uFF0C\u5409\u715E\u914D\u6BD4\u5B9A\u7ED3\u6784\u6210\u8272\u3002`);
  if (chart.patterns.length) {
    const knownStars = chart.palaces.flatMap((p) => [...p.majorStars, ...p.minorStars].map((x) => x.name));
    const relevantPatterns = chart.patterns.filter((pattern) => {
      if (mainPalace === "\u547D\u5BAB") return true;
      const text = `${pattern.name} ${pattern.desc}`;
      return text.includes(mainPalace) || knownStars.some((star) => text.includes(star) && linePalaces.includes(starPalaceOf(chart, star)));
    });
    const backgroundPatterns = chart.patterns.filter((p) => !relevantPatterns.includes(p));
    if (relevantPatterns.length) {
      score += mainPalace === "\u547D\u5BAB" ? 1.2 : 0.6;
      facts.push(`\u4E09\u5408\xB7\u4E0E${mainPalace}\u7EBF\u76F4\u63A5\u76F8\u5173\u7684\u683C\u5C40\uFF1A${relevantPatterns.map((p) => p.name).join("\u3001")}\uFF0C\u53EF\u8BA1\u5165\u672C\u9898\u7ED3\u6784\uFF08\u6210\u8272\u518D\u770B\u715E\u5FCC\u662F\u5426\u7834\u683C\uFF09\u3002`);
    }
    if (backgroundPatterns.length) {
      facts.push(`\u4E09\u5408\xB7\u5168\u76D8\u80CC\u666F\u683C\u5C40${backgroundPatterns.map((p) => p.name).join("\u3001")}\u6838\u5FC3\u4E0D\u5728${mainPalace}\u7EBF\uFF0C\u53EA\u6821\u51C6\u5168\u76D8\u4E0A\u9650\uFF0C\u4E0D\u7ED9\u672C\u9898\u7ED3\u6784\u52A0\u5206\u3001\u4E5F\u4E0D\u5957\u547D\u5BAB\u7EC4\u5408\u3002`);
    }
  }
  score = round1(score);
  const direction = directionOf(
    score,
    auspicious.length > 0 || majors.some((s) => s.brightness === "\u5E99" || s.brightness === "\u65FA"),
    malefic.length > 0 || majors.some((s) => s.brightness === "\u9677" || s.brightness === "\u4E0D")
  );
  const verdict = direction === "\u5229\u597D" ? `${mainPalace}\u4E09\u65B9\u56DB\u6B63\u4F1A\u7167\u6709\u529B\uFF0C\u7ED3\u6784\u627F\u63A5\u529B\u5F3A\uFF0C${themeOf(mainPalace)}\u7684\u4E0A\u9650\u4E0D\u4F4E\u3002` : direction === "\u963B\u529B" ? `${mainPalace}\u4E09\u65B9\u4F1A\u7167\u5E26\u715E/\u4E3B\u661F\u843D\u9677\uFF0C\u7ED3\u6784\u627F\u63A5\u529B\u5F31\uFF0C${themeOf(mainPalace)}\u5148\u8865\u6839\u57FA\u518D\u8C08\u8FDB\u53D6\u3002` : direction === "\u4EA4\u6218" ? `${mainPalace}\u7ED3\u6784\u5409\u715E\u5E76\u89C1\uFF0C\u627F\u63A5\u529B\u4E2D\u7B49\uFF0C\u6210\u8D25\u770B\u540E\u5929\u7ECF\u8425\u4E0E\u8FD0\u9650\u5F15\u52A8\u3002` : `${mainPalace}\u7ED3\u6784\u5E73\u7A33\u65E0\u5F3A\u89E6\u53D1\uFF0C${themeOf(mainPalace)}\u9760\u4E3B\u661F\u661F\u6027\u4E0E\u4F1A\u7167\u6162\u6162\u7ECF\u8425\u3002`;
  return { key: "sanhe", name: "\u4E09\u5408", role: "\u770B\u7ED3\u6784", score, direction, verdict, facts };
}
function feixingVerdict(chart, mainPalace, linePalaces) {
  const rel = relationsOf(chart, mainPalace);
  const lineSet = new Set(linePalaces);
  const facts = [];
  const paths = [];
  const mainFlies = flyingMutagen(chart, mainPalace);
  const mainStem = mainFlies[0]?.stem ?? palaceOf(chart, mainPalace)?.stemBranch.slice(0, 1) ?? "";
  facts.push(`\u98DE\u661F\xB7\u4ECE\u4E3B\u95EE\u5BAB\u51FA\u53D1\uFF1A${mainPalace}\u5BAB\u5E72${mainStem}\u98DE\u5316 ${mainFlies.map((f) => `${f.star}\u5316${f.mutagen}\u5165${f.toPalace}${f.toPalace === mainPalace ? "\uFF08\u81EA\u5316\uFF09" : f.toPalace === rel.opposite ? `\uFF08\u51B2${mainPalace}\uFF09` : ""}`).join("\u3001")}\uFF1B\u5148\u770B\u53D8\u5316\u4ECE\u672C\u9898\u4E3B\u9898\u6D41\u5411\u54EA\u91CC\u3002`);
  for (const f of mainFlies) {
    let score2 = 0;
    let relevant = false;
    if (f.mutagen === "\u7984") {
      if (f.toPalace === mainPalace) {
        score2 = 1.1;
        relevant = true;
      } else if (lineSet.has(f.toPalace)) {
        score2 = 1.2;
        relevant = true;
      } else if (f.toPalace === "\u547D\u5BAB" && mainPalace !== "\u547D\u5BAB") {
        score2 = 0.35;
        relevant = true;
      }
    }
    if (f.mutagen === "\u5FCC") {
      if (f.toPalace === mainPalace) {
        score2 = -1.2;
        relevant = true;
      } else if (f.toPalace === rel.opposite) {
        score2 = -1.5;
        relevant = true;
      } else if (lineSet.has(f.toPalace)) {
        score2 = -1;
        relevant = true;
      } else if (f.toPalace === "\u547D\u5BAB" && mainPalace !== "\u547D\u5BAB") {
        score2 = -0.45;
        relevant = true;
      }
    }
    if (relevant) paths.push({
      text: `${mainPalace}\u98DE${f.star}\u5316${f.mutagen}\u5165${f.toPalace}`,
      score: score2,
      relevant
    });
  }
  const incoming = [];
  for (const palace of chart.palaces) {
    if (palace.name === mainPalace) continue;
    for (const f of flyingMutagen(chart, palace.name)) {
      if (f.toPalace !== mainPalace || f.mutagen !== "\u7984" && f.mutagen !== "\u5FCC") continue;
      const text = `${palace.name}\u98DE${f.star}\u5316${f.mutagen}\u5165${mainPalace}`;
      incoming.push(text);
      paths.push({
        text,
        score: f.mutagen === "\u7984" ? 0.95 : -1.15,
        relevant: true
      });
    }
  }
  facts.push(`\u98DE\u661F\xB7\u6765\u8DEF\uFF1A${incoming.length ? `${incoming.join("\uFF1B")}\u3002\u8FD9\u4E9B\u662F\u53D8\u5316\u8FDB\u5165${mainPalace}\u7684\u5165\u53E3\uFF0C\u4ECD\u987B\u4E0E\u5BAB\u5185\u7EC4\u5408\u3001\u56DB\u5BAB\u7ED3\u6784\u548C\u56DB\u5316\u540C\u770B\u3002` : `\u65E0\u4ED6\u5BAB\u98DE\u7984/\u98DE\u5FCC\u76F4\u5165${mainPalace}\uFF0C\u6765\u8DEF\u4E0D\u96C6\u4E2D\uFF1B\u4E0D\u62FF\u547D\u5BAB\u98DE\u5316\u5192\u5145\u672C\u9898\u6765\u56E0\u3002`}`);
  if (mainPalace !== "\u547D\u5BAB") {
    const mingToMain = flyingMutagen(chart, "\u547D\u5BAB").filter((f) => f.toPalace === mainPalace && (f.mutagen === "\u7984" || f.mutagen === "\u5FCC"));
    const mainToMing = mainFlies.filter((f) => f.toPalace === "\u547D\u5BAB" && (f.mutagen === "\u7984" || f.mutagen === "\u5FCC"));
    facts.push(mingToMain.length || mainToMing.length ? `\u98DE\u661F\xB7\u547D\u5BAB\u53EA\u56E0\u8DEF\u5F84\u660E\u786E\u8FDE\u63A5\u672C\u9898\u624D\u5165\u8BC1\u636E\u94FE\uFF1A${[
      ...mingToMain.map((f) => `\u547D\u5BAB\u98DE${f.star}\u5316${f.mutagen}\u5165${mainPalace}`),
      ...mainToMing.map((f) => `${mainPalace}\u98DE${f.star}\u5316${f.mutagen}\u5165\u547D\u5BAB`)
    ].join("\uFF1B")}\u3002` : `\u98DE\u661F\xB7\u547D\u5BAB\u98DE\u5316\u672A\u660E\u786E\u8FDE\u63A5${mainPalace}\u7EBF\uFF0C\u672C\u9898\u4E0D\u5957\u547D\u5BAB\u7EC4\u5408\uFF0C\u53EA\u4FDD\u7559\u5168\u76D8\u80CC\u666F\u3002`);
  }
  const positivePaths = paths.filter((x) => x.score > 0);
  const negativePaths = paths.filter((x) => x.score < 0);
  const rawScore = paths.reduce((sum, x) => sum + x.score, 0);
  const singlePath = paths.length === 1;
  let score = round1(singlePath ? Math.sign(rawScore) * Math.min(0.8, Math.abs(rawScore)) : rawScore);
  const hasPos = positivePaths.length > 0;
  const hasNeg = negativePaths.length > 0;
  let direction = directionOf(score, hasPos, hasNeg);
  if (singlePath) direction = "\u4E2D\u6027";
  facts.push(singlePath ? `\u98DE\u661F\xB7\u5355\u6761\u8DEF\u5F84\u6821\u9A8C\uFF1A\u53EA\u6709\u300C${paths[0]?.text}\u300D\u4E00\u6761\u76F8\u5173\u98DE\u5316\uFF0C\u53EA\u8BB0\u4E3A\u53D8\u5316\u7EBF\u7D22\uFF0C\u4E0D\u76F4\u63A5\u65AD\u5409\u51F6\uFF1B\u987B\u7B49\u5BAB\u5185\u7EC4\u5408\u3001\u56DB\u5BAB\u7ED3\u6784\u6216\u56DB\u5316\u540C\u6307\u540E\u518D\u5347\u7EA7\u3002` : paths.length ? `\u98DE\u661F\xB7\u8DEF\u5F84\u6821\u9A8C\uFF1A\u76F8\u5173\u8DEF\u5F84${paths.length}\u6761\uFF08\u5229\u597D${positivePaths.length}\u6761\u3001\u963B\u529B${negativePaths.length}\u6761\uFF09\uFF0C\u591A\u6761\u540C\u770B\u624D\u8FDB\u5165\u88C1\u51B3\uFF1B\u4ECD\u4E0D\u8131\u79BB\u7ED3\u6784\u4E0E\u56DB\u5316\u5355\u72EC\u5B9A\u65AD\u3002` : `\u98DE\u661F\xB7\u8DEF\u5F84\u6821\u9A8C\uFF1A\u6CA1\u6709\u7984/\u5FCC\u8DEF\u5F84\u76F4\u63A5\u8FDE\u63A5${mainPalace}\u7EBF\uFF0C\u53EA\u8BF4\u660E\u53D8\u5316\u8DEF\u5F84\u672A\u663E\u5F62\uFF0C\u4E0D\u80FD\u786C\u65AD\u3002`);
  const mainJi = mainFlies.find((f) => f.mutagen === "\u5FCC");
  const mainLu = mainFlies.find((f) => f.mutagen === "\u7984");
  const verdict = singlePath ? `\u98DE\u661F\u53EA\u89C1\u5355\u6761\u7EBF\u7D22\u300C${paths[0]?.text}\u300D\uFF0C\u8DEF\u5F84\u6307\u5411${themeOf(mainLu?.toPalace ?? mainJi?.toPalace ?? mainPalace)}\uFF0C\u4F46\u5355\u6761\u98DE\u5316\u4E0D\u76F4\u63A5\u65AD\uFF0C\u987B\u4E0E\u7ED3\u6784\u3001\u56DB\u5316\u4E92\u8BC1\u3002` : direction === "\u5229\u597D" ? `\u98DE\u661F\u8DEF\u5F84\u504F\u987A\uFF1A${mainLu ? `${mainPalace}\u98DE\u7984\u5165${mainLu.toPalace}\uFF08${themeOf(mainLu.toPalace)}\uFF09` : "\u7984\u7684\u6765\u8DEF\u8FDB\u5165\u672C\u9898\u5BAB\u7EBF"}\uFF0C\u4E14\u6709\u591A\u6761\u8DEF\u5F84\u4E92\u8BC1\uFF0C${themeOf(mainPalace)}\u7684\u53D8\u5316\u6765\u8DEF\u8F83\u6E05\u695A\u3002` : direction === "\u963B\u529B" ? `\u98DE\u661F\u8DEF\u5F84\u504F\u9006\uFF1A${mainJi ? `${mainPalace}\u98DE\u5FCC\u5165${mainJi.toPalace}${mainJi.toPalace === rel.opposite ? `\u51B2${mainPalace}` : ""}` : "\u5FCC\u7684\u6765\u8DEF\u76F4\u6307\u4E3B\u95EE\u5BAB"}\uFF0C\u4E14\u6709\u591A\u6761\u8DEF\u5F84\u4E92\u8BC1\uFF0C${themeOf(mainPalace)}\u5148\u758F\u901A\u8BFE\u9898\u53BB\u5411\u518D\u63A8\u8FDB\u3002` : direction === "\u4EA4\u6218" ? `\u98DE\u661F\u7984\u5FCC\u8DEF\u5F84\u4EA4\u9519\uFF1A\u7984\u53BB${mainLu?.toPalace ?? "\u2014"}\u3001\u5FCC\u53BB${mainJi?.toPalace ?? "\u2014"}\uFF0C${themeOf(mainPalace)}\u5F97\u5931\u540C\u6E90\uFF0C\u65B9\u5411\u9009\u5BF9\u624D\u4E0D\u767D\u5FD9\u3002` : `\u98DE\u661F\u8DEF\u5F84\u672A\u5F62\u6210\u5F3A\u76F4\u5165\u76F4\u51B2\uFF1A\u7984\u53BB${mainLu?.toPalace ?? "\u2014"}\u3001\u5FCC\u53BB${mainJi?.toPalace ?? "\u2014"}\uFF0C${themeOf(mainPalace)}\u7684\u53D8\u5316\u8DEF\u5F84\u504F\u80CC\u666F\uFF0C\u9760\u9650\u5E74\u56DB\u5316\u89E6\u52A8\u624D\u663E\u5F62\uFF0C\u4E0D\u51ED\u53BB\u5411\u5355\u70B9\u786C\u65AD\u3002`;
  return { key: "feixing", name: "\u98DE\u661F", role: "\u770B\u53D8\u5316\u8DEF\u5F84", score, direction, verdict, facts };
}
const layerWeightOf = (layer) => layer.weight ?? (layer.label.includes("\u5927\u9650") ? 1 : layer.label.includes("\u6D41\u5E74") ? 0.72 : layer.label.includes("\u6D41\u6708") ? 0.38 : layer.label.includes("\u6D41\u65E5") ? 0.2 : layer.label.includes("\u6D41\u65F6") ? 0.12 : 0.6);
function sihuaVerdict(chart, mainPalace, linePalaces, layers) {
  const lineSet = new Set(linePalaces);
  const rel = relationsOf(chart, mainPalace);
  const relationOf = (palace) => palace === mainPalace ? "\u5165\u4E3B\u95EE\u5BAB" : palace === rel.opposite ? `\u5165\u5BF9\u5BAB\u5E76\u51B2${mainPalace}` : rel.trines.includes(palace) ? "\u5165\u4E09\u5408\u5BAB\u4F1A\u7167\u4E3B\u95EE\u5BAB" : "\u5728\u56DB\u5BAB\u4E4B\u5916\uFF0C\u53EA\u4F5C\u80CC\u666F\u6216\u65C1\u8BC1";
  let score = 0;
  let hasPos = false;
  let hasNeg = false;
  const facts = [];
  const natalWeight = { "\u5316\u7984": 1.8, "\u5316\u6743": 1.2, "\u5316\u79D1": 1, "\u5316\u5FCC": -2 };
  for (const s of chart.sihua) {
    if (!lineSet.has(s.palace)) continue;
    const w = (natalWeight[s.mutagen] ?? 0) * (s.palace === mainPalace ? 1.3 : 1);
    score += w;
    if (w > 0) hasPos = true;
    else if (w < 0) hasNeg = true;
  }
  facts.push(`\u56DB\u5316\xB7\u751F\u5E74\u5C42\u9010\u6761\uFF1A${[...chart.sihua].sort((a, b) => ["\u5316\u7984", "\u5316\u6743", "\u5316\u79D1", "\u5316\u5FCC"].indexOf(a.mutagen) - ["\u5316\u7984", "\u5316\u6743", "\u5316\u79D1", "\u5316\u5FCC"].indexOf(b.mutagen)).map((s) => `\u751F\u5E74${s.star}${s.mutagen}\u5165${s.palace}\uFF08${relationOf(s.palace)}\uFF09`).join("\uFF1B") || "\u672A\u5B9A\u4F4D"}\u3002\u5148\u770B\u5148\u5929\u53D8\u5316\u6027\u8D28\u843D\u5728\u54EA\u91CC\uFF0C\u518D\u53E0\u8FD0\u9650\u3002`);
  const lu = chart.sihua.find((s) => s.mutagen === "\u5316\u7984");
  const ji = chart.sihua.find((s) => s.mutagen === "\u5316\u5FCC");
  if (lu && ji) {
    const rel2 = relationsOf(chart, lu.palace);
    facts.push(`\u56DB\u5316\xB7\u7984\u5FCC\u5173\u7CFB\uFF1A${lu.palace === ji.palace ? `\u7984\u5FCC\u540C\u5BAB\u4E8E${lu.palace}\uFF0C\u5F97\u5931\u540C\u6E90` : rel2.opposite === ji.palace ? `\u7984\u5728${lu.palace}\u3001\u5FCC\u5728${ji.palace}\u5BF9\u51B2\uFF0C\u653B\u9632\u62C9\u626F` : rel2.trines.includes(ji.palace) ? `\u7984\u5FCC\u4E09\u5408\u4F1A\u7167\uFF08${lu.palace}\u2194${ji.palace}\uFF09\uFF0C\u56DE\u62A5\u8DDF\u7740\u7528\u529F\u8D70` : `\u7984\u5728${lu.palace}\u4E3B\u5F97\u3001\u5FCC\u5728${ji.palace}\u4E3B\u8BFE\u9898\uFF0C\u5206\u5F00\u7ECF\u8425`}\u3002`);
  }
  for (const layer of layers) {
    if (!layer.mutagen.length) continue;
    const layerWeight = layerWeightOf(layer);
    const inLine = layer.mutagen.filter((m) => lineSet.has(m.palace));
    for (const m of inLine) {
      const w = (m.mutagen === "\u5FCC" ? -1.2 : m.mutagen === "\u7984" ? 1.1 : 0.7) * (m.palace === mainPalace ? 1.3 : 1) * layerWeight;
      score += w;
      if (w > 0) hasPos = true;
      else hasNeg = true;
    }
    const stacked = layer.mutagen.flatMap((m) => {
      const natal = chart.sihua.find((s) => s.star === m.star);
      if (!natal) return [];
      const sameJi = m.mutagen === "\u5FCC" && natal.mutagen === "\u5316\u5FCC";
      const sameLu = m.mutagen === "\u7984" && natal.mutagen === "\u5316\u7984";
      if (sameJi) {
        score -= layerWeight;
        hasNeg = true;
      }
      if (sameLu) {
        score += 0.8 * layerWeight;
        hasPos = true;
      }
      return [`${layer.label}${m.star}\u5316${m.mutagen}\u4E0E\u751F\u5E74${natal.mutagen}\u540C\u661F\u53E0\u52A0\uFF08\u751F\u5E74\u5165${natal.palace}\u3001${layer.label}\u5165${m.palace}\uFF09`];
    });
    const source = layer.source ?? `${layer.label}\u5C42${layer.stemBranch ? `\u5E72\u652F${layer.stemBranch}\u3001` : ""}\u53D6${layer.stemBranch?.slice(0, 1) ?? "\u8BE5\u5C42\u5929"}\u5E72`;
    facts.push(`\u56DB\u5316\xB7${source}\u9010\u6761\uFF1A${layer.mutagen.map((m) => `${layer.label}${m.star}\u5316${m.mutagen}\u5165${m.palace}\uFF08${relationOf(m.palace)}\uFF09`).join("\uFF1B")}\uFF1B\u5165\u56DB\u5BAB\u8005\uFF1A${inLine.map((m) => `${m.star}\u5316${m.mutagen}\u5165${m.palace}`).join("\u3001") || "\u65E0"}${stacked.length ? `\uFF1B${stacked.join("\uFF1B")}` : ""}\uFF08\u5C42\u7EA7\u6743\u91CD\xD7${layerWeight}\uFF0C\u53EA\u5B9A\u8BE5\u5C42\u53D8\u5316\u6027\u8D28\u4E0E\u89E6\u53D1\u5F3A\u5EA6\u3001\u4E0D\u8D8A\u7EA7\u6539\u4E0A\u5C42\u57FA\u8C03\uFF09\u3002`);
  }
  score = round1(score);
  const direction = directionOf(score, hasPos, hasNeg);
  const verdict = direction === "\u5229\u597D" ? `\u56DB\u5316\u53D8\u5316\u6027\u8D28\u504F\u5409\uFF1A\u7984\u6743\u79D1\u5165\u5BAB\u7EBF\uFF0C${themeOf(mainPalace)}\u6709\u5148\u5929\u8D44\u6E90\u4E0E\u8FD0\u9650\u89E6\u53D1\uFF0C\u5B9C\u987A\u52BF\u7528\u529B\u3002` : direction === "\u963B\u529B" ? `\u56DB\u5316\u53D8\u5316\u6027\u8D28\u504F\u5FCC\uFF1A\u5316\u5FCC\u5165\u5BAB\u7EBF/\u53E0\u52A0\u5F15\u52A8\uFF0C${themeOf(mainPalace)}\u662F\u80FD\u91CF\u6D88\u8017\u70B9\uFF0C\u5B9C\u7559\u4F59\u5730\u3001\u5148\u89E3\u8BFE\u9898\u3002` : direction === "\u4EA4\u6218" ? `\u56DB\u5316\u7984\u5FCC\u5E76\u89C1\u5BAB\u7EBF\uFF0C${themeOf(mainPalace)}\u80FD\u91CF\u4E00\u5F97\u4E00\u5931\uFF0C\u65F6\u673A\u9009\u5BF9\u653E\u5927\u7984\u3001\u907F\u5F00\u5FCC\u7684\u53E0\u52A0\u671F\u3002` : hasPos ? `\u56DB\u5316\u53D8\u5316\u6027\u8D28\u504F\u5409\u4F46\u672A\u6210\u5F3A\u89E6\u53D1\uFF1A\u7984\u6743\u79D1\u5165\u5BAB\u7EBF\u800C\u529B\u9053\u672A\u6EE1\uFF0C${themeOf(mainPalace)}\u6709\u8D44\u6E90\u3001\u7B49\u8FD0\u9650\u53E0\u52A0\u653E\u5927\u3002` : hasNeg ? `\u56DB\u5316\u53D8\u5316\u6027\u8D28\u504F\u5FCC\u4F46\u672A\u6210\u5F3A\u89E6\u53D1\uFF1A\u5316\u5FCC\u5165\u5BAB\u7EBF\u800C\u529B\u9053\u672A\u6EE1\uFF0C${themeOf(mainPalace)}\u5148\u7559\u610F\u8BFE\u9898\u3001\u5FCC\u53E0\u52A0\u671F\u518D\u6536\u7D27\u3002` : `\u56DB\u5316\u672A\u76F4\u5165\u5BAB\u7EBF\uFF0C${themeOf(mainPalace)}\u80FD\u91CF\u504F\u80CC\u666F\uFF0C\u9760\u7ED3\u6784\u4E0E\u98DE\u5316\u8BBA\u3001\u8FD0\u9650\u5230\u65F6\u624D\u89E6\u53D1\u3002`;
  return { key: "sihua", name: "\u56DB\u5316", role: "\u770B\u53D8\u5316\u6027\u8D28", score, direction, verdict, facts };
}
function buildThreeSchools(chart, mainPalace, opts = {}) {
  const focus = opts.focus ?? "combined";
  const rel = relationsOf(chart, mainPalace);
  const linePalaces = [mainPalace, rel.opposite, ...rel.trines].filter(Boolean);
  const sanhe = sanheVerdict(chart, mainPalace, linePalaces);
  const feixing = feixingVerdict(chart, mainPalace, linePalaces);
  const sihua = sihuaVerdict(chart, mainPalace, linePalaces, opts.layers ?? []);
  const schools = [sanhe, feixing, sihua];
  const pos = schools.filter((s) => s.direction === "\u5229\u597D");
  const neg = schools.filter((s) => s.direction === "\u963B\u529B");
  const focusWeight = (s) => focus !== "combined" && s.key === focus ? 1.5 : 1;
  const net = round1(schools.reduce((sum, s) => sum + s.score * focusWeight(s), 0));
  let agreement;
  let verdict;
  let arbitration;
  const dirLine = schools.map((s) => `${s.name}${s.direction}\uFF08${s.score > 0 ? "+" : ""}${s.score}\uFF09`).join("\u3001");
  if (pos.length === 3 || neg.length === 3) {
    agreement = `\u4E09\u6D3E\u540C\u5411\uFF08${dirLine}\uFF09`;
    verdict = pos.length === 3 ? `\u4E09\u6D3E\u540C\u5411\u5229\u597D\uFF1A\u7ED3\u6784\u627F\u63A5\u5F97\u4F4F\u3001\u98DE\u5316\u6765\u8DEF\u987A\u3001\u56DB\u5316\u80FD\u91CF\u5409\uFF0C${themeOf(mainPalace)}\u53EF\u660E\u786E\u8FDB\u53D6\uFF0C\u65AD\u8BED\u53EF\u4E0B\u5F97\u80AF\u5B9A\u4E9B\u3002` : `\u4E09\u6D3E\u540C\u5411\u627F\u538B\uFF1A\u7ED3\u6784\u5F31\u3001\u98DE\u5316\u5FCC\u7684\u53BB\u5411\u76F4\u6307\u672C\u9898\u3001\u56DB\u5316\u53D8\u5316\u6027\u8D28\u504F\u5FCC\uFF0C${themeOf(mainPalace)}\u5148\u5B88\u540E\u653B\uFF0C\u65AD\u8BED\u5148\u8BB2\u5236\u7EA6\u518D\u7ED9\u51FA\u53E3\u3002`;
    arbitration = "\u4E09\u6D3E\u540C\u5411\u4E0D\u88C1\u51B3\u5BF9\u9519\uFF0C\u53EA\u5B9A\u5F3A\u5EA6\uFF1A\u7ED3\u6784\u5B9A\u4E0A\u9650\u3001\u98DE\u661F\u5B9A\u8DEF\u5F84\u3001\u56DB\u5316\u5B9A\u53D8\u5316\u6027\u8D28\u4E0E\u89E6\u53D1\u65F6\u70B9\uFF0C\u4E09\u8005\u540C\u6307\u4E00\u5904\u5373\u5E94\u671F\u4E0E\u4E3B\u8C03\u6240\u5728\u3002";
  } else if (pos.length === 2 && neg.length === 0 || neg.length === 2 && pos.length === 0) {
    const majority = pos.length === 2 ? pos : neg;
    const rest = schools.filter((x) => !majority.includes(x));
    agreement = `\u4E8C\u6D3E\u540C\u5411\xB7\u4E00\u6D3E\u4FDD\u7559\uFF08${dirLine}\uFF09`;
    verdict = pos.length === 2 ? `\u4EE5${majority.map((x) => `${x.name}${x.role}`).join("\u3001")}\u7684\u5229\u597D\u4E3A\u4E3B\u8C03\uFF0C${rest.map((x) => `${x.name}${x.direction}`).join("\u3001")}\u4E0D\u53CD\u5BF9\u3001\u53EA\u4F5C\u5F3A\u5EA6\u4FDD\u7559\uFF1A${themeOf(mainPalace)}\u6574\u4F53\u53EF\u4E3A\uFF0C\u65AD\u8BED\u660E\u786E\u4F46\u5E26\u4FDD\u7559\u3002` : `\u4EE5${majority.map((x) => `${x.name}${x.role}`).join("\u3001")}\u7684\u963B\u529B\u4E3A\u4E3B\u8C03\uFF0C${rest.map((x) => `${x.name}${x.direction}`).join("\u3001")}\u4E0D\u53CD\u5BF9\u3001\u53EA\u4F5C\u5F3A\u5EA6\u4FDD\u7559\uFF1A${themeOf(mainPalace)}\u6574\u4F53\u5B9C\u7F13\uFF0C\u5148\u89E3\u5236\u7EA6\u518D\u63A8\u8FDB\u3002`;
    arbitration = "\u88C1\u51B3\u89C4\u5219\uFF1A\u4E24\u6D3E\u540C\u5411\u4E14\u7B2C\u4E09\u6D3E\u4E0D\u53CD\u5BF9\uFF0C\u4E3B\u8C03\u6210\u7ACB\uFF1B\u4FDD\u7559\u6D3E\u51B3\u5B9A\u65AD\u8BED\u5F3A\u5EA6\u4E0E\u6CE8\u610F\u4E8B\u9879\uFF0C\u4E0D\u63A8\u7FFB\u4E3B\u8C03\u3002";
  } else if (pos.length === 2 || neg.length === 2) {
    const majority = pos.length === 2 ? pos : neg;
    const minority = schools.filter((x) => !majority.includes(x));
    agreement = `\u4E8C\u6BD4\u4E00\uFF08${dirLine}\uFF09`;
    verdict = `\u4EE5${majority.map((x) => `${x.name}${x.role}`).join("\u3001")}\u7684${pos.length === 2 ? "\u5229\u597D" : "\u963B\u529B"}\u4E3A\u4E3B\u8C03\uFF0C${minority.map((x) => `${x.name}${x.direction}`).join("\u3001")}\u4F5C\u6761\u4EF6\u53E5\uFF1A${net >= 0 ? "\u6574\u4F53\u53EF\u4E3A\u3001\u4F46\u987B\u907F\u5F00\u5C11\u6570\u6D3E\u6307\u51FA\u7684\u5751" : "\u6574\u4F53\u5B9C\u7F13\u3001\u5C11\u6570\u6D3E\u6307\u51FA\u7684\u8F6C\u673A\u662F\u51FA\u53E3"}\u3002`;
    arbitration = "\u88C1\u51B3\u89C4\u5219\uFF1A\u7ED3\u6784\uFF08\u4E09\u5408\uFF09\u51B3\u5B9A\u63A5\u4E0D\u63A5\u5F97\u4F4F\u3001\u98DE\u661F\u51B3\u5B9A\u4E8B\u60C5\u4ECE\u54EA\u6765\u5F80\u54EA\u53BB\u3001\u56DB\u5316\u51B3\u5B9A\u53D8\u5316\u6027\u8D28\u4E0E\u4F55\u65F6\u89E6\u53D1\uFF1B\u4E8C\u6BD4\u4E00\u65F6\u591A\u6570\u5B9A\u4E3B\u8C03\uFF0C\u5C11\u6570\u6D3E\u4E0D\u4E22\u5F03\u3001\u5199\u6210\u6761\u4EF6\u4E0E\u6CE8\u610F\u4E8B\u9879\u3002";
  } else if (neg.length === 0 && pos.length >= 1) {
    agreement = `\u504F\u5229\u597D\xB7\u65E0\u53CD\u5BF9\uFF08${dirLine}\uFF09`;
    verdict = `\u4E09\u6D3E\u65E0\u4E00\u53CD\u5BF9\u3001${pos.map((x) => x.name).join("\u3001")}\u660E\u786E\u5229\u597D\uFF0C\u5176\u4F59\u4EA4\u6218/\u4E2D\u6027\uFF1A${themeOf(mainPalace)}\u503E\u5411\u53EF\u4E3A\uFF0C\u4F46\u89E6\u53D1\u5F3A\u5EA6\u672A\u6EE1\uFF0C\u65AD\u8BED\u53EA\u8BF4\u503E\u5411\u3001\u7B49\u8FD0\u9650\u53E0\u52A0\u786E\u8BA4\u3002`;
    arbitration = "\u88C1\u51B3\u89C4\u5219\uFF1A\u65E0\u53CD\u5BF9\u4E0D\u7B49\u4E8E\u540C\u5411\u5F3A\u89E6\u53D1\uFF1B\u7ED3\u6784\u5B9A\u4E0A\u9650\u3001\u98DE\u661F\u5B9A\u8DEF\u5F84\u3001\u56DB\u5316\u5B9A\u53D8\u5316\u6027\u8D28\u4E0E\u89E6\u53D1\uFF0C\u89E6\u53D1\u672A\u6EE1\u65F6\u53EA\u8BF4\u503E\u5411\u3002";
  } else if (pos.length === 0 && neg.length >= 1) {
    agreement = `\u504F\u627F\u538B\xB7\u65E0\u8F6C\u673A\u6D3E\uFF08${dirLine}\uFF09`;
    verdict = `\u4E09\u6D3E\u65E0\u4E00\u5229\u597D\u3001${neg.map((x) => x.name).join("\u3001")}\u660E\u786E\u627F\u538B\uFF0C\u5176\u4F59\u4EA4\u6218/\u4E2D\u6027\uFF1A${themeOf(mainPalace)}\u503E\u5411\u5B9C\u7F13\uFF0C\u5148\u5B88\u6839\u57FA\uFF0C\u65AD\u8BED\u53EA\u8BF4\u503E\u5411\u4E0D\u5413\u4EBA\u3002`;
    arbitration = "\u88C1\u51B3\u89C4\u5219\uFF1A\u65E0\u5229\u597D\u6D3E\u65F6\u5148\u8BB2\u5236\u7EA6\u4E0E\u51FA\u53E3\uFF1B\u7ED3\u6784\u8865\u6839\u57FA\u3001\u98DE\u661F\u758F\u901A\u5FCC\u7684\u53BB\u5411\u3001\u56DB\u5316\u7B49\u7984\u7684\u53E0\u52A0\u671F\u3002";
  } else {
    agreement = `\u4E09\u6D3E\u5206\u6B67\uFF08${dirLine}\uFF09`;
    verdict = `\u4E09\u6D3E\u5206\u6B67\u4E0D\u786C\u51D1\u7ED3\u8BBA\uFF1A\u4E09\u5408\u8BF4\u7ED3\u6784${sanhe.direction}\u3001\u98DE\u661F\u8BF4\u56E0\u679C${feixing.direction}\u3001\u56DB\u5316\u8BF4\u80FD\u91CF${sihua.direction}\uFF0C${themeOf(mainPalace)}\u53EA\u8BF4\u503E\u5411\u2014\u2014${sanhe.score >= 0 ? "\u5E95\u5B50\u63A5\u5F97\u4F4F\uFF0C\u7B49\u56DB\u5316\u89E6\u53D1\u518D\u52A8" : "\u5E95\u5B50\u5148\u8865\uFF0C\u89E6\u53D1\u6765\u4E86\u4E5F\u522B\u786C\u63A5"}\uFF0C${feixing.score >= 0 ? "\u6765\u8DEF\u987A\u53EF\u987A\u52BF" : "\u5FCC\u7684\u53BB\u5411\u5148\u758F\u901A"}\u3002`;
    arbitration = "\u88C1\u51B3\u89C4\u5219\uFF1A\u5206\u6B67\u65F6\u7ED3\u6784\u5B9A\u4E0A\u9650\uFF08\u63A5\u4E0D\u63A5\u5F97\u4F4F\uFF09\u3001\u98DE\u661F\u5B9A\u8DEF\u5F84\uFF08\u4ECE\u54EA\u6765\u5230\u54EA\u91CC\uFF09\u3001\u56DB\u5316\u5B9A\u53D8\u5316\u6027\u8D28\u4E0E\u89E6\u53D1\uFF08\u4F55\u65F6\u663E\u5F62\uFF09\uFF1B\u4E09\u8005\u4E0D\u540C\u5411\u53EA\u8BF4\u503E\u5411\uFF0C\u65AD\u8BED\u4E0D\u4E0B\u6B7B\u65AD\uFF0C\u7F6E\u4FE1\u5EA6\u76F8\u5E94\u4E0B\u8C03\u3002";
  }
  if (focus !== "combined") {
    const focusName = schools.find((s) => s.key === focus)?.name ?? "";
    arbitration += `\u672C\u8F6E\u4EE5${focusName}\u4E3A\u4FA7\u91CD\uFF08\u6743\u91CD\xD71.5\uFF09\uFF0C\u53E6\u4E24\u6D3E\u4ECD\u540C\u770B\u4F5C\u6821\u9A8C\uFF0C\u4E0D\u5355\u6D3E\u5B9A\u65AD\u3002`;
  }
  const palaces = [.../* @__PURE__ */ new Set([
    ...linePalaces,
    ...chart.sihua.map((s) => s.palace),
    ...flyingMutagen(chart, mainPalace).map((f) => f.toPalace),
    ...chart.palaces.flatMap((palace) => flyingMutagen(chart, palace.name).filter((f) => f.toPalace === mainPalace && (f.mutagen === "\u7984" || f.mutagen === "\u5FCC")).map(() => palace.name))
  ])].filter(Boolean);
  const promptText = [
    `\u4E09\u6D3E\u7ED3\u5408\u5206\u6790\uFF08\u786E\u5B9A\u6027\u8BA1\u7B97\uFF1B\u53E3\u8BC0\uFF1A\u4E09\u5408\u770B\u7ED3\u6784\uFF0C\u661F\u66DC\u770B\u8868\u73B0\uFF0C\u56DB\u5316\u770B\u53D8\u5316\u6027\u8D28\uFF0C\u98DE\u661F\u770B\u53D8\u5316\u8DEF\u5F84\uFF0C\u9650\u5E74\u770B\u4EC0\u4E48\u65F6\u5019\u88AB\u89E6\u52A8\u3002\u4E3B\u95EE\u5BAB${mainPalace}\uFF0C\u4E09\u65B9\u56DB\u6B63\u4EE5\u5B83\u4E3A\u4E2D\u5FC3\uFF1A${linePalaces.join("\u3001")}\uFF1B\u4E0D\u5F97\u5957\u547D\u5BAB\u7EC4\u5408\u3001\u4E0D\u5F97\u53EA\u7528\u4E00\u6D3E\uFF09\uFF1A`,
    `[\u4E09\u5408\u770B\u7ED3\u6784\xB7\u661F\u66DC\u770B\u8868\u73B0] ${sanhe.verdict}\u4E8B\u5B9E\uFF1A${sanhe.facts.join("")}`,
    `[\u56DB\u5316\u770B\u53D8\u5316\u6027\u8D28] ${sihua.verdict}\u4E8B\u5B9E\uFF1A${sihua.facts.join("")}`,
    `[\u98DE\u661F\u770B\u53D8\u5316\u8DEF\u5F84] ${feixing.verdict}\u4E8B\u5B9E\uFF1A${feixing.facts.join("")}`,
    `[\u7EFC\u5408\u88C1\u51B3] ${agreement}\u3002${verdict}${arbitration}`,
    ...opts.layers?.length ? ["\u65F6\u95F4\u5C42\u7EA7\u94C1\u5F8B\uFF1A\u672C\u547D\u5B9A\u5E95\u5B50\u4E0E\u4E0A\u9650\uFF0C\u5927\u9650\u5B9A\u5341\u5E74\u6C14\u5019\uFF0C\u6D41\u5E74\u5B9A\u5F53\u5E74\u89E6\u53D1\uFF0C\u6D41\u6708/\u6D41\u65E5/\u6D41\u65F6\u53EA\u5B9A\u7A97\u53E3\u5F3A\u5F31\uFF1B\u4E0B\u5C42\u4FE1\u53F7\u518D\u5F3A\u4E5F\u53EA\u80FD\u653E\u5927\u6216\u89E6\u53D1\u4E0A\u5C42\u5DF2\u6709\u7684\u8C61\uFF0C\u4E0D\u80FD\u63A8\u7FFB\u672C\u547D\u7ED3\u6784\u4E0E\u5927\u9650\u57FA\u8C03\uFF0C\u66F4\u4E0D\u80FD\u62FF\u4E00\u5929\u4E00\u65F6\u65AD\u4E00\u751F\u3002"] : ["\u672C\u8F6E\u5148\u770B\u672C\u547D\u4E3B\u95EE\u5BAB\u4E0E\u56DB\u5BAB\u3001\u751F\u5E74\u56DB\u5316\u6027\u8D28\u548C\u98DE\u661F\u8DEF\u5F84\uFF1B\u8FD0\u9650\u5728\u4E0B\u4E00\u6B65\u53E0\u5927\u9650\u6D41\u5E74\uFF0C\u4E0D\u63D0\u524D\u62FF\u6D41\u5E74\u89E6\u53D1\u6539\u672C\u547D\u7ED3\u8BBA\u3002"],
    "\u6210\u6587\u8981\u6C42\uFF1Asummary \u5FC5\u987B\u4F53\u73B0\u7EFC\u5408\u88C1\u51B3\uFF08\u7ED3\u6784/\u53D8\u5316\u6027\u8D28/\u53D8\u5316\u8DEF\u5F84\u4E09\u8005\u5982\u4F55\u5408\u770B\u3001\u8C01\u4E3A\u4E3B\u8C01\u4E3A\u6761\u4EF6\uFF09\uFF0C\u8981\u70B9\u6309\u5B9E\u9645\u770B\u76D8\u987A\u5E8F\u7EC4\u7EC7\uFF1A\u5148\u4E3B\u95EE\u5BAB\u5BAB\u5185\u7EC4\u5408\u4E0E\u56DB\u5BAB\u7ED3\u6784\uFF0C\u518D\u751F\u5E74\u53CA\u8FD0\u9650\u56DB\u5316\u6027\u8D28\uFF0C\u518D\u98DE\u661F\u4ECE\u54EA\u6765\u5230\u54EA\u91CC\uFF0C\u6700\u540E\u9650\u5E74\u89E6\u53D1\uFF1B\u6761\u6570\u4ECD\u6309\u5B9E\u9645\u4FE1\u53F71-6\u6761\u589E\u51CF\uFF0C\u540C\u5411\u65F6\u53EF\u5408\u5E76\u3001\u5206\u6B67\u65F6\u5FC5\u987B\u5206\u5F00\u8BB2\u6E05\u8C01\u538B\u8C01\u3002\u4E0D\u5F97\u53EA\u8BB2\u4E09\u5408\u4F1A\u7167\u3001\u53EA\u8FFD\u98DE\u5316\u6216\u53EA\u8C08\u56DB\u5316\u843D\u70B9\uFF1B\u98DE\u5316\u8981\u70B9\u987B\u70B9\u540D\u300CX\u5BAB\u98DEY\u5316\u7984/\u5FCC\u5165Z\u5BAB\u300D\uFF0C\u5355\u6761\u98DE\u5316\u53EA\u80FD\u5199\u6210\u7EBF\u7D22\u6216\u6761\u4EF6\u3001\u4E0D\u5F97\u76F4\u63A5\u65AD\uFF1B\u56DB\u5316\u8981\u70B9\u987B\u70B9\u540D\u6765\u6E90\u5C42\u7EA7\u3001\u5316\u661F\u3001\u843D\u5BAB\u4E0E\u53E0\u52A0\uFF1B\u4E09\u5408\u8981\u70B9\u987B\u5148\u8BB2\u4E3B\u95EE\u5BAB\u5185\u7EC4\u5408\u3001\u518D\u8BB2\u4EE5\u4E3B\u95EE\u5BAB\u4E3A\u4E2D\u5FC3\u7684\u4E09\u65B9\u56DB\u6B63\uFF0C\u76D8\u9762\u6807\u6CE8\u636E\u6B64\u540C\u6B65\u3002"
  ].join("\n");
  return {
    mainPalace,
    linePalaces,
    focus,
    sanhe,
    feixing,
    sihua,
    agreement,
    verdict,
    arbitration,
    palaces,
    promptText
  };
}
export {
  MUTAGEN_SEQ,
  STEM_SIHUA,
  buildThreeSchools,
  flyingMutagen,
  starPalaceOf
};
