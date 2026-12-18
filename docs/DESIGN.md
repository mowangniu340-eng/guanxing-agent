# 观星阁 Guanxing 设计（MVP 已实现范围）
铁律：排盘不用 LLM；断语必须有图上出处；每条边可追溯来源。
- 引擎层 engine/cast.js：真太阳时（经度差+均时差）→ 时辰/晚子时换日 → iztro 排盘 → 结构化 JSON。
- 图谱层 graph/（「紫微星图」知识图谱）：种子图程序化生成（星曜/宫位/四化/格局/主题/断语），边标 EXTRACTED/INFERRED，节点/边含 source 与 license；Graphify 兼容格式，古籍/笔记摄入见 GRAPHIFY.md。
- 工具层 mcp-server/：cast_chart、query_graph、explain_node、path_between、chart_subgraph（MCP stdio）。
- 解读层 agent/：主题分段固定结构（结论→命盘依据→图谱引用→解释→建议），模板兜底 + 可选 LLM；护栏见 prompt.md。
- 隐私：出生信息仅内存处理，不落库。
未做：合盘、流月流日、完整格局库、网页交互排盘、古籍全量摄入（需 LLM 后端）。
