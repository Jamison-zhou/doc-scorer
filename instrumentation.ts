/**
 * instrumentation.ts — Next.js 14 启动 hook(P3 Task 12 顺手做)
 * ==============================================================
 *
 * 角色定位
 * --------
 * Next.js 14 内置 instrumentation hook:进程启动时自动调用 register() 一次。
 * 用来在所有 API route handler 接到首请求之前完成 detection queue 的:
 *   1. handler 注册(getDetectionQueue 单例 init)
 *   2. DB 重启恢复:扫 status ∈ {queued, running} 的 run 重新入队
 *   3. SIGTERM graceful drain 监听
 *
 * 这样后续 Task 13/14/15 的 route handler 不再需要操心 bootstrap 时机,
 * 也避免了"首请求触发 lazy bootstrap → 启动延迟"的问题。
 *
 * 为何只在 nodejs runtime 跑
 * --------------------------
 * Next.js 同一份 instrumentation.ts 会在 nodejs / edge 两套 runtime 都
 * 加载。queueBootstrap 依赖 prisma + node:fs + process.on,只能在 nodejs
 * runtime 下工作。检查 NEXT_RUNTIME 环境变量跳过 edge。
 *
 * 启用条件
 * --------
 * Next.js 14 默认不加载 instrumentation.ts —— 需在 next.config.mjs 设置
 * `experimental.instrumentationHook = true`。本 task 已配置。
 *
 * 失败不阻断启动
 * --------------
 * bootstrapDetectionQueue 内部已经 try/catch + notifyAdmin 兜底,任何 DB
 * 异常都不会让 Next.js 启动失败 —— 启动后新请求仍能正常 enqueue,只是
 * 重启前残留的 run 不会被自动恢复(等下次启动)。
 *
 * 测试
 * ----
 * 不直接测 register():Next.js 自己负责调用时机。queueBootstrap 的 idempotent
 * + restoreFromDb 行为已在 lib/platform/queueBootstrap.ts 测过。
 */

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // 动态 import:edge runtime 即便误匹配也不会 parse prisma 等 nodejs-only 依赖
  const { bootstrapDetectionQueue } = await import("@/lib/platform/queueBootstrap");
  await bootstrapDetectionQueue();
}
