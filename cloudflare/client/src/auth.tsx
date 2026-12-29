// 登录界面 + 账号管理 + 管理员用户管理。
// 每个账号单独管理：命盘档案、预测账本、命理档案、情绪日记、师承进度
// 都按账号隔离；管理员账号由站长预置，可停用/恢复/重置密码/删除其他用户，普通注册为普通用户。
// 游客只能体验一次（排盘 + 一次完整解读，数据不保存），用完引导注册/登录；
// 计次与拦截在 guest-trial.ts + api.ts，登录用户不受限。
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
function SafeAreaTopScrim({ backgroundColor }: { backgroundColor?: string }) { return <div aria-hidden style={{ position: "fixed", inset: "0 0 auto 0", height: "env(safe-area-inset-top)", background: backgroundColor, zIndex: 50, pointerEvents: "none" }} />; }
import { api, type ApiResponse } from "./api";
import {
OAUTH_PROVIDER_NAME, buildAuthorizeUrl, oauthCallbackUrl,
type OAuthProviderId,
} from "./oauth";
import { getToken, readData } from "./storage";
import { track } from "./analytics";
import { validateEmail } from "./email-policy";
import { ThemeSwitcher, themeDef, useTheme } from "./theme";
import { AvatarPicker, AvatarView, MyAvatar, parseAvatarSpec } from "./avatar";

const FIELDS: any = new Proxy({}, { get: () => new Proxy({}, { get: () => new Proxy({}, { get: () => ({}) }) }) });

export type AuthUser = NonNullable<ApiResponse<typeof api, "authMe">["user"]>;
type SavedChart = ApiResponse<typeof api, "savedChartsList">["charts"][number];
type AdminUser = ApiResponse<typeof api, "adminListUsers">["users"][number];

export interface BirthLike {
  date: string; time: string; gender: "male" | "female"; city?: string;
  /** 排盘人姓名（可选）：只在本机标题展示，不发往服务端（api.ts 调用前剥掉）。 */
  name?: string;
}

/** 档案名 → 标题姓名：「张三的命盘」显示为「张三」，其余原样。 */
const chartNameOf = (label: string) => label.trim().replace(/的命盘$/, "") || undefined;

const inputCls = "mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--gold)]";
const ghostBtn = "rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50";
const fmtDate = (ms: number | null) => ms
  ? new Date(ms).toLocaleDateString("zh-CN", { year: "numeric", month: "numeric", day: "numeric" })
  : "—";
const fmtDateTime = (ms: number | null) => ms
  ? new Date(ms).toLocaleString("zh-CN", { month: "numeric", day: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: false })
  : "—";
/** 验证码发送倒计时（秒）：start(60) 后逐秒递减到 0。 */
function useCountdown(): [number, (seconds: number) => void] {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((v) => Math.max(0, v - 1)), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return [left, setLeft];
}
const DATA_KIND_LABELS: Record<string, string> = {
  ledger: "预测账本", archive: "命理档案", mood: "情绪日记",
  mentor: "师承进度", brain: "大脑模式偏好", brainVotes: "双版对比投票", avatar: "头像",
};

export function UserChip({ user, onClick }: { user: AuthUser | null; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      aria-label={user ? `账号管理，当前用户${user.displayName}` : "游客模式，点击登录或注册"}
      className="user-chip flex shrink-0 items-center gap-2 py-1 pl-0.5 pr-1 text-sm">
      {user
        ? <MyAvatar name={user.displayName} size={28} />
        : <AvatarView name="客" spec={null} size={28} />}
      <span className="max-w-24 truncate font-bold">{user ? user.displayName : "游客"}</span>
      {user?.role === "admin" && (
        <span className="admin-badge rounded-[4px] border border-[var(--vermillion)]/60 px-1.5 py-px text-[10px] font-bold text-[var(--vermillion)]">管理员</span>
      )}
    </button>
  );
}

/* ================= 登录 / 注册界面 ================= */

/* ---- 登录背景：细金线星轨 + Canvas 粒子星尘 ----
   设计原则（顶尖审美版）：深空近黑底、大量留白、只用细线与微光。
   右侧一座极简星轨仪——同心细环 + 一圈小字宫名 + 倾斜椭圆轨道，
   左缘渐隐融入夜空，卡片居中。动效全部真实可见：Canvas 粒子持续
   飘移闪烁、星云缓慢涌动、流星周期划过、星轨各环反向旋转、
   轨道亮点绕行。无粗字堆叠、无廉价辉光。 */
const ORBIT_PALACES = ["命宫", "兄弟", "夫妻", "子女", "财帛", "疾厄", "迁移", "交友", "官禄", "田宅", "福德", "父母"];

/* ---- 全背景星辰：每套主题一套星空形态，切换时整幅变形 ----
   墨蓝 ink：北斗七星 + 北极星 + 二十八宿环 + 诸星座（细金线连星）。
   朱砂 cinnabar：南斗六星放大居左上（南斗注生）+ 朱砂星点如香火
     星子缓缓上涌，无宿环、无北斗，夜色更沉、红点更密。
   青冥 qingming：左上弯月 + 一条银河星带斜贯全屏，织女牛郎隔河
     相望，星尘银青缓漂。
   暖米 rice：左上日光辉晕与缓转光芒 + 花瓣粒子飘落摇曳 + 金色
     花粉浮动，无星无流星，是白天的阁。
   坐标归一化（0-1）全屏铺开，画进 Canvas 星尘层之下；标签只用
   极淡小字，像星图注脚，不抢卡片。 */
interface StarGroup {
  label: string; labelAt: [number, number];
  pts: [number, number][]; edges: [number, number][];
  r: number; line: number; phase: number; dashed?: boolean; bright?: number[];
}
const STAR_GROUPS: StarGroup[] = [
  { /* 北斗七星：斗魁四星成勺、斗柄三星弯出 */
    label: "北 斗 七 星", labelAt: [0.185, 0.282], r: 2.3, line: 0.54, phase: 0, bright: [0, 6],
    pts: [[0.095, 0.105], [0.075, 0.205], [0.155, 0.225], [0.165, 0.130],
      [0.225, 0.165], [0.285, 0.140], [0.340, 0.085]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]],
  },
  { /* 天龙座：顶部蜿蜒 */
    label: "天 龙 座", labelAt: [0.495, 0.192], r: 1.4, line: 0.29, phase: 1.1, dashed: true,
    pts: [[0.415, 0.095], [0.465, 0.145], [0.515, 0.090], [0.560, 0.135]],
    edges: [[0, 1], [1, 2], [2, 3]],
  },
  { /* 仙后座：标志性 W */
    label: "仙 后 座", labelAt: [0.720, 0.192], r: 1.7, line: 0.35, phase: 2.2, dashed: true, bright: [2],
    pts: [[0.580, 0.135], [0.650, 0.070], [0.720, 0.140], [0.790, 0.075], [0.860, 0.125]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
  },
  { /* 天琴座：织女星 + 小平行四边形 */
    label: "天 琴 · 织 女", labelAt: [0.098, 0.548], r: 1.5, line: 0.31, phase: 3.0, dashed: true, bright: [0],
    pts: [[0.072, 0.402], [0.104, 0.452], [0.136, 0.436], [0.126, 0.492], [0.094, 0.502]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]],
  },
  { /* 猎户座：双肩、三星腰带、双膝 */
    label: "猎 户 座", labelAt: [0.132, 0.948], r: 1.8, line: 0.35, phase: 4.1, dashed: true, bright: [2, 3, 4],
    pts: [[0.065, 0.655], [0.195, 0.635], [0.105, 0.755], [0.132, 0.770],
      [0.158, 0.785], [0.055, 0.895], [0.205, 0.875]],
    edges: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]],
  },
  { /* 南斗六星：底部小斗 */
    label: "南 斗 六 星", labelAt: [0.325, 0.962], r: 1.5, line: 0.31, phase: 5.0, dashed: true,
    pts: [[0.245, 0.885], [0.275, 0.845], [0.310, 0.855], [0.335, 0.895],
      [0.375, 0.885], [0.405, 0.845]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]],
  },
  { /* 天蝎座：底部长弧，尾钩上扬，心宿二居中 */
    label: "天 蝎 座", labelAt: [0.715, 0.792], r: 1.7, line: 0.35, phase: 5.9, dashed: true, bright: [2],
    pts: [[0.545, 0.885], [0.600, 0.845], [0.655, 0.830], [0.710, 0.845],
      [0.755, 0.885], [0.790, 0.925], [0.835, 0.940], [0.875, 0.920], [0.895, 0.868]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8]],
  },
  { /* 天鹅座：右侧十字（天津四在尾端） */
    label: "天 鹅 座", labelAt: [0.865, 0.852], r: 1.7, line: 0.31, phase: 6.8, dashed: true, bright: [0],
    pts: [[0.865, 0.585], [0.865, 0.695], [0.865, 0.800], [0.775, 0.655], [0.955, 0.655]],
    edges: [[0, 1], [1, 2], [3, 1], [1, 4]],
  },
];
/** 北极星：天璇→天枢指针线延长方向（与北斗同组漂移，phase=0）。 */
const POLARIS: [number, number] = [0.115, 0.040];
/** 二十八宿：东方青龙七宿起，顺环一周。 */
const MANSIONS = "角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸";
/** 朱砂主题主角：南斗六星（天府/天梁/天机/天同成斗身，天相/七杀为斗柄）。 */
const NANDOU: { pts: [number, number][]; names: string[]; edges: [number, number][] } = {
  pts: [[0.085, 0.350], [0.150, 0.235], [0.245, 0.260], [0.225, 0.380],
    [0.325, 0.345], [0.430, 0.255]],
  names: ["天府", "天梁", "天机", "天同", "天相", "七杀"],
  edges: [[0, 1], [1, 2], [2, 3], [3, 0], [2, 4], [4, 5]],
};
/** 暖米主题花瓣色：柔粉 / 杏色 / 奶油金，浅底上够显眼又不艳。 */
const PETAL_COLORS = ["226,150,140", "238,178,150", "240,205,160", "220,165,175"];
const polar800 = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: 400 + r * Math.cos(a), y: 400 + r * Math.sin(a) };
};

/** Canvas 层：星云涌动 + 北斗七星/北极星/二十八宿环/诸星座抽象
 *  连线织满整个背景 + 三层深度粒子快速飘移 + 金色星尘上涌 +
 *  十字星芒闪烁 + 频繁流星。rAF 真实逐帧绘制。
 *  四套主题四种星空：墨蓝北斗二十八宿 / 朱砂南斗朱砂星点 /
 *  青冥月亮银河 / 暖米日光花瓣，切换淡入变形 + 扩散环。
 *  注意：登录页动效是产品门面，用户明确要求肉眼可见——这里故意
 *  不理会 prefers-reduced-motion，也不做性能降级，强制全速运行。 */
function LoginCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [theme] = useTheme();
  useEffect(() => {
    /* 星辰形态按主题整套切换（见上方星空形态说明），本 effect 随
       theme 重跑；born 记录切换时刻，draw 里做淡入 + 星辰扩散环，
       让形态变化是「变形」而不是硬切。 */
    const born = performance.now();
    const pal = themeDef(theme).canvas;
    const A = pal.accent, N = pal.neutral, W = pal.core, AS = pal.alpha;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let w = 0, h = 0;
    interface P { x: number; y: number; r: number; vx: number; vy: number; ph: number; tw: number; gold: boolean; depth: number }
    interface Ember { x: number; y: number; r: number; vy: number; ph: number; sway: number }
    interface Sparkle { x: number; y: number; r: number; ph: number; sp: number; gold: boolean }
    interface Meteor { x: number; y: number; vx: number; vy: number; life: number; max: number }
    interface Petal { x: number; y: number; r: number; vy: number; rot: number; vr: number; ph: number; sway: number; c: number }
    interface GalaxyPt { t: number; off: number; r: number; ph: number; tw: number }
    let parts: P[] = [];
    let embers: Ember[] = [];
    let sparkles: Sparkle[] = [];
    let meteors: Meteor[] = [];
    let petals: Petal[] = [];
    let galaxy: GalaxyPt[] = [];
    let nextMeteor = 450;
    let mx = 0, my = 0, tx = 0, ty = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = w < 640 ? 200 : 330;
      let seed = 987654321;
      const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
      /* 粒子速度随主题气质：墨蓝疾、朱砂缓涌、青冥慢漂、暖米花粉几乎悬浮 */
      const speedK = theme === "ink" ? 1 : theme === "cinnabar" ? 0.72 : theme === "qingming" ? 0.55 : 0.32;
      parts = Array.from({ length: count }, () => {
        const depth = rand();
        return {
          x: rand() * w, y: rand() * h,
          r: 0.5 + depth * 2.0,
          /* 近层约 90px/s、远层约 25px/s 上升飘移——一眼能看出在动 */
          vx: (-(0.22 + depth * 0.85) + (rand() - 0.5) * 0.35) * speedK,
          vy: -(0.35 + depth * 1.15) * (0.7 + rand() * 0.6) * speedK,
          ph: rand() * Math.PI * 2,
          tw: 1.2 + rand() * 2.6,
          gold: rand() > 0.65,
          depth,
        };
      });
      embers = Array.from({ length: w < 640 ? 30 : 44 }, () => ({
        x: rand() * w, y: rand() * h,
        r: 1.8 + rand() * 2.8,
        vy: 0.8 + rand() * 1.1,
        ph: rand() * Math.PI * 2,
        sway: 14 + rand() * 30,
      }));
      sparkles = Array.from({ length: 16 }, () => ({
        x: rand() * w, y: rand() * h * 0.85,
        r: 5 + rand() * 8,
        ph: rand() * Math.PI * 2,
        sp: 1.6 + rand() * 2.2,
        gold: rand() > 0.5,
      }));
      /* 暖米花瓣：大小错落，飘落速度与转速各异 */
      petals = Array.from({ length: w < 640 ? 26 : 42 }, () => ({
        x: rand() * w, y: rand() * h,
        r: 6 + rand() * 9,
        vy: 0.35 + rand() * 0.65,
        rot: rand() * Math.PI * 2,
        vr: (rand() - 0.5) * 0.02,
        ph: rand() * Math.PI * 2,
        sway: 18 + rand() * 34,
        c: Math.floor(rand() * PETAL_COLORS.length),
      }));
      /* 青冥银河星带：沿斜带高斯分布，带心密、带缘疏 */
      galaxy = Array.from({ length: w < 640 ? 420 : 680 }, () => {
        const g = (rand() + rand() + rand()) / 3 - 0.5; /* 近似正态 */
        return {
          t: rand(), off: g * 0.34,
          r: 0.4 + rand() * 1.3,
          ph: rand() * Math.PI * 2,
          tw: 0.8 + rand() * 2.2,
        };
      });
    };
    const nebula = (x: number, y: number, r: number, rgb: string, a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${rgb},${a})`);
      g.addColorStop(0.55, `rgba(${rgb},${a * 0.38})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    /* 星座层：二十八宿星环 + 北斗/北极星/诸星座，细金线低透明，
       整组缓慢漂移、星点逐颗闪烁、虚线能量流动，与星尘同层呼吸。
       画在星云之上、粒子之下——星座是夜空的骨架，星尘在其间飘。 */
    const drawStarfield = (s1: number) => {
      const offset = (phase: number) => ({
        x: Math.sin(s1 * 0.07 + phase) * 9 + mx * 10,
        y: Math.cos(s1 * 0.055 + phase * 1.7) * 7 + my * 7,
      });
      const star = (x: number, y: number, r: number, a0: number, cross: boolean) => {
        const a = a0 * AS;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4.6);
        g.addColorStop(0, `rgba(${A},${a * 0.55})`);
        g.addColorStop(1, `rgba(${A},${0 * AS})`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r * 4.6, 0, Math.PI * 2); ctx.fill();
        if (cross) {
          const len = r * (3.6 + a * 2.2);
          ctx.strokeStyle = `rgba(${A},${a * 0.72})`;
          ctx.lineWidth = 0.9; ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
          ctx.moveTo(x, y - len); ctx.lineTo(x, y + len);
          ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${N},${Math.min(1, a + 0.27)})`;
        ctx.fill();
      };
      /* ---- 朱砂：南斗六星 + 朱砂星点（无北斗、无宿环） ---- */
      if (theme === "cinnabar") {
        const off = offset(5);
        const pos = NANDOU.pts.map(([nx, ny]): [number, number] => [nx * w + off.x, ny * h + off.y]);
        const breathe = 0.8 + 0.2 * Math.sin(s1 * 0.5);
        /* 七杀星脉冲涟漪：一圈圈朱砂光晕扩散 */
        const sha = pos[5];
        if (sha) {
          for (let k = 0; k < 3; k++) {
            const rr = (s1 * 22 + k * 38) % 114;
            ctx.strokeStyle = `rgba(208,90,65,${(1 - rr / 114) * 0.40})`;
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(sha[0], sha[1], 8 + rr, 0, Math.PI * 2); ctx.stroke();
          }
        }
        /* 斗身连线：先粗后细，朱砂微光 */
        for (const [lw, la] of [[3.6, 0.11], [1.35, 0.66]] as const) {
          ctx.strokeStyle = `rgba(${A},${la * breathe})`;
          ctx.lineWidth = lw; ctx.lineCap = "round";
          ctx.beginPath();
          for (const [a, b] of NANDOU.edges) {
            const pa = pos[a], pb = pos[b];
            if (!pa || !pb) continue;
            ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]);
          }
          ctx.stroke();
        }
        pos.forEach(([x, y], i) => {
          const tw = 0.65 + 0.35 * Math.sin(s1 * 1.9 + i * 2.1);
          star(x, y, i === 5 ? 3.6 : 3.0, 0.95 * tw * breathe, true);
          ctx.font = '11px "Noto Serif SC", "Songti SC", serif';
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = `rgba(${A},${0.70 * breathe})`;
          ctx.fillText(NANDOU.names[i] ?? "", x, y + 20);
        });
        ctx.font = '13px "Noto Serif SC", "Songti SC", serif';
        ctx.fillStyle = `rgba(${A},${0.67 * breathe})`;
        ctx.fillText("南 斗 六 星", 0.205 * w + off.x, 0.462 * h + off.y);
        ctx.font = '10px "Noto Serif SC", "Songti SC", serif';
        ctx.fillStyle = `rgba(${A},${0.47 * breathe})`;
        ctx.fillText("南 斗 注 生", 0.205 * w + off.x, 0.492 * h + off.y);
        /* 朱砂星点：满屏红点如印泥星子，大小错落、逐颗明灭，
           大者带一圈细环，像钤在夜空上的小印 */
        for (let i = 0; i < 64; i++) {
          const fx = Math.abs(Math.sin(i * 127.1) * 43758.5453) % 1;
          const fy = Math.abs(Math.sin(i * 311.7) * 12543.123) % 1;
          const x = fx * w + Math.sin(s1 * 0.3 + i) * 5 + mx * 8;
          const y = fy * h + Math.cos(s1 * 0.24 + i * 1.7) * 5 + my * 6;
          const tw = 0.35 + 0.65 * Math.abs(Math.sin(s1 * (0.9 + (i % 5) * 0.28) + i * 2.4));
          const r = 0.9 + (i % 4) * 0.55;
          const col = i % 3 === 0 ? "232,120,90" : "208,90,65";
          const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4.4);
          g.addColorStop(0, `rgba(${col},${0.52 * tw})`);
          g.addColorStop(1, `rgba(${col},0)`);
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(x, y, r * 4.4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${col},${0.96 * tw})`; ctx.fill();
          if (i % 7 === 0) {
            ctx.strokeStyle = `rgba(${col},${0.50 * tw})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath(); ctx.arc(x, y, r + 4.5, 0, Math.PI * 2); ctx.stroke();
          }
        }
        /* 左下残环：虚线朱砂圆缓转，像未钤完的印 */
        ctx.strokeStyle = "rgba(208,90,65,0.30)";
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 7]); ctx.lineDashOffset = -s1 * 6;
        ctx.beginPath();
        ctx.arc(w * 0.10 + mx * 6, h * 0.84 + my * 5, Math.min(w, h) * 0.15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        return;
      }
      /* ---- 青冥：弯月 + 银河星带 + 织女牛郎隔河相望 ---- */
      if (theme === "qingming") {
        const ax = w * 1.02, ay = -h * 0.06, bx = -w * 0.04, by = h * 1.06;
        const dx = bx - ax, dy = by - ay;
        const len = Math.hypot(dx, dy) || 1;
        const pxn = -dy / len, pyn = dx / len;
        /* 银河雾光：沿带几团银青雾气缓涌 */
        for (let k = 0; k < 5; k++) {
          const tt = 0.12 + k * 0.19;
          nebula(ax + dx * tt + Math.sin(s1 * 0.22 + k * 2) * 18,
            ay + dy * tt + Math.cos(s1 * 0.18 + k) * 14,
            Math.min(w, h) * 0.30, pal.nebula[2], 0.13);
        }
        /* 银河星带：数百颗银星沿斜带缓流，带心密亮、带缘疏淡 */
        const bandScale = Math.min(w, h) * 1.35;
        for (const gp of galaxy) {
          const tt = (gp.t + s1 * 0.0035) % 1;
          const x = ax + dx * tt + pxn * gp.off * bandScale + mx * 7;
          const y = ay + dy * tt + pyn * gp.off * bandScale + my * 5;
          const edge = Math.max(0, 1 - Math.abs(gp.off) / 0.17);
          const tw = 0.45 + 0.55 * Math.abs(Math.sin(s1 * gp.tw + gp.ph));
          const a = (0.21 + edge * 0.72) * tw;
          ctx.beginPath(); ctx.arc(x, y, gp.r, 0, Math.PI * 2);
          ctx.fillStyle = gp.r > 1.25
            ? `rgba(238,247,242,${a})` : `rgba(${A},${a * 0.9})`;
          ctx.fill();
        }
        /* 「银河」注脚沿带倾斜 */
        ctx.save();
        ctx.translate(w * 0.70 + mx * 7, h * 0.30 + my * 5);
        ctx.rotate(Math.atan2(dy, dx));
        ctx.font = '11px "Noto Serif SC", "Songti SC", serif';
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(${A},0.54)`;
        ctx.fillText("银 河", 0, -Math.min(w, h) * 0.10);
        ctx.restore();
        /* 织女 / 牛郎：隔河两颗亮星，虚线相望 */
        const off = offset(3);
        const vega: [number, number] = [0.295 * w + off.x, 0.150 * h + off.y];
        const altair: [number, number] = [0.640 * w + off.x, 0.800 * h + off.y];
        ctx.strokeStyle = `rgba(${A},0.30)`;
        ctx.lineWidth = 0.8;
        ctx.setLineDash([2, 7]); ctx.lineDashOffset = -s1 * 8;
        ctx.beginPath(); ctx.moveTo(vega[0], vega[1]); ctx.lineTo(altair[0], altair[1]); ctx.stroke();
        ctx.setLineDash([]);
        const twV = 0.75 + 0.25 * Math.sin(s1 * 1.7);
        star(vega[0], vega[1], 3.1, 0.95 * twV, true);
        star(altair[0], altair[1], 2.7, 0.9 * (1.6 - twV), true);
        ctx.font = '11px "Noto Serif SC", "Songti SC", serif';
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(${A},0.67)`;
        ctx.fillText("织 女", vega[0], vega[1] + 22);
        ctx.fillText("牛 郎", altair[0], altair[1] + 22);
        /* 弯月：月晕呼吸 + 月盘 + 影切成弯，左上悬照 */
        const moonX = w * 0.135 + mx * 9, moonY = h * 0.185 + my * 7;
        const R = Math.max(30, Math.min(58, Math.min(w, h) * 0.062));
        const halo = 0.24 + 0.06 * Math.sin(s1 * 0.8);
        const hg = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, R * 4.4);
        hg.addColorStop(0, `rgba(220,238,240,${halo})`);
        hg.addColorStop(0.4, `rgba(${A},${halo * 0.38})`);
        hg.addColorStop(1, `rgba(${A},0)`);
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(moonX, moonY, R * 4.4, 0, Math.PI * 2); ctx.fill();
        const disc = ctx.createRadialGradient(
          moonX - R * 0.35, moonY - R * 0.35, R * 0.1, moonX, moonY, R);
        disc.addColorStop(0, "rgba(248,252,250,0.98)");
        disc.addColorStop(0.75, "rgba(226,240,238,0.95)");
        disc.addColorStop(1, "rgba(190,216,210,0.92)");
        /* 弯月形：外弧走左半圈、内弧贝塞尔凹回，月晕完整不留黑影 */
        ctx.fillStyle = disc;
        ctx.beginPath();
        ctx.arc(moonX, moonY, R, -Math.PI * 0.31, Math.PI * 0.31, true);
        ctx.bezierCurveTo(moonX - R * 0.55, moonY + R * 0.55,
          moonX - R * 0.55, moonY - R * 0.55,
          moonX + R * 0.56, moonY - R * 0.83);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = `rgba(238,247,242,0.68)`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(moonX, moonY, R, Math.PI * 0.42, Math.PI * 1.58); ctx.stroke();
        ctx.font = '11px "Noto Serif SC", "Songti SC", serif';
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(${A},0.62)`;
        ctx.fillText("月", moonX - R * 0.55, moonY + R + 18);
        return;
      }
      /* ---- 暖米：日光辉晕 + 缓转光芒（花瓣在粒子层飘落） ---- */
      if (theme === "rice") {
        const sunX = w * 0.13 + mx * 8, sunY = h * 0.17 + my * 6;
        const R = Math.max(30, Math.min(56, Math.min(w, h) * 0.060));
        const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, R * 5.2);
        glow.addColorStop(0, "rgba(243,214,150,0.55)");
        glow.addColorStop(0.45, "rgba(240,205,160,0.22)");
        glow.addColorStop(1, "rgba(240,205,160,0)");
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(sunX, sunY, R * 5.2, 0, Math.PI * 2); ctx.fill();
        /* 光芒：十二道长短交替，极缓转动 */
        ctx.lineCap = "round";
        for (let i = 0; i < 12; i++) {
          const a = s1 * 0.045 + (i * Math.PI) / 6;
          const inner = R * 1.22, outer = R * (i % 2 ? 1.72 : 2.18);
          ctx.strokeStyle = `rgba(201,150,74,${i % 2 ? 0.40 : 0.54})`;
          ctx.lineWidth = i % 2 ? 2 : 2.8;
          ctx.beginPath();
          ctx.moveTo(sunX + Math.cos(a) * inner, sunY + Math.sin(a) * inner);
          ctx.lineTo(sunX + Math.cos(a) * outer, sunY + Math.sin(a) * outer);
          ctx.stroke();
        }
        const disc = ctx.createRadialGradient(
          sunX - R * 0.3, sunY - R * 0.3, R * 0.1, sunX, sunY, R);
        disc.addColorStop(0, "rgba(255,248,226,0.98)");
        disc.addColorStop(0.7, "rgba(250,226,170,0.96)");
        disc.addColorStop(1, "rgba(238,198,120,0.94)");
        ctx.fillStyle = disc;
        ctx.beginPath(); ctx.arc(sunX, sunY, R, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(185,141,79,0.68)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(sunX, sunY, R, 0, Math.PI * 2); ctx.stroke();
        ctx.font = '11px "Noto Serif SC", "Songti SC", serif';
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(154,107,47,0.68)";
        ctx.fillText("日 光", sunX, sunY + R + 26);
        /* 远处柔光云絮：几团奶油色雾缓移 */
        for (let k = 0; k < 4; k++) {
          const cxp = ((k * 0.27 + 0.08 + s1 * 0.004) % 1.15) * w;
          nebula(cxp, h * (0.12 + (k % 3) * 0.30), Math.min(w, h) * 0.26,
            "255,250,238", 0.20);
        }
        return;
      }
      /* ---- 墨蓝（默认）：北斗七星 + 北极星 + 二十八宿环 + 诸星座 ---- */
      /* 二十八宿环：椭圆星环环抱全屏，缓慢岁差转动，宿名小字注脚 */
      {
        const rot = s1 * 0.0025;
        const breathe = 1 + Math.sin(s1 * 0.11) * 0.004;
        const cx = w * 0.5 + mx * 6, cy = h * 0.5 + my * 5;
        const rx = w * 0.478 * breathe, ry = h * 0.462 * breathe;
        const ringPts: [number, number][] = [];
        for (let i = 0; i < 28; i++) {
          const a = rot + (i / 28) * Math.PI * 2 - Math.PI / 2;
          ringPts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
        }
        ctx.strokeStyle = `rgba(${A},${0.20 * AS})`;
        ctx.lineWidth = 0.8;
        ctx.setLineDash([1.5, 6]);
        ctx.lineDashOffset = -s1 * 5;
        ctx.beginPath();
        ringPts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.closePath(); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '10px "Noto Serif SC", "Songti SC", serif';
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ringPts.forEach(([x, y], i) => {
          const tw = 0.55 + 0.45 * Math.sin(s1 * 1.3 + i * 1.7);
          const major = i % 7 === 0; /* 四象分界宿略亮 */
          star(x, y, major ? 1.9 : 1.25, (major ? 0.95 : 0.68) * tw, major);
          const a = rot + (i / 28) * Math.PI * 2 - Math.PI / 2;
          const lx = Math.max(10, Math.min(w - 10, x + Math.cos(a) * 15));
          const ly = Math.max(10, Math.min(h - 10, y + Math.sin(a) * 15));
          ctx.fillStyle = `rgba(${A},${(major ? 0.54 : 0.38) * (0.7 + 0.3 * tw) * AS})`;
          ctx.fillText(MANSIONS[i] ?? "", lx, ly);
        });
      }
      /* 诸星座：连线 + 星点 + 淡字标签，整组漂移 */
      for (const grp of STAR_GROUPS) {
        const off = offset(grp.phase);
        const pos = grp.pts.map(([nx, ny]): [number, number] => [nx * w + off.x, ny * h + off.y]);
        const breathe = 0.78 + 0.22 * Math.sin(s1 * 0.45 + grp.phase);
        ctx.strokeStyle = `rgba(${A},${grp.line * breathe * AS})`;
        ctx.lineWidth = grp.dashed ? 1 : 1.25;
        ctx.lineCap = "round";
        if (grp.dashed) { ctx.setLineDash([2, 5]); ctx.lineDashOffset = -s1 * 7; }
        ctx.beginPath();
        for (const [a, b] of grp.edges) {
          const pa = pos[a], pb = pos[b];
          if (!pa || !pb) continue;
          ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        pos.forEach(([x, y], i) => {
          const tw = 0.6 + 0.4 * Math.sin(s1 * (1.6 + (i % 3) * 0.5) + grp.phase * 2 + i * 2.3);
          const isBright = grp.bright?.includes(i) ?? false;
          star(x, y, grp.r * (isBright ? 1.25 : 1), (isBright ? 1 : 0.84) * tw * breathe, isBright);
        });
        ctx.font = '11px "Noto Serif SC", "Songti SC", serif';
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(${A},${(grp.phase === 0 ? 0.62 : 0.45) * breathe * AS})`;
        ctx.fillText(grp.label, grp.labelAt[0] * w + off.x, grp.labelAt[1] * h + off.y);
      }
      /* 北极星：指针虚线自天枢引出，四芒星缓慢旋转脉动，定盘星 */
      {
        const off = offset(0);
        const px = POLARIS[0] * w + off.x, py = POLARIS[1] * h + off.y;
        const dubhe = STAR_GROUPS[0]?.pts[0];
        if (dubhe) {
          ctx.strokeStyle = `rgba(${A},${0.32 * AS})`;
          ctx.lineWidth = 0.8;
          ctx.setLineDash([2, 6]); ctx.lineDashOffset = -s1 * 9;
          ctx.beginPath();
          ctx.moveTo(dubhe[0] * w + off.x, dubhe[1] * h + off.y);
          ctx.lineTo(px, py);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        const pulse = 0.8 + 0.2 * Math.sin(s1 * 1.8);
        const R = 11 * pulse, rotA = s1 * 0.16;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = rotA + (k * Math.PI) / 4;
          const rr = k % 2 === 0 ? R : R * 0.22;
          const x = px + Math.cos(a) * rr, y = py + Math.sin(a) * rr;
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = `rgba(${A},${0.88 * pulse * AS})`;
        ctx.fill();
        star(px, py, 2.6, 0.95 * pulse, false);
        ctx.font = '11px "Noto Serif SC", "Songti SC", serif';
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(${A},${0.67 * AS})`;
        ctx.fillText("北 极 星", px + 16, py);
      }
    };
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;
      const s1 = t / 1000;
      /* 主题切换变形：整幅星空 0.85s 淡入 + 一圈星辰扩散环，
         北斗散开、南斗/月河/花瓣浮现，而不是硬切一帧 */
      const age = Math.max(0, t - born);
      const fadeK = Math.min(1, age / 600);
      /* 起步即四成亮度：变形看得见，但任何一帧都不黑屏 */
      ctx.globalAlpha = 0.4 + 0.6 * (1 - Math.pow(1 - fadeK, 3));
      /* 星云：三团雾气快速涌动（位移幅度大、周期短，肉眼可见在流动） */
      nebula(w * 0.78 + Math.sin(s1 * 0.42) * w * 0.07, h * 0.34 + Math.cos(s1 * 0.34) * h * 0.09,
        Math.max(w, h) * 0.44, pal.nebula[0], 0.20);
      nebula(w * 0.16 + Math.cos(s1 * 0.30) * w * 0.06, h * 0.78 + Math.sin(s1 * 0.38) * h * 0.07,
        Math.max(w, h) * 0.38, pal.nebula[1], 0.16);
      nebula(w * 0.52 + Math.sin(s1 * 0.24 + 2) * w * 0.08, h * 0.96 + Math.cos(s1 * 0.3) * h * 0.04,
        Math.max(w, h) * 0.36, pal.nebula[2], 0.10);
      /* 星座骨架：北斗/北极星/二十八宿/诸星座织入整个背景 */
      drawStarfield(s1);
      /* 粒子星尘：持续快速飘移 + 强闪烁 + 鼠标视差（按深度） */
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < -6) p.x = w + 6; if (p.x > w + 6) p.x = -6;
        if (p.y < -6) { p.y = h + 6; p.x = Math.random() * w; }
        const tw = 0.52 + 0.48 * Math.abs(Math.sin(s1 * p.tw + p.ph));
        const a = (0.35 + p.depth * 0.65) * tw * AS;
        const px = p.x + mx * (5 + p.depth * 20);
        const py = p.y + my * (4 + p.depth * 14);
        /* 粒子本色随主题：墨蓝金/米白、朱砂红点、青冥银青、暖米金色花粉 */
        const colA = theme === "cinnabar" ? "217,105,78"
          : theme === "qingming" ? "190,222,216"
          : theme === "rice" ? "201,150,74" : A;
        const colN = theme === "cinnabar" ? "240,214,196"
          : theme === "qingming" ? "232,244,240"
          : theme === "rice" ? "220,180,120" : N;
        if (p.r > 1.5) {
          const g = ctx.createRadialGradient(px, py, 0, px, py, p.r * 4);
          g.addColorStop(0, p.gold ? `rgba(${colA},${a * 0.52})` : `rgba(${colN},${a * 0.40})`);
          g.addColorStop(1, `rgba(${colA},0)`);
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(px, py, p.r * 4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.beginPath(); ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.gold ? `rgba(${colA},${a})` : `rgba(${colN},${a})`;
        ctx.fill();
      }
      /* 暖米花瓣粒子：瓣形飘落、左右摇曳、缓缓翻转，白天的星辰 */
      if (theme === "rice") {
        for (const pt of petals) {
          pt.y += pt.vy; pt.rot += pt.vr;
          if (pt.y > h + 18) { pt.y = -18; pt.x = Math.random() * w; }
          const ex = pt.x + Math.sin(s1 * 0.9 + pt.ph) * pt.sway + mx * 18;
          const flip = 0.55 + 0.45 * Math.abs(Math.sin(s1 * 1.4 + pt.ph * 2));
          const col = PETAL_COLORS[pt.c] ?? PETAL_COLORS[0];
          ctx.save();
          ctx.translate(ex, pt.y + my * 10);
          ctx.rotate(pt.rot + Math.sin(s1 * 0.7 + pt.ph) * 0.5);
          ctx.scale(flip, 1);
          ctx.beginPath();
          ctx.moveTo(0, -pt.r);
          ctx.quadraticCurveTo(pt.r * 0.78, -pt.r * 0.15, 0, pt.r);
          ctx.quadraticCurveTo(-pt.r * 0.78, -pt.r * 0.15, 0, -pt.r);
          ctx.fillStyle = `rgba(${col},0.82)`;
          ctx.fill();
          ctx.strokeStyle = `rgba(${col},0.85)`;
          ctx.lineWidth = 0.7;
          ctx.beginPath(); ctx.moveTo(0, -pt.r * 0.8); ctx.lineTo(0, pt.r * 0.8); ctx.stroke();
          ctx.restore();
        }
      }
      /* 金色星尘上涌：大颗柔光尘粒左右摇曳着升起，动感最强的一层
         （暖米白天无此层，花瓣与花粉已足够） */
      for (const e of theme === "rice" ? [] : embers) {
        e.y -= e.vy;
        if (e.y < -14) { e.y = h + 14; e.x = Math.random() * w; }
        const ex = e.x + Math.sin(s1 * 1.1 + e.ph) * e.sway + mx * 26;
        const pulse = (0.55 + 0.45 * Math.sin(s1 * 2.2 + e.ph * 2)) * AS;
        const g = ctx.createRadialGradient(ex, e.y, 0, ex, e.y, e.r * 4.2);
        g.addColorStop(0, `rgba(${A},${0.85 * pulse})`);
        g.addColorStop(0.35, `rgba(${A},${0.32 * pulse})`);
        g.addColorStop(1, `rgba(${A},${0 * AS})`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(ex, e.y, e.r * 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex, e.y, e.r * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${W},${0.95 * pulse})`;
        ctx.fill();
      }
      /* 十字星芒：亮星一明一暗地闪，带四向光芒（暖米无星芒） */
      for (const s of theme === "rice" ? [] : sparkles) {
        const k = Math.max(0, Math.sin(s1 * s.sp + s.ph));
        const a = k * k * AS;
        if (a < 0.02) continue;
        const r = s.r * (0.5 + a * 0.9);
        const sx = s.x + mx * 12, sy = s.y + my * 9;
        const col = s.gold ? A : N;
        ctx.strokeStyle = `rgba(${col},${0.85 * a})`;
        ctx.lineWidth = 1.3; ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sx - r, sy); ctx.lineTo(sx + r, sy);
        ctx.moveTo(sx, sy - r); ctx.lineTo(sx, sy + r);
        ctx.stroke();
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 1.15);
        g.addColorStop(0, `rgba(${col},${0.5 * a})`);
        g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, r * 1.15, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx, sy, 1.7, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${W},${a})`; ctx.fill();
      }
      /* 流星：墨蓝/青冥每 1.1-2.7s 一颗（有时双发），朱砂夜更静、
         间隔拉长，暖米白天无流星 */
      if (theme !== "rice" && t > nextMeteor) {
        const spawn = () => meteors.push({
          x: w * (0.3 + Math.random() * 0.68), y: h * Math.random() * 0.32,
          vx: -(11 + Math.random() * 7), vy: 4.5 + Math.random() * 3,
          life: 0, max: 46 + Math.random() * 22,
        });
        spawn();
        if (theme !== "cinnabar" && Math.random() < 0.35) spawn();
        nextMeteor = t + (theme === "cinnabar"
          ? 2400 + Math.random() * 2200 : 1100 + Math.random() * 1600);
      }
      meteors = meteors.filter((m) => m.life < m.max);
      for (const m of meteors) {
        m.life += 1; m.x += m.vx; m.y += m.vy;
        const fade = Math.sin((m.life / m.max) * Math.PI);
        const tailX = m.x - m.vx * 16, tailY = m.y - m.vy * 16;
        const g = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
        g.addColorStop(0, `rgba(${W},${fade})`);
        g.addColorStop(0.22, `rgba(${N},${0.55 * fade})`);
        g.addColorStop(0.6, `rgba(${A},${0.22 * fade})`);
        g.addColorStop(1, `rgba(${A},${0 * AS})`);
        ctx.strokeStyle = g; ctx.lineWidth = 2.6; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(tailX, tailY); ctx.stroke();
        const hg = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, 13);
        hg.addColorStop(0, `rgba(${W},${0.9 * fade})`);
        hg.addColorStop(1, `rgba(${W},0)`);
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(m.x, m.y, 13, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(m.x, m.y, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${W},${fade})`; ctx.fill();
      }
      /* 切换扩散环：自画面中心荡开一圈本主题色的星辰涟漪 */
      if (age < 1500) {
        const k = age / 1500;
        const rr = (1 - Math.pow(1 - k, 3)) * Math.max(w, h) * 0.62;
        ctx.globalAlpha = 1;
        ctx.strokeStyle = `rgba(${A},${(1 - k) * 0.38 * AS})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(w / 2, h / 2, rr, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = `rgba(${A},${(1 - k) * 0.20 * AS})`;
        ctx.beginPath(); ctx.arc(w / 2, h / 2, rr * 0.82, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      /* 移动端（≤768px）：挖空登录卡矩形下的星辰。卡片已置顶为
         独立合成层、卡下另有实底遮罩，这里再让 Canvas 本身不在
         卡下逐帧重绘，三重隔离，底下特效刷新不再影响卡片局部闪动。
         Canvas 为 fixed 全屏，卡片视口坐标即画布 CSS 坐标。 */
      if (window.innerWidth <= 768) {
        const card = document.querySelector(".login-card-premium");
        if (card) {
          const r = card.getBoundingClientRect();
          ctx.clearRect(r.left - 3, r.top - 3, r.width + 6, r.height + 6);
        }
      }
    };
    resize();
    const loop = (t: number) => { if (!document.hidden) draw(t); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    const onResize = () => resize();
    const onMove = (e: PointerEvent) => {
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
    };
  }, [theme]);
  return <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />;
}

/** 右侧极简星轨仪：细金线同心环 + 一圈小字宫名 + 倾斜轨道，左缘渐隐。 */
function OrbitInstrument() {
  const [theme] = useTheme();
  const pal = themeDef(theme).canvas;
  const A = pal.accent, AS = pal.alpha;
  const line = `rgba(${A},${0.85 * AS})`;
  const faint = `rgba(${A},${0.42 * AS})`;
  const hair = `rgba(${A},${0.26 * AS})`;
  return (
    <div aria-hidden="true" className="login-orbit-pos">
      <div className="login-orbit-glow absolute inset-[6%] rounded-full" />
      <div className="login-orbit-in relative h-full w-full">
        {/* 外环：一圈小字宫名 + 细刻度，90s 一圈 */}
        <svg viewBox="0 0 800 800" className="login-spin-36 absolute inset-0 h-full w-full">
          <circle cx="400" cy="400" r="392" fill="none" stroke={line} strokeWidth="0.8" />
          <circle cx="400" cy="400" r="384" fill="none" stroke={hair} strokeWidth="0.7" />
          <circle cx="400" cy="400" r="338" fill="none" stroke={faint} strokeWidth="0.7" />
          {Array.from({ length: 120 }, (_, i) => {
            const long = i % 10 === 0;
            const p1 = polar800(384, i * 3);
            const p2 = polar800(long ? 366 : 375, i * 3);
            return <line key={i} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
              stroke={long ? line : faint} strokeWidth="0.7" />;
          })}
          {ORBIT_PALACES.map((name, i) => (
            <text key={name} x="400" y={400 - 356} textAnchor="middle" dominantBaseline="central"
              fontSize="17" fontWeight="600" letterSpacing="5"
              fill={i === 0 ? `rgba(${A},${1 * AS})` : `rgba(${A},${0.88 * AS})`}
              className="font-ziwei-serif" transform={`rotate(${i * 30} 400 400)`}>
              {name}
            </text>
          ))}
          {Array.from({ length: 12 }, (_, i) => {
            const p = polar800(356, i * 30 + 15);
            return <circle key={i} cx={p.x} cy={p.y} r="1.6" fill={`rgba(${A},${0.7 * AS})`} />;
          })}
        </svg>
        {/* 中环：十四主星化作星点与连线（不堆字），逆向 70s */}
        <svg viewBox="0 0 800 800" className="login-spin-rev-24 absolute inset-0 h-full w-full">
          <circle cx="400" cy="400" r="318" fill="none" stroke={faint} strokeWidth="0.7" />
          <circle cx="400" cy="400" r="252" fill="none" stroke={hair} strokeWidth="0.7" strokeDasharray="1 6" />
          <polygon fill="none" stroke={`rgba(${A},${0.30 * AS})`} strokeWidth="0.7"
            points={Array.from({ length: 14 }, (_, i) => {
              const p = polar800(i % 2 ? 262 : 306, (i * 360) / 14);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            }).join(" ")} />
          {Array.from({ length: 14 }, (_, i) => {
            const p = polar800(i % 2 ? 262 : 306, (i * 360) / 14);
            return (
              <g key={i}>
                <circle cx={p.x} cy={p.y} r={i === 0 ? 3.4 : 2.1}
                  fill={i === 0 ? pal.bright : `rgba(${A},${0.80 * AS})`} />
                {i === 0 && <circle cx={p.x} cy={p.y} r="9" fill="none"
                  stroke={`rgba(${A},${0.5 * AS})`} strokeWidth="0.7" />}
              </g>
            );
          })}
        </svg>
        {/* 内环：细刻度 + 四正标记，同向 48s */}
        <svg viewBox="0 0 800 800" className="login-spin-16 absolute inset-0 h-full w-full">
          <circle cx="400" cy="400" r="228" fill="none" stroke={faint} strokeWidth="0.7" />
          <circle cx="400" cy="400" r="168" fill="none" stroke={hair} strokeWidth="0.7" />
          {Array.from({ length: 60 }, (_, i) => {
            const p1 = polar800(228, i * 6);
            const p2 = polar800(i % 5 === 0 ? 214 : 221, i * 6);
            return <line key={i} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
              stroke={faint} strokeWidth="0.7" />;
          })}
          {[0, 90, 180, 270].map((deg) => {
            const p = polar800(196, deg);
            return (
              <path key={deg} transform={`translate(${p.x} ${p.y}) rotate(${deg})`}
                d="M0 -7 L1.8 0 L0 7 L-1.8 0 Z" fill={`rgba(${A},${0.8 * AS})`} />
            );
          })}
        </svg>
        {/* 倾斜椭圆轨道：浑天仪式三维感，虚线能量流动 */}
        <svg viewBox="0 0 800 800" className="absolute inset-0 h-full w-full overflow-visible">
          <ellipse cx="400" cy="400" rx="398" ry="138" fill="none"
            stroke={`rgba(${A},${0.55 * AS})`} strokeWidth="0.8"
            strokeDasharray="3 7" className="login-dash-flow"
            transform="rotate(-16 400 400)" />
          <ellipse cx="400" cy="400" rx="398" ry="138" fill="none"
            stroke={`rgba(${A},${0.30 * AS})`} strokeWidth="0.8"
            strokeDasharray="3 9" className="login-dash-flow-rev"
            transform="rotate(38 400 400)" />
          <ellipse cx="400" cy="400" rx="330" ry="330" fill="none"
            stroke={`rgba(${A},${0.10 * AS})`} strokeWidth="0.7" />
        </svg>
        {/* 扫光弧：两道亮弧沿外环/中环高速扫过，转动一眼可见 */}
        <svg viewBox="0 0 800 800" className="login-spin-7 absolute inset-0 h-full w-full overflow-visible">
          <circle cx="400" cy="400" r="392" fill="none" stroke={`rgba(${A},${0.95 * AS})`}
            strokeWidth="2.4" strokeLinecap="round" strokeDasharray="230 2233" />
          <circle cx="400" cy="400" r="392" fill="none" stroke={`rgba(${A},${0.35 * AS})`}
            strokeWidth="7" strokeLinecap="round" strokeDasharray="230 2233" />
        </svg>
        <svg viewBox="0 0 800 800" className="login-spin-rev-5 absolute inset-0 h-full w-full overflow-visible">
          <circle cx="400" cy="400" r="318" fill="none" stroke={`rgba(${A},${0.72 * AS})`}
            strokeWidth="2" strokeLinecap="round" strokeDasharray="150 1848" />
        </svg>
        {/* 轨道亮点：沿外圈 7s 绕行、内圈逆向 5s，动效一眼可见 */}
        <svg viewBox="0 0 800 800" className="login-spin-7 absolute inset-0 h-full w-full overflow-visible">
          {[0, 140, 255].map((deg, i) => {
            const p = polar800(392, deg);
            return (
              <g key={deg}>
                <circle cx={p.x} cy={p.y} r={i === 0 ? 5 : 3.4} fill={pal.bright} />
                <circle cx={p.x} cy={p.y} r={i === 0 ? 17 : 11} fill="none"
                  stroke={`rgba(${A},${0.45 * AS})`} strokeWidth="0.8" />
              </g>
            );
          })}
        </svg>
        <svg viewBox="0 0 800 800" className="login-spin-rev-5 absolute inset-0 h-full w-full overflow-visible">
          {[40, 200].map((deg) => {
            const p = polar800(252, deg);
            return <circle key={deg} cx={p.x} cy={p.y} r="3.6" fill={`rgba(${A},${0.95 * AS})`} />;
          })}
        </svg>
        {/* 盘心：克制小字 + 星芒，不抢卡片 */}
        <svg viewBox="0 0 800 800" className="absolute inset-0 h-full w-full">
          <circle cx="400" cy="400" r="112" fill="var(--login-scrim)" fillOpacity="0.38" stroke={faint} strokeWidth="0.7" />
          <circle cx="400" cy="400" r="102" fill="none" stroke={hair} strokeWidth="0.7" />
          <path d="M400 330 L403.5 344 L417 347.5 L403.5 351 L400 365 L396.5 351 L383 347.5 L396.5 344 Z"
            fill={`rgba(${A},${0.9 * AS})`} />
          <text x="400" y="402" textAnchor="middle" dominantBaseline="central"
            fontSize="23" fontWeight="700" letterSpacing="8" fill={`rgba(${A},${0.92 * AS})`}
            className="font-ziwei-serif">紫微斗数</text>
          <text x="400" y="436" textAnchor="middle" dominantBaseline="central"
            fontSize="10.5" letterSpacing="6" fill={`rgba(${A},${0.55 * AS})`}>ZIWEI DOU SHU</text>
          <line x1="352" y1="462" x2="448" y2="462" stroke={faint} strokeWidth="0.7" />
          <circle cx="400" cy="462" r="2" fill={`rgba(${A},${0.8 * AS})`} />
        </svg>
      </div>
    </div>
  );
}

function LoginBackdrop() {
  return (
    <div aria-hidden="true" className="login-backdrop pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* Canvas 全背景：星辰形态随主题变（北斗宿环/南斗朱砂/月亮银河/日光花瓣） */}
      <LoginCanvas />
      <OrbitInstrument />
      {/* 暗角：四周压暗，视线收向中央卡片 */}
      <div className="absolute inset-0"
        style={{ background: "var(--login-vignette)" }} />
    </div>
  );
}


/* ---- 第三方一键登录（GitHub / Google 跳转授权） ----
   点按钮直接跳 provider 授权页（authorization-code + PKCE + state，
   Google 另带 nonce），授权后回调根路径由 App 完成换令牌登录/绑定；
   不再输授权码、不再加载 GIS 组件。Client ID 与 Client Secret 都
   配置完整才启用；未配置完整时点击明确提示站长去后台补哪一项，
   不回退旧流程假装可用。linkToken 非空时为「绑定到当前账号」模式。
   内嵌环境（iframe）里授权页在新窗口打开，登录完成后原窗口经
   storage 事件自动同步登录状态；独立站点则同窗口跳转。 */
const GithubIcon = (
  <svg viewBox="0 0 16 16" className="h-5 w-5 shrink-0" fill="currentColor" aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
);
const GoogleIcon = (
  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
    <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.87c2.26-2.09 3.58-5.16 3.58-8.81Z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.92l-3.87-3c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.1A11.99 11.99 0 0 0 12 24Z" />
    <path fill="#FBBC05" d="M5.27 14.27a7.2 7.2 0 0 1 0-4.54V6.63H1.29a12 12 0 0 0 0 10.74l3.98-3.1Z" />
    <path fill="#EA4335" d="M12 4.77c1.76 0 3.35.61 4.58 1.8l3.44-3.44A11.98 11.98 0 0 0 1.29 6.63l3.98 3.1C6.22 6.88 8.87 4.77 12 4.77Z" />
  </svg>
);

type ProvidersState = ApiResponse<typeof api, "authProviders">;

export function OAuthButtons({ linkToken, boundProviders, dark, persist, onNotice }: {
  /** 非空=绑定模式（已登录账号），空=登录/注册模式。 */
  linkToken: string;
  boundProviders?: string[];
  /** 登录页深色卡片样式；账号面板用默认样式。 */
  dark?: boolean;
  /** 登录成功后是否保持登录 30 天（登录页勾选状态，绑定模式忽略）。 */
  persist?: boolean;
  onNotice: (msg: string, isError: boolean) => void;
}) {
  const [providers, setProviders] = useState<ProvidersState | null>(null);
  const [busy, setBusy] = useState("");
  /* 已发起跳转时的授权页地址：内嵌环境新窗口被拦截时给手动入口。 */
  const [redirect, setRedirect] = useState<{ provider: OAuthProviderId; url: string } | null>(null);

  useEffect(() => {
    let alive = true;
    api.authProviders({})
      .then((r) => { if (alive) setProviders(r); })
      .catch(() => {
        if (alive) setProviders({
          githubEnabled: false, googleEnabled: false,
          githubClientId: "", googleClientId: "",
          githubSecretConfigured: false, googleSecretConfigured: false,
          emailCodeEnabled: false,
        });
      });
    return () => { alive = false; };
  }, []);

  const start = async (provider: OAuthProviderId) => {
    const name = OAUTH_PROVIDER_NAME[provider];
    if (!providers) {
      onNotice("正在读取一键登录配置，请稍候再点。", true);
      return;
    }
    const clientId = provider === "github"
      ? providers.githubClientId : providers.googleClientId;
    const secretConfigured = provider === "github"
      ? providers.githubSecretConfigured : providers.googleSecretConfigured;
    const enabled = provider === "github"
      ? providers.githubEnabled : providers.googleEnabled;
    if (!enabled) {
      const missing = !clientId && !secretConfigured
        ? `${name} Client ID 与 Client Secret`
        : !clientId ? `${name} Client ID` : `${name} Client Secret`;
      onNotice(
        `${name} 一键登录尚未配置完整：管理员在「用户管理 → 第三方一键登录」确认 Client ID，并在 Cloudflare Worker secret 填入 ${missing} 后即可启用。`,
        true);
      return;
    }
    setBusy(provider);
    try {
      const url = await buildAuthorizeUrl(provider, clientId, {
        linkToken, persist: persist !== false,
      });
      setRedirect({ provider, url });
      if (window.self === window.top) {
        window.location.href = url;
      } else {
        const opened = window.open(url, "_blank");
        if (!opened)
          onNotice(`浏览器拦截了新窗口，请点下方链接打开 ${name} 授权页。`, true);
      }
    } catch {
      setBusy("");
      setRedirect(null);
      onNotice(`无法发起 ${name} 授权，请稍后重试。`, true);
    }
  };

  const btnCls = dark
    ? "flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[var(--login-accent)]/35 bg-[var(--login-accent)]/[0.06] px-2 py-2.5 text-[14px] font-bold text-[var(--login-ink)] transition hover:border-[var(--login-accent)]/70 hover:bg-[var(--login-accent)]/[0.12] disabled:opacity-60"
    : "flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-2.5 text-[14px] font-bold text-[var(--text)] transition hover:border-[var(--gold)] disabled:opacity-60";
  const githubBound = boundProviders?.includes("github");
  const googleBound = boundProviders?.includes("google");
  const verb = linkToken ? "绑定" : "登录";
  const bothShown = !githubBound && !googleBound;

  return (
    <div>
      <div className={`grid gap-2.5 ${bothShown ? "grid-cols-2" : "grid-cols-1"}`}>
        {!githubBound && (
          <button type="button" disabled={!!busy} onClick={() => void start("github")}
            aria-label={`使用 GitHub 一键${verb}`}
            className={btnCls}>
            {GithubIcon}
            {busy === "github" ? "跳转中…" : `GitHub ${verb}`}
          </button>
        )}
        {!googleBound && (
          <button type="button" disabled={!!busy} onClick={() => void start("google")}
            aria-label={`使用 Google 一键${verb}`}
            className={btnCls}>
            {GoogleIcon}
            {busy === "google" ? "跳转中…" : `Google ${verb}`}
          </button>
        )}
      </div>
      {redirect && (
        <div role="status"
          className={`mt-3 rounded-xl border px-4 py-3 text-center text-sm leading-6 ${dark
            ? "border-[var(--login-accent)]/40 bg-[var(--login-accent)]/[0.07] text-[var(--login-ink-2)]"
            : "border-[var(--gold)]/50 bg-[var(--gold)]/[0.07] text-[var(--text)]"}`}>
          <p>
            正在前往 {OAUTH_PROVIDER_NAME[redirect.provider]} 授权页，
            授权后自动{linkToken ? "完成绑定" : "入阁"}。
          </p>
          <a href={redirect.url} target="_blank" rel="noreferrer"
            className={`font-bold underline underline-offset-4 ${dark ? "text-[var(--login-bright)]" : "text-[var(--gold)]"}`}>
            若未自动跳转，点此打开 {OAUTH_PROVIDER_NAME[redirect.provider]} 授权页 →
          </a>
          <div>
            <button type="button"
              onClick={() => { setRedirect(null); setBusy(""); }}
              className="mt-1 text-[12px] underline underline-offset-4 opacity-75 hover:opacity-100">
              取消
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function LoginScreen({ onAuthed, onGuest, onAnnual, guestTrialUsed, notice }: {
  starfield: ReactNode;
  onAuthed: (user: AuthUser, token: string, persist: boolean) => void;
  onGuest: () => void;
  /** 2027 年度运势报告入口：游客进入并在排盘后直接生成简版报告。 */
  onAnnual?: () => void;
  /** 本机游客体验（排盘 + 一次完整解读）是否已用完，用完只引导注册/登录。 */
  guestTrialUsed: boolean;
  /** 第三方授权回调失败等外部提示，进页即显示在表单上方。 */
  notice?: string;
}) {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [persist, setPersist] = useState(true);
  const [error, setError] = useState(notice ?? "");
  const [busy, setBusy] = useState(false);
  const [emailCode, setEmailCode] = useState("");
  const [codeSending, setCodeSending] = useState(false);
  const [codeCountdown, startCodeCountdown] = useCountdown();
  const [codeNotice, setCodeNotice] = useState("");
  /* 是否强制验码：null=读取中。后台开关开且发信已配置才强制填码；
     默认关，可直接注册且不显示验证码框（服务端同口径）。 */
  const [emailCodeEnabled, setEmailCodeEnabled] = useState<boolean | null>(null);
  // 文案随主题变：副标题/tagline/游客文案各套气质不同（theme.tsx copy）
  const [theme] = useTheme();
  const copy = themeDef(theme).copy;

  useEffect(() => {
    let alive = true;
    api.authProviders({})
      .then((r) => { if (alive) setEmailCodeEnabled(r.emailCodeEnabled); })
      .catch(() => { if (alive) setEmailCodeEnabled(false); });
    return () => { alive = false; };
  }, []);

  const sendRegisterCode = async () => {
    const mail = email.trim();
    const check = validateEmail(mail);
    if (!check.ok) { setError(check.error); return; }
    setError(""); setCodeNotice(""); setCodeSending(true);
    try {
      const r = await api.authSendEmailCode({ email: mail, purpose: "register" });
      if (r.ok) {
        startCodeCountdown(r.retryAfterSeconds || 60);
        setCodeNotice(`验证码已发送到 ${mail}，10 分钟内有效，请查收（留意垃圾箱）。`);
      } else {
        if (!r.configured) setEmailCodeEnabled(false);
        if (r.retryAfterSeconds > 0 && r.retryAfterSeconds <= 60)
          startCodeCountdown(r.retryAfterSeconds);
        setError(r.error || "验证码发送失败，请稍后重试。");
      }
    } catch {
      setError("网络或服务暂时不可用，验证码发送失败，请稍后重试。");
    } finally { setCodeSending(false); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = username.trim();
    const mail = email.trim();
    if (tab === "login" && name.length < 1) { setError("请填写用户名或邮箱。"); return; }
    // 注册只用邮箱：格式 + 主流域名白名单，拦截临时邮箱（与服务端同一口径）。
    if (tab === "register") {
      const check = validateEmail(mail);
      if (!check.ok) { setError(check.error); return; }
      if (emailCodeEnabled && !/^\d{6}$/.test(emailCode.trim())) {
        setError("请先点「发送验证码」，再填写邮件里的 6 位验证码。");
        return;
      }
    }
    if (password.length < 8) { setError("密码至少 8 位。"); return; }
    if (tab === "register" && password !== confirm) {
      setError("两次输入的密码不一致，请重新确认。"); return;
    }
    setError(""); setBusy(true);
    try {
      const r = tab === "register"
        ? await api.authRegister({
            email: mail,
            displayName: displayName.trim() || undefined, password,
            emailCode: emailCode.trim() || undefined,
          })
        : await api.authLogin({ username: name, password });
      if (r.ok && r.user) {
        // 运营埋点：只记注册/登录方式，不记邮箱/用户名
        track(tab === "register" ? "register" : "login",
          { category: "auth", label: tab === "register" ? "email" : "password" });
        onAuthed(r.user, r.token, persist);
      }
      else setError(r.error || "操作失败，请重试。");
    } catch {
      setError("网络或服务暂时不可用，请稍后重试。");
    } finally { setBusy(false); }
  };

  /* 下划线输入（效果图式）：左图标 + 占位文字，聚焦时金线自左生长 */
  const fieldIcons: Record<string, ReactNode> = {
    "auth-username": (
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[var(--login-accent-soft)]/80" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5" strokeLinecap="round" />
      </svg>
    ),
    "auth-email": (
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[var(--login-accent-soft)]/80" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="m4 7 8 6 8-6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    "auth-code": (
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[var(--login-accent-soft)]/80" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3Z" strokeLinejoin="round" /><path d="m9 12 2 2 4-4.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    "auth-display": (
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[var(--login-accent-soft)]/80" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z" strokeLinejoin="round" />
      </svg>
    ),
    "auth-password": (
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[var(--login-accent-soft)]/80" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      </svg>
    ),
    "auth-confirm": (
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[var(--login-accent-soft)]/80" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="m9 15.2 2 2 4-4.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  };
  const underlineField = (id: string, label: ReactNode, input: ReactNode) => (
    <div className="group mt-6">
      <label htmlFor={id} className="sr-only">{label}</label>
      <div className="relative flex items-center gap-3 border-b border-[var(--login-accent)]/18 pb-1 transition-colors group-focus-within:border-[var(--login-accent)]/35">
        {fieldIcons[id]}
        <div className="relative min-w-0 flex-1">{input}</div>
        <span aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -bottom-px h-px origin-left scale-x-0 bg-gradient-to-r from-[var(--login-bright)] via-[var(--login-accent)] to-transparent transition-transform duration-500 ease-out group-focus-within:scale-x-100" />
      </div>
    </div>
  );
  const lineInputCls = "login-line-input w-full appearance-none rounded-none border-0 bg-transparent px-0.5 py-2 text-base text-[var(--login-ink)] shadow-none caret-[var(--login-accent)] outline-none focus:border-0 focus:shadow-none focus:outline-none focus:ring-0 focus-visible:outline-none placeholder:font-ziwei-serif placeholder:text-[15px] placeholder:tracking-[0.14em] placeholder:text-[var(--login-faint)]";

  const pwField = (id: string, label: string, value: string,
    set: (v: string) => void, autoComplete: string,
    field: typeof FIELDS.authLogin.password) => underlineField(id, label, (
    <>
      <input id={id} type={showPw ? "text" : "password"} value={value}
        autoComplete={autoComplete} {...field}
        onChange={(e) => set(e.target.value)} className={`${lineInputCls} pr-14`}
        placeholder={id === "auth-confirm" ? "确认密码" : tab === "register" ? "密码（至少 8 位）" : "密码"} />
      <button type="button" onClick={() => setShowPw((v) => !v)}
        aria-label={showPw ? "隐藏密码" : "显示密码"}
        className="absolute right-0 top-1/2 -translate-y-1/2 px-1 py-1 text-xs tracking-widest text-[var(--login-faint)] transition-colors hover:text-[var(--login-accent)]">
        {showPw ? "隐藏" : "显示"}
      </button>
    </>
  ));

  return (
    <div className="relative min-h-screen text-[var(--text)]"
      style={{ background: "var(--login-bg)" }}>
      <SafeAreaTopScrim backgroundColor="var(--login-scrim)" />
      <LoginBackdrop />
      {/* 右上角悬浮：姊妹站问月楼入口 + GitHub 开源仓库入口（主题按钮左侧）+ 主题切换（点击轮换下一套，全站同步并记住） */}
      <div className="login-theme-switch absolute right-4 top-3 z-20 flex items-center gap-1 pt-safe">
        <a href="https://wenyue.damengmeng.us.ci/?utm_source=guanxing&utm_medium=site&utm_campaign=cross"
          target="_blank" rel="noopener noreferrer"
          onClick={() => track("external_click",
            { category: "external", label: "wenyuelou" })}
          aria-label="姊妹站问月楼 · 塔罗占卜"
          title="问月楼 · 塔罗占卜（姊妹站）"
          className="flex shrink-0 items-center gap-1 px-1.5 py-1.5 text-[13px] tracking-[0.18em] text-[var(--login-dim)] transition-colors hover:text-[var(--login-accent)] active:scale-95">
          <span aria-hidden="true">☾</span>问月楼
        </a>
        <a href="https://github.com/mowangniu340-eng/guanxing-agent"
          target="_blank" rel="noopener noreferrer"
          onClick={() => track("external_click",
            { category: "external", label: "github" })}
          aria-label="观星阁 GitHub 开源仓库"
          title="GitHub 开源仓库"
          className="flex shrink-0 items-center px-1.5 py-1.5 text-[var(--login-dim)] transition-colors hover:text-[var(--login-accent)] active:scale-95">
          <svg viewBox="0 0 16 16" aria-hidden="true" className="h-[18px] w-[18px]" fill="currentColor">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
          </svg>
        </a>
        <ThemeSwitcher />
      </div>
      {/* 卡片严格居中；星轨仪在右侧若隐若现，左侧星空留白 */}
      <main className="relative z-10 flex min-h-dvh-safe w-full flex-col items-center justify-center px-4 py-8 pb-safe sm:px-10">
        {/* 主体：毛玻璃金边卡——半透明让星尘透过、细金边、内侧高光。
            外包 wrapper 承载移动端卡下实底遮罩（login-card-shield，
            桌面隐藏）：遮罩介于星辰 backdrop 与卡片之间，卡片置顶
            独立合成层，底下特效逐帧刷新不再透到卡面局部闪动。 */}
        <div className="login-card-wrap relative w-full max-w-[440px]">
          <div aria-hidden="true" className="login-card-shield" />
          <div className="login-rise login-card-premium relative w-full rounded-[22px] px-6 pb-7 pt-8 sm:px-10">
          {/* 内框细金线 + 顶部光泽：双层发丝框是高级感的关键 */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-[7px] rounded-[16px] border border-[var(--login-accent)]/12" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[var(--login-bright)]/70 to-transparent" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[22px]"
            style={{ background: "radial-gradient(ellipse 90% 46% at 50% -6%, color-mix(in srgb, var(--login-accent) 10%, transparent) 0%, transparent 62%)" }} />
          <header className="relative text-center">
            {/* 星盘徽记：罗盘星芒 + 轨道环（效果图卡顶） */}
            <svg viewBox="0 0 120 76" aria-hidden="true" className="mx-auto h-12 w-[86px] text-[var(--login-accent)]"
              fill="none" stroke="currentColor" strokeWidth="1.3">
              <ellipse cx="60" cy="52" rx="46" ry="15" opacity="0.75" />
              <ellipse cx="60" cy="52" rx="34" ry="10.5" opacity="0.55" />
              <path d="M60 4 L63.5 24 L82 30 L63.5 36 L60 56 L56.5 36 L38 30 L56.5 24 Z"
                fill="var(--login-accent)" fillOpacity="0.16" strokeLinejoin="round" />
              <path d="M34 58 L60 40 L86 58 L60 70 Z" opacity="0.85" strokeLinejoin="round" />
              <circle cx="60" cy="30" r="3" fill="var(--login-bright)" stroke="none" />
              <circle cx="20" cy="38" r="1.8" fill="var(--login-bright)" stroke="none" />
              <circle cx="101" cy="30" r="1.5" fill="var(--login-bright)" stroke="none" />
            </svg>
            <h1 className="login-title-shine mt-2 bg-gradient-to-r from-[var(--login-deep)] via-[var(--login-bright)] to-[var(--login-deep)] bg-clip-text font-ziwei-serif text-[42px] font-black leading-tight tracking-[0.22em] text-transparent [text-indent:0.22em]">
              观星阁
            </h1>
            <div aria-hidden="true" className="mx-auto mt-2 flex w-60 items-center gap-3">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[var(--login-accent-soft)]/55" />
              <span className="text-[12px] font-medium tracking-[0.55em] text-[var(--login-accent-soft)] [text-indent:0.55em]">GUANXING</span>
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[var(--login-accent-soft)]/55" />
            </div>
            <p key={theme} className="card-expand mt-3.5 font-ziwei-serif text-[14px] tracking-[0.3em] text-[var(--login-dim)] [text-indent:0.3em]">
              {copy.subtitle}
            </p>
          </header>

          <form onSubmit={(e) => void submit(e)} className="relative mt-2">
            <div className="mt-4 flex justify-center gap-10" role="group" aria-label="登录或注册">
              {([["login", "登 录"], ["register", "注 册"]] as const).map(([t, label]) => (
                <button key={t} type="button" aria-pressed={tab === t}
                  onClick={() => { setTab(t); setError(""); }}
                  className={`relative pb-2 font-ziwei-serif text-[17px] transition-colors ${tab === t
                    ? "font-bold text-[var(--login-ink)]" : "text-[var(--login-faint)] hover:text-[var(--login-ink-2)]"}`}>
                  {label}
                  <span aria-hidden="true"
                    className={`absolute inset-x-0 -bottom-px h-[2px] origin-center bg-gradient-to-r from-[var(--login-deep)] via-[var(--login-bright)] to-[var(--login-deep)] transition-transform duration-300 ${tab === t ? "scale-x-100" : "scale-x-0"}`} />
                </button>
              ))}
            </div>

            {tab === "register" ? (
              <>
                {underlineField("auth-email", "邮箱", (
                  <input id="auth-email" type="email" value={email} {...FIELDS.authRegister.email}
                    autoComplete="email" autoCapitalize="none"
                    onChange={(e) => setEmail(e.target.value)} className={lineInputCls}
                    placeholder="邮箱" />
                ))}
                <p className="mt-2 text-[12px] leading-5 text-[var(--login-faint)]">
                  请使用 QQ、163、Gmail 等常用邮箱注册，不支持临时邮箱。
                </p>
                {emailCodeEnabled !== false && underlineField("auth-code", "邮箱验证码", (
                  <>
                    <input id="auth-code" type="text" value={emailCode}
                      {...FIELDS.authRegister.emailCode}
                      autoComplete="one-time-code" inputMode="numeric"
                      maxLength={6} autoCapitalize="none"
                      onChange={(e) => setEmailCode(
                        e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className={`${lineInputCls} pr-28 tracking-[0.3em]`}
                      placeholder="邮箱验证码" />
                    <button type="button"
                      disabled={codeSending || codeCountdown > 0}
                      onClick={() => void sendRegisterCode()}
                      aria-label="发送邮箱验证码"
                      className="absolute right-0 top-1/2 -translate-y-1/2 whitespace-nowrap px-1 py-1 text-xs font-bold tracking-widest text-[var(--login-accent)] transition-colors hover:text-[var(--login-bright)] disabled:opacity-50">
                      {codeSending ? "发送中…"
                        : codeCountdown > 0 ? `${codeCountdown} 秒后重发`
                        : "发送验证码"}
                    </button>
                  </>
                ))}
                <p className="mt-2 text-[12px] leading-5 text-[var(--login-faint)]">
                  {emailCodeEnabled === false
                    ? "邮箱验证码当前未启用，可直接注册，无需验证码。"
                    : "验证码 10 分钟内有效，60 秒内只能发送一次。"}
                </p>
                {codeNotice && (
                  <p role="status" className="mt-2 text-[12px] leading-5 text-[var(--login-accent)]">
                    {codeNotice}
                  </p>
                )}
              </>
            ) : underlineField("auth-username", "用户名或邮箱", (
              <input id="auth-username" type="text" value={username} {...FIELDS.authLogin.username}
                autoComplete="username" autoCapitalize="none"
                onChange={(e) => setUsername(e.target.value)} className={lineInputCls}
                placeholder="用户名或邮箱" />
            ))}
            {tab === "register" && underlineField("auth-display", (
              <>显示昵称 <span className="font-normal tracking-normal text-[var(--dim)]/70">（可选）</span></>
            ), (
              <input id="auth-display" type="text" value={displayName} {...FIELDS.authRegister.displayName}
                autoComplete="nickname"
                onChange={(e) => setDisplayName(e.target.value)} className={lineInputCls}
                placeholder="显示昵称（可选）" />
            ))}
            {pwField("auth-password", "密码", password, setPassword,
              tab === "register" ? "new-password" : "current-password",
              tab === "register" ? FIELDS.authRegister.password : FIELDS.authLogin.password)}
            {tab === "register" && pwField("auth-confirm", "确认密码", confirm, setConfirm,
              "new-password", FIELDS.authRegister.password)}

            <label className="mt-6 flex cursor-pointer items-center gap-2.5 text-[13px] text-[var(--login-dim)]">
              <input type="checkbox" checked={persist}
                onChange={(e) => setPersist(e.target.checked)}
                className="h-4 w-4 shrink-0 accent-[var(--login-accent-soft)]" />
              保持登录 30 天
              <span className="text-[var(--login-faint)]">（共用设备建议取消）</span>
            </label>

            {error && (
              <p role="alert"
                className="mt-4 rounded-lg border border-[var(--vermillion)]/40 bg-[var(--vermillion)]/10 px-3.5 py-2.5 text-center text-sm leading-5 text-[var(--bad)]">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy}
              className="login-btn-flow mt-7 w-full rounded-full py-3.5 font-ziwei-serif text-[17px] font-black tracking-[0.34em] text-[var(--login-btn-text)] transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60 [text-indent:0.34em]"
              style={{ background: "var(--login-btn-bg)" }}>
              {busy ? (tab === "register" ? "创建中…" : "入阁中…")
                : tab === "register" ? "注册入阁" : "入 阁 →"}
            </button>
            <div aria-hidden="true" className="mx-auto mb-4 mt-7 flex w-52 items-center gap-3">
              <span className="h-px flex-1 bg-[var(--login-accent)]/15" />
              <span className="text-[11px] tracking-[0.3em] text-[var(--login-faint)] [text-indent:0.3em]">一键登录</span>
              <span className="h-px flex-1 bg-[var(--login-accent)]/15" />
            </div>
            <OAuthButtons linkToken="" dark persist={persist}
              onNotice={(msg) => setError(msg)} />
            {onAnnual && (
              <button type="button" disabled={busy}
                aria-label="2027 年度运势报告：排一次盘，看全年事业财运感情应期，游客可先看简版"
                onClick={() => {
                  if (guestTrialUsed) {
                    setTab("register");
                    setError("游客体验已用完，注册后可生成完整版 2027 年度运势报告。");
                  } else onAnnual();
                }}
                className="mt-6 block w-full rounded-2xl border border-[var(--login-accent)]/45 bg-[var(--login-accent)]/[0.07] px-4 py-3.5 text-left transition-colors hover:border-[var(--login-accent)] disabled:opacity-60">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-ziwei-serif text-[17px] font-black tracking-wide text-[var(--login-bright)]">
                    2027 年度运势报告
                  </span>
                  <span className="shrink-0 rounded-full bg-[var(--login-accent)] px-2 py-0.5 text-[11px] font-bold text-[var(--login-btn-text)]">
                    游客简版
                  </span>
                </span>
                <span className="mt-1 block text-[12px] leading-5 text-[var(--login-dim)]">
                  排一次盘，看全年事业、财运、感情应期；完整版与长图海报注册后解锁。
                </span>
              </button>
            )}
            {guestTrialUsed ? (
              <p role="status"
                className="mt-5 rounded-lg border border-[var(--login-accent)]/30 bg-[var(--login-accent)]/[0.06] px-3.5 py-2.5 text-center text-[13px] leading-6 text-[var(--login-ink-2)]">
                {copy.guestUsed}
                <br />
                注册或入阁后可继续使用。
              </p>
            ) : (
              <div key={theme} className="card-expand mt-6 text-center">
                <div aria-hidden="true" className="mx-auto mb-4 flex w-40 items-center gap-3">
                  <span className="h-px flex-1 bg-[var(--login-accent)]/15" />
                  <span className="text-[11px] tracking-[0.3em] text-[var(--login-faint)] [text-indent:0.3em]">或</span>
                  <span className="h-px flex-1 bg-[var(--login-accent)]/15" />
                </div>
                <button type="button" disabled={busy} onClick={onGuest}
                  className="font-ziwei-serif text-[15px] tracking-[0.18em] text-[var(--login-dim)] underline decoration-[var(--login-accent)]/40 underline-offset-8 transition-colors hover:text-[var(--login-bright)] disabled:opacity-60">
                  {copy.guestLabel}
                </button>
              </div>
            )}
            <p className="mt-6 text-center text-[11px] leading-4 text-[var(--login-faint)]">
              密码加密存储；邮箱仅用于登录与验证码验证。出生信息默认不保存，主动点「保存命盘」才存入账号。
            </p>
          </form>
          </div>
        </div>

        <div className="login-rise mt-7 w-full max-w-[440px] text-center" style={{ animationDelay: "0.18s" }}>
          <div key={theme} className="card-expand">
            <p className="font-ziwei-serif text-[15px] tracking-[0.42em] text-[var(--login-accent-soft)] [text-indent:0.42em]">
              {copy.tagline}
            </p>
            <p aria-hidden="true" className="mt-2 text-[10px] tracking-[0.4em] text-[var(--login-faint)] [text-indent:0.4em]">
              {copy.taglineEn}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

/* ================= 我的命盘档案（入口页） ================= */

export function SavedChartsSection({ onPick }: {
  onPick: (birth: BirthLike) => Promise<void>;
}) {
  const [charts, setCharts] = useState<SavedChart[] | null>(null);
  const [picking, setPicking] = useState("");
  useEffect(() => {
    let alive = true;
    api.savedChartsList({ token: getToken() })
      .then((r) => { if (alive) setCharts(r.ok ? r.charts : []); })
      .catch(() => { if (alive) setCharts([]); });
    return () => { alive = false; };
  }, []);
  if (!charts || charts.length === 0) return null;
  return (
    <section aria-label="我的命盘档案"
      className="mt-4 rounded-[var(--radius)] border border-[var(--gold)]/50 bg-[var(--surface)] p-4">
      <h2 className="font-ziwei-serif text-base font-bold text-[var(--gold)]">我的命盘档案</h2>
      <p className="mt-0.5 text-[12px] text-[var(--dim)]">点一张直接排盘对话，不用再输生日。</p>
      <ul className="mt-2.5 grid gap-2">
        {charts.map((c) => (
          <li key={c.id}>
            <button type="button" disabled={!!picking}
              aria-label={`用命盘档案${c.label || "未命名"}排盘`}
              onClick={() => {
                setPicking(c.id);
                void onPick({
                  date: c.date, time: c.time, gender: c.gender,
                  city: c.city || undefined, name: chartNameOf(c.label),
                }).finally(() => setPicking(""));
              }}
              className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-left hover:border-[var(--gold)] disabled:opacity-60">
              <span className="min-w-0">
                <span className="block truncate font-ziwei-serif text-[15px] font-bold">
                  {c.label || "未命名命盘"}
                </span>
                <span className="block text-[12px] text-[var(--dim)]">
                  {c.date} {c.time} · {c.gender === "male" ? "男" : "女"}{c.city ? ` · ${c.city}` : ""}
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-[var(--gold)] px-3 py-1 text-[12px] font-bold text-[var(--on-accent)]">
                {picking === c.id ? "排盘中…" : "排盘 →"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ================= 账号管理面板 ================= */

export function AccountPanel({ user, currentBirth, onClose, onUserChange, onLogout, onReplayTour, onPickSaved }: {
  user: AuthUser;
  currentBirth: BirthLike | null;
  onClose: () => void;
  onUserChange: (user: AuthUser) => void;
  onLogout: () => void;
  onReplayTour: () => void;
  onPickSaved: (birth: BirthLike) => Promise<void>;
}) {
  const [tab, setTab] = useState<"account" | "charts" | "admin">("account");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const tabs: { key: typeof tab; label: string }[] = [
    { key: "account", label: "我的账号" },
    { key: "charts", label: "命盘档案" },
    ...(user.role === "admin" ? [{ key: "admin" as const, label: "用户管理" }] : []),
  ];
  const flash = (msg: string) => { setNotice(msg); setError(""); };
  const fail = (msg: string) => { setError(msg); setNotice(""); };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center"
      role="dialog" aria-modal="true" aria-label="账号管理"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`flex max-h-[92dvh] w-full flex-col rounded-t-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition-[max-width] sm:rounded-2xl ${tab === "admin" ? "max-w-5xl" : "max-w-lg"}`}>
        <header className="flex shrink-0 items-center gap-3 border-b border-[var(--border)] px-4 py-3">
          <MyAvatar name={user.displayName} size={40} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-ziwei-serif text-base font-bold">
              {user.displayName}
              {user.role === "admin" && (
                <span className="ml-2 rounded-full bg-[var(--vermillion)] px-2 py-0.5 align-middle text-[11px] font-bold text-white">管理员</span>
              )}
            </p>
            <p className="truncate text-[12px] text-[var(--dim)]">
              用户名 {user.username}{user.email ? ` · ${user.email}` : ""} · 注册于 {fmtDate(user.createdAt)}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭账号管理"
            className="shrink-0 rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
            关闭
          </button>
        </header>

        <div className="flex shrink-0 gap-1.5 px-4 pt-3" role="group" aria-label="账号管理页签">
          {tabs.map((t) => (
            <button key={t.key} type="button" aria-pressed={tab === t.key}
              onClick={() => { setTab(t.key); setNotice(""); setError(""); }}
              className={`rounded-full px-3.5 py-1.5 text-sm ${tab === t.key
                ? "bg-[var(--gold)] font-bold text-[var(--on-accent)]"
                : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 pb-safe">
          {notice && <p role="status" className="mb-3 rounded-lg border border-[var(--ke)] bg-[var(--ke)]/15 px-3 py-2 text-sm">{notice}</p>}
          {error && <p role="alert" className="mb-3 rounded-lg border border-[var(--vermillion)] bg-[var(--vermillion)]/10 px-3 py-2 text-sm">{error}</p>}
          {tab === "account" && (
            <AccountTab user={user} onUserChange={onUserChange}
              onLogout={onLogout} onReplayTour={onReplayTour} flash={flash} fail={fail} />
          )}
          {tab === "charts" && (
            <ChartsTab user={user} currentBirth={currentBirth}
              onPickSaved={async (b) => { onClose(); await onPickSaved(b); }}
              flash={flash} fail={fail} />
          )}
          {tab === "admin" && user.role === "admin" && (
            <AdminTab me={user} flash={flash} fail={fail} />
          )}
        </div>
      </div>
    </div>
  );
}

function countOf(kind: "ledger" | "archive" | "mood"): number {
  try {
    const raw = JSON.parse(readData(kind) ?? "[]") as unknown[];
    return Array.isArray(raw) ? raw.length : 0;
  } catch { return 0; }
}

function AccountTab({ user, onUserChange, onLogout, onReplayTour, flash, fail }: {
  user: AuthUser;
  onUserChange: (u: AuthUser) => void;
  onLogout: () => void;
  onReplayTour: () => void;
  flash: (m: string) => void;
  fail: (m: string) => void;
}) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [bindMail, setBindMail] = useState(user.email);
  const [bindPw, setBindPw] = useState("");
  const [bindCode, setBindCode] = useState("");
  const [bindCodeSending, setBindCodeSending] = useState(false);
  const [bindCountdown, startBindCountdown] = useCountdown();
  /* 后台开关开且发信已配置才强制填码；默认关可直接绑定（服务端同口径）。 */
  const [emailCodeEnabled, setEmailCodeEnabled] = useState<boolean | null>(null);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [deletePw, setDeletePw] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState("");
  const [nameError, setNameError] = useState("");

  const saveName = async () => {
    if (!displayName.trim()) { setNameError("昵称不能为空，填一个再保存。"); return; }
    setNameError("");
    setBusy("name");
    try {
      const r = await api.authUpdateProfile({ token: getToken(), displayName: displayName.trim() });
      if (r.ok && r.user) { onUserChange(r.user); flash("昵称已更新。"); }
      else fail(r.error || "更新失败，请重试。");
    } catch { fail("更新失败，请稍后重试。"); } finally { setBusy(""); }
  };
  useEffect(() => {
    let alive = true;
    api.authProviders({})
      .then((r) => { if (alive) setEmailCodeEnabled(r.emailCodeEnabled); })
      .catch(() => { if (alive) setEmailCodeEnabled(false); });
    return () => { alive = false; };
  }, []);
  const sendBindCode = async () => {
    const check = validateEmail(bindMail.trim());
    if (!check.ok) { fail(check.error); return; }
    setBindCodeSending(true);
    try {
      const r = await api.authSendEmailCode({
        email: bindMail.trim(), purpose: "bind", token: getToken(),
      });
      if (r.ok) {
        startBindCountdown(r.retryAfterSeconds || 60);
        flash(`验证码已发送到 ${bindMail.trim()}，10 分钟内有效，请查收（留意垃圾箱）。`);
      } else {
        if (!r.configured) setEmailCodeEnabled(false);
        if (r.retryAfterSeconds > 0 && r.retryAfterSeconds <= 60)
          startBindCountdown(r.retryAfterSeconds);
        fail(r.error || "验证码发送失败，请稍后重试。");
      }
    } catch { fail("验证码发送失败，请稍后重试。"); }
    finally { setBindCodeSending(false); }
  };
  const saveEmail = async () => {
    // 绑定/更换邮箱与注册同一校验：格式 + 主流域名白名单，拦截临时邮箱。
    const check = validateEmail(bindMail);
    if (!check.ok) { fail(check.error); return; }
    // 同邮箱重绑免码；变更邮箱且强制验码开启时须验码（服务端同口径）
    const sameEmail = !!user.email
      && bindMail.trim().toLowerCase() === user.email.toLowerCase();
    if (emailCodeEnabled && !sameEmail && !/^\d{6}$/.test(bindCode.trim())) {
      fail("请先点「发送验证码」，再填写邮件里的 6 位验证码。");
      return;
    }
    setBusy("email");
    try {
      const r = await api.authBindEmail({
        token: getToken(), email: bindMail.trim(), password: bindPw,
        emailCode: bindCode.trim() || undefined,
      });
      if (r.ok && r.user) {
        onUserChange(r.user); setBindPw(""); setBindCode("");
        flash("登录邮箱已绑定，之后可用邮箱+密码登录。");
      } else fail(r.error || "绑定失败，请重试。");
    } catch { fail("绑定失败，请稍后重试。"); } finally { setBusy(""); }
  };
  const savePw = async () => {
    if (newPw.length < 8) { fail("新密码至少 8 位。"); return; }
    setBusy("pw");
    try {
      const r = await api.authChangePassword({
        token: getToken(), currentPassword: currentPw, newPassword: newPw,
      });
      if (r.ok) { setCurrentPw(""); setNewPw(""); flash("密码已保存，下次登录可用新密码。"); }
      else fail(r.error || "修改失败，请重试。");
    } catch { fail("修改失败，请稍后重试。"); } finally { setBusy(""); }
  };
  const deleteAccount = async () => {
    setBusy("delete");
    try {
      const r = await api.authDeleteAccount({ token: getToken(), password: deletePw });
      if (r.ok) onLogout();
      else fail(r.error || "注销失败，请重试。");
    } catch { fail("注销失败，请稍后重试。"); } finally { setBusy(""); }
  };

  const stats = [
    { label: "预测账本", value: `${countOf("ledger")} 条` },
    { label: "命理档案", value: `${countOf("archive")} 条` },
    { label: "情绪日记", value: `${countOf("mood")} 天` },
    { label: "最近登录", value: fmtDate(user.lastLoginAt) },
  ];

  return (
    <div>
      <div className="grid grid-cols-4 gap-2 text-center max-sm:grid-cols-2">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-2.5">
            <p className="font-ziwei-serif text-base font-bold text-[var(--gold)]">{s.value}</p>
            <p className="text-[11px] text-[var(--dim)]">{s.label}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12px] leading-5 text-[var(--dim)]">
        以上数据都保存在你的账号下，与其他用户隔离；换设备登录同一账号即可继续使用。
      </p>

      <AvatarPicker name={user.displayName} flash={flash} fail={fail} />

      <div className="mt-5 border-t border-[var(--border)] pt-4">
        <label htmlFor="profile-name" className="text-sm font-bold">显示昵称</label>
        <div className="flex gap-2">
          <input id="profile-name" type="text" value={displayName} {...FIELDS.authUpdateProfile.displayName}
            onChange={(e) => setDisplayName(e.target.value)} className={inputCls} />
          <button type="button" disabled={busy === "name"} onClick={() => void saveName()}
            className="mt-1 shrink-0 rounded-lg bg-[var(--gold)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
            保存
          </button>
        </div>
        {nameError && <p role="alert" className="mt-1.5 text-sm text-[var(--vermillion)]">{nameError}</p>}
      </div>

      <div className="mt-5 border-t border-[var(--border)] pt-4">
        <p className="text-sm font-bold">登录邮箱</p>
        <p className="mt-0.5 text-[12px] leading-5 text-[var(--dim)]">
          {user.email
            ? <>当前邮箱 <b className="text-[var(--text)]">{user.email}</b>
                {user.emailVerifiedAt
                  ? `（已验证，${fmtDate(user.emailVerifiedAt)}）`
                  : "（未验证）"}
                ，可用邮箱+密码登录。</>
            : "尚未绑定邮箱。绑定后可用邮箱+密码登录，换设备更方便。"}
        </p>
        <label htmlFor="bind-email" className="mt-2 block text-[12px] text-[var(--dim)]">邮箱</label>
        <input id="bind-email" type="email" value={bindMail} {...FIELDS.authBindEmail.email}
          autoComplete="email" autoCapitalize="none" placeholder="如 name@qq.com"
          onChange={(e) => setBindMail(e.target.value)} className={inputCls} />
        <p className="mt-1.5 text-[12px] leading-5 text-[var(--dim)]">
          请使用 QQ、163、Gmail 等常用邮箱注册，不支持临时邮箱。
        </p>
        {emailCodeEnabled !== false && (<>
        <label htmlFor="bind-email-code" className="mt-2 block text-[12px] text-[var(--dim)]">邮箱验证码</label>
        <div className="flex gap-2">
          <input id="bind-email-code" type="text" value={bindCode}
            {...FIELDS.authBindEmail.emailCode}
            autoComplete="one-time-code" inputMode="numeric" maxLength={6}
            autoCapitalize="none" placeholder="6 位验证码"
            onChange={(e) => setBindCode(
              e.target.value.replace(/\D/g, "").slice(0, 6))}
            className={`${inputCls} min-w-0 flex-1 tracking-[0.3em]`} />
          <button type="button"
            disabled={bindCodeSending || bindCountdown > 0 || !bindMail.trim()}
            onClick={() => void sendBindCode()}
            aria-label="发送绑定邮箱验证码"
            className={`${ghostBtn} mt-1 shrink-0 whitespace-nowrap`}>
            {bindCodeSending ? "发送中…"
              : bindCountdown > 0 ? `${bindCountdown} 秒后重发`
              : "发送验证码"}
          </button>
        </div>
        </>)}
        <p className="mt-1.5 text-[12px] leading-5 text-[var(--dim)]">
          {emailCodeEnabled === false
            ? "邮箱验证码当前未启用，可直接绑定，无需验证码。"
            : "验证码 10 分钟内有效，60 秒内只能发送一次；与当前邮箱相同则免码。"}
        </p>
        {user.hasPassword && (
          <>
            <label htmlFor="bind-email-pw" className="mt-2 block text-[12px] text-[var(--dim)]">当前密码（确认身份）</label>
            <input id="bind-email-pw" type="password" value={bindPw} {...FIELDS.authBindEmail.password}
              autoComplete="current-password"
              onChange={(e) => setBindPw(e.target.value)} className={inputCls} />
          </>
        )}
        <button type="button" disabled={busy === "email" || !bindMail.trim()
          || (user.hasPassword && !bindPw)}
          onClick={() => void saveEmail()} className={`${ghostBtn} mt-3`}>
          {busy === "email" ? "绑定中…" : user.email ? "更换邮箱" : "绑定邮箱"}
        </button>
      </div>

      <div className="mt-5 border-t border-[var(--border)] pt-4">
        <p className="text-sm font-bold">第三方一键登录</p>
        <p className="mt-0.5 text-[12px] leading-5 text-[var(--dim)]">
          {user.providers.length > 0
            ? <>已绑定：{user.providers.map((p) => p === "github" ? "GitHub" : "Google").join("、")}，下次可一键入阁。</>
            : "绑定后下次不用输密码，一键入阁。"}
        </p>
        {user.providers.length < 2 && (
          <div className="mt-2.5">
            <OAuthButtons linkToken={getToken()} boundProviders={user.providers}
              onNotice={(msg, isError) => { if (isError) fail(msg); else flash(msg); }} />
          </div>
        )}
      </div>

      <div className="mt-5 border-t border-[var(--border)] pt-4">
        <p className="text-sm font-bold">{user.hasPassword ? "修改密码" : "设置密码"}</p>
        {!user.hasPassword && (
          <p className="mt-0.5 text-[12px] leading-5 text-[var(--dim)]">
            你是第三方一键注册的账号，还没有密码。设置后也能用用户名/邮箱+密码登录。
          </p>
        )}
        {user.hasPassword && (
          <>
            <label htmlFor="pw-current" className="mt-2 block text-[12px] text-[var(--dim)]">当前密码</label>
            <input id="pw-current" type="password" value={currentPw} {...FIELDS.authChangePassword.currentPassword}
              autoComplete="current-password"
              onChange={(e) => setCurrentPw(e.target.value)} className={inputCls} />
          </>
        )}
        <label htmlFor="pw-new" className="mt-2 block text-[12px] text-[var(--dim)]">新密码（至少 8 位）</label>
        <input id="pw-new" type="password" value={newPw} {...FIELDS.authChangePassword.newPassword}
          autoComplete="new-password"
          onChange={(e) => setNewPw(e.target.value)} className={inputCls} />
        <button type="button" disabled={busy === "pw" || (user.hasPassword && !currentPw) || !newPw}
          onClick={() => void savePw()} className={`${ghostBtn} mt-3`}>
          {busy === "pw" ? "保存中…" : user.hasPassword ? "确认修改密码" : "确认设置密码"}
        </button>
      </div>

      <div className="mt-6 flex items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5">
        <p className="min-w-0 flex-1 text-sm leading-5">
          <b>功能引导</b>
          <span className="block text-[12px] text-[var(--dim)]">
            分步重看：排盘 → 命盘 → 对话 → 工具菜单 → 时间层 → 大脑模式。
          </span>
        </p>
        <button type="button" onClick={onReplayTour}
          className="shrink-0 rounded-full border border-[var(--gold)]/70 px-3.5 py-1.5 text-sm font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)]">
          重看引导
        </button>
      </div>

      <button type="button" onClick={onLogout}
        className="mt-4 w-full rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm font-bold hover:border-[var(--gold)] hover:text-[var(--gold)]">
        退出登录
      </button>

      <div className="mt-5 border-t border-[var(--border)] pt-4">
        {!confirmDelete ? (
          <button type="button" onClick={() => setConfirmDelete(true)}
            className="text-sm text-[var(--vermillion)] underline underline-offset-4">
            注销账号（删除全部个人数据）
          </button>
        ) : (
          <div className="rounded-lg border border-[var(--vermillion)]/60 bg-[var(--vermillion)]/5 p-3">
            <p className="text-sm leading-5">
              注销后账号、命盘档案、账本、档案、日记与进度全部删除，<b>不可恢复</b>。
              {user.hasPassword ? "输入密码确认：" : "确认要注销吗？"}
            </p>
            {user.hasPassword && (
              <>
                <label htmlFor="delete-pw" className="mt-2 block text-[12px] text-[var(--dim)]">账号密码</label>
                <input id="delete-pw" type="password" value={deletePw} {...FIELDS.authDeleteAccount.password}
                  autoComplete="current-password"
                  onChange={(e) => setDeletePw(e.target.value)} className={inputCls} />
              </>
            )}
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={busy === "delete" || (user.hasPassword && !deletePw)}
                onClick={() => void deleteAccount()}
                className="rounded-lg bg-[var(--vermillion)] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                {busy === "delete" ? "注销中…" : "确认注销"}
              </button>
              <button type="button" onClick={() => { setConfirmDelete(false); setDeletePw(""); }}
                className={ghostBtn}>取消</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ChartsTab({ user, currentBirth, onPickSaved, flash, fail }: {
  user: AuthUser;
  currentBirth: BirthLike | null;
  onPickSaved: (birth: BirthLike) => Promise<void>;
  flash: (m: string) => void;
  fail: (m: string) => void;
}) {
  const [charts, setCharts] = useState<SavedChart[] | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState("");

  const reload = async () => {
    try {
      const r = await api.savedChartsList({ token: getToken() });
      setCharts(r.ok ? r.charts : []);
    } catch { setCharts([]); }
  };
  useEffect(() => { void reload(); }, []);

  const saveCurrent = async () => {
    if (!currentBirth) return;
    setBusy("save");
    try {
      const r = await api.savedChartsAdd({
        token: getToken(),
        label: label.trim() || (currentBirth.name ? `${currentBirth.name}的命盘` : `${user.displayName}的命盘`),
        date: currentBirth.date, time: currentBirth.time,
        gender: currentBirth.gender, city: currentBirth.city,
      });
      if (r.ok) { setLabel(""); flash("命盘已保存到你的账号，下次登录一键排盘。"); await reload(); }
      else fail(r.error || "保存失败，请重试。");
    } catch { fail("保存失败，请稍后重试。"); } finally { setBusy(""); }
  };
  const remove = async (c: SavedChart) => {
    setBusy(c.id);
    try {
      await api.savedChartsDelete({ token: getToken(), chartId: c.id });
      flash(`已删除命盘档案「${c.label || "未命名"}」。`);
      await reload();
    } catch { fail("删除失败，请稍后重试。"); } finally { setBusy(""); }
  };

  return (
    <div>
      {currentBirth ? (
        <div className="rounded-lg border border-[var(--gold)]/50 bg-[var(--bg)] p-3">
          <p className="text-sm font-bold">保存当前命盘到账号</p>
          <p className="mt-0.5 text-[12px] text-[var(--dim)]">
            {currentBirth.date} {currentBirth.time} · {currentBirth.gender === "male" ? "男" : "女"}
            {currentBirth.city ? ` · ${currentBirth.city}` : ""}。只有你点保存，出生信息才会存入账号。
          </p>
          <label htmlFor="chart-label" className="mt-2 block text-[12px] text-[var(--dim)]">档案名称</label>
          <div className="flex gap-2">
            <input id="chart-label" type="text" value={label} {...FIELDS.savedChartsAdd.label}
              placeholder={currentBirth.name ? `${currentBirth.name}的命盘` : `${user.displayName}的命盘`}
              onChange={(e) => setLabel(e.target.value)} className={inputCls} />
            <button type="button" disabled={busy === "save"} onClick={() => void saveCurrent()}
              className="mt-1 shrink-0 rounded-lg bg-[var(--gold)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
              {busy === "save" ? "保存中…" : "保存"}
            </button>
          </div>
        </div>
      ) : (
        <p className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm leading-5 text-[var(--dim)]">
          排盘后回到这里，可把当前命盘保存到账号；也可以保存家人朋友的盘（在入口页分别排盘后保存）。
        </p>
      )}

      {charts === null ? (
        <p className="mt-4 text-sm text-[var(--dim)]">正在读取命盘档案…</p>
      ) : charts.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--dim)]">还没有保存的命盘档案（最多 20 张）。</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {charts.map((c) => (
            <li key={c.id}
              className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-ziwei-serif text-[15px] font-bold">
                  {c.label || "未命名命盘"}
                </span>
                <span className="block text-[12px] text-[var(--dim)]">
                  {c.date} {c.time} · {c.gender === "male" ? "男" : "女"}{c.city ? ` · ${c.city}` : ""}
                  {" · "}保存于 {fmtDate(c.createdAt)}
                </span>
              </span>
              <button type="button" aria-label={`用命盘档案${c.label || "未命名"}排盘`}
                onClick={() => void onPickSaved({
                  date: c.date, time: c.time, gender: c.gender, city: c.city || undefined,
                  name: chartNameOf(c.label),
                })}
                className="shrink-0 rounded-full bg-[var(--gold)] px-3 py-1.5 text-[12px] font-bold text-[var(--on-accent)]">
                排盘
              </button>
              <button type="button" disabled={busy === c.id}
                aria-label={`删除命盘档案${c.label || "未命名"}`}
                onClick={() => void remove(c)}
                className="shrink-0 rounded-full border border-[var(--border)] px-3 py-1.5 text-[12px] text-[var(--dim)] hover:border-[var(--vermillion)] hover:text-[var(--vermillion)] disabled:opacity-50">
                删除
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ================= 管理员运营观测 v2 =================
   数据来自 adminAnalytics 聚合（仅管理员，服务端 403 拦截非管理员）。
   口径：活跃=匿名会话去重；漏斗为同一会话顺序到达的子集，转化封顶100%；
   环比基期在埋点上线日之前显示无基期；趋势上线日前标注无数据。
   埋点只存受控枚举、清洗归因与计数，保留180天。 */
/* eslint-disable @typescript-eslint/no-explicit-any */
const CLICK_TYPE_LABELS: Record<string, string> = {
  tool_open: "工具打开", external_click: "外链点击",
  theme_switch: "主题切换", keypoint_expand: "要点展开",
};
const CLICK_LABELS: Record<string, string> = {
  fortune: "时间轴/K线", daily: "每日运势卡", atlas: "格局图鉴",
  chain: "四化因果链", monthly: "应期到月", handover: "大限交接",
  ji: "化忌溯源", onematter: "一事一断", duanyu: "断语鉴定",
  morning: "每日晨报", flying: "飞星模拟器", decision: "决策沙盘",
  zeri: "择日助手", warning: "运势预警", yingqi: "应期推演",
  dual: "双盘对照", heming: "合盘雷达", reltime: "关系时间线",
  more: "命盘海报", career: "事业地图", wealth: "财运周期",
  healthmap: "健康宫位图", family: "家族命盘树", noble: "贵人雷达",
  ledger: "预测账本", annual: "年度报告", archive: "命理档案馆",
  mood: "情绪日记", fork: "人生分叉", theater: "流年放映厅",
  ink: "墨金香槟", cinnabar: "玄黑朱砂", qingming: "青冥月白",
  rice: "暖玉米白", github: "GitHub 仓库", keypoint: "关键点展开",
};
const EVENT_LABELS: Record<string, string> = {
  session_enter: "进入会话", register: "注册", login: "登录",
  guest_enter: "游客进入", chart_cast: "排盘", question_submit: "提问",
  answer_complete: "回答完成", answer_failed: "回答失败",
  keypoint_expand: "要点展开", ledger_save: "记入账本",
  ledger_review: "回访确认", tool_open: "工具打开",
  theme_switch: "主题切换", external_click: "外链点击",
  guest_blocked: "游客撞墙", archive_save: "保存命盘档案",
};
const SOURCE_LABELS: Record<string, string> = {
  direct: "直接访问", xiaohongshu: "小红书", v2ex: "V2EX", github: "GitHub",
  qq: "QQ 群", wechat: "微信", douyin: "抖音", zhihu: "知乎",
  google: "Google", baidu: "百度", other: "其他来源",
};
const WEEKDAY_LABELS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

function Sparkline({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(1, ...values);
  const points = values.map((v, i) =>
    `${(i / Math.max(1, values.length - 1)) * 100},${26 - (v / max) * 22}`).join(" ");
  return (
    <svg viewBox="0 0 100 28" className="mt-1.5 h-7 w-full" role="img"
      aria-label={`${label}近14天走势：${values.join("、")}`}>
      <polyline points={points} fill="none" stroke="var(--gold)"
        strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function CompareChip({ label, value }: { label: string; value: any }) {
  if (!value) return null;
  const up = value.changePct !== null && value.changePct >= 0;
  return (
    <span className={`inline-block rounded-full px-1.5 py-px text-[10px] font-bold ${
      value.changePct === null
        ? "bg-[var(--surface-2)] text-[var(--dim)]"
        : up ? "bg-[var(--ke)]/15 text-[var(--ke)]"
          : "bg-[var(--vermillion)]/15 text-[var(--vermillion)]"}`}>
      {label} {value.label}
    </span>
  );
}

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}
function downloadAnalyticsCsv(data: any, users: any[]): void {
  const lines: string[] = [];
  const push = (...cells: unknown[]) => lines.push(cells.map(csvCell).join(","));
  push("观星阁运营观测导出", new Date(data.generatedAt).toISOString());
  push("口径", "活跃=匿名会话去重；漏斗=同一会话顺序到达；不含出生信息、问题全文、命盘、账本断语");
  push("");
  push("总览", "指标", "数值");
  for (const [k, v] of Object.entries(data.overview ?? {})) push("总览", k, v);
  push("");
  push("漏斗", "阶段", "会话", "流失", "上一步转化%", "占入口%");
  for (const f of data.funnel ?? [])
    push("漏斗", f.label, f.sessions, f.lostFromPrev,
      f.conversionFromPrev ?? "", f.conversionFromFirst ?? "");
  push("");
  push("功能点击排行", "类型", "功能", "次数", "占比%");
  for (const c of data.clicks ?? [])
    push("排行", CLICK_TYPE_LABELS[c.eventType] ?? c.eventType,
      CLICK_LABELS[c.label] ?? c.label, c.count, c.share);
  push("");
  push("渠道", "来源", "媒介", "活动", "会话", "注册会话", "排盘会话",
    "记账会话", "注册率%", "排盘率%", "记账率%");
  for (const c of data.channels ?? [])
    push("渠道", SOURCE_LABELS[c.source] ?? c.source, c.medium, c.campaign,
      c.sessions, c.registers, c.casts, c.ledgerSaves,
      c.registerRate ?? "", c.castRate ?? "", c.ledgerRate ?? "");
  push("");
  push("用户活跃汇总", "用户名", "昵称", "角色", "状态", "来源", "会话",
    "排盘", "提问", "记账", "回访", "登录", "最近活跃");
  const activity = new Map((data.users ?? []).map((a: any) => [a.userId, a]));
  for (const u of users ?? []) {
    const a: any = activity.get(u.id) ?? {};
    push("用户", u.username, u.displayName, u.role, u.status,
      SOURCE_LABELS[a.source] ?? a.source ?? "direct", a.sessions ?? 0,
      a.chartCasts ?? 0, a.questions ?? 0, a.ledgerSaves ?? 0,
      a.ledgerReviews ?? 0, a.logins ?? 0,
      a.lastActiveAt ? new Date(a.lastActiveAt).toISOString() : "");
  }
  const blob = new Blob(["\ufeff" + lines.join("\n")],
    { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `guanxing-analytics-${data.today ?? "export"}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function AdminAnalyticsSection({ data, error, loading, onRefresh, users }: {
  data: any; error: string; loading: boolean; onRefresh: () => void;
  users: any[];
}) {
  const o = data?.overview;
  const trend: any[] = data?.trend ?? [];
  const funnel: any[] = data?.funnel ?? [];
  const clicks: any[] = data?.clicks ?? [];
  const clickMax = Math.max(1, ...clicks.map((c) => c.count));
  const trendMax = Math.max(1, ...trend.map((t) => Math.max(t.sessions, t.questions)));
  const cmpDay = data?.comparisons?.todayVsYesterday ?? {};
  const cmpWeek = data?.comparisons?.weekVsPrevWeek ?? {};
  const cards: any[] = o ? [
    { label: "注册总数", value: String(o.registeredUsers),
      sub: `近7日新注册 ${o.weekRegisters} · 登录 ${o.weekLogins}`,
      spark: trend.map((t) => t.registers), compare: cmpWeek.registers },
    { label: "今日活跃会话", value: String(o.todaySessions),
      sub: `近7日 ${o.weekSessions} 个会话`,
      spark: trend.map((t) => t.sessions), compare: cmpDay.sessions },
    { label: "今日游客会话", value: String(o.todayGuestSessions),
      sub: `近7日 ${o.weekGuestSessions} 个游客会话`,
      spark: trend.map((t) => t.sessions), compare: cmpDay.guestSessions },
    { label: "排盘数（近7日）", value: String(o.weekCasts),
      sub: `今日 ${o.todayCasts} · 累计 ${o.totalCasts}`,
      spark: trend.map((t) => t.casts), compare: cmpWeek.casts },
    { label: "提问数（近7日）", value: String(o.weekQuestions),
      sub: `今日 ${o.todayQuestions} · 累计 ${o.totalQuestions}`,
      spark: trend.map((t) => t.questions), compare: cmpWeek.questions },
    { label: "AI 成文率（近7日）",
      value: o.aiSuccessRate === null ? "—" : `${o.aiSuccessRate}%`,
      sub: `AI ${o.weekAnswerAi} · 完成 ${o.weekAnswerComplete} · 失败 ${o.weekAnswerFailed}`
        + (o.weekFailureBreakdown && Object.keys(o.weekFailureBreakdown).length
          ? `（${Object.entries(o.weekFailureBreakdown)
              .map(([k, v]) => `${({ rate_limited: "限流", unavailable: "服务不可用",
                unauthorized: "未授权", timeout: "超时", network: "网络",
                unknown: "未知", error: "旧口径" } as Record<string, string>)[k] ?? k} ${v}`)
              .join(" · ")}）` : "")
        + (o.weekGuestBlocked ? ` · 游客撞墙 ${o.weekGuestBlocked}` : "")
        + (o.weekModelBreakdown && Object.keys(o.weekModelBreakdown).length
          ? ` · 模型 ${Object.entries(o.weekModelBreakdown)
              .map(([k, v]) => `${({ sensenova: "SenseNova", jarvis: "jarvis", "workers-ai-llama": "Llama兜底",
                template: "模板", ai: "AI(旧口径)", "unknown-ai": "AI未知来源" } as Record<string, string>)[k] ?? k} ${v}`)
              .join(" · ")}` : "") },
    { label: "回答完成率（近7日）",
      value: o.answerSuccessRate === null ? "—" : `${o.answerSuccessRate}%`,
      sub: "含模板回退的完成占比" },
    { label: "平均耗时（近7日）", value: o.avgDurationBucket,
      sub: o.avgDurationSec === null ? "暂无回答样本"
        : `按耗时档中点估算约 ${o.avgDurationSec} 秒` },
  ] : [];
  const origin = typeof location !== "undefined" ? location.origin : "";
  const campaignLinks = [
    ["小红书", `${origin}/?utm_source=xiaohongshu&utm_medium=social&utm_campaign=launch`],
    ["V2EX", `${origin}/?utm_source=v2ex&utm_medium=community&utm_campaign=launch`],
    ["QQ 群", `${origin}/?utm_source=qq&utm_medium=group&utm_campaign=launch`],
    ["GitHub", `${origin}/?utm_source=github&utm_medium=readme&utm_campaign=launch`],
  ] as const;
  const linePoints = trend.map((t, i) =>
    `${8 + (i / Math.max(1, trend.length - 1)) * 684},${118 - (t.questions / trendMax) * 96}`).join(" ");

  return (
    <section aria-label="运营观测"
      className="mb-4 min-w-0 overflow-hidden rounded-lg border border-[var(--gold)]/50 bg-[var(--bg)] px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-ziwei-serif text-[15px] font-bold text-[var(--gold)]">运营观测</p>
        <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] text-[var(--dim)]">
          仅管理员可见 · v2
        </span>
        <span className="ml-auto flex gap-1.5">
          <button type="button" disabled={!data}
            onClick={() => data && downloadAnalyticsCsv(data, users)}
            className="rounded-full border border-[var(--border)] px-3 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
            导出 CSV
          </button>
          <button type="button" disabled={loading} onClick={onRefresh}
            className="rounded-full border border-[var(--border)] px-3 py-1 text-[12px] text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50">
            {loading ? "刷新中…" : "刷新数据"}
          </button>
        </span>
      </div>
      <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">
        口径：活跃按匿名会话去重；漏斗为同一会话顺序到达的子集，转化封顶 100%；
        环比基期在埋点上线日（{data?.trackingStartDay ?? "2026-12-25"}）之前显示无基期，
        趋势上线日前标注无数据。埋点保留 180 天；不存问题/回答全文、出生信息、命盘与账本断语，
        来源只存清洗后的 UTM 与 referrer 域名档。
      </p>
      {error && (
        <p role="alert" className="mt-2 rounded-lg border border-[var(--vermillion)] bg-[var(--vermillion)]/10 px-3 py-2 text-sm">
          {error}
        </p>
      )}
      {!data && !error && (
        <p className="mt-3 text-sm text-[var(--dim)]">正在读取运营观测…</p>
      )}
      {data && (
        <>
          {(data.alerts ?? []).length > 0 && (
            <div className="mt-3 grid gap-1.5" aria-label="运营告警">
              {data.alerts.map((a: any) => (
                <p key={a.code} role="alert"
                  className="rounded-lg border border-[var(--vermillion)]/70 bg-[var(--vermillion)]/10 px-3 py-2 text-[12px] leading-5">
                  <b>{a.title}</b> · {a.detail}
                </p>
              ))}
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="运营总览">
            {cards.map((c) => (
              <div key={c.label}
                className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
                <p className="text-[11px] text-[var(--dim)]">{c.label}</p>
                <p className="mt-0.5 font-ziwei-serif text-xl font-black text-[var(--gold)]">
                  {c.value}
                </p>
                <p className="text-[11px] leading-4 text-[var(--dim)]">{c.sub}</p>
                {c.spark && <Sparkline values={c.spark} label={c.label} />}
                {c.compare && (
                  <p className="mt-1">
                    <CompareChip
                      label={c.label.includes("今日") ? "较昨日" : "较前7日"}
                      value={c.compare} />
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="min-w-0" aria-label="实时运营">
              <p className="text-[13px] font-bold">
                实时
                <span className="ml-2 font-normal text-[var(--dim)]">
                  在线会话 {data.realtime?.onlineSessions ?? 0}（近5分钟）·
                  近1小时 {data.realtime?.lastHourSessions ?? 0} 会话 /
                  {data.realtime?.lastHourEvents ?? 0} 事件
                </span>
              </p>
              {(data.realtime?.eventStream ?? []).length === 0 ? (
                <p className="mt-2 text-[12px] text-[var(--dim)]">近1小时暂无事件。</p>
              ) : (
                <ul className="mt-2 grid max-h-56 gap-1 overflow-y-auto pr-1">
                  {data.realtime.eventStream.map((e: any, i: number) => (
                    <li key={`${e.at}-${i}`}
                      className="flex items-baseline gap-2 text-[12px] leading-5">
                      <span className="shrink-0 tabular-nums text-[var(--dim)]">
                        {new Date(e.at).toLocaleTimeString("zh-CN",
                          { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })}
                      </span>
                      <b className="shrink-0">{EVENT_LABELS[e.eventType] ?? e.eventType}</b>
                      <span className="min-w-0 flex-1 truncate text-[var(--dim)]">
                        会话 {e.sessionCode} · {e.device} · {SOURCE_LABELS[e.source] ?? e.source}
                        {e.label ? ` · ${CLICK_LABELS[e.label] ?? e.label}` : ""}
                        {e.count > 1 ? ` ×${e.count}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="min-w-0" aria-label="转化漏斗">
              <p className="text-[13px] font-bold">
                转化漏斗
                <span className="ml-2 font-normal text-[var(--dim)]">
                  近30日 · 同一会话顺序到达
                </span>
              </p>
              <ul className="mt-2 grid gap-1.5">
                {funnel.map((f, i) => (
                  <li key={f.eventType} className="text-[12px]"
                    style={{ marginLeft: `${Math.min(i * 10, 40)}px` }}>
                    <span className="flex flex-wrap items-baseline gap-2">
                      <span className="w-16 shrink-0 font-bold">{f.label}</span>
                      <span className="font-ziwei-serif text-[15px] font-black text-[var(--gold)]">
                        {f.sessions}
                      </span>
                      <span className="min-w-0 text-[var(--dim)]">
                        {i === 0 ? "入口会话"
                          : `上一步转化 ${f.conversionFromPrev ?? 0}% · 流失 ${f.lostFromPrev}`}
                        {` · 占入口 ${f.conversionFromFirst ?? 0}%`}
                      </span>
                    </span>
                    <span className="mt-1 block h-2 overflow-hidden rounded-full bg-[var(--surface-2)]">
                      <span className="block h-full rounded-full bg-[var(--gold)]"
                        style={{ width: `${Math.max(2, Math.min(100, f.conversionFromFirst ?? 0))}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="min-w-0" aria-label="功能点击排行">
              <p className="text-[13px] font-bold">功能点击排行（近30日）</p>
              {clicks.length === 0 ? (
                <p className="mt-2 text-[12px] text-[var(--dim)]">
                  暂无点击数据，用户打开工具/切换主题/展开要点后这里会出现排行。
                </p>
              ) : (
                <ul className="mt-2 grid gap-1.5">
                  {clicks.slice(0, 12).map((c) => (
                    <li key={`${c.eventType}-${c.label}`} className="text-[12px]">
                      <span className="flex items-baseline gap-2">
                        <span className="min-w-0 flex-1 truncate">
                          <span className="text-[var(--dim)]">
                            {CLICK_TYPE_LABELS[c.eventType] ?? c.eventType} ·
                          </span>{" "}
                          <b>{CLICK_LABELS[c.label] ?? c.label}</b>
                        </span>
                        <span className="shrink-0 font-bold text-[var(--gold)]">{c.count}</span>
                        <span className="w-12 shrink-0 text-right text-[var(--dim)]">{c.share}%</span>
                      </span>
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
                        <span className="block h-full rounded-full bg-[var(--gold)]/70"
                          style={{ width: `${Math.min(100, (c.count / clickMax) * 100)}%` }} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="min-w-0" aria-label="时段热力图">
              <p className="text-[13px] font-bold">
                时段热力图
                <span className="ml-2 font-normal text-[var(--dim)]">
                  近30日 · 星期 × 小时活跃会话（北京时间）
                </span>
              </p>
              <div className="mt-2 min-w-0 pb-1">
                <div className="w-full min-w-0">
                  <div className="grid grid-cols-[32px_repeat(24,minmax(0,1fr))] gap-px text-[9px] text-[var(--dim)]">
                    <span />
                    {Array.from({ length: 24 }, (_, h) => (
                      <span key={h} className="text-center">{h % 3 === 0 ? h : ""}</span>
                    ))}
                    {WEEKDAY_LABELS.map((label, weekday) => (
                      <Fragment key={label}>
                        <span key={`${label}-label`} className="pr-1 text-right leading-4">
                          {label}
                        </span>
                        {(data.heatmap?.cells?.[weekday] ?? []).map((n: number, hour: number) => (
                          <span key={`${weekday}-${hour}`}
                            title={`${label} ${hour}:00 · ${n} 会话`}
                            className="h-4 min-w-0 rounded-[2px] border border-[var(--border)]/40"
                            style={{ background: n === 0
                              ? "var(--surface-2)"
                              : `color-mix(in srgb, var(--gold) ${25 + Math.round((n / Math.max(1, data.heatmap.max)) * 75)}%, transparent)` }} />
                        ))}
                      </Fragment>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4" aria-label="近14天趋势">
            <p className="text-[13px] font-bold">
              近14天趋势
              <span className="ml-2 text-[11px] font-normal text-[var(--dim)]">
                细柱=活跃会话，折线=提问数，上线日前为无数据
              </span>
            </p>
            <svg viewBox="0 0 700 150" className="mt-2 w-full" role="img"
              aria-label={`近14天趋势：${trend.map((t) => `${t.day} ${t.hasData ? `${t.sessions}会话 ${t.questions}提问` : "无数据"}`).join("，")}`}>
              {trend.map((t, i) => {
                const x = 8 + (i / Math.max(1, trend.length - 1)) * 684;
                const h = t.hasData ? Math.max(2, (t.sessions / trendMax) * 96) : 2;
                return (
                  <g key={t.day}>
                    <rect x={x - 5} y={118 - h} width="10" height={h} rx="2"
                      fill={t.hasData ? "var(--gold)" : "var(--surface-2)"} opacity={t.hasData ? 0.85 : 1}>
                      <title>{`${t.day}：${t.hasData ? `活跃 ${t.sessions} · 提问 ${t.questions} · 排盘 ${t.casts}` : "埋点上线前，无数据"}`}</title>
                    </rect>
                    <text x={x} y="134" textAnchor="middle" fontSize="10" fill="var(--dim)">
                      {t.day.slice(5)}
                    </text>
                    {!t.hasData && (
                      <text x={x} y="146" textAnchor="middle" fontSize="8" fill="var(--dim)">
                        无数据
                      </text>
                    )}
                  </g>
                );
              })}
              <polyline points={linePoints} fill="none" stroke="var(--vermillion)"
                strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
          </div>

          <div className="mt-4 grid gap-5">
            <div className="min-w-0" aria-label="来源渠道">
              <p className="text-[13px] font-bold">
                来源渠道
                <span className="ml-2 font-normal text-[var(--dim)]">
                  近30日 · 首触归因 · 会话口径
                </span>
              </p>
              <div className="mt-2 min-w-0">
                <table className="w-full table-fixed text-left text-[11px] sm:text-[12px]">
                  <thead className="text-[var(--dim)]">
                    <tr>
                      <th className="py-1 pr-2">来源</th><th className="py-1 pr-2">会话</th>
                      <th className="py-1 pr-2">注册</th><th className="py-1 pr-2">排盘</th>
                      <th className="py-1 pr-2">记账</th><th className="py-1">注册率</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.channels ?? []).map((c: any) => (
                      <tr key={`${c.source}-${c.medium}-${c.campaign}`}
                        className="border-t border-[var(--border)]/60">
                        <td className="py-1.5 pr-2">
                          <b>{SOURCE_LABELS[c.source] ?? c.source}</b>
                          {(c.medium || c.campaign) && (
                            <span className="block text-[11px] text-[var(--dim)]">
                              {[c.medium, c.campaign].filter(Boolean).join(" / ")}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 pr-2 tabular-nums">{c.sessions}</td>
                        <td className="py-1.5 pr-2 tabular-nums">{c.registers}</td>
                        <td className="py-1.5 pr-2 tabular-nums">{c.casts}</td>
                        <td className="py-1.5 pr-2 tabular-nums">{c.ledgerSaves}</td>
                        <td className="py-1.5 tabular-nums">{c.registerRate ?? "—"}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-2 grid gap-1">
                {campaignLinks.map(([name, url]) => (
                  <p key={name} className="flex items-center gap-2 text-[11px]">
                    <span className="w-14 shrink-0 font-bold">{name}</span>
                    <code title={url} className="min-w-0 flex-1 truncate rounded bg-[var(--surface-2)] px-2 py-1">
                      {url}
                    </code>
                    <button type="button" aria-label={`复制${name}推广链接`}
                      onClick={() => void navigator.clipboard?.writeText(url)}
                      className="shrink-0 rounded-full border border-[var(--border)] px-2 py-0.5 text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
                      复制
                    </button>
                  </p>
                ))}
              </div>
            </div>

            <div className="min-w-0" aria-label="留存 cohort">
              <p className="text-[13px] font-bold">
                留存 cohort
                <span className="ml-2 font-normal text-[var(--dim)]">
                  按注册周 · 注册后第1/7/30天回访
                </span>
              </p>
              <div className="mt-2 min-w-0">
                <table className="w-full table-fixed text-left text-[11px] sm:text-[12px]">
                  <thead className="text-[var(--dim)]">
                    <tr>
                      <th className="py-1 pr-2">注册周</th><th className="py-1 pr-2">人数</th>
                      <th className="py-1 pr-2">D1</th><th className="py-1 pr-2">D7</th>
                      <th className="py-1">D30</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.cohorts ?? []).map((c: any) => (
                      <tr key={c.weekStart} className="border-t border-[var(--border)]/60">
                        <td className="py-1.5 pr-2 tabular-nums">{c.weekStart}</td>
                        <td className="py-1.5 pr-2 tabular-nums">{c.users}</td>
                        {(["d1", "d7", "d30"] as const).map((k) => {
                          const r = c.retention?.[k];
                          return (
                            <td key={k} className="py-1.5 pr-2 tabular-nums">
                              {!r?.mature ? "未到期"
                                : `${r.rate ?? "—"}%（${r.retained}/${r.eligible}）${r.insufficient ? " · 样本不足" : ""}`}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-1.5 text-[11px] leading-4 text-[var(--dim)]">
                回访指当天有任一埋点事件；埋点上线前注册的用户早期留存无数据，
                样本少于 5 人只作参考。单用户旅程在下方用户列表点「旅程」查看。
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function AdminTab({ me, flash, fail }: {
  me: AuthUser;
  flash: (m: string) => void;
  fail: (m: string) => void;
}) {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [tempPw, setTempPw] = useState<{ username: string; password: string } | null>(null);
  const [ghClientId, setGhClientId] = useState("");
  const [googleClientId, setGoogleClientId] = useState("");
  /* Client Secret 只写不回显：输入框只承载新填的值，保存后立即清空；
     已配置状态单独显示，可替换（填新值保存）或清空（勾选后保存）。 */
  const [ghSecret, setGhSecret] = useState("");
  const [googleSecret, setGoogleSecret] = useState("");
  const [ghSecretConfigured, setGhSecretConfigured] = useState(false);
  const [googleSecretConfigured, setGoogleSecretConfigured] = useState(false);
  const [clearGhSecret, setClearGhSecret] = useState(false);
  const [clearGoogleSecret, setClearGoogleSecret] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);
  /* 邮箱验证码发信：API Key 只写不回显（加密保存）；发信人可回显，
     空=默认 noreply@damengmeng.us.ci。 */
  const [emailFrom, setEmailFrom] = useState("");
  const [resendKey, setResendKey] = useState("");
  const [brevoKey, setBrevoKey] = useState("");
  const [resendConfigured, setResendConfigured] = useState(false);
  const [brevoConfigured, setBrevoConfigured] = useState(false);
  const [clearResendKey, setClearResendKey] = useState(false);
  const [clearBrevoKey, setClearBrevoKey] = useState(false);
  /* 强制验码开关：默认关。关时 Key 配置保留、测试发信照常，
     注册/绑定不验码；勾选开启且发信已配置后才强制验码。 */
  const [emailCodeRequired, setEmailCodeRequired] = useState(false);
  const [authConfigOk, setAuthConfigOk] = useState(false);
  /* 运营观测聚合（仅管理员接口，普通用户服务端 403） */
  const [analytics, setAnalytics] = useState<any>(null);
  const [analyticsError, setAnalyticsError] = useState("");
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [journeyUserId, setJourneyUserId] = useState("");
  const [journey, setJourney] = useState<any>(null);
  const [journeyLoading, setJourneyLoading] = useState(false);
  const loadJourney = async (u: AdminUser) => {
    if (journeyUserId === u.id) { setJourneyUserId(""); setJourney(null); return; }
    setJourneyUserId(u.id); setJourney(null); setJourneyLoading(true);
    try {
      const r = await api.adminUserJourney({ token: getToken(), targetId: u.id });
      if (r.ok) setJourney(r);
      else fail(r.error || "读取用户旅程失败。");
    } catch { fail("读取用户旅程失败，请稍后重试。"); }
    finally { setJourneyLoading(false); }
  };
  const loadAnalytics = async () => {
    setAnalyticsLoading(true);
    try {
      const r = await api.adminAnalytics({ token: getToken() });
      if (r.ok) { setAnalytics(r); setAnalyticsError(""); }
      else setAnalyticsError(r.error || "读取运营观测失败。");
    } catch {
      setAnalyticsError("读取运营观测失败，请稍后点「刷新数据」重试。");
    } finally { setAnalyticsLoading(false); }
  };
  useEffect(() => { void loadAnalytics(); }, []);

  const reload = async () => {
    try {
      const r = await api.adminListUsers({ token: getToken() });
      if (r.ok) setUsers(r.users);
      else { setUsers([]); fail(r.error || "读取用户列表失败。"); }
    } catch { setUsers([]); fail("读取用户列表失败，请稍后重试。"); }
  };
  useEffect(() => { void reload(); }, []);
  useEffect(() => {
    let alive = true;
    api.adminGetAuthConfig({ token: getToken() })
      .then((r) => {
        if (!alive) return;
        if (r.ok) {
          setGhClientId(r.githubClientId); setGoogleClientId(r.googleClientId);
          setGhSecretConfigured(r.githubSecretConfigured);
          setGoogleSecretConfigured(r.googleSecretConfigured);
          setEmailFrom(r.emailFrom);
          setResendConfigured(r.resendConfigured);
          setBrevoConfigured(r.brevoConfigured);
          setEmailCodeRequired(!!r.emailCodeRequired);
          setAuthConfigOk(true);
        }
        setConfigLoaded(true);
      })
      .catch(() => { if (alive) setConfigLoaded(true); });
    return () => { alive = false; };
  }, []);
  const saveConfig = async () => {
    setBusy("config");
    try {
      const r = await api.adminSetAuthConfig({
        token: getToken(),
        githubClientId: ghClientId.trim(),
        googleClientId: googleClientId.trim(),
        githubClientSecret: ghSecret.trim() || undefined,
        googleClientSecret: googleSecret.trim() || undefined,
        clearGithubSecret: clearGhSecret || undefined,
        clearGoogleSecret: clearGoogleSecret || undefined,
      });
      if (r.ok) {
        setGhSecret(""); setGoogleSecret("");
        setClearGhSecret(false); setClearGoogleSecret(false);
        setGhSecretConfigured(r.githubSecretConfigured);
        setGoogleSecretConfigured(r.googleSecretConfigured);
        flash("第三方一键登录配置已保存，登录页立即生效（Client ID 与 Client Secret 齐备才启用）。");
      } else fail(r.error || "保存失败，请重试。");
    } catch { fail("保存失败，请稍后重试。"); } finally { setBusy(""); }
  };
  const saveEmailConfig = async () => {
    setBusy("emailConfig");
    try {
      const r = await api.adminSetAuthConfig({
        token: getToken(),
        emailFrom: emailFrom.trim(),
        resendApiKey: resendKey.trim() || undefined,
        brevoApiKey: brevoKey.trim() || undefined,
        clearResendKey: clearResendKey || undefined,
        clearBrevoKey: clearBrevoKey || undefined,
        // 配置没读成功时不下发开关，避免误把已开启的验码关掉
        emailCodeRequired: authConfigOk ? emailCodeRequired : undefined,
      });
      if (r.ok) {
        setResendKey(""); setBrevoKey("");
        setClearResendKey(false); setClearBrevoKey(false);
        setEmailFrom(r.emailFrom);
        setResendConfigured(r.resendConfigured);
        setBrevoConfigured(r.brevoConfigured);
        setEmailCodeRequired(!!r.emailCodeRequired);
        flash(r.emailCodeEnabled
          ? "邮箱验证码已开启：注册与绑定邮箱即刻起须验码。"
          : r.emailCodeRequired
            ? "强制验码已勾选，但尚未配置发信密钥：当前仍不验码，填入 Brevo/Resend Key 保存后即强制验码。"
            : "邮箱验证码强制校验已关闭：API Key 配置保留，注册与绑定邮箱不验码、可直接进行；需要时勾选开启即可恢复。");
      } else fail(r.error || "保存失败，请重试。");
    } catch { fail("保存失败，请稍后重试。"); } finally { setBusy(""); }
  };
  const copyCallback = async (provider: OAuthProviderId) => {
    const url = oauthCallbackUrl(provider);
    try {
      await navigator.clipboard.writeText(url);
      flash(`${OAUTH_PROVIDER_NAME[provider]} 回调 URL 已复制。`);
    } catch {
      fail("复制失败，请长按或手动选中下方回调 URL 复制。");
    }
  };

  const act = async (key: string, fn: () => Promise<{ ok: boolean; error: string }>, done: string) => {
    setBusy(key);
    try {
      const r = await fn();
      if (r.ok) { flash(done); await reload(); }
      else fail(r.error || "操作失败，请重试。");
    } catch { fail("操作失败，请稍后重试。"); } finally { setBusy(""); }
  };
  const resetPw = async (u: AdminUser) => {
    setBusy(`pw-${u.id}`);
    try {
      const r = await api.adminResetUserPassword({ token: getToken(), targetId: u.id });
      if (r.ok) {
        setTempPw({ username: u.username, password: r.tempPassword });
        flash(`已为「${u.displayName}」重置密码，临时密码只显示这一次。`);
      } else fail(r.error || "重置失败，请重试。");
    } catch { fail("重置失败，请稍后重试。"); } finally { setBusy(""); }
  };

  const shown = (users ?? []).filter((u) =>
    !query.trim() || `${u.username}${u.displayName}${u.email}`.includes(query.trim()));
  const activeCount = (users ?? []).filter((u) => u.status === "active").length;
  const activityByUser = new Map<string, any>(
    (analytics?.users ?? []).map((a: any) => [a.userId, a]));

  return (
    <div>
      <AdminAnalyticsSection data={analytics} error={analyticsError} users={users ?? []}
        loading={analyticsLoading} onRefresh={() => void loadAnalytics()} />
      <section aria-label="第三方一键登录配置"
        className="mb-4 rounded-lg border border-[var(--gold)]/50 bg-[var(--bg)] px-3.5 py-3">
        <p className="font-ziwei-serif text-[15px] font-bold text-[var(--gold)]">第三方一键登录</p>
        <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">
          点按钮直接跳 GitHub / Google 授权页登录，不再输授权码。
          每家需同时填 Client ID 与 Client Secret 才启用（跳转授权换令牌需要密钥）；
          Secret 加密保存、只写不回显，留空保存保持原样，勾选清空即停用。
          下方回调 URL 是当前站点要登记的完整地址，在哪个域名用一键登录，
          就把该域名下的回调 URL 原样登记到对应控制台（每个域名各登记一份）。
        </p>
        <label htmlFor="cfg-github" className="mt-3 block text-[12px] font-bold text-[var(--dim)]">
          GitHub Client ID
        </label>
        <input id="cfg-github" type="text" value={ghClientId} {...FIELDS.adminSetAuthConfig.githubClientId}
          autoCapitalize="none" placeholder="未配置"
          onChange={(e) => setGhClientId(e.target.value)} className={inputCls} />
        <label htmlFor="cfg-github-secret" className="mt-3 block text-[12px] font-bold text-[var(--dim)]">
          GitHub Client Secret
          <span className="ml-1.5 font-normal">
            {ghSecretConfigured ? "（已配置，留空不改，填新值替换）" : "（未配置）"}
          </span>
        </label>
        <input id="cfg-github-secret" value={ghSecret} {...FIELDS.adminSetAuthConfig.githubClientSecret}
          type="password" autoComplete="new-password" autoCapitalize="none"
          placeholder={ghSecretConfigured ? "已配置，不回显" : "填入 GitHub Client Secret"}
          onChange={(e) => setGhSecret(e.target.value)} className={inputCls} />
        {ghSecretConfigured && (
          <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[12px] text-[var(--dim)]">
            <input type="checkbox" checked={clearGhSecret}
              onChange={(e) => setClearGhSecret(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-[var(--gold)]" />
            清空 GitHub Client Secret（停用 GitHub 一键登录）
          </label>
        )}
        <label htmlFor="cfg-github-callback" className="mt-3 block text-[12px] font-bold text-[var(--dim)]">
          GitHub 回调 URL（登记到 OAuth App 的 Authorization callback URL）
        </label>
        <div className="flex items-center gap-2">
          <input id="cfg-github-callback" type="text" readOnly
            aria-label="GitHub 回调 URL" title={oauthCallbackUrl("github")}
            value={oauthCallbackUrl("github")}
            onFocus={(e) => e.target.select()} className={`${inputCls} min-w-0 flex-1 font-mono text-[12px]`} />
          <button type="button" aria-label="复制 GitHub 回调 URL"
            onClick={() => void copyCallback("github")} className={`${ghostBtn} mt-1 shrink-0`}>
            复制
          </button>
        </div>
        <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">
          GitHub → Settings → Developer settings → OAuth Apps：Homepage URL 填本站根地址，
          Authorization callback URL 填上方回调 URL；复制 Client ID，
          生成 Client Secret 后填到上方。不再需要 Enable Device Flow。
        </p>
        <label htmlFor="cfg-google" className="mt-4 block text-[12px] font-bold text-[var(--dim)]">
          Google Client ID
        </label>
        <input id="cfg-google" type="text" value={googleClientId} {...FIELDS.adminSetAuthConfig.googleClientId}
          autoCapitalize="none" placeholder="未配置"
          onChange={(e) => setGoogleClientId(e.target.value)} className={inputCls} />
        <label htmlFor="cfg-google-secret" className="mt-3 block text-[12px] font-bold text-[var(--dim)]">
          Google Client Secret
          <span className="ml-1.5 font-normal">
            {googleSecretConfigured ? "（已配置，留空不改，填新值替换）" : "（未配置）"}
          </span>
        </label>
        <input id="cfg-google-secret" value={googleSecret} {...FIELDS.adminSetAuthConfig.googleClientSecret}
          type="password" autoComplete="new-password" autoCapitalize="none"
          placeholder={googleSecretConfigured ? "已配置，不回显" : "填入 Google Client Secret"}
          onChange={(e) => setGoogleSecret(e.target.value)} className={inputCls} />
        {googleSecretConfigured && (
          <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[12px] text-[var(--dim)]">
            <input type="checkbox" checked={clearGoogleSecret}
              onChange={(e) => setClearGoogleSecret(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-[var(--gold)]" />
            清空 Google Client Secret（停用 Google 一键登录）
          </label>
        )}
        <label htmlFor="cfg-google-callback" className="mt-3 block text-[12px] font-bold text-[var(--dim)]">
          Google 回调 URL（登记到「已获授权的重定向 URI」）
        </label>
        <div className="flex items-center gap-2">
          <input id="cfg-google-callback" type="text" readOnly
            aria-label="Google 回调 URL" title={oauthCallbackUrl("google")}
            value={oauthCallbackUrl("google")}
            onFocus={(e) => e.target.select()} className={`${inputCls} min-w-0 flex-1 font-mono text-[12px]`} />
          <button type="button" aria-label="复制 Google 回调 URL"
            onClick={() => void copyCallback("google")} className={`${ghostBtn} mt-1 shrink-0`}>
            复制
          </button>
        </div>
        <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">
          Google Cloud 控制台 → API 和服务 → 凭据 → OAuth 客户端 ID（Web 应用）：
          在「已获授权的重定向 URI」加入上方回调 URL，复制客户端 ID 与客户端密钥填到上方。
        </p>
        <button type="button" disabled={busy === "config" || !configLoaded}
          onClick={() => void saveConfig()}
          className="mt-3 rounded-full bg-[var(--gold)] px-4 py-1.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
          {busy === "config" ? "保存中…" : "保存配置"}
        </button>
      </section>
      <section aria-label="邮箱验证码发信配置"
        className="mb-4 rounded-lg border border-[var(--gold)]/50 bg-[var(--bg)] px-3.5 py-3">
        <p className="font-ziwei-serif text-[15px] font-bold text-[var(--gold)]">邮箱验证码</p>
        <p className="mt-1 text-[12px] leading-5 text-[var(--dim)]">
          注册与绑定邮箱的 6 位验证码（10 分钟有效）经 Resend 发送，
          Resend 未配置或发送失败时备用 Brevo。<b>强制验码默认关闭</b>：
          关闭时即使已配置 API Key 也不验码、可直接注册/绑定，Key 配置
          保留、测试发信照常；勾选下方开关并保存、且发信已配置后才
          强制验码。API Key 加密保存、只写不回显，
          留空保存保持原样，勾选清空即停用。发信前须先在 Resend
          验证发信域名（或在 Brevo 验证发信人/域名）并配好 DNS，
          否则邮件会被服务商拒绝。
        </p>
        <label htmlFor="cfg-email-from" className="mt-3 block text-[12px] font-bold text-[var(--dim)]">
          发信人（留空用默认 noreply@damengmeng.us.ci）
        </label>
        <input id="cfg-email-from" type="text" value={emailFrom}
          {...FIELDS.adminSetAuthConfig.emailFrom}
          autoCapitalize="none" placeholder="noreply@damengmeng.us.ci"
          onChange={(e) => setEmailFrom(e.target.value)} className={inputCls} />
        <label htmlFor="cfg-resend-key" className="mt-3 block text-[12px] font-bold text-[var(--dim)]">
          Resend API Key
          <span className="ml-1.5 font-normal">
            {resendConfigured ? "（已配置，留空不改，填新值替换）" : "（未配置）"}
          </span>
        </label>
        <input id="cfg-resend-key" value={resendKey}
          {...FIELDS.adminSetAuthConfig.resendApiKey}
          type="password" autoComplete="new-password" autoCapitalize="none"
          placeholder={resendConfigured ? "已配置，不回显" : "填入 Resend API Key（re_ 开头）"}
          onChange={(e) => setResendKey(e.target.value)} className={inputCls} />
        {resendConfigured && (
          <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[12px] text-[var(--dim)]">
            <input type="checkbox" checked={clearResendKey}
              onChange={(e) => setClearResendKey(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-[var(--gold)]" />
            清空 Resend API Key
          </label>
        )}
        <label htmlFor="cfg-brevo-key" className="mt-3 block text-[12px] font-bold text-[var(--dim)]">
          Brevo API Key（备用）
          <span className="ml-1.5 font-normal">
            {brevoConfigured ? "（已配置，留空不改，填新值替换）" : "（未配置）"}
          </span>
        </label>
        <input id="cfg-brevo-key" value={brevoKey}
          {...FIELDS.adminSetAuthConfig.brevoApiKey}
          type="password" autoComplete="new-password" autoCapitalize="none"
          placeholder={brevoConfigured ? "已配置，不回显" : "填入 Brevo API Key（可选备用）"}
          onChange={(e) => setBrevoKey(e.target.value)} className={inputCls} />
        {brevoConfigured && (
          <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[12px] text-[var(--dim)]">
            <input type="checkbox" checked={clearBrevoKey}
              onChange={(e) => setClearBrevoKey(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-[var(--gold)]" />
            清空 Brevo API Key
          </label>
        )}
        <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-lg border border-[var(--border)] px-3 py-2.5 text-[13px] leading-5 text-[var(--text)]">
          <input type="checkbox" checked={emailCodeRequired}
            disabled={!configLoaded}
            onChange={(e) => setEmailCodeRequired(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--gold)]" />
          <span>
            <b>开启邮箱验证码强制校验</b>
            <span className="block text-[12px] text-[var(--dim)]">
              默认关闭。关闭时注册/绑定邮箱不验码（API Key 保留）；
              开启且已配置 Brevo/Resend Key 后，注册/绑定须填 6 位验证码。保存后立即生效。
            </span>
          </span>
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy === "emailConfig" || !configLoaded}
          onClick={() => void saveEmailConfig()}
          className="rounded-full bg-[var(--gold)] px-4 py-1.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
          {busy === "emailConfig" ? "保存中…" : "保存发信配置"}
        </button>
        <button type="button" disabled={busy === "testEmail" || !configLoaded}
          onClick={() => void (async () => { setBusy("testEmail"); try { const r = await api.adminTestEmail({ token: getToken() }); if (r.ok) flash(`测试邮件已由 ${r.provider} 发出（${r.from} → ${r.to}），请查收。`); else fail(r.error || "测试发送失败。"); } catch { fail("测试发送失败，请稍后重试。"); } finally { setBusy(""); } })()}
          className="rounded-full border border-[var(--gold)] px-4 py-1.5 text-sm font-bold text-[var(--gold)] disabled:opacity-60">
          {busy === "testEmail" ? "发送中…" : "发送测试邮件到我的邮箱"}
        </button>
        </div>
      </section>
      <p className="text-sm leading-5 text-[var(--dim)]">
        共 {users?.length ?? 0} 位用户（正常 {activeCount} · 停用 {(users?.length ?? 0) - activeCount}）。
        每位用户的数据单独隔离；停用后对方不能登录且现有会话立即失效。
      </p>
      <label htmlFor="admin-search" className="mt-3 block text-[12px] font-bold text-[var(--dim)]">
        搜索用户
      </label>
      <input id="admin-search" type="text" value={query}
        placeholder="用户名、昵称或邮箱"
        onChange={(e) => setQuery(e.target.value)} className={inputCls} />

      {tempPw && (
        <div className="mt-3 rounded-lg border border-[var(--gold)] bg-[var(--gold)]/10 px-3 py-2.5 text-sm leading-6">
          用户 <b>{tempPw.username}</b> 的临时密码：
          <code className="mx-1 rounded bg-[var(--bg)] px-2 py-0.5 font-mono font-bold text-[var(--gold)]">
            {tempPw.password}
          </code>
          请转告对方登录后立即修改。
          <button type="button" onClick={() => setTempPw(null)}
            className="ml-2 text-[12px] text-[var(--dim)] underline underline-offset-4">知道了</button>
        </div>
      )}

      {users === null ? (
        <p className="mt-4 text-sm text-[var(--dim)]">正在读取用户列表…</p>
      ) : shown.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--dim)]">没有符合条件的用户。</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {shown.map((u) => (
            <li key={u.id} className="min-w-0 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <AvatarView name={u.displayName} spec={parseAvatarSpec(u.avatar)} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-ziwei-serif text-[15px] font-bold">
                    {u.displayName}
                    <span className="ml-1.5 text-[12px] font-normal text-[var(--dim)]">@{u.username}</span>
                    {u.id === me.id && <span className="ml-1.5 text-[12px] text-[var(--gold)]">（我）</span>}
                  </span>
                  <span className="block break-all text-[12px] leading-5 text-[var(--dim)]">
                    {u.email
                      ? `${u.email}${u.emailVerifiedAt ? "（已验证）" : "（未验证）"} · `
                      : "未绑邮箱 · "}
                    {u.providers.length > 0
                      ? `一键登录 ${u.providers.map((p) => p === "github" ? "GitHub" : "Google").join("、")} · `
                      : ""}
                    {u.hasPassword ? "" : "未设密码 · "}
                    注册 {fmtDate(u.createdAt)} · 最近登录 {fmtDate(u.lastLoginAt)} · 命盘档案 {u.chartCount} 张
                    {u.dataKinds.length > 0 && (
                      <> · 已存{u.dataKinds.map((k) => DATA_KIND_LABELS[k] ?? k).join("、")}</>
                    )}
                  </span>
                  <span className="block text-[12px] leading-5 text-[var(--dim)]">
                    {(() => {
                      const a = activityByUser.get(u.id);
                      return a
                        ? `最近活跃 ${fmtDateTime(a.lastActiveAt)} · 排盘 ${a.chartCasts} · 提问 ${a.questions} · 记账 ${a.ledgerSaves} · 回访 ${a.ledgerReviews}`
                        : "近180天暂无埋点活跃记录";
                    })()}
                  </span>
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${u.role === "admin"
                  ? "bg-[var(--vermillion)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                  {u.role === "admin" ? "管理员" : "普通用户"}
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${u.status === "active"
                  ? "bg-[var(--ke)] text-white" : "bg-[var(--surface-2)] text-[var(--vermillion)]"}`}>
                  {u.status === "active" ? "正常" : "已停用"}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <button type="button" disabled={journeyLoading && journeyUserId === u.id}
                  aria-label={`查看${u.displayName}的用户旅程`}
                  onClick={() => void loadJourney(u)} className={ghostBtn}>
                  {journeyUserId === u.id ? "收起旅程" : "旅程"}
                </button>
              </div>
              {journeyUserId === u.id && (
                <div className="mt-2 min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
                  aria-label={`${u.displayName}的用户旅程`}>
                  <p className="text-[12px] font-bold">
                    用户旅程
                    <span className="ml-2 font-normal text-[var(--dim)]">
                      注册 {fmtDate(u.createdAt)} · 只显示受控事件，不含问题全文、命盘与出生信息
                    </span>
                  </p>
                  {journeyLoading ? (
                    <p className="mt-1.5 text-[12px] text-[var(--dim)]">正在读取旅程…</p>
                  ) : !journey?.events?.length ? (
                    <p className="mt-1.5 text-[12px] text-[var(--dim)]">
                      近180天暂无埋点事件。
                    </p>
                  ) : (
                    <ol className="mt-2 grid max-h-64 gap-1 overflow-y-auto pr-1">
                      {journey.events.map((e: any, i: number) => (
                        <li key={`${e.at}-${i}`} className="flex items-baseline gap-2 text-[12px] leading-5">
                          <span className="shrink-0 tabular-nums text-[var(--dim)]">
                            {fmtDateTime(e.at)}
                          </span>
                          <b className="shrink-0">{EVENT_LABELS[e.eventType] ?? e.eventType}</b>
                          <span className="min-w-0 flex-1 truncate text-[var(--dim)]">
                            {e.category ? `${e.category} · ` : ""}
                            {e.label ? `${CLICK_LABELS[e.label] ?? e.label} · ` : ""}
                            {e.device} · {SOURCE_LABELS[e.source] ?? e.source}
                            {e.count > 1 ? ` ×${e.count}` : ""}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
              {u.id !== me.id && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {u.status === "active" ? (
                    <button type="button" disabled={!!busy}
                      aria-label={`停用用户${u.displayName}`}
                      onClick={() => void act(`status-${u.id}`,
                        () => api.adminSetUserStatus({ token: getToken(), targetId: u.id, status: "disabled" }),
                        `已停用「${u.displayName}」，对方会话已失效。`)}
                      className={ghostBtn}>停用</button>
                  ) : (
                    <button type="button" disabled={!!busy}
                      aria-label={`恢复用户${u.displayName}`}
                      onClick={() => void act(`status-${u.id}`,
                        () => api.adminSetUserStatus({ token: getToken(), targetId: u.id, status: "active" }),
                        `已恢复「${u.displayName}」，对方可重新登录。`)}
                      className={ghostBtn}>恢复</button>
                  )}
                  <button type="button" disabled={!!busy}
                    aria-label={u.role === "admin" ? `把${u.displayName}改为普通用户` : `把${u.displayName}设为管理员`}
                    onClick={() => void act(`role-${u.id}`,
                      () => api.adminSetUserRole({
                        token: getToken(), targetId: u.id,
                        role: u.role === "admin" ? "member" : "admin",
                      }),
                      u.role === "admin" ? `「${u.displayName}」已改为普通用户。` : `「${u.displayName}」已设为管理员。`)}
                    className={ghostBtn}>
                    {u.role === "admin" ? "改为普通用户" : "设为管理员"}
                  </button>
                  <button type="button" disabled={!!busy}
                    aria-label={`重置${u.displayName}的密码`}
                    onClick={() => void resetPw(u)}
                    className={ghostBtn}>重置密码</button>
                  {confirmDeleteId === u.id ? (
                    <>
                      <button type="button" disabled={!!busy}
                        aria-label={`确认删除用户${u.displayName}及其全部数据`}
                        onClick={() => {
                          setConfirmDeleteId("");
                          void act(`delete-${u.id}`,
                            () => api.adminDeleteUser({ token: getToken(), targetId: u.id }),
                            `已删除用户「${u.displayName}」及其全部数据。`);
                        }}
                        className="rounded-full bg-[var(--vermillion)] px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">
                        确认删除全部数据
                      </button>
                      <button type="button" onClick={() => setConfirmDeleteId("")}
                        className={ghostBtn}>取消</button>
                    </>
                  ) : (
                    <button type="button" disabled={!!busy}
                      aria-label={`删除用户${u.displayName}`}
                      onClick={() => setConfirmDeleteId(u.id)}
                      className="rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--vermillion)] hover:border-[var(--vermillion)] disabled:opacity-50">
                      删除用户
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
