/**
 * lib/platform/queue.test.ts
 *
 * 覆盖:
 *   - plan §Task 11 三个核心用例(maxConcurrent / onError / size+activeCount)
 *   - 扩展:enqueue 单 job、handler 慢任务、重复 runId 允许、单例 idempotent、
 *     drain 多次安全、空 queue 立即返回、onError 自己炸不让 worker 挂
 *
 * mock 策略:
 *   - handler:测试自己提供 mock async function
 *   - 不 mock notifier:queue 模块 default onError 只写 stderr,不调 notifyAdmin
 *     (业务层 handler 自己负责调 notifier — 见 queue.ts 头部注释设计决策)
 *   - 不 mock DB:queue 框架不查 DB
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  DetectionQueue,
  getDetectionQueue,
  _resetDetectionQueueSingletonForTest,
  type DetectionJob,
} from "./queue";

describe("DetectionQueue (class)", () => {
  it("单 job:enqueue + drain → handler 被调一次,active 归零", async () => {
    const calls: string[] = [];
    const q = new DetectionQueue({
      maxConcurrent: 2,
      handler: async (job) => {
        calls.push(job.runId);
      },
    });
    await q.enqueue({ runId: "r1", userId: "u1", fileId: "f1" });
    await q.drain();
    expect(calls).toEqual(["r1"]);
    expect(q.activeCount()).toBe(0);
    expect(q.size()).toBe(0);
  });

  it("runs jobs respecting maxConcurrent (plan §Task 11 case 1)", async () => {
    const order: string[] = [];
    let active = 0;
    let peak = 0;
    const q = new DetectionQueue({
      maxConcurrent: 2,
      handler: async (job) => {
        active++;
        peak = Math.max(peak, active);
        order.push(`start:${job.runId}`);
        await new Promise((r) => setTimeout(r, 30));
        order.push(`end:${job.runId}`);
        active--;
      },
    });
    for (let i = 0; i < 5; i++) {
      await q.enqueue({ runId: `r${i}`, userId: "u", fileId: "f" });
    }
    await q.drain();
    expect(peak).toBeLessThanOrEqual(2);
    expect(order.filter((x) => x.startsWith("start:"))).toHaveLength(5);
    expect(order.filter((x) => x.startsWith("end:"))).toHaveLength(5);
  });

  it("maxConcurrent=5,enqueue 5 个同时跑 → peak=5", async () => {
    let active = 0;
    let peak = 0;
    const q = new DetectionQueue({
      maxConcurrent: 5,
      handler: async () => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 20));
        active--;
      },
    });
    for (let i = 0; i < 5; i++) {
      await q.enqueue({ runId: `r${i}`, userId: "u", fileId: "f" });
    }
    await q.drain();
    expect(peak).toBe(5);
  });

  it("handler throw → onError 收到 + pool 不 stall + 后续 job 继续跑 (plan §Task 11 case 2)", async () => {
    const errors: string[] = [];
    const successes: string[] = [];
    const q = new DetectionQueue({
      maxConcurrent: 1,
      handler: async (job) => {
        if (job.runId === "bad") throw new Error("boom");
        successes.push(job.runId);
      },
      onError: (job, err) => errors.push(`${job.runId}:${(err as Error).message}`),
    });
    await q.enqueue({ runId: "good1", userId: "u", fileId: "f" });
    await q.enqueue({ runId: "bad", userId: "u", fileId: "f" });
    await q.enqueue({ runId: "good2", userId: "u", fileId: "f" });
    await q.drain();
    expect(errors).toEqual(["bad:boom"]);
    // good1 + good2 都得跑过(pool 没被 bad 卡住)
    expect(successes).toEqual(["good1", "good2"]);
  });

  it("size() / activeCount() / pendingCount() 报告准确 (plan §Task 11 case 3)", async () => {
    const q = new DetectionQueue({
      maxConcurrent: 1,
      handler: () => new Promise((r) => setTimeout(r, 50)),
    });
    await q.enqueue({ runId: "a", userId: "u", fileId: "f" });
    await q.enqueue({ runId: "b", userId: "u", fileId: "f" });
    await new Promise((r) => setTimeout(r, 10));
    expect(q.activeCount()).toBe(1);
    expect(q.pendingCount()).toBe(1);
    expect(q.size()).toBeGreaterThanOrEqual(1);
    await q.drain();
    expect(q.size()).toBe(0);
    expect(q.activeCount()).toBe(0);
    expect(q.pendingCount()).toBe(0);
  });

  it("drain() 在空 queue 上立即返回(不挂死)", async () => {
    const q = new DetectionQueue({
      maxConcurrent: 2,
      handler: async () => {},
    });
    // 直接 drain 一个空 queue
    await expect(q.drain()).resolves.toBeUndefined();
  });

  it("drain() 多次调用都能正确等到完成", async () => {
    const q = new DetectionQueue({
      maxConcurrent: 2,
      handler: () => new Promise((r) => setTimeout(r, 30)),
    });
    await q.enqueue({ runId: "x", userId: "u", fileId: "f" });
    const d1 = q.drain();
    const d2 = q.drain();
    await Promise.all([d1, d2]);
    expect(q.size()).toBe(0);
  });

  it("允许重复 enqueue 同 runId(去重由业务层 DB 状态机负责)", async () => {
    const calls: string[] = [];
    const q = new DetectionQueue({
      maxConcurrent: 1,
      handler: async (job) => {
        calls.push(job.runId);
      },
    });
    await q.enqueue({ runId: "dup", userId: "u", fileId: "f" });
    await q.enqueue({ runId: "dup", userId: "u", fileId: "f" });
    await q.drain();
    expect(calls).toEqual(["dup", "dup"]);
  });

  it("onError 回调自己抛异常时 worker pool 不挂 + 后续 job 继续跑", async () => {
    const successes: string[] = [];
    const q = new DetectionQueue({
      maxConcurrent: 1,
      handler: async (job) => {
        if (job.runId === "bad") throw new Error("handler boom");
        successes.push(job.runId);
      },
      onError: () => {
        throw new Error("onError boom");
      },
    });
    await q.enqueue({ runId: "bad", userId: "u", fileId: "f" });
    await q.enqueue({ runId: "good", userId: "u", fileId: "f" });
    await q.drain();
    // 关键:即使 onError 自己炸了,active-- 仍然执行,pool 可继续 pick 下个 job
    expect(successes).toEqual(["good"]);
    expect(q.activeCount()).toBe(0);
  });

  it("enqueue 大量 job + maxConcurrent=3 → 始终 ≤ 3 active", async () => {
    let active = 0;
    let peak = 0;
    const q = new DetectionQueue({
      maxConcurrent: 3,
      handler: async () => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
      },
    });
    for (let i = 0; i < 20; i++) {
      await q.enqueue({ runId: `r${i}`, userId: "u", fileId: "f" });
    }
    await q.drain();
    expect(peak).toBeLessThanOrEqual(3);
  });

  it("maxConcurrent < 1 → 构造时抛", () => {
    expect(
      () =>
        new DetectionQueue({
          maxConcurrent: 0,
          handler: async () => {},
        }),
    ).toThrow(/maxConcurrent/);
  });
});

describe("getDetectionQueue (singleton)", () => {
  beforeEach(() => {
    _resetDetectionQueueSingletonForTest();
  });

  afterEach(() => {
    _resetDetectionQueueSingletonForTest();
  });

  it("首次调用必须传 handler", () => {
    expect(() => getDetectionQueue()).toThrow(/Queue not initialized/);
  });

  it("idempotent:多次调用返回同一实例", async () => {
    const handler1 = vi.fn(async (_job: DetectionJob) => {});
    const handler2 = vi.fn(async (_job: DetectionJob) => {});
    const q1 = getDetectionQueue(handler1);
    const q2 = getDetectionQueue(handler2);
    expect(q1).toBe(q2);
    // 第二次的 handler 被忽略(单例已固定)
    await q1.enqueue({ runId: "r", userId: "u", fileId: "f" });
    await q1.drain();
    expect(handler1).toHaveBeenCalledTimes(1);
    expect(handler2).not.toHaveBeenCalled();
  });

  it("MAX_CONCURRENT_DETECTIONS env 生效", async () => {
    const oldEnv = process.env.MAX_CONCURRENT_DETECTIONS;
    process.env.MAX_CONCURRENT_DETECTIONS = "3";
    try {
      let active = 0;
      let peak = 0;
      const q = getDetectionQueue(async () => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 10));
        active--;
      });
      for (let i = 0; i < 6; i++) {
        await q.enqueue({ runId: `r${i}`, userId: "u", fileId: "f" });
      }
      await q.drain();
      expect(peak).toBeLessThanOrEqual(3);
    } finally {
      if (oldEnv === undefined) delete process.env.MAX_CONCURRENT_DETECTIONS;
      else process.env.MAX_CONCURRENT_DETECTIONS = oldEnv;
    }
  });

  it("env 非法值 fallback 到默认 10", async () => {
    const oldEnv = process.env.MAX_CONCURRENT_DETECTIONS;
    process.env.MAX_CONCURRENT_DETECTIONS = "not-a-number";
    try {
      const q = getDetectionQueue(async () => {});
      // 验证至少能正常 enqueue + drain(说明构造没炸)
      await q.enqueue({ runId: "r", userId: "u", fileId: "f" });
      await q.drain();
    } finally {
      if (oldEnv === undefined) delete process.env.MAX_CONCURRENT_DETECTIONS;
      else process.env.MAX_CONCURRENT_DETECTIONS = oldEnv;
    }
  });

  it("默认 onError 在 handler 抛异常时不让 pool 挂", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const successes: string[] = [];
      const q = getDetectionQueue(async (job) => {
        if (job.runId === "bad") throw new Error("boom");
        successes.push(job.runId);
      });
      await q.enqueue({ runId: "bad", userId: "u", fileId: "f" });
      await q.enqueue({ runId: "good", userId: "u", fileId: "f" });
      await q.drain();
      expect(successes).toEqual(["good"]);
      expect(errSpy).toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });
});
