/**
 * Sprig · 微金箔藤蔓装饰
 *
 * Atelier 设计语言的标志性小图形:
 *   - 章节交界 (替代 hr)
 *   - 玻璃卡右上角的章戳
 *   - "用了标准模块" 案例卡的标记
 *
 * 用法:
 *   <Sprig />              // 默认 60px 长
 *   <Sprig size={20} />    // 卡角小尺寸
 *   <Sprig size={32} />    // 章节交界
 *
 * 注意: 不要用 inline svg 在每页里复制 — 统一从这里 import 保持版本一致.
 */

interface Props {
  size?: number;
  /** 颜色覆盖, 默认走 --gold token */
  color?: string;
  className?: string;
  style?: React.CSSProperties;
}

export function Sprig({ size = 60, color, className, style }: Props) {
  const stem = color ?? "oklch(0.65 0.13 80)";
  const leaf = color ?? "oklch(0.72 0.13 80)";
  const w = (size * 100) / 28;
  return (
    <svg
      viewBox="0 0 100 28"
      width={w}
      height={size}
      aria-hidden="true"
      className={className}
      style={{ verticalAlign: "middle", ...style }}
    >
      <g stroke={stem} strokeWidth="1" fill="none" strokeLinecap="round">
        <path d="M 6 14 Q 50 4, 94 14" />
      </g>
      <g fill={leaf} opacity="0.9">
        <ellipse cx="22" cy="12" rx="2" ry="3.2" transform="rotate(-26 22 12)" />
        <ellipse cx="36" cy="9" rx="2" ry="3.2" transform="rotate(-18 36 9)" />
        <ellipse cx="50" cy="6" rx="2" ry="3.4" transform="rotate(-2 50 6)" />
        <ellipse cx="64" cy="9" rx="2" ry="3.2" transform="rotate(18 64 9)" />
        <ellipse cx="78" cy="12" rx="2" ry="3.2" transform="rotate(26 78 12)" />
      </g>
    </svg>
  );
}

export default Sprig;
