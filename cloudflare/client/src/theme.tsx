// 全站配色主题：四套方案适配不同人群与场景，按钮切换、记住选择。
// 机制：<html data-theme="..."> + theme.css 里的 CSS 变量令牌全站生效
// （主界面、师承、登录页同一套变量）；登录页 Canvas 星尘/星轨与主界面
// 星空用这里的 canvas 调色板逐帧绘制，且每套主题星辰形态不同（sky）：
// 墨蓝北斗二十八宿 / 朱砂南斗朱砂星点 / 青冥月亮银河 / 暖米日光花瓣，
// 切换时整幅星空淡入变形。选择存 localStorage，
// main.tsx 启动时 initTheme() 先行应用，避免刷新闪烁回默认色。
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { track } from "./analytics";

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
    name: "墨金香槟",
    audience: "专业沉稳 · 命理正统（默认）",
    sky: "北斗七星 · 二十八宿环",
    swatch: ["#0b0c0e", "#e3bc6b", "#f4f0e6"],
    copy: {
      subtitle: "— 紫微斗数 · AI 命理 —",
      tagline: "以星辰为引 · 以 AI 探命",
      taglineEn: "ZIWEI ASTROLOGY · POWERED BY AI",
      guestLabel: "以游客身份体验 ›",
      guestUsed: "游客体验已用完（每位游客可排盘体验一次完整解读）。",
      entryIntro: "输入生日生成十二宫命盘，然后对着这张盘和 Agent 对话——命盘分析、流年、事业财运，AI 结合图谱依据综合推理、结论标注出处。",
    },
    canvas: {
      accent: "227,188,107", neutral: "226,228,232", core: "255,255,255",
      nebula: ["54,56,62", "40,42,48", "92,82,62"], bright: "#f6dd9f", alpha: 1,
    },
  },
  {
    id: "cinnabar",
    name: "玄黑朱砂",
    audience: "东方神秘 · 夜读氛围拉满",
    sky: "南斗六星 · 朱砂星点",
    swatch: ["#0c0b0b", "#e0685c", "#f5efe6"],
    copy: {
      subtitle: "— 玄夜观星 · 朱砂点命 —",
      tagline: "夜深人静 · 命盘自现",
      taglineEn: "INTO THE VERMILION NIGHT",
      guestLabel: "夜访观星阁 ›",
      guestUsed: "夜访已毕（每位游客可排盘体验一次完整解读）。",
      entryIntro: "夜幕之下输入生日，十二宫命盘自现；再对着这张盘与 Agent 对话——命盘、流年、事业财运，皆有图谱依据、结论标注出处。",
    },
    canvas: {
      accent: "224,104,92", neutral: "230,228,226", core: "255,246,236",
      nebula: ["52,48,48", "40,38,38", "110,58,48"], bright: "#f6b3a3", alpha: 1,
    },
  },
  {
    id: "qingming",
    name: "青冥月白",
    audience: "清冷仙气 · 安静专注",
    sky: "月亮 · 银河星带",
    swatch: ["#0a0d0e", "#9fd8c9", "#eef4f1"],
    copy: {
      subtitle: "— 青冥揽月 · 星河入梦 —",
      tagline: "月白风清 · 与星同行",
      taglineEn: "UNDER A PALE MOON",
      guestLabel: "踏月先行一步 ›",
      guestUsed: "这一程月色已看完（每位游客可排盘体验一次完整解读）。",
      entryIntro: "月色里输入生日，生成你的十二宫命盘；再与 Agent 慢慢对话——命盘、流年、事业财运，依据图谱推理、结论标注出处。",
    },
    canvas: {
      accent: "159,216,201", neutral: "226,232,230", core: "255,255,255",
      nebula: ["44,54,56", "34,42,44", "70,102,96"], bright: "#e8f6f0", alpha: 1,
    },
  },
  {
    id: "rice",
    name: "暖玉米白",
    audience: "日间浅色 · 柔和护眼",
    sky: "日光 · 花瓣粒子",
    swatch: ["#f4f1ea", "#9a6b1f", "#26241f"],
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

/** 读当前主题的 CSS 变量值（Canvas 海报导出用，DOM 里直接写 var()）。
    令牌在 theme.css 里都是十六进制，读出来可直接喂给 Canvas。 */
export function cssToken(name: string, fallback: string): string {
  try {
    const v = getComputedStyle(document.documentElement)
      .getPropertyValue(name).trim();
    return v || fallback;
  } catch { return fallback; }
}

/** 当前主题令牌转 rgba() 字符串（Canvas 渐变/星点用），fallbackRgb 为 "r,g,b"。 */
export function cssTokenRgba(name: string, alpha: number, fallbackRgb: string): string {
  const hex = cssToken(name, "");
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return `rgba(${fallbackRgb},${alpha})`;
  const n = parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function storedTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && THEMES.some((t) => t.id === saved)) return saved as ThemeId;
  } catch { /* 隐私模式等场景忽略，用默认 */ }
  return "ink";
}

/** 应用主题到 <html data-theme> 并记住；广播事件让各处切换按钮/Canvas 同步。 */
function commitTheme(id: ThemeId) {
  document.documentElement.dataset.theme = id;
  try { localStorage.setItem(STORAGE_KEY, id); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent<ThemeId>(EVENT, { detail: id }));
}

/* ---- ⑥ 主题切换变形 ----
   点击「主题」时新主题自按钮处以圆形波纹扩散全屏（View Transitions
   快照揭示，旧画面静置其下、新画面 clip-path 圆扩散）；不支持的浏览器
   回退为一圈主题色涟漪 + 全站颜色慢过渡。星空星座的交叉变形在
   depth-sky.tsx（色板插值 + 形态交叉淡入）。动画总开关关时瞬时切换。
   用户明确要动效可见（曾因减少动态设置看不到动画），故不理会
   prefers-reduced-motion，只认站内动画开关，与登录页同一先例。 */
let morphTimer = 0;
let activeTransition: { skipTransition: () => void } | null = null;

function animEnabled(): boolean {
  return !document.querySelector('[data-anim="off"]');
}

/** 切换后底部浮现主题名 + 星空形态，1.8s 自行消退（命令式 DOM，
    避免多处 ThemeSwitcher 各弹一份）。 */
function showThemeToast(def: ThemeDef) {
  document.getElementById("theme-toast")?.remove();
  const wrap = document.createElement("div");
  wrap.id = "theme-toast";
  wrap.setAttribute("aria-hidden", "true");
  wrap.className =
    "pointer-events-none fixed inset-x-0 bottom-0 z-[9999] flex justify-center pb-safe";
  const pill = document.createElement("div");
  pill.className = "theme-toast-pill";
  const dots = document.createElement("span");
  dots.className = "flex -space-x-1";
  for (const c of def.swatch) {
    const d = document.createElement("span");
    d.className = "h-3 w-3 rounded-full border border-black/25";
    d.style.background = c;
    dots.appendChild(d);
  }
  const name = document.createElement("span");
  name.className = "theme-toast-name";
  name.textContent = def.name;
  const sky = document.createElement("span");
  sky.className = "theme-toast-sky";
  sky.textContent = def.sky;
  pill.append(dots, name, sky);
  wrap.appendChild(pill);
  document.body.appendChild(wrap);
  window.setTimeout(() => wrap.remove(), 1900);
}

/** 无 View Transitions 时的回退：一圈新主题色涟漪自按钮扩散全屏。 */
function spawnRipple(origin: { x: number; y: number }, def: ThemeDef) {
  const ring = document.createElement("div");
  ring.setAttribute("aria-hidden", "true");
  ring.className = "theme-ripple";
  const R = Math.hypot(
    Math.max(origin.x, window.innerWidth - origin.x),
    Math.max(origin.y, window.innerHeight - origin.y),
  );
  ring.style.left = `${origin.x}px`;
  ring.style.top = `${origin.y}px`;
  ring.style.width = `${R * 2}px`;
  ring.style.height = `${R * 2}px`;
  ring.style.borderColor = `rgba(${def.canvas.accent},0.55)`;
  ring.style.boxShadow =
    `0 0 60px 12px rgba(${def.canvas.accent},0.18), inset 0 0 60px 12px rgba(${def.canvas.accent},0.10)`;
  document.body.appendChild(ring);
  window.setTimeout(() => ring.remove(), 900);
}

export function applyTheme(id: ThemeId, origin?: { x: number; y: number }) {
  const root = document.documentElement;
  if (root.dataset.theme === id) return;
  if (!origin || !animEnabled()) { commitTheme(id); return; }

  root.classList.add("theme-morphing");
  window.clearTimeout(morphTimer);
  morphTimer = window.setTimeout(() => root.classList.remove("theme-morphing"), 950);
  showThemeToast(themeDef(id));

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => {
      ready: Promise<void>;
      finished: Promise<void>;
      skipTransition: () => void;
    };
  };
  if (!doc.startViewTransition) {
    spawnRipple(origin, themeDef(id));
    commitTheme(id);
    return;
  }
  activeTransition?.skipTransition();
  const vt = doc.startViewTransition(() => {
    flushSync(() => commitTheme(id));
  });
  activeTransition = vt;
  vt.ready.then(() => {
    const R = Math.hypot(
      Math.max(origin.x, window.innerWidth - origin.x),
      Math.max(origin.y, window.innerHeight - origin.y),
    );
    root.animate(
      {
        clipPath: [
          `circle(0px at ${origin.x}px ${origin.y}px)`,
          `circle(${R}px at ${origin.x}px ${origin.y}px)`,
        ],
      },
      {
        duration: 780,
        easing: "cubic-bezier(0.22, 0.61, 0.21, 1)",
        pseudoElement: "::view-transition-new(root)",
      },
    );
  }).catch(() => { /* 跳过/中断时静默，主题已生效 */ });
  vt.finished.catch(() => {}).finally(() => {
    if (activeTransition === vt) activeTransition = null;
  });
}

/** 启动时调用（main.tsx 渲染前）：恢复上次选择，无记录用默认墨蓝香槟金。 */
export function initTheme(): ThemeId {
  const id = storedTheme();
  document.documentElement.dataset.theme = id;
  return id;
}

/** 当前主题 + 切换函数；多处按钮与 Canvas 共用，任一处切换全站同步。 */
export function useTheme(): [ThemeId, (id: ThemeId, origin?: { x: number; y: number }) => void] {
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
      {def.swatch.map((c, i) => (
        /* key 带主题 id：切换时三色点依次翻转入场（⑥变形的一环） */
        <span key={`${def.id}-${c}`}
          className={`swatch-dot ${size} rounded-full border border-black/25`}
          style={{ background: c, animationDelay: `${i * 70}ms` }} />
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
      onClick={(e) => {
        track("theme_switch", { category: "theme", label: next.id });
        const r = e.currentTarget.getBoundingClientRect();
        setTheme(next.id, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }}
      className="btn-ghost flex shrink-0 items-center gap-1.5 px-1.5 py-1.5 text-xs font-bold active:scale-95">
      <SwatchDots def={current} />
      <span>主题</span>
      {!compact && (
        <span key={theme} className="theme-name-in hidden font-normal md:inline">
          {current.name}
        </span>
      )}
    </button>
  );
}
