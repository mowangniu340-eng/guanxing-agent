// Space 版前端接口适配层：POST /api/actions {action,args}
// 与 Muse Space 版同一套前端 + 同一套服务端逻辑（cast/graph/ai/phase4-9
// 由 Space server/src 同源转译），只换接口层：D1 图谱 + Workers AI + D1 账号表。
import { makeCtx } from './cf-ctx.js';
import { castChart, dailyFortune, fortuneTimeline } from './cast-space.js';
import {
  askReasoning, hemingReasoning, palaceReasoning, timingFacts, topicReasoning,
} from './graph-reasoning.js';
import { enhanceWithAi, safeEnhance, templateReasoning } from './ai-space.js';
import { detectTimingQuestion, scanTimingDual } from './timing.js';
import { analyzeYingqi, calibrateChart, compareSchools } from './phase4.js';
import { chooseDay, decisionSandbox, flyingStars, fortuneWarnings } from './phase5.js';
import {
  jiTrace, morningReport, oneMatter, relationshipTimeline, verifyDuanyu,
} from './phase6.js';
import {
  consultMasters, decadeHandover, patternAtlas, sihuaChain, timeLayers, yingqiMonthly,
} from './phase7.js';
import {
  annualReport, careerMap, familyTree, healthMap, nobleRadar, wealthCycle,
} from './phase8.js';
import {
  forkSimulator, mentorAsk, mentorLesson, mentorLibrary, moodDiaryDay, yearlyTheater,
} from './phase9.js';
import {
  USER_DATA_KINDS, addSavedChart, adminDeleteUser, adminListUsers,
  adminResetPassword, adminSetRole, adminSetStatus, adminTestEmail, bindEmail, changePassword,
  deleteOwnAccount, deleteSavedChart, ensureAuthSchema, getAuthConfig, getUserData,
  listSavedCharts, loginUser, logoutUser, oauthExchange, publicUser, registerUser,
  isValidAvatarPayload, requireUser, sendEmailCode, setAuthConfig, setUserData,
  updateProfile,
} from './auth.js';
import { adminAnalytics, adminUserJourney, trackAnalyticsEvents } from './analytics.js';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

const toChart = (input) => castChart({
  date: input.date, time: input.time || '12:00',
  gender: input.gender, city: input.city,
});
const birthOf = (args) => ({
  date: args.date, time: args.time || '12:00', gender: args.gender, city: args.city,
});

export async function handleActions(req, env) {
  const { action, args = {} } = await req.json();
  const ctx = makeCtx(env);
  const db = env.DB;
  // 预算口径与 Space actions.ts 一致：action 入口起算总闸（Space 52s，CF 工具卡 50s），
  // deadline 贯穿 ctx（图谱查询/citeNode 子预算）与 enhanceWithAi（成文/补查）；
  // safeEnhance 保证成文超时/失败时确定性结果照常出、模板回退而非整卡报错。
  const budget = (ms = 50000) => {
    const deadlineAt = Date.now() + ms;
    return { deadlineAt, bctx: makeCtx(env, { deadlineAt }) };
  };
  const enhanceWith = ({ deadlineAt, bctx }, chart, chartB, extra = {}) =>
    (reasoning, question) => safeEnhance(
      () => enhanceWithAi(bctx, { chart, chartB, question, reasoning,
        history: args.history, brain: args.brain, focus: args.schoolFocus,
        deadlineAt, ...extra }),
      reasoning);
  const tool = async (fn, chartB) => {
    const b = budget(50000);
    const chart = toChart(args);
    let captured = null;
    const baseEnhance = enhanceWith(b, chart, chartB);
    const enhance = (reasoning, question) => {
      captured = reasoning;
      return baseEnhance(reasoning, question);
    };
    let timer;
    try {
      // 55s 硬顶兜底：deadline 贯穿下正常应在 50s 内以模板/AI 结果返回；
      // 万一某段 await 不认 deadline 挂住，超时也用已捕获的确定性 reasoning
      // 模板回退（200），不拖到平台掐断成 503。
      const result = await Promise.race([
        fn(b.bctx, args, enhance),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            const e = new Error('工具预算超时');
            e.name = 'TimeoutError';
            reject(e);
          }, 55000);
        }),
      ]);
      return json(result);
    } catch (e) {
      if (captured && (e?.name === 'TimeoutError' || e?.name === 'AbortError')) {
        console.error('tool timeout fallback', action,
          String(e?.message || e).slice(0, 200));
        return json({ reasoning: templateReasoning(captured, undefined,
          'AI 成文超时，已回退模板拼装') });
      }
      throw e;
    } finally { clearTimeout(timer); }
  };

  switch (action) {
    case 'castChart':
      return json({ chart: toChart(args) });
    case 'fortuneTimeline':
      return json(fortuneTimeline(birthOf(args)));
    case 'dailyFortune':
      return json(dailyFortune(birthOf(args), args.atDate));
    case 'explainPalace': {
      const b = budget();
      const chart = toChart(args);
      const reasoning = await palaceReasoning(b.bctx, chart, args.palace);
      return json({ reasoning: await enhanceWith(b, chart)(
        reasoning, `讲讲我的${args.palace}，结合三方四正与四化综合分析`) });
    }
    case 'analyzeTopic': {
      const b = budget();
      const chart = args.year
        ? castChart({ ...birthOf(args), atDate: `${args.year}-06-15` })
        : toChart(args);
      const reasoning = await topicReasoning(b.bctx, chart, args.topic);
      const y = args.year;
      if (y) reasoning.focusYear = y;
      const questions = {
        overview: '帮我做一次命盘分析：命宫与三方四正、生年四化、格局综合看，给出整体判断',
        yearly: y ? `分析我${y}年的流年运势：${y}年流年四化叠加本命与所处大限综合看，只谈倾向不作确定性断言`
          : '分析一下我今年的流年运势：流年四化叠加本命与当前大限综合看',
        career: '看看我的事业和财运：官禄宫、财帛宫与四化落点综合分析（不作投资断言）',
        love: '看看我的感情婚姻：夫妻宫与福德宫综合分析（不作确定性断言）',
        health: '给我一些健康方面的提醒：疾厄宫只作体质倾向参考，不作医学判断',
        decadal: y ? `分析我${y}年所处这步大限的运势：大限宫位与大限四化叠加本命综合分析，只谈倾向不作确定性断言`
          : '我当前的大限运势如何：大限宫位与大限四化叠加本命综合分析',
        pattern: '解读一下我命盘的格局：命中格局与命宫三方四正、四化如何配合',
      };
      return json({ reasoning: await enhanceWith(b, chart)(
        reasoning, questions[args.topic] || questions.overview) });
    }
    case 'analyzeHeming': {
      const b = budget();
      const chartA = toChart(args.a), chartB = toChart(args.b);
      const reasoning = await hemingReasoning(b.bctx, chartA, chartB, args.focus);
      const timingTopic = args.question ? detectTimingQuestion(args.question) : null;
      if (timingTopic) {
        const scan = scanTimingDual(chartA, chartB, timingTopic, new Date().getFullYear(), 10);
        reasoning.timing = scan;
        reasoning.title = `${timingTopic.label}时机 · 双人未来10年扫描`;
        reasoning.facts.push(...timingFacts(scan));
        reasoning.steps.push(
          `时机扫描：双方以${timingTopic.palace}三方四正为靶逐年打分取平均排序，` +
          `优选 ${scan.bestYears.join("、")} 年，谨慎 ${scan.cautiousYears.join("、")} 年`);
        reasoning.conclusion +=
          `\n\n未来 10 年逐年扫描：优选窗口 ${scan.bestYears.join("、")} 年，` +
          `相对谨慎 ${scan.cautiousYears.join("、")} 年。${timingTopic.caution}`;
      }
      const questions = {
        overview: '帮我们做一次合盘分析：夫妻宫互照、福德宫、四化互入综合看相处倾向',
        love: '看看我们两人的感情契合：夫妻宫与福德宫互参，只谈倾向与经营建议',
        communication: '看看我们两人的沟通模式：命宫星性互动与夫妻宫互照',
        wealth: '看看我们两人的财运与生活配合：财帛宫、田宅宫与四化互入（不作投资断言）',
        yearly: '看看我们今年的相处运势：双方当前大限流年背景下合盘综合看，只谈倾向',
      };
      return json({ chartA, chartB, reasoning: await enhanceWith(b, chartA, chartB)(
        reasoning, args.question || questions[args.focus] || questions.overview) });
    }
    case 'askAgent': {
      // 提问永不 503：38s 硬预算，图谱/模型真取消，超时或异常一律 200 模板兜底。
      // 旧版 50s Promise.race 只放弃等待、后台模型续跑，平台在约 51s 掐断响应。
      const deadlineAt = Date.now() + 170000;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 170000);
      const askCtx = makeCtx(env, { signal: controller.signal, deadlineAt });
      const withDeadline = async (promise, label) => {
        let t;
        try {
          return await Promise.race([promise, new Promise((_, reject) => {
            t = setTimeout(() => { const e = new Error(label); e.name = 'TimeoutError'; reject(e); },
              Math.max(1, deadlineAt - Date.now()));
          })]);
        } finally { clearTimeout(t); }
      };
      const clip = (v, n) => String(v ?? '').slice(0, n);
      const slimValue = (v, depth = 0) => {
        if (typeof v === 'string') return clip(v, 220);
        if (Array.isArray(v)) return v.slice(0, 10).map((x) => slimValue(x, depth + 1));
        if (v && typeof v === 'object') {
          if (depth > 6) return {};
          return Object.fromEntries(Object.entries(v)
            .filter(([k]) => k !== 'promptText')
            .map(([k, x]) => [k, slimValue(x, depth + 1)]));
        }
        return v;
      };
      const slim = (r) => ({
        ...r,
        conclusion: clip(r.conclusion, 6000),
        facts: (r.facts || []).slice(0, 24).map((x) => clip(x, 500)),
        steps: (r.steps || []).slice(0, 24).map((x) => clip(x, 500)),
        citations: (r.citations || []).slice(0, 18).map((c) => ({ ...c, text: clip(c.text, 600) })),
        nodes: (r.nodes || []).slice(0, 24).map((n) => ({ ...n, desc: clip(n.desc, 400) })),
        connections: (r.connections || []).slice(0, 24).map((c) => ({ ...c, desc: clip(c.desc, 300) })),
        ancient: r.ancient ? { ...r.ancient, items: (r.ancient.items || []).slice(0, 8).map((c) => ({ ...c, text: clip(c.text, 500) })) } : r.ancient,
        classNotes: r.classNotes ? { ...r.classNotes, items: (r.classNotes.items || []).slice(0, 10).map((c) => ({ ...c, text: clip(c.text, 500) })) } : r.classNotes,
        plan: r.plan ? slimValue(r.plan) : r.plan,
        sections: (r.sections || []).slice(0, 6).map((x) => slimValue(x)),
        brain: r.brain ? slimValue(r.brain) : r.brain,
        timing: r.timing ? slimValue(r.timing) : r.timing,
      });
      const template = (reasoning, note) => json({ reasoning: slim({
        ...reasoning, mode: 'template', brain: null, aiNote: note,
        summary: reasoning.summary || '', summaryPlain: reasoning.summaryPlain || '',
        sections: reasoning.sections || [], cautions: reasoning.cautions || [],
        followUps: reasoning.followUps || [],
      }) });
      let chart = null;
      try { chart = args.date && args.gender ? toChart(args) : null; } catch { chart = null; }
      const fallbackReasoning = () => {
        const ming = chart?.palaces?.find((x) => x.name === '命宫');
        const facts = ming ? [`本盘事实：命宫（${ming.stemBranch}）主星 ${ming.majorStars.map((x) => x.name).join('、') || '无主星'}。`] : [];
        return { found: !!chart, title: '追问回答', facts,
          steps: ['本轮查询或成文超时，已回退模板'],
          conclusion: chart
            ? `这一轮图谱或 AI 成文超时，先按命盘事实回退：${facts[0] || ''}请稍后再问一次，或换个更具体的问题。`
            : '这一轮图谱依据没取到，先不硬答。请稍后再问一次，或换个问法。',
          citations: [], nodes: [], connections: [], path: [],
          ancient: { total: 0, items: [] }, classNotes: { total: 0, items: [] } };
      };
      const runAsk = async (emit) => {
        let reasoning;
        try {
          reasoning = await withDeadline(
            askReasoning(askCtx, String(args.question || ''), chart, args.today, (args.history ?? []).map((x) => x.text)),
            '图谱查询超时');
        } catch (e) {
          console.error('askAgent reasoning fallback', String(e?.message || e).slice(0, 200));
          return { reasoning: slim({ ...fallbackReasoning(), mode: 'template', brain: null,
            aiNote: '图谱查询暂时失败或超时，本轮未调用 AI 编造。', summary: '', summaryPlain: '',
            sections: [], cautions: [], followUps: [] }) };
        }
        // 不再发 skeleton 骨架事件：等待期只靠 ping 保活，成文完成直接出完整解读
        let enhanced = null, lastErr = null;
        for (let attempt = 0; attempt < 2 && !enhanced; attempt++) {
          try {
            const r = await withDeadline(
              enhanceWithAi(askCtx, { chart, question: args.question, reasoning,
                history: args.history, brain: args.brain, signal: controller.signal, deadlineAt }),
              'AI 成文超时');
            if (r?.mode === 'ai') enhanced = r;
            else lastErr = new Error(r?.aiNote || 'AI 未返回 ai 模式');
          } catch (e) { lastErr = e; }
          if (!enhanced && deadlineAt - Date.now() < 25000) break;
        }
        if (enhanced) return { reasoning: slim(enhanced) };
        console.error('askAgent enhance fallback', String(lastErr?.message || lastErr).slice(0, 200));
        return { reasoning: slim({ ...reasoning, mode: 'template', brain: null,
          aiNote: String(lastErr?.message || 'AI 成文超时或失败，本轮已自动回退图谱模板回答，依据仍可展开核对。'),
          summary: reasoning.summary || '', summaryPlain: reasoning.summaryPlain || '',
          sections: reasoning.sections || [], cautions: reasoning.cautions || [], followUps: reasoning.followUps || [],
          steps: [...(reasoning.steps || []), 'AI 成文超时或失败，已回退模板拼装'] }) };
      };
      try {
        if (args.stream) {
          const enc = new TextEncoder();
          const stream = new ReadableStream({
            async start(ctrl) {
              const emit = (obj) => { try { ctrl.enqueue(enc.encode(JSON.stringify(obj) + '\n')); } catch {} };
              emit({ type: 'ping' });
              const beat = setInterval(() => emit({ type: 'ping' }), 5000);
              try { emit({ type: 'final', ...(await runAsk(emit)) }); }
              catch (e) { emit({ type: 'final', reasoning: slim({ ...fallbackReasoning(), mode: 'template', brain: null, aiNote: '本轮暂时失败，已回退模板回答。', summary: '', summaryPlain: '', sections: [], cautions: [], followUps: [] }) }); }
              finally { clearInterval(beat); clearTimeout(timer); try { ctrl.close(); } catch {} }
            },
          });
          return new Response(stream, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } });
        }
        return json(await runAsk(null));
      } catch (e) {
        console.error('askAgent outer fallback', String(e?.message || e).slice(0, 200));
        return template(fallbackReasoning(), '本轮暂时失败，已回退模板回答。');
      } finally {
        clearTimeout(timer);
      }
    }
    // 四期
    case 'calibrateChart': return json(await calibrateChart(budget().bctx, args));
    case 'analyzeYingqi': return tool(analyzeYingqi);
    case 'compareSchools': return json(await compareSchools(budget().bctx, args));
    // 五期
    case 'flyingStars': args.palace ??= '命宫'; return tool(flyingStars);
    case 'decisionSandbox': args.windowYears ??= 3; return tool(decisionSandbox);
    case 'chooseDay': return tool(chooseDay);
    case 'fortuneWarnings': return tool(fortuneWarnings);
    // 六期
    case 'jiTrace': return tool(jiTrace);
    case 'oneMatter': args.horizonYears ??= 3; return tool(oneMatter);
    case 'verifyDuanyu': return tool(verifyDuanyu);
    case 'relationshipTimeline': {
      const b = budget();
      const chartA = toChart(args.a), chartB = toChart(args.b);
      return json(await relationshipTimeline(b.bctx, args, enhanceWith(b, chartA, chartB)));
    }
    case 'morningReport': return tool(morningReport);
    // 七期
    case 'consultMasters': return json(await consultMasters(budget().bctx, args));
    case 'patternAtlas': return tool(patternAtlas);
    case 'sihuaChain': {
      // 因果链较短成文预算（45s 含图谱引用）：超时回退模板，不拖到平台掐断整卡报错
      const chainDeadlineAt = Date.now() + 45000;
      const chainCtx = makeCtx(env, { deadlineAt: chainDeadlineAt });
      const chart = toChart(args);
      const chainEnhance = (reasoning, question) => safeEnhance(
        () => enhanceWithAi(chainCtx, {
          chart, question, reasoning, history: args.history, brain: args.brain,
          focus: args.schoolFocus, deadlineAt: chainDeadlineAt }),
        reasoning);
      return json(await sihuaChain(chainCtx, args, chainEnhance));
    }
    case 'yingqiMonthly': return tool(yingqiMonthly);
    case 'timeLayers': {
      const b = budget();
      const chart = toChart(args);
      return json(await timeLayers(b.bctx, args, args,
        enhanceWith(b, chart, undefined, { brain: undefined, focus: undefined }),
        args.interpret ?? true));
    }
    case 'decadeHandover': return tool(decadeHandover);
    // 八期
    case 'careerMap': return tool(careerMap);
    case 'wealthCycle': return tool(wealthCycle);
    case 'healthMap': return tool(healthMap);
    case 'familyTree': return tool(familyTree);
    case 'nobleRadar': return tool(nobleRadar);
    case 'annualReport': return tool(annualReport);
    // 九期
    case 'mentorLibrary':
      return json(await mentorLibrary(ctx));
    case 'mentorLesson':
      return json(await mentorLesson(ctx, birthOf(args), args.lessonId || 'l1'));
    case 'mentorAsk':
      return json(await mentorAsk(budget().bctx, birthOf(args), args.question, {
        lessonId: args.lessonId, caseTitle: args.caseTitle,
        caseDesc: args.caseDesc, caseFocus: args.caseFocus,
      }, args.history ?? []));
    case 'moodDiaryDay':
      return json(await moodDiaryDay(ctx, birthOf(args), args.diaryDate));
    case 'forkSimulator': {
      const b = budget();
      const chart = toChart(args);
      return json(await forkSimulator(b.bctx, birthOf(args), { domainA: 'career', domainB: 'overall', horizonYears: 10, ...args },
        enhanceWith(b, chart, undefined, { brain: undefined, focus: undefined })));
    }
    case 'yearlyTheater': {
      const b = budget();
      const chart = toChart(args);
      return json(await yearlyTheater(b.bctx, birthOf(args),
        args.startYear ?? new Date().getFullYear(), args.spanYears ?? 10,
        enhanceWith(b, chart, undefined, { brain: undefined, focus: undefined })));
    }
    // 账号：登录界面 + 用户单独管理
    case 'authRegister': {
      // 开关开且发信已配置时 args.emailCode 必填验码；默认关、不验码不锁死
      const r = await registerUser(db, env, args);
      return json(r.ok ? { ok: true, error: '', token: r.token, user: r.user }
        : { ok: false, error: r.error, token: '', user: null });
    }
    case 'authLogin': {
      const r = await loginUser(db, args.username, args.password);
      return json(r.ok ? { ok: true, error: '', token: r.token, user: r.user }
        : { ok: false, error: r.error, token: '', user: null });
    }
    case 'authProviders': {
      const c = await getAuthConfig(db, env);
      return json({
        githubEnabled: !!c.githubClientId && c.githubSecretConfigured,
        googleEnabled: !!c.googleClientId && c.googleSecretConfigured,
        // emailCodeEnabled=true 表示开关开且发信已配置、注册/绑邮箱须验码（默认关）
        ...c,
      });
    }
    case 'authSendEmailCode': {
      // purpose=register 无需登录；purpose=bind 须带登录 token，码绑定该账号。
      // 开关关/未配置发信密钥时明确返回 configured=false，注册/绑定可直接进行。
      const purpose = args.purpose === 'bind' ? 'bind' : 'register';
      const user = purpose === 'bind' ? await requireUser(db, args.token) : null;
      if (purpose === 'bind' && !user)
        return json({ ok: false, error: '登录已失效，请重新登录后再绑定邮箱。',
          configured: true, retryAfterSeconds: 0, expiresInSeconds: 600 });
      const ip = req.headers.get('cf-connecting-ip')
        || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
      return json(await sendEmailCode(db, env, {
        email: String(args.email || ''), purpose, user, ip,
      }));
    }
    case 'authOAuthExchange': {
      const r = await oauthExchange(db, env, {
        provider: args.provider, code: args.code,
        codeVerifier: args.codeVerifier, redirectUri: args.redirectUri,
        nonce: args.nonce ?? '', linkToken: args.linkToken ?? '',
      });
      return json(r.status === 'ok'
        ? { status: 'ok', error: '', token: r.token, created: r.created, user: r.user }
        : { status: r.status, error: r.error, token: '', created: false, user: null });
    }
    case 'authMe': {
      const user = await requireUser(db, args.token);
      return json({ user: user ? await publicUser(db, user) : null });
    }
    case 'authLogout':
      await logoutUser(db, args.token);
      return json({ ok: true });
    case 'authUpdateProfile': {
      const user = await requireUser(db, args.token);
      if (!user) return json({ ok: false, error: '登录已失效，请重新登录。', user: null });
      return json({ ok: true, error: '', user: await updateProfile(db, user, args.displayName) });
    }
    case 'authBindEmail': {
      const user = await requireUser(db, args.token);
      if (!user) return json({ ok: false, error: '登录已失效，请重新登录。', user: null });
      return json(await bindEmail(
        db, env, user, args.email, args.password ?? '', args.emailCode ?? ''));
    }
    case 'authChangePassword': {
      const user = await requireUser(db, args.token);
      if (!user) return json({ ok: false, error: '登录已失效，请重新登录。' });
      return json(await changePassword(db, user, args.currentPassword, args.newPassword));
    }
    case 'authDeleteAccount': {
      const user = await requireUser(db, args.token);
      if (!user) return json({ ok: false, error: '登录已失效，请重新登录。' });
      return json(await deleteOwnAccount(db, user, args.password));
    }
    case 'userDataGet': {
      const user = await requireUser(db, args.token);
      if (!user) return json({ ok: false, items: [] });
      return json({ ok: true, items: await getUserData(db, user.id) });
    }
    case 'userDataSet': {
      const user = await requireUser(db, args.token);
      if (!user || !USER_DATA_KINDS.includes(args.kind)) return json({ ok: false });
      if (args.kind === "avatar" && !isValidAvatarPayload(String(args.payload ?? "")))
        return json({ ok: false });
      await setUserData(db, user.id, args.kind, String(args.payload ?? '').slice(0, 400_000));
      return json({ ok: true });
    }
    case 'savedChartsList': {
      const user = await requireUser(db, args.token);
      if (!user) return json({ ok: false, charts: [] });
      return json({ ok: true, charts: await listSavedCharts(db, user.id) });
    }
    case 'savedChartsAdd': {
      const user = await requireUser(db, args.token);
      if (!user) return json({ ok: false, error: '登录已失效，请重新登录。', chart: null });
      return json(await addSavedChart(db, user.id, args));
    }
    case 'savedChartsDelete': {
      const user = await requireUser(db, args.token);
      if (!user) return json({ ok: false });
      await deleteSavedChart(db, user.id, args.chartId);
      return json({ ok: true });
    }
    case 'adminListUsers': {
      const user = await requireUser(db, args.token);
      if (!user || user.role !== 'admin')
        return json({ ok: false, error: '只有管理员能管理用户。', users: [] });
      return json({ ok: true, error: '', users: await adminListUsers(db) });
    }
    case 'adminSetUserStatus': {
      const user = await requireUser(db, args.token);
      if (!user || user.role !== 'admin') return json({ ok: false, error: '只有管理员能管理用户。' });
      return json(await adminSetStatus(db, user, args.targetId, args.status));
    }
    case 'adminSetUserRole': {
      const user = await requireUser(db, args.token);
      if (!user || user.role !== 'admin') return json({ ok: false, error: '只有管理员能管理用户。' });
      return json(await adminSetRole(db, user, args.targetId, args.role));
    }
    case 'adminResetUserPassword': {
      const user = await requireUser(db, args.token);
      if (!user || user.role !== 'admin')
        return json({ ok: false, error: '只有管理员能管理用户。', tempPassword: '' });
      return json(await adminResetPassword(db, args.targetId));
    }
    case 'adminDeleteUser': {
      const user = await requireUser(db, args.token);
      if (!user || user.role !== 'admin') return json({ ok: false, error: '只有管理员能管理用户。' });
      return json(await adminDeleteUser(db, user, args.targetId));
    }
    case 'adminGetAuthConfig': {
      const user = await requireUser(db, args.token);
      if (!user || user.role !== 'admin')
        return json({ ok: false, error: '只有管理员能配置第三方登录。',
          githubClientId: '', googleClientId: '',
          githubSecretConfigured: false, googleSecretConfigured: false,
          emailFrom: '', resendConfigured: false, brevoConfigured: false,
          emailCodeRequired: false,
          emailCodeEnabled: false });
      return json({ ok: true, error: '', ...(await getAuthConfig(db, env)) });
    }
    case 'adminSetAuthConfig': {
      const user = await requireUser(db, args.token);
      if (!user || user.role !== 'admin')
        return json({ ok: false, error: '只有管理员能配置第三方登录。',
          githubSecretConfigured: false, googleSecretConfigured: false,
          emailFrom: '', resendConfigured: false, brevoConfigured: false,
          emailCodeRequired: false,
          emailCodeEnabled: false });
      const r = await setAuthConfig(db, env, args);
      return json({ ok: r.ok, error: r.error,
        githubSecretConfigured: r.config.githubSecretConfigured,
        googleSecretConfigured: r.config.googleSecretConfigured,
        emailFrom: r.config.emailFrom,
        resendConfigured: r.config.resendConfigured,
        brevoConfigured: r.config.brevoConfigured,
        emailCodeRequired: r.config.emailCodeRequired,
        emailCodeEnabled: r.config.emailCodeEnabled });
    }
    case 'analyticsTrack': {
      // 运营埋点：登录 token 有则记 user_id，无/失效按游客匿名聚合；
      // 服务端白名单校验 + UUID 防重，失败不影响主流程（前端静默）。
      let user = null;
      try { user = args.token ? await requireUser(db, args.token) : null; }
      catch { user = null; }
      const r = await trackAnalyticsEvents(db, user, args);
      const { status, ...body } = r;
      return json(body, status);
    }
    case 'adminAnalytics': {
      // 运营观测仅管理员：普通用户与未登录明确 403，不泄露聚合数据。
      const user = await requireUser(db, args.token);
      if (!user || user.role !== 'admin')
        return json({ ok: false, error: '只有管理员能查看运营观测。' }, 403);
      return json(await adminAnalytics(db));
    }
    case 'adminUserJourney': {
      // 单用户旅程仅管理员：普通用户与未登录明确 403。
      const user = await requireUser(db, args.token);
      if (!user || user.role !== 'admin')
        return json({ ok: false, error: '只有管理员能查看用户旅程。', user: null, events: [] }, 403);
      return json(await adminUserJourney(db, args.targetId));
    }
    case 'adminTestEmail': {
      const user = await requireUser(db, args.token);
      if (!user || user.role !== 'admin') return json({ ok: false, error: '只有管理员能测试发信。' });
      return json(await adminTestEmail(db, env, user, args.to));
    }
    default:
      return json({ ok: false, error: `unknown action ${action}` }, 400);
  }
}
