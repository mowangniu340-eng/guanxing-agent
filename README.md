# 观星阁 Guanxing — 紫微斗数 AI 命理 Agent

> 排盘靠确定性规则，断语靠「紫微星图」知识图谱出处，解读靠大模型综合推理。
> 传统文化学习与娱乐参考，不构成医疗、投资、婚嫁等重大决策依据。

观星阁是一个开源的紫微斗数 AI 命理 Agent：输入出生日期、时间、性别与城市即可排盘，然后对着这张命盘对话问答。每个结论都先查「紫微星图」知识图谱、再由大模型综合三方四正、四化、格局与大限流年成文，并标注依据出处；图谱无依据时明说依据不足，不编造。

**在线体验**

- Cloudflare 版：https://guanxing.mowangniu340.workers.dev
- 自定义域名：https://guanxing.damengmeng.us.ci
- 图谱 MCP 数据服务：[ziwei-xingtu-mcp](https://github.com/mowangniu340-eng/ziwei-xingtu-mcp)

## 核心特性

### 排盘与推理

- **确定性排盘**：iztro（MIT）+ 真太阳时校正 + 晚子时换日，输出十二宫、星曜亮度、生年四化、大限/流年与格局命中的结构化 JSON。命盘计算不经过大模型，出生信息只在内存计算、不落库。
- **「紫微星图」知识图谱**：**28,758 节点 / 35,242 边**，上游核心资料全量摄入——课堂笔记 26,337 条、古籍原文 75 段、格局 90 个（28 条可执行判定）、合盘知识、十四主星 × 十二宫落宫断语、四化落宫效应、常量表与名人命盘。SQLite + FTS5 全文检索；每条边标 `EXTRACTED` / `INFERRED` 并带来源与授权。`graph.json` 为开源交换格式（兼容 Graphify），任何 Agent 可直接查询，无需先建向量库。
- **三层渐进回答**：专业判语 +「说人话」通俗说明 → 3 个关键点 → 图谱依据可展开核对。先给结论，想深入再逐层看。
- **盘面因果标注**：回答同步在命盘上标注高亮宫位、四化因果箭头与光流、三方四正光网，点关键点联动切换。

### 已交付功能（一至六期）

| 期 | 内容 |
|---|---|
| 一至三期 | 生日输入 → 排盘 → 对话问答；排盘动画、格局徽章、宫位翻牌；大限流年时间轴、人生 K 线、吉凶热力图、双盘对照；双人合盘（雷达/互照/海报）、每日运势卡、命盘身份证海报、问答长图 |
| 四期·专业壁垒 | 定盘校正（候选时辰置信收敛）、应期推演（过去大事校验 + 未来窗口）、多流派对照（对话内天纪/飞星/三合三派竞答，盘面视角联动） |
| 五期·推演决策 | 飞星模拟器（整盘 48 条飞化网络）、决策沙盘、择日助手、运势预警 |
| 六期·看命人需求 | 化忌溯源倒计时、一事一断、断语鉴定、关系时间线、年龄段智能推荐、每日一卦式晨报 |

### MCP 服务

- 本仓库 MCP 五工具（`mcp-server/server.js`）：`cast_chart`、`query_graph`、`explain_node`、`path_between`、`chart_subgraph`，stdio 传输。
- 图谱独立数据服务 [ziwei-xingtu-mcp](https://github.com/mowangniu340-eng/ziwei-xingtu-mcp)：7 工具（`graph_stats`、`search_graph`、`get_node`、`explain_node`、`neighbors`、`path_between`、`chart_subgraph`），零依赖、首次启动自动建索引，任何 Agent 接入即可查图。

### 多端部署

- **Cloudflare 版**（`cloudflare/`）：与 Muse Space 版共用同一套 React 前端源码，只换接口层。单 Worker + D1 存图谱 + Workers AI 分析；push `main` 改 `cloudflare/**` 由 GitHub Actions 自动部署。
- **自包含排盘页**（`web/index.html`）：内嵌 iztro 的静态交互排盘页，出生信息仅浏览器本地计算。

## 快速开始

要求 Node.js ≥ 22.5（图谱库使用内置 `node:sqlite`；更低版本自动回退 JSON 查询）。

```bash
npm install
npm test              # 14 项测试
npm run example       # 示例盘 1985-07-04 20:10 上海 男 -> examples/sample-*
npm run mcp           # 启动 MCP stdio server
```

MCP 配置示例：

```json
{"mcpServers":{"guanxing":{"command":"node","args":["/path/to/guanxing-agent/mcp-server/server.js"]}}}
```

接入大模型解读时设置环境变量（不配置则模板报告兜底，见 `.env.example`）：

| 变量 | 说明 |
|---|---|
| `ZIWEI_LLM_API_KEY` | 模型服务 API key（必填才启用 LLM 解读） |
| `ZIWEI_LLM_BASE_URL` | OpenAI 兼容接口地址（可选） |
| `ZIWEI_LLM_MODEL` | 模型名（可选） |
| `ZIWEI_COMMERCIAL` | `1` 时摄入构建剔除非商业原话节点 |

从上游资料重新摄入图谱：

```bash
git clone --depth 1 https://github.com/Renhuai123/ziwei-doushu.git upstream
npm run build-graph   # 种子图 + 上游全量摄入 -> graph.json / graph.html / graph.db
ZIWEI_COMMERCIAL=1 npm run build-graph   # 商用构建：剔除 CC BY-NC-SA 原话
```

Cloudflare 部署：`cd cloudflare && npm install && npm run deploy`（首次需 `npx wrangler login`）；图谱已在线上 D1，日常部署不要重跑 seed（D1 免费写入 10 万行/天，全量导入约 9.3 万行 + 索引必超限）。

## 架构

```text
出生信息 → 排盘引擎（确定性规则）→ 命盘 JSON → 实例子图
古籍/笔记 → 摄入管线 → 紫微星图 graph.json / graph.db（SQLite+FTS5）
用户提问 → 解读 Agent → 查图精选依据 → 大模型综合成文（标依据）
```

```text
guanxing-agent/
├── engine/       # 确定性排盘（iztro + 真太阳时 + 晚子时）
├── graph/        # 紫微星图：种子图、摄入管线、查询 API、graph.db/json
├── agent/        # 解读编排与护栏 prompt
├── mcp-server/   # MCP 五工具（stdio）
├── cloudflare/   # CF 版：React 前端 + Worker API + D1 + Workers AI
├── web/          # 自包含静态排盘页
└── docs/         # 设计、图谱库、授权、路线图
```

## 开发计划

定位：专业命理工具，不游戏化。主线：免费干货建信任 → 深度推演付费 → 档案陪伴留存 → 卡牌分享拉新。完整排期见 [`docs/ROADMAP.md`](docs/ROADMAP.md)。

**基础能力补齐（进行中）**：专业排盘软件式时间层与流派切换——顶部飞星/三合/四化切换；大限 → 流年 → 流月 → 流日 → 流时逐层点击切换，盘面叠加对应层四化与宫位重排，Agent 解读随选中层变化。

**七期·专业天花板**：命理师会诊模式（三派围桌质证出共识）、格局活体图鉴、四化因果链追踪、应期精确到月、大限交接推演。

**八期·实战、家族与档案**：事业命盘地图、财运周期表、健康宫位图、家族命盘树、贵人雷达、预测账本（预测记账验证命中率）、年度报告、命理档案馆。

**九期·时空与陪伴**：时空穿越对话、人生分叉模拟器、流年放映厅、情绪-运势日记、命盘养成、师承模式。

**十期·传播与出海**：格局卡牌、年度运势 Wrapped、命盘 PK、方位罗盘/城市匹配、命理短视频脚本、紫微 vs 西洋占星对照、英文版。

贯穿事项：图谱扩充（古籍全本、落宫断语深化、格局判定扩围）；多端共用同一套前端源码只换接口层；部署验收必须实际渲染页面。

## 授权分层

摄入管线只解析上游文本/JSON、不执行上游代码；详见 `docs/LICENSES.md`。

| 内容 | 授权 | 处理 |
|---|---|---|
| 本项目代码与种子断语 | MIT | 自由使用 |
| 上游代码（格局/合盘/常量/名人条目） | MIT | 节点标注来源路径 |
| 课堂笔记 26,337 条 | CC BY 4.0 | 保留署名（集/块/说法编号 + 上游链接） |
| 古籍原文 75 段 | 公有领域 | 直接使用 |
| 倪师原话 1,848 条 | CC BY-NC-SA 4.0 | 隔离打标（`commercial=false`），默认不展示，商用构建一键剔除 |

已知限制：上游星曜详细论断库开源为空占位，落宫断语为种子整理；古籍为节选；课堂笔记关键词挂载率约 41.7%，其余靠全文检索；未下载上游 38 GB 预生成数据集。GitHub 仓库不含 `graph.db`/`graph.json` 大文件（连接器限制），图谱数据经 ziwei-xingtu-mcp 仓库分发，本地可由摄入管线重建。

## 护栏

- 结论标注图谱依据，无依据明说，不编造。
- 健康、投资、婚嫁不作确定性断言；坏消息带转机与化解，不吓人卖货。
- 出生信息默认不保存、不落库。
- 评分/推演类功能保持透明规则与参考定位，不包装成命运断言。
- 专业判语 + 说人话双层，术语首次出现附通俗解释。

## 文档

- `docs/DESIGN.md` — 总体设计
- `docs/GRAPH-DB.md` — 图谱数据库 schema、查询 API 与重建
- `docs/GRAPHIFY.md` — Graphify 摄入说明
- `docs/LICENSES.md` — 授权与署名
- `docs/ROADMAP.md` — 开发计划与排期

## 致谢与署名

排盘与资料参考 [Renhuai123/ziwei-doushu](https://github.com/Renhuai123/ziwei-doushu)（MIT；课堂笔记 CC BY 4.0、倪师原话 CC BY-NC-SA 4.0），底层排盘库 [iztro](https://github.com/SylarLong/iztro)（MIT），知识图谱工具链参考 [Graphify-Labs/graphify](https://github.com/Graphify-Labs/graphify)（Apache-2.0）。
