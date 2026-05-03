/**
 * AdminBrand —— /admin 左上角品牌区(Server Component)
 *
 * 视觉:240×48 暖 cream 底,左侧黑底 mascot icon (CSS-rendered) + "doc-scorer · admin · v0.4"
 * mascot icon 用纯 CSS pseudo-element 还原登录页的小机器人脸 (黑底 + 两点 + 嘴线)
 */

import * as React from "react";

export function AdminBrand() {
  return (
    <div className="brand">
      <span className="mark" aria-hidden="true" />
      <span>doc-scorer</span>
      <span className="muted-2" style={{ fontWeight: 400, letterSpacing: 0 }}>· admin</span>
      <span className="ver">v0.4</span>
    </div>
  );
}
