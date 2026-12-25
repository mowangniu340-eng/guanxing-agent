#!/usr/bin/env node
// MCP stdio server（JSON-RPC 2.0）：cast_chart/query_graph/explain_node/path_between/chart_subgraph
const { castChart } = require('../engine/cast');
const Q = require('../graph/query');
const TOOLS = [
  { name:'cast_chart', annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}, description:'确定性排盘：出生日期/时间/地点/性别 -> 结构化命盘JSON（不用LLM，不落库）',
    inputSchema:{type:'object',properties:{date:{type:'string',description:'YYYY-MM-DD'},time:{type:'string',description:'HH:mm'},
      gender:{type:'string',enum:['male','female']},city:{type:'string'},longitude:{type:'number'},atDate:{type:'string'}},required:['date','gender']} },
  { name:'query_graph', annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}, description:'自然语言查知识图谱，返回命中节点及邻居子图',
    inputSchema:{type:'object',properties:{question:{type:'string'}},required:['question']} },
  { name:'explain_node', annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}, description:'解释图谱节点（星曜/宫位/四化/格局）及其全部连接',
    inputSchema:{type:'object',properties:{name:{type:'string'}},required:['name']} },
  { name:'path_between', annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}, description:'查两个概念在图谱中的连接路径',
    inputSchema:{type:'object',properties:{a:{type:'string'},b:{type:'string'}},required:['a','b']} },
  { name:'chart_subgraph', annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}, description:'命盘实例子图：命中的节点与相关断语（传 cast_chart 的结果或出生信息）',
    inputSchema:{type:'object',properties:{chart:{type:'object'},date:{type:'string'},time:{type:'string'},
      gender:{type:'string'},city:{type:'string'},longitude:{type:'number'}}} },
];
function callTool(name, args={}) {
  switch(name){
    case 'cast_chart': return castChart(args);
    case 'query_graph': return Q.queryGraph(args.question||'');
    case 'explain_node': return Q.explainNode(args.name||'');
    case 'path_between': return Q.pathBetween(args.a||'', args.b||'');
    case 'chart_subgraph': return Q.chartSubgraph(args.chart || castChart(args));
    default: throw new Error('unknown tool '+name);
  }
}
let buf='';
if (require.main !== module) { module.exports={TOOLS,callTool}; return; }
process.stdout.on('error',()=>process.exit(0));
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk=>{ buf+=chunk; let i;
  while((i=buf.indexOf('\n'))>=0){ const line=buf.slice(0,i).trim(); buf=buf.slice(i+1);
    if(!line) continue; let msg; try{ msg=JSON.parse(line);}catch{ continue; }
    const reply=(result)=>{ if(msg.id!==undefined) process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,result})+'\n'); };
    try{
      if(msg.method==='initialize') reply({protocolVersion:'2024-11-05',capabilities:{tools:{}},
        serverInfo:{name:'guanxing-agent',version:'0.1.0'}});
      else if(msg.method==='tools/list') reply({tools:TOOLS});
      else if(msg.method==='tools/call'){ const r=callTool(msg.params.name,msg.params.arguments);
        reply({content:[{type:'text',text:JSON.stringify(r,null,1)}]}); }
      else if(msg.method==='ping') reply({});
      else if(msg.id!==undefined) process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,
        error:{code:-32601,message:'method not found'}})+'\n');
    }catch(e){ if(msg.id!==undefined) process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:msg.id,
      error:{code:-32000,message:String(e.message||e)}})+'\n'); }
  }});
module.exports={TOOLS,callTool};
