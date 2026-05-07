/**
 * app/icon.tsx —— 浏览器标签页 favicon (Next.js 14 App Router 约定)
 *
 * 设计:
 *   - 圆角方形 (modern, 像 Stripe/Linear 那种 app icon 风格)
 *   - 终端 → 暖金 渐变 (符合 Atelier 工坊调性,跟 LoginForm/TopNav 的 ✦ 一致)
 *   - 白色 ✦ 居中 (项目品牌符号)
 *   - 内描边轻微高光,有质感不平面
 *
 * Next.js 自动用此组件生成多尺寸:
 *   - 32×32 浏览器标签页 favicon
 *   - 180×180 iOS 主屏图标 (需要 apple-icon.tsx, 见同目录)
 */

import { ImageResponse } from "next/og";

// 源图 64×64, 浏览器自动 resample 到 32 / 16
export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          // 终端红橙 → 暖金渐变 (oklch 在 satori 里也兼容,fallback 到 hex 等价值)
          background:
            "linear-gradient(135deg, #C45E3A 0%, #D89B4F 100%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 14,
          // 内描边给一点立体感 (满足 satori 支持的 box-shadow inset)
          boxShadow:
            "inset 0 1px 0 rgba(255, 255, 255, 0.25), inset 0 -1px 0 rgba(0, 0, 0, 0.08)",
        }}
      >
        <div
          style={{
            fontSize: 42,
            color: "white",
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontWeight: 600,
            lineHeight: 1,
            // 微微下偏让视觉中心感更稳 (✦ 字符 baseline 偏上)
            marginTop: -2,
          }}
        >
          ✦
        </div>
      </div>
    ),
    size,
  );
}
