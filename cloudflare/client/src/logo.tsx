// 观星阁产品 Logo：DF 融合图（D 星轨仪 + F 飞星箭，2026-12-19
// 用户选定）。原图为竖版品牌图（星轨徽记 +「观星阁」字标），
// 此处取其星轨徽记部分作标志图（assets/guanxing-logo.webp，
// 自原图裁出，未另行设计）。
// 用处：对话命理师头像、盘面标题处（原「紫微」朱砂印章位）。

import logoMark from "./assets/guanxing-logo.webp";

export function GuanxingLogo({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <img src={logoMark} alt="" aria-hidden="true" width={size} height={size}
      draggable={false}
      className={`inline-block shrink-0 select-none rounded-full object-cover ${className ?? ""}`}
      style={{
        width: size, height: size,
        border: "1px solid rgba(227,192,127,0.55)",
        boxShadow: "0 4px 12px rgba(0,0,0,0.45)",
      }} />
  );
}
