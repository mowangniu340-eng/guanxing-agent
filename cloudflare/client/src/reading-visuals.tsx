// 推演舞台（2026-12-20 用户拍板）：默认折叠——用户多半只看结果，
// 因果推演不占版面，点舞台头才展开。
//  展开后卡内 = 星轨七步（点步/上下步/自动播放）+ 当前步结论
//       + 主盘投影状态条 + 「证据星图」（就在当前位置，同样默认折叠，
//       点开在卡内看，另有全屏按钮）；
//  左侧主命盘照旧承接投影：每一步标注直接打主盘，不另画小命盘；
//  全屏抽屉 = 证据星图（分步展开节点与关系、点节点看原文、点宫位投影
//       主盘）+ 本步明细（四宫/四化账本分层/飞星路径/限年条件判断/
//       结论依据+三派+自检），抽屉内可切步、上下步，步与星图展开层级
//       与卡内同步。无重复文字区，查图文字/核对明细/依据清单不平铺。
// 全部数据来自既有 reasoning.plan / reasoning 依据字段，无新增外部来源。

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/* ---------- 结构化类型（与 server reasoning.plan / reasoning 对应子集） ---------- */

export interface PlanStepLike {
  key: string; name: string; focus: string; finding: string;
}
export interface LedgerEntryLike {
  layer: string; source: string; star: string; mutagen: string;
  palace: string; relation: string; stacking: string;
}
export interface FlyingPathLike {
  fromPalace: string; toPalace: string; star: string; mutagen: string;
  kind: string; corroboration: string; status: string;
}
interface SchoolVerdictLike {
  name: string; role: string; direction: string; score: number; verdict: string;
}
export interface ReadingPlanLike {
  topicLabel: string; mainPalace: string; linePalaces: string[];
  confidence: number; confidenceNote?: string;
  steps: PlanStepLike[];
  mnemonic?: string;
  priority?: string;
  questionFrame?: {
    question: string; topicLabel: string; intent: string;
    timeScope: string; verdict: string;
  } | null;
  palaceReading?: {
    mainPalace: string; theme?: string; internal: string; combined: string;
    background?: string;
    fourPalaces: { name: string; relation: string; stars: string; role: string }[];
  } | null;
  sihuaLedger?: LedgerEntryLike[];
  flyingPaths?: FlyingPathLike[];
  limitYearRelation?: {
    relation: string; decadal?: string; yearly?: string;
    verdict: string; conditional: string;
  } | null;
  conclusionBasis?: {
    theme: string; palaceStars: string; sihuaTriggers: string;
    flyingPaths: string; timeScope: string;
    verdict?: string; action?: string; boundary?: string;
  } | null;
  momentum?: {
    score: number; tone: string; axis: string; ceiling: string; 课题: string;
    strongestPalaces: string[]; weakestPalaces: string[]; verdict?: string;
  } | null;
  partnerMomentum?: { score: number; tone: string } | null;
  threeSchools?: {
    agreement: string; verdict: string; arbitration: string; focus?: string;
    sanhe: SchoolVerdictLike; feixing: SchoolVerdictLike; sihua: SchoolVerdictLike;
  } | null;
  timeOverlay?: {
    scope: string; effect: string; score?: number; rule?: string; verdict?: string;
    layers: {
      key: string; label: string; palace: string; direction: string;
      score: number; role?: string; authority?: number; verdict?: string;
    }[];
  } | null;
  signals?: { signal: string; direction: string; weight: string; layer: string; note: string }[];
  arbitration?: {
    conflicts: string[]; finalTone: string; finalScore: number; verdict?: string;
  } | null;
  verdictFrame?: { strength: string; timing: string; action: string; boundary: string } | null;
  completeness?: {
    prompt: string; complete: boolean; confidencePenalty: number; limitation: string;
    checks: { key: string; label: string; status: string; answer: string; limitation: string }[];
  } | null;
}
export interface EvidenceItemLike {
  label: string; text: string; source: string; license: string;
}
export interface EvidenceLike {
  citations: EvidenceItemLike[];
  ancient: { total: number; items: EvidenceItemLike[] };
  classNotes: { total: number; items: EvidenceItemLike[] };
  nodes: { id: string; label: string; type: string; desc: string; source: string; license: string }[];
  path: { label: string; via: string | null }[];
}

/** 一步投影到左侧主盘的标注（与 App 的 ChartAnnotation 同形子集） */
export interface StageProjection {
  focus: string;
  palaces: string[];
  stars: string[];
  marks: { palace: string; label: string; mutagen?: string }[];
  relations: { from: string; to: string; kind: string; label: string }[];
  caption: string;
}

const MUTAGEN_KIND: Record<string, string> = {
  "禄": "lu", "权": "quan", "科": "ke", "忌": "ji",
};
const STEP_SHORT = ["定问题", "定宫", "读星", "四化", "飞星", "限年", "结论"];
/** 每步对应的证据星图展开层级：0 中心 → 1 宫位 → 2 星曜四化 → 3 星团 → 4 条目 */
const STEP_REVEAL = [0, 1, 2, 2, 3, 3, 4];
const REVEAL_LABELS = ["中心主问宫", "三方四正宫位", "星曜·四化·格局", "断语·古籍·笔记星团", "条目全展开"];

/* ---------- 置信度光环 ---------- */

export function ConfidenceRing({ value, label = "置信度" }: { value: number; label?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const r = 19, c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex h-12 w-12 shrink-0 items-center justify-center"
      role="img" aria-label={`${label} ${v}%`}>
      <svg aria-hidden="true" viewBox="0 0 48 48" className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx="24" cy="24" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="4" />
        <circle cx="24" cy="24" r={r} fill="none" stroke="var(--gold)" strokeWidth="4"
          strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`}
          style={{ filter: "drop-shadow(0 0 5px color-mix(in srgb, var(--gold) 65%, transparent))" }} />
      </svg>
      <span aria-hidden="true" className="text-center leading-none">
        <span className="block text-[13px] font-black tabular-nums text-[var(--gold-bright)]">{v}%</span>
        <span className="mt-0.5 block text-[8px] tracking-[0.14em] text-[var(--dim)]">{label}</span>
      </span>
    </span>
  );
}

/* ---------- 每步投影到主盘的标注 ---------- */

export function stepProjection(plan: ReadingPlanLike, stepIdx: number): StageProjection {
  const main = plan.mainPalace;
  const four = plan.palaceReading?.fourPalaces ?? [];
  const fourNames = [...new Set([main, ...four.map((p) => p.name), ...plan.linePalaces])].slice(0, 4);
  const relLabel = (relation: string) =>
    relation === "主问宫" ? "本宫" : relation.replace(/^三合宫\d+$/, "三合");
  const fourCaption = four.length
    ? four.map((p) => `${p.name}（${relLabel(p.relation)}）`).join(" · ")
    : fourNames.join(" · ");
  const fourMarks = four.length
    ? four.map((p) => ({ palace: p.name, label: relLabel(p.relation) }))
    : [{ palace: main, label: "本宫" }];
  const trineRelations = fourNames.filter((n) => n !== main).map((n) => ({
    from: main, to: n, kind: "trine",
    label: `${main}三方四正会照${n}`,
  }));

  switch (stepIdx) {
    case 0:
      return {
        focus: main, palaces: [main], stars: [],
        marks: [{ palace: main, label: "主问宫" }], relations: [],
        caption: `主线「${plan.topicLabel}」先定主问宫 ${main}，主盘光网以它为本宫，其余宫位暂不抢主线。`,
      };
    case 1:
      return {
        focus: main, palaces: fourNames, stars: [],
        marks: fourMarks, relations: trineRelations,
        caption: `以 ${main} 为中心找三方四正：${fourCaption}，金虚线为互照。`,
      };
    case 2: {
      const stars = [...new Set(four.flatMap((p) =>
        [...p.stars.matchAll(/主星([^，；。]+)/g)]
          .flatMap((m) => (m[1] ?? "").split("、"))
          .map((s) => s.replace(/\(.*?\)|（.*?）|化[禄权科忌]/g, "").trim())
          .filter((s) => s.length >= 2 && s.length <= 3)))].slice(0, 10);
      return {
        focus: main, palaces: fourNames, stars,
        marks: fourMarks, relations: trineRelations,
        caption: `先读 ${main} 宫内星曜组合，再合看四宫：${fourCaption}。`,
      };
    }
    case 3: {
      const ledger = plan.sihuaLedger ?? [];
      const inFour = ledger.filter((e) => fourNames.includes(e.palace));
      const shown = (inFour.length ? inFour : ledger).slice(0, 8);
      return {
        focus: main,
        palaces: [...new Set([main, ...ledger.map((e) => e.palace)])].slice(0, 9),
        stars: [...new Set(ledger.map((e) => e.star))].slice(0, 10),
        marks: [
          { palace: main, label: "主问宫" },
          ...ledger.map((e) => ({
            palace: e.palace, label: `${e.layer}·${e.star}化${e.mutagen}`, mutagen: e.mutagen,
          })),
        ].slice(0, 18),
        relations: shown.map((e) => ({
          from: e.palace, to: e.palace, kind: MUTAGEN_KIND[e.mutagen] ?? "lu",
          label: `${e.layer}层${e.star}化${e.mutagen}入${e.palace}（${e.relation}）`,
        })),
        caption: ledger.length
          ? `四化账本 ${ledger.length} 条落宫同亮，徽标按禄绿、权紫、科蓝、忌红分色并标层级。`
          : "本轮无四化落宫进入账本，只亮主问宫，不硬凑信号。",
      };
    }
    case 4: {
      const paths = plan.flyingPaths ?? [];
      return {
        focus: main,
        palaces: [...new Set([main, ...paths.flatMap((p) => [p.fromPalace, p.toPalace])])].slice(0, 9),
        stars: [...new Set(paths.map((p) => p.star))].slice(0, 10),
        marks: [
          { palace: main, label: "主问宫" },
          ...paths.map((p) => ({
            palace: p.toPalace, label: `${p.star}化${p.mutagen}`, mutagen: p.mutagen,
          })),
        ].slice(0, 18),
        relations: paths.slice(0, 8).map((p) => ({
          from: p.fromPalace, to: p.toPalace,
          kind: MUTAGEN_KIND[p.mutagen] ?? "lu",
          label: `${p.fromPalace}飞${p.star}化${p.mutagen}入${p.toPalace}（${p.kind}·${p.status}）`,
        })),
        caption: paths.length
          ? `飞星 ${paths.length} 条箭头从哪来到哪里，单条不直接断。`
          : `无禄/忌飞化直入直出 ${main}，变化路径未显形，不硬断。`,
      };
    }
    case 5: {
      const layers = (plan.timeOverlay?.layers ?? []).filter((l) => l.palace);
      const rel = plan.limitYearRelation?.relation;
      return {
        focus: main,
        palaces: [...new Set([main, ...layers.map((l) => l.palace)])].slice(0, 9),
        stars: [],
        marks: [
          { palace: main, label: "主问宫" },
          ...layers.map((l) => ({ palace: l.palace, label: `${l.label}命` })),
        ].slice(0, 18),
        relations: layers.filter((l) => l.palace !== main).map((l) => ({
          from: l.palace, to: main, kind: "target",
          label: `${l.label}命落${l.palace}，指向主问宫${main}看是否触发`,
        })),
        caption: layers.length
          ? `各层命宫叠到本命盘：${layers.map((l) => `${l.label}命落${l.palace}`).join(" · ")}${rel ? `；大限流年「${rel}」` : ""}。`
          : `本轮不叠运限${rel ? `（${rel}）` : ""}，只亮主问宫，时间不越级。`,
      };
    }
    default:
      return {
        focus: main, palaces: fourNames, stars: [],
        marks: fourMarks, relations: trineRelations,
        caption: `结论收束回四宫：${fourCaption}${plan.conclusionBasis?.timeScope
          ? `；时间范围 ${plan.conclusionBasis.timeScope}` : ""}，置信度 ${Math.round(plan.confidence)}%。`,
      };
  }
}

/* ---------- 右：证据星图，分步展开节点与关系 ---------- */

type ClusterKey = "duanyu" | "ancient" | "notes" | "nodes";
const CLUSTER_META: Record<ClusterKey, { label: string; color: string; unit: string }> = {
  duanyu: { label: "断语", color: "var(--gold)", unit: "条" },
  ancient: { label: "古籍", color: "var(--ke-bright)", unit: "段" },
  notes: { label: "课堂笔记", color: "var(--quan)", unit: "条" },
  nodes: { label: "命中节点", color: "var(--gold-bright)", unit: "个" },
};

interface StarNode {
  id: string; cluster: ClusterKey | "center"; label: string;
  x: number; y: number; r: number;
  /** 展开层级：0 中心 / 1 宫位 / 2 星曜四化格局 / 3 星团 / 4 条目 */
  level: number;
  detail: string; source?: string; license?: string; count?: number;
  isHub?: boolean;
  /** 宫位节点：点选同步投影主盘 */
  palace?: string;
}
interface StarEdge {
  from: string; to: string; color: string; label: string; faint?: boolean;
}

export function EvidenceStarMap({ evidence, centerLabel, typeLabels, stepIdx,
  palaceRelations, emphasis, onPalaceNode }: {
  evidence: EvidenceLike;
  centerLabel: string;
  typeLabels?: Record<string, string>;
  /** 当前推演步：驱动默认展开层级（舞台内传；独立使用不传=全展开） */
  stepIdx?: number;
  /** 宫位 → 与主问宫的关系（本宫/对宫/三合），画在关系边上 */
  palaceRelations?: Record<string, string>;
  /** 本步强调的节点名片段（四化步强调化星、飞星步强调飞化星…），其余节点变淡 */
  emphasis?: string[];
  onPalaceNode?: (palace: string) => void;
}) {
  const [hidden, setHidden] = useState<Set<ClusterKey>>(new Set());
  const [selectedId, setSelectedId] = useState<string>("center");
  const [customDetail, setCustomDetail] = useState<StarNode | null>(null);
  // 手动展开层级覆盖步驱动层级；换步后回到步层级
  const [manualLevel, setManualLevel] = useState<number | null>(null);
  useEffect(() => { setManualLevel(null); }, [stepIdx]);
  const stepLevel = stepIdx === undefined ? 4 : (STEP_REVEAL[stepIdx] ?? 4);
  const level = manualLevel ?? stepLevel;

  const { nodes, edges, counts, hubItems } = useMemo(() => {
    const W = 720, H = 520, cx = W / 2, cy = H / 2;
    const list: StarNode[] = [{
      id: "center", cluster: "center", label: centerLabel, x: cx, y: cy, r: 27, level: 0,
      palace: centerLabel.endsWith("宫") ? centerLabel : undefined,
      detail: `查图中心「${centerLabel}」。星图随推演步一步步展开：先三方四正宫位，再星曜/四化/格局节点，再断语·古籍·课堂笔记三色星团，最后条目全展开。点任意节点看原文与出处，点宫位节点同步投影左侧主盘；下方列出全部命中节点，点名直达。`,
    }];
    const links: StarEdge[] = [];

    // 内圈：命中节点。宫位节点第 1 层展开，星曜/四化/格局第 2 层；
    // 与中心同名的宫位节点不重复画（中心即该宫）。
    const inner = evidence.nodes
      .filter((n) => !(n.type === "palace" && n.label === centerLabel))
      .slice(0, 12);
    inner.forEach((n, i) => {
      const angle = (i / Math.max(inner.length, 1)) * Math.PI * 2 - Math.PI / 2;
      const id = `node-${n.id}-${i}`;
      const isPalace = n.type === "palace";
      list.push({
        id, cluster: "nodes", label: n.label,
        x: cx + Math.cos(angle) * 152, y: cy + Math.sin(angle) * 132, r: 13,
        level: isPalace ? 1 : 2,
        palace: isPalace ? n.label : undefined,
        detail: n.desc || `图谱节点「${n.label}」（${typeLabels?.[n.type] ?? n.type}）。`,
        source: n.source, license: n.license,
      });
      links.push({
        from: "center", to: id, color: "var(--gold)", faint: !isPalace,
        label: isPalace
          ? (palaceRelations?.[n.label] ?? "三方四正")
          : (typeLabels?.[n.type] ?? n.type),
      });
    });

    // 外圈三星团：第 3 层出星团 hub（大小随命中总量对数），第 4 层展开条目小星
    const clusters: {
      key: ClusterKey; total: number; items: EvidenceItemLike[]; angle: number;
    }[] = [
      { key: "duanyu", total: evidence.citations.length, items: evidence.citations, angle: -Math.PI * 0.78 },
      { key: "ancient", total: evidence.ancient.total, items: evidence.ancient.items, angle: -Math.PI * 0.22 },
      { key: "notes", total: evidence.classNotes.total, items: evidence.classNotes.items, angle: Math.PI * 0.5 },
    ];
    const itemsByHub = new Map<string, { id: string; label: string }[]>();
    for (const c of clusters) {
      const meta = CLUSTER_META[c.key];
      const hubX = cx + Math.cos(c.angle) * 234;
      const hubY = cy + Math.sin(c.angle) * 192;
      const hubR = Math.min(34, 17 + Math.log10(c.total + 1) * 9);
      const hubId = `hub-${c.key}`;
      list.push({
        id: hubId, cluster: c.key, label: meta.label, x: hubX, y: hubY, r: hubR,
        level: 3, isHub: true, count: c.total,
        detail: c.total > 0
          ? `${meta.label}共命中 ${c.total.toLocaleString()} ${meta.unit}。星图展开前 ${Math.min(c.items.length, 7)} 条小星，全部已取回条目在下方点名看原文。`
          : `${meta.label}本轮无命中，不硬凑依据。`,
      });
      links.push({ from: "center", to: hubId, color: meta.color, label: "挂载" });
      const shownItems = c.items.slice(0, 7);
      itemsByHub.set(hubId, c.items.map((item, i) => ({
        id: i < shownItems.length ? `${c.key}-${i}` : `${c.key}-extra-${i}`,
        label: item.label,
      })));
      shownItems.forEach((item, i) => {
        const spread = shownItems.length > 1 ? (i / (shownItems.length - 1) - 0.5) * 1.9 : 0;
        const a = c.angle + spread;
        const dist = hubR + 52 + (i % 2) * 16;
        const id = `${c.key}-${i}`;
        list.push({
          id, cluster: c.key, label: item.label, level: 4,
          x: Math.max(34, Math.min(W - 34, hubX + Math.cos(a) * dist)),
          y: Math.max(30, Math.min(H - 30, hubY + Math.sin(a) * dist * 0.82)),
          r: Math.min(14, 8 + item.text.length / 60),
          detail: item.text, source: item.source, license: item.license,
        });
        links.push({ from: hubId, to: id, color: meta.color, faint: true, label: meta.label });
        // 条目标签提到内圈节点名 → 真实文字关联边
        for (const n of inner) {
          if (n.label.length >= 2 && item.label.includes(n.label)) {
            const target = list.find((x) => x.cluster === "nodes" && x.label === n.label);
            if (target) links.push({ from: id, to: target.id, color: meta.color, faint: true, label: "论及" });
            break;
          }
        }
      });
    }
    return {
      nodes: list, edges: links, hubItems: itemsByHub,
      counts: {
        duanyu: evidence.citations.length, ancient: evidence.ancient.total,
        notes: evidence.classNotes.total, nodes: evidence.nodes.length,
      } as Record<ClusterKey, number>,
    };
  }, [evidence, centerLabel, typeLabels, palaceRelations]);

  const visible = nodes.filter((n) =>
    n.level <= level && (n.cluster === "center" || !hidden.has(n.cluster)));
  const visibleIds = new Set(visible.map((n) => n.id));
  const selected = customDetail ?? nodes.find((n) => n.id === selectedId) ?? nodes[0];
  const emphasized = (n: StarNode) =>
    !emphasis?.length || n.cluster === "center" || n.isHub
    || emphasis.some((e) => e && n.label.includes(e));
  const toggle = (key: ClusterKey) => setHidden((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const pickNode = (n: StarNode) => {
    setCustomDetail(null);
    setSelectedId(n.id);
    // 点星团 hub 且条目未展开 → 展开到条目层
    if (n.isHub && level < 4) setManualLevel(4);
    if (n.palace) onPalaceNode?.(n.palace);
  };
  /** 详情卡里的条目/节点名直达：图上有节点就选中它，没有就把原文亮在详情卡 */
  const pickByLabel = (cluster: ClusterKey, label: string) => {
    const onMap = nodes.find((n) => n.cluster === cluster && n.label === label);
    if (onMap) {
      if (onMap.level > level) setManualLevel(onMap.level);
      pickNode(onMap);
      return;
    }
    if (cluster === "nodes") {
      const raw = evidence.nodes.find((n) => n.label === label);
      if (raw) setCustomDetail({
        id: `custom-${raw.id}`, cluster: "nodes", label: raw.label, x: 0, y: 0, r: 10, level: 2,
        palace: raw.type === "palace" ? raw.label : undefined,
        detail: raw.desc || `图谱节点「${raw.label}」（${typeLabels?.[raw.type] ?? raw.type}）。`,
        source: raw.source, license: raw.license,
      });
      if (raw?.type === "palace") onPalaceNode?.(raw.label);
      return;
    }
    const pool = cluster === "duanyu" ? evidence.citations
      : cluster === "ancient" ? evidence.ancient.items : evidence.classNotes.items;
    const item = pool.find((x) => x.label === label);
    if (item) setCustomDetail({
      id: `custom-${cluster}-${label}`, cluster, label: item.label, x: 0, y: 0, r: 10, level: 4,
      detail: item.text, source: item.source, license: item.license,
    });
  };

  if (evidence.citations.length + evidence.ancient.total + evidence.classNotes.total + evidence.nodes.length === 0) {
    return (
      <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-[13px] leading-6 text-[var(--dim)]">
        <span className="font-bold text-[var(--gold)]">证据星图</span>
        本轮查图无命中节点与依据，不编造出处；换个问法或点宫位再问，星图会按命中重新织网。
      </p>
    );
  }

  const selectedHubItems = selected?.isHub ? (hubItems.get(selected.id) ?? []) : [];
  const selectedCluster = selected && selected.cluster !== "center"
    ? (selected.cluster as ClusterKey) : null;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="证据星图图例，点选显示或隐藏星团">
        <span className="font-ziwei-serif mr-1 text-[14px] font-black tracking-[0.1em] text-[var(--gold-bright)]">
          证据星图
        </span>
        {(Object.keys(CLUSTER_META) as ClusterKey[]).map((key) => {
          const meta = CLUSTER_META[key];
          const off = hidden.has(key);
          return (
            <button key={key} type="button" aria-pressed={!off} onClick={() => toggle(key)}
              aria-label={`${off ? "显示" : "隐藏"}${meta.label}星团，命中 ${counts[key].toLocaleString()} ${meta.unit}`}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-bold transition-opacity ${
                off ? "border-[var(--border)] text-[var(--dim)] opacity-50"
                  : "border-[var(--border)] text-[var(--text)]"}`}>
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: meta.color, boxShadow: `0 0 7px ${meta.color}` }} />
              {meta.label} {counts[key].toLocaleString()}{meta.unit}
            </button>
          );
        })}
      </div>

      {/* 分步展开控制：层级随推演步走，也可手动一步步打开/收起 */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group"
        aria-label="证据星图展开层级控制">
        <span className="text-[11px] font-bold text-[var(--dim)]">展开</span>
        {REVEAL_LABELS.map((label, i) => (
          <button key={label} type="button" aria-pressed={level === i}
            aria-label={`证据星图展开到第${i + 1}层：${label}`}
            onClick={() => setManualLevel(i)}
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold transition-colors ${
              level === i
                ? "bg-[var(--gold)] text-[var(--on-accent)]"
                : i < level
                  ? "border border-[var(--gold)]/60 text-[var(--gold)]"
                  : "border border-[var(--border)] text-[var(--dim)]"}`}>
            {i + 1} {label}
          </button>
        ))}
        <span className="ml-auto flex gap-1">
          <button type="button" disabled={level === 0}
            onClick={() => setManualLevel(Math.max(0, level - 1))}
            aria-label="证据星图收起一层"
            className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[11px] font-bold text-[var(--dim)] disabled:opacity-40">
            收起一层
          </button>
          <button type="button" disabled={level >= 4}
            onClick={() => setManualLevel(Math.min(4, level + 1))}
            aria-label="证据星图展开一层，显示下一层节点与关系"
            className="rounded-full border border-[var(--gold)]/60 px-2.5 py-1 text-[11px] font-bold text-[var(--gold)] disabled:opacity-40">
            展开一层 →
          </button>
        </span>
      </div>

      <div className="starfield-bg relative mt-2 overflow-hidden rounded-xl border border-[var(--border)]/80 bg-[var(--deep)] [container-type:inline-size]"
        style={{ aspectRatio: "720 / 520" }}
        role="group" aria-label={`证据星图：中心${centerLabel}，已展开到${REVEAL_LABELS[level]}，断语${counts.duanyu}条、古籍${counts.ancient}段、课堂笔记${counts.notes}条、命中节点${counts.nodes}个`}>
        <svg aria-hidden="true" viewBox="0 0 720 520" className="absolute inset-0 h-full w-full">
          {edges.filter((e) => visibleIds.has(e.from) && visibleIds.has(e.to)).map((e, i) => {
            const a = nodes.find((n) => n.id === e.from);
            const b = nodes.find((n) => n.id === e.to);
            if (!a || !b) return null;
            const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - 14;
            const hot = selected && (e.from === selected.id || e.to === selected.id);
            const showLabel = hot || e.label === "挂载" || !e.faint
              || (a.cluster === "center" && b.level <= 1);
            return (
              <g key={i}>
                <path d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`} fill="none"
                  stroke={hot ? "var(--gold-bright)" : e.color}
                  strokeWidth={hot ? 2.4 : e.faint ? 1 : 2}
                  opacity={hot ? 0.95 : e.faint ? 0.3 : 0.6} strokeLinecap="round" />
                {showLabel && (
                  <text x={mx} y={my - 3} textAnchor="middle" fontSize="12"
                    fill={hot ? "var(--gold-bright)" : "var(--dim)"}
                    style={{ paintOrder: "stroke", stroke: "var(--deep)", strokeWidth: 3 }}>
                    {e.label}
                  </text>
                )}
              </g>
            );
          })}
          {/* 遍历路径高亮：path 节点按序连成金色路线（条目层展开后显示） */}
          {level >= 4 && evidence.path.length > 1 && (
            <polyline fill="none" stroke="var(--gold-bright)" strokeWidth="2.4"
              strokeDasharray="7 5" strokeLinecap="round" opacity="0.85" className="flow-line"
              points={evidence.path
                .map((p) => nodes.find((n) => n.label === p.label))
                .filter((n): n is StarNode => !!n && visibleIds.has(n.id))
                .map((n) => `${n.x},${n.y}`).join(" ")} />
          )}
        </svg>
        {visible.map((n) => {
          const on = selected?.id === n.id;
          const color = n.cluster === "center" ? "var(--gold)" : CLUSTER_META[n.cluster].color;
          const showLabel = n.cluster === "center" || n.isHub || n.cluster === "nodes";
          const dimmed = !emphasized(n) && !on;
          return (
            <button key={n.id} type="button" aria-pressed={on}
              aria-label={n.cluster === "center"
                ? `查图中心 ${n.label}，点选看说明${n.palace ? "并投影主盘" : ""}`
                : n.isHub
                  ? `${n.label}星团，命中 ${(n.count ?? 0).toLocaleString()}，点选展开条目并看说明`
                  : `${CLUSTER_META[n.cluster as ClusterKey].label}：${n.label}，点选看原文${n.palace ? "并投影主盘" : ""}`}
              onClick={() => pickNode(n)}
              className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center transition-opacity duration-500"
              style={{
                left: `${(n.x / 720) * 100}%`, top: `${(n.y / 520) * 100}%`,
                zIndex: on ? 3 : n.isHub || n.cluster === "center" ? 2 : 1,
                opacity: dimmed ? 0.38 : 1,
              }}>
              <span aria-hidden="true"
                className={`evidence-node block rounded-full transition-transform duration-300 ${on ? "scale-125" : ""}`}
                style={{
                  width: `${((n.r * 2) / 720) * 100}cqw`,
                  height: `${((n.r * 2) / 720) * 100}cqw`,
                  minWidth: 7, minHeight: 7, maxWidth: 56, maxHeight: 56,
                  background: n.cluster === "center" || n.isHub
                    ? `radial-gradient(circle at 35% 32%, var(--gold-bright), ${color} 62%, transparent 115%)`
                    : color,
                  border: on ? "2px solid var(--gold-bright)" : `1px solid ${color}`,
                  boxShadow: `0 0 ${on ? 20 : 11}px ${color}`,
                }} />
              {showLabel && (
                <span aria-hidden="true"
                  className={`pointer-events-none absolute left-1/2 top-full -translate-x-1/2 whitespace-nowrap text-[10.5px] leading-4 ${
                    on ? "font-black text-[var(--gold-bright)]" : "font-bold text-[var(--text)]/85"}`}
                  style={{ textShadow: "0 1px 5px var(--deep), 0 0 3px var(--deep)" }}>
                  {n.cluster === "nodes" && n.label.length > 4
                    ? `${n.label.slice(0, 4)}…`
                    : n.label.length > 7 ? `${n.label.slice(0, 7)}…` : n.label}
                  {n.isHub && n.count !== undefined ? ` ${n.count.toLocaleString()}` : ""}
                </span>
              )}
            </button>
          );
        })}
        {level < 4 && (
          <p aria-hidden="true"
            className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--deep)]/80 px-3 py-1 text-[11px] font-bold text-[var(--dim)]">
            已展开：{REVEAL_LABELS[level]} · 随推演步继续打开
          </p>
        )}
      </div>

      {selected && (
        <div aria-live="polite"
          className="mt-2 rounded-xl border border-[var(--gold)]/35 bg-[var(--surface)] px-3.5 py-3">
          <p className="flex flex-wrap items-center gap-2">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: selected.cluster === "center"
                  ? "var(--gold)" : CLUSTER_META[selected.cluster].color,
              }} />
            <span className="font-ziwei-serif text-[14px] font-black text-[var(--gold-bright)]">
              {selected.label}
            </span>
            <span className="rounded-full bg-[var(--surface-2)] px-1.5 py-px text-[10px] font-bold text-[var(--dim)]">
              {selected.cluster === "center" ? "查图中心"
                : selected.isHub ? `${CLUSTER_META[selected.cluster].label}星团`
                : CLUSTER_META[selected.cluster].label}
            </span>
            {selected.palace && onPalaceNode && (
              <span className="text-[11px] font-bold text-[var(--gold)]">已投影左侧主盘</span>
            )}
          </p>
          <p className="mt-1.5 text-[13px] leading-6 opacity-95">{selected.detail}</p>
          {(selected.source || selected.license) && (
            <p className="mt-1 text-[11.5px] text-[var(--dim)]">
              出处：{selected.source}{selected.license ? `，${selected.license}` : ""}
            </p>
          )}
          {/* 星团全部条目点名直达（替代旧依据清单平铺） */}
          {selected.isHub && selectedHubItems.length > 0 && selectedCluster && (
            <div className="mt-2 flex flex-wrap gap-1" role="group"
              aria-label={`${selected.label}全部已取回条目，点名看原文`}>
              {selectedHubItems.map((item) => (
                <button key={item.id} type="button"
                  onClick={() => pickByLabel(selectedCluster, item.label)}
                  aria-label={`${selected.label}条目：${item.label}，点选看原文`}
                  className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
                  {item.label.length > 14 ? `${item.label.slice(0, 14)}…` : item.label}
                </button>
              ))}
            </div>
          )}
          {/* 中心节点：全部命中节点点名直达（替代旧命中节点平铺） */}
          {selected.cluster === "center" && evidence.nodes.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1" role="group"
              aria-label="全部命中节点，点名看释义">
              {evidence.nodes.slice(0, 24).map((n) => (
                <button key={n.id} type="button"
                  onClick={() => pickByLabel("nodes", n.label)}
                  aria-label={`命中节点${n.label}（${typeLabels?.[n.type] ?? n.type}），点选看释义`}
                  className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
                  {n.label}<span className="ml-1 opacity-60">{typeLabels?.[n.type] ?? n.type}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {level >= 4 && evidence.path.length > 1 && (
        <p className="mt-2 text-[12px] leading-5 text-[var(--dim)]">
          <span className="font-bold text-[var(--gold)]">遍历路径</span>
          （星图金虚线）：
          {evidence.path.map((p) => p.label).join(" → ")}
        </p>
      )}
    </div>
  );
}

/* ---------- 全屏抽屉：证据星图「全屏」按钮打开，看得更清 ---------- */

/** 全屏层外壳：Esc / 点背景关闭，打开时锁页面滚动并聚焦面板。 */
function FullscreenDrawer({ label, onClose, children }: {
  label: string; onClose: () => void; children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="关闭全屏抽屉" onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-black/70" />
      <div ref={panelRef} tabIndex={-1}
        className="absolute inset-0 flex flex-col bg-[var(--bg)] outline-none motion-safe:animate-[drawer-in_240ms_ease-out]">
        {children}
      </div>
    </div>
  );
}

/** 证据星图折叠条：就放在当前位置，默认折叠；点条身在卡内展开/收起，
    右侧「全屏」按钮另开全屏抽屉。 */
function EvidenceEntryBar({ evidence, expanded, onToggle, onFullscreen, hint }: {
  evidence: EvidenceLike; expanded: boolean;
  onToggle: () => void; onFullscreen: () => void; hint?: string;
}) {
  const counts = `断语 ${evidence.citations.length} 条、古籍 ${evidence.ancient.total} 段、课堂笔记 ${evidence.classNotes.total.toLocaleString()} 条、命中节点 ${evidence.nodes.length} 个`;
  return (
    <div className="flex w-full items-center gap-1.5 rounded-xl border border-[var(--gold)]/45 bg-[var(--deep)] py-1.5 pl-3.5 pr-1.5 hover:border-[var(--gold)]">
      <button type="button" onClick={onToggle} aria-expanded={expanded}
        aria-label={`${expanded ? "收起" : "展开"}证据星图：${counts}${hint ? `；${hint}` : ""}`}
        className="flex min-w-0 flex-1 items-center gap-x-2.5 py-1 text-left">
        <span aria-hidden="true" className="relative flex h-6 w-6 shrink-0 items-center justify-center">
          <span className="absolute h-2.5 w-2.5 rounded-full bg-[var(--gold)] shadow-[0_0_10px_var(--gold)]" />
          <span className="absolute right-0 top-0 h-1.5 w-1.5 rounded-full bg-[var(--ke-bright)] shadow-[0_0_6px_var(--ke-bright)]" />
          <span className="absolute bottom-0 left-0 h-1.5 w-1.5 rounded-full bg-[var(--quan)] shadow-[0_0_6px_var(--quan)]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="font-ziwei-serif text-[14px] font-black tracking-[0.1em] text-[var(--gold-bright)]">
            证据星图
          </span>
          <span className="text-[12px] text-[var(--dim)]">
            {" "}断语 {evidence.citations.length} · 古籍 {evidence.ancient.total} 段
            · 课堂笔记 {evidence.classNotes.total.toLocaleString()} 条
            · 命中节点 {evidence.nodes.length} 个
            {hint && <span className="block text-[11px] sm:inline sm:before:content-['·_']">{hint}</span>}
          </span>
        </span>
        <span aria-hidden="true"
          className="shrink-0 rounded-full border border-[var(--gold)]/60 px-2.5 py-1 text-[11.5px] font-black text-[var(--gold)]">
          {expanded ? "收起 ▴" : "展开 ▾"}
        </span>
      </button>
      <button type="button" onClick={onFullscreen} aria-haspopup="dialog"
        aria-label={`全屏打开证据星图：${counts}${hint ? `；${hint}` : ""}`}
        className="shrink-0 rounded-full bg-[var(--gold)] px-2.5 py-1.5 text-[11.5px] font-black text-[var(--on-accent)]">
        全屏 ⛶
      </button>
    </div>
  );
}

/** 无 plan（概念问答等）时：同一折叠条，点开在当前位置看星图，
    「全屏」按钮另开全屏抽屉，只装证据星图。 */
export function EvidenceDrawerButton({ evidence, centerLabel, typeLabels,
  onPalaceNode, children }: {
  evidence: EvidenceLike;
  centerLabel: string;
  typeLabels?: Record<string, string>;
  onPalaceNode?: (palace: string) => void;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [inlineOpen, setInlineOpen] = useState(false);
  return (
    <div className="mt-3 max-lg:-ml-[50px]">
      <EvidenceEntryBar evidence={evidence} expanded={inlineOpen}
        onToggle={() => setInlineOpen((v) => !v)}
        onFullscreen={() => setOpen(true)} />
      {inlineOpen && !open && (
        <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
          <EvidenceStarMap evidence={evidence} centerLabel={centerLabel}
            typeLabels={typeLabels} onPalaceNode={onPalaceNode} />
          {children}
        </div>
      )}
      {open && createPortal(
        <FullscreenDrawer label={`证据星图全屏抽屉，中心${centerLabel}`}
          onClose={() => setOpen(false)}>
          <header className="flex items-center gap-3 border-b border-[var(--border)] px-4 pb-3 pt-safe sm:px-6">
            <div className="min-w-0 flex-1 pt-3">
              <h2 className="font-ziwei-serif text-[17px] font-black tracking-[0.12em] text-[var(--gold-bright)]">
                证据星图
                <span className="ml-2 align-middle text-[12px] font-bold tracking-normal text-[var(--dim)]">
                  中心 {centerLabel} · 点节点看原文，点宫位投影主盘
                </span>
              </h2>
            </div>
            <button type="button" onClick={() => setOpen(false)}
              aria-label="关闭证据星图全屏抽屉，回到对话"
              className="mt-3 shrink-0 rounded-full border border-[var(--gold)]/60 px-3.5 py-1.5 text-[13px] font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)]">
              关闭 ✕
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 pb-safe sm:px-6">
            <div className="mx-auto max-w-5xl">
              <EvidenceStarMap evidence={evidence} centerLabel={centerLabel}
                typeLabels={typeLabels} onPalaceNode={onPalaceNode} />
              {children}
            </div>
          </div>
        </FullscreenDrawer>,
        document.body)}
    </div>
  );
}

/* ---------- 推演舞台：默认折叠，展开后卡内星轨+当前步结论+证据星图 ---------- */

const FOCUS_STYLE: Record<string, string> = {
  "主看": "bg-[var(--gold)] text-[var(--on-accent)]",
  "旁证": "bg-[var(--surface-2)] text-[var(--dim)]",
  "略过": "bg-[var(--surface-2)] text-[var(--dim)] line-through",
};
const DIR_STYLE: Record<string, string> = {
  "利好": "bg-[var(--ke)] text-white", "阻力": "bg-[var(--vermillion)] text-white",
  "中性": "bg-[var(--surface-2)] text-[var(--dim)]", "交战": "bg-[var(--surface-2)] text-[var(--gold)]",
};

export function DeductionStage({ plan, evidence, centerLabel, typeLabels, facts,
  brainVerdicts, sections, onProjectStep, onProjectPalaces, onProjectFly,
  onPickSection, onShowChart }: {
  plan: ReadingPlanLike;
  evidence: EvidenceLike;
  centerLabel: string;
  typeLabels?: Record<string, string>;
  /** 命盘事实（归位到第 3 步读星面板，不再平铺） */
  facts?: string[];
  brainVerdicts?: string[];
  /** 回答要点（第 7 步回链：点要点主盘与星图同步） */
  sections?: { heading: string; verdict: string }[];
  onProjectStep?: (stepIdx: number, proj: StageProjection) => void;
  onProjectPalaces?: (heading: string, palaces: string[]) => void;
  onProjectFly?: (path: FlyingPathLike) => void;
  onPickSection?: (sectionIdx: number) => void;
  onShowChart?: () => void;
}) {
  const steps = plan.steps.slice(0, 7);
  const [selected, setSelected] = useState(() => {
    const firstMain = steps.findIndex((s, i) => i > 0 && s.focus === "主看");
    return firstMain >= 0 ? firstMain : Math.min(1, steps.length - 1);
  });
  const [projectedStep, setProjectedStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [ledgerLayer, setLedgerLayer] = useState<string>("全部");
  const [openCheck, setOpenCheck] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // 舞台与证据星图都默认折叠：先给结果，因果来源点开才看
  const [stageOpen, setStageOpen] = useState(false);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const sel = Math.min(selected, steps.length - 1);
  const step = steps[sel];
  const proj = useMemo(() => stepProjection(plan, sel), [plan, sel]);

  const goStep = (i: number, project = true) => {
    const next = Math.max(0, Math.min(steps.length - 1, i));
    setSelected(next);
    if (project && onProjectStep) {
      onProjectStep(next, stepProjection(plan, next));
      setProjectedStep(next);
    }
  };
  // 自动播放推演：从当前步（或第一步）逐个走完七步，每步投影主盘+展开星图
  const playRef = useRef<number | null>(null);
  useEffect(() => {
    if (!playing) return;
    playRef.current = window.setInterval(() => {
      setSelected((cur) => {
        if (cur >= steps.length - 1) {
          setPlaying(false);
          return cur;
        }
        const next = cur + 1;
        onProjectStep?.(next, stepProjection(plan, next));
        setProjectedStep(next);
        return next;
      });
    }, 2800);
    return () => { if (playRef.current) window.clearInterval(playRef.current); };
  }, [playing, plan, steps.length, onProjectStep]);
  const togglePlay = () => {
    if (playing) { setPlaying(false); return; }
    const start = sel >= steps.length - 1 ? 0 : sel;
    goStep(start);
    setPlaying(true);
  };

  const points = steps.map((_, i) => {
    const t = steps.length > 1 ? i / (steps.length - 1) : 0.5;
    return { x: 7 + t * 86, y: 78 - Math.sin(Math.PI * t) * 52 };
  });
  const arcPath = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

  const palaceRelations = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of plan.palaceReading?.fourPalaces ?? [])
      map[p.name] = p.relation === "主问宫" ? "本宫"
        : p.relation.replace(/^三合宫\d+$/, "三合");
    return map;
  }, [plan]);
  // 本步在证据星图里强调的节点：四化步强调化星、飞星步强调飞化星、
  // 限年步强调各层命宫，结论步全亮
  const emphasis = useMemo(() => {
    if (sel === 3) return (plan.sihuaLedger ?? []).map((e) => `${e.star}化${e.mutagen}`);
    if (sel === 4) return (plan.flyingPaths ?? []).flatMap((p) => [p.star, p.fromPalace, p.toPalace]);
    if (sel === 5) return (plan.timeOverlay?.layers ?? []).map((l) => l.palace);
    return undefined;
  }, [sel, plan]);

  const ledger = plan.sihuaLedger ?? [];
  const ledgerLayers = [...new Set(ledger.map((e) => e.layer))];
  const shownLedger = ledgerLayer === "全部"
    ? ledger : ledger.filter((e) => e.layer === ledgerLayer);
  const four = plan.palaceReading?.fourPalaces ?? [];

  return (
    <section aria-label={`推演舞台：实际看盘七步，主问宫${plan.mainPalace}，置信度${Math.round(plan.confidence)}%，默认折叠，点开看七步推演与证据星图`}
      className={`mt-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 max-lg:-ml-[50px] ${stageOpen ? "py-3.5" : "py-2.5"}`}>
      {/* 舞台头即折叠开关：标题 + 主线 + 置信环，默认折叠只留这一条 */}
      <button type="button" aria-expanded={stageOpen}
        aria-label={`${stageOpen ? "收起" : "展开"}推演舞台：主线「${plan.topicLabel}」，主问宫${plan.mainPalace}，置信度${Math.round(plan.confidence)}%，七步因果推演与证据星图`}
        onClick={() => { if (stageOpen) setPlaying(false); setStageOpen((v) => !v); }}
        className="flex w-full items-center gap-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block font-ziwei-serif text-[15px] font-black tracking-[0.12em] text-[var(--gold-bright)]">
            推演舞台
            <span className="ml-2 align-middle text-[11px] font-bold tracking-normal text-[var(--dim)]">
              七步因果推演 · 证据星图
            </span>
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--dim)]">
            <span className="rounded-full border border-[var(--gold)]/50 px-2 py-0.5 font-bold text-[var(--gold)]">
              主线「{plan.topicLabel}」
            </span>
            <span>主问宫 {plan.mainPalace}</span>
            {stageOpen && (
              <>
                <span aria-hidden="true">·</span>
                <span>点任意一步投影左侧主盘，证据星图在下方点开或全屏看</span>
              </>
            )}
          </span>
        </span>
        <ConfidenceRing value={plan.confidence} />
        <span aria-hidden="true"
          className={`shrink-0 rounded-full px-2.5 py-1.5 text-[11.5px] font-black ${
            stageOpen
              ? "border border-[var(--gold)]/60 text-[var(--gold)]"
              : "bg-[var(--gold)] text-[var(--on-accent)]"}`}>
          {stageOpen ? "收起 ▴" : "展开推演 ▾"}
        </span>
      </button>

      {stageOpen && (<>

      {/* 主盘投影状态条 */}
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[var(--gold)]/30 bg-[var(--surface)] px-3 py-2"
        aria-live="polite">
        <span className="shrink-0 rounded-full bg-[var(--gold)] px-2 py-0.5 text-[11px] font-black text-[var(--on-accent)]">
          主盘投影 · 第{sel + 1}步{STEP_SHORT[sel] ?? ""}
        </span>
        <span className="min-w-0 flex-1 basis-48 text-[12px] leading-5 text-[var(--dim)]">{proj.caption}</span>
        {projectedStep !== sel && onProjectStep && (
          <button type="button" onClick={() => goStep(sel)}
            aria-label={`把第${sel + 1}步投影到左侧主命盘`}
            className="shrink-0 rounded-full border border-[var(--gold)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--gold)]">
            投影到主盘
          </button>
        )}
        {onShowChart && (
          <button type="button" onClick={onShowChart}
            aria-label="滚动到左侧主命盘看投影标注"
            className="shrink-0 rounded-full border border-[var(--border)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--dim)]">
            在主盘看
          </button>
        )}
      </div>

      <div className="mt-3">
        {/* 卡内：星轨七步 + 当前步结论 + 证据星图（默认折叠） */}
        <div className="min-w-0">
          <div className="starfield-bg relative h-[132px] overflow-hidden rounded-xl border border-[var(--border)]/80 bg-[var(--deep)]"
            role="group" aria-label="实际看盘七步星轨，点选每一步投影主盘并展开证据">
            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full">
              <path d={arcPath(points)} fill="none" stroke="var(--border)" strokeWidth="1.6"
                vectorEffect="non-scaling-stroke" strokeLinecap="round" />
              <path d={arcPath(points)} fill="none" stroke="var(--gold)" strokeWidth="1.6"
                vectorEffect="non-scaling-stroke" strokeLinecap="round" opacity="0.55"
                className="star-track-flow" />
              <path d={arcPath(points.slice(0, sel + 1))} fill="none" stroke="var(--gold-bright)"
                strokeWidth="2.6" vectorEffect="non-scaling-stroke" strokeLinecap="round"
                style={{ filter: "drop-shadow(0 0 5px color-mix(in srgb, var(--gold) 80%, transparent))" }} />
            </svg>
            {steps.map((s, i) => {
              const p = points[i] ?? { x: 50, y: 50 };
              const on = i === sel;
              const done = i < sel;
              const skipped = s.focus === "略过";
              return (
                <button key={s.key} type="button" aria-pressed={on}
                  aria-label={`第${i + 1}步 ${s.name}（${s.focus}），点选投影左侧主盘并展开该步证据`}
                  onClick={() => { setPlaying(false); goStep(i); }}
                  className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}>
                  <span aria-hidden="true"
                    className={`relative flex items-center justify-center rounded-full font-black tabular-nums transition-all duration-300 ${
                      on
                        ? "star-node-selected h-9 w-9 bg-[var(--gold)] text-[15px] text-[var(--on-accent)] shadow-[0_0_18px_color-mix(in_srgb,var(--gold)_75%,transparent)]"
                        : done
                          ? "h-6 w-6 bg-[color-mix(in_srgb,var(--gold)_72%,var(--surface))] text-[11px] text-[var(--on-accent)]"
                          : skipped
                            ? "h-5 w-5 border border-dashed border-[var(--dim)]/70 bg-[var(--surface)] text-[10px] text-[var(--dim)] opacity-70"
                            : s.focus === "主看"
                              ? "h-6 w-6 border-2 border-[var(--gold)] bg-[var(--surface)] text-[11px] text-[var(--gold-bright)]"
                              : "h-5 w-5 border border-[var(--dim)]/80 bg-[var(--surface)] text-[10px] text-[var(--dim)]"}`}>
                    {i + 1}
                  </span>
                  <span aria-hidden="true"
                    className={`absolute left-1/2 top-full -translate-x-1/2 whitespace-nowrap text-[11px] leading-4 ${
                      on ? "font-black text-[var(--gold-bright)]" : "font-bold text-[var(--dim)]"}`}>
                    {STEP_SHORT[i] ?? s.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 步控制：上一步 / 推演播放 / 下一步 */}
          <div className="mt-2 flex items-center gap-1.5" role="group" aria-label="推演步进控制">
            <button type="button" disabled={sel === 0}
              onClick={() => { setPlaying(false); goStep(sel - 1); }} aria-label="推演上一步"
              className="rounded-full border border-[var(--border)] px-3 py-1.5 text-[12px] font-bold text-[var(--dim)] disabled:opacity-40">
              ← 上一步
            </button>
            <button type="button" onClick={togglePlay} aria-pressed={playing}
              aria-label={playing ? "暂停推演播放" : "自动播放推演：七步逐个投影主盘并展开证据星图"}
              className={`flex-1 rounded-full px-3 py-1.5 font-ziwei-serif text-[13px] font-black tracking-[0.14em] ${
                playing
                  ? "border border-[var(--gold)] text-[var(--gold)]"
                  : "bg-[var(--gold)] text-[var(--on-accent)]"}`}>
              {playing ? "❚❚ 暂停推演" : sel >= steps.length - 1 ? "↺ 从头推演" : "▶ 推演播放"}
            </button>
            <button type="button" disabled={sel >= steps.length - 1}
              onClick={() => { setPlaying(false); goStep(sel + 1); }} aria-label="推演下一步"
              className="rounded-full border border-[var(--border)] px-3 py-1.5 text-[12px] font-bold text-[var(--dim)] disabled:opacity-40">
              下一步 →
            </button>
          </div>

          {/* 当前步结论：本步明细在全屏抽屉，证据星图在下方折叠条 */}
          {step && (
            <div aria-live="polite"
              className="mt-2.5 rounded-xl border border-[var(--gold)]/35 bg-[var(--surface)] px-3.5 py-3">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-ziwei-serif text-[15px] font-black tracking-[0.06em] text-[var(--gold-bright)]">
                  {sel + 1} · {step.name}
                </span>
                <span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${FOCUS_STYLE[step.focus] ?? ""}`}>
                  {step.focus}
                </span>
                <span className="ml-auto text-[11px] text-[var(--dim)]">
                  星图展开：{REVEAL_LABELS[STEP_REVEAL[sel] ?? 4]}
                </span>
              </p>
              <p className="mt-2 text-[13.5px] leading-7 opacity-95">{step.finding}</p>
              {brainVerdicts?.[sel] && (
                <p className="mt-2 border-t border-[var(--border)]/70 pt-2 text-[13px] leading-6">
                  <span className="font-bold text-[var(--gold)]">大脑判语</span>　{brainVerdicts[sel]}
                </p>
              )}
            </div>
          )}

          {/* 证据星图：就在当前位置，默认折叠，点开在卡内看；
              全屏按钮另开抽屉（本步明细同在抽屉内） */}
          <div className="mt-2.5">
            <EvidenceEntryBar evidence={evidence} expanded={evidenceOpen}
              onToggle={() => setEvidenceOpen((v) => !v)}
              onFullscreen={() => { setPlaying(false); setDrawerOpen(true); }}
              hint={`星图展开到「${REVEAL_LABELS[STEP_REVEAL[sel] ?? 4]}」· 全屏含本步明细`} />
            {evidenceOpen && !drawerOpen && (
              <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
                <EvidenceStarMap evidence={evidence} centerLabel={centerLabel}
                  typeLabels={typeLabels} stepIdx={sel}
                  palaceRelations={palaceRelations} emphasis={emphasis}
                  onPalaceNode={onProjectPalaces
                    ? (palace) => onProjectPalaces(
                        palace === plan.mainPalace ? `主问宫 · ${palace}` : `证据星图 · ${palace}`,
                        [palace, plan.mainPalace])
                    : undefined} />
                <p className="mt-2 text-[11px] leading-4 text-[var(--dim)]">
                  资料源：Renhuai123/ziwei-doushu——课堂笔记 CC BY 4.0 署名、古籍为公有领域；倪师原话（CC BY-NC-SA）已隔离不展示。
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
      </>)}

      {/* 全屏抽屉：证据星图 + 本步明细，步与卡内同步 */}
      {drawerOpen && createPortal(
        <FullscreenDrawer
          label={`证据星图全屏抽屉：第${sel + 1}步${step?.name ?? ""}，主问宫${plan.mainPalace}`}
          onClose={() => setDrawerOpen(false)}>
          <header className="border-b border-[var(--border)] px-4 pb-3 pt-safe sm:px-6">
            <div className="flex items-center gap-3 pt-3">
              <div className="min-w-0 flex-1">
                <h2 className="font-ziwei-serif text-[17px] font-black tracking-[0.12em] text-[var(--gold-bright)]">
                  证据星图
                  <span className="block text-[12px] font-bold tracking-normal text-[var(--dim)] sm:ml-2 sm:inline">
                    第{sel + 1}步 · {step?.name} · 主问宫 {plan.mainPalace}
                  </span>
                </h2>
                <p className="mt-0.5 truncate text-[11.5px] text-[var(--dim)]" aria-live="polite">
                  主盘投影：{proj.caption}
                </p>
              </div>
              {onShowChart && (
                <button type="button"
                  onClick={() => { setDrawerOpen(false); onShowChart(); }}
                  aria-label="关闭抽屉，滚动到左侧主命盘看投影标注"
                  className="shrink-0 rounded-full border border-[var(--border)] px-3 py-1.5 text-[12.5px] font-bold text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
                  在主盘看
                </button>
              )}
              <button type="button" onClick={() => setDrawerOpen(false)}
                aria-label="关闭证据星图全屏抽屉，回到对话"
                className="shrink-0 rounded-full border border-[var(--gold)]/60 px-3.5 py-1.5 text-[13px] font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)]">
                关闭 ✕
              </button>
            </div>
            {/* 抽屉内切步：与卡内星轨同一状态，星图展开层级随步走 */}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5"
              role="group" aria-label="抽屉内推演步切换">
              <button type="button" disabled={sel === 0}
                onClick={() => goStep(sel - 1)} aria-label="抽屉内推演上一步"
                className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[12px] font-bold text-[var(--dim)] disabled:opacity-40">
                ← 上一步
              </button>
              {steps.map((s, i) => (
                <button key={s.key} type="button" aria-pressed={i === sel}
                  aria-label={`抽屉内切到第${i + 1}步 ${s.name}（${s.focus}），投影主盘并展开该步证据`}
                  onClick={() => goStep(i)}
                  className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${
                    i === sel
                      ? "bg-[var(--gold)] text-[var(--on-accent)]"
                      : s.focus === "主看"
                        ? "border border-[var(--gold)]/60 text-[var(--gold)]"
                        : "border border-[var(--border)] text-[var(--dim)]"}`}>
                  {i + 1} {STEP_SHORT[i] ?? s.name}
                </button>
              ))}
              <button type="button" disabled={sel >= steps.length - 1}
                onClick={() => goStep(sel + 1)} aria-label="抽屉内推演下一步"
                className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[12px] font-bold text-[var(--dim)] disabled:opacity-40">
                下一步 →
              </button>
              <span className="ml-auto hidden text-[11px] text-[var(--dim)] sm:inline">
                点宫位节点投影左侧主盘，关抽屉即可看
              </span>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 pb-safe sm:px-6">
            <div className="mx-auto grid max-w-6xl items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              {/* 左：本步明细（原步面板确定性内容，全部归位到抽屉；
                  手机端星图在前、明细在后，桌面左明细右星图） */}
              <div className="order-2 min-w-0 rounded-xl border border-[var(--gold)]/35 bg-[var(--surface)] px-3.5 py-3 lg:order-1"
                aria-live="polite">
                {step && (
                  <>
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-ziwei-serif text-[15px] font-black tracking-[0.06em] text-[var(--gold-bright)]">
                        {sel + 1} · {step.name}
                      </span>
                      <span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${FOCUS_STYLE[step.focus] ?? ""}`}>
                        {step.focus}
                      </span>
                      <span className="ml-auto text-[11px] text-[var(--dim)]">
                        本步明细
                      </span>
                    </p>
                    <p className="mt-2 text-[13.5px] leading-7 opacity-95">{step.finding}</p>
                    {brainVerdicts?.[sel] && (
                      <p className="mt-2 border-t border-[var(--border)]/70 pt-2 text-[13px] leading-6">
                        <span className="font-bold text-[var(--gold)]">大脑判语</span>　{brainVerdicts[sel]}
                      </p>
                    )}
                  </>
                )}

              {/* 第 1 步：问题框架 + 全盘背景校准 + 口诀 */}
              {sel === 0 && (
                <div className="mt-2.5 space-y-2 border-t border-[var(--border)]/70 pt-2.5 text-[12.5px] leading-6">
                  {plan.questionFrame && (
                    <p>
                      <span className="font-bold text-[var(--gold)]">问题框架</span>
                      <span className="text-[var(--dim)]">
                        {" "}{plan.questionFrame.intent} · 时间范围 {plan.questionFrame.timeScope}
                      </span>
                      <span className="block opacity-90">{plan.questionFrame.verdict}</span>
                    </p>
                  )}
                  {plan.momentum && (
                    <p className="text-[var(--dim)]">
                      <span className="font-bold text-[var(--gold)]">全盘背景校准</span>
                      {" "}{plan.momentum.tone}（{plan.momentum.score > 0 ? "+" : ""}{plan.momentum.score}）
                      {plan.partnerMomentum && ` · 乙方${plan.partnerMomentum.tone}`}
                      <span className="block">{plan.momentum.axis}。上限：{plan.momentum.ceiling}。课题：{plan.momentum.课题}。</span>
                      <span className="block text-[11.5px]">
                        强宫 {plan.momentum.strongestPalaces.join("、")} · 弱宫 {plan.momentum.weakestPalaces.join("、")}（只校准上限，不抢主线）
                      </span>
                    </p>
                  )}
                  {plan.mnemonic && (
                    <p className="rounded-lg bg-[var(--bg)] px-3 py-2 text-[12px] font-bold leading-5 text-[var(--gold)]">
                      口诀：{plan.mnemonic}
                    </p>
                  )}
                </div>
              )}

              {/* 第 2 步：四宫节点（点宫位投影主盘） */}
              {sel === 1 && four.length > 0 && (
                <div className="mt-2.5 border-t border-[var(--border)]/70 pt-2.5">
                  <div className="grid gap-1.5 sm:grid-cols-2" role="group"
                    aria-label="三方四正四宫，点宫位投影左侧主盘">
                    {four.map((p) => (
                      <button key={`${p.relation}-${p.name}`} type="button"
                        onClick={() => onProjectPalaces?.(
                          `${p.relation} · ${p.name}`, [p.name, plan.mainPalace])}
                        aria-label={`${p.relation}${p.name}：${p.stars}，点选投影主盘`}
                        className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-left hover:border-[var(--gold)]/70">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-[var(--gold)] px-1.5 py-px text-[10px] font-black text-[var(--on-accent)]">
                            {p.relation}
                          </span>
                          <span className="font-ziwei-serif text-[13px] font-black text-[var(--gold-bright)]">{p.name}</span>
                        </span>
                        <span className="mt-1 block text-[11.5px] leading-5 opacity-90">{p.stars}</span>
                        <span className="block text-[11px] leading-4 text-[var(--dim)]">{p.role}</span>
                      </button>
                    ))}
                  </div>
                  {plan.palaceReading?.background && (
                    <p className="mt-2 text-[12px] leading-5 text-[var(--dim)]">
                      夹宫旁证：{plan.palaceReading.background}
                    </p>
                  )}
                </div>
              )}

              {/* 第 3 步：宫内组合 + 四宫合看 + 命盘事实 */}
              {sel === 2 && plan.palaceReading && (
                <div className="mt-2.5 space-y-2 border-t border-[var(--border)]/70 pt-2.5 text-[12.5px] leading-6">
                  <p><span className="font-bold text-[var(--gold)]">宫内组合</span>　{plan.palaceReading.internal}</p>
                  <ul className="space-y-1">
                    {four.map((p) => (
                      <li key={`${p.relation}-${p.name}`}>
                        <button type="button"
                          onClick={() => onProjectPalaces?.(`${p.relation} · ${p.name}`, [p.name, plan.mainPalace])}
                          aria-label={`${p.relation}${p.name}星曜组合，点选投影主盘`}
                          className="mr-1.5 rounded-full bg-[var(--surface-2)] px-1.5 py-px text-[10px] font-bold text-[var(--gold)]">
                          {p.relation} · {p.name}
                        </button>
                        <span className="opacity-90">{p.stars}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[var(--dim)]">
                    <span className="font-bold text-[var(--gold)]">四宫合看</span>　{plan.palaceReading.combined}
                  </p>
                  {facts && facts.length > 0 && (
                    <p className="text-[11.5px] leading-5 text-[var(--dim)]">
                      <span className="font-bold text-[var(--gold)]">命盘事实</span>
                      {" "}{facts.slice(0, 6).join("；")}
                    </p>
                  )}
                </div>
              )}

              {/* 第 4 步：四化账本分层（点条目投影落宫） */}
              {sel === 3 && (
                <div className="mt-2.5 border-t border-[var(--border)]/70 pt-2.5">
                  {ledger.length === 0 ? (
                    <p className="text-[12.5px] leading-6 text-[var(--dim)]">
                      本轮无四化落宫进入账本，不硬凑信号。
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-1" role="group" aria-label="四化账本按层级筛选">
                        {["全部", ...ledgerLayers].map((layer) => (
                          <button key={layer} type="button" aria-pressed={ledgerLayer === layer}
                            aria-label={`四化账本只看${layer}层`}
                            onClick={() => setLedgerLayer(layer)}
                            className={`rounded-full px-2.5 py-1 text-[11.5px] font-bold ${
                              ledgerLayer === layer
                                ? "bg-[var(--gold)] text-[var(--on-accent)]"
                                : "border border-[var(--border)] text-[var(--dim)]"}`}>
                            {layer}{layer === "全部" ? ` ${ledger.length}` : `层 ${ledger.filter((e) => e.layer === layer).length}`}
                          </button>
                        ))}
                      </div>
                      <ul className="mt-2 space-y-1" aria-label="四化账本条目，点条目投影落宫到主盘">
                        {shownLedger.map((e, i) => (
                          <li key={`${e.layer}-${e.star}-${e.mutagen}-${i}`}>
                            <button type="button"
                              onClick={() => onProjectPalaces?.(
                                `${e.layer}层${e.star}化${e.mutagen}入${e.palace}`,
                                [e.palace, plan.mainPalace])}
                              aria-label={`${e.layer}层${e.star}化${e.mutagen}入${e.palace}，${e.relation}，点选投影主盘`}
                              className="w-full rounded-lg border border-[var(--border)]/70 bg-[var(--bg)] px-2.5 py-1.5 text-left text-[12px] leading-5 hover:border-[var(--gold)]/70">
                              <span className="font-bold">{e.layer}层</span>
                              <span className="opacity-95"> {e.star}化{e.mutagen}入{e.palace}</span>
                              <span className="block text-[11px] text-[var(--dim)]">
                                {e.source}；{e.relation}；{e.stacking}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}

              {/* 第 5 步：飞星路径（点条目主盘画单条箭头） */}
              {sel === 4 && (
                <div className="mt-2.5 border-t border-[var(--border)]/70 pt-2.5">
                  {(plan.flyingPaths ?? []).length === 0 ? (
                    <p className="text-[12.5px] leading-6 text-[var(--dim)]">
                      无禄/忌飞化直入直出{plan.mainPalace}，变化路径未显形，不硬断。
                    </p>
                  ) : (
                    <ul className="space-y-1" aria-label="飞星路径，点条目在主盘画该条飞化箭头">
                      {(plan.flyingPaths ?? []).map((p, i) => (
                        <li key={`${p.fromPalace}-${p.star}-${p.toPalace}-${i}`}>
                          <button type="button" onClick={() => onProjectFly?.(p)}
                            aria-label={`飞星${p.fromPalace}飞${p.star}化${p.mutagen}入${p.toPalace}，${p.status}，点选在主盘画箭头`}
                            className="w-full rounded-lg border border-[var(--border)]/70 bg-[var(--bg)] px-2.5 py-1.5 text-left text-[12px] leading-5 hover:border-[var(--gold)]/70">
                            <span className="mr-1.5 rounded-full bg-[var(--surface-2)] px-1.5 py-px text-[10px] font-bold text-[var(--gold)]">
                              {p.status}
                            </span>
                            <span className="opacity-95">
                              {p.fromPalace}飞{p.star}化{p.mutagen}入{p.toPalace}
                            </span>
                            <span className="block text-[11px] text-[var(--dim)]">
                              {p.kind}；{p.corroboration}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* 第 6 步：限年叠宫 + 呼应/冲突条件判断 */}
              {sel === 5 && (
                <div className="mt-2.5 space-y-2 border-t border-[var(--border)]/70 pt-2.5 text-[12.5px] leading-6">
                  {plan.timeOverlay && (
                    <>
                      <p className="text-[12px] font-bold text-[var(--gold)]">
                        叠运 · {plan.timeOverlay.scope} · {plan.timeOverlay.effect}
                        {plan.timeOverlay.score !== undefined
                          && `（净触发 ${plan.timeOverlay.score > 0 ? "+" : ""}${plan.timeOverlay.score}）`}
                      </p>
                      <ul className="space-y-1" aria-label="各层命宫叠加，点层投影主盘">
                        {plan.timeOverlay.layers.map((l) => (
                          <li key={l.key}>
                            <button type="button" disabled={!l.palace}
                              onClick={() => l.palace && onProjectPalaces?.(
                                `${l.label}命落${l.palace}`, [l.palace, plan.mainPalace])}
                              aria-label={`${l.label}层${l.role ?? ""}，命落${l.palace || "未定"}，${l.direction}，点选投影主盘`}
                              className="w-full rounded-lg border border-[var(--border)]/70 bg-[var(--bg)] px-2.5 py-1.5 text-left text-[12px] leading-5 hover:border-[var(--gold)]/70 disabled:opacity-60">
                              <span className={`mr-1.5 rounded-full px-1.5 py-px text-[10px] font-bold ${DIR_STYLE[l.direction] ?? DIR_STYLE["中性"]}`}>
                                {l.label} · {l.direction} {l.score > 0 ? "+" : ""}{l.score}
                                {l.authority !== undefined ? ` · 权重×${l.authority}` : ""}
                              </span>
                              <span className="opacity-95">{l.role}{l.palace ? ` · 命落${l.palace}` : ""}</span>
                              {l.verdict && <span className="block text-[11px] text-[var(--dim)]">{l.verdict}</span>}
                            </button>
                          </li>
                        ))}
                      </ul>
                      {plan.timeOverlay.rule && (
                        <p className="text-[11.5px] leading-5 text-[var(--dim)]">{plan.timeOverlay.rule}</p>
                      )}
                    </>
                  )}
                  {plan.limitYearRelation && (
                    <div className="rounded-lg border border-[var(--gold)]/40 bg-[var(--bg)] px-3 py-2.5"
                      aria-label="大限流年呼应冲突条件判断">
                      <p className="text-[12px] font-bold text-[var(--gold)]">
                        大限 × 流年 · {plan.limitYearRelation.relation}
                      </p>
                      <p className="mt-1 opacity-95">{plan.limitYearRelation.verdict}</p>
                      <p className="text-[12px] text-[var(--dim)]">
                        <span className="font-bold text-[var(--gold)]">条件判断</span>
                        {" "}{plan.limitYearRelation.conditional}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* 第 7 步：结论连依据 + 三派裁决 + 信号 + 自检 + 要点回链 */}
              {sel === 6 && (
                <div className="mt-2.5 space-y-3 border-t border-[var(--border)]/70 pt-2.5 text-[12.5px] leading-6">
                  {plan.conclusionBasis && (
                    <ul className="space-y-1" aria-label="结论连依据">
                      {([
                        ["主题", plan.conclusionBasis.theme],
                        ["宫位星曜", plan.conclusionBasis.palaceStars],
                        ["四化引动", plan.conclusionBasis.sihuaTriggers],
                        ["飞星路径", plan.conclusionBasis.flyingPaths],
                        ["时间范围", plan.conclusionBasis.timeScope],
                      ] as const).map(([label, value]) => (
                        <li key={label}>
                          <span className="mr-1.5 rounded-full bg-[var(--surface-2)] px-1.5 py-px text-[10px] font-bold text-[var(--gold)]">
                            {label}
                          </span>
                          <span className="opacity-95">{value}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {plan.threeSchools && (
                    <div aria-label="三派结合综合裁决">
                      <p className="text-[12px] font-bold text-[var(--gold)]">
                        三派结合 · {plan.threeSchools.agreement}
                        {plan.threeSchools.focus && plan.threeSchools.focus !== "combined" && (
                          <span className="ml-1.5 font-normal text-[var(--dim)]">
                            （侧重{plan.threeSchools.focus === "sanhe" ? "三合" : plan.threeSchools.focus === "feixing" ? "飞星" : "四化"}，另两派同看校验）
                          </span>
                        )}
                      </p>
                      <ul className="mt-1 space-y-1">
                        {[plan.threeSchools.sanhe, plan.threeSchools.feixing, plan.threeSchools.sihua].map((s) => (
                          <li key={s.name} className="flex flex-wrap items-baseline gap-x-1.5">
                            <span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${DIR_STYLE[s.direction] ?? DIR_STYLE["中性"]}`}>
                              {s.name}{s.role} · {s.direction} {s.score > 0 ? "+" : ""}{s.score}
                            </span>
                            <span className="min-w-0 flex-1 opacity-95">{s.verdict}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1">
                        <span className="font-bold text-[var(--gold)]">综合裁决</span>
                        {" "}{plan.threeSchools.verdict}
                        <span className="text-[var(--dim)]">{plan.threeSchools.arbitration}</span>
                      </p>
                    </div>
                  )}
                  {plan.signals && plan.signals.length > 0 && (
                    <div aria-label="矛盾信号">
                      <p className="text-[12px] font-bold text-[var(--dim)]">矛盾信号（方向 · 权重 · 层级）</p>
                      <ul className="mt-1 space-y-1">
                        {plan.signals.map((x, i) => (
                          <li key={i} className="flex flex-wrap items-baseline gap-x-1.5">
                            <span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${DIR_STYLE[x.direction] ?? DIR_STYLE["中性"]}`}>
                              {x.direction}·{x.weight}·{x.layer}
                            </span>
                            <span className="font-bold">{x.signal}</span>
                            <span className="text-[var(--dim)]">{x.note}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {plan.arbitration && plan.verdictFrame && (
                    <div aria-label="矛盾裁决与断语应期">
                      <p className="text-[12px] font-bold text-[var(--gold)]">
                        矛盾裁决 {plan.arbitration.finalTone}
                        （综合分 {plan.arbitration.finalScore > 0 ? "+" : ""}{plan.arbitration.finalScore}）
                        · 断语强度 {plan.verdictFrame.strength}
                      </p>
                      <ul className="mt-1 space-y-0.5 text-[var(--dim)]">
                        {plan.arbitration.conflicts.map((c) => <li key={c}>· {c}</li>)}
                      </ul>
                      <p className="mt-1 opacity-95">
                        应期：{plan.verdictFrame.timing}。行动：{plan.verdictFrame.action}。
                      </p>
                      <p className="text-[12px] text-[var(--dim)]">边界：{plan.verdictFrame.boundary}。</p>
                    </div>
                  )}
                  {plan.completeness && (
                    <div aria-label="完整性自检八项">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-bold text-[var(--gold)]">
                          完整性自检 · {plan.completeness.complete
                            ? "八项齐全"
                            : `扣置信度 ${plan.completeness.confidencePenalty} 分`}
                        </span>
                        <ConfidenceRing value={plan.confidence} />
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1" role="group"
                        aria-label="自检八项，点选看该项回答">
                        {plan.completeness.checks.map((check) => (
                          <button key={check.key} type="button"
                            aria-pressed={openCheck === check.key}
                            aria-label={`自检${check.label}：${check.status}，点选看回答`}
                            onClick={() => setOpenCheck((v) => (v === check.key ? null : check.key))}
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              openCheck === check.key
                                ? "bg-[var(--gold)] text-[var(--on-accent)]"
                                : check.status === "完整"
                                  ? "bg-[var(--ke)] text-white"
                                  : check.status === "部分"
                                    ? "bg-[var(--surface-2)] text-[var(--gold)]"
                                    : "bg-[var(--vermillion)] text-white"}`}>
                            {check.label} · {check.status}
                          </button>
                        ))}
                      </div>
                      {plan.completeness.checks
                        .filter((c) => c.key === openCheck)
                        .map((check) => (
                          <p key={check.key} className="mt-1.5 rounded-lg bg-[var(--bg)] px-3 py-2 text-[12px] leading-5" aria-live="polite">
                            <span className="font-bold text-[var(--gold)]">{check.label}</span>
                            {" "}{check.answer}
                            {check.status !== "完整" && (
                              <span className="text-[var(--dim)]">限制：{check.limitation}</span>
                            )}
                          </p>
                        ))}
                      <p className="mt-1.5 text-[11.5px] leading-5 text-[var(--dim)]">
                        {plan.completeness.prompt}
                        任一项答不上先补查一轮，仍答不上降低置信度并明说限制，不硬断。
                        {plan.completeness.limitation}
                      </p>
                    </div>
                  )}
                  {plan.priority && (
                    <p>
                      <span className="font-bold text-[var(--gold)]">主次裁决</span>
                      {" "}{plan.priority}
                      {plan.confidenceNote && (
                        <span className="text-[var(--dim)]">（置信度 {Math.round(plan.confidence)}%：{plan.confidenceNote}）</span>
                      )}
                    </p>
                  )}
                  {sections && sections.length > 0 && onPickSection && (
                    <div aria-label="要点回链，点要点主盘与星图同步">
                      <p className="text-[12px] font-bold text-[var(--dim)]">
                        要点回链 · 点要点，上方批注/解释与主盘标注同步
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {sections.map((s, i) => (
                          <button key={i} type="button"
                            onClick={() => { setDrawerOpen(false); onPickSection(i); }}
                            aria-label={`回链要点${i + 1}：${s.heading}，点选关抽屉展开要点并在主盘标注`}
                            className="rounded-full border border-[var(--gold)]/60 px-2.5 py-1 text-[12px] font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)]">
                            {i + 1} {s.heading}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
              </div>

              {/* 右：证据星图分步展开（全屏里有空间，不再挤） */}
              <div className="order-1 min-w-0 lg:order-2">
                <EvidenceStarMap evidence={evidence} centerLabel={centerLabel}
                  typeLabels={typeLabels} stepIdx={sel}
                  palaceRelations={palaceRelations} emphasis={emphasis}
                  onPalaceNode={onProjectPalaces
                    ? (palace) => onProjectPalaces(
                        palace === plan.mainPalace ? `主问宫 · ${palace}` : `证据星图 · ${palace}`,
                        [palace, plan.mainPalace])
                    : undefined} />
                <p className="mt-2 text-[11px] leading-4 text-[var(--dim)]">
                  资料源：Renhuai123/ziwei-doushu——课堂笔记 CC BY 4.0 署名、古籍为公有领域；倪师原话（CC BY-NC-SA）已隔离不展示。
                </p>
              </div>
            </div>
          </div>
        </FullscreenDrawer>,
        document.body)}
    </section>
  );
}
