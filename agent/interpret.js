// 解读 Agent：模板化报告生成器（离线兜底）+ 可选 LLM（环境变量配置）
// 铁律：结论必须带命盘依据与图谱引用；图上没有就承认依据不足。
const { castChart } = require('../engine/cast');
const Q = require('../graph/query');
const CR = require('../graph/case-retrieval');
const THEME_PALACES = { '本命总览':['命宫','福德宫','迁移宫'], '事业财运':['官禄宫','财帛宫','田宅宫'],
  '感情婚姻':['夫妻宫','福德宫'], '健康':['疾厄宫'], '大限流年':['命宫','官禄宫','财帛宫'] };
const DISCLAIMER = '本报告为传统文化学习与娱乐参考，不构成医疗、投资、婚嫁等重大决策依据。';

function palaceLine(p){
  const stars=[...p.majorStars.map(s=>s.name+(s.brightness?`(${s.brightness})`:'')+(s.mutagen?`化${s.mutagen}`:'')),
               ...p.minorStars.map(s=>s.name)].join('、')||'无主星（借对宫论）';
  return `${p.name}（${p.stemBranch}）：${stars}`;
}
function templateReport(chart){
  const sub = Q.chartSubgraph(chart);
  const byName = Object.fromEntries(chart.palaces.map(p=>[p.name,p]));
  const L = [];
  L.push(`# 紫微斗数命理分析报告（MVP 模板版）`);
  L.push(`> ${DISCLAIMER}`);
  L.push(`\n**命盘基础**：公历 ${chart.solarDate}，农历 ${chart.lunarDate}，${chart.chineseDate}，${chart.trueSolar.hourName}（真太阳时校正 ${chart.trueSolar.offsetMinutes} 分钟），${chart.fiveElementsClass}，命宫在${chart.soulPalaceBranch}，身宫在${chart.bodyPalaceBranch}。`);
  if(chart.patterns.length) L.push(`**格局命中**：${chart.patterns.map(p=>`${p.name}（${p.desc}）`).join('；')}。`);
  if(chart.sihua.length) L.push(`**生年四化**：${chart.sihua.map(s=>`${s.star}${s.mutagen}入${s.palace}`).join('；')}。`);
  for(const [theme,palaces] of Object.entries(THEME_PALACES)){
    L.push(`\n## ${theme}`);
    for(const pn of palaces){ const p=byName[pn]; if(!p) continue;
      L.push(`- **命盘依据**：${palaceLine(p)}${p.decadal?`，大限 ${p.decadal.range.join('-')} 岁`:''}。`);
      for(const s of p.majorStars){ const ex=Q.explainNode(`${s.name}在${pn}`);
        if(ex.found) L.push(`  - **图谱引用**：${ex.node.desc}（来源：${ex.node.source}，${ex.node.license}）`); }
    }
    if(theme==='健康') L.push(`- **提示**：疾厄宫仅作体质倾向的传统参考，不能替代医学诊断；如有不适请就医。`);
    if(theme==='事业财运') L.push(`- **提示**：财运事业为传统视角解读，不构成投资建议。`);
    if(theme==='感情婚姻') L.push(`- **提示**：婚姻感情重在现实相处，命盘仅供参考。`);
  }
  if(chart.horoscope && !chart.horoscope.error)
    L.push(`\n**当前运限**（${chart.horoscope.atDate}）：大限 ${chart.horoscope.decadal?.stemBranch||'-'}，流年 ${chart.horoscope.yearly?.stemBranch||'-'}。`);
  L.push(`\n## 图谱断语依据（落宫 ${(sub.placements||[]).length} 条 + 断语 ${sub.duanyu.length} 条，查图后端 ${sub.backend||Q.backend()}）`);
  (sub.placements||[]).forEach(d=>L.push(`- ${d.text}（来源：${d.source}，${d.license}）`));
  sub.duanyu.forEach(d=>L.push(`- ${d.text}（来源：${d.source}，${d.license}）`));
  const retrieval = CR.retrieveSimilarCases(chart, { topK: 3 });
  L.push(`\n## 相似案例类比（局面检索，案例库 ${retrieval.total} 例）`);
  L.push(CR.formatCasesForPrompt(retrieval, { maxChars: 200 }));
  L.push(`\n> ${DISCLAIMER} 出生信息仅在内存处理，未落库。`);
  return L.join('\n');
}
async function llmReport(chart){
  const key=process.env.ZIWEI_LLM_API_KEY; if(!key) return null;
  const base=process.env.ZIWEI_LLM_BASE_URL||'https://api.openai.com/v1';
  const model=process.env.ZIWEI_LLM_MODEL||'gpt-4o-mini';
  const fs=require('fs'),path=require('path');
  const prompt=fs.readFileSync(path.join(__dirname,'prompt.md'),'utf8');
  const sub=Q.chartSubgraph(chart);
  const res=await fetch(base+'/chat/completions',{method:'POST',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
    body:JSON.stringify({model,messages:[{role:'system',content:prompt},
      {role:'user',content:'命盘JSON:\n'+JSON.stringify(chart)+'\n图谱子图:\n'+JSON.stringify(sub)+'\n'+CR.formatCasesForPrompt(CR.retrieveSimilarCases(chart,{topK:5}))}]})});
  if(!res.ok) throw new Error('LLM API '+res.status);
  const j=await res.json(); return j.choices[0].message.content;
}
async function interpret(input){
  const chart=castChart(input);
  const llm=await llmReport(chart).catch(e=>null);
  return { chart, report: llm || templateReport(chart), mode: llm?'llm':'template' };
}
module.exports={interpret,templateReport,DISCLAIMER,retrieveSimilarCases:CR.retrieveSimilarCases};
