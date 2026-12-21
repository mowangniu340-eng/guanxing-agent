# 观星阁 Guanxing — Cloudflare 部署包

单 Worker 服务，与 Space 最新版功能对齐：生日三段输入/点选（单人/双人合盘）→
排盘入场动画 → 命盘常驻 + 对话主体 + 功能页签（时间轴/K线/热力/双盘对照/
合盘雷达/海报）；三层渐进回答（专业判语 + 说人话 + 关键点 + 依据展开）、
盘面因果标注联动、今日/本周/本月运势时间意图、每日运势卡、命盘身份证与
合盘海报、问答长图、音效开关。出生信息仅请求内存处理，不落库。

线上：https://guanxing.mowangniu340.workers.dev
自定义域名：https://guanxing.damengmeng.us.ci

## 架构

| 层 | 实现 |
|---|---|
| 前端 | `client/` Space 同一套 React 前端，构建产物 `public/`（Static Assets + 内嵌 assets.js） |
| 排盘 | `src/cast.js`（由 `../engine/cast.js` 移植 ESM，iztro 打包进 Worker） |
| 图谱 | **D1**（SQLite + FTS5 trigram 全文索引），28,758 节点 / 35,242 边 |
| AI 分析 | Workers AI binding（`AI_MODEL` 可配），失败自动模板回退，依据仍来自图谱 |

**为什么图谱放 D1 不随 Worker**：Worker 脚本 Free 上限 3MB（压缩后）；
图谱 JSON 27MB、SQLite 49MB 都塞不下。D1 Free 有 5GB 存储，
本图谱导入后约几十 MB，绰绰有余；FTS5 trigram 支持中文子串检索。
实测 Worker 打包约 1.1MB / gzip 约 238 KiB（iztro + 全功能前端内嵌），远低于上限。
`dist/index.js` 为打包产物，随仓库分发便于无 wrangler 环境直接上传部署。

倪师原话节点（CC BY-NC-SA）已随数据导入但查询层默认隔离，永不返回。

## 部署（wrangler，一条命令）

`wrangler.toml` 已配好：Worker `guanxing`、D1 binding `DB`
（database `ziwei-xingtu`，database_id 已填）、Workers AI binding `AI`、
变量 `AI_MODEL`、Static Assets 目录 `public/`、自定义域名 route
`guanxing.damengmeng.us.ci`。图谱数据不在本仓：完整图谱存 ziwei-xingtu-mcp 仓，图谱 Worker 代码在 ziwei-xingtu-mcp 仓，流水线从该仓部署 staging 验证后部署生产图谱；图谱查询走独立 Worker 内存索引，不读 D1，D1 只存账号/用户数据，日常部署不要重跑 seed。

```bash
cd cloudflare
npm install
npx wrangler login   # 首次部署时登录 Cloudflare 账号
npm run deploy       # = 构建 client 前端 + wrangler deploy
```

部署后地址：https://guanxing.mowangniu340.workers.dev 与
https://guanxing.damengmeng.us.ci（route 已在 wrangler.toml，deploy 时
CF 自动维护 DNS 记录与证书）。

### 首次部署到新账号（D1 尚不存在时）

```bash
cd cloudflare
npm install
npx wrangler login
npx wrangler d1 create ziwei-xingtu   # 把返回的 database_id 填进 wrangler.toml
npm run build-seed                     # 生成图谱 SQL 分片（约 14MB）
npm run seed:remote                    # 导入 D1（一次性）
npm run deploy
```

## 本地验证（已实测）

```bash
npm install
npm run build-seed && npm run seed:local   # 全量导入本地 D1
npm run dev                                 # wrangler dev --local :8787
npm test                                    # 冒烟：health/cast/search/analyze
npm run dry-run                             # 打包验证
```

实测结果：本地 D1 28,758 节点 / 35,242 边 / FTS 28,758 行；
示例盘（1985-07-04 20:10 上海男）命宫天机+太阴、机月同梁；
搜「机月同梁」命中；analyze 返回结论 + 落宫 18 / 古籍 8 / 课堂笔记 10 条依据
（本地无 Workers AI 远程推理时走模板回退，线上绑定 AI 后自动 AI 成文）。

## API

- `POST /api/cast` `{date,time,gender,city}` → 命盘 JSON
- `GET /api/graph/search?q=机月同梁&limit=20` → 图谱检索（原话隔离）
- `GET /api/graph/explain?q=紫微` → 节点 + 邻居关系
- `POST /api/analyze` `{chart|birth, question, mode:'single'|'heming', chartB|birthB, history}`
  → 三层回答（专业判语/说人话/关键点含 tag·palaces·arrows 盘面标注/依据）；
  支持今天/本周/本月/今年时间意图与合盘分析
- `GET /api/daily?date=YYYY-MM-DD` / `POST /api/daily {date,chart}` → 每日运势
- `GET /api/health` → 图谱规模与 AI 绑定状态

## 免费额度与限制（以 CF 官方最新为准）

- Workers Free：10 万请求/天，脚本 3MB（压缩）。
- D1 Free：5GB 存储、每日读 500 万行/写 10 万行量级；导入是一次性的。
- Workers AI Free：每日有免费神经元额度，超量后 AI 调用失败会自动回退模板回答，不影响排盘与检索。
- 数据更新：图谱重建后重跑 `build-seed` + `seed:remote`（脚本先 DROP 再建表，全量替换）。

## 前端：与 Muse Space 版同一套代码

`client/src/` 是 Muse Space 版观星阁的同一套 React 前端（App.tsx/fortune.tsx/phase3.tsx/theme.css 原样移植，未改视觉/布局/交互/文案），只替换接口层：`client/src/api.ts` 把 Space RPC 改为 `fetch POST /api/actions`，Worker `src/actions.js` 提供与 Space actions 同结构的 castChart/analyzeTopic/explainPalace/analyzeHeming/askAgent/fortuneTimeline/dailyFortune，复用 D1 紫微星图与 Workers AI。

构建：`npm run build:client`（esbuild 打包 JS + Tailwind CLI 生成 CSS，产物内嵌 `src/assets.js` 由 Worker 托管）；`npm run build` 另做 wrangler dry-run 打包到 `dist/`。
