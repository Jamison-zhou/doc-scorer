"use client";

/**
 * DocCritique —— /register 装饰角色:教官批改文档插画
 * ============================================================================
 *
 * 设计意图(对照 PRODUCT.md)
 * ---------------------------
 * - 角色定位:doc-scorer 是"严师批改作业"工具,装饰应直接表达**这个动作**,
 *   而不是无关的卡通 mascot。读者一秒读懂"哦,这是个文档审查工具"。
 * - 调性:严谨克制·教官式·拒绝撞脸 AI 应用 — 配色用项目 ink/rule/bad
 *   token,不是任何品牌色;细线条,不带渐变/阴影/光照;静态为主,微动作仅
 *   用于响应表单焦点(typing 时批注气泡轻微淡入)。
 *
 * 视觉构成
 * --------
 * - 一张"文档卡片":白底、ink-rule 描边、几行细灰横线占位文字
 * - 红笔批改痕迹(bad token 同色):
 *   · 一根波浪线划掉某行(术语漂移示意)
 *   · 一段删除线(冗余示意)
 *   · 一段下划线 + 右侧批注气泡("不闭环")
 * - 文档左上角:一个极简文档图标(角折叠)
 * - 文档右下角:一支倾斜的红笔(几何抽象,非写实)
 *
 * 状态映射(微动作,无演戏)
 * ------------------------
 * - idle:全部静态
 * - isTyping:批注气泡和波浪线轻微淡入(opacity 0.7 → 1)
 * - mode=submitting:红笔轻微下移(暗示"正在批改")
 * - mode=success:批注气泡变成 ✓
 * - mode=error:不变(form 错误自有处理)
 *
 * Props 兼容 AuthShell context,但实际只用 isTyping/mode。
 */

import * as React from "react";
import type { AuthShellMode } from "@/app/(auth)/AuthShellContext";

export interface DocCritiqueProps {
  isTyping?: boolean;
  showPassword?: boolean;
  passwordLength?: number;
  mode?: AuthShellMode;
}

export default function DocCritique({ isTyping, mode = "idle" }: DocCritiqueProps) {
  const submitting = mode === "submitting";
  const success = mode === "success";
  const annotationOpacity = success ? 1 : isTyping ? 1 : 0.85;
  const penOffsetY = submitting ? 4 : 0;

  return (
    <div
      className="relative select-none"
      style={{ width: 360, height: 380 }}
      role="img"
      aria-label="教官批改文档示意"
    >
      <svg
        viewBox="0 0 360 380"
        width="360"
        height="380"
        className="overflow-visible"
      >
        {/* === 文档卡片(白底 + 描边) === */}
        <g>
          {/* 主页:用 path 处理右上角折叠 */}
          <path
            d="M 40 30
               L 280 30
               L 320 70
               L 320 320
               L 40 320
               Z"
            fill="oklch(0.985 0.003 60)"
            stroke="oklch(0.82 0.006 60)"
            strokeWidth="1"
          />
          {/* 折叠角(右上小三角) */}
          <path
            d="M 280 30 L 280 70 L 320 70 Z"
            fill="oklch(0.945 0.005 60)"
            stroke="oklch(0.82 0.006 60)"
            strokeWidth="1"
          />
        </g>

        {/* === 标题占位 === */}
        <g>
          <rect x="64" y="60" width="120" height="8" rx="1.5" fill="oklch(0.62 0.008 60)" />
          <rect x="64" y="78" width="60" height="6" rx="1" fill="oklch(0.78 0.006 60)" />
        </g>

        {/* === 正文占位行 === */}
        <g fill="oklch(0.82 0.006 60)">
          {/* 段 1 */}
          <rect x="64" y="108" width="232" height="3" rx="1" />
          <rect x="64" y="118" width="200" height="3" rx="1" />
          <rect x="64" y="128" width="220" height="3" rx="1" />
          {/* 段 2 */}
          <rect x="64" y="152" width="232" height="3" rx="1" />
          <rect x="64" y="162" width="180" height="3" rx="1" />
          <rect x="64" y="172" width="220" height="3" rx="1" />
          <rect x="64" y="182" width="160" height="3" rx="1" />
          {/* 段 3 */}
          <rect x="64" y="206" width="232" height="3" rx="1" />
          <rect x="64" y="216" width="210" height="3" rx="1" />
          <rect x="64" y="226" width="120" height="3" rx="1" />
          {/* 段 4 */}
          <rect x="64" y="250" width="232" height="3" rx="1" />
          <rect x="64" y="260" width="180" height="3" rx="1" />
          <rect x="64" y="270" width="200" height="3" rx="1" />
        </g>

        {/* === 红笔批注层 === */}
        <g
          stroke="oklch(0.50 0.18 30)"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            opacity: annotationOpacity,
            transition: "opacity 320ms cubic-bezier(0.25, 1, 0.5, 1)",
          }}
        >
          {/* 1. 第二段第二行:波浪线(术语漂移) */}
          <path
            d="M 64 168 q 4 -3 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0"
            strokeWidth="1.4"
          />

          {/* 2. 第三段最后一行:删除线 */}
          <line x1="64" y1="226" x2="184" y2="226" strokeWidth="1.4" />

          {/* 3. 第四段第一行:下划线(标记问题位置) */}
          <line x1="64" y1="256" x2="180" y2="256" strokeWidth="1.4" />

          {/* 4. 引出线:从下划线右端到右上角批注气泡 */}
          <path
            d="M 180 256 Q 240 256 280 230 L 308 220"
            strokeWidth="1"
            strokeDasharray="2,3"
          />
        </g>

        {/* === 批注气泡 === */}
        <g
          style={{
            opacity: annotationOpacity,
            transition: "opacity 320ms cubic-bezier(0.25, 1, 0.5, 1)",
          }}
        >
          <rect
            x="240"
            y="186"
            width="76"
            height="32"
            rx="4"
            fill="oklch(0.985 0.003 60)"
            stroke="oklch(0.50 0.18 30)"
            strokeWidth="1"
          />
          {success ? (
            // 成功:✓
            <path
              d="M 268 202 l 6 6 l 12 -12"
              stroke="oklch(0.52 0.10 145)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ) : (
            // 默认:批注内容(用细线模拟"不闭环")
            <g fill="oklch(0.50 0.18 30)">
              <rect x="248" y="194" width="48" height="2.5" rx="1" />
              <rect x="248" y="200" width="36" height="2.5" rx="1" />
              <rect x="248" y="208" width="44" height="2.5" rx="1" />
            </g>
          )}
        </g>

        {/* === 红笔(右下,几何抽象) === */}
        <g
          style={{
            transform: `translateY(${penOffsetY}px)`,
            transformOrigin: "300px 320px",
            transition: "transform 360ms cubic-bezier(0.25, 1, 0.5, 1)",
          }}
        >
          {/* 笔身(矩形,30 度倾斜) */}
          <g transform="rotate(28 300 320)">
            {/* 笔尾(深) */}
            <rect
              x="282"
              y="240"
              width="18"
              height="20"
              rx="2"
              fill="oklch(0.20 0.012 60)"
            />
            {/* 笔身(白色 + 细描边) */}
            <rect
              x="282"
              y="260"
              width="18"
              height="58"
              fill="oklch(0.985 0.003 60)"
              stroke="oklch(0.82 0.006 60)"
              strokeWidth="1"
            />
            {/* 笔身红环(标识"红笔") */}
            <rect x="282" y="312" width="18" height="6" fill="oklch(0.50 0.18 30)" />
            {/* 笔尖三角 */}
            <path
              d="M 282 318 L 300 318 L 291 340 Z"
              fill="oklch(0.42 0.17 42)"
            />
            {/* 笔尖最尖端(红墨点) */}
            <circle cx="291" cy="340" r="1.5" fill="oklch(0.50 0.18 30)" />
          </g>
        </g>

        {/* === 左下角:状态条(submitting 时变实) === */}
        <g>
          <text
            x="64"
            y="356"
            fontSize="10"
            fill="oklch(0.62 0.008 60)"
            fontFamily="ui-monospace, monospace"
            letterSpacing="0.06em"
          >
            {success
              ? "REVIEW · DONE"
              : submitting
                ? "REVIEW · IN PROGRESS"
                : "REVIEW · 3 ISSUES"}
          </text>
        </g>
      </svg>
    </div>
  );
}
