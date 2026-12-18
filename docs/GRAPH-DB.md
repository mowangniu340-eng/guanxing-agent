# 紫微星图知识图谱数据库（SQLite）

图谱有两种形态，内容一致、同步构建：

| 形态 | 文件 | 用途 |
|---|---|---|
| 开源交换格式 | `graph/graph.json`（+ `graph.html` 可视化） | 随仓库开源、Graphify 兼容（`links`）、人工审阅 |
| 查询数据库 | `graph/graph.db`（SQLite，单文件） | Agent/MCP 运行时查询，索引加速 |

运行时 `graph/query.js` **优先查 `graph.db`**，DB 不存在（或环境变量
`ZIWEI_GRAPH_DB=none`）时回退 `graph.json`；`ZIWEI_GRAPH_DB=/path/to.db` 可指定路径。
出生信息只在内存处理，**不写入图谱数据库**（DB 里只有命理知识节点/边）。

## 当前规模（v0.2.0）

- **385 节点 / 719 边**（目标 ≥200 / ≥400）
- 节点类型：`major_star` 14、`minor_star` 53（辅星/煞星/杂曜）、`palace` 12、
  `sihua` 4、`star_palace` 168（14 主星 × 12 宫落宫断语）、
  `sihua_palace` 48（四化 × 12 宫落宫效应）、`pattern` 28、`duanyu` 36、
  `theme` 5、`wuxingju` 5、`brightness` 7、`time_layer` 5（本命/大限/流年/流月/流日）
- 每条边标 `confidence`（`EXTRACTED` 结构关系 / `INFERRED` 通识整理推导）
  与 `source_ref`、`license`；节点同样含 `source`、`license`
- 内容为传统命理通识的本项目重新撰写表述（MIT），**不含倪师原话**；
  古籍（公有领域）/课堂笔记（CC BY 4.0 署名）经 Graphify 摄入后按同一
  schema 增量挂载，见 `docs/GRAPHIFY.md` 与 `docs/LICENSES.md`

## Schema

```sql
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE nodes (
  id TEXT PRIMARY KEY,          -- 如 major_star:天机 / star_palace:天机在命宫
  label TEXT NOT NULL,          -- 如 天机 / 天机在命宫
  type TEXT NOT NULL, desc TEXT, source TEXT, license TEXT
);
CREATE TABLE edges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id TEXT NOT NULL REFERENCES nodes(id),
  target_id TEXT NOT NULL REFERENCES nodes(id),
  relation TEXT NOT NULL,       -- 对宫/三方/星曜落宫/落入宫位/四化落宫/格局条件/断语依据/主题关联…
  confidence TEXT,              -- EXTRACTED | INFERRED
  source_ref TEXT, license TEXT,
  UNIQUE(source_id, target_id, relation)
);
CREATE INDEX idx_nodes_type   ON nodes(type);
CREATE INDEX idx_nodes_label  ON nodes(label);
CREATE INDEX idx_edges_source ON edges(source_id);
CREATE INDEX idx_edges_target ON edges(target_id);
CREATE INDEX idx_edges_relation ON edges(relation);
```

`meta` 记录 name / version / schema_version / built_from / built_at / node_count / edge_count。

## 构建

```bash
npm run build-graph   # seed-data.js -> graph.json + graph.html，并同步重建 graph.db
npm run build-db      # 仅从现有 graph.json 重建 graph.db（覆盖式）
node graph/build-db.js [graph.json 路径] [graph.db 路径]
```

依赖：Node ≥ 22.5 内置 `node:sqlite`，无第三方包。构建为确定性零 LLM。

## 查询 API（`graph/db.js`）

```js
const { openDb, buildDb } = require('./graph/db');
const db = openDb();                    // 默认 graph/graph.db；不存在返回 null
db.getNode('天机在命宫');               // 按 id / label / 模糊 label 查节点
db.neighbors('命宫', 2);                // BFS 邻居子图 {found,node,depth,nodes,edges,connections}
db.pathBetween('天机', '财帛宫');       // 最短路径 {found,hops,path:[{label,via}]}
db.queryByKeyword('化忌', 20);          // label/desc 关键词检索
db.chartSubgraph(chart);                // 命盘实例子图 {nodes,edges,placements,duanyu}
db.stats();                             // 节点/边数、按类型计数、meta
db.close();
```

`chartSubgraph(chart)` 输入 `engine/cast.js` 的命盘 JSON，命中星曜/宫位/四化/
格局/五行局节点 + 落宫断语（`placements`：主星落宫与四化落宫）+ 相关断语
（`duanyu`：须命中星曜/四化等具体附件，避免仅因宫位名恒在盘中而全量命中）。

上层 `graph/query.js` 封装 DB 优先/JSON 回退，接口与 MCP 五工具对应：
`explainNode / pathBetween / queryGraph / chartSubgraph / backend()`，
返回值带 `backend: 'sqlite' | 'json'`。

## 部署提示（在线 Agent）

- 只需随应用带上 `graph/graph.db`（约 396 KB）+ `engine/` + `agent/`，
  或带 `graph.json` 后启动时 `npm run build-db` 现场建库
- DB 以只读方式打开，可多实例共享同一文件；无写并发问题
- 环境需 Node ≥ 22.5（`node:sqlite`）；更低版本自动回退 JSON 查询

## 上游核心资料全量摄入（v1.1）
摄入管线 `graph/ingest-upstream.js`（文本/JSON 解析，不执行上游代码；幂等，每次从种子图重建后合并）：
```bash
git clone --depth 1 https://github.com/Renhuai123/ziwei-doushu.git upstream
npm run build-graph            # 种子图 + 上游摄入 -> graph.json/graph.html/graph.db
ZIWEI_COMMERCIAL=1 npm run build-graph   # 商用构建：剔除倪师原话节点
```
摄入清单（2026-12-18 实测）：
| 资料 | 来源路径 | 条数 | 授权 |
|---|---|---|---|
| 课堂笔记（17集） | research/nishi-video-reading-final/数据/P*.json | 26,337 节点，10,978 条关键词挂载到星曜/宫位/格局（41.7%） | CC-BY-4.0 署名 |
| 倪师原话 | docs/tianji-ziwei/entries.jsonl | 1,848 节点，commercial=false | CC-BY-NC-SA-4.0 非商业 |
| 古籍原文 | lib/classics/data/{gusuifu,quanji,quanshu}.ts | 75 段（3 部书） | public-domain |
| 格局知识库 | lib/ziwei/patterns*.ts | 79 个格局（图谱格局节点共 90） | MIT |
| 合盘知识 | lib/ziwei/heming-knowledge.ts | 15（14 主星在夫妻宫 + 方法论，ni_quote 未摄入） | MIT |
| 常量表 | lib/ziwei/constants.ts | 天干/地支 22 节点 + 四化表边 | MIT |
| 名人命盘 | lib/ziwei/famous.ts | 11 | MIT |
最终图谱 **28,758 节点 / 35,242 边**，graph.db 约 49MB（含 FTS5 trigram 全文索引），graph.json 约 26MB。
未摄入：38GB 命盘数据集（按约定）；上游 STAR_DB（14 主星×宫位详细论断）开源占位为空，无内容可摄入，现落宫断语仍为本项目种子整理。
查询：`queryByKeyword` 3 字以上走 FTS5、支持 `{commercialOnly:true}` 过滤非商业节点；
`neighbors` 按类型优先级截断（默认上限 2000，connections 返回前 200 + 总数）；
`chartSubgraph` 额外返回 `ancient`/`class_notes` 命中总数与前 30 条（按命/财/官/夫妻主星+四化星+命中格局匹配，原话默认排除）。
