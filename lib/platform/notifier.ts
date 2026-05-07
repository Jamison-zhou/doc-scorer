/**
 * lib/platform/notifier.ts
 *
 * 管理员通知抽象(P3 Task 10,Slim Edition 与 Task 8 合并)。
 * v1: 仅 stderr stub——把 [admin-notify] {JSON} 写到 process.stderr。
 * P5 扩展:_setNotifierSinkForTest 同款机制 + DI 注入 SMTP / 钉钉 / Slack sink。
 *
 * 设计要点:
 * - sink 函数式可注入,接口稳定不变
 * - notifyAdmin 永不抛(基础设施模块炸主流程是灾难)
 * - context 用 JSON 序列化,失败 fallback 成 String(ctx)
 */

export type NotifyLevel = "info" | "warn" | "error";

export type NotifierSink = (
  level: NotifyLevel,
  message: string,
  ctx?: unknown,
) => void;

const stderrSink: NotifierSink = (level, message, ctx) => {
  let line: string;
  try {
    line = JSON.stringify({ level, message, ctx, ts: new Date().toISOString() });
  } catch {
    // 循环引用等场景兜底——确保 stub 永不抛
    line = JSON.stringify({
      level,
      message,
      ctx: String(ctx),
      ts: new Date().toISOString(),
      serialize_error: true,
    });
  }
  process.stderr.write(`[admin-notify] ${line}\n`);
};

let sink: NotifierSink = stderrSink;

/**
 * 通知管理员。
 * 必须永不抛——sink 内部异常吞掉(并降级写 stderr)。
 */
export async function notifyAdmin(
  level: NotifyLevel,
  message: string,
  ctx?: unknown,
): Promise<void> {
  try {
    sink(level, message, ctx);
  } catch (e) {
    // 兜底:sink 自己炸了,直接写 stderr 让运维能看到
    process.stderr.write(
      `[admin-notify] sink-error level=${level} message=${message} err=${String(e)}\n`,
    );
  }
}

/** 测试 / P5 替换 sink 用 */
export function _setNotifierSinkForTest(s: NotifierSink): void {
  sink = s;
}

/** 还原默认 sink(测试 afterEach 用) */
export function _resetNotifierSinkForTest(): void {
  sink = stderrSink;
}

/**
 * 飞书 Webhook sink（审查报告 🟢 #19）
 * ========================================
 * 注册一个飞书机器人 sink，error 级别通知推送到飞书群。
 * 不在此处自动启用——在 instrumentation.ts 里按需接入（见注释）。
 *
 * 使用方式（在 instrumentation.ts 中取消注释）：
 *   const { _setNotifierSinkForFeishu } = await import("@/lib/platform/notifier");
 *   _setNotifierSinkForFeishu(process.env.FEISHU_WEBHOOK_URL!);
 *
 * 飞书机器人 Webhook URL 格式：
 *   https://open.feishu.cn/open-apis/bot/v2/hook/<token>
 *
 * 发送策略：仅 error 级别推送，info/warn 仍只写 stderr，避免消息轰炸。
 */
export function _setNotifierSinkForFeishu(webhookUrl: string): void {
  const feishuSink: NotifierSink = (level, message, ctx) => {
    // 先写 stderr（所有级别都写）
    stderrSink(level, message, ctx);

    // 仅 error 级别推送飞书
    if (level !== "error") return;

    // fire-and-forget，永不阻塞主线程
    const body = JSON.stringify({
      msg_type: "text",
      content: {
        text: `[doc-scorer] 🔴 ${message}\n${ctx ? JSON.stringify(ctx, null, 2) : ""}`,
      },
    });

    // 使用全局 fetch（Node 18+）
    fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }).catch((err) => {
      process.stderr.write(`[admin-notify] feishu-send-error: ${String(err)}\n`);
    });
  };

  sink = feishuSink;
}
