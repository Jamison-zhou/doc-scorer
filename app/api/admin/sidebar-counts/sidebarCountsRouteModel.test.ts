import { describe, expect, it } from "vitest";
import {
  buildSidebarCountsBody,
  getSidebarCountsFallbackBody,
  getSidebarCountsSince,
  sidebarCountsCacheHeaders,
} from "./sidebarCountsRouteModel";

describe("admin sidebar-counts route model", () => {
  it("builds 30-day cutoff dates", () => {
    const now = Date.UTC(2026, 4, 31, 0, 0, 0);

    expect(getSidebarCountsSince(30, now).toISOString()).toBe("2026-05-01T00:00:00.000Z");
  });

  it("maps raw bigint rows into sidebar count response bodies", () => {
    expect(buildSidebarCountsBody({ users: 2n, runs: 3n, cases_draft: 4n })).toEqual({
      users: 2,
      runs: 3,
      casesDraft: 4,
    });
  });

  it("falls back to zeroes for missing rows and caught database errors", () => {
    expect(buildSidebarCountsBody(undefined)).toEqual(getSidebarCountsFallbackBody());
    expect(getSidebarCountsFallbackBody()).toEqual({ users: 0, runs: 0, casesDraft: 0 });
  });

  it("uses private short-lived cache headers", () => {
    expect(sidebarCountsCacheHeaders).toEqual({ "Cache-Control": "private, max-age=60" });
  });
});
