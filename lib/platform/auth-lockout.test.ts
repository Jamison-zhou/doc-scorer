import { describe, it, expect, beforeEach, vi } from "vitest";

// 必须在 import 被测模块之前 vi.mock，确保 db 被替换为内存 fake。
// 这里 mock 的是 lib/platform/db 模块（被测代码用相对路径 "./db" import）。
vi.mock("./db", () => {
  return {
    db: {
      loginAttempt: {
        create: vi.fn(),
        findMany: vi.fn(),
      },
    },
  };
});

import {
  getLockoutMs,
  recordAttempt,
  LOCKOUT_THRESHOLD,
  LOCKOUT_WINDOW_MS,
} from "./auth-lockout";
import { db } from "./db";

// 类型断言：拿到 mock 句柄。
const mockCreate = db.loginAttempt.create as unknown as ReturnType<typeof vi.fn>;
const mockFindMany = db.loginAttempt.findMany as unknown as ReturnType<typeof vi.fn>;

/**
 * 内存里维护一个简单的 LoginAttempt 表，让 mock 行为接近真实 Prisma。
 * 这样可以让测试聚焦于"业务规则"而不是"mock 怎么配置"。
 */
type Row = { email: string; success: boolean; ip: string | null; attemptedAt: Date };
let table: Row[] = [];

beforeEach(() => {
  table = [];
  mockCreate.mockReset();
  mockFindMany.mockReset();

  // create: 把行 push 进 table
  mockCreate.mockImplementation(async ({ data }: { data: Row }) => {
    table.push({
      email: data.email,
      success: data.success,
      ip: data.ip ?? null,
      attemptedAt: data.attemptedAt instanceof Date ? data.attemptedAt : new Date(),
    });
    return data;
  });

  // findMany: 按 where 简单过滤；只支持本模块用到的几个字段
  mockFindMany.mockImplementation(async ({ where, orderBy }: any) => {
    let rows = table.filter((r) => {
      if (where.email !== undefined && r.email !== where.email) return false;
      if (where.success !== undefined && r.success !== where.success) return false;
      if (where.attemptedAt?.gte && r.attemptedAt < where.attemptedAt.gte) return false;
      return true;
    });
    if (orderBy?.attemptedAt === "asc") {
      rows = [...rows].sort((a, b) => a.attemptedAt.getTime() - b.attemptedAt.getTime());
    }
    return rows.map((r) => ({ attemptedAt: r.attemptedAt }));
  });
});

/** 直接往内存表里塞一行（绕过 recordAttempt，方便构造历史时间戳） */
function seed(email: string, success: boolean, attemptedAt: Date, ip: string | null = null) {
  table.push({ email: email.toLowerCase(), success, ip, attemptedAt });
}

describe("auth-lockout: getLockoutMs", () => {
  it("无失败记录时返回 0（未锁）", async () => {
    expect(await getLockoutMs("user@example.com")).toBe(0);
  });

  it("窗口内失败数 < 阈值时返回 0", async () => {
    const now = Date.now();
    for (let i = 0; i < LOCKOUT_THRESHOLD - 1; i++) {
      seed("user@example.com", false, new Date(now - 1000 * (i + 1)));
    }
    expect(await getLockoutMs("user@example.com", now)).toBe(0);
  });

  it("窗口内连续 5 次失败触发锁定，剩余毫秒 > 0", async () => {
    const now = Date.now();
    // 5 次失败，集中在最近 4 秒内
    for (let i = 0; i < LOCKOUT_THRESHOLD; i++) {
      seed("user@example.com", false, new Date(now - 1000 * i));
    }
    const remaining = await getLockoutMs("user@example.com", now);
    expect(remaining).toBeGreaterThan(0);
    // 最早失败距离 now 4 秒，所以剩余 ≈ 15min - 4s
    expect(remaining).toBeGreaterThan(LOCKOUT_WINDOW_MS - 5000);
    expect(remaining).toBeLessThanOrEqual(LOCKOUT_WINDOW_MS);
  });

  it("窗口外的失败不计入：9 次失败但 6 次在 16 分钟前 → 不锁", async () => {
    const now = Date.now();
    // 6 次老失败（窗口外）
    for (let i = 0; i < 6; i++) {
      seed("user@example.com", false, new Date(now - 16 * 60 * 1000 - i * 1000));
    }
    // 3 次窗口内失败，不到阈值
    for (let i = 0; i < 3; i++) {
      seed("user@example.com", false, new Date(now - i * 1000));
    }
    expect(await getLockoutMs("user@example.com", now)).toBe(0);
  });

  it("锁定后等 15 分钟，从最早失败起算的窗口滑过 → 解锁", async () => {
    const now = Date.now();
    // 5 次失败，第一次发生在 t0
    const t0 = now;
    for (let i = 0; i < LOCKOUT_THRESHOLD; i++) {
      seed("user@example.com", false, new Date(t0 + i * 100));
    }
    // 锁定期间
    expect(await getLockoutMs("user@example.com", t0 + 1000)).toBeGreaterThan(0);
    // 整 15 分钟后（从最早一次失败 t0 起算）→ 0
    expect(await getLockoutMs("user@example.com", t0 + LOCKOUT_WINDOW_MS + 1)).toBe(0);
  });

  it("邮箱比较 case-insensitive：MixedCase 输入查到 lowercase 历史", async () => {
    const now = Date.now();
    for (let i = 0; i < LOCKOUT_THRESHOLD; i++) {
      seed("user@example.com", false, new Date(now - i * 100));
    }
    expect(await getLockoutMs("USER@Example.COM", now)).toBeGreaterThan(0);
  });
});

describe("auth-lockout: recordAttempt", () => {
  it("写一行到 loginAttempt，字段正确（成功）", async () => {
    await recordAttempt({ email: "user@example.com", ip: "1.2.3.4", success: true });
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        email: "user@example.com",
        ip: "1.2.3.4",
        success: true,
        failureReason: null,
      },
    });
  });

  it("写失败时携带 failureReason", async () => {
    await recordAttempt({
      email: "user@example.com",
      ip: "1.2.3.4",
      success: false,
      failureReason: "invalid_password",
    });
    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        email: "user@example.com",
        ip: "1.2.3.4",
        success: false,
        failureReason: "invalid_password",
      },
    });
  });

  it("ip 不传时存 null，且 getLockoutMs 不依赖 IP", async () => {
    await recordAttempt({ email: "user@example.com", success: false });
    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        email: "user@example.com",
        ip: null,
        success: false,
        failureReason: null,
      },
    });
    // 1 次失败远不到阈值，依然 0
    expect(await getLockoutMs("user@example.com")).toBe(0);
  });

  it("写表时邮箱被规范化为小写", async () => {
    await recordAttempt({ email: "USER@Example.COM", success: false });
    expect(mockCreate).toHaveBeenCalledWith({
      data: {
        email: "user@example.com",
        ip: null,
        success: false,
        failureReason: null,
      },
    });
  });
});
