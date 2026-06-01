import { describe, expect, it } from "vitest";
import {
  buildDepartmentsBody,
  buildDepartmentsNoStoreHeaders,
  buildDepartmentsQuery,
  buildDepartmentsRateLimitBody,
  buildDepartmentsRateLimitHeaders,
  getDepartmentsClientIp,
  getDepartmentsRateLimitKey,
} from "./departmentsRouteModel";

describe("departmentsRouteModel", () => {
  it("parses the client IP from forwarded headers", () => {
    expect(getDepartmentsClientIp(" 1.1.1.1, 2.2.2.2 ")).toBe("1.1.1.1");
    expect(getDepartmentsClientIp(null)).toBe("unknown");
    expect(getDepartmentsRateLimitKey("1.1.1.1")).toBe("departments:1.1.1.1");
  });

  it("builds rate-limit response body and headers", () => {
    expect(buildDepartmentsRateLimitBody()).toEqual({
      error: "RATE_LIMITED",
      message: "请求过于频繁，请稍后再试",
    });
    expect(buildDepartmentsRateLimitHeaders(2500)).toEqual({ "Retry-After": "3" });
  });

  it("builds the active department query", () => {
    expect(buildDepartmentsQuery()).toEqual({
      where: { is_active: true },
      distinct: ["department"],
      select: { department: true },
      orderBy: { department: "asc" },
    });
  });

  it("builds no-store headers and departments body", () => {
    expect(buildDepartmentsNoStoreHeaders()).toEqual({ "Cache-Control": "no-store" });
    expect(buildDepartmentsBody([{ department: "研发" }, { department: "销售" }])).toEqual({
      departments: ["研发", "销售"],
    });
  });
});
