/**
 * lib/platform/__tests__/userPatternRolling.test.ts
 *
 * 单测 updateUserPatterns 的懒更新滑动窗口逻辑。
 *
 * 覆盖:
 *   1. existing.updated_at 距今 < 30 天 → 走 increment 分支 (prev_30d_count 不变)
 *   2. existing.updated_at 距今 ≥ 30 天 → 走滚动分支 (prev_30d_count = old last_30d_count, last_30d_count = 1)
 *   3. 无 existing 记录 → 走 create 分支 (prev_30d_count = 0, last_30d_count = 1)
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import type { HolisticReviewReport } from "@/lib/domain/detectors/d0_holisticReview";

// ---- mock db (必须在 import detectionWorker 之前) ----
vi.mock("../db", () => {
  return {
    db: {
      detectionRun: {
        update: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn().mockResolvedValue(null),
      },
      uploadedFile: {
        findUnique: vi.fn(),
      },
      lLMCallTrace: {
        create: vi.fn(),
        aggregate: vi.fn(),
      },
      projectCase: {
        create: vi.fn(),
        upsert: vi.fn(),
      },
      userPattern: {
        findUnique: vi.fn(),
        upsert: vi.fn().mockResolvedValue({}),
      },
    },
  };
});

// ---- mock 其余依赖（避免副作用） ----
vi.mock("../storage", () => ({ getStorage: vi.fn() }));
vi.mock("../docParser", () => ({ parseDocument: vi.fn() }));
vi.mock("@/lib/domain/pipeline", () => ({
  runDetectionPipeline: vi.fn(),
  runDetectionPipelineFull: vi.fn(),
}));
vi.mock("../notifier", () => ({ notifyAdmin: vi.fn() }));
vi.mock("../llm", async () => {
  const actual = await vi.importActual<typeof import("../llm")>("../llm");
  return { ...actual, createLLMFromActiveConfig: vi.fn() };
});

import { _updateUserPatternsForTest } from "../detectionWorker";
import { db } from "../db";

const mockFindUnique = db.userPattern.findUnique as unknown as ReturnType<typeof vi.fn>;
const mockUpsert = db.userPattern.upsert as unknown as ReturnType<typeof vi.fn>;

/** 最小合法 HolisticReviewReport，带一个 theme */
function makeReport(category: string): HolisticReviewReport {
  return {
    themes: [
      {
        title: category,
        items: [
          {
            title: "某问题",
            severity: "high",
          },
        ],
      },
    ],
  };
}

const USER_ID = "user-test-1";
const CATEGORY = "需求模糊";

beforeEach(() => {
  vi.clearAllMocks();
  mockUpsert.mockResolvedValue({});
});

describe("updateUserPatterns — 懒更新滑动窗口", () => {
  it("case 1: updated_at 距今 < 30 天 → increment last_30d_count, prev_30d_count 不变", async () => {
    // 距今 10 天前更新过
    const recentDate = new Date(Date.now() - 10 * 86_400_000);
    mockFindUnique.mockResolvedValue({
      last_30d_count: 5,
      updated_at: recentDate,
    });

    await _updateUserPatternsForTest(USER_ID, makeReport(CATEGORY));

    expect(mockFindUnique).toHaveBeenCalledTimes(1);
    expect(mockFindUnique.mock.calls[0][0]).toMatchObject({
      where: { user_id_category: { user_id: USER_ID, category: CATEGORY } },
      select: { last_30d_count: true, updated_at: true },
    });

    expect(mockUpsert).toHaveBeenCalledTimes(1);
    const upsertArg = mockUpsert.mock.calls[0][0];

    // update 分支：last_30d_count increment，不携带 prev_30d_count 字段
    expect(upsertArg.update.last_30d_count).toEqual({ increment: 1 });
    expect(upsertArg.update).not.toHaveProperty("prev_30d_count");
    expect(upsertArg.update.hit_count).toEqual({ increment: 1 });
  });

  it("case 2: updated_at 距今 ≥ 30 天 → prev_30d_count = old last_30d_count, last_30d_count = 1", async () => {
    // 距今 35 天前更新过
    const oldDate = new Date(Date.now() - 35 * 86_400_000);
    mockFindUnique.mockResolvedValue({
      last_30d_count: 8,
      updated_at: oldDate,
    });

    await _updateUserPatternsForTest(USER_ID, makeReport(CATEGORY));

    expect(mockFindUnique).toHaveBeenCalledTimes(1);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    const upsertArg = mockUpsert.mock.calls[0][0];

    // update 分支：滚动窗口
    expect(upsertArg.update.prev_30d_count).toBe(8);   // 旧的 last_30d_count
    expect(upsertArg.update.last_30d_count).toBe(1);   // 重置为本次
    expect(upsertArg.update.hit_count).toEqual({ increment: 1 });
  });

  it("case 3: 无 existing 记录 → 走 create 分支 (prev_30d_count=0, last_30d_count=1)", async () => {
    mockFindUnique.mockResolvedValue(null);

    await _updateUserPatternsForTest(USER_ID, makeReport(CATEGORY));

    expect(mockFindUnique).toHaveBeenCalledTimes(1);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    const upsertArg = mockUpsert.mock.calls[0][0];

    // create 分支内容
    expect(upsertArg.create).toMatchObject({
      user_id: USER_ID,
      category: CATEGORY,
      hit_count: 1,
      last_30d_count: 1,
      prev_30d_count: 0,
    });
    expect(upsertArg.create.last_seen_at).toBeInstanceOf(Date);

    // update 分支应走 increment（无 shouldRoll）
    expect(upsertArg.update.last_30d_count).toEqual({ increment: 1 });
    expect(upsertArg.update).not.toHaveProperty("prev_30d_count");
  });

  it("holisticReport 为 null → 不调 db", async () => {
    await _updateUserPatternsForTest(USER_ID, null);
    expect(mockFindUnique).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it("themes 全部 items 为空 → 不调 db", async () => {
    const emptyReport: HolisticReviewReport = {
      themes: [{ title: "空主题", items: [] }],
    };
    await _updateUserPatternsForTest(USER_ID, emptyReport);
    expect(mockFindUnique).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });
});
