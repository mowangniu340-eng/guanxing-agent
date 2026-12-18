// 预测账本：大脑第四步「验证闭环」
// 记录可验证断语 + 置信度 + 溯源（方法论/规则版本、案例 id、图谱引用），
// 到期回访后按置信度分档统计命中率，错因归因回写判断框架。
// 铁律：本地 JSON 存储，绝不记录出生信息（日期/时间/性别/城市等字段一律剥离）。
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const LEDGER_VERSION = 1;
const DEFAULT_PATH = process.env.ZIWEI_LEDGER_PATH || path.join(__dirname, 'ledger.json');

const CONFIDENCE = { high: '高', medium: '中', low: '低' };
const CONFIDENCE_ALIAS = { '高': 'high', '中': 'medium', '低': 'low', high: 'high', medium: 'medium', low: 'low' };
// 回访结果：hit 应验 / partial 部分应验 / miss 未应验
const OUTCOMES = ['hit', 'partial', 'miss'];
// 错因归因（方法论 3.4）：权重裁错 / 取象选错 / 应期没收束 / 时辰有误 / 其他
const ATTRIBUTIONS = ['weight', 'imagery', 'timing', 'hour', 'other'];
const ATTRIBUTION_LABEL = { weight: '权重裁错', imagery: '取象选错', timing: '应期没收束', hour: '时辰有误', other: '其他' };
// 用户反馈分级（方法论 3.5）：事实 / 感受 / 行为
const FEEDBACK_GRADES = ['fact', 'feeling', 'behavior'];

// 出生信息字段黑名单：任何层级出现都剥离，账本不落出生信息
const BIRTH_KEYS = new Set(['birth', 'birthdate', 'birth_date', 'birthday', 'date', 'time',
  'birthtime', 'birth_time', 'gender', 'sex', 'city', 'birthplace', 'birth_place',
  'longitude', 'latitude', 'lunar', 'lunardate', 'solardate', 'chinesedate',
  '出生日期', '出生时间', '性别', '出生城市', '生日', '时辰']);

function stripBirthInfo(value) {
  if (Array.isArray(value)) return value.map(stripBirthInfo);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (BIRTH_KEYS.has(k.toLowerCase())) continue;
      out[k] = stripBirthInfo(v);
    }
    return out;
  }
  return value;
}

function normalizeConfidence(c) {
  const key = CONFIDENCE_ALIAS[String(c || '').trim().toLowerCase()] || CONFIDENCE_ALIAS[String(c || '').trim()];
  if (!key) throw new Error('置信度必须是 高/中/低（high/medium/low），收到: ' + c);
  return key;
}

function toISODate(v, field) {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new Error(field + ' 不是有效日期: ' + v);
  return d.toISOString();
}

function createLedger(options = {}) {
  const filePath = options.filePath || DEFAULT_PATH;
  let data = { version: LEDGER_VERSION, predictions: [] };
  if (fs.existsSync(filePath)) {
    const raw = fs.readFileSync(filePath, 'utf8').trim();
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.predictions)) throw new Error('账本文件格式损坏: ' + filePath);
      data = { version: parsed.version || LEDGER_VERSION, predictions: parsed.predictions };
    }
  }

  function save() {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = filePath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 1) + '\n', 'utf8');
    fs.renameSync(tmp, filePath); // 原子写，避免半截文件
  }

  // 记录一条可验证断语。input: { statement, confidence, eventType?, window?: {start,end},
  //   reviewAt?, provenance?: { methodologyVersion/ruleVersion, caseIds, graphRefs, chartBasis },
  //   topic?, school? } —— 出生信息字段会被剥离。
  function addPrediction(input = {}, now = new Date()) {
    const clean = stripBirthInfo(input);
    const statement = String(clean.statement || clean.断语 || '').trim();
    if (!statement) throw new Error('断语 statement 不能为空');
    const confidence = normalizeConfidence(clean.confidence);
    const window = clean.window ? {
      start: toISODate(clean.window.start, 'window.start'),
      end: toISODate(clean.window.end, 'window.end'),
    } : null;
    if (window && window.start && window.end && window.start > window.end)
      throw new Error('应期窗口 start 不能晚于 end');
    const reviewAt = toISODate(clean.reviewAt, 'reviewAt') || (window && window.end) || null;
    if (!reviewAt) throw new Error('必须给到期回访时间 reviewAt 或应期窗口 window.end，否则无法验证');
    const prov = clean.provenance || {};
    const entry = {
      id: clean.id || 'pred-' + crypto.randomUUID().slice(0, 8),
      statement,
      eventType: clean.eventType || clean.topic || null,
      school: clean.school || null, // 飞星/三合/四化口径（如有）
      confidence,
      window,
      reviewAt,
      provenance: {
        methodologyVersion: prov.methodologyVersion || prov.ruleVersion || null,
        caseIds: Array.isArray(prov.caseIds) ? prov.caseIds.map(String) : [],
        graphRefs: Array.isArray(prov.graphRefs) ? prov.graphRefs.map(String) : [],
        chartBasis: prov.chartBasis || null, // 宫位+星曜+四化等命盘依据（不含出生信息）
      },
      status: 'pending', // pending 待回访 / reviewed 已回访
      createdAt: new Date(now).toISOString(),
      review: null,
    };
    if (data.predictions.some(p => p.id === entry.id)) throw new Error('断语 id 重复: ' + entry.id);
    data.predictions.push(entry);
    save();
    return entry;
  }

  function get(id) { return data.predictions.find(p => p.id === id) || null; }

  function list(filter = {}) {
    return data.predictions.filter(p =>
      (!filter.status || p.status === filter.status) &&
      (!filter.confidence || p.confidence === normalizeConfidence(filter.confidence)) &&
      (!filter.eventType || p.eventType === filter.eventType));
  }

  // 到期未回访清单（回访提醒的依据）
  function dueForReview(now = new Date()) {
    const t = new Date(now).toISOString();
    return data.predictions.filter(p => p.status === 'pending' && p.reviewAt <= t)
      .sort((a, b) => a.reviewAt.localeCompare(b.reviewAt));
  }

  // 到期回访：outcome hit/partial/miss；未应验或部分应验建议带 attribution 归因；
  // feedbackGrade 标用户反馈分级（fact 事实 / feeling 感受 / behavior 行为）。
  function recordReview(id, review = {}, now = new Date()) {
    const entry = get(id);
    if (!entry) throw new Error('账本中没有断语: ' + id);
    if (entry.status === 'reviewed') throw new Error('断语已回访，不能重复记录: ' + id);
    if (!OUTCOMES.includes(review.outcome))
      throw new Error('回访结果 outcome 必须是 hit/partial/miss，收到: ' + review.outcome);
    if (review.attribution && !ATTRIBUTIONS.includes(review.attribution))
      throw new Error('归因 attribution 必须是 ' + ATTRIBUTIONS.join('/') + '，收到: ' + review.attribution);
    if (review.feedbackGrade && !FEEDBACK_GRADES.includes(review.feedbackGrade))
      throw new Error('反馈分级 feedbackGrade 必须是 ' + FEEDBACK_GRADES.join('/') + '，收到: ' + review.feedbackGrade);
    entry.status = 'reviewed';
    entry.review = {
      outcome: review.outcome,
      attribution: review.outcome === 'hit' ? null : (review.attribution || 'other'),
      feedbackGrade: review.feedbackGrade || null,
      note: review.note ? String(review.note) : null,
      reviewedAt: new Date(now).toISOString(),
    };
    save();
    return entry;
  }

  // 按置信度分档命中率：strict 只算 hit，weighted 把 partial 算 0.5。
  // 校准检查：高置信命中率应显著高于低置信，否则置信度标定失效。
  function stats(now = new Date()) {
    const byConfidence = {};
    for (const key of Object.keys(CONFIDENCE)) {
      const rows = data.predictions.filter(p => p.confidence === key);
      const reviewed = rows.filter(p => p.status === 'reviewed');
      const hits = reviewed.filter(p => p.review.outcome === 'hit').length;
      const partials = reviewed.filter(p => p.review.outcome === 'partial').length;
      const misses = reviewed.filter(p => p.review.outcome === 'miss').length;
      byConfidence[key] = {
        label: CONFIDENCE[key], total: rows.length, reviewed: reviewed.length,
        pending: rows.length - reviewed.length, hits, partials, misses,
        strictHitRate: reviewed.length ? hits / reviewed.length : null,
        weightedHitRate: reviewed.length ? (hits + partials * 0.5) / reviewed.length : null,
      };
    }
    const byAttribution = {};
    for (const p of data.predictions)
      if (p.review && p.review.attribution)
        byAttribution[p.review.attribution] = (byAttribution[p.review.attribution] || 0) + 1;
    const high = byConfidence.high.weightedHitRate, low = byConfidence.low.weightedHitRate;
    return {
      total: data.predictions.length,
      pending: data.predictions.filter(p => p.status === 'pending').length,
      due: dueForReview(now).length,
      reviewed: data.predictions.filter(p => p.status === 'reviewed').length,
      byConfidence, byAttribution,
      calibration: {
        highVsLow: (high === null || low === null) ? null : high - low,
        calibrated: (high === null || low === null) ? null : high > low,
        note: '高置信命中率应显著高于低置信，否则置信度标定失效，需修正标定依据',
      },
    };
  }

  return { filePath, addPrediction, get, list, dueForReview, recordReview, stats };
}

module.exports = { createLedger, CONFIDENCE, OUTCOMES, ATTRIBUTIONS, ATTRIBUTION_LABEL, FEEDBACK_GRADES, stripBirthInfo };
