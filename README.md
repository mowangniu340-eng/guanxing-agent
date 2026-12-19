<div align="center">

# 🔭 观星阁 Guanxing

### 紫微斗数 AI 命理 Agent · 紫微星图知识图谱

**排盘靠确定性规则 · 断语靠知识图谱出处 · 解读靠大模型综合推理**

[![License: MIT](https://img.shields.io/badge/License-MIT-gold.svg)](LICENSE)
[![Knowledge Graph](https://img.shields.io/badge/紫微星图-28%2C758%20节点%20%2F%2035%2C242%20边-darkblue.svg)](docs/GRAPH-DB.md)
[![MCP](https://img.shields.io/badge/MCP-数据服务-purple.svg)](https://github.com/mowangniu340-eng/ziwei-xingtu-mcp)
[![Cloudflare](https://img.shields.io/badge/Cloudflare-Worker%20%2B%20D1%20%2B%20Workers%20AI-orange.svg)](cloudflare/)
[![Node](https://img.shields.io/badge/Node-%E2%89%A522.5-green.svg)](package.json)

[**在线体验**](https://guanxing.damengmeng.us.ci) ·
[备用地址](https://guanxing.mowangniu340.workers.dev) ·
[紫微星图 MCP](https://github.com/mowangniu340-eng/ziwei-xingtu-mcp) ·
[方法论](docs/METHODOLOGY.md) ·
[路线图](docs/ROADMAP.md)

</div>

> 观星阁是一个开源的紫微斗数 AI 命理 Agent：输入出生日期、时间、性别与城市即可排盘，然后**对着这张命盘对话问答**。每个结论都先查「紫微星图」知识图谱、再由大模型综合三方四正、四化、格局与大限流年成文，并标注依据出处；图谱无依据时明说依据不足，不编造。
>
> 定位为**专业命理工具**，传统文化学习与娱乐参考，不构成医疗、投资、婚嫁等重大决策依据。

---

## ✨ 为什么不一样

| 传统排盘软件 | 普通 AI 聊天 | **观星阁** |
|---|---|---|
| 只排盘，不解读 | 会编造星曜位置与断语 | 确定性排盘 + 图谱依据 + AI 综合 |
| 断语无出处 | 结论不可核对 | 每条结论可展开核对图谱原文 |
| 术语堆砌看不懂 | 套话式吉凶 | 专业判语 +「说人话」双层表达 |
| 静态一张盘 | 无时间层推演 | 大限→流年→流月→流日→流时逐层推演 |
| 单一流派 | 不分流派 | 飞星 / 三合 / 四化三派对照竞答 |

## 🧭 核心架构：三层分离

命盘事实永远不让大模型猜，知识依据永远可溯源，表达才交给模型。

```mermaid
flowchart LR
    A[出生信息] --> B[确定性排盘引擎<br/>iztro + 真太阳时 + 晚子时]
    B --> C[命盘 JSON<br/>十二宫 · 四化 · 格局 · 大限流年]
    D[古籍 / 课堂笔记 / 格局库] --> E[摄入管线]
    E --> F[(紫微星图<br/>28,758 节点 / 35,242 边<br/>SQLite + FTS5)]
    C --> G[解读 Agent]
    F -->|精选依据| G
    G --> H[大模型综合成文<br/>专业判语 + 说人话 + 依据标注]
    H --> I[盘面因果标注<br/>高亮宫位 · 四化箭头 · 三方四正光网]
```

| 层 | 职责 | 实现 |
|---|---|---|
| **事实层** | 排盘、四化飞化、时间层、格局判定、评分 | 写死的紫微规则代码，零 LLM 参与 |
| **依据层** | 断语、古籍、课堂实盘、案例 | 紫微星图知识图谱，每条边带来源与授权 |
| **表达层** | 综合推理、三层渐进、通俗转述 | 大模型按固定结构成文，无依据明说 |

## 📚 紫微星图知识图谱

上游核心资料全量摄入，构成 Agent 的推理知识依据（不是展示统计）：

| 资料 | 规模 | 授权 |
|---|---:|---|
| 课堂笔记（17 集） | 26,337 条 | CC BY 4.0 |
| 倪师原话 | 1,848 条（隔离打标，默认不展示） | CC BY-NC-SA 4.0 |
| 古籍原文（骨髓赋 / 全集 / 全书） | 75 段 | 公有领域 |
| 格局知识库 | 90 个（28 条可执行判定） | MIT |
| 十四主星 × 十二宫落宫断语 | 168 节点 | 本项目整理 |
| 四化落宫效应 | 48 节点 | 本项目整理 |
| 合盘知识 / 常量表 / 名人命盘 | 15 / 22 / 11 | MIT |
| **合计** | **28,758 节点 / 35,242 边** | 分层授权，见 [LICENSES](docs/LICENSES.md) |

- SQLite + FTS5 全文检索（关键词查询毫秒级）；`graph.json` 为开源交换格式，兼容 Graphify。
- 每条边标注 `EXTRACTED` / `INFERRED` 并带来源路径；商用构建一键剔除非商业原话节点。
- 独立 MCP 数据服务 [ziwei-xingtu-mcp](https://github.com/mowangniu340-eng/ziwei-xingtu-mcp)：任何 Agent 接入即可查图，无需先建向量库。

## 🗂 功能矩阵

### 基础能力

| 能力 | 说明 |
|---|---|
| 确定性排盘 | 真太阳时校正、晚子时换日、时辰不确定可定盘校正；出生信息不落库 |
| 对话即界面 | 命盘常驻 + 对话主区，工具结果以卡片嵌入对话流，点宫位直接解读 |
| 三层渐进回答 | 核心结论 → 3 个关键点 → 图谱依据原文，逐层展开 |
| 盘面因果标注 | 回答同步标注高亮宫位、四化因果箭头与光流、三方四正光网 |
| 双人合盘 | 契合雷达、配偶宫互照、四化互入、关系时间线，全程双人语境 |

### 流派与时间层

三派共用运限框架，区别在四化取干——解读按派区分并标注口径：

| 流派 | 看法 | 四化取干 |
|---|---|---|
| 飞星派 | 宫干飞化、冲照、自化 | 该层命宫宫干（五虎遁月系天干） |
| 三合派 | 三方四正会照、星曜庙陷 | 流年取太岁天干、流月取月干 |
| 四化派 | 生年 / 层四化落宫叠加 | 流年取太岁天干、流月取月干 |

时间层逐层限定：选大限后流年只列该十年逐年 → 流月（斗君法）→ 流日 → 流时，盘面叠加对应层四化，点「解读此层」按当前流派视角生成解读。

### 一至八期 + 大脑

| 期 | 主题 | 内容 | 状态 |
|---|---|---|---|
| 一期 | 视觉呈现 | 排盘动画、飞星轨迹、格局徽章墙、宫位翻牌、因果光流 | ✅ |
| 二期 | 理解增强 | 大限流年时间轴、人生 K 线、吉凶热力图、双盘对照 | ✅ |
| 三期 | 合盘与分享 | 双人合盘、每日运势卡、命盘身份证海报、问答长图 | ✅ |
| 四期 | 专业壁垒 | 定盘校正、应期推演、多流派对话竞答 | ✅ |
| 五期 | 推演决策 | 飞星模拟器（48 条飞化网络）、决策沙盘、择日助手、运势预警 | ✅ |
| 六期 | 看命人需求 | 化忌溯源倒计时、一事一断、断语鉴定、关系时间线、年龄段推荐、每日晨报 | ✅ |
| 七期 | 专业天花板 | 命理师会诊、格局活体图鉴、四化因果链、应期精确到月、大限交接、流派/时间层选择器 | ✅ |
| 八期 | 实战与留存 | 事业命盘地图、财运周期表、健康宫位图、家族命盘树、贵人雷达、预测账本、年度报告、命理档案馆 | 🚧 开发中 |
| 大脑 | 判断力体系 | 方法论五层骨架 + 五项判断、50 案例三元组、局面检索、预测账本验证闭环、大脑模式双版对比 | ✅ |

## 🧠 大脑：判断力是推理环境，不是规则库

代码化的是「算」，命理师的功力在「断」。大脑把判断层结构化，详见 [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md)：

- **五层骨架**：结构定界 → 动力定向（四化能量流）→ 时间定点（层级信号叠加）→ 关系定性（宫位网络）→ 校准定真（预测可验证）。
- **五项判断**：权重裁决、取象联想、应期收束、盘外信息校准、表达分寸——写成思考步骤与权衡维度，而非 if-else 规则表。
- **案例库**：50 个「局面—推理—结论」三元组（名人盘 + 课堂实盘），局面检索按相似度召回、类比推理，只借推理方式不套结论。
- **验证闭环**：预测账本记录断语 + 置信度 + 溯源，到期回访归因，按置信度分档统计命中率。
- **双版对比**：界面内「大脑模式」开关 + 一键双版对比，好坏由实测投票判定，不盲目全量切换。

## 🚀 快速开始

要求 Node.js ≥ 22.5（图谱库使用内置 `node:sqlite`；更低版本自动回退 JSON 查询）。

```bash
npm install
npm test              # 18 项测试
npm run example       # 示例盘 1985-07-04 20:10 上海 男 -> examples/sample-*
npm run mcp           # 启动 MCP stdio server
```

### MCP 接入

本仓库五工具：`cast_chart`、`query_graph`、`explain_node`、`path_between`、`chart_subgraph`。

```json
{"mcpServers":{"guanxing":{"command":"node","args":["/path/to/guanxing-agent/mcp-server/server.js"]}}}
```

图谱独立服务（7 工具，零依赖、首次启动自动建索引）：[ziwei-xingtu-mcp](https://github.com/mowangniu340-eng/ziwei-xingtu-mcp)

### 大模型解读（可选）

不配置则模板报告兜底（见 `.env.example`）：

| 变量 | 说明 |
|---|---|
| `ZIWEI_LLM_API_KEY` | 模型服务 API key（启用 LLM 解读） |
| `ZIWEI_LLM_BASE_URL` | OpenAI 兼容接口地址（可选） |
| `ZIWEI_LLM_MODEL` | 模型名（可选） |
| `ZIWEI_COMMERCIAL` | `1` 时摄入构建剔除非商业原话节点 |

### 重建图谱

```bash
git clone --depth 1 https://github.com/Renhuai123/ziwei-doushu.git upstream
npm run build-graph                    # 种子图 + 上游全量摄入
ZIWEI_COMMERCIAL=1 npm run build-graph # 商用构建：剔除 CC BY-NC-SA 原话
```

> 摄入管线只解析上游文本/JSON，不执行上游代码。GitHub 仓库不含 `graph.db`/`graph.json` 大文件，图谱数据经 ziwei-xingtu-mcp 分发，本地可由摄入管线重建。

## ☁️ 多端部署

同一产品多端**共用同一套前端源码，只换接口层**；部署验收必须实际渲染页面。

| 端 | 说明 |
|---|---|
| Muse Space | 主力体验版，运行时内置大模型 |
| Cloudflare | 单 Worker + D1 存图谱 + Workers AI；push `main` 改 `cloudflare/**` 由 GitHub Actions 自动部署 |
| 静态排盘页 | `web/index.html` 自包含，出生信息仅浏览器本地计算 |
| MCP 服务 | 本仓库五工具 + 紫微星图独立七工具 |

Cloudflare 手动部署：`cd cloudflare && npm install && npm run deploy`（首次需 `npx wrangler login`）。图谱已在线上 D1，日常部署**不要重跑 seed**（D1 免费写入 10 万行/天，全量导入约 9.3 万行 + 索引必超限）。

## 🗺 路线图

定位：专业命理工具，不游戏化。主线：免费干货建信任 → 深度推演付费 → 档案陪伴留存 → 卡牌分享拉新。完整排期见 [`docs/ROADMAP.md`](docs/ROADMAP.md)。

- **八期 · 实战与留存**（开发中）：事业地图、财运周期、健康宫位图、家族命盘树、贵人雷达、预测账本、年度报告、命理档案馆。
- **九期 · 时空与陪伴**：时空穿越对话、人生分叉模拟器、流年放映厅、情绪-运势日记、命盘养成、师承模式。
- **十期 · 传播与出海**：格局卡牌、年度 Wrapped、命盘 PK、紫微 vs 西洋占星对照、英文版。
- **大脑持续优化**：案例扩充、局面检索精修、置信度校准，以双版对比实测为准。

## 🛡 护栏

- 结论标注图谱依据，无依据明说，不编造；坏消息带转机与化解，不吓人卖货。
- 健康、投资、婚嫁不作确定性断言；评分/推演保持透明规则与参考定位。
- 出生信息默认不保存、不落库；海报默认不展示完整生日。
- 专业判语 + 说人话双层，术语首次出现附通俗解释。

## 📖 文档

| 文档 | 内容 |
|---|---|
| [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md) | 大脑方法论：五层骨架、五项判断、案例/验证/边界体系 |
| [`docs/CASES.md`](docs/CASES.md) | 案例三元组库说明 |
| [`docs/DESIGN.md`](docs/DESIGN.md) | 总体设计 |
| [`docs/GRAPH-DB.md`](docs/GRAPH-DB.md) | 图谱数据库 schema、查询 API 与重建 |
| [`docs/GRAPHIFY.md`](docs/GRAPHIFY.md) | Graphify 摄入说明 |
| [`docs/LICENSES.md`](docs/LICENSES.md) | 授权分层与署名 |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | 开发计划与排期 |

## 📄 授权与致谢

本项目代码 MIT。资料分层授权（课堂笔记 CC BY 4.0、倪师原话 CC BY-NC-SA 4.0 隔离、古籍公有领域），详见 [`docs/LICENSES.md`](docs/LICENSES.md)。

排盘与资料参考 [Renhuai123/ziwei-doushu](https://github.com/Renhuai123/ziwei-doushu)，底层排盘库 [iztro](https://github.com/SylarLong/iztro)（MIT），知识图谱工具链参考 [Graphify-Labs/graphify](https://github.com/Graphify-Labs/graphify)（Apache-2.0）。

<div align="center">

**观星阁 Guanxing** · 先排一张属于你的命盘，再对着命盘对话

</div>
