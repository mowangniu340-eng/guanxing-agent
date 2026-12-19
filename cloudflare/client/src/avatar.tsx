// 头像系统：命理师专属头像 + 用户可自定义头像。
//
// - 命理师（Agent）头像：观星阁产品 Logo（logo.tsx，DF 融合图星轨徽记），
//   对话、思考中、问老师抽屉统一使用。
// - 用户头像自己定义，三种方式任选：
//   ① 上传自己的照片（自动居中裁剪为圆形、压缩后存账号）；
//   ② 选一枚主星图腾（紫微/天机/太阳/太阴/天府/贪狼/七杀/破军）；
//   ③ 字头像：自定 1–2 个字 + 配色。
//   选择存进账号的 userData（kind=avatar），换设备登录自动带回；
//   没定义过时用昵称首字 + 按名字派生的配色。
import { useEffect, useRef, useState } from "react";
import { GuanxingLogo } from "./logo";
import { readData, writeData } from "./storage";

export type AvatarSpec =
  | { kind: "upload"; dataUrl: string }
  | { kind: "preset"; id: string }
  | { kind: "glyph"; text: string; palette: string };

const AVATAR_EVENT = "guanxing-avatar-changed";

export function parseAvatarSpec(raw: string | null | undefined): AvatarSpec | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<AvatarSpec> & Record<string, unknown>;
    if (v.kind === "upload" && typeof v.dataUrl === "string"
      && /^data:image\/(jpeg|png|webp);base64,/.test(v.dataUrl)) {
      return { kind: "upload", dataUrl: v.dataUrl };
    }
    if (v.kind === "preset" && typeof v.id === "string"
      && PRESETS.some((p) => p.id === v.id)) {
      return { kind: "preset", id: v.id };
    }
    if (v.kind === "glyph" && typeof v.text === "string" && v.text.trim()
      && typeof v.palette === "string"
      && GLYPH_PALETTES.some((p) => p.id === v.palette)) {
      return { kind: "glyph", text: [...v.text.trim()].slice(0, 2).join(""), palette: v.palette };
    }
  } catch { /* 坏数据按未定义处理 */ }
  return null;
}

export function readMyAvatar(): AvatarSpec | null {
  return parseAvatarSpec(readData("avatar"));
}

/** 保存（或清除）我的头像：写本地缓存 + 同步账号，并通知界面即时刷新。 */
export function setMyAvatar(spec: AvatarSpec | null): void {
  writeData("avatar", spec ? JSON.stringify(spec) : "");
  try { window.dispatchEvent(new Event(AVATAR_EVENT)); } catch { /* 忽略 */ }
}

export function useMyAvatar(): AvatarSpec | null {
  const [spec, setSpec] = useState<AvatarSpec | null>(() => readMyAvatar());
  useEffect(() => {
    const refresh = () => setSpec(readMyAvatar());
    refresh();
    window.addEventListener(AVATAR_EVENT, refresh);
    return () => window.removeEventListener(AVATAR_EVENT, refresh);
  }, []);
  return spec;
}

/* ---------- 命理师头像 ---------- */

export function AgentAvatar({ size = 36 }: { size?: number }) {
  return <GuanxingLogo size={size} />;
}

/* ---------- 主星图腾预设 ---------- */

interface Preset {
  id: string; name: string; sub: string;
  bg: [string, string]; accent: string; soft: string;
  motif: "stars" | "sun" | "moon";
  points?: [number, number][];
}

export const PRESETS: Preset[] = [
  { id: "ziwei", name: "紫微", sub: "帝星", bg: ["#2b1b4d", "#120a26"], accent: "#e8c877", soft: "#b79ced", motif: "stars",
    points: [[22, 62], [34, 40], [50, 30], [66, 40], [78, 62], [50, 52]] },
  { id: "tianji", name: "天机", sub: "智星", bg: ["#0d3040", "#061820"], accent: "#7fd4c1", soft: "#a8e6d8", motif: "stars",
    points: [[20, 70], [38, 52], [30, 34], [52, 44], [66, 26], [80, 40]] },
  { id: "taiyang", name: "太阳", sub: "光明星", bg: ["#4d2408", "#200f04"], accent: "#ffb84d", soft: "#ffd9a0", motif: "sun" },
  { id: "taiyin", name: "太阴", sub: "月亮", bg: ["#16283f", "#080f1a"], accent: "#d9e6f5", soft: "#9db8d9", motif: "moon" },
  { id: "tianfu", name: "天府", sub: "库星", bg: ["#0e3524", "#051a10"], accent: "#8fd9a8", soft: "#c2ecd2", motif: "stars",
    points: [[30, 30], [70, 30], [70, 70], [30, 70], [50, 50]] },
  { id: "tanlang", name: "贪狼", sub: "桃花星", bg: ["#43122e", "#1d0714"], accent: "#f2a0c4", soft: "#f8c9dd", motif: "stars",
    points: [[24, 76], [38, 58], [46, 66], [58, 44], [72, 30], [80, 48]] },
  { id: "qisha", name: "七杀", sub: "将星", bg: ["#3d0f0f", "#180505"], accent: "#f0856a", soft: "#f5b8a6", motif: "stars",
    points: [[22, 28], [42, 52], [50, 72], [58, 52], [78, 28]] },
  { id: "pojun", name: "破军", sub: "耗星", bg: ["#2e2a24", "#12100c"], accent: "#d9a05b", soft: "#e8cba0", motif: "stars",
    points: [[26, 34], [44, 26], [52, 48], [38, 66], [64, 62], [76, 42]] },
];

/* ---------- 字头像配色 ---------- */

export const GLYPH_PALETTES = [
  { id: "inkgold", name: "墨金", bg: ["#241a0c", "#120c05"] as [string, string], fg: "#e8c877" },
  { id: "cinnabar", name: "朱砂", bg: ["#b84a3c", "#7e2a1e"] as [string, string], fg: "#fdf3e3" },
  { id: "qingming", name: "青冥", bg: ["#173a3f", "#0a1e22"] as [string, string], fg: "#bfe3da" },
  { id: "ziwei", name: "紫微", bg: ["#3a2566", "#1a0f33"] as [string, string], fg: "#e3d5ff" },
  { id: "jade", name: "玉绿", bg: ["#14532d", "#07270f"] as [string, string], fg: "#c9f2d8" },
  { id: "rice", name: "暖米", bg: ["#f3e5c8", "#e0c896"] as [string, string], fg: "#7a5410" },
];

/** 没定义头像时，按昵称派生一枚稳定的字头像配色。 */
function derivedPalette(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return GLYPH_PALETTES[h % GLYPH_PALETTES.length] ?? GLYPH_PALETTES[0]!;
}

function Sparkle({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) {
  const d = `M ${x} ${y - r} Q ${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q ${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q ${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q ${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r} Z`;
  return <path d={d} fill={fill} />;
}

function PresetArt({ preset, uid }: { preset: Preset; uid: string }) {
  const gid = `av-${preset.id}-${uid}`;
  const pts = preset.points ?? [];
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id={gid} cx="38%" cy="30%" r="85%">
          <stop offset="0%" stopColor={preset.bg[0]} />
          <stop offset="100%" stopColor={preset.bg[1]} />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${gid})`} />
      <circle cx="50" cy="50" r="40" fill="none" stroke={preset.accent} strokeOpacity="0.35" strokeWidth="0.8" strokeDasharray="2 3" />
      {/* 背景碎星 */}
      {[[16, 20], [84, 16], [88, 78], [12, 84], [70, 88], [26, 12]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 ? 1 : 1.5} fill={preset.soft} opacity="0.55" />
      ))}
      {preset.motif === "stars" && (
        <>
          <polyline points={pts.map(([x, y]) => `${x},${y}`).join(" ")} fill="none"
            stroke={preset.accent} strokeOpacity="0.75" strokeWidth="1.1" strokeLinejoin="round" />
          {pts.map(([x, y], i) => i === Math.floor(pts.length / 2)
            ? <Sparkle key={i} x={x} y={y} r={7} fill={preset.accent} />
            : <circle key={i} cx={x} cy={y} r="2.6" fill={preset.soft} />)}
        </>
      )}
      {preset.motif === "sun" && (
        <>
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i * Math.PI) / 6;
            const long = i % 2 === 0;
            return (
              <line key={i}
                x1={50 + Math.cos(a) * 17} y1={50 + Math.sin(a) * 17}
                x2={50 + Math.cos(a) * (long ? 30 : 24)} y2={50 + Math.sin(a) * (long ? 30 : 24)}
                stroke={preset.accent} strokeWidth={long ? 2.4 : 1.5} strokeLinecap="round" opacity="0.9" />
            );
          })}
          <circle cx="50" cy="50" r="14" fill={preset.accent} />
          <circle cx="50" cy="50" r="14" fill="none" stroke={preset.soft} strokeWidth="1" strokeOpacity="0.7" />
          <circle cx="45" cy="45" r="4.5" fill={preset.soft} opacity="0.85" />
        </>
      )}
      {preset.motif === "moon" && (
        <>
          <path d="M 66 22 A 32 32 0 1 0 66 78 A 25 25 0 1 1 66 22 Z" fill={preset.accent} />
          <Sparkle x={72} y={34} r={6} fill={preset.soft} />
          <Sparkle x={80} y={58} r={4} fill={preset.soft} />
          <circle cx="66" cy="72" r="2" fill={preset.soft} />
        </>
      )}
    </svg>
  );
}

/* ---------- 用户头像渲染 ---------- */

let uidCounter = 0;

/** 纯渲染：spec 为空时用昵称首字字头像。 */
export function AvatarView({ name, spec, size = 36 }: {
  name: string; spec: AvatarSpec | null; size?: number;
}) {
  const [uid] = useState(() => `${++uidCounter}`);
  const ring = "0 0 0 1.5px color-mix(in srgb, var(--gold) 65%, transparent), 0 4px 14px -4px rgba(0,0,0,0.5)";
  if (spec?.kind === "upload") {
    return (
      <img src={spec.dataUrl} alt="" aria-hidden="true" draggable={false}
        className="shrink-0 select-none rounded-full object-cover"
        style={{ width: size, height: size, boxShadow: ring }} />
    );
  }
  if (spec?.kind === "preset") {
    const preset = PRESETS.find((p) => p.id === spec.id) ?? PRESETS[0]!;
    return (
      <span aria-hidden="true" className="block shrink-0 overflow-hidden rounded-full"
        style={{ width: size, height: size, boxShadow: ring }}>
        <PresetArt preset={preset} uid={uid} />
      </span>
    );
  }
  const palette = spec?.kind === "glyph"
    ? GLYPH_PALETTES.find((p) => p.id === spec.palette) ?? GLYPH_PALETTES[0]!
    : derivedPalette(name || "客");
  const text = spec?.kind === "glyph" ? spec.text : [...(name || "客")][0] ?? "客";
  const chars = [...text].length;
  return (
    <span aria-hidden="true"
      className="flex shrink-0 select-none items-center justify-center rounded-full font-ziwei-serif font-black"
      style={{
        width: size, height: size, boxShadow: ring, color: palette.fg,
        background: `radial-gradient(circle at 35% 28%, ${palette.bg[0]}, ${palette.bg[1]} 82%)`,
        fontSize: Math.round(size * (chars > 1 ? 0.36 : 0.46)),
        letterSpacing: chars > 1 ? "0.04em" : undefined,
      }}>
      {text}
    </span>
  );
}

/** 当前登录用户自己的头像（随定义即时刷新）。 */
export function MyAvatar({ name, size = 36 }: { name: string; size?: number }) {
  const spec = useMyAvatar();
  return <AvatarView name={name} spec={spec} size={size} />;
}

/* ---------- 头像自定义面板（账号管理内） ---------- */

async function fileToAvatarDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("图片读不出来，换一张试试。"));
      el.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error("图片读不出来，换一张试试。");
    for (const [px, quality] of [[256, 0.85], [192, 0.8], [160, 0.72]] as const) {
      const canvas = document.createElement("canvas");
      canvas.width = px; canvas.height = px;
      const ctx2d = canvas.getContext("2d");
      if (!ctx2d) throw new Error("这台设备处理不了图片，换主星图腾或字头像吧。");
      ctx2d.drawImage(img,
        (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side,
        0, 0, px, px);
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      if (dataUrl.length <= 180_000) return dataUrl;
    }
    throw new Error("图片太复杂压缩不下来，换一张简单点的试试。");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function AvatarPicker({ name, flash, fail }: {
  name: string; flash: (m: string) => void; fail: (m: string) => void;
}) {
  const spec = useMyAvatar();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [glyphText, setGlyphText] = useState(
    spec?.kind === "glyph" ? spec.text : [...(name || "")].slice(0, 1).join(""));
  const [glyphPalette, setGlyphPalette] = useState(
    spec?.kind === "glyph" ? spec.palette : GLYPH_PALETTES[0]!.id);

  const apply = (next: AvatarSpec | null, msg: string) => {
    setMyAvatar(next);
    flash(msg);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { fail("请选择一张图片文件。"); return; }
    setBusy(true);
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      apply({ kind: "upload", dataUrl }, "头像已换成你的照片，保存到账号里了。");
    } catch (e) {
      fail(e instanceof Error ? e.message : "头像上传失败，请重试。");
    } finally { setBusy(false); }
  };

  const glyphPreview: AvatarSpec = {
    kind: "glyph",
    text: [...glyphText.trim()].slice(0, 2).join("") || [...(name || "客")][0] || "客",
    palette: glyphPalette,
  };

  return (
    <div className="mt-4">
      <p className="text-sm font-bold">我的头像</p>
      <div className="mt-2 flex items-center gap-3.5">
        <AvatarView name={name} spec={spec} size={56} />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] leading-5 text-[var(--dim)]">
            {spec?.kind === "upload" ? "当前：你上传的照片"
              : spec?.kind === "preset" ? `当前：${PRESETS.find((p) => p.id === spec.id)?.name ?? ""}图腾`
              : spec?.kind === "glyph" ? "当前：自定义字头像"
              : "当前：昵称首字（还没定义过）"}
            ，会显示在顶栏、对话与账号里，换设备登录自动带回。
          </p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <button type="button" disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="rounded-full border border-[var(--gold)]/70 px-3.5 py-1.5 text-sm font-bold text-[var(--gold)] hover:bg-[var(--gold)] hover:text-[var(--on-accent)] disabled:opacity-60">
              {busy ? "处理图片中…" : "上传我的照片"}
            </button>
            {spec && (
              <button type="button"
                onClick={() => apply(null, "已恢复为昵称首字头像。")}
                className="rounded-full border border-[var(--border)] px-3.5 py-1.5 text-sm text-[var(--dim)] hover:border-[var(--gold)] hover:text-[var(--gold)]">
                恢复默认
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden"
            aria-label="选择头像图片"
            onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
          <p className="mt-1 text-[11px] text-[var(--dim)]">照片会自动居中裁剪为圆形。</p>
        </div>
      </div>

      <p className="mt-4 text-[12px] font-bold text-[var(--dim)]">或选一枚主星图腾</p>
      <div className="mt-2 grid grid-cols-4 gap-2" role="group" aria-label="主星图腾头像">
        {PRESETS.map((p) => {
          const active = spec?.kind === "preset" && spec.id === p.id;
          return (
            <button key={p.id} type="button" aria-pressed={active}
              aria-label={`用${p.name}图腾作头像（${p.sub}）`}
              onClick={() => apply({ kind: "preset", id: p.id }, `头像已换成${p.name}图腾。`)}
              className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-2.5 transition ${
                active
                  ? "border-[var(--gold)] bg-[var(--gold)]/10"
                  : "border-[var(--border)] hover:border-[var(--gold)]/60"}`}>
              <AvatarView name={name} spec={{ kind: "preset", id: p.id }} size={40} />
              <span className="text-[12px] font-bold leading-none">{p.name}</span>
              <span className="text-[10px] leading-none text-[var(--dim)]">{p.sub}</span>
            </button>
          );
        })}
      </div>

      <p className="mt-4 text-[12px] font-bold text-[var(--dim)]">或自己写一个字头像</p>
      <div className="mt-2 flex items-center gap-3">
        <AvatarView name={name} spec={glyphPreview} size={44} />
        <div className="min-w-0 flex-1">
          <label htmlFor="avatar-glyph" className="sr-only">字头像文字（1 到 2 个字）</label>
          <input id="avatar-glyph" type="text" value={glyphText} maxLength={2}
            placeholder="1–2 个字"
            onChange={(e) => setGlyphText([...e.target.value].slice(0, 2).join(""))}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--text)] outline-none focus:border-[var(--gold)]" />
          <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="字头像配色">
            {GLYPH_PALETTES.map((p) => (
              <button key={p.id} type="button" aria-pressed={glyphPalette === p.id}
                aria-label={`字头像配色${p.name}`}
                onClick={() => setGlyphPalette(p.id)}
                className={`h-6 w-6 rounded-full ${glyphPalette === p.id ? "ring-2 ring-[var(--gold)] ring-offset-2 ring-offset-[var(--surface)]" : ""}`}
                style={{ background: `radial-gradient(circle at 35% 28%, ${p.bg[0]}, ${p.bg[1]} 82%)` }} />
            ))}
            <button type="button"
              onClick={() => apply(glyphPreview, "字头像已保存到账号。")}
              className="ml-1 rounded-full bg-[var(--gold)] px-3.5 py-1.5 text-sm font-bold text-[var(--on-accent)]">
              用这个字头像
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
