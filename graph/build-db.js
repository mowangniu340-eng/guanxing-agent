#!/usr/bin/env node
// 从 graph.json 重建 SQLite 图谱数据库 graph.db：npm run build-db
const { buildDb, DEFAULT_JSON, DEFAULT_DB } = require('./db');
const r = buildDb(process.argv[2] || DEFAULT_JSON, process.argv[3] || DEFAULT_DB);
console.log(`graph.db built: ${r.nodeCount} nodes, ${r.edgeCount} edges -> ${r.dbPath}`);
