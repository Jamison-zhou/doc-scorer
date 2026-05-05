"use client";

/**
 * Avatar —— 团队成员头像 (圆形,2 字符,mascot 配色)
 *
 * 配色直接对齐登录页 mascot (purple / orange / yellow / black),
 * hash(name) → 4 选 1,无渐变,贴 PRODUCT 调性。
 *
 * size 默认 24(对齐 .av class);传 number 走 inline style,与 admin.css 解耦。
 */

const MASCOT = [
  { bg: "oklch(0.52 0.22 295)", fg: "oklch(1 0 0)" },        // purple
  { bg: "oklch(0.66 0.18 50)", fg: "oklch(1 0 0)" },         // orange
  { bg: "oklch(0.82 0.16 95)", fg: "oklch(0.20 0.012 70)" }, // yellow
  { bg: "oklch(0.22 0.012 70)", fg: "oklch(1 0 0)" },        // black
];

function hashIdx(s: string, n: number): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h) % n;
}

export function Avatar({ name, size, avatarUrl }: { name: string; size?: number; avatarUrl?: string | null }) {
  // 自定义头像 URL → 直接显示图片(eager,不挂 next/image,避免外链 domains 配置)
  if (avatarUrl) {
    const px = size ?? 24;
    return (
      <span
        className={size ? undefined : "av"}
        style={{
          width: px,
          height: px,
          borderRadius: "50%",
          overflow: "hidden",
          display: "inline-block",
          flexShrink: 0,
          background: "var(--panel-2, #f0f0f0)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={avatarUrl}
          alt={name}
          width={px}
          height={px}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      </span>
    );
  }
  const ch = (name || "?").slice(-2);
  const m = MASCOT[hashIdx(name || "?", MASCOT.length)];
  if (size && size !== 24) {
    return (
      <span
        style={{
          background: m.bg,
          color: m.fg,
          width: size,
          height: size,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          fontSize: Math.round(size * 0.4),
          fontWeight: 600,
        }}
      >
        {ch}
      </span>
    );
  }
  return (
    <span className="av" style={{ background: m.bg, color: m.fg }}>
      {ch}
    </span>
  );
}
