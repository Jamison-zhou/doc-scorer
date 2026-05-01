import { describe, it, expect } from "vitest";
import { validateAuditCompleteness, scoreFromAudit, REQ_CHECKLIST, GLOBAL_CHECKLIST } from "./auditTable";
import type { AuditEntry } from "./types";

const buildCompleteAudit = (n: number): AuditEntry[] => {
  const out: AuditEntry[] = [];
  for (let seq = 1; seq <= n; seq++) {
    for (const c of ["#1","#2","#3","#4","#5","#6","#7","#8","#9","#10","#11","#12","#13"]) {
      out.push({ seq, checklist: c, verdict: "pass", evidence: "test" });
    }
  }
  for (const c of ["#G","#H","#I","#J","#K"]) {
    out.push({ seq: 0, checklist: c, verdict: "pass", evidence: "test" });
  }
  return out;
};

describe("validateAuditCompleteness", () => {
  it("N=2 完整 31 行 → ok", () => {
    const audit = buildCompleteAudit(2);
    const r = validateAuditCompleteness(audit, 2);
    expect(r.ok).toBe(true);
    expect(r.missing).toEqual([]);
    expect(r.extra).toEqual([]);
    expect(r.invalid).toEqual([]);
  });

  it("N=0 时只允许全局 5 行 → 5 行 ok", () => {
    const audit: AuditEntry[] = ["#G","#H","#I","#J","#K"].map(c => ({
      seq: 0, checklist: c, verdict: "pass", evidence: ""
    }));
    expect(validateAuditCompleteness(audit, 0).ok).toBe(true);
  });

  it("N=0 时 4 行 → missing 全局 1 项", () => {
    const audit: AuditEntry[] = ["#G","#H","#I","#J"].map(c => ({
      seq: 0, checklist: c, verdict: "pass", evidence: ""
    }));
    const r = validateAuditCompleteness(audit, 0);
    expect(r.ok).toBe(false);
    expect(r.missing).toContain("(seq=0,#K)");
  });

  it("缺 (seq=1, #5) 一行 → missing=1", () => {
    const audit = buildCompleteAudit(2).filter(
      e => !(e.seq === 1 && e.checklist === "#5")
    );
    const r = validateAuditCompleteness(audit, 2);
    expect(r.ok).toBe(false);
    expect(r.missing).toEqual(["(seq=1,#5)"]);
  });

  it("多 (seq=3, #1)（seq 越界 N=2） → extra=1", () => {
    const audit = buildCompleteAudit(2);
    audit.push({ seq: 3, checklist: "#1", verdict: "pass", evidence: "" });
    const r = validateAuditCompleteness(audit, 2);
    expect(r.ok).toBe(false);
    expect(r.extra.some(s => s.includes("seq=3"))).toBe(true);
  });

  it("verdict 是大写 'Pass' → invalid=1", () => {
    const audit = buildCompleteAudit(2);
    (audit[0] as { verdict: string }).verdict = "Pass";
    const r = validateAuditCompleteness(audit, 2);
    expect(r.ok).toBe(false);
    expect(r.invalid.length).toBe(1);
  });

  it("verdict 是 'ok'（无效枚举） → invalid=1", () => {
    const audit = buildCompleteAudit(1);
    (audit[0] as { verdict: string }).verdict = "ok";
    const r = validateAuditCompleteness(audit, 1);
    expect(r.invalid.length).toBe(1);
  });

  it("checklist 是 '#14'（超出闭集） → extra=1", () => {
    const audit = buildCompleteAudit(2);
    audit.push({ seq: 1, checklist: "#14", verdict: "pass", evidence: "" });
    const r = validateAuditCompleteness(audit, 2);
    expect(r.ok).toBe(false);
    expect(r.extra.some(s => s.includes("#14"))).toBe(true);
  });

  it("同一 (seq, checklist) 重复 2 次 → extra=1", () => {
    const audit = buildCompleteAudit(2);
    audit.push({ seq: 1, checklist: "#1", verdict: "pass", evidence: "dup" });
    const r = validateAuditCompleteness(audit, 2);
    expect(r.extra.some(s => s.includes("seq=1") && s.includes("#1"))).toBe(true);
  });

  it("audit 完全为空 → 全部 missing", () => {
    const r = validateAuditCompleteness([], 2);
    expect(r.ok).toBe(false);
    expect(r.missing.length).toBe(2 * 13 + 5);
  });
});

const allPass = (n: number): AuditEntry[] => {
  const out: AuditEntry[] = [];
  for (let seq = 1; seq <= n; seq++) {
    for (const c of REQ_CHECKLIST) out.push({ seq, checklist: c, verdict: "pass", evidence: "" });
  }
  for (const c of GLOBAL_CHECKLIST) out.push({ seq: 0, checklist: c, verdict: "pass", evidence: "" });
  return out;
};
const allFail = (n: number): AuditEntry[] => allPass(n).map(e => ({ ...e, verdict: "fail" as const }));
const allNa   = (n: number): AuditEntry[] => allPass(n).map(e => ({ ...e, verdict: "n-a" as const }));

describe("scoreFromAudit", () => {
  it("全 pass → 100 分 S/优秀", () => {
    const r = scoreFromAudit(allPass(2), 2);
    expect(r.total_score).toBe(100);
    expect(r.grade).toBe("S");
    expect(r.grade_label).toBe("优秀");
  });

  it("全 fail → 0 分 C/不合格", () => {
    const r = scoreFromAudit(allFail(2), 2);
    expect(r.total_score).toBe(0);
    expect(r.grade).toBe("C");
    expect(r.grade_label).toBe("不合格");
  });

  it("全 n-a → 100 分（每维度 max）", () => {
    const r = scoreFromAudit(allNa(2), 2);
    expect(r.total_score).toBe(100);
    expect(r.dimensions[0].score).toBe(30);
    expect(r.dimensions[1].score).toBe(35);
    expect(r.dimensions[2].score).toBe(20);
    expect(r.dimensions[3].score).toBe(15);
  });

  it("维度 1 全 fail，其他全 pass → 70 分", () => {
    const a = allPass(2);
    a.forEach(e => {
      if (["#1","#2","#3","#4"].includes(e.checklist)) e.verdict = "fail";
    });
    expect(scoreFromAudit(a, 2).total_score).toBe(70);
  });

  it("取整：35 × 9/11 = 28.6 → 29（spec §4.3 Run 1 D2）", () => {
    const a = allPass(2);
    a.forEach(e => {
      if (e.seq > 0 && e.checklist === "#6") e.verdict = "fail";
    });
    expect(scoreFromAudit(a, 2).dimensions[1].score).toBe(29);
  });

  it("取整：35 × 8/11 = 25.45 → 25", () => {
    const a = allPass(2);
    a.forEach(e => {
      if (e.seq > 0 && (e.checklist === "#6" || (e.seq === 1 && e.checklist === "#5"))) e.verdict = "fail";
    });
    expect(scoreFromAudit(a, 2).dimensions[1].score).toBe(25);
  });

  it("混合 pass/fail/n-a：D4 4 pass / 1 fail / 2 n-a → 15×4/5=12", () => {
    const a = allPass(2);
    a.forEach(e => {
      if (e.seq === 1 && e.checklist === "#7") e.verdict = "fail";
      if (e.checklist === "#9") e.verdict = "n-a";
    });
    expect(scoreFromAudit(a, 2).dimensions[3].score).toBe(12);
  });

  it("N=0 特殊处理 → total_score = 0（spec §4.5）", () => {
    const a: AuditEntry[] = GLOBAL_CHECKLIST.map(c => ({
      seq: 0, checklist: c, verdict: "pass", evidence: ""
    }));
    expect(scoreFromAudit(a, 0).total_score).toBe(0);
  });

  it("dimensions[].comment 模板：'X 项 Y pass / Z fail / W n-a'", () => {
    const a = allPass(2);
    a.forEach(e => { if (e.seq > 0 && e.checklist === "#6") e.verdict = "fail"; });
    const r = scoreFromAudit(a, 2);
    expect(r.dimensions[1].comment).toBe("11 项 9 pass / 2 fail / 0 n-a");
  });
});

import { synthesizeVerdict } from "./auditTable";

const dummyScoring = (total: number) => ({
  total_score: total,
  grade: total >= 60 ? "B" as const : "C" as const,
  grade_label: total >= 60 ? "及格" as const : "不合格" as const,
  dimensions: [],
});

describe("synthesizeVerdict", () => {
  it("正常分数 + 非空 qualitative", () => {
    expect(synthesizeVerdict(dummyScoring(39), "缺操作主体")).toBe(
      "总分 39 分，不合格。缺操作主体"
    );
  });

  it("满分 + 空 qualitative → 仅数字部分", () => {
    expect(synthesizeVerdict({ ...dummyScoring(100), grade: "S", grade_label: "优秀" }, "")).toBe(
      "总分 100 分，优秀。"
    );
  });

  it("0 分 + 非空 qualitative", () => {
    expect(synthesizeVerdict(dummyScoring(0), "全部 fail")).toBe(
      "总分 0 分，不合格。全部 fail"
    );
  });

  it("qualitative 全空白 → 等同空字符串", () => {
    expect(synthesizeVerdict(dummyScoring(70), "   \t\n  ")).toBe(
      "总分 70 分，及格。"
    );
  });

  it("qualitative 含 '总分 XX 分' → 软校验丢弃 qualitative", () => {
    expect(synthesizeVerdict(dummyScoring(50), "总分 80 分，A 等级")).toBe(
      "总分 50 分，不合格。"
    );
  });

  it("qualitative 含 'S/A/B/C 等级'关键词 → 软校验丢弃", () => {
    expect(synthesizeVerdict(dummyScoring(50), "评级 A 良好")).toBe(
      "总分 50 分，不合格。"
    );
  });

  it("qualitative 含 '不合格' 等级用词 → 软校验丢弃", () => {
    expect(synthesizeVerdict(dummyScoring(50), "整体不合格，建议返工")).toBe(
      "总分 50 分，不合格。"
    );
  });
});

import { deriveIssuesFromAudit } from "./auditTable";

describe("deriveIssuesFromAudit", () => {
  it("1 fail → 1 issue（含 seq / checklist_item / problem=evidence）", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "fail", evidence: "原文未指定主体" },
    ];
    const out = deriveIssuesFromAudit(a);
    expect(out).toHaveLength(1);
    expect(out[0]).toEqual({ seq: 1, checklist_item: "#1", problem: "原文未指定主体" });
  });

  it("5 pass + 3 fail → 3 issues", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "pass", evidence: "" },
      { seq: 1, checklist: "#2", verdict: "fail", evidence: "f2" },
      { seq: 1, checklist: "#3", verdict: "pass", evidence: "" },
      { seq: 1, checklist: "#4", verdict: "fail", evidence: "f4" },
      { seq: 1, checklist: "#5", verdict: "pass", evidence: "" },
      { seq: 2, checklist: "#1", verdict: "pass", evidence: "" },
      { seq: 2, checklist: "#2", verdict: "fail", evidence: "f2b" },
      { seq: 2, checklist: "#3", verdict: "pass", evidence: "" },
    ];
    expect(deriveIssuesFromAudit(a)).toHaveLength(3);
  });

  it("全 pass → 空数组", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "pass", evidence: "" },
      { seq: 1, checklist: "#2", verdict: "n-a", evidence: "" },
    ];
    expect(deriveIssuesFromAudit(a)).toEqual([]);
  });
});

import { reconcileAuditAndIssues } from "./auditTable";
import type { Issue } from "./types";

const mkIssue = (overrides: Partial<Issue> = {}): Issue => ({
  seq: 1, type: "ambiguity", priority: "高",
  quote: "", problem: "", rewrite: "",
  ...overrides,
});

describe("reconcileAuditAndIssues", () => {
  it("audit 3 fail, issues 3 条对应 → ok", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "fail", evidence: "" },
      { seq: 1, checklist: "#2", verdict: "fail", evidence: "" },
      { seq: 2, checklist: "#1", verdict: "fail", evidence: "" },
    ];
    const issues = [
      mkIssue({ seq: 1, checklist_item: "#1" }),
      mkIssue({ seq: 1, checklist_item: "#2" }),
      mkIssue({ seq: 2, checklist_item: "#1" }),
    ];
    const r = reconcileAuditAndIssues(a, issues);
    expect(r.ok).toBe(true);
    expect(r.missingIssues).toHaveLength(0);
    expect(r.orphanIssues).toHaveLength(0);
  });

  it("audit 3 fail, issues 2 条 → missingIssues=1", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "fail", evidence: "f1" },
      { seq: 1, checklist: "#2", verdict: "fail", evidence: "f2" },
      { seq: 2, checklist: "#1", verdict: "fail", evidence: "f3" },
    ];
    const issues = [
      mkIssue({ seq: 1, checklist_item: "#1" }),
      mkIssue({ seq: 1, checklist_item: "#2" }),
    ];
    const r = reconcileAuditAndIssues(a, issues);
    expect(r.ok).toBe(false);
    expect(r.missingIssues).toHaveLength(1);
    expect(r.missingIssues[0].seq).toBe(2);
  });

  it("audit 3 fail, issues 4 条 → orphanIssues=1", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "fail", evidence: "" },
      { seq: 1, checklist: "#2", verdict: "fail", evidence: "" },
      { seq: 2, checklist: "#1", verdict: "fail", evidence: "" },
    ];
    const issues = [
      mkIssue({ seq: 1, checklist_item: "#1" }),
      mkIssue({ seq: 1, checklist_item: "#2" }),
      mkIssue({ seq: 2, checklist_item: "#1" }),
      mkIssue({ seq: 999, checklist_item: "#1" }),
    ];
    const r = reconcileAuditAndIssues(a, issues);
    expect(r.orphanIssues).toHaveLength(1);
    expect(r.orphanIssues[0].seq).toBe(999);
  });

  it("issue.checklist_item 缺失但 problem 文本能反查 audit.evidence → ok", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "fail", evidence: "操作主体不明" },
    ];
    const issues = [
      mkIssue({ seq: 1, problem: "操作主体不明", checklist_item: undefined }),
    ];
    const r = reconcileAuditAndIssues(a, issues);
    expect(r.ok).toBe(true);
  });

  it("issue.checklist_item 缺失且无法匹配 → orphanIssues=1", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "fail", evidence: "X" },
    ];
    const issues = [
      mkIssue({ seq: 1, problem: "完全无关的 problem 文本", checklist_item: undefined }),
    ];
    const r = reconcileAuditAndIssues(a, issues);
    expect(r.orphanIssues).toHaveLength(1);
  });
});

import { syncAuditAfterIssueDrop } from "./auditTable";

describe("syncAuditAfterIssueDrop", () => {
  it("剔除 1 issue（含 checklist_item）→ 精确匹配，对应 audit 行 fail → pass", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "fail", evidence: "x" },
      { seq: 1, checklist: "#2", verdict: "fail", evidence: "y" },
    ];
    const dropped = [mkIssue({ seq: 1, checklist_item: "#1" })];
    const out = syncAuditAfterIssueDrop(a, dropped);
    expect(out.find(r => r.seq === 1 && r.checklist === "#1")?.verdict).toBe("pass");
    expect(out.find(r => r.seq === 1 && r.checklist === "#2")?.verdict).toBe("fail");
  });

  it("剔除 issue 没 checklist_item 但 problem 文本能反查 → 模糊匹配翻 pass", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "fail", evidence: "操作主体不明" },
    ];
    const dropped = [mkIssue({ seq: 1, problem: "操作主体不明", checklist_item: undefined })];
    const out = syncAuditAfterIssueDrop(a, dropped);
    expect(out[0].verdict).toBe("pass");
  });

  it("剔除 issue 无法匹配 → 原样返回（不翻 pass）", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "fail", evidence: "X" },
    ];
    const dropped = [mkIssue({ seq: 999, checklist_item: "#1" })];
    const out = syncAuditAfterIssueDrop(a, dropped);
    expect(out[0].verdict).toBe("fail");
  });

  it("剔除 1 issue 但 audit 已经是 pass（防御性）→ 原样返回不重复改", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "pass", evidence: "" },
    ];
    const dropped = [mkIssue({ seq: 1, checklist_item: "#1" })];
    const out = syncAuditAfterIssueDrop(a, dropped);
    expect(out[0].verdict).toBe("pass");
  });

  it("syncAfterDrop 之后立刻 reconcile → ok", () => {
    const a: AuditEntry[] = [
      { seq: 1, checklist: "#1", verdict: "fail", evidence: "" },
      { seq: 1, checklist: "#2", verdict: "fail", evidence: "" },
    ];
    const dropped = [mkIssue({ seq: 1, checklist_item: "#1" })];
    const synced = syncAuditAfterIssueDrop(a, dropped);
    const remaining = [mkIssue({ seq: 1, checklist_item: "#2" })];
    const r = reconcileAuditAndIssues(synced, remaining);
    expect(r.ok).toBe(true);
  });
});

import { padMissingAuditRowsAsFail } from "./auditTable";

describe("padMissingAuditRowsAsFail", () => {
  it("N=2 但 AI 只输出 25 行 → padded 后 31 行；缺的 6 行 verdict=fail", () => {
    const a = buildCompleteAudit(2).slice(0, 25);
    const r = validateAuditCompleteness(a, 2);
    const padded = padMissingAuditRowsAsFail(a, 2, r.missing);
    expect(padded).toHaveLength(31);
    const newRows = padded.slice(25);
    expect(newRows.every(row => row.verdict === "fail")).toBe(true);
    expect(newRows.every(row => row.evidence.includes("AI 未输出"))).toBe(true);
  });

  it("audit 完全为空 → padded 31 行全 fail", () => {
    const r = validateAuditCompleteness([], 2);
    const padded = padMissingAuditRowsAsFail([], 2, r.missing);
    expect(padded).toHaveLength(31);
    expect(padded.every(row => row.verdict === "fail")).toBe(true);
    expect(scoreFromAudit(padded, 2).total_score).toBe(0);
  });

  it("已有 31 行（complete）→ 原样返回", () => {
    const a = buildCompleteAudit(2);
    const padded = padMissingAuditRowsAsFail(a, 2, []);
    expect(padded).toEqual(a);
  });

  it("重复调用 idempotent（pad 后再 pad 不会再补）", () => {
    const a = buildCompleteAudit(2).slice(0, 25);
    const r1 = validateAuditCompleteness(a, 2);
    const padded1 = padMissingAuditRowsAsFail(a, 2, r1.missing);
    const r2 = validateAuditCompleteness(padded1, 2);
    expect(r2.ok).toBe(true);
    const padded2 = padMissingAuditRowsAsFail(padded1, 2, r2.missing);
    expect(padded2).toHaveLength(31);
  });
});
