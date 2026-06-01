import { describe, expect, it } from "vitest";
import {
  buildSampleCategories,
  buildSamplesPageData,
  countExpectedIssues,
  toSampleRow,
} from "./samplesPageModel";

describe("samplesPageModel", () => {
  it("counts expected issues from supported JSON shapes", () => {
    expect(countExpectedIssues(["a", "b"])).toBe(2);
    expect(countExpectedIssues({ issues: ["a", "b", "c"], ignored: true })).toBe(3);
    expect(countExpectedIssues({ high: 1, low: 2 })).toBe(2);
    expect(countExpectedIssues(null)).toBe(0);
    expect(countExpectedIssues("none")).toBe(0);
  });

  it("maps database samples to panel rows", () => {
    expect(
      toSampleRow({
        id: "sample-1",
        name: "Case A",
        category: "contract",
        storage_path: "samples/a.docx",
        expected_issues: { issues: ["missing", "vague"] },
        uploaded_by: "admin",
        uploaded_at: new Date("2026-05-31T01:02:03Z"),
      }),
    ).toEqual({
      id: "sample-1",
      name: "Case A",
      category: "contract",
      storage_path: "samples/a.docx",
      expected_issues_count: 2,
      uploaded_by: "admin",
      uploaded_at: "2026-05-31T01:02:03.000Z",
    });
  });

  it("builds category counts in first-seen order", () => {
    expect(
      buildSampleCategories([
        { category: "contract" },
        { category: "canteen" },
        { category: "contract" },
      ]),
    ).toEqual([
      { name: "contract", count: 2 },
      { name: "canteen", count: 1 },
    ]);
  });

  it("assembles rows and categories together", () => {
    const data = buildSamplesPageData([
      {
        id: "sample-1",
        name: "Case A",
        category: "contract",
        storage_path: "samples/a.docx",
        expected_issues: ["x"],
        uploaded_by: "admin",
        uploaded_at: new Date("2026-05-31T01:02:03Z"),
      },
      {
        id: "sample-2",
        name: "Case B",
        category: "contract",
        storage_path: "samples/b.docx",
        expected_issues: {},
        uploaded_by: "admin",
        uploaded_at: new Date("2026-05-31T02:03:04Z"),
      },
    ]);

    expect(data.rows.map((row) => row.id)).toEqual(["sample-1", "sample-2"]);
    expect(data.categories).toEqual([{ name: "contract", count: 2 }]);
  });
});
