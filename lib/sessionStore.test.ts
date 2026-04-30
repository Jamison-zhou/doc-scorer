import { describe, it, expect, vi, beforeEach } from "vitest";
import { makeReviewsWriter, reviewsKey } from "./sessionStore";
import type { ProposalReview } from "./types";

// mock sessionStorage（Node 测试环境无 window）
const mockStorage = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => { store[k] = v; },
    removeItem: (k: string) => { delete store[k]; },
    _reset: () => { store = {}; },
  };
})();
(globalThis as unknown as { sessionStorage: typeof mockStorage }).sessionStorage = mockStorage;

describe("makeReviewsWriter", () => {
  beforeEach(() => {
    mockStorage._reset();
    vi.useFakeTimers();
  });

  it("debounce 后写入", () => {
    const w = makeReviewsWriter(() => "run-1");
    const reviews: Map<number, ProposalReview> = new Map([[1, { seq: 1, status: "accepted" }]]);
    w.save("run-1", reviews);
    expect(mockStorage.getItem(reviewsKey("run-1"))).toBe(null);
    vi.advanceTimersByTime(300);
    const raw = mockStorage.getItem(reviewsKey("run-1"));
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!)).toEqual([[1, { seq: 1, status: "accepted" }]]);
  });

  it("runId 在 debounce 期间变化 → 跳过写入", () => {
    let currentRunId = "run-1";
    const w = makeReviewsWriter(() => currentRunId);
    w.save("run-1", new Map([[1, { seq: 1, status: "accepted" }]]));
    currentRunId = "run-2";  // 模拟"上传新文档"
    vi.advanceTimersByTime(300);
    expect(mockStorage.getItem(reviewsKey("run-1"))).toBe(null);
  });

  it("clear 取消在飞的 timer", () => {
    const w = makeReviewsWriter(() => "run-1");
    w.save("run-1", new Map([[1, { seq: 1, status: "accepted" }]]));
    w.clear("run-1");
    vi.advanceTimersByTime(300);
    expect(mockStorage.getItem(reviewsKey("run-1"))).toBe(null);
  });

  it("load 后能 round-trip", () => {
    const w = makeReviewsWriter(() => "run-1");
    const reviews: Map<number, ProposalReview> = new Map([
      [2, { seq: 2, status: "edited", finalContent: { name: "n", description: "d", reason: "r" } }],
    ]);
    w.save("run-1", reviews);
    vi.advanceTimersByTime(300);
    const loaded = w.load("run-1");
    expect(loaded).not.toBeNull();
    expect(Array.from(loaded!.entries())).toEqual(Array.from(reviews.entries()));
  });
});
