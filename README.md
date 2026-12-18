# 观星阁 Guanxing — 紫微斗数 AI 命理 Agent

> 排盘靠确定性规则，断语靠「紫微星图」知识图谱出处，解读靠大模型综合推理。
> 传统文化学习与娱乐参考，不构成医疗、投资、婚嫁等重大决策依据。

一个开源的紫微斗数 AI Agent：输入出生日期、时间、性别与城市即可排盘，
然后对着这张命盘对话问答。每个结论都先查「紫微星图」知识图谱、再由大模型综合
三方四正、四化、格局与大限流年成文，并标注依据出处；图谱无依据时
明说依据不足，不编造。

## 功能清单

- **确定性排盘**（`engine/cast.js`）：iztro（MIT）+ 真太阳时校正 + 晚子时
  换日，输出十二宫、星曜亮度、生年四化、大限/流年与格局命中的结构化
  JSON。出生信息只在内存计算、不落库。命盘计算不经过大模型。
- **「紫微星图」知识图谱推理依据**（`graph/`）：**28,758 节点 / 35,242 边**，上游核心
  资料全量摄入——课堂笔记 26,337 条、古籍原文 75 段、格局 90 个（其中
  28 条可执行判定）、合盘知识、十四主星 × 十二宫落宫断语、四化落宫效应、
  常量表与名人命盘。SQLite 图谱库约 49 MB，含 FTS5 全文检索；每条边标
  `EXTRACTED` / `INFERRED` 并带来源与授权字段。`graph.json` 为开源交换格式
  （兼容 Graphify 的 `nodes` + `links`），任何 Agent 可直接查询，无需先建
  向量库。
- **MCP 五工具**（`mcp-server/server.js`）：`cast_chart`、`query_graph`、
  `explain_node`、`path_between`、`chart_subgraph`，stdio 传输，开源 Agent
  接入即可获得排盘 + 查图能力。
- **Agent 解读**（`agent/`）：排盘 → 图谱精选依据 → 大模型综合推理成文
  （专业判语 + 通俗说明、关键点、依据可展开核对）；无模型 key 时自动
  回退模板报告。护栏：健康/投资/婚嫁不作确定性断言，附免责声明。
- **在线体验（Space 版）**：生日输入 → 排盘 → 对话问答的完整产品形态，
  含功能提示按钮（命盘分析/流年分析/今日运势等）、盘面因果标注、
  大限流年时间轴、人生 K 线、吉凶热力图、双盘对照、双人合盘、
  每日运势卡与命盘海报；四期新增定盘校正、应期推演、多流派对照（对话内三派竞答）。Space 版运行在托管环境并使用运行时内置大模型；
  本仓库是其开源内核（排盘引擎 + 图谱 + MCP + 解读编排），自托管时
  按下文部署说明接入自己的模型服务。
- **Cloudflare 版（`cloudflare/`）**：与 Space 版功能对齐的单 Worker 部署，
  D1 存「紫微星图」图谱、Workers AI 分析，线上
  https://guanxing.mowangniu340.workers.dev 与
  https://guanxing.damengmeng.us.ci 。
- **自包含排盘页**（`web/index.html`）：内嵌 iztro 的静态交互排盘页，
  出生信息仅浏览器本地计算，可直接静态托管。

## 快速开始

要求 Node.js ≥ 22.5（图谱库使用内置 `node:sqlite`；更低版本自动回退
JSON 查询）。

```bash
npm install
npm test              # 14 项测试
npm run example       # 示例盘 1985-07-04 20:10 上海 男 -> examples/sample-*
npm run mcp           # 启动 MCP stdio server
```

仓库已包含构建好的图谱数据（`graph/graph.db`、`graph/graph.json`），
克隆后可直接查询与解读，无需重建。如需从上游资料重新摄入：

```bash
git clone --depth 1 https://github.com/Renhuai123/ziwei-doushu.git upstream
npm run build-graph   # 种子图 + 上游全量摄入 -> graph.json / graph.html / graph.db
npm run build-db      # 仅从 graph.json 重建 SQLite 图谱数据库
ZIWEI_COMMERCIAL=1 npm run build-graph   # 商用构建：剔除 CC BY-NC-SA 原话节点
```

打开 `graph/graph.html` 可检索图谱节点；`web/index.html` 为静态排盘页。

### MCP 配置示例

```json
{"mcpServers":{"guanxing":{"command":"node","args":["/path/to/guanxing-agent/mcp-server/server.js"]}}}
```

### 环境变量

见 `.env.example`。不配置任何变量即可运行（模板报告兜底）；接入大模型
解读时设置：

| 变量 | 说明 |
|---|---|
| `ZIWEI_LLM_API_KEY` | 模型服务 API key（必填才启用 LLM 解读） |
| `ZIWEI_LLM_BASE_URL` | OpenAI 兼容接口地址（可选） |
| `ZIWEI_LLM_MODEL` | 模型名（可选） |
| `ZIWEI_COMMERCIAL` | `1` 时摄入构建剔除非商业原话节点 |

## 图谱摄入与授权分层

摄入管线 `graph/ingest-upstream.js` 幂等、只解析上游文本/JSON、不执行
上游代码；`upstream/` 为本地克隆目录，不入库。授权分层（详见
`docs/LICENSES.md`）：

| 内容 | 授权 | 处理 |
|---|---|---|
| 本项目代码与种子断语 | MIT | 自由使用 |
| 上游代码（格局/合盘/常量/名人条目） | MIT | 节点标注来源路径 |
| 课堂笔记 26,337 条 | CC BY 4.0 | 保留署名（集/块/说法编号 + 上游链接） |
| 古籍原文 75 段 | 公有领域 | 直接使用 |
| 倪师原话 1,848 条 | CC BY-NC-SA 4.0 | 隔离打标（`commercial=false`），默认不展示，商用构建一键剔除 |

已知限制：上游星曜详细论断库开源为空占位，落宫断语为本项目种子整理；
古籍为节选而非全本；课堂笔记关键词挂载率约 41.7%，其余靠全文检索；
未下载上游 38 GB 预生成数据集。

## 部署说明

- **本地 / MCP**：`npm install && npm run mcp`，或用仓库 `Dockerfile`
  构建镜像（默认启动 MCP server）。
- **静态托管（GitHub Pages 等）**：只能托管 `web/index.html` 静态排盘页
  与 `graph/graph.html`。局限：大模型解读与图谱数据库查询需要服务端，
  静态版没有对话问答与图谱推理；49 MB 的 `graph.db` 也不适合浏览器端
  全量加载。
- **全栈部署（推荐）**：在 Vercel、云服务器或容器平台部署一个薄 API 层，
  包装 `engine/`（排盘）+ `graph/`（查图）+ `agent/`（解读），前端复用
  对话式界面；模型 key 只放服务端环境变量。图谱库为只读 SQLite 单文件，
  可随应用一起发布，多实例共享只读打开。
- **图谱数据体积**：`graph.db` 约 49 MB、`graph.json` 约 26 MB，均低于
  GitHub 单文件 100 MB 上限，可直接入库；若后续摄入使单文件接近上限，
  建议改用 Git LFS 管理 `graph/*` 数据文件，或改为 Release 附件分发、
  仓库只留摄入管线。

## 路线图

高级玩法排期见 [`docs/ROADMAP.md`](docs/ROADMAP.md)：定盘校正、应期
推演、多流派对照、飞星模拟器、决策沙盘、AI 命理师语音等分期迭代。

## 文档

- `docs/DESIGN.md` — 总体设计
- `docs/GRAPH-DB.md` — 图谱数据库 schema、查询 API 与重建
- `docs/GRAPHIFY.md` — Graphify 摄入说明
- `docs/LICENSES.md` — 授权与署名
- `docs/ROADMAP.md` — 高级玩法排期

## 致谢与署名

排盘与资料参考 [Renhuai123/ziwei-doushu](https://github.com/Renhuai123/ziwei-doushu)
（MIT；课堂笔记 CC BY 4.0、倪师原话 CC BY-NC-SA 4.0），底层排盘库
[iztro](https://github.com/SylarLong/iztro)（MIT），知识图谱工具链参考
[Graphify-Labs/graphify](https://github.com/Graphify-Labs/graphify)（Apache-2.0）。
