// 本地冒烟：先 wrangler dev --local --port 8787，再 node scripts/smoke.mjs
const base = process.env.BASE || 'http://127.0.0.1:8787';
const post = async (p, b) => (await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json();
const health = await (await fetch(base + '/api/health')).json();
console.log('health', JSON.stringify(health));
const cast = await post('/api/cast', { date: '1985-07-04', time: '20:10', gender: 'male', city: '上海' });
console.log('cast', cast.chart.lunarDate, cast.chart.fiveElementsClass,
  cast.chart.palaces.find(p => p.name === '命宫').majorStars.map(s => s.name).join('+'),
  cast.chart.patterns.map(p => p.name).join(','));
const search = await (await fetch(base + '/api/graph/search?q=' + encodeURIComponent('机月同梁'))).json();
console.log('search 机月同梁', search.found, search.results?.[0]?.label, search.results?.length);
const an = await post('/api/analyze', { chart: cast.chart, question: '命盘分析' });
console.log('analyze mode', an.answer.mode, '| conclusion:', an.answer.conclusion);
console.log('evidence placements/duanyu/ancient/notes',
  an.answer.evidence.placements.length, an.answer.evidence.duanyu.length,
  an.answer.evidence.ancient.length, an.answer.evidence.classNotes.length);
if (!health.ok || !search.found || !an.answer.conclusion) process.exit(1);
console.log('SMOKE OK');
