// 登录界面 + 账号管理 + 管理员用户管理。
// 每个账号单独管理：命盘档案、预测账本、命理档案、情绪日记、师承进度
// 都按账号隔离；管理员账号由站长预置，可停用/恢复/重置密码/删除其他用户，普通注册为普通用户。
// 游客只能体验一次（排盘 + 一次完整解读，数据不保存），用完引导注册/登录；
// 计次与拦截在 guest-trial.ts + api.ts，登录用户不受限。
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { api, type ApiResponse } from "./api";
import { getToken, readData } from "./storage";

function SafeAreaTopScrim({ backgroundColor }: { backgroundColor?: string }) { return <div aria-hidden style={{ position: "fixed", inset: "0 0 auto 0", height: "env(safe-area-inset-top)", background: backgroundColor, zIndex: 50, pointerEvents: "none" }} />; }
const FIELDS = { authRegister: { username: { name: "username", maxLength: 20 }, displayName: { name: "displayName", maxLength: 30 }, password: { name: "password", maxLength: 72 } }, authLogin: { username: { name: "username", maxLength: 20 }, password: { name: "password", maxLength: 72 } }, authUpdateProfile: { displayName: { name: "displayName", maxLength: 30 } }, authChangePassword: { currentPassword: { name: "currentPassword", maxLength: 72 }, newPassword: { name: "newPassword", maxLength: 72 } }, authDeleteAccount: { password: { name: "password", maxLength: 72 } }, savedChartsAdd: { label: { name: "label", maxLength: 30 } } };

export type AuthUser = NonNullable<ApiResponse<typeof api, "authMe">["user"]>;
type SavedChart = ApiResponse<typeof api, "savedChartsList">["charts"][number];
type AdminUser = ApiResponse<typeof api, "adminListUsers">["users"][number];

export interface BirthLike {
  date: string; time: string; gender: "male" | "female"; city?: string;
}

const inputCls = "mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--gold)]";
const goldBtn = "w-full rounded-lg bg-[var(--gold)] px-4 py-3 text-base font-bold text-[#131a2c] disabled:opacity-60";
const ghostBtn = "rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-50";
const fmtDate = (ms: number | null) => ms
  ? new Date(ms).toLocaleDateString("zh-CN", { year: "numeric", month: "numeric", day: "numeric" })
  : "—";
const DATA_KIND_LABELS: Record<string, string> = {
  ledger: "预测账本", archive: "命理档案", mood: "情绪日记",
  mentor: "师承进度", brain: "大脑模式偏好", brainVotes: "双版对比投票",
};

export function UserChip({ user, onClick }: { user: AuthUser | null; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      aria-label={user ? `账号管理，当前用户${user.displayName}` : "游客模式，点击登录或注册"}
      className="flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] py-1 pl-1 pr-3 text-sm hover:border-[var(--gold)]">
      <span aria-hidden="true"
        className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--gold)] font-ziwei-serif text-[12px] font-black text-[#131a2c]">
        {user ? user.displayName.slice(0, 1) : "客"}
      </span>
      <span className="max-w-24 truncate font-bold">{user ? user.displayName : "游客"}</span>
      {user?.role === "admin" && (
        <span className="rounded-full bg-[var(--vermillion)] px-1.5 py-px text-[10px] font-bold text-white">管理员</span>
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

/* ---- 全背景星座抽象：北斗七星 + 北极星 + 二十八宿环 + 诸星座 ----
   坐标为归一化（0-1）全屏铺开，画进 Canvas 星尘层之下：细金线
   连星、星点闪烁、整组缓慢漂移并随鼠标视差，与粒子星尘同呼吸。
   北斗勺形居左上（天枢/天璇指针虚线引向北极星），仙后座 W 居
   右上，天琴（织女）左中，猎户左下，南斗与天蝎沿底部，天鹅
   右侧十字，天龙蜿蜒顶部；二十八宿化作一圈宿名星环环抱全屏，
   缓慢岁差转动。标签只用极淡小字，像星图注脚，不抢卡片。 */
interface StarGroup {
  label: string; labelAt: [number, number];
  pts: [number, number][]; edges: [number, number][];
  r: number; line: number; phase: number; dashed?: boolean; bright?: number[];
}
const STAR_GROUPS: StarGroup[] = [
  { /* 北斗七星：斗魁四星成勺、斗柄三星弯出 */
    label: "北 斗 七 星", labelAt: [0.185, 0.282], r: 2.3, line: 0.40, phase: 0, bright: [0, 6],
    pts: [[0.095, 0.105], [0.075, 0.205], [0.155, 0.225], [0.165, 0.130],
      [0.225, 0.165], [0.285, 0.140], [0.340, 0.085]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]],
  },
  { /* 天龙座：顶部蜿蜒 */
    label: "天 龙 座", labelAt: [0.495, 0.192], r: 1.4, line: 0.20, phase: 1.1, dashed: true,
    pts: [[0.415, 0.095], [0.465, 0.145], [0.515, 0.090], [0.560, 0.135]],
    edges: [[0, 1], [1, 2], [2, 3]],
  },
  { /* 仙后座：标志性 W */
    label: "仙 后 座", labelAt: [0.720, 0.192], r: 1.7, line: 0.26, phase: 2.2, dashed: true, bright: [2],
    pts: [[0.580, 0.135], [0.650, 0.070], [0.720, 0.140], [0.790, 0.075], [0.860, 0.125]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
  },
  { /* 天琴座：织女星 + 小平行四边形 */
    label: "天 琴 · 织 女", labelAt: [0.098, 0.548], r: 1.5, line: 0.22, phase: 3.0, dashed: true, bright: [0],
    pts: [[0.072, 0.402], [0.104, 0.452], [0.136, 0.436], [0.126, 0.492], [0.094, 0.502]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]],
  },
  { /* 猎户座：双肩、三星腰带、双膝 */
    label: "猎 户 座", labelAt: [0.132, 0.948], r: 1.8, line: 0.26, phase: 4.1, dashed: true, bright: [2, 3, 4],
    pts: [[0.065, 0.655], [0.195, 0.635], [0.105, 0.755], [0.132, 0.770],
      [0.158, 0.785], [0.055, 0.895], [0.205, 0.875]],
    edges: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]],
  },
  { /* 南斗六星：底部小斗 */
    label: "南 斗 六 星", labelAt: [0.325, 0.962], r: 1.5, line: 0.22, phase: 5.0, dashed: true,
    pts: [[0.245, 0.885], [0.275, 0.845], [0.310, 0.855], [0.335, 0.895],
      [0.375, 0.885], [0.405, 0.845]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]],
  },
  { /* 天蝎座：底部长弧，尾钩上扬，心宿二居中 */
    label: "天 蝎 座", labelAt: [0.715, 0.792], r: 1.7, line: 0.26, phase: 5.9, dashed: true, bright: [2],
    pts: [[0.545, 0.885], [0.600, 0.845], [0.655, 0.830], [0.710, 0.845],
      [0.755, 0.885], [0.790, 0.925], [0.835, 0.940], [0.875, 0.920], [0.895, 0.868]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8]],
  },
  { /* 天鹅座：右侧十字（天津四在尾端） */
    label: "天 鹅 座", labelAt: [0.865, 0.852], r: 1.7, line: 0.22, phase: 6.8, dashed: true, bright: [0],
    pts: [[0.865, 0.585], [0.865, 0.695], [0.865, 0.800], [0.775, 0.655], [0.955, 0.655]],
    edges: [[0, 1], [1, 2], [3, 1], [1, 4]],
  },
];
/** 北极星：天璇→天枢指针线延长方向（与北斗同组漂移，phase=0）。 */
const POLARIS: [number, number] = [0.115, 0.040];
/** 二十八宿：东方青龙七宿起，顺环一周。 */
const MANSIONS = "角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸";
const polar800 = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: 400 + r * Math.cos(a), y: 400 + r * Math.sin(a) };
};

/** Canvas 层：星云涌动 + 北斗七星/北极星/二十八宿环/诸星座抽象
 *  连线织满整个背景 + 三层深度粒子快速飘移 + 金色星尘上涌 +
 *  十字星芒闪烁 + 频繁流星。rAF 真实逐帧绘制。
 *  注意：登录页动效是产品门面，用户明确要求肉眼可见——这里故意
 *  不理会 prefers-reduced-motion，也不做性能降级，强制全速运行。 */
function LoginCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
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
    let parts: P[] = [];
    let embers: Ember[] = [];
    let sparkles: Sparkle[] = [];
    let meteors: Meteor[] = [];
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
      parts = Array.from({ length: count }, () => {
        const depth = rand();
        return {
          x: rand() * w, y: rand() * h,
          r: 0.5 + depth * 2.0,
          /* 近层约 90px/s、远层约 25px/s 上升飘移——一眼能看出在动 */
          vx: -(0.22 + depth * 0.85) + (rand() - 0.5) * 0.35,
          vy: -(0.35 + depth * 1.15) * (0.7 + rand() * 0.6),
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
      const star = (x: number, y: number, r: number, a: number, cross: boolean) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4.6);
        g.addColorStop(0, `rgba(243,225,180,${a * 0.42})`);
        g.addColorStop(1, "rgba(243,225,180,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r * 4.6, 0, Math.PI * 2); ctx.fill();
        if (cross) {
          const len = r * (3.6 + a * 2.2);
          ctx.strokeStyle = `rgba(246,231,194,${a * 0.55})`;
          ctx.lineWidth = 0.9; ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
          ctx.moveTo(x, y - len); ctx.lineTo(x, y + len);
          ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(252,244,222,${Math.min(1, a + 0.18)})`;
        ctx.fill();
      };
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
        ctx.strokeStyle = "rgba(214,188,138,0.13)";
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
          star(x, y, major ? 1.9 : 1.25, (major ? 0.85 : 0.55) * tw, major);
          const a = rot + (i / 28) * Math.PI * 2 - Math.PI / 2;
          const lx = Math.max(10, Math.min(w - 10, x + Math.cos(a) * 15));
          const ly = Math.max(10, Math.min(h - 10, y + Math.sin(a) * 15));
          ctx.fillStyle = `rgba(222,200,152,${(major ? 0.42 : 0.28) * (0.7 + 0.3 * tw)})`;
          ctx.fillText(MANSIONS[i] ?? "", lx, ly);
        });
      }
      /* 诸星座：连线 + 星点 + 淡字标签，整组漂移 */
      for (const grp of STAR_GROUPS) {
        const off = offset(grp.phase);
        const pos = grp.pts.map(([nx, ny]): [number, number] => [nx * w + off.x, ny * h + off.y]);
        const breathe = 0.78 + 0.22 * Math.sin(s1 * 0.45 + grp.phase);
        ctx.strokeStyle = `rgba(222,200,152,${grp.line * breathe})`;
        ctx.lineWidth = grp.dashed ? 0.8 : 1;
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
          star(x, y, grp.r * (isBright ? 1.25 : 1), (isBright ? 0.95 : 0.72) * tw * breathe, isBright);
        });
        ctx.font = '11px "Noto Serif SC", "Songti SC", serif';
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(222,200,152,${(grp.phase === 0 ? 0.50 : 0.34) * breathe})`;
        ctx.fillText(grp.label, grp.labelAt[0] * w + off.x, grp.labelAt[1] * h + off.y);
      }
      /* 北极星：指针虚线自天枢引出，四芒星缓慢旋转脉动，定盘星 */
      {
        const off = offset(0);
        const px = POLARIS[0] * w + off.x, py = POLARIS[1] * h + off.y;
        const dubhe = STAR_GROUPS[0]?.pts[0];
        if (dubhe) {
          ctx.strokeStyle = "rgba(222,200,152,0.22)";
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
        ctx.fillStyle = `rgba(246,231,194,${0.75 * pulse})`;
        ctx.fill();
        star(px, py, 2.6, 0.95 * pulse, false);
        ctx.font = '11px "Noto Serif SC", "Songti SC", serif';
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(238,220,178,0.55)";
        ctx.fillText("北 极 星", px + 16, py);
      }
    };
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;
      const s1 = t / 1000;
      /* 星云：三团雾气快速涌动（位移幅度大、周期短，肉眼可见在流动） */
      nebula(w * 0.78 + Math.sin(s1 * 0.42) * w * 0.07, h * 0.34 + Math.cos(s1 * 0.34) * h * 0.09,
        Math.max(w, h) * 0.44, "52,58,74", 0.20);
      nebula(w * 0.16 + Math.cos(s1 * 0.30) * w * 0.06, h * 0.78 + Math.sin(s1 * 0.38) * h * 0.07,
        Math.max(w, h) * 0.38, "38,42,56", 0.16);
      nebula(w * 0.52 + Math.sin(s1 * 0.24 + 2) * w * 0.08, h * 0.96 + Math.cos(s1 * 0.3) * h * 0.04,
        Math.max(w, h) * 0.36, "146,118,74", 0.10);
      /* 星座骨架：北斗/北极星/二十八宿/诸星座织入整个背景 */
      drawStarfield(s1);
      /* 粒子星尘：持续快速飘移 + 强闪烁 + 鼠标视差（按深度） */
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < -6) p.x = w + 6; if (p.x > w + 6) p.x = -6;
        if (p.y < -6) { p.y = h + 6; p.x = Math.random() * w; }
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(s1 * p.tw + p.ph));
        const a = (0.35 + p.depth * 0.65) * tw;
        const px = p.x + mx * (5 + p.depth * 20);
        const py = p.y + my * (4 + p.depth * 14);
        if (p.r > 1.5) {
          const g = ctx.createRadialGradient(px, py, 0, px, py, p.r * 4);
          g.addColorStop(0, p.gold ? `rgba(232,207,154,${a * 0.4})` : `rgba(226,222,210,${a * 0.30})`);
          g.addColorStop(1, "rgba(226,222,210,0)");
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(px, py, p.r * 4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.beginPath(); ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.gold ? `rgba(244,226,178,${a})` : `rgba(240,236,226,${a})`;
        ctx.fill();
      }
      /* 金色星尘上涌：大颗柔光尘粒左右摇曳着升起，动感最强的一层 */
      for (const e of embers) {
        e.y -= e.vy;
        if (e.y < -14) { e.y = h + 14; e.x = Math.random() * w; }
        const ex = e.x + Math.sin(s1 * 1.1 + e.ph) * e.sway + mx * 26;
        const pulse = 0.55 + 0.45 * Math.sin(s1 * 2.2 + e.ph * 2);
        const g = ctx.createRadialGradient(ex, e.y, 0, ex, e.y, e.r * 4.2);
        g.addColorStop(0, `rgba(246,231,194,${0.85 * pulse})`);
        g.addColorStop(0.35, `rgba(232,207,154,${0.32 * pulse})`);
        g.addColorStop(1, "rgba(232,207,154,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(ex, e.y, e.r * 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex, e.y, e.r * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,244,214,${0.95 * pulse})`;
        ctx.fill();
      }
      /* 十字星芒：亮星一明一暗地闪，带四向光芒 */
      for (const s of sparkles) {
        const k = Math.max(0, Math.sin(s1 * s.sp + s.ph));
        const a = k * k;
        if (a < 0.02) continue;
        const r = s.r * (0.5 + a * 0.9);
        const sx = s.x + mx * 12, sy = s.y + my * 9;
        const col = s.gold ? "243,225,180" : "232,226,210";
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
        ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fill();
      }
      /* 流星：每 1.1-2.7s 一颗（有时双发），长尾亮头划过夜空 */
      if (t > nextMeteor) {
        const spawn = () => meteors.push({
          x: w * (0.3 + Math.random() * 0.68), y: h * Math.random() * 0.32,
          vx: -(11 + Math.random() * 7), vy: 4.5 + Math.random() * 3,
          life: 0, max: 46 + Math.random() * 22,
        });
        spawn();
        if (Math.random() < 0.35) spawn();
        nextMeteor = t + 1100 + Math.random() * 1600;
      }
      meteors = meteors.filter((m) => m.life < m.max);
      for (const m of meteors) {
        m.life += 1; m.x += m.vx; m.y += m.vy;
        const fade = Math.sin((m.life / m.max) * Math.PI);
        const tailX = m.x - m.vx * 16, tailY = m.y - m.vy * 16;
        const g = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
        g.addColorStop(0, `rgba(250,252,255,${fade})`);
        g.addColorStop(0.22, `rgba(238,230,212,${0.55 * fade})`);
        g.addColorStop(0.6, `rgba(232,207,154,${0.22 * fade})`);
        g.addColorStop(1, "rgba(232,207,154,0)");
        ctx.strokeStyle = g; ctx.lineWidth = 2.6; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(tailX, tailY); ctx.stroke();
        const hg = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, 13);
        hg.addColorStop(0, `rgba(255,255,255,${0.9 * fade})`);
        hg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(m.x, m.y, 13, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(m.x, m.y, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${fade})`; ctx.fill();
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
  }, []);
  return <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />;
}

/** 右侧极简星轨仪：细金线同心环 + 一圈小字宫名 + 倾斜轨道，左缘渐隐。 */
function OrbitInstrument() {
  const line = "rgba(224,200,152,0.85)";
  const faint = "rgba(216,190,138,0.42)";
  const hair = "rgba(216,190,138,0.26)";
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
              fill={i === 0 ? "rgba(250,235,196,1)" : "rgba(230,210,166,0.88)"}
              className="font-ziwei-serif" transform={`rotate(${i * 30} 400 400)`}>
              {name}
            </text>
          ))}
          {Array.from({ length: 12 }, (_, i) => {
            const p = polar800(356, i * 30 + 15);
            return <circle key={i} cx={p.x} cy={p.y} r="1.6" fill="rgba(232,207,154,0.7)" />;
          })}
        </svg>
        {/* 中环：十四主星化作星点与连线（不堆字），逆向 70s */}
        <svg viewBox="0 0 800 800" className="login-spin-rev-24 absolute inset-0 h-full w-full">
          <circle cx="400" cy="400" r="318" fill="none" stroke={faint} strokeWidth="0.7" />
          <circle cx="400" cy="400" r="252" fill="none" stroke={hair} strokeWidth="0.7" strokeDasharray="1 6" />
          <polygon fill="none" stroke="rgba(214,188,138,0.30)" strokeWidth="0.7"
            points={Array.from({ length: 14 }, (_, i) => {
              const p = polar800(i % 2 ? 262 : 306, (i * 360) / 14);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            }).join(" ")} />
          {Array.from({ length: 14 }, (_, i) => {
            const p = polar800(i % 2 ? 262 : 306, (i * 360) / 14);
            return (
              <g key={i}>
                <circle cx={p.x} cy={p.y} r={i === 0 ? 3.4 : 2.1}
                  fill={i === 0 ? "#f2e3bb" : "rgba(236,228,208,0.80)"} />
                {i === 0 && <circle cx={p.x} cy={p.y} r="9" fill="none"
                  stroke="rgba(243,225,180,0.5)" strokeWidth="0.7" />}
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
                d="M0 -7 L1.8 0 L0 7 L-1.8 0 Z" fill="rgba(232,207,154,0.8)" />
            );
          })}
        </svg>
        {/* 倾斜椭圆轨道：浑天仪式三维感，虚线能量流动 */}
        <svg viewBox="0 0 800 800" className="absolute inset-0 h-full w-full overflow-visible">
          <ellipse cx="400" cy="400" rx="398" ry="138" fill="none"
            stroke="rgba(224,200,152,0.55)" strokeWidth="0.8"
            strokeDasharray="3 7" className="login-dash-flow"
            transform="rotate(-16 400 400)" />
          <ellipse cx="400" cy="400" rx="398" ry="138" fill="none"
            stroke="rgba(200,190,168,0.30)" strokeWidth="0.8"
            strokeDasharray="3 9" className="login-dash-flow-rev"
            transform="rotate(38 400 400)" />
          <ellipse cx="400" cy="400" rx="330" ry="330" fill="none"
            stroke="rgba(216,190,138,0.10)" strokeWidth="0.7" />
        </svg>
        {/* 扫光弧：两道亮弧沿外环/中环高速扫过，转动一眼可见 */}
        <svg viewBox="0 0 800 800" className="login-spin-7 absolute inset-0 h-full w-full overflow-visible">
          <circle cx="400" cy="400" r="392" fill="none" stroke="rgba(250,235,196,0.95)"
            strokeWidth="2.4" strokeLinecap="round" strokeDasharray="230 2233" />
          <circle cx="400" cy="400" r="392" fill="none" stroke="rgba(232,207,154,0.35)"
            strokeWidth="7" strokeLinecap="round" strokeDasharray="230 2233" />
        </svg>
        <svg viewBox="0 0 800 800" className="login-spin-rev-5 absolute inset-0 h-full w-full overflow-visible">
          <circle cx="400" cy="400" r="318" fill="none" stroke="rgba(242,227,187,0.72)"
            strokeWidth="2" strokeLinecap="round" strokeDasharray="150 1848" />
        </svg>
        {/* 轨道亮点：沿外圈 7s 绕行、内圈逆向 5s，动效一眼可见 */}
        <svg viewBox="0 0 800 800" className="login-spin-7 absolute inset-0 h-full w-full overflow-visible">
          {[0, 140, 255].map((deg, i) => {
            const p = polar800(392, deg);
            return (
              <g key={deg}>
                <circle cx={p.x} cy={p.y} r={i === 0 ? 5 : 3.4} fill="#f6e7c2" />
                <circle cx={p.x} cy={p.y} r={i === 0 ? 17 : 11} fill="none"
                  stroke="rgba(243,225,180,0.45)" strokeWidth="0.8" />
              </g>
            );
          })}
        </svg>
        <svg viewBox="0 0 800 800" className="login-spin-rev-5 absolute inset-0 h-full w-full overflow-visible">
          {[40, 200].map((deg) => {
            const p = polar800(252, deg);
            return <circle key={deg} cx={p.x} cy={p.y} r="3.6" fill="rgba(242,227,187,0.95)" />;
          })}
        </svg>
        {/* 盘心：克制小字 + 星芒，不抢卡片 */}
        <svg viewBox="0 0 800 800" className="absolute inset-0 h-full w-full">
          <circle cx="400" cy="400" r="112" fill="rgba(4,5,9,0.38)" stroke={faint} strokeWidth="0.7" />
          <circle cx="400" cy="400" r="102" fill="none" stroke={hair} strokeWidth="0.7" />
          <path d="M400 330 L403.5 344 L417 347.5 L403.5 351 L400 365 L396.5 351 L383 347.5 L396.5 344 Z"
            fill="rgba(243,225,180,0.9)" />
          <text x="400" y="402" textAnchor="middle" dominantBaseline="central"
            fontSize="23" fontWeight="700" letterSpacing="8" fill="rgba(240,222,182,0.92)"
            className="font-ziwei-serif">紫微斗数</text>
          <text x="400" y="436" textAnchor="middle" dominantBaseline="central"
            fontSize="10.5" letterSpacing="6" fill="rgba(222,200,152,0.55)">ZIWEI DOU SHU</text>
          <line x1="352" y1="462" x2="448" y2="462" stroke={faint} strokeWidth="0.7" />
          <circle cx="400" cy="462" r="2" fill="rgba(232,207,154,0.8)" />
        </svg>
      </div>
    </div>
  );
}

function LoginBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* Canvas 全背景：星云 + 北斗/北极星/二十八宿/诸星座 + 动态星尘 */}
      <LoginCanvas />
      <OrbitInstrument />
      {/* 暗角：四周压暗，视线收向中央卡片 */}
      <div className="absolute inset-0"
        style={{ background: "radial-gradient(ellipse 88% 78% at 50% 46%, transparent 52%, rgba(0,0,0,0.64) 100%)" }} />
    </div>
  );
}

export function LoginScreen({ onAuthed, onGuest, guestTrialUsed }: {
  starfield: ReactNode;
  onAuthed: (user: AuthUser, token: string, persist: boolean) => void;
  onGuest: () => void;
  /** 本机游客体验（排盘 + 一次完整解读）是否已用完，用完只引导注册/登录。 */
  guestTrialUsed: boolean;
}) {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [persist, setPersist] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = username.trim();
    if (name.length < 3) { setError("用户名至少 3 个字符。"); return; }
    if (password.length < 8) { setError("密码至少 8 位。"); return; }
    if (tab === "register" && password !== confirm) {
      setError("两次输入的密码不一致，请重新确认。"); return;
    }
    setError(""); setBusy(true);
    try {
      const r = tab === "register"
        ? await api.authRegister({ username: name, displayName: displayName.trim() || undefined, password })
        : await api.authLogin({ username: name, password });
      if (r.ok && r.user) onAuthed(r.user, r.token, persist);
      else setError(r.error || "操作失败，请重试。");
    } catch {
      setError("网络或服务暂时不可用，请稍后重试。");
    } finally { setBusy(false); }
  };

  /* 下划线输入（效果图式）：左图标 + 占位文字，聚焦时金线自左生长 */
  const fieldIcons: Record<string, ReactNode> = {
    "auth-username": (
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[#cbb27f]/80" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5" strokeLinecap="round" />
      </svg>
    ),
    "auth-display": (
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[#cbb27f]/80" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z" strokeLinejoin="round" />
      </svg>
    ),
    "auth-password": (
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[#cbb27f]/80" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      </svg>
    ),
    "auth-confirm": (
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[#cbb27f]/80" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="m9 15.2 2 2 4-4.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  };
  const underlineField = (id: string, label: ReactNode, input: ReactNode) => (
    <div className="group mt-6">
      <label htmlFor={id} className="sr-only">{label}</label>
      <div className="relative flex items-center gap-3 border-b border-[#d6bc8a]/18 pb-1 transition-colors group-focus-within:border-[#d6bc8a]/35">
        {fieldIcons[id]}
        <div className="relative min-w-0 flex-1">{input}</div>
        <span aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -bottom-px h-px origin-left scale-x-0 bg-gradient-to-r from-[#f2e3bb] via-[#d6bc8a] to-transparent transition-transform duration-500 ease-out group-focus-within:scale-x-100" />
      </div>
    </div>
  );
  const lineInputCls = "w-full border-0 bg-transparent px-0.5 py-2 text-base text-[#f3ecdc] caret-[#d6bc8a] outline-none placeholder:font-ziwei-serif placeholder:text-[15px] placeholder:tracking-[0.14em] placeholder:text-[#8f8a7d]";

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
        className="absolute right-0 top-1/2 -translate-y-1/2 px-1 py-1 text-xs tracking-widest text-[#8a8578] transition-colors hover:text-[#d6bc8a]">
        {showPw ? "隐藏" : "显示"}
      </button>
    </>
  ));

  return (
    <div className="relative min-h-screen text-[var(--text)]"
      style={{ background: "radial-gradient(ellipse 110% 90% at 72% 38%, #0b0e16 0%, #05070d 48%, #010204 100%)" }}>
      <SafeAreaTopScrim backgroundColor="#05070d" />
      <LoginBackdrop />
      {/* 卡片严格居中；星轨仪在右侧若隐若现，左侧星空留白 */}
      <main className="relative z-10 flex min-h-dvh-safe w-full flex-col items-center justify-center px-4 py-8 pb-safe sm:px-10">
        {/* 主体：毛玻璃金边卡——半透明让星尘透过、细金边、内侧高光 */}
        <div className="login-rise login-card-premium relative w-full max-w-[440px] rounded-[22px] px-6 pb-7 pt-8 sm:px-10">
          {/* 内框细金线 + 顶部光泽：双层发丝框是高级感的关键 */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-[7px] rounded-[16px] border border-[#d6bc8a]/12" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[#f2e3bb]/70 to-transparent" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[22px]"
            style={{ background: "radial-gradient(ellipse 90% 46% at 50% -6%, rgba(214,188,138,0.10) 0%, transparent 62%)" }} />
          <header className="relative text-center">
            {/* 星盘徽记：罗盘星芒 + 轨道环（效果图卡顶） */}
            <svg viewBox="0 0 120 76" aria-hidden="true" className="mx-auto h-12 w-[86px] text-[#d6bc8a]"
              fill="none" stroke="currentColor" strokeWidth="1.3">
              <ellipse cx="60" cy="52" rx="46" ry="15" opacity="0.75" />
              <ellipse cx="60" cy="52" rx="34" ry="10.5" opacity="0.55" />
              <path d="M60 4 L63.5 24 L82 30 L63.5 36 L60 56 L56.5 36 L38 30 L56.5 24 Z"
                fill="rgba(240,220,171,0.16)" strokeLinejoin="round" />
              <path d="M34 58 L60 40 L86 58 L60 70 Z" opacity="0.85" strokeLinejoin="round" />
              <circle cx="60" cy="30" r="3" fill="#f0dcab" stroke="none" />
              <circle cx="20" cy="38" r="1.8" fill="#f0dcab" stroke="none" />
              <circle cx="101" cy="30" r="1.5" fill="#f0dcab" stroke="none" />
            </svg>
            <h1 className="login-title-shine mt-2 bg-gradient-to-r from-[#9a7d4f] via-[#f2e3bb] to-[#9a7d4f] bg-clip-text font-ziwei-serif text-[42px] font-black leading-tight tracking-[0.22em] text-transparent [text-indent:0.22em]">
              观星阁
            </h1>
            <div aria-hidden="true" className="mx-auto mt-2 flex w-60 items-center gap-3">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#cbb27f]/55" />
              <span className="text-[12px] font-medium tracking-[0.55em] text-[#cbb27f] [text-indent:0.55em]">GUANXING</span>
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#cbb27f]/55" />
            </div>
            <p className="mt-3.5 font-ziwei-serif text-[14px] tracking-[0.3em] text-[#b8b2a4] [text-indent:0.3em]">
              — 紫微斗数 · AI 命理 —
            </p>
          </header>

          <form onSubmit={(e) => void submit(e)} className="relative mt-2">
            <div className="mt-4 flex justify-center gap-10" role="group" aria-label="登录或注册">
              {([["login", "登 录"], ["register", "注 册"]] as const).map(([t, label]) => (
                <button key={t} type="button" aria-pressed={tab === t}
                  onClick={() => { setTab(t); setError(""); }}
                  className={`relative pb-2 font-ziwei-serif text-[17px] transition-colors ${tab === t
                    ? "font-bold text-[#f3ecdc]" : "text-[#8a8578] hover:text-[#d8d2c2]"}`}>
                  {label}
                  <span aria-hidden="true"
                    className={`absolute inset-x-0 -bottom-px h-[2px] origin-center bg-gradient-to-r from-[#9a7d4f] via-[#e9d5a8] to-[#9a7d4f] transition-transform duration-300 ${tab === t ? "scale-x-100" : "scale-x-0"}`} />
                </button>
              ))}
            </div>

            {underlineField("auth-username", "用户名", (
              <input id="auth-username" type="text" value={username} {...FIELDS.authRegister.username}
                autoComplete="username" autoCapitalize="none"
                onChange={(e) => setUsername(e.target.value)} className={lineInputCls}
                placeholder="用户名" />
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

            <label className="mt-6 flex cursor-pointer items-center gap-2.5 text-[13px] text-[#a39d8f]">
              <input type="checkbox" checked={persist}
                onChange={(e) => setPersist(e.target.checked)}
                className="h-4 w-4 shrink-0 accent-[#c8ab76]" />
              保持登录 30 天
              <span className="text-[#767268]">（共用设备建议取消）</span>
            </label>

            {error && (
              <p role="alert"
                className="mt-4 rounded-lg border border-[#b06a5e]/40 bg-[#b06a5e]/10 px-3.5 py-2.5 text-center text-sm leading-5 text-[#e0aca2]">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy}
              className="login-btn-flow mt-7 w-full rounded-full py-3.5 font-ziwei-serif text-[17px] font-black tracking-[0.34em] text-[#171208] shadow-[inset_0_1px_0_rgba(255,248,225,0.55),inset_0_-1px_0_rgba(122,94,52,0.45),0_16px_38px_-14px_rgba(200,171,118,0.50)] transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60 [text-indent:0.34em]"
              style={{ background: "linear-gradient(100deg, #8f7346 0%, #c8ab76 32%, #e9d5a8 50%, #c8ab76 68%, #8f7346 100%)" }}>
              {busy ? (tab === "register" ? "创建中…" : "登录中…")
                : tab === "register" ? "注册入阁" : "登 录 →"}
            </button>
            {tab === "register" && (
              <p className="mt-3 text-center text-[12px] leading-5 text-[#8a8578]">
                注册后为普通用户；管理员可在「账号管理」里管理其他用户。
              </p>
            )}

            {guestTrialUsed ? (
              <p role="status"
                className="mt-5 rounded-lg border border-[#d6bc8a]/30 bg-[#d6bc8a]/[0.06] px-3.5 py-2.5 text-center text-[13px] leading-6 text-[#d8d2c2]">
                游客体验已用完（每位游客可排盘体验一次完整解读）。
                <br />
                注册或登录后可继续使用。
              </p>
            ) : (
              <div className="mt-6 text-center">
                <div aria-hidden="true" className="mx-auto mb-4 flex w-40 items-center gap-3">
                  <span className="h-px flex-1 bg-[#d6bc8a]/15" />
                  <span className="text-[11px] tracking-[0.3em] text-[#767268] [text-indent:0.3em]">或</span>
                  <span className="h-px flex-1 bg-[#d6bc8a]/15" />
                </div>
                <button type="button" disabled={busy} onClick={onGuest}
                  className="font-ziwei-serif text-[15px] tracking-[0.18em] text-[#b8b2a4] underline decoration-[#d6bc8a]/40 underline-offset-8 transition-colors hover:text-[#e9d5a8] disabled:opacity-60">
                  以游客身份体验 ›
                </button>
                <p className="mt-2.5 text-[12px] leading-5 text-[#8a8578]">
                  排盘 + 一次完整解读 · 数据不保存
                </p>
              </div>
            )}
            <p className="mt-6 text-center text-[11px] leading-4 text-[#6f6b61]">
              密码加密存储；出生信息默认不保存，主动点「保存命盘」才存入账号。
            </p>
          </form>
        </div>

        <div className="login-rise mt-7 w-full max-w-[440px] text-center" style={{ animationDelay: "0.18s" }}>
          <p className="font-ziwei-serif text-[15px] tracking-[0.42em] text-[#cbb27f] [text-indent:0.42em]">
            以星辰为引 · 以 AI 探命
          </p>
          <p aria-hidden="true" className="mt-2 text-[10px] tracking-[0.4em] text-[#767268] [text-indent:0.4em]">
            ZIWEI ASTROLOGY · POWERED BY AI
          </p>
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
                  city: c.city || undefined,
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
              <span className="shrink-0 rounded-full bg-[var(--gold)] px-3 py-1 text-[12px] font-bold text-[#131a2c]">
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
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] sm:rounded-2xl">
        <header className="flex shrink-0 items-center gap-3 border-b border-[var(--border)] px-4 py-3">
          <span aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--gold)] font-ziwei-serif text-base font-black text-[#131a2c]">
            {user.displayName.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-ziwei-serif text-base font-bold">
              {user.displayName}
              {user.role === "admin" && (
                <span className="ml-2 rounded-full bg-[var(--vermillion)] px-2 py-0.5 align-middle text-[11px] font-bold text-white">管理员</span>
              )}
            </p>
            <p className="truncate text-[12px] text-[var(--dim)]">
              用户名 {user.username} · 注册于 {fmtDate(user.createdAt)}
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
                ? "bg-[var(--gold)] font-bold text-[#131a2c]"
                : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 pb-safe">
          {notice && <p role="status" className="mb-3 rounded-lg border border-[#4d8a72] bg-[#4d8a72]/15 px-3 py-2 text-sm">{notice}</p>}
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
  const savePw = async () => {
    if (newPw.length < 8) { fail("新密码至少 8 位。"); return; }
    setBusy("pw");
    try {
      const r = await api.authChangePassword({
        token: getToken(), currentPassword: currentPw, newPassword: newPw,
      });
      if (r.ok) { setCurrentPw(""); setNewPw(""); flash("密码已修改，下次登录用新密码。"); }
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

      <div className="mt-4">
        <label htmlFor="profile-name" className="text-sm font-bold">显示昵称</label>
        <div className="flex gap-2">
          <input id="profile-name" type="text" value={displayName} {...FIELDS.authUpdateProfile.displayName}
            onChange={(e) => setDisplayName(e.target.value)} className={inputCls} />
          <button type="button" disabled={busy === "name"} onClick={() => void saveName()}
            className="mt-1 shrink-0 rounded-lg bg-[var(--gold)] px-4 text-sm font-bold text-[#131a2c] disabled:opacity-60">
            保存
          </button>
        </div>
        {nameError && <p role="alert" className="mt-1.5 text-sm text-[var(--vermillion)]">{nameError}</p>}
      </div>

      <div className="mt-5 border-t border-[var(--border)] pt-4">
        <p className="text-sm font-bold">修改密码</p>
        <label htmlFor="pw-current" className="mt-2 block text-[12px] text-[var(--dim)]">当前密码</label>
        <input id="pw-current" type="password" value={currentPw} {...FIELDS.authChangePassword.currentPassword}
          autoComplete="current-password"
          onChange={(e) => setCurrentPw(e.target.value)} className={inputCls} />
        <label htmlFor="pw-new" className="mt-2 block text-[12px] text-[var(--dim)]">新密码（至少 8 位）</label>
        <input id="pw-new" type="password" value={newPw} {...FIELDS.authChangePassword.newPassword}
          autoComplete="new-password"
          onChange={(e) => setNewPw(e.target.value)} className={inputCls} />
        <button type="button" disabled={busy === "pw" || !currentPw || !newPw}
          onClick={() => void savePw()} className={`${ghostBtn} mt-3`}>
          {busy === "pw" ? "修改中…" : "确认修改密码"}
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
          className="shrink-0 rounded-full border border-[var(--gold)]/70 px-3.5 py-1.5 text-sm font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[#131a2c]">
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
              注销后账号、命盘档案、账本、档案、日记与进度全部删除，<b>不可恢复</b>。输入密码确认：
            </p>
            <label htmlFor="delete-pw" className="mt-2 block text-[12px] text-[var(--dim)]">账号密码</label>
            <input id="delete-pw" type="password" value={deletePw} {...FIELDS.authDeleteAccount.password}
              autoComplete="current-password"
              onChange={(e) => setDeletePw(e.target.value)} className={inputCls} />
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={busy === "delete" || !deletePw}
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
        label: label.trim() || `${user.displayName}的命盘`,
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
              placeholder={`${user.displayName}的命盘`}
              onChange={(e) => setLabel(e.target.value)} className={inputCls} />
            <button type="button" disabled={busy === "save"} onClick={() => void saveCurrent()}
              className="mt-1 shrink-0 rounded-lg bg-[var(--gold)] px-4 text-sm font-bold text-[#131a2c] disabled:opacity-60">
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
                })}
                className="shrink-0 rounded-full bg-[var(--gold)] px-3 py-1.5 text-[12px] font-bold text-[#131a2c]">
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

  const reload = async () => {
    try {
      const r = await api.adminListUsers({ token: getToken() });
      if (r.ok) setUsers(r.users);
      else { setUsers([]); fail(r.error || "读取用户列表失败。"); }
    } catch { setUsers([]); fail("读取用户列表失败，请稍后重试。"); }
  };
  useEffect(() => { void reload(); }, []);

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
    !query.trim() || `${u.username}${u.displayName}`.includes(query.trim()));
  const activeCount = (users ?? []).filter((u) => u.status === "active").length;

  return (
    <div>
      <p className="text-sm leading-5 text-[var(--dim)]">
        共 {users?.length ?? 0} 位用户（正常 {activeCount} · 停用 {(users?.length ?? 0) - activeCount}）。
        每位用户的数据单独隔离；停用后对方不能登录且现有会话立即失效。
      </p>
      <label htmlFor="admin-search" className="mt-3 block text-[12px] font-bold text-[var(--dim)]">
        搜索用户
      </label>
      <input id="admin-search" type="text" value={query}
        placeholder="用户名或昵称"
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
            <li key={u.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] font-ziwei-serif text-sm font-black text-[var(--gold)]">
                  {u.displayName.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-ziwei-serif text-[15px] font-bold">
                    {u.displayName}
                    <span className="ml-1.5 text-[12px] font-normal text-[var(--dim)]">@{u.username}</span>
                    {u.id === me.id && <span className="ml-1.5 text-[12px] text-[var(--gold)]">（我）</span>}
                  </span>
                  <span className="block text-[12px] leading-5 text-[var(--dim)]">
                    注册 {fmtDate(u.createdAt)} · 最近登录 {fmtDate(u.lastLoginAt)} · 命盘档案 {u.chartCount} 张
                    {u.dataKinds.length > 0 && (
                      <> · 已存{u.dataKinds.map((k) => DATA_KIND_LABELS[k] ?? k).join("、")}</>
                    )}
                  </span>
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${u.role === "admin"
                  ? "bg-[var(--vermillion)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}>
                  {u.role === "admin" ? "管理员" : "普通用户"}
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${u.status === "active"
                  ? "bg-[#4d8a72] text-white" : "bg-[var(--surface-2)] text-[var(--vermillion)]"}`}>
                  {u.status === "active" ? "正常" : "已停用"}
                </span>
              </div>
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
