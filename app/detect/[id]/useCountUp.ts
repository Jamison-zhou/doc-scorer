"use client";

/**
 * useCountUp —— 数字 0 → target 递增动画(P4 W4 报告页 hero 用)
 *
 * 原生实现,无第三方动画库。ease-out-expo 曲线(跟 design token 一致)。
 *
 * 用法:
 *   const high = useCountUp(28, 600);
 *   <span>{high}</span>
 *
 * 性能:requestAnimationFrame 单 RAF 循环,组件 unmount 自动 cleanup。
 * 减少动效:respect prefers-reduced-motion,直接给 target(无动画)。
 */

import * as React from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

// ease-out-expo: 模拟 Linear/Stripe 数字 reveal 的"先快后稳"感
function easeOutExpo(t: number): number {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function useCountUp(target: number, durationMs = 600): number {
  const [value, setValue] = React.useState(0);
  const startTsRef = React.useRef<number | null>(null);
  const rafRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    // reduced motion: 直接到 target
    if (typeof window !== "undefined" && window.matchMedia(REDUCED_MOTION_QUERY).matches) {
      setValue(target);
      return;
    }

    startTsRef.current = null;
    function tick(ts: number) {
      if (startTsRef.current === null) startTsRef.current = ts;
      const elapsed = ts - startTsRef.current;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = easeOutExpo(progress);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    }
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [target, durationMs]);

  return value;
}
