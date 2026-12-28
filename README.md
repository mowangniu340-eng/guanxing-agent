<div align="center">

# 🔭 观星阁 Guanxing

### 紫微斗数 AI 命理 Agent · 紫微星图知识图谱

**排盘靠确定性规则 · 断语靠知识图谱出处 · 解读靠大模型综合推理**

[![License: MIT](https://img.shields.io/badge/License-MIT-gold.svg)](LICENSE)
[![Knowledge Graph](https://img.shields.io/badge/紫微星图-28%2C758_节点_·_35%2C242_边-darkblue.svg)](docs/GRAPH-DB.md)
[![MCP](https://img.shields.io/badge/MCP-数据服务-purple.svg)](https://github.com/mowangniu340-eng/ziwei-xingtu-mcp)
[![Cloudflare](https://img.shields.io/badge/Cloudflare-Worker_·_D1_·_Workers_AI-orange.svg)](#-多端部署)
[![Node](https://img.shields.io/badge/Node-%E2%89%A5_22.5-green.svg)](#-快速开始)
[![GitHub stars](https://img.shields.io/github/stars/mowangniu340-eng/guanxing-agent?style=social)](https://github.com/mowangniu340-eng/guanxing-agent/stargazers)
[![M8ven Score](https://m8ven.ai/badge/mcp/mowangniu340-eng-guanxing-agent-mhjcdg?v=89ad20897c5f163bb548d5d6a405f641)](https://m8ven.ai/mcp/mowangniu340-eng-guanxing-agent-mhjcdg?s=readme)

### [🚀 在线体验](https://guanxing.damengmeng.us.ci/?utm_source=github&utm_medium=readme&utm_campaign=launch) · [⚡ 30 秒上手](#quickstart) · [🤖 Agensi Skill](https://www.agensi.io/skills/guanxing-zi-wei-dou-shu-chart-reading-with-evidence) · [⭐ Star 支持](https://github.com/mowangniu340-eng/guanxing-agent)

[备用地址](https://guanxing.mowangniu340.workers.dev) · [☾ 姊妹站问月楼 · 塔罗占卜](https://wenyue.damengmeng.us.ci/?utm_source=guanxing&utm_medium=readme&utm_campaign=cross) · [紫微星图 MCP](https://github.com/mowangniu340-eng/ziwei-xingtu-mcp) · [方法论](docs/METHODOLOGY.md) · [路线图](#-路线图) · [FAQ](#-faq)

如果这个项目对你有帮助，欢迎点一个 ⭐ Star——这是对开源维护最直接的支持。

</div>

> 观星阁是一个开源的紫微斗数 AI 命理 Agent：输入出生日期、时间、性别与城市即可排盘，然后**对着这张命盘对话问答**。每个结论都先查「紫微星图」知识图谱、再由大模型综合三方四正、四化、格局与大限流年成文，并标注依据出处；图谱无依据时明说依据不足，不编造。
>
> 定位为**专业命理工具**，传统文化学习与娱乐参考，不构成医疗、投资、婚嫁等重大决策依据。
>
> ☾ 姊妹站：[问月楼｜The Midnight Oracle](https://wenyue.damengmeng.us.ci/?utm_source=guanxing&utm_medium=readme&utm_campaign=cross)——沉浸式塔罗占卜（每日运势 / 爱情 / 财富 / 事业 / 梦境 / 2027 年度命运星盘），源码 [midnight-oracle-tarot](https://github.com/mowangniu340-eng/midnight-oracle-tarot)。


<a id="quickstart"></a>

## ⚡ 30 秒上手

**在线版（无需安装）**

1. 打开 [在线体验](https://guanxing.damengmeng.us.ci/?utm_source=github&utm_medium=readme&utm_campaign=launch)，游客可先体验一次完整排盘与解读；
2. 输入出生日期、时间、性别与城市，生成命盘；
3. 直接对着命盘提问（如「今年事业如何」），展开回答即可核对图谱依据。注册账号后可保存命盘档案、预测账本与日记；注册邮箱须为 QQ / 163 / Gmail 等主流邮箱，不支持临时邮箱。

**Agent 版（Agensi，免费）**：在 [Agensi](https://www.agensi.io/skills/guanxing-zi-wei-dou-shu-chart-reading-with-evidence) 安装「Guanxing — Zi Wei Dou Shu Chart Reading with Evidence」，连接支持 MCP 的 Agent 后即可按确定性排盘与图谱依据解读命盘。

**本地版（Node.js ≥ 22.5）**

```bash
git clone https://github.com/mowangniu340-eng/guanxing-agent.git
cd guanxing-agent && npm install
npm run example   # 示例盘：1985-07-04 20:10 上海 男
```

## 📸 产品实图

以下均为线上版真实界面截图（示例盘，已隐去真实出生信息），点击图片可看大图。

**登录页** —— 星图入阁，四套主题可轮换，游客可先体验一次完整排盘与解读。

[![观星阁登录页](docs/assets/screenshot-login.jpg)](docs/assets/screenshot-login.jpg)

**命盘对话** —— 命盘常驻左栏、对话为主区，对着这张盘直接提问，回答同步在盘面标注宫位与因果。

[![观星阁命盘对话](docs/assets/screenshot-chart.jpg)](docs/assets/screenshot-chart.jpg)

**答案卡** —— 专业判语 +「说人话」双层表达，要点逐条展开，依据出处可核对图谱原文。

[![观星阁答案卡](docs/assets/screenshot-answer.jpg)](docs/assets/screenshot-answer.jpg)

---

## ✨ 为什么不一样

| | 传统排盘软件 | 普通 AI 聊天 | **观星阁** |
|---|---|---|---|
| 排盘 | ✅ 准确 | ❌ 编造星曜位置 | ✅ 确定性规则排盘 |
| 断语出处 | ❌ 无 | ❌ 不可核对 | ✅ 展开核对图谱原文 |
| 表达 | 术语堆砌 | 套话式吉凶 | 专业判语 +「说人话」双层 |
| 时间推演 | 静态一张盘 | 无 | 大限 → 流年 → 流月 → 流日 → 流时 |
| 流派 | 单一 | 不分流派 | 飞星 / 三合 / 四化三派结合 |

## 🧩 核心能力

<table>
<tr>
<td width="50%" valign="top">

### 🎯 排盘与校正
真太阳时校正、晚子时换日；时辰不确定可定盘校正；单人排盘 / 双人合盘，登录用户数据独立管理，游客可体验一次；注册邮箱走主流域名白名单校验，拦截临时邮箱。

</td>
<td width="50%" valign="top">

### 💬 对话即界面
命盘常驻、对话为主区，工具结果以卡片嵌入对话流，点宫位直接解读；回答同步标注高亮宫位、四化因果箭头与三方四正光网。

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🔀 三派结合
飞星派看宫干飞化，三合派看三方四正会照，四化派看四化落宫叠加——同一问题三派结合推理：先定宫、看三合、读星曜、看四化、追飞星、叠限年，再组织结论，并标注各层四化的层级、化星与落宫。

</td>
<td width="50%" valign="top">

### ⏳ 时间层推演
选大限后流年只列该十年逐年，再下钻流月（斗君法）、流日、流时；盘面叠加对应层四化，一键「解读此层」。

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🛠 实战工具
事业命盘地图、财运周期表、健康宫位图、家族命盘树、贵人雷达、决策沙盘、择日助手、运势预警、一事一断、断语鉴定。

</td>
<td width="50%" valign="top">

### ✍️ AI 两段式精修
提问后先出图谱骨架结论并标注「AI 精修中」，大模型精修完成后原地替换为完整解读——不用干等一两分钟，骨架阶段即可先看要点与依据。

</td>
</tr>
</table>

<details>
<summary><b>全部工具清单（按「+」菜单分组）</b></summary>

| 分组 | 工具 |
|---|---|
| 解读 | 命盘分析、流年分析、今日运势、命理师会诊、三派结合解读、格局活体图鉴 |
| 推演 | 时间轴 + 人生 K 线、飞星模拟器（48 条飞化网络）、四化因果链、应期推演、人生分叉、流年放映厅 |
| 决策 | 决策沙盘、择日助手、运势预警、化忌溯源倒计时 |
| 实战 | 事业地图、财运周期、健康宫位图、家族命盘树、贵人雷达、年度报告 |
| 留存 | 预测账本、命理档案馆、情绪-运势日记、每日晨报 |
| 研习 | 断语鉴定、关系时间线、定盘校正 |

</details>

## 🏗 架构：三层分离

命盘事实不让大模型猜，知识依据可溯源，表达才交给模型。

```
出生信息 ──▶ 确定性排盘引擎 ──▶ 命盘 JSON ──┐
              (iztro + 真太阳时)              ├──▶ 解读 Agent ──▶ 大模型成文
古籍/笔记 ──▶ 摄入管线 ──▶ 紫微星图图谱 ────┘     (判语 + 说人话 + 依据标注)
                            (SQLite + FTS5)              │
                                                  盘面因果标注
```

| 层 | 职责 | 实现 |
|---|---|---|
| **事实层** | 排盘、四化飞化、时间层、格局判定、评分 | 写死的紫微规则代码，零 LLM 参与 |
| **依据层** | 断语、古籍、课堂实盘、案例 | 紫微星图知识图谱，每条边带来源与授权 |
| **表达层** | 综合推理、三层渐进、通俗转述 | 两段式：图谱骨架先行显示，大模型精修后原地替换；无依据明说 |

## 📚 紫微星图知识图谱

上游核心资料全量摄入，构成 Agent 的推理知识依据（不是展示统计）：

| 资料 | 规模 | 授权 |
|---|---|---|
| 课堂笔记（17 集） | 26,337 条 | CC BY 4.0 |
| 倪师原话 | 1,848 条（隔离打标，默认不展示） | CC BY-NC-SA 4.0 |
| 古籍原文（骨髓赋 / 全集 / 全书） | 75 段 | 公有领域 |
| 格局知识库 | 90 个（28 条可执行判定） | MIT |
| 十四主星 × 十二宫落宫断语 | 168 节点 | 本项目整理 |
| 四化落宫效应 | 48 节点 | 本项目整理 |
| 合盘知识 / 常量表 / 名人命盘 | 15 / 22 / 11 | MIT |
| **合计** | **28,758 节点 / 35,242 边** | 分层授权，见 [LICENSES](docs/LICENSES.md) |

- SQLite + FTS5 全文检索；`graph.json` 为开源交换格式，兼容 Graphify
- 每条边标注 `EXTRACTED` / `INFERRED` 并带来源路径；商用构建一键剔除非商业原话节点
- 独立 MCP 数据服务 [ziwei-xingtu-mcp](https://github.com/mowangniu340-eng/ziwei-xingtu-mcp)：任何 Agent 接入即可查图，无需先建向量库

## 🧠 大脑：判断力是推理环境，不是规则库

代码化的是「算」，命理师的功力在「断」。详见 [方法论](docs/METHODOLOGY.md)：

- **五层骨架**：结构定界 → 动力定向（四化能量流）→ 时间定点 → 关系定性 → 校准定真
- **五项判断**：权重裁决、取象联想、应期收束、盘外信息校准、表达分寸——思考步骤与权衡维度，而非 if-else 规则表
- **案例库**：50 个「局面—推理—结论」三元组，局面检索按相似度召回、类比推理，只借推理方式不套结论
- **验证闭环**：预测账本记录断语 + 置信度 + 溯源，到期回访归因，按置信度分档统计命中率
- **双版对比**：界面内「大脑模式」开关 + 一键双版对比，好坏由实测投票判定

## 🚀 快速开始

要求 Node.js ≥ 22.5（图谱库使用内置 `node:sqlite`；更低版本自动回退 JSON 查询）。

```bash
npm install
npm test          # 18 项测试
npm run example   # 示例盘 1985-07-04 20:10 上海 男
npm run mcp       # 启动 MCP stdio server
```

**MCP 接入**（本仓库五工具：`cast_chart`、`query_graph`、`explain_node`、`path_between`、`chart_subgraph`）：

```json
{"mcpServers":{"guanxing":{"command":"node","args":["/path/to/guanxing-agent/mcp-server/server.js"]}}}
```

**大模型解读（可选）**，不配置则模板报告兜底：

| 变量 | 说明 |
|---|---|
| `ZIWEI_LLM_API_KEY` | 模型服务 API key |
| `ZIWEI_LLM_BASE_URL` | OpenAI 兼容接口地址（可选） |
| `ZIWEI_LLM_MODEL` | 模型名（可选） |
| `ZIWEI_COMMERCIAL` | `1` 时摄入构建剔除非商业原话节点 |

<details>
<summary><b>重建图谱</b></summary>

```bash
git clone --depth 1 https://github.com/Renhuai123/ziwei-doushu.git upstream
npm run build-graph                     # 种子图 + 上游全量摄入
ZIWEI_COMMERCIAL=1 npm run build-graph  # 商用构建：剔除 CC BY-NC-SA 原话
```

摄入管线只解析上游文本/JSON，不执行上游代码。仓库不含图谱数据文件：完整图谱只存 ziwei-xingtu-mcp 仓，本地 `npm run fetch-graph` 拉取生成 `graph/graph.json`（已 gitignore），图谱 Worker 代码与数据全在 ziwei-xingtu-mcp 仓，本仓只经 service binding 调用。

</details>

## ☁️ 多端部署

同一产品多端**共用同一套前端源码，只换接口层**；部署验收必须实际渲染页面。

| 端 | 说明 |
|---|---|
| Cloudflare | 主站 Worker + 独立图谱 Worker（`ziwei-xingtu-graph`，图谱内存索引、主站经 service binding 调用）+ D1（只存账号与用户数据，图谱查询不读 D1）+ Workers AI；push `main` 改 `cloudflare/**` 由 GitHub Actions 自动部署 |
| 静态排盘页 | `web/index.html` 自包含，出生信息仅浏览器本地计算 |
| MCP 服务 | 本仓库五工具 + 紫微星图独立七工具 |

手动部署：`cd cloudflare && npm install && npm run deploy`（流水线先从 ziwei-xingtu-mcp 仓部署图谱 staging 验证，再部署生产图谱与主站）。图谱由独立 Worker 内存索引提供查询，不再写入或读取 D1；D1 只承载账号与用户数据，日常部署无需重导图谱数据。

## 🗺 路线图

专业命理工具，不游戏化。完整排期见 [docs/ROADMAP.md](docs/ROADMAP.md)。

- [x] **一期 · 视觉呈现** — 排盘动画、飞星轨迹、格局徽章墙、宫位翻牌、因果光流
- [x] **二期 · 理解增强** — 大限流年时间轴、人生 K 线、吉凶热力图、双盘对照
- [x] **三期 · 合盘与分享** — 双人合盘、每日运势卡、命盘海报、问答长图
- [x] **四期 · 专业壁垒** — 定盘校正、应期推演、三派结合推理
- [x] **五期 · 推演决策** — 飞星模拟器、决策沙盘、择日助手、运势预警
- [x] **六期 · 看命人需求** — 化忌溯源、一事一断、断语鉴定、关系时间线、每日晨报
- [x] **七期 · 专业天花板** — 命理师会诊、格局活体图鉴、四化因果链、应期精确到月
- [x] **八期 · 实战与留存** — 事业地图、财运周期、健康宫位图、家族树、贵人雷达、预测账本、年度报告
- [x] **九期 · 专业向陪伴** — 情绪-运势日记、人生分叉推演、流年放映厅
- [x] **账号体系** — 登录/注册、用户单独管理、游客体验一次、新用户功能引导
- [ ] **十期 · 完善与扩展** — 格局卡牌、年度 Wrapped、命盘 PK、紫微 vs 西洋占星对照、英文版
- [ ] **大脑持续优化** — 案例扩充、局面检索精修、置信度校准，以双版对比实测为准

## 🛡 护栏

- 结论标注图谱依据，无依据明说，不编造；坏消息带转机与化解，不吓人卖货
- 健康、投资、婚嫁不作确定性断言；评分/推演保持透明规则与参考定位
- 出生信息默认不保存、不落库；海报默认不展示完整生日
- 专业判语 + 说人话双层，术语首次出现附通俗解释

## 📖 文档

| 文档 | 内容 |
|---|---|
| [docs/METHODOLOGY.md](docs/METHODOLOGY.md) | 大脑方法论：五层骨架、五项判断、案例/验证/边界体系 |
| [docs/CASES.md](docs/CASES.md) | 案例三元组库说明 |
| [docs/DESIGN.md](docs/DESIGN.md) | 总体设计 |
| [docs/GRAPH-DB.md](docs/GRAPH-DB.md) | 图谱数据库 schema、查询 API 与重建 |
| [docs/GRAPHIFY.md](docs/GRAPHIFY.md) | Graphify 摄入说明 |
| [docs/LICENSES.md](docs/LICENSES.md) | 授权分层与署名 |
| [docs/ROADMAP.md](docs/ROADMAP.md) | 开发计划与排期 |


## ❓ FAQ

**解读的依据是什么？会不会编造？**
排盘由确定性规则代码完成，星曜位置不由大模型生成；断语先查「紫微星图」知识图谱，回答标注依据出处、可展开核对原文。图谱无依据时会明说依据不足，而不是编造结论。

**为什么回答先出现一版、随后又变完整？**
这是两段式精修：先显示图谱骨架结论并标注「AI 精修中」，大模型综合推理完成后原地替换为完整解读。骨架阶段的要点与依据即可先看，不必等精修结束。

**出生信息会保存吗？**
排盘所需的出生信息默认不落库；注册用户的命盘档案、预测账本与日记保存在账号内并相互隔离，游客体验数据不保存。

**为什么临时邮箱注册不了？**
注册与绑定邮箱实行主流域名白名单（QQ、163、Gmail、Outlook、iCloud 等），临时邮箱与名单外域名会被拦截，请换常用邮箱注册。

**时辰不确定怎么办？**
可先用定盘校正功能结合已知经历反推时辰，再进行解读；真太阳时校正与晚子时换日已在排盘时自动处理。

**本地运行必须配置大模型吗？**
不必须。不配置模型时使用模板报告兜底，排盘、图谱检索与 MCP 工具均可独立运行；配置 OpenAI 兼容接口后启用大模型成文。

**可以商用吗？**
代码为 MIT；资料分层授权，倪师原话为 CC BY-NC-SA 4.0 并已隔离打标，商用构建可一键剔除非商业节点，详见 [docs/LICENSES.md](docs/LICENSES.md)。

## 💬 交流群

欢迎加入观星阁 QQ 交流群，交流使用体验、反馈问题，一起讨论紫微斗数。

- 群名：观星guanxing
- 群号：`1141564036`（在 QQ 搜索群号，或扫码加入）

<div align="center">

<img src="docs/assets/qq-group-qr.png" alt="观星阁 QQ 交流群二维码" width="240" />

</div>

## 🤝 参与贡献

欢迎 Issue 与 Pull Request：

1. Fork 本仓库，从 `main` 切出分支，命名按类型：`feature/`、`fix/`、`docs/`、`chore/`、`refactor/`；
2. 改动前先跑 `npm test`，新功能请补对应测试；
3. 提交 PR 时说明改动内容与验证方式；涉及界面的改动请附真实截图（隐去真实出生信息），不要用示意图代替；
4. 资料类贡献请注明来源与授权，无法确认授权的内容不会合入图谱。

## ⭐ Star History

[![Star History Chart](https://api.star-history.com/svg?repos=mowangniu340-eng/guanxing-agent&type=Date)](https://star-history.com/#mowangniu340-eng/guanxing-agent&Date)

## 📄 授权与致谢

本项目代码 MIT。资料分层授权（课堂笔记 CC BY 4.0、倪师原话 CC BY-NC-SA 4.0 隔离、古籍公有领域），详见 [docs/LICENSES.md](docs/LICENSES.md)。

排盘与资料参考 [Renhuai123/ziwei-doushu](https://github.com/Renhuai123/ziwei-doushu)，底层排盘库 [iztro](https://github.com/SylarLong/iztro)（MIT），知识图谱工具链参考 [Graphify-Labs/graphify](https://github.com/Graphify-Labs/graphify)（Apache-2.0）。

---

<div align="center">

**观星阁 Guanxing** · 先排一张属于你的命盘，再对着命盘对话

</div>
