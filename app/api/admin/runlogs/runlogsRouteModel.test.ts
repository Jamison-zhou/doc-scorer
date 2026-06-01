import { describe, expect, it } from "vitest";
import {
  RUNLOG_EXPORT_MAX,
  buildRunlogsCsv,
  buildRunlogsExportHeaders,
  buildRunlogsStatsBody,
  csvEscapeRunlogValue,
  getRunlogsStatsSince,
  serializeRunlogRow,
  statsCacheHeaders,
} from "./runlogsRouteModel";

describe("admin runlogs route model", () => {
  it("serializes runlog rows for the list API", () => {
    const row = serializeRunlogRow({
      id: "run-1",
      started_at: new Date("2026-05-01T00:00:00.000Z"),
      completed_at: null,
      status: "running",
      high_count: 1,
      mid_count: 2,
      low_count: 3,
      llm_calls: 4,
      total_tokens_input: 100,
      total_tokens_output: 20,
      error_message: null,
      version_number: 2,
      verification_report: { ok: true },
      score: 88,
      grade: "B",
      user: { id: "u1", name: "Alice", email: "a@example.com" },
      file: { filename: "需求.docx" },
    });

    expect(row).toMatchObject({
      id: "run-1",
      started_at: "2026-05-01T00:00:00.000Z",
      completed_at: null,
      user_name: "Alice",
      user_email: "a@example.com",
      user_id: "u1",
      filename: "需求.docx",
      verification_report: true,
      tokens_input: 100,
      tokens_output: 20,
    });
  });

  it("escapes CSV values and protects against formula injection", () => {
    expect(csvEscapeRunlogValue(null)).toBe("");
    expect(csvEscapeRunlogValue("plain")).toBe("plain");
    expect(csvEscapeRunlogValue("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(csvEscapeRunlogValue('a,"b"')).toBe('"a,""b"""');
  });

  it("builds CSV exports with BOM, headers, elapsed seconds, and user labels", () => {
    const csv = buildRunlogsCsv([
      {
        id: "run-1",
        status: "completed",
        started_at: new Date("2026-05-01T00:00:00.000Z"),
        completed_at: new Date("2026-05-01T00:00:02.500Z"),
        total_issues: 3,
        high_count: 1,
        mid_count: 1,
        low_count: 1,
        llm_calls: 2,
        total_tokens_input: 100,
        total_tokens_output: 20,
        error_message: null,
        file: { filename: "需求.docx", size: 2048 },
        user: { name: "Alice", email: "a@example.com" },
      },
    ]);

    expect(csv.startsWith("\uFEFFrun_id,status,started_at")).toBe(true);
    expect(csv).toContain("2.5");
    expect(csv).toContain("需求.docx");
    expect(csv).toContain("Alice<a@example.com>");
  });

  it("builds export headers and keeps the export limit explicit", () => {
    expect(RUNLOG_EXPORT_MAX).toBe(5000);
    expect(buildRunlogsExportHeaders(new Date("2026-05-31T12:00:00.000Z"))).toEqual({
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="runlogs-2026-05-31.csv"',
    });
  });

  it("builds stats cutoff dates, percentiles, fail rates, providers, and cache headers", () => {
    const now = Date.UTC(2026, 4, 31, 0, 0, 0);

    expect(getRunlogsStatsSince(30, now).toISOString()).toBe("2026-05-01T00:00:00.000Z");
    expect(statsCacheHeaders).toEqual({ "Cache-Control": "private, max-age=60" });
    expect(
      buildRunlogsStatsBody({
        total: 4,
        failed: 1,
        completedRuns: [
          { started_at: new Date("2026-05-01T00:00:00.000Z"), completed_at: new Date("2026-05-01T00:00:01.000Z") },
          { started_at: new Date("2026-05-01T00:00:00.000Z"), completed_at: new Date("2026-05-01T00:00:03.000Z") },
          { started_at: new Date("2026-05-01T00:00:00.000Z"), completed_at: new Date("2026-05-01T00:00:05.000Z") },
        ],
        tokenSums: { tokens_input: 10, tokens_output: 5 },
      }),
    ).toEqual({
      total: 4,
      p50: 3000,
      p95: 5000,
      p99: 5000,
      failRate: 25,
      providers: [{ name: "all", tIn: 10, tOut: 5 }],
    });
  });
});
