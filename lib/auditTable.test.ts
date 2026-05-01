import { describe, it, expect } from "vitest";
import { validateAuditCompleteness } from "./auditTable";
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
