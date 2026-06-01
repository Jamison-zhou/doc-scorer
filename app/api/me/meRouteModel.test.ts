import { describe, expect, it } from "vitest";
import {
  buildMeNotFoundBody,
  buildMeResponse,
  buildMeUnauthorizedBody,
  mapUserPattern,
} from "./meRouteModel";

describe("me route model", () => {
  const user = {
    id: "user_1",
    name: "Alice",
    email: "alice@example.com",
    role: "presales",
  };

  it("builds small auth error bodies", () => {
    expect(buildMeUnauthorizedBody()).toEqual({ error: "UNAUTHORIZED" });
    expect(buildMeNotFoundBody()).toEqual({ error: "NOT_FOUND" });
  });

  it("maps user patterns with integer trend", () => {
    expect(mapUserPattern({
      category: "报表",
      hit_count: 12,
      last_30d_count: 9,
      prev_30d_count: 3,
    })).toEqual({
      category: "报表",
      hit_count: 12,
      last_30d_count: 9,
      prev_30d_count: 3,
      trend: 200,
    });

    expect(mapUserPattern({
      category: "支付",
      hit_count: 4,
      last_30d_count: 3,
      prev_30d_count: 0,
    }).trend).toBe(300);
  });

  it("builds the finite-quota me response", () => {
    const resetAt = new Date("2026-05-31T16:00:00.000Z");

    expect(buildMeResponse(
      user,
      { used: 4, limit: 10, resetAt },
      [{ category: "报表", hit_count: 12, last_30d_count: 9, prev_30d_count: 3 }],
    )).toEqual({
      id: "user_1",
      name: "Alice",
      email: "alice@example.com",
      role: "presales",
      quota: {
        used: 4,
        limit: 10,
        remaining: 6,
        resetAt: "2026-05-31T16:00:00.000Z",
      },
      patterns: [{
        category: "报表",
        hit_count: 12,
        last_30d_count: 9,
        prev_30d_count: 3,
        trend: 200,
      }],
    });
  });

  it("maps unlimited quota to null display fields", () => {
    const response = buildMeResponse(
      user,
      { used: 7, limit: Number.POSITIVE_INFINITY, resetAt: new Date("2026-05-31T16:00:00.000Z") },
      [],
    );

    expect(response.quota).toEqual({
      used: 7,
      limit: null,
      remaining: null,
      resetAt: "2026-05-31T16:00:00.000Z",
    });
  });
});

