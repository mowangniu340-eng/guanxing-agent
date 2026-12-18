// 把 ../graph/graph.json 生成 D1 导入 SQL（分片，避免单文件过大）。
// 用法：node scripts/build-d1-seed.mjs [--core]   --core 只生成核心节点（无课堂笔记/原话，快速验证）
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const coreOnly = process.argv.includes('--core');
const g = JSON.parse(fs.readFileSync(path.join(here, '../../graph/graph.json'), 'utf8'));
const outDir = path.join(here, '..', 'seed'); fs.mkdirSync(outDir, { recursive: true });
const esc = v => v == null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`;
const nodes = g.nodes.filter(n => !coreOnly || !['class_note', 'quote'].includes(n.type));
const ids = new Set(nodes.map(n => n.id));
const edges = g.edges.filter(e => ids.has(e.source) && ids.has(e.target));
const schema = `-- 紫微星图 D1 schema（观星阁 Cloudflare 部署包）
DROP TABLE IF EXISTS nodes_fts; DROP TABLE IF EXISTS edges; DROP TABLE IF EXISTS nodes;
CREATE TABLE nodes(id TEXT PRIMARY KEY,label TEXT NOT NULL,type TEXT NOT NULL,desc TEXT,source TEXT,license TEXT,commercial INTEGER DEFAULT 1);
CREATE INDEX idx_nodes_label ON nodes(label); CREATE INDEX idx_nodes_type ON nodes(type);
CREATE TABLE edges(source TEXT NOT NULL,target TEXT NOT NULL,relation TEXT,confidence TEXT);
CREATE INDEX idx_edges_source ON edges(source); CREATE INDEX idx_edges_target ON edges(target);
CREATE VIRTUAL TABLE nodes_fts USING fts5(label,desc,tokenize='trigram');
`;
const chunks = []; let cur = schema, n = 0;
const flush = () => { chunks.push(cur); cur = ''; };
const push = sql => { cur += sql + '\n'; if (cur.length > 4_000_000) flush(); };
for (let i = 0; i < nodes.length; i += 20) {
  push('INSERT INTO nodes(id,label,type,desc,source,license,commercial) VALUES ' +
    nodes.slice(i, i + 20).map(x =>
      `(${esc(x.id)},${esc(x.label)},${esc(x.type)},${esc(x.desc)},${esc(x.source)},${esc(x.license)},${x.commercial === false ? 0 : 1})`).join(',') + ';');
}
for (let i = 0; i < edges.length; i += 500) {
  push('INSERT INTO edges(source,target,relation,confidence) VALUES ' +
    edges.slice(i, i + 500).map(e => `(${esc(e.source)},${esc(e.target)},${esc(e.relation)},${esc(e.confidence)})`).join(',') + ';');
}
push("INSERT INTO nodes_fts(rowid,label,desc) SELECT rowid,label,COALESCE(desc,'') FROM nodes;");
flush();
const prefix = coreOnly ? 'seed-core' : 'seed';
fs.readdirSync(outDir).filter(f => f.startsWith(prefix)).forEach(f => fs.unlinkSync(path.join(outDir, f)));
chunks.forEach((c, i) => fs.writeFileSync(path.join(outDir, `${prefix}-${String(i + 1).padStart(3, '0')}.sql`), c));
console.log(`${prefix}: nodes=${nodes.length} edges=${edges.length} files=${chunks.length} bytes=${chunks.reduce((a, c) => a + c.length, 0)}`);
