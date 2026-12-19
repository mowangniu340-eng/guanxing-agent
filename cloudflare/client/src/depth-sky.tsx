// 内部纵深星空背景（①）：四层视差——星云层 → 星座层 → 中景星层 →
// 近景粒子层，鼠标移动与页面滚动时各层以不同幅度错动，整页有深度。
// 星辰形态随主题延续登录页：墨金北斗+二十八宿环 / 朱砂南斗+朱砂星点
// 上涌 / 青冥弯月+银河星带 / 暖米日光+花瓣。登录页不用本组件（不动）。
// Canvas 单层绘制四层（性能：星数按屏宽、DPR≤1.5、页面隐藏暂停）；
// animOn 关时只画静态一帧、无视差。命宫主星亮星保留呼吸十字光芒。
// ⑥主题切换变形：画布常驻不重挂，切换时色板逐帧插值（金→朱砂→
// 青冥→暖米平滑流动），旧星座形态放大淡出、新形态收拢淡入，
// 粒子位置连续不重置——整幅星空像重组而非硬切。
import { useEffect, useRef } from "react";
import { themeDef, useTheme, type ThemeId } from "./theme";

type Palette = ReturnType<typeof themeDef>["canvas"];

function lerpRgb(a: string, b: string, k: number): string {
  const pa = a.split(",").map(Number);
  const pb = b.split(",").map(Number);
  return pa.map((v, i) => Math.round(v + ((pb[i] ?? v) - v) * k)).join(",");
}

function lerpPalette(a: Palette, b: Palette, k: number): Palette {
  if (k <= 0) return a;
  if (k >= 1) return b;
  return {
    accent: lerpRgb(a.accent, b.accent, k),
    neutral: lerpRgb(a.neutral, b.neutral, k),
    core: lerpRgb(a.core, b.core, k),
    nebula: [
      lerpRgb(a.nebula[0], b.nebula[0], k),
      lerpRgb(a.nebula[1], b.nebula[1], k),
      lerpRgb(a.nebula[2], b.nebula[2], k),
    ],
    bright: b.bright,
    alpha: a.alpha + (b.alpha - a.alpha) * k,
  };
}

/* 北斗七星（斗魁四星+斗柄三星），归一化坐标，置于左上天区 */
const BEIDOU: [number, number][] = [
  [0.10, 0.16], [0.16, 0.13], [0.21, 0.16], [0.20, 0.22],
  [0.27, 0.24], [0.34, 0.21], [0.41, 0.16],
];
/* 南斗六星，置于左下天区（南斗注生） */
const NANDOU: [number, number][] = [
  [0.08, 0.78], [0.14, 0.74], [0.19, 0.77], [0.18, 0.83],
  [0.25, 0.85], [0.32, 0.82],
];
/* 仙后座 W 形，右上天区陪衬 */
const CASSIOPEIA: [number, number][] = [
  [0.74, 0.10], [0.79, 0.15], [0.84, 0.11], [0.89, 0.16], [0.94, 0.12],
];

interface P { x: number; y: number; r: number; vx: number; vy: number; tw: number; ph: number }

export function DepthSky({ animOn, soulStar }: { animOn: boolean; soulStar?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [theme] = useTheme();
  // 当前主题与变形进度放 ref：主绘制 effect 不随主题重跑，粒子连续
  const themeRef = useRef<ThemeId>(theme);
  const morphRef = useRef<{ from: ThemeId; to: ThemeId; start: number } | null>(null);
  const drawRef = useRef<((t: number) => void) | null>(null);

  useEffect(() => {
    if (themeRef.current === theme) return;
    const from = themeRef.current;
    themeRef.current = theme;
    if (animOn) {
      morphRef.current = { from, to: theme, start: performance.now() };
    } else {
      morphRef.current = null;
      drawRef.current?.(0);
    }
  }, [theme, animOn]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let w = 0, h = 0;
    let mid: P[] = [];   // 中景星层
    let near: P[] = [];  // 近景粒子层（大而柔，视差幅度最大）
    let band: P[] = [];  // 青冥银河星带
    // 视差：指针目标值与当前值（lerp 平滑），滚动量
    let tx = 0, ty = 0, px = 0, py = 0, scrollY = 0;
    // 流星（深色主题偶划）
    let meteor: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
    let nextMeteor = 5000 + Math.random() * 6000;

    let hash = 7;
    for (const ch of soulStar ?? "紫微") hash = (hash * 31 + ch.charCodeAt(0)) % 997;
    const soulPos = { x: 0.18 + (hash % 60) / 100, y: 0.1 + (hash % 23) / 100 };

    const seed = (i: number, salt: number): P => ({
      x: (((i * 137.5 + salt * 61.7) % 100) / 100),
      y: (((i * 89.3 + salt * 37.1 + 17) % 100) / 100),
      r: 0.5 + ((i * 7 + salt) % 10) / 8,
      vx: (((i * 13 + salt) % 10) - 5) * 0.000012,
      vy: (((i * 11 + salt) % 10) - 5) * 0.000009,
      tw: 0.4 + ((i * 3 + salt) % 10) / 14,
      ph: (i * 0.7 + salt) % (Math.PI * 2),
    });
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const small = w < 640;
      mid = Array.from({ length: small ? 90 : 170 }, (_, i) => seed(i, 3));
      near = Array.from({ length: small ? 26 : 46 }, (_, i) => {
        const p = seed(i, 11);
        p.r = 0.85 + ((i * 7) % 10) / 7; // 近景粒子：小而克制，不抢内容
        return p;
      });
      // 银河星带：沿对角线高斯散布
      band = Array.from({ length: small ? 130 : 240 }, (_, i) => {
        const t = ((i * 53.7) % 100) / 100;
        const spread = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.09;
        return {
          x: 0.08 + t * 0.86, y: 0.86 - t * 0.72 + spread,
          r: 0.4 + ((i * 7) % 10) / 9, vx: 0, vy: 0,
          tw: 0.3 + ((i * 3) % 10) / 16, ph: (i * 0.9) % (Math.PI * 2),
        };
      });
    };

    const wrap = (v: number, m: number) => ((v % m) + m) % m;

    /* ---- 第一层：星云（大团柔光缓涌，视差最小） ---- */
    const drawNebula = (t: number, ox: number, oy: number, pal: Palette, shape: ThemeId) => {
      const blobs: [number, number, number, number][] = [
        [0.82, 0.08, 0.52, 0], [0.10, 0.30, 0.44, 1], [0.55, 0.92, 0.58, 2],
        [0.28, 0.68, 0.36, 0], [0.94, 0.62, 0.40, 1],
      ];
      blobs.forEach(([bx, by, br, ci], i) => {
        const breathe = animOn ? 1 + 0.07 * Math.sin(t / 5200 + i * 1.7) : 1;
        const drift = animOn ? Math.sin(t / 16000 + i * 2.3) * 14 : 0;
        const cx = bx * w + ox + drift, cy = by * h + oy;
        const R = br * Math.max(w, h) * breathe;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
        const base = shape === "rice" ? 0.15 : 0.12;
        g.addColorStop(0, `rgba(${pal.nebula[ci]},${base * pal.alpha + (shape === "rice" ? 0.03 : 0)})`);
        g.addColorStop(0.55, `rgba(${pal.nebula[ci]},${base * 0.42 * pal.alpha})`);
        g.addColorStop(1, `rgba(${pal.nebula[ci]},0)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      });
    };

    /* ---- 第二层：星座形态（随主题） ---- */
    const drawConstellation = (pts: [number, number][], ox: number, oy: number, t: number, pal: Palette, label?: string) => {
      const xy = pts.map(([x, y]) => [x * w + ox, y * h + oy] as const);
      ctx.strokeStyle = `rgba(${pal.accent},${0.19 * pal.alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      xy.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
      xy.forEach(([x, y], i) => {
        const pulse = animOn ? 0.75 + 0.25 * Math.sin(t / 1100 + i * 1.3) : 0.9;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 9 * pulse);
        g.addColorStop(0, `rgba(${pal.accent},${0.5 * pulse * pal.alpha})`);
        g.addColorStop(1, `rgba(${pal.accent},0)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, 9 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${pal.core},${0.92 * pal.alpha})`; ctx.fill();
      });
      if (label && xy[0]) {
        ctx.font = "11px 'Noto Serif SC','Songti SC',serif";
        ctx.fillStyle = `rgba(${pal.accent},${0.55 * pal.alpha})`;
        ctx.fillText(label, xy[0][0] - 4, xy[0][1] - 14);
      }
    };
    const drawSkyShape = (t: number, ox: number, oy: number, shape: ThemeId, pal: Palette) => {
      if (shape === "ink") {
        drawConstellation(BEIDOU, ox, oy, t, pal);
        drawConstellation(CASSIOPEIA, ox, oy, t, pal);
        // 二十八宿环：右下大圆环 28 点缓转
        const cx = w * 0.88 + ox, cy = h * 0.86 + oy, R = Math.min(w, h) * 0.30;
        const rot = animOn ? t / 90000 : 0;
        ctx.strokeStyle = `rgba(${pal.accent},${0.16 * pal.alpha})`;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, R * 0.72, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 28; i++) {
          const a = rot + (i / 28) * Math.PI * 2;
          const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
          ctx.beginPath(); ctx.arc(x, y, i % 7 === 0 ? 2.2 : 1.3, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${pal.accent},${(i % 7 === 0 ? 0.75 : 0.45) * pal.alpha})`;
          ctx.fill();
        }
      } else if (shape === "cinnabar") {
        drawConstellation(NANDOU, ox, oy, t, pal);
        drawConstellation(CASSIOPEIA, ox, oy, t, pal);
      } else if (shape === "qingming") {
        // 弯月（右上）+ 银河星带
        const moonX = w * 0.90 + ox, moonY = h * 0.11 + oy, R = 17;
        const hg = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, R * 3.8);
        hg.addColorStop(0, "rgba(220,238,240,0.22)");
        hg.addColorStop(1, "rgba(220,238,240,0)");
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(moonX, moonY, R * 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(238,247,242,0.92)";
        ctx.beginPath();
        ctx.arc(moonX, moonY, R, -Math.PI * 0.31, Math.PI * 0.31, true);
        ctx.bezierCurveTo(moonX - R * 0.55, moonY + R * 0.55,
          moonX - R * 0.55, moonY - R * 0.55, moonX + R * 0.56, moonY - R * 0.83);
        ctx.closePath(); ctx.fill();
        for (const s of band) {
          const a = 0.25 + 0.6 * Math.abs(Math.sin(t / 1500 * s.tw + s.ph));
          ctx.beginPath();
          ctx.arc(s.x * w + ox, s.y * h + oy, s.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${pal.neutral},${(animOn ? a : 0.5) * 0.8})`;
          ctx.fill();
        }
      } else {
        // 暖米：左上角日光辉晕 + 缓转光芒（收在角落，别压住页签与标题）
        const sx = w * 0.06 + ox, sy = h * 0.05 + oy;
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.min(w, h) * 0.36);
        g.addColorStop(0, "rgba(246,205,130,0.26)");
        g.addColorStop(0.4, "rgba(240,200,140,0.10)");
        g.addColorStop(1, "rgba(240,200,140,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, Math.min(w, h) * 0.36, 0, Math.PI * 2); ctx.fill();
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(animOn ? t / 60000 : 0);
        ctx.strokeStyle = "rgba(201,154,82,0.10)";
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 20, Math.sin(a) * 20);
          ctx.lineTo(Math.cos(a) * 50, Math.sin(a) * 50);
          ctx.stroke();
        }
        ctx.restore();
        ctx.beginPath(); ctx.arc(sx, sy, 15, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(250,222,168,0.55)"; ctx.fill();
      }
    };

    /* ---- 第三/四层：中景星与近景粒子 ---- */
    const drawParticles = (list: P[], t: number, ox: number, oy: number, nearLayer: boolean, pal: Palette, shape: ThemeId) => {
      for (const s of list) {
        if (animOn) {
          if (shape === "rice" && nearLayer) {
            s.y += 0.00045 + s.r * 0.00012;               // 花瓣飘落
            s.x += Math.sin(t / 1400 + s.ph) * 0.0006;
          } else if (shape === "cinnabar" && nearLayer) {
            s.y -= 0.00035 + s.r * 0.0001;                // 朱砂星点上涌
            s.x += Math.sin(t / 1700 + s.ph) * 0.00035;
          } else {
            s.x += s.vx; s.y += s.vy;
          }
          s.x = wrap(s.x, 1); s.y = wrap(s.y, 1);
        }
        const x = wrap(s.x * w + ox, w + 24) - 12;
        const y = wrap(s.y * h + oy, h + 24) - 12;
        const tw = 0.35 + 0.55 * Math.abs(Math.sin(t / 1600 * s.tw + s.ph));
        const alpha = (animOn ? tw : 0.45) * pal.alpha * (nearLayer ? 0.5 : 0.52);
        if (shape === "rice" && nearLayer) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(s.ph + (animOn ? t / 2600 : 0));
          ctx.beginPath();
          ctx.ellipse(0, 0, s.r * 2.4, s.r * 1.4, 0, 0, Math.PI * 2);
          ctx.fillStyle = s.ph > Math.PI
            ? `rgba(226,150,140,${alpha * 0.8})` : `rgba(238,178,150,${alpha * 0.8})`;
          ctx.fill();
          ctx.restore();
        } else if (nearLayer) {
          // 近景：柔光晕 + 亮核，营造景深
          const g = ctx.createRadialGradient(x, y, 0, x, y, s.r * 3);
          const rgb = shape === "cinnabar" && s.ph > Math.PI ? "217,105,78" : pal.accent;
          g.addColorStop(0, `rgba(${rgb},${alpha * 0.55})`);
          g.addColorStop(1, `rgba(${rgb},0)`);
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(x, y, s.r * 3, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x, y, s.r * 0.62, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${pal.core},${alpha})`; ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(x, y, s.r, 0, Math.PI * 2);
          ctx.fillStyle = shape === "cinnabar"
            ? `rgba(${s.ph > Math.PI ? "217,105,78" : pal.neutral},${alpha})`
            : `rgba(${pal.neutral},${alpha})`;
          ctx.fill();
        }
      }
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      // 视差平滑跟随；各层幅度递增（星云 6 → 星座 13 → 中景 22 → 近景 38）
      px += (tx - px) * 0.045; py += (ty - py) * 0.045;
      const so = animOn ? scrollY : 0;
      /* ⑥变形进度：1.05s 缓动，色板插值 + 星座形态交叉 */
      const morph = morphRef.current;
      let k = 1;
      if (morph && animOn) {
        const raw = Math.min(1, (performance.now() - morph.start) / 1050);
        k = 1 - Math.pow(1 - raw, 3);
        if (raw >= 1) morphRef.current = null;
      }
      const cur = themeRef.current;
      const pal = morph && k < 1
        ? lerpPalette(themeDef(morph.from).canvas, themeDef(morph.to).canvas, k)
        : themeDef(cur).canvas;
      const shape: ThemeId = morph && k < 0.5 ? morph.from : cur;
      drawNebula(t, px * 6, py * 4 - (so * 0.012) % 40, pal, shape);
      if (morph && k < 1) {
        /* 旧形态放大淡出、新形态收拢淡入，像星辰重组 */
        const layers: [ThemeId, number, number][] = [
          [morph.from, 1 - k, 1 + k * 0.035],
          [morph.to, k, 0.965 + k * 0.035],
        ];
        for (const [sh, alpha, scale] of layers) {
          if (alpha <= 0.01) continue;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(w / 2, h / 2);
          ctx.scale(scale, scale);
          ctx.translate(-w / 2, -h / 2);
          drawSkyShape(t, px * 13, py * 9, sh, themeDef(sh).canvas);
          ctx.restore();
        }
      } else {
        drawSkyShape(t, px * 13, py * 9, cur, pal);
      }
      drawParticles(mid, t, px * 22, py * 15 - so * 0.03, false, pal, shape);
      drawParticles(near, t, px * 38, py * 26 - so * 0.055, true, pal, shape);
      // 流星偶划（深色主题）
      if (animOn && shape !== "rice") {
        if (!meteor && t > nextMeteor) {
          meteor = {
            x: w * (0.25 + Math.random() * 0.6), y: h * Math.random() * 0.3,
            vx: -(5 + Math.random() * 4), vy: 3 + Math.random() * 2, life: 1,
          };
        }
        if (meteor) {
          meteor.x += meteor.vx; meteor.y += meteor.vy; meteor.life -= 0.016;
          const tail = 90;
          const len = Math.hypot(meteor.vx, meteor.vy) || 1;
          const gx = meteor.x - (meteor.vx / len) * tail;
          const gy = meteor.y - (meteor.vy / len) * tail;
          const g = ctx.createLinearGradient(meteor.x, meteor.y, gx, gy);
          g.addColorStop(0, `rgba(${pal.core},${0.85 * meteor.life})`);
          g.addColorStop(1, `rgba(${pal.accent},0)`);
          ctx.strokeStyle = g; ctx.lineWidth = 1.8; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(meteor.x, meteor.y); ctx.lineTo(gx, gy); ctx.stroke();
          if (meteor.life <= 0) { meteor = null; nextMeteor = t + 7000 + Math.random() * 8000; }
        }
      }
      // 命宫主星亮星：呼吸 + 十字光芒（近景层视差）
      if (soulStar) {
        const sx = soulPos.x * w + px * 38, sy = soulPos.y * h + py * 26;
        const pulse = animOn ? 0.65 + 0.35 * Math.sin(t / 900) : 0.85;
        const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, 28 * pulse);
        grad.addColorStop(0, `rgba(${pal.accent},${0.64 * pulse * pal.alpha})`);
        grad.addColorStop(1, `rgba(${pal.accent},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(sx, sy, 28 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = pal.bright; ctx.fill();
        ctx.strokeStyle = `rgba(${pal.accent},${0.7 * pulse * pal.alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx - 12 * pulse, sy); ctx.lineTo(sx + 12 * pulse, sy);
        ctx.moveTo(sx, sy - 12 * pulse); ctx.lineTo(sx, sy + 12 * pulse);
        ctx.stroke();
      }
    };

    drawRef.current = draw;
    resize();
    const onResize = () => { resize(); if (!animOn) draw(0); };
    const onPointer = (e: PointerEvent) => {
      tx = (e.clientX / Math.max(w, 1)) * 2 - 1;
      ty = (e.clientY / Math.max(h, 1)) * 2 - 1;
    };
    const onScroll = () => { scrollY = window.scrollY || 0; };
    window.addEventListener("resize", onResize);
    if (animOn) {
      window.addEventListener("pointermove", onPointer, { passive: true });
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
      const loop = (t: number) => { if (!document.hidden) draw(t); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
    } else {
      draw(0);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [animOn, soulStar]);

  return (
    <>
      <canvas ref={canvasRef} aria-hidden="true"
        className="depth-sky-in pointer-events-none fixed inset-0 z-0 h-full w-full" />
      <div aria-hidden="true" className="depth-vignette pointer-events-none fixed inset-0 z-0" />
    </>
  );
}
