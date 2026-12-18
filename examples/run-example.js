// 验收示例：1985-07-04 20:10 上海 男性（上游 README 示例）
const fs=require('fs'),path=require('path');
const {interpret}=require('../agent/interpret');
const Q=require('../graph/query');
(async()=>{
  const {chart,report,mode}=await interpret({date:'1985-07-04',time:'20:10',gender:'male',city:'上海',atDate:'2026-12-18'});
  const sub=Q.chartSubgraph(chart);
  fs.writeFileSync(path.join(__dirname,'sample-chart.json'),JSON.stringify(chart,null,1));
  fs.writeFileSync(path.join(__dirname,'sample-report.md'),report);
  fs.writeFileSync(path.join(__dirname,'sample-subgraph.json'),JSON.stringify(sub,null,1));
  console.log('mode:',mode,'| 农历:',chart.lunarDate,chart.trueSolar.hourName,
    '| 命宫:',chart.palaces.find(p=>p.name==='命宫').majorStars.map(s=>s.name).join(','),
    '| 格局:',chart.patterns.map(p=>p.name).join(',')||'无',
    '| 子图节点:',sub.nodes.length,'落宫断语:',(sub.placements||[]).length,
    '断语:',sub.duanyu.length,'| 查图后端:',sub.backend);
  console.log(report.slice(0,600));
})();
