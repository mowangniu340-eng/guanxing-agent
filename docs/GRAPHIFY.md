# 紫微星图 Graphify 接入说明
已验证（2026-12-18，本机 venv）：
- `pip install graphifyy`（Python 3.12 venv）安装成功；`graphify update <dir>` 对代码做 AST 抽取无需 LLM，成功生成 graph.json/graph.html/GRAPH_REPORT.md。
- 文档/古籍语义抽取需要 LLM 后端（如 GEMINI_API_KEY/GOOGLE_API_KEY 或其他已配置后端）；当前环境无可用 key，故古籍摄入未跑通——MVP 用确定性种子图 + 断语挂载先行交付。
- 本项目 `graph/graph.json` 采用 Graphify 兼容格式（nodes + links + confidence），已验证：
  `graphify path "命宫" "财帛宫" --graph graph/graph.json` 返回三方关系路径；
  `graphify explain "天机" --graph graph/graph.json` 返回节点连接。

## 后续摄入古籍/笔记
```bash
uv tool install graphifyy   # 或 pipx install graphifyy
# 配置 LLM 后端后，在 AI 助手中对 graph/corpus 运行 /graphify --update
# 抽取结果按 docs/DESIGN.md 的 schema 增量合并进 graph/graph.json（merge-graphs）
graphify merge-graphs graph/graph.json graph/corpus/graphify-out/graph.json --out graph/merged.json
```
语料目录 `graph/corpus/` 目前放本项目整理的基础文本示例；放入古籍原文（公有领域）与课堂笔记（CC BY 署名）后同法摄入。倪师原话单独打标、商用剔除。
