/**
 * lib/platform/notifier.test.ts
 *
 * notifier v1 单测——验证 level / context 序列化 / 不抛 / 写 stderr 格式。
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  notifyAdmin,
  _setNotifierSinkForTest,
  _resetNotifierSinkForTest,
  type NotifyLevel,
} from "./notifier";

describe("notifier", () => {
  let captured: Array<{ level: NotifyLevel; message: string; ctx?: unknown }>;

  beforeEach(() => {
    captured = [];
    _setNotifierSinkForTest((level, message, ctx) => {
      captured.push({ level, message, ctx });
    });
  });

  afterEach(() => {
    _resetNotifierSinkForTest();
  });

  it("warn 级别成本告警写入 sink", async () => {
    await notifyAdmin("warn", "daily token over threshold", { tokens: 2_000_000 });
    expect(captured).toHaveLength(1);
    expect(captured[0].level).toBe("warn");
    expect(captured[0].message).toBe("daily token over threshold");
    expect(captured[0].ctx).toEqual({ tokens: 2_000_000 });
  });

  it("error 级别失败堆积写入 sink", async () => {
    await notifyAdmin("error", "failed jobs piling up", { count: 5 });
    expect(captured).toHaveLength(1);
    expect(captured[0].level).toBe("error");
    expect(captured[0].ctx).toEqual({ count: 5 });
  });

  it("sink 抛异常时 notifyAdmin 不抛(基础设施不能炸主流程)", async () => {
    _setNotifierSinkForTest(() => {
      throw new Error("smtp down");
    });
    await expect(notifyAdmin("error", "test", { x: 1 })).resolves.toBeUndefined();
  });

  it("默认 stderrSink 写入 process.stderr,带 [admin-notify] 前缀 + JSON,含 level/message/context", async () => {
    _resetNotifierSinkForTest();
    const writeSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      await notifyAdmin("error", "boom", { traceId: "abc-123" });
      expect(writeSpy).toHaveBeenCalledTimes(1);
      const written = String(writeSpy.mock.calls[0][0]);
      expect(written).toMatch(/^\[admin-notify\] /);
      expect(written).toContain('"level":"error"');
      expect(written).toContain('"message":"boom"');
      expect(written).toContain('"traceId":"abc-123"');
      expect(written.endsWith("\n")).toBe(true);
    } finally {
      writeSpy.mockRestore();
    }
  });
});
