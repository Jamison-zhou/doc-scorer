import * as React from "react";

interface AvatarProps {
  name: string;
  email?: string;
  size?: number;
  className?: string;
}

/** 取首字母:中文姓名取第一个字,英文取首字母,空则 ? */
function getInitial(name: string): string {
  if (!name) return "?";
  const first = name.trim()[0];
  return first ? first.toUpperCase() : "?";
}

export function Avatar({ name, email, size = 32, className }: AvatarProps) {
  return (
    <div
      className={[
        "inline-flex items-center justify-center rounded-full bg-ink text-surface font-medium select-none",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
      aria-label={email ?? name}
      title={email ?? name}
    >
      {getInitial(name)}
    </div>
  );
}
