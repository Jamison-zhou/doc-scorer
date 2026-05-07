/**
 * app/apple-icon.tsx —— iOS Safari "添加到主屏" 图标
 *
 * 跟 icon.tsx 同样设计,只是输出 180×180 (Apple 推荐尺寸)。
 * 不重用 icon.tsx 是 Next.js 约定: apple-icon 走独立 manifest entry,
 * iOS 不走 favicon.ico 路径。
 */

import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background:
            "linear-gradient(135deg, #C45E3A 0%, #D89B4F 100%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          // iOS 自己会再加圆角, 这里 borderRadius 给 0 让 iOS mask 干净
          // (如果设了内圆角, iOS 会再叠一层圆角导致出现"双圆角"边框)
        }}
      >
        <div
          style={{
            fontSize: 120,
            color: "white",
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontWeight: 600,
            lineHeight: 1,
            marginTop: -6,
          }}
        >
          ✦
        </div>
      </div>
    ),
    size,
  );
}
