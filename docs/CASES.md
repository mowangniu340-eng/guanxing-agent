# 案例库（大脑第二步）

`graph/cases.json`：50 个「局面特征 - 推理过程 - 结论」三元组，是判断力的载体（见 METHODOLOGY.md）。

## 构成
- 名人盘 11 例（马云、李嘉诚、任正非、乔布斯、马斯克等）：局面=格局/星曜特征，推理=格局定调+人生轨迹校准取象，判断类型=盘外信息校准。来源 Renhuai123/ziwei-doushu `lib/ziwei/famous.ts`，MIT。
- 课堂实盘讲解 39 例：从紫微星图 26,337 条课堂笔记中筛选「口述」类、含命盘/大限/流年/化忌等实盘讲解、去重、按集分散（每集≤4）取长文本。来源倪海厦《天纪》课堂笔记，CC-BY-4.0，须署名。

## 字段
`id / title / situation{features,description} / reasoning / conclusion / judgment_type（权重裁决·取象联想·应期收束·盘外信息校准）/ source / license / graph_node（图谱节点 id，可溯源）`

## 诚实说明
种子级：名人盘推理为结构化归纳，课堂案例推理为笔记原文摘录，结论取末句断语。局面特征为关键词提取，第三步局面检索时将向量化并人工精修。倪师原话（CC-BY-NC-SA）未入案例库，商用安全。

## 局面检索（大脑第三步）
`graph/case-retrieval.js`：`extractSituationFeatures(chart)` 提取格局、四化落宫与矛盾信号（禄忌同宫/吉煞同宫/化忌冲命/忌叠忌/空宫借星/主星落陷/格局带忌）及大限流年叠加；`retrieveSimilarCases(chart,{topK,question,judgmentType})` 以加权 IDF 特征重叠召回相似案例并给出匹配特征解释；`formatCasesForPrompt()` 生成类比引用块（只借推理方式、不套结论、标注 case id 与来源授权）。已接入 `agent/interpret.js` 模板报告与 LLM 输入，提示词见 `agent/prompt.md`「相似案例类比引用」。
