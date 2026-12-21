// 本地开发用：从 ziwei-xingtu-mcp 仓拉取完整图谱生成 graph/graph.json（gitignore）。
// 线上图谱 Worker 代码与数据全在 MCP 仓，本仓只经 service binding 调用，不保存图谱数据。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = process.env.ZIWEI_GRAPH_SOURCE_URL ||
  'https://raw.githubusercontent.com/mowangniu340-eng/ziwei-xingtu-mcp/main/data/graph.json.gz.base64';
const b64 = process.env.ZIWEI_GRAPH_B64_PATH
  ? fs.readFileSync(process.env.ZIWEI_GRAPH_B64_PATH, 'utf8')
  : await (async () => { const r = await fetch(url); if (!r.ok) throw new Error(`拉取 MCP 图谱失败 ${r.status}`); return r.text(); })();
const graph = JSON.parse(zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8'));
if (!graph.nodes?.length || !graph.edges?.length) throw new Error('MCP 图谱数据格式异常');
const out = path.join(root, 'graph', 'graph.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(graph));
console.log(`graph.json from ziwei-xingtu-mcp: ${graph.nodes.length} nodes / ${graph.edges.length} edges`);
