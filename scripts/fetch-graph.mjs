// 图谱数据唯一数据源：ziwei-xingtu-mcp 仓库（完整图谱 28,758 节点 / 35,242 边）。
// 本仓库不再保存图谱数据文件；本地运行与 Cloudflare 部署时从 MCP 仓拉取生成：
//   node scripts/fetch-graph.mjs --full     -> graph/graph.json（完整图谱，本地查询/测试）
//   node scripts/fetch-graph.mjs --visible  -> cloudflare/graph-service/public/graph.json.gz
//                                              （剔除 commercial=false 引用层后的列式瘦身资产，线上图谱 Worker 用）
// 可用环境变量覆盖来源：ZIWEI_GRAPH_SOURCE_URL（默认 MCP 仓 main 的 raw 地址）、
// ZIWEI_GRAPH_B64_PATH（本地 base64 文件，离线/测试用，优先于 URL）。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_URL = 'https://raw.githubusercontent.com/mowangniu340-eng/ziwei-xingtu-mcp/main/data/graph.json.gz.base64';
const mode = process.argv.includes('--visible') ? 'visible' : 'full';

async function loadFullGraph() {
  let b64;
  if (process.env.ZIWEI_GRAPH_B64_PATH) {
    b64 = fs.readFileSync(process.env.ZIWEI_GRAPH_B64_PATH, 'utf8');
  } else {
    const url = process.env.ZIWEI_GRAPH_SOURCE_URL || DEFAULT_URL;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`拉取 MCP 图谱数据失败 ${res.status}: ${url}`);
    b64 = await res.text();
  }
  const graph = JSON.parse(zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8'));
  if (!Array.isArray(graph.nodes) || !Array.isArray(graph.edges) || !graph.nodes.length) {
    throw new Error('MCP 图谱数据格式异常：nodes/edges 缺失');
  }
  const metaNodes = graph.meta?.nodeCount ?? graph.meta?.nodes;
  const metaEdges = graph.meta?.edgeCount ?? graph.meta?.edges;
  if (metaNodes != null && metaNodes !== graph.nodes.length) throw new Error(`图谱节点数与 meta 不符: ${graph.nodes.length} != ${metaNodes}`);
  if (metaEdges != null && metaEdges !== graph.edges.length) throw new Error(`图谱边数与 meta 不符: ${graph.edges.length} != ${metaEdges}`);
  return graph;
}

const graph = await loadFullGraph();

if (mode === 'full') {
  const out = path.join(root, 'graph', 'graph.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(graph));
  console.log(`graph.json from ziwei-xingtu-mcp: ${graph.nodes.length} nodes / ${graph.edges.length} edges -> ${path.relative(root, out)}`);
} else {
  // 线上图谱 Worker 只装载 commercial 可见节点（倪师原话引用层 commercial=false 不打包）
  const nodes = graph.nodes.filter((n) => n.commercial !== false);
  const ids = new Set(nodes.map((n) => n.id));
  const edges = graph.edges.filter((e) => ids.has(e.source) && ids.has(e.target));
  if (nodes.some((n) => n.type === 'quote')) throw new Error('可见图谱不应包含 quote 引用层');
  const col = (rows, key) => rows.map((r) => r[key] ?? null);
  const asset = {
    meta: {
      nodes: graph.nodes.length,
      edges: graph.edges.length,
      visibleNodes: nodes.length,
      visibleEdges: edges.length,
      source: 'ziwei-xingtu-mcp',
    },
    n: {
      id: col(nodes, 'id'), label: col(nodes, 'label'), type: col(nodes, 'type'),
      desc: col(nodes, 'desc'), source: col(nodes, 'source'), license: col(nodes, 'license'),
    },
    e: {
      source: col(edges, 'source'), target: col(edges, 'target'),
      relation: col(edges, 'relation'), confidence: col(edges, 'confidence'),
    },
  };
  const out = path.join(root, 'cloudflare', 'graph-service', 'public', 'graph.json.gz');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, zlib.gzipSync(JSON.stringify(asset), { level: 9 }));
  console.log(`graph.json.gz from ziwei-xingtu-mcp: visible ${nodes.length} nodes / ${edges.length} edges (full ${graph.nodes.length}/${graph.edges.length}) -> ${path.relative(root, out)}`);
}
