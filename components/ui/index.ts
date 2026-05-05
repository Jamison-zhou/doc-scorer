/**
 * Barrel export — 共用 UI 组件库(P4 W1)
 *
 * 用法:
 *   import { Button, FloatingLabelInput, useToast } from "@/components/ui";
 *
 * 设计 token 来源:tailwind.config.ts 的 OKLCH 配色 + globals.css 的字体/动效。
 * 所有组件不依赖任何 UI 库(无 shadcn/mui/antd/radix),纯 React 18 + Tailwind。
 *
 * 详见:docs/superpowers/specs/2026-05-03-p4-design-brief.md
 */

export { Button, type ButtonProps } from "./Button";
export { Input, type InputProps } from "./Input";
export { FloatingLabelInput } from "./FloatingLabelInput";
export { Card, type CardProps } from "./Card";
export { SeverityBadge, StatusBadge, DetectorBadge } from "./Badge";
export { ToastProvider, useToast } from "./Toast";
export { Modal } from "./Modal";
export { Skeleton } from "./Skeleton";
export { Avatar } from "./Avatar";
export { Spinner } from "./Spinner";
export { EyeIcon, EyeOffIcon } from "./icons";
export { useModalShortcuts } from "./useModalShortcuts";
