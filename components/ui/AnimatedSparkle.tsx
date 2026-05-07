/**
 * components/ui/AnimatedSparkle.tsx
 *
 * 品牌动画 ✦ — "印章落下→墨迹扩散→停顿"节奏 (跟 favicon 同款设计但能跑动画)。
 *
 * 用途:
 *   - 登录页 / 注册页 顶部 doc-scorer logo
 *   - 业务端 TopNav 左侧 brand 区
 *   - admin 端 AdminBrand 左侧 brand 区
 *
 * 为什么 favicon 是静态版而组件是动画版:
 *   所有现代浏览器 (Chrome/Safari/Firefox/Edge) 的标签页 favicon 都不跑 SVG
 *   动画 (W3C 规范层避免无数标签同时跑动画耗性能)。但 SVG 在 <img>/inline 里
 *   的动画浏览器都正常支持。所以同样的设计在标签页是静态、在应用内是动效。
 *
 * 节奏 (v2 — 调整后更柔和、更紧凑):
 *   - 0-0.2s     ✦ 1.15x → 1x (印章落下,白光淡闪)
 *   - 0-0.2s     涟漪从 0 透明度淡入到 0.4 (避免硬启动突兀)
 *   - 0.2-1.2s   涟漪扩散 + 同步淡出 + 变细
 *   - 1.2-2.4s   静默 (墨迹已干, 等下一次)
 *   - 周期 2.4s 循环
 *
 * 用法:
 *   <AnimatedSparkle />                       // 默认 24px, terra 色
 *   <AnimatedSparkle size={28} />             // 改大小
 *   <AnimatedSparkle color="var(--accent)" /> // 改颜色 (深咖底用 var(--gold) 等)
 */

import * as React from "react";

interface Props {
  /** 渲染尺寸 (px), 默认 24 */
  size?: number;
  /** 主色 (✦ + 涟漪同色), 默认 var(--terra) */
  color?: string;
  /** 是否禁用动画 (无障碍偏好或测试环境) */
  reducedMotion?: boolean;
  /** 内嵌 style 透传 */
  style?: React.CSSProperties;
}

export function AnimatedSparkle({
  size = 24,
  color = "var(--terra)",
  reducedMotion = false,
  style,
}: Props) {
  // viewBox 32x32, 内容居中: ✦ 半径 ~10, 涟漪扩散到 r=14 (留 2px 边)
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label="doc-scorer brand mark"
      style={{ display: "inline-block", verticalAlign: "middle", flexShrink: 0, ...style }}
    >
      {/* 涟漪环 (动作-停顿节奏: 0-1.2s 扩散, 1.2-3.5s 静默) */}
      <circle cx="16" cy="16" fill="none" stroke={color}>
        {reducedMotion ? (
          <>
            <animate attributeName="r" values="10" dur="0s" fill="freeze" />
            <animate attributeName="opacity" values="0.4" dur="0s" fill="freeze" />
            <animate attributeName="stroke-width" values="0.8" dur="0s" fill="freeze" />
          </>
        ) : (
          <>
            {/* 涟漪: 0→0.2s 淡入 (避免硬启动突兀), 0.2→1.2s 扩散+淡出, 1.2→2.4s 静默 */}
            <animate
              attributeName="r"
              values="4;6;14;14"
              keyTimes="0;0.083;0.5;1"
              dur="2.4s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="opacity"
              values="0;0.4;0;0"
              keyTimes="0;0.083;0.5;1"
              dur="2.4s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="stroke-width"
              values="0.4;0.8;0.2;0.2"
              keyTimes="0;0.083;0.5;1"
              dur="2.4s"
              repeatCount="indefinite"
            />
          </>
        )}
      </circle>

      {/* ✦ 主体 (1.25x → 1x 落章动作) */}
      <g transform="translate(16 16)">
        <path
          d="M 0 -10 L 2 -2 L 10 0 L 2 2 L 0 10 L -2 2 L -10 0 L -2 -2 Z"
          fill={color}
        >
          {!reducedMotion && (
            <animateTransform
              attributeName="transform"
              type="scale"
              values="1.15;1;1"
              keyTimes="0;0.083;1"
              dur="2.4s"
              repeatCount="indefinite"
            />
          )}
        </path>
        {/* 落章瞬间的白光高光 (淡闪, 0-0.2s 起→落) */}
        {!reducedMotion && (
          <circle cx="0" cy="0" r="1.2" fill="white" opacity="0">
            <animate
              attributeName="opacity"
              values="0;0.5;0;0"
              keyTimes="0;0.04;0.12;1"
              dur="2.4s"
              repeatCount="indefinite"
            />
          </circle>
        )}
      </g>
    </svg>
  );
}
