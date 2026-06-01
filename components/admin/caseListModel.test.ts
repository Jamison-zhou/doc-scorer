import { describe, expect, it } from "vitest";
import {
  buildCaseListApiQueryString,
  buildCaseListKpis,
  buildCaseListUrlQueryString,
  getCaseListOutcomeLabel,
  getCaseListOutcomeTagClass,
  isCaseListInitialRequest,
  mapCaseListApiItems,
  parseCaseListHasSolutionFilter,
  parseCaseListOutcomeFilter,
  relativeCaseTime,
  type CaseListApiItem,
} from "./caseListModel";

describe("caseListModel", () => {
  it("parses invalid URL filter values back to defaults", () => {
    expect(parseCaseListOutcomeFilter("standard")).toBe("standard");
    expect(parseCaseListOutcomeFilter("unknown")).toBe("all");
    expect(parseCaseListOutcomeFilter(null)).toBe("all");

    expect(parseCaseListHasSolutionFilter("yes")).toBe("yes");
    expect(parseCaseListHasSolutionFilter("no")).toBe("no");
    expect(parseCaseListHasSolutionFilter("true")).toBe("all");
    expect(parseCaseListHasSolutionFilter(null)).toBe("all");
  });

  it("builds the shareable browser query string from visible filters", () => {
    expect(buildCaseListUrlQueryString({
      outcomeFilter: "all",
      searchDebounced: "",
      hasSolution: "all",
      showArchived: false,
    })).toBe("");

    expect(buildCaseListUrlQueryString({
      outcomeFilter: "custom",
      searchDebounced: "case title",
      hasSolution: "no",
      showArchived: true,
    })).toBe("outcome=custom&q=case+title&hasSol=no&archived=1");
  });

  it("builds the API query string with server-side filter names", () => {
    expect(buildCaseListApiQueryString({
      outcomeFilter: "standard",
      searchDebounced: "case title",
      hasSolution: "yes",
      showArchived: true,
      standardModuleId: "module-1",
      pageSize: 25,
      page: 3,
    })).toBe(
      "outcome=standard&search=case+title&hasSolution=true&showArchived=true&standardModuleId=module-1&pageSize=25&page=3",
    );
  });

  it("detects when the initial server payload can be reused", () => {
    expect(isCaseListInitialRequest({
      outcomeFilter: "all",
      searchDebounced: "",
      hasSolution: "all",
      showArchived: false,
      standardModuleId: null,
      page: 1,
    })).toBe(true);

    expect(isCaseListInitialRequest({
      outcomeFilter: "all",
      searchDebounced: "",
      hasSolution: "all",
      showArchived: false,
      standardModuleId: null,
      page: 2,
    })).toBe(false);
  });

  it("maps API items into list rows with derived solution and run flags", () => {
    const items: CaseListApiItem[] = [
      {
        id: "case-1",
        title: "Case 1",
        client_name: "Client",
        industry_tag: "finance",
        outcome: "standard",
        source: "auto",
        created_at: "2026-05-31T08:00:00.000Z",
        updated_at: "2026-05-31T09:00:00.000Z",
        last_accessed_at: null,
        archived_at: null,
        solution_id: "solution-1",
        requirement_run_id: null,
        reviewer: null,
        owner: { id: "user-1", name: "Owner", email: null },
      },
    ];

    expect(mapCaseListApiItems(items)).toEqual([
      {
        id: "case-1",
        title: "Case 1",
        client_name: "Client",
        industry_tag: "finance",
        outcome: "standard",
        source: "auto",
        created_at: "2026-05-31T08:00:00.000Z",
        updated_at: "2026-05-31T09:00:00.000Z",
        last_accessed_at: null,
        archived_at: null,
        has_solution: true,
        has_run: false,
        reviewer: null,
        owner: { id: "user-1", name: "Owner", email: null },
        standard_module: null,
      },
    ]);
  });

  it("builds KPI cards and outcome display metadata", () => {
    const kpis = buildCaseListKpis({ all: 10, standard: 4, custom: 3, draft: 2, failed: 1 });

    expect(kpis.map((kpi) => kpi.v)).toEqual(["10", "4", "3", "2", "1"]);
    expect(kpis[1].unit).toContain("40%");
    expect(getCaseListOutcomeLabel("all")).toBeTruthy();
    expect(getCaseListOutcomeLabel("failed")).toBeTruthy();
    expect(getCaseListOutcomeTagClass("custom")).toBe("at-tag-mid");
  });

  it("keeps relative case time deterministic for tests", () => {
    const nowMs = new Date("2026-05-31T10:00:00.000Z").getTime();

    expect(relativeCaseTime("2026-05-31T09:00:00.000Z", nowMs)).toContain("1");
  });
});
