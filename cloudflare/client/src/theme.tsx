// 全站配色主题：四套方案适配不同人群与场景，按钮切换、记住选择。
// 机制：<html data-theme="..."> + theme.css 里的 CSS 变量令牌全站生效
// （主界面、师承、登录页同一套变量）；登录页 Canvas 星尘/星轨与主界面
// 星空用这里的 canvas 调色板逐帧绘制，且每套主题星辰形态不同（sky）：
// 墨蓝北斗二十八宿 / 朱砂南斗朱砂星点 / 青冥月亮银河 / 暖米日光花瓣，
// 切换时整幅星空淡入变形。选择存 localStorage，
// main.tsx 启动时 initTheme() 先行应用，避免刷新闪烁回默认色。
import { useEffect, useState } from "react";

export type ThemeId = "ink" | "cinnabar" | "qingming" | "rice";

export interface ThemeDef {
  id: ThemeId;
  name: string;
  /** 适配人群 / 场景一句话，显示在切换面板里 */
  audience: string;
  /** 本套主题的背景星辰形态：切换主题时星空随之变形（auth.tsx LoginCanvas） */
  sky: string;
  /** 按钮与面板里的三色预览：底色 / 主色 / 文字色 */
  swatch: [string, string, string];
  /** 每套主题自己的文案气质：墨蓝专业 / 朱砂神秘 / 青冥仙气 / 暖米温柔。
      入阁按钮四套统一不随主题变（用户定稿）。 */
  copy: {
    /** 登录卡副标题 */
    subtitle: string;
    /** 登录卡下方 tagline */
    tagline: string;
    /** tagline 下的英文小字 */
    taglineEn: string;
    /** 游客入口按钮 */
    guestLabel: string;
    /** 游客体验已用完时的第一行 */
    guestUsed: string;
    /** 入口页单人模式介绍语 */
    entryIntro: string;
  };
  /** Canvas（登录星尘、星轨、主界面星空）调色板，rgb 三元组字符串 */
  canvas: {
    accent: string;
    neutral: string;
    core: string;
    nebula: [string, string, string];
    bright: string;
    /** 浅色主题下星尘透明度缩放，避免深色粒子压住浅底 */
    alpha: number;
  };
}

export const THEMES: ThemeDef[] = [
  {
    id: "ink",
    name: "墨蓝香槟金",
    audience: "专业沉稳 · 命理正统（默认）",
    sky: "北斗七星 · 二十八宿环",
    swatch: ["#0d111d", "#c9a86a", "#ece5d3"],
    copy: {
      subtitle: "— 紫微斗数 · AI 命理 —",
      tagline: "以星辰为引 · 以 AI 探命",
      taglineEn: "ZIWEI ASTROLOGY · POWERED BY AI",
      guestLabel: "以游客身份体验 ›",
      guestUsed: "游客体验已用完（每位游客可排盘体验一次完整解读）。",
      entryIntro: "输入生日生成十二宫命盘，然后对着这张盘和 Agent 对话——命盘分析、流年、事业财运，AI 结合图谱依据综合推理、结论标注出处。",
    },
    canvas: {
      accent: "214,188,138", neutral: "226,222,210", core: "255,255,255",
      nebula: ["52,58,74", "38,42,56", "146,118,74"], bright: "#f2e3bb", alpha: 1,
    },
  },
  {
    id: "cinnabar",
    name: "玄黑朱砂",
    audience: "东方神秘 · 夜读氛围拉满",
    sky: "南斗六星 · 朱砂星点",
    swatch: ["#0c0a09", "#d05a41", "#f0e6da"],
    copy: {
      subtitle: "— 玄夜观星 · 朱砂点命 —",
      tagline: "夜深人静 · 命盘自现",
      taglineEn: "INTO THE VERMILION NIGHT",
      guestLabel: "夜访观星阁 ›",
      guestUsed: "夜访已毕（每位游客可排盘体验一次完整解读）。",
      entryIntro: "夜幕之下输入生日，十二宫命盘自现；再对着这张盘与 Agent 对话——命盘、流年、事业财运，皆有图谱依据、结论标注出处。",
    },
    canvas: {
      accent: "217,138,109", neutral: "232,220,208", core: "255,246,236",
      nebula: ["74,44,36", "52,34,28", "146,74,52"], bright: "#f2d3b8", alpha: 1,
    },
  },
  {
    id: "qingming",
    name: "青冥月白",
    audience: "清冷仙气 · 安静专注",
    sky: "月亮 · 银河星带",
    swatch: ["#0b171c", "#bcd8ce", "#e6f0ee"],
    copy: {
      subtitle: "— 青冥揽月 · 星河入梦 —",
      tagline: "月白风清 · 与星同行",
      taglineEn: "UNDER A PALE MOON",
      guestLabel: "踏月先行一步 ›",
      guestUsed: "这一程月色已看完（每位游客可排盘体验一次完整解读）。",
      entryIntro: "月色里输入生日，生成你的十二宫命盘；再与 Agent 慢慢对话——命盘、流年、事业财运，依据图谱推理、结论标注出处。",
    },
    canvas: {
      accent: "168,203,194", neutral: "220,235,232", core: "255,255,255",
      nebula: ["36,66,72", "26,50,58", "92,128,118"], bright: "#eef7f2", alpha: 1,
    },
  },
  {
    id: "rice",
    name: "暖玉米白",
    audience: "日间浅色 · 柔和护眼",
    sky: "日光 · 花瓣粒子",
    swatch: ["#f7f1e5", "#9a6b2f", "#3d3226"],
    copy: {
      subtitle: "— 日光暖阁 · 慢慢看命 —",
      tagline: "阳光正好 · 把日子看清楚",
      taglineEn: "IN WARM DAYLIGHT",
      guestLabel: "先进来逛逛 ›",
      guestUsed: "这次先逛到这里（每位游客可排盘体验一次完整解读）。",
      entryIntro: "输入生日，先排一张属于你的十二宫命盘；再像聊天一样问 Agent——命盘、流年、事业财运，都有依据、结论标注出处。",
    },
    canvas: {
      accent: "169,124,63", neutral: "150,132,105", core: "122,92,52",
      nebula: ["233,214,178", "226,205,170", "240,220,190"], bright: "#7c5518", alpha: 0.55,
    },
  },
];

const STORAGE_KEY = "ziwei-theme";
const EVENT = "ziwei-theme-change";

export function themeDef(id: ThemeId): ThemeDef {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]!;
}

function storedTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && THEMES.some((t) => t.id === saved)) return saved as ThemeId;
  } catch { /* 隐私模式等场景忽略，用默认 */ }
  return "ink";
}

/** 应用主题到 <html data-theme> 并记住；广播事件让各处切换按钮/Canvas 同步。 */
export function applyTheme(id: ThemeId) {
  document.documentElement.dataset.theme = id;
  try { localStorage.setItem(STORAGE_KEY, id); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent<ThemeId>(EVENT, { detail: id }));
}

/** 启动时调用（main.tsx 渲染前）：恢复上次选择，无记录用默认墨蓝香槟金。 */
export function initTheme(): ThemeId {
  const id = storedTheme();
  document.documentElement.dataset.theme = id;
  return id;
}

/** 当前主题 + 切换函数；多处按钮与 Canvas 共用，任一处切换全站同步。 */
export function useTheme(): [ThemeId, (id: ThemeId) => void] {
  const [id, setId] = useState<ThemeId>(() => {
    const attr = document.documentElement.dataset.theme;
    return attr && THEMES.some((t) => t.id === attr) ? (attr as ThemeId) : storedTheme();
  });
  useEffect(() => {
    const onChange = (e: Event) => setId((e as CustomEvent<ThemeId>).detail);
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue
        && THEMES.some((t) => t.id === e.newValue)) {
        document.documentElement.dataset.theme = e.newValue;
        setId(e.newValue as ThemeId);
      }
    };
    window.addEventListener(EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return [id, applyTheme];
}

function SwatchDots({ def, size = "h-3 w-3" }: { def: ThemeDef; size?: string }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 -space-x-1">
      {def.swatch.map((c) => (
        <span key={c} className={`${size} rounded-full border border-black/25`}
          style={{ background: c }} />
      ))}
    </span>
  );
}

/**
 * 主题切换按钮：点击直接轮换到下一套，无面板。登录页、入口页、
 * 主界面、师承顶栏共用同一组件，切换全站立即生效并记住。
 * compact 时只显示三色点 +「主题」，宽屏再带当前主题名。
 */
export function ThemeSwitcher({ compact = false }: {
  compact?: boolean;
  /** 旧面板展开方向，保留兼容调用处，现已不用 */
  align?: "left" | "right";
}) {
  const [theme, setTheme] = useTheme();
  const current = themeDef(theme);
  const next = THEMES[(THEMES.findIndex((t) => t.id === theme) + 1) % THEMES.length]!;

  return (
    <button type="button"
      aria-label={`主题切换，当前${current.name}，点击切换到${next.name}`}
      title={`主题：${current.name} · ${current.sky}（点击切换）`}
      onClick={() => setTheme(next.id)}
      className="flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/80 px-2.5 py-1.5 text-xs font-bold text-[var(--dim)] backdrop-blur transition-colors hover:border-[var(--gold)] hover:text-[var(--gold)] active:scale-95">
      <SwatchDots def={current} />
      <span>主题</span>
      {!compact && <span className="hidden font-normal md:inline">{current.name}</span>}
    </button>
  );
}
