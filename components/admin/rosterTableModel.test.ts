import { describe, expect, it } from "vitest";
import {
  buildRosterDepartments,
  buildRosterKpis,
  filterRosterRows,
  getRosterCounts,
  getRosterPagination,
  normalizeRosterSearch,
  parseRosterBatchRows,
  PAGE_SIZE,
  type RosterRow,
} from "./rosterTableModel";

function row(overrides: Partial<RosterRow> = {}): RosterRow {
  return {
    id: "row-1",
    department: "Sales",
    name: "Alice",
    is_active: true,
    created_at: "2026-05-31T08:00:00.000Z",
    user: null,
    ...overrides,
  };
}

describe("rosterTableModel", () => {
  it("normalizes search text and builds department options with counts", () => {
    const rows = [
      row({ id: "1", department: "B Dept" }),
      row({ id: "2", department: "A Dept" }),
      row({ id: "3", department: "B Dept" }),
    ];

    expect(normalizeRosterSearch(" Alice@EXAMPLE.com ")).toBe("alice@example.com");
    expect(buildRosterDepartments(rows)).toEqual([
      { name: "A Dept", count: 1 },
      { name: "B Dept", count: 2 },
    ]);
  });

  it("filters rows by status, department, and debounced search text", () => {
    const rows = [
      row({ id: "active-registered", department: "Sales", name: "Alice", is_active: true, user: { id: "u1", email: "alice@example.com", name: "Alice", last_login_at: null } }),
      row({ id: "inactive-unregistered", department: "Sales", name: "Bob", is_active: false, user: null }),
      row({ id: "active-unregistered", department: "Support", name: "Carol", is_active: true, user: null }),
    ];

    expect(filterRosterRows(rows, {
      statusFilter: "active",
      deptFilter: "all",
      searchDebounced: "",
    }).map((item) => item.id)).toEqual(["active-registered", "active-unregistered"]);

    expect(filterRosterRows(rows, {
      statusFilter: "unregistered",
      deptFilter: "Sales",
      searchDebounced: "bob",
    }).map((item) => item.id)).toEqual(["inactive-unregistered"]);
  });

  it("calculates counts, KPIs, and clamped pagination", () => {
    const rows = [
      row({ id: "1", is_active: true, user: { id: "u1", email: null, name: "Alice", last_login_at: null } }),
      row({ id: "2", is_active: false, user: null }),
      row({ id: "3", is_active: true, user: null }),
    ];

    expect(getRosterCounts(rows)).toEqual({ total: 3, active: 2, registered: 1 });
    expect(buildRosterKpis({ total: 3, active: 2, registered: 1 }).map((kpi) => kpi.v)).toEqual(["3", "2", "1"]);

    const manyRows = Array.from({ length: PAGE_SIZE + 3 }, (_, index) => row({ id: `r-${index}` }));
    const page = getRosterPagination(manyRows, 99);
    expect(page.totalPages).toBe(2);
    expect(page.safePage).toBe(2);
    expect(page.pageItems.map((item) => item.id)).toEqual(["r-20", "r-21", "r-22"]);
  });

  it("parses pasted roster rows from comma or tab separated text", () => {
    expect(parseRosterBatchRows([
      "Sales,Alice",
      "Support\tBob",
      "invalid only one column",
      "  Ops  ,  Carol  ",
      "",
    ].join("\n"))).toEqual([
      { department: "Sales", name: "Alice" },
      { department: "Support", name: "Bob" },
      { department: "Ops", name: "Carol" },
    ]);
  });
});
