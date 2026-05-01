# audit_table 重设计 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace AI-driven scoring with code-computed scoring backed by a dense `audit_table` (every requirement × 13 checklist items + 5 globals must produce a verdict). AI outputs only **content**; code synthesizes all numerical scoring fields.

**Architecture:** Add `AuditEntry` data type. Build `lib/auditTable.ts` with 7 pure functions (validate / score / synthesize verdict / derive issues / reconcile / sync drops / pad missing). Rewrite `SKILL.md` so AI no longer outputs `total_score` / `grade` / `dimensions` / `verdict`; instead AI outputs `audit_table` + `verdict_qualitative`. Score / rescore routes intercept AI output, call `scoreFromAudit`, synthesize the final `scoring` object, and return shape-compatible `FullResult` to the unchanged frontend. Graceful degradation: when AI returns incomplete `audit_table`, code pads missing rows as `fail` so score stays in `[0, 100]` and frontend renders normally.

**Tech Stack:** TypeScript, Next.js 14 App Router, Vitest 4, Moonshot Kimi v1-128k via OpenAI SDK.

**Spec:** `docs/superpowers/specs/2026-05-01-audit-table-redesign-design.md`

---

## File Structure

| Path | Action | Purpose |
|---|---|---|
| `lib/types.ts` | Modify | Add `AuditEntry` / `AuditVerdict`; add `audit_table?: AuditEntry[]` to `FullResult` |
| `lib/auditTable.ts` | Create | All audit-table logic: constants + 7 functions |
| `lib/auditTable.test.ts` | Create | 30+ vitest unit tests |
| `lib/runLog.ts` | Modify | Add `audit_row_count` / `audit_fail_count` / `audit_incomplete` to `RunLogSummary`; populate in `listRunLogs` |
| `lib/validateIssue.ts` | Modify | **Delete** `rescoreAfterValidation` and `gradeFromScore` (dead code in new architecture) |
| `lib/validateIssue.test.ts` | Modify | Delete tests for the two removed functions |
| `.skills/presales-full-review/SKILL.md` | Modify | Replace Step 5 with single paragraph; add audit_table requirement to Step 3; rewrite output schema; add 4 self-check items |
| `app/api/score/route.ts` | Modify | Replace existing validateIssue + scoring code with new audit-driven flow (steps A-E) |
| `app/api/rescore/route.ts` | Modify | Same as score route, but `reqCount` from `body.requirements.length` (not AI's extraction) |

**Boundaries:**
- `lib/auditTable.ts` is pure functions — no I/O, no Next.js, no OpenAI. Easy to test, easy to reuse.
- Routes are thin orchestrators: parse → call AI → call auditTable functions → assemble response.
- Frontend (`app/page.tsx`, `components/*.tsx`) is **untouched** — guaranteed by `FullResult.scoring` shape preservation.

---

## Task 1: Add AuditEntry types

**Files:**
- Modify: `lib/types.ts:1-79`

- [ ] **Step 1: Add `AuditVerdict` and `AuditEntry` types**

Edit `lib/types.ts`. After the existing `Issue` interface (line 35), insert:

```typescript
/* ---------- audit_table（13 项强制审查） ---------- */

export type AuditVerdict = "pass" | "fail" | "n-a";

/**
 * 一条审查行：(seq, checklist) 唯一定位一项审查结果。
 * - 每条需求产出 13 行（#1-#13）
 * - 全局产出 5 行（#G/#H/#I/#J/#K，seq=0）
 * 共 N×13+5 行，详见 spec §3.2。
 */
export interface AuditEntry {
  seq: number;          // 0 = 全局；正整数 = 对应需求 seq
  checklist: string;    // "#1"-"#13" / "#G"-"#K"
  verdict: AuditVerdict;
  evidence: string;     // ≤ 50 字符
}
```

- [ ] **Step 2: Add optional `audit_table` to `FullResult`**

In the same file, modify `FullResult` interface (currently line 67-78):

```typescript
export interface FullResult {
  extraction: Extraction;
  audit_table?: AuditEntry[];         // ← NEW: 旧 runlog 不带，可选
  scoring: Scoring;
  proposals: RequirementProposal[];
  meta?: {
    docLength?: number;
    clipped?: boolean;
    truncated?: boolean;
    model?: string;
    runId?: string;
  };
}
```

- [ ] **Step 3: Verify type compiles**

Run: `node scripts/with-node.cjs node_modules/typescript/bin/tsc --noEmit`
Expected: compiles cleanly (no new errors beyond any pre-existing baseline).

- [ ] **Step 4: Commit**

```bash
git add lib/types.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 1: 加 AuditEntry / AuditVerdict 类型 + FullResult.audit_table

为 audit_table 重设计铺路：定义稠密审查行的数据形状（pass/fail/n-a + evidence），
FullResult 加可选 audit_table 字段，旧 runlog 不带也兼容。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 2: Skeleton `lib/auditTable.ts` with constants

**Files:**
- Create: `lib/auditTable.ts`

- [ ] **Step 1: Create skeleton file with constants**

Create `lib/auditTable.ts`:

```typescript
/**
 * audit_table 处理模块——纯函数，无 I/O。
 *
 * 设计目标（spec §3-§7）：
 * - validateAuditCompleteness：校验 N×13+5 行覆盖率
 * - scoreFromAudit：从 audit 算 total_score / grade / dimensions
 * - synthesizeVerdict：合成 "总分 X 分，{label}。{qualitative}"
 * - deriveIssuesFromAudit：兜底用，从 audit.fail 派生最小 issue
 * - reconcileAuditAndIssues：双向 diff audit ↔ issues
 * - syncAuditAfterIssueDrop：剔除 issue 后把对应 audit 行翻 pass
 * - padMissingAuditRowsAsFail：降级路径，把 AI 漏填行补 fail
 */

import type { AuditEntry, AuditVerdict, Issue } from "./types";

/** 维度归属：每项清单只属于一个维度（spec §3.3） */
export const CHECKLIST_DIMENSION_MAP: Record<string, 1 | 2 | 3 | 4> = {
  // 维度 1：业务场景完整性
  "#1": 1, "#2": 1, "#3": 1, "#4": 1,
  // 维度 2：规则完整性
  "#5": 2, "#6": 2, "#12": 2, "#13": 2, "#G": 2, "#H": 2, "#I": 2,
  // 维度 3：操作步骤可执行性
  "#10": 3, "#11": 3, "#J": 3,
  // 维度 4：边界与异常处理
  "#7": 4, "#8": 4, "#9": 4, "#K": 4,
};

export const DIMENSION_MAX = { 1: 30, 2: 35, 3: 20, 4: 15 } as const;
export const DIMENSION_NAME = {
  1: "业务场景完整性",
  2: "规则完整性",
  3: "操作步骤可执行性",
  4: "边界与异常处理",
} as const;

/** 13 项需求级清单（每条需求重复） */
export const REQ_CHECKLIST: readonly string[] = [
  "#1", "#2", "#3", "#4", "#5", "#6", "#7", "#8", "#9",
  "#10", "#11", "#12", "#13",
];

/** 5 项全局清单（seq=0，整文档共一份） */
export const GLOBAL_CHECKLIST: readonly string[] = ["#G", "#H", "#I", "#J", "#K"];

/** 合法 verdict 枚举 */
export const VERDICT_VALUES: readonly AuditVerdict[] = ["pass", "fail", "n-a"];
```

- [ ] **Step 2: Verify file is syntactically valid**

Run: `node scripts/with-node.cjs node_modules/typescript/bin/tsc --noEmit`
Expected: compiles cleanly.

- [ ] **Step 3: Commit**

```bash
git add lib/auditTable.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 2: 建 lib/auditTable.ts 骨架 + 维度归属常量

CHECKLIST_DIMENSION_MAP / DIMENSION_MAX / DIMENSION_NAME / REQ_CHECKLIST /
GLOBAL_CHECKLIST / VERDICT_VALUES，按 spec §3.3 定义。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 3: `validateAuditCompleteness` (TDD)

**Files:**
- Modify: `lib/auditTable.ts`
- Create: `lib/auditTable.test.ts`

- [ ] **Step 1: Write failing tests**

Create `lib/auditTable.test.ts`:

```typescript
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- lib/auditTable.test.ts`
Expected: FAIL with "validateAuditCompleteness is not a function" or similar import error.

- [ ] **Step 3: Implement `validateAuditCompleteness`**

Append to `lib/auditTable.ts`:

```typescript
export interface AuditCompleteness {
  ok: boolean;
  missing: string[];   // 缺失的 (seq, checklist) 组合，格式 "(seq=N,#X)"
  extra: string[];     // 多余/越界的行
  invalid: string[];   // 字段非法（verdict 非枚举值等）
}

/**
 * 校验 audit_table 是否覆盖 N×13+5 行——完整性是 schema 硬约束。
 *
 * 检查项：
 * 1. 行数等于 N×13+5（隐含在 missing/extra 计算中）
 * 2. 每个 seq ∈ [1..N]，13 项 #1-#13 各出现 1 次
 * 3. 全局 5 项 #G-#K 各以 seq=0 出现 1 次
 * 4. checklist 是合法枚举（#1-#13 / #G-#K）
 * 5. verdict 是合法枚举（pass / fail / n-a）
 */
export function validateAuditCompleteness(
  audit: AuditEntry[],
  requirementCount: number,
): AuditCompleteness {
  const missing: string[] = [];
  const extra: string[] = [];
  const invalid: string[] = [];

  // 期望集合
  const expected = new Set<string>();
  for (let seq = 1; seq <= requirementCount; seq++) {
    for (const c of REQ_CHECKLIST) expected.add(`(seq=${seq},${c})`);
  }
  for (const c of GLOBAL_CHECKLIST) expected.add(`(seq=0,${c})`);

  // 实际见到的 (seq, checklist) 集合（同时检测重复）
  const seen = new Map<string, number>();
  for (const row of audit) {
    const key = `(seq=${row.seq},${row.checklist})`;
    seen.set(key, (seen.get(key) ?? 0) + 1);

    // 检查 verdict 合法性
    if (!VERDICT_VALUES.includes(row.verdict as AuditVerdict)) {
      invalid.push(`${key} verdict=${JSON.stringify(row.verdict)}`);
    }
  }

  // 算 missing：expected - seen
  for (const k of expected) {
    if (!seen.has(k)) missing.push(k);
  }
  // 算 extra：seen - expected（含越界 seq、越界 checklist、重复行）
  for (const [k, count] of seen.entries()) {
    if (!expected.has(k)) extra.push(k);
    else if (count > 1) extra.push(`${k} (重复 ${count} 次)`);
  }

  const ok = missing.length === 0 && extra.length === 0 && invalid.length === 0;
  return { ok, missing, extra, invalid };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- lib/auditTable.test.ts`
Expected: all 10 tests pass.

- [ ] **Step 5: Commit**

```bash
git add lib/auditTable.ts lib/auditTable.test.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 3: validateAuditCompleteness + 10 单测

校验 N×13+5 行覆盖率，区分 missing/extra/invalid 三类违规。
覆盖空 audit、N=0、越界 seq、大写 verdict、重复行等 case。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 4: `scoreFromAudit` (TDD)

**Files:**
- Modify: `lib/auditTable.ts`
- Modify: `lib/auditTable.test.ts`

- [ ] **Step 1: Write failing tests**

Append to `lib/auditTable.test.ts`:

```typescript
import { scoreFromAudit, REQ_CHECKLIST, GLOBAL_CHECKLIST } from "./auditTable";

const audit = (entries: Array<[number, string, "pass"|"fail"|"n-a"]>): AuditEntry[] =>
  entries.map(([seq, checklist, verdict]) => ({ seq, checklist, verdict, evidence: "" }));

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
    // D2: #5 #6 #12 #13 + #G #H #I = 11 行；让 #6 在两条需求都 fail = 2 fail
    a.forEach(e => {
      if (e.seq > 0 && e.checklist === "#6") e.verdict = "fail";
    });
    // 其他维度全 pass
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
    // D4: #7 #8 #9 (per req × 2) + #K (global) = 7 行
    // seq=1 #7 fail, seq=2 #7 pass, seq=1 #8 pass, seq=2 #8 pass, seq=1 #9 n-a, seq=2 #9 n-a, #K pass
    // applicable=5 (扣掉 2 个 n-a), pass=4, fail=1 → 15×4/5=12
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- lib/auditTable.test.ts`
Expected: FAIL on `scoreFromAudit` not exported.

- [ ] **Step 3: Implement `scoreFromAudit`**

Append to `lib/auditTable.ts`:

```typescript
export interface DimensionScore {
  name: string;
  score: number;
  max: number;
  pass: number;
  fail: number;
  na: number;
  comment: string;
}

export interface ScoringResult {
  total_score: number;
  grade: "S" | "A" | "B" | "C";
  grade_label: "优秀" | "良好" | "及格" | "不合格";
  dimensions: DimensionScore[];
}

/**
 * 从 audit_table 算分（spec §4.1）。
 * 公式：score(d) = round(max(d) × pass / (pass + fail))，n-a 排除分母；全 n-a → max。
 * N=0 特殊规则：所有维度强制 0 分（spec §4.5）。
 */
export function scoreFromAudit(
  audit: AuditEntry[],
  requirementCount: number,
): ScoringResult {
  // 按维度分桶
  const buckets = new Map<1 | 2 | 3 | 4, { pass: number; fail: number; na: number }>();
  for (const d of [1, 2, 3, 4] as const) {
    buckets.set(d, { pass: 0, fail: 0, na: 0 });
  }
  for (const row of audit) {
    const dim = CHECKLIST_DIMENSION_MAP[row.checklist];
    if (!dim) continue;
    const b = buckets.get(dim)!;
    if (row.verdict === "pass") b.pass++;
    else if (row.verdict === "fail") b.fail++;
    else if (row.verdict === "n-a") b.na++;
  }

  const dimensions: DimensionScore[] = [];
  let total = 0;
  for (const d of [1, 2, 3, 4] as const) {
    const b = buckets.get(d)!;
    const max = DIMENSION_MAX[d];
    const applicable = b.pass + b.fail;
    let score: number;
    if (requirementCount === 0) {
      score = 0;  // spec §4.5：N=0 时所有维度 0 分
    } else if (applicable === 0) {
      score = max;  // 全 n-a → 满分（D2）
    } else {
      score = Math.round((max * b.pass) / applicable);
    }
    total += score;
    dimensions.push({
      name: DIMENSION_NAME[d],
      score,
      max,
      pass: b.pass,
      fail: b.fail,
      na: b.na,
      comment: `${b.pass + b.fail + b.na} 项 ${b.pass} pass / ${b.fail} fail / ${b.na} n-a`,
    });
  }

  let grade: "S" | "A" | "B" | "C";
  let grade_label: "优秀" | "良好" | "及格" | "不合格";
  if (total >= 90) { grade = "S"; grade_label = "优秀"; }
  else if (total >= 75) { grade = "A"; grade_label = "良好"; }
  else if (total >= 60) { grade = "B"; grade_label = "及格"; }
  else { grade = "C"; grade_label = "不合格"; }

  return { total_score: total, grade, grade_label, dimensions };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- lib/auditTable.test.ts`
Expected: all `scoreFromAudit` tests pass (9 new + 10 prior).

- [ ] **Step 5: Commit**

```bash
git add lib/auditTable.ts lib/auditTable.test.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 4: scoreFromAudit + 9 单测

公式：score(d) = round(max × pass/(pass+fail))，n-a 排除分母；全 n-a → max；
N=0 时所有维度 0 分。覆盖取整边界（35×9/11=28.6 → 29 等）。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 5: `synthesizeVerdict` (TDD)

**Files:**
- Modify: `lib/auditTable.ts`
- Modify: `lib/auditTable.test.ts`

- [ ] **Step 1: Write failing tests**

Append to `lib/auditTable.test.ts`:

```typescript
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
      "总分 0 分,不合格。全部 fail".replace(",", "，")  // 中文逗号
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- lib/auditTable.test.ts -t synthesizeVerdict`
Expected: FAIL on import.

- [ ] **Step 3: Implement `synthesizeVerdict`**

Append to `lib/auditTable.ts`:

```typescript
/** 软校验：qualitative 中含数字+"分" 或评级关键词时，认定为违规，仅返回数字部分 */
const QUALITATIVE_BANNED_RE = /(总分\s*\d+\s*分|[SABC]\s*等级|评级\s*[SABC]|优秀|良好|及格|不合格)/;

/**
 * 合成最终 verdict（spec §3.5 / D16）。
 * 数字部分由代码生成，定性部分允许 AI flair（但不能含数字 / 等级，含则丢弃）。
 */
export function synthesizeVerdict(
  scoring: Pick<ScoringResult, "total_score" | "grade_label">,
  verdictQualitative: string,
): string {
  const numericPart = `总分 ${scoring.total_score} 分，${scoring.grade_label}。`;
  const trimmed = (verdictQualitative ?? "").trim();
  if (!trimmed) return numericPart;
  if (QUALITATIVE_BANNED_RE.test(trimmed)) return numericPart;
  return numericPart + trimmed;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- lib/auditTable.test.ts`
Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add lib/auditTable.ts lib/auditTable.test.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 5: synthesizeVerdict + 7 单测

合成 verdict = "总分 X 分，{label}。" + AI 的 verdict_qualitative。
qualitative 含数字+分 / 等级关键词时软校验丢弃，避免重复。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 6: `deriveIssuesFromAudit` (TDD)

**Files:**
- Modify: `lib/auditTable.ts`
- Modify: `lib/auditTable.test.ts`

- [ ] **Step 1: Write failing tests**

Append to `lib/auditTable.test.ts`:

```typescript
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- lib/auditTable.test.ts -t deriveIssuesFromAudit`
Expected: FAIL.

- [ ] **Step 3: Implement `deriveIssuesFromAudit`**

Append to `lib/auditTable.ts`:

```typescript
/**
 * 从 audit.fail 行派生最小 issue（兜底用，预期不走到）。
 * 仅返回 seq / checklist_item / problem=evidence；quote / rewrite 留空，由前端识别为"无引用"。
 */
export function deriveIssuesFromAudit(
  audit: AuditEntry[],
): Pick<Issue, "seq" | "checklist_item" | "problem">[] {
  return audit
    .filter(r => r.verdict === "fail")
    .map(r => ({ seq: r.seq, checklist_item: r.checklist, problem: r.evidence }));
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- lib/auditTable.test.ts`

- [ ] **Step 5: Commit**

```bash
git add lib/auditTable.ts lib/auditTable.test.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 6: deriveIssuesFromAudit + 3 单测

兜底函数：从 audit.fail 派生最小 issue（仅 seq/checklist_item/problem）。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 7: `reconcileAuditAndIssues` (TDD)

**Files:**
- Modify: `lib/auditTable.ts`
- Modify: `lib/auditTable.test.ts`

- [ ] **Step 1: Write failing tests**

Append to `lib/auditTable.test.ts`:

```typescript
import { reconcileAuditAndIssues } from "./auditTable";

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
      mkIssue({ seq: 999, checklist_item: "#1" }),  // 孤儿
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- lib/auditTable.test.ts -t reconcileAuditAndIssues`

- [ ] **Step 3: Implement `reconcileAuditAndIssues`**

Append to `lib/auditTable.ts`:

```typescript
export interface ReconcileResult {
  ok: boolean;
  warnings: string[];
  missingIssues: AuditEntry[];   // audit.fail 没对应 issue
  orphanIssues: Issue[];          // issues 没对应 audit.fail
}

/**
 * 双向 diff audit ↔ issues。
 * 匹配规则：
 *   - 优先 (seq, checklist_item) 精确匹配
 *   - issue.checklist_item 缺失时，按 (seq, problem 文本是否包含 audit.evidence) 模糊匹配
 */
export function reconcileAuditAndIssues(
  audit: AuditEntry[],
  issues: Issue[],
): ReconcileResult {
  const failRows = audit.filter(r => r.verdict === "fail");
  const matchedAuditKeys = new Set<string>();
  const orphanIssues: Issue[] = [];

  for (const issue of issues) {
    let matchedKey: string | null = null;
    if (issue.checklist_item) {
      const key = `(seq=${issue.seq},${issue.checklist_item})`;
      const found = failRows.find(r => `(seq=${r.seq},${r.checklist})` === key);
      if (found) matchedKey = key;
    } else {
      // 模糊匹配：(seq, problem 包含 evidence)
      const found = failRows.find(
        r => r.seq === issue.seq &&
             r.evidence.length > 0 &&
             issue.problem.includes(r.evidence)
      );
      if (found) matchedKey = `(seq=${found.seq},${found.checklist})`;
    }
    if (matchedKey) matchedAuditKeys.add(matchedKey);
    else orphanIssues.push(issue);
  }

  const missingIssues: AuditEntry[] = failRows.filter(
    r => !matchedAuditKeys.has(`(seq=${r.seq},${r.checklist})`)
  );

  const warnings: string[] = [];
  if (missingIssues.length > 0) {
    warnings.push(`audit 有 ${missingIssues.length} 条 fail 但 issues 没对应`);
  }
  if (orphanIssues.length > 0) {
    warnings.push(`issues 有 ${orphanIssues.length} 条没对应 audit.fail（孤儿）`);
  }

  return {
    ok: missingIssues.length === 0 && orphanIssues.length === 0,
    warnings,
    missingIssues,
    orphanIssues,
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- lib/auditTable.test.ts`

- [ ] **Step 5: Commit**

```bash
git add lib/auditTable.ts lib/auditTable.test.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 7: reconcileAuditAndIssues + 5 单测

双向 diff audit.fail ↔ issues，含 checklist_item 缺失时的模糊匹配兜底。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 8: `syncAuditAfterIssueDrop` (TDD)

**Files:**
- Modify: `lib/auditTable.ts`
- Modify: `lib/auditTable.test.ts`

- [ ] **Step 1: Write failing tests**

Append to `lib/auditTable.test.ts`:

```typescript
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- lib/auditTable.test.ts -t syncAuditAfterIssueDrop`

- [ ] **Step 3: Implement `syncAuditAfterIssueDrop`**

Append to `lib/auditTable.ts`:

```typescript
/**
 * validateIssue 剔除某条 issue（认定 AI 误报扣分）后，把对应 audit 行翻回 pass。
 * - 优先 (seq, checklist_item) 精确匹配
 * - 缺 checklist_item 时按 (seq, problem ⊇ evidence) 模糊匹配
 * - 都失败：保留原 fail，写 console.warn
 * 返回新数组（immutable）。
 */
export function syncAuditAfterIssueDrop(
  audit: AuditEntry[],
  droppedIssues: Issue[],
): AuditEntry[] {
  // 把要翻 pass 的 audit 索引收集起来
  const toFlip = new Set<number>();
  for (const issue of droppedIssues) {
    let idx = -1;
    if (issue.checklist_item) {
      idx = audit.findIndex(
        r => r.seq === issue.seq && r.checklist === issue.checklist_item && r.verdict === "fail"
      );
    }
    if (idx < 0) {
      // 模糊匹配
      idx = audit.findIndex(
        r => r.seq === issue.seq &&
             r.verdict === "fail" &&
             r.evidence.length > 0 &&
             issue.problem.includes(r.evidence)
      );
    }
    if (idx >= 0) toFlip.add(idx);
    else {
      console.warn(
        `[syncAuditAfterIssueDrop] 无法匹配 dropped issue (seq=${issue.seq}, item=${issue.checklist_item ?? "?"})`
      );
    }
  }
  return audit.map((r, i) => toFlip.has(i) ? { ...r, verdict: "pass" as const } : r);
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- lib/auditTable.test.ts`

- [ ] **Step 5: Commit**

```bash
git add lib/auditTable.ts lib/auditTable.test.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 8: syncAuditAfterIssueDrop + 5 单测

剔除 issue 时把对应 audit 行翻 pass，含模糊匹配兜底；不可变返回。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 9: `padMissingAuditRowsAsFail` (TDD)

**Files:**
- Modify: `lib/auditTable.ts`
- Modify: `lib/auditTable.test.ts`

- [ ] **Step 1: Write failing tests**

Append to `lib/auditTable.test.ts`:

```typescript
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
    // 验证分数：全 fail → 0 分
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- lib/auditTable.test.ts -t padMissingAuditRowsAsFail`

- [ ] **Step 3: Implement `padMissingAuditRowsAsFail`**

Append to `lib/auditTable.ts`:

```typescript
/**
 * 降级路径：把 AI 漏填的 audit 行补成 verdict=fail 占位。
 * spec D14：让 scoreFromAudit 算出真实 [0, 100] 分数（虽然偏低），前端零改动。
 *
 * @param missing - validateAuditCompleteness 返回的 missing 列表，格式 ["(seq=N,#X)", ...]
 */
export function padMissingAuditRowsAsFail(
  audit: AuditEntry[],
  _requirementCount: number,  // 当前未用，保留扩展性
  missing: string[],
): AuditEntry[] {
  if (missing.length === 0) return audit;
  const additions: AuditEntry[] = missing.map(key => {
    // 解析 "(seq=N,#X)"
    const m = key.match(/\(seq=(\d+),(.+)\)$/);
    if (!m) {
      // 异常格式：当成 fail 占位但 seq=0
      return { seq: 0, checklist: key, verdict: "fail" as const, evidence: "AI 未输出该项，按 fail 计入" };
    }
    return {
      seq: Number(m[1]),
      checklist: m[2],
      verdict: "fail" as const,
      evidence: "AI 未输出该项，按 fail 计入",
    };
  });
  return [...audit, ...additions];
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- lib/auditTable.test.ts`
Expected: all 30+ tests pass.

- [ ] **Step 5: Commit**

```bash
git add lib/auditTable.ts lib/auditTable.test.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 9: padMissingAuditRowsAsFail + 4 单测

降级路径用：把 AI 漏填的 audit 行补 fail 占位，让 scoreFromAudit
仍能算出 [0, 100] 范围分数，前端零改动。idempotent。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 10: Update `RunLogSummary` for monitoring

**Files:**
- Modify: `lib/runLog.ts:51-122`

- [ ] **Step 1: Add new fields to `RunLogSummary` interface**

Edit `lib/runLog.ts`. Modify the `RunLogSummary` interface (lines 51-63):

```typescript
export interface RunLogSummary {
  id: string;
  timestamp: string;
  fileName: string;
  fileSize: number;
  docLength: number;
  model: string;
  durationMs: number;
  totalScore?: number;
  grade?: string;
  parseStrategy: RunLog["parseStrategy"];
  error?: string;
  /* ---- audit_table 监控字段（spec §9.3）---- */
  audit_row_count?: number;      // 实际 audit_table 行数
  audit_fail_count?: number;     // verdict==fail 行数
  audit_incomplete?: boolean;    // 是否走了降级路径
}
```

- [ ] **Step 2: Populate new fields in `listRunLogs`**

In the same file, modify `listRunLogs` body (around lines 100-117):

```typescript
const log = JSON.parse(raw) as RunLog;
const r = log.result as {
  scoring?: { total_score?: number; grade?: string };
  audit_table?: Array<{ verdict?: string }>;
} | null;
const audit = Array.isArray(r?.audit_table) ? r.audit_table : undefined;
const auditRowCount = audit?.length;
const auditFailCount = audit?.filter(e => e.verdict === "fail").length;
// audit_incomplete 由 route 写入 log.result.meta，listRunLogs 直接读
const meta = (log.result as { meta?: { audit_incomplete?: boolean } } | null)?.meta;

out.push({
  id: log.id,
  timestamp: log.timestamp,
  fileName: log.file?.name ?? "",
  fileSize: log.file?.size ?? 0,
  docLength: log.doc?.length ?? 0,
  model: log.ai?.model ?? "",
  durationMs: log.durationMs ?? 0,
  totalScore: r?.scoring?.total_score,
  grade: r?.scoring?.grade,
  parseStrategy: log.parseStrategy,
  error: log.error ?? undefined,
  audit_row_count: auditRowCount,
  audit_fail_count: auditFailCount,
  audit_incomplete: meta?.audit_incomplete,
});
```

- [ ] **Step 3: Verify compiles**

Run: `node scripts/with-node.cjs node_modules/typescript/bin/tsc --noEmit`
Expected: clean.

- [ ] **Step 4: Verify existing runlog tests still pass**

Run: `npm test`
Expected: all existing tests pass.

- [ ] **Step 5: Commit**

```bash
git add lib/runLog.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 10: RunLogSummary 加 audit_* 监控字段

加 audit_row_count / audit_fail_count / audit_incomplete 三个可选字段，
listRunLogs 从 result.audit_table / result.meta 提取。
满足 spec §9.3 监控可观测性要求。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 11: Delete `rescoreAfterValidation` / `gradeFromScore`

**Files:**
- Modify: `lib/validateIssue.ts`
- Modify: `lib/validateIssue.test.ts`

These two functions are dead code in the new architecture (spec §11.1, D15). New flow uses `padMissingAuditRowsAsFail` + `scoreFromAudit` for the degradation path.

- [ ] **Step 1: Delete the functions from `lib/validateIssue.ts`**

Edit `lib/validateIssue.ts`. Delete lines 149-184 (the entire `rescoreAfterValidation` function comment + impl, and `gradeFromScore` function + impl).

After deletion, file ends at the `validateIssues` function (line 147 `}`).

- [ ] **Step 2: Delete corresponding tests**

Edit `lib/validateIssue.test.ts`. Delete the entire `describe("rescoreAfterValidation", ...)` and `describe("gradeFromScore", ...)` blocks (lines 126-161 in the current file).

Update the test file's import to remove `rescoreAfterValidation` and `gradeFromScore`:

```typescript
import { validateIssues } from "./validateIssue";
```

- [ ] **Step 3: Verify no other module imports these**

Run: `grep -rn "rescoreAfterValidation\|gradeFromScore" --include="*.ts" lib/ app/`
Expected: only matches in `app/api/score/route.ts:6,229,231` and `app/api/rescore/route.ts:6,183,185` (these will be cleaned up in tasks 13/14).

- [ ] **Step 4: Run remaining validateIssue tests**

Run: `npm test -- lib/validateIssue.test.ts`
Expected: 18 tests still pass (covering #5 / #7 / #8 / #11 validation rules).

- [ ] **Step 5: Commit (skip route imports — they're cleaned up in tasks 13/14)**

NOTE: After this commit, `tsc` will fail on the route imports until tasks 13/14 land. That's acceptable for a partial commit; we fix it before any final test run.

```bash
git add lib/validateIssue.ts lib/validateIssue.test.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 11: 删除 rescoreAfterValidation / gradeFromScore + 单测

新架构降级路径用 padMissingAuditRowsAsFail + scoreFromAudit，
这两个函数完全废弃。validateIssue 仅保留 validateIssues 用于 issue 误报剔除。

注意：route 文件的 import 仍指向被删函数，将在任务 13/14 中清理。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 12: Rewrite `SKILL.md`

**Files:**
- Modify: `.skills/presales-full-review/SKILL.md`

- [ ] **Step 1: Modify Step 3 to require audit_table output**

Edit `.skills/presales-full-review/SKILL.md`. After line 84 (the existing "评分严禁自由发挥" paragraph), insert before the existing "强制 checklist_item 字段" section:

```markdown

**强制 audit_table 输出**：每条需求 × 13 项清单 + 5 项全局 = N×13+5 行 `audit_table`，每行格式：

```json
{ "seq": 1, "checklist": "#1", "verdict": "pass" | "fail" | "n-a", "evidence": "≤50 字理由" }
```

- 每条需求每项都必须给一个判定（pass / fail / n-a），**不允许跳行**
- evidence 简短说明（pass 也要写"为什么 pass"，便于审计）
- 全局 5 项（#G/#H/#I/#J/#K）以 `seq=0` 输出
- AI 漏行会触发降级路径：缺失行被代码补成 fail 计入扣分
- 所有 verdict==fail 的行**必须**在 issues 数组里有对应的 (seq, checklist_item) 条目（含 quote/problem/rewrite）
```

- [ ] **Step 2: Replace entire Step 5 with single paragraph**

Edit the same file. Replace lines 195-237 (the entire "Step 5：质量评分" section, from `### Step 5：质量评分` through `**评分等级**：90-100=S 优秀 / 75-89=A 良好 / 60-74=B 及格 / <60=C 不合格`) with:

```markdown
### Step 5：评分由代码完成

**AI 不输出**任何评分字段：`total_score` / `grade` / `grade_label` / `dimensions[].score` / `dimensions[].comment` / `verdict` 这些字段一律不允许 AI 填，由代码从 `audit_table` 计算后注入。

**AI 只输出** `verdict_qualitative` —— 一句 ≤ 80 字的定性总结，用于在最终 verdict 里点出"问题集中在哪"。要求：
- 不含数字（如 "总分 X 分"）
- 不含等级用词（"S/A/B/C 等级"、"优秀/良好/及格/不合格"）
- 例：`"9 条需求多数缺操作主体与边界处理，#K 验收标准缺失"`

代码会合成最终 `verdict = "总分 X 分，{label}。" + verdict_qualitative`。
```

- [ ] **Step 3: Replace output schema example**

Edit lines 244-296 (the JSON example after "## 输出格式" header). Replace with:

```markdown
```json
{
  "extraction": {
    "project_name": "",
    "delivery_date": "",
    "client_contact": {"name": "", "contact_info": ""},
    "requirements": [
      {
        "seq": 1,
        "name": "",
        "platforms": [],
        "description": "",
        "reason": ""
      }
    ]
  },
  "audit_table": [
    { "seq": 1, "checklist": "#1", "verdict": "fail", "evidence": "原文未指定操作主体" },
    { "seq": 1, "checklist": "#2", "verdict": "pass", "evidence": "触发条件已明确" },
    { "seq": 0, "checklist": "#K", "verdict": "fail", "evidence": "全文未给可量化验收标准" }
  ],
  "issues": [
    {
      "seq": 1,
      "type": "missing_rule",
      "priority": "高",
      "quote": "",
      "problem": "操作主体不明确",
      "rewrite": "由「供应链管理员」执行...",
      "checklist_item": "#1"
    }
  ],
  "proposals": [
    {
      "seq": 1,
      "proposed": {
        "name": "",
        "description": "",
        "reason": ""
      },
      "related_issue_ids": [0],
      "notes": ""
    }
  ],
  "verdict_qualitative": "缺操作主体 + 跨需求术语不一"
}
```

**注意**：响应**不含** `scoring` 字段（含 total_score / grade / dimensions / verdict）。这些字段由代码合成。
```

- [ ] **Step 4: Update output constraints**

Edit lines 300-310 (the "## 输出量约束" table). Replace with:

```markdown
| 字段 | 上限 |
|------|------|
| `extraction.requirements[]` 每条 | 5 个字段，严禁多输出 |
| **`audit_table[]` 总数** | **精确等于 N×13+5 行**（少一行触发降级） |
| `audit.evidence` | ≤ 50 中文字符 |
| **`issues[]` 总数** | **≤ 60 条**（必须与 audit_table 中 verdict==fail 的行一一对应） |
| `issue.quote` | ≤ 60 中文字符 |
| `issue.problem` | ≤ 50 中文字符 |
| `issue.rewrite` | ≤ 200 中文字符 |
| `verdict_qualitative` | ≤ 80 中文字符（不含数字、不含等级词） |
```

- [ ] **Step 5: Update field-填写规范 section to remove deleted scoring fields**

Edit lines 314-327 (the "## 字段填写规范" table). Remove these rows (no longer apply):
- `grade` / `grade_label`
- `verdict`

Add at the end:
```markdown
| `verdict_qualitative` | 一句定性总结；不含数字与等级词；可空字符串 |
```

- [ ] **Step 6: Update self-check list**

Edit lines 339-352 (the "## 自检" section). Replace items 5, 6, 7 with new items, keeping items 1-4 and 8-10 essentially unchanged. Final list:

```markdown
1. 我有没有对**每条需求**都走过 13 项清单（A 完整性 4 + B 精确性 2 + C 完备性 3 + D 可执行性 2 + E 涉及端 1 + F 内部一致性 1）？
2. **F 类（内部一致性）我有没有逐条核对 name/description/reason 三者的术语、单位、量纲、数值？**例如标题"200 个人"和描述"200 条"必须报。
3. 我有没有做 Step 4 的 5 大类（**G 跨术语 / H 依赖冲突 / I 数值矛盾 / J 流程合理性 / K 验收标准**）交叉扫描？
4. **audit_table 行数 = 需求数 × 13 + 5？少一行回去补**——这是最关键的硬约束。
5. **audit_table 中 verdict==fail 行数 == issues 数？**不等就回去对账（每条 fail 必须有对应 issue）。
6. **我有没有不小心填了 total_score / grade / dimensions / verdict 任何评分字段？**这些字段属于代码，**不允许 AI 输出**。
7. **verdict_qualitative 是不是 ≤ 80 字、不含数字、不含等级词（S/A/B/C / 优秀 / 良好 / 及格 / 不合格）？**违反会被代码丢弃，仅保留数字部分。
8. **Proposals 检查**：每条至少有一个 issue 的 requirement，是否都在 proposals 中给出了完整改写？改写文本是否含模糊词或敷衍措辞？
9. **改写铁律 1 检查**：每条 proposal 的 proposed.description 字符数是不是 ≥ 原 description？
10. **改写铁律 2 检查**：每条 proposal 走一遍 13 项清单，所有相关项 pass 吗？

只有以上 10 项都"是"，才能输出最终 JSON。
```

- [ ] **Step 7: Verify SKILL.md size**

Run: `wc -c .skills/presales-full-review/SKILL.md`
Expected: ≤ 12,500 bytes (spec §5.3 target).

If exceeds, audit recently edited sections and trim filler.

- [ ] **Step 8: Commit**

```bash
git add .skills/presales-full-review/SKILL.md
git commit -m "$(cat <<'EOF'
audit-table 任务 12: SKILL.md 改写——AI 不输出评分字段

- Step 3 加 audit_table 强制输出说明（N×13+5 行）
- Step 5 整章替换为单段："评分由代码完成，AI 只输出 verdict_qualitative"
- 输出 schema 删除 scoring 数字字段，加 audit_table + verdict_qualitative
- 自检 10 条更新（第 4-7 项重写为 audit-related 检查）

实测大小：见 wc -c 输出，目标 ≤ 12500 字节。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 13: Wire `app/api/score/route.ts` to audit-driven flow

**Files:**
- Modify: `app/api/score/route.ts`

- [ ] **Step 1: Update imports**

Edit `app/api/score/route.ts`. Replace lines 1-8 (imports):

```typescript
import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { extractText } from "@/lib/parseDoc";
import { getSystemPrompt, buildUserMessage } from "@/lib/scorePrompt";
import { makeRunId, hashPrompt, writeRunLog, type RunLog } from "@/lib/runLog";
import { sanitizeProposals } from "@/lib/sanitize";
import { validateIssues } from "@/lib/validateIssue";
import {
  validateAuditCompleteness,
  scoreFromAudit,
  synthesizeVerdict,
  syncAuditAfterIssueDrop,
  reconcileAuditAndIssues,
  padMissingAuditRowsAsFail,
} from "@/lib/auditTable";
import type { AuditEntry, Issue, Requirement, Scoring } from "@/lib/types";
```

- [ ] **Step 2: Replace lines 219-237 (existing validateIssue + scoring code)**

Find the block in the current file:

```typescript
// 契约校验 2：issues 后置校验——剔除违反闭集模糊词 / 漏看原文已写边界 等违规 issue
const scoring = (result as { scoring?: { ... } } | null)?.scoring;
if (ext?.requirements && scoring?.issues) {
  const { kept, dropped } = validateIssues(scoring.issues, ext.requirements);
  // ...rescoreAfterValidation 等老代码...
}
```

Replace it with the new audit-driven flow:

```typescript
// 契约校验 2：audit-driven scoring（spec §7.1）
// AI 输出现在不含 scoring，issues 在顶层
const aiIssues = (result as { issues?: Issue[] } | null)?.issues ?? [];
const aiAudit = ((result as { audit_table?: AuditEntry[] } | null)?.audit_table) ?? [];
const aiVerdictQualitative = (result as { verdict_qualitative?: string } | null)?.verdict_qualitative ?? "";

const reqCount = ext?.requirements?.length ?? 0;
const completeness = validateAuditCompleteness(aiAudit, reqCount);
const auditIncomplete = !completeness.ok;

if (auditIncomplete) {
  console.warn(
    `[score] audit_table 不完整 (missing=${completeness.missing.length}, extra=${completeness.extra.length}, invalid=${completeness.invalid.length})，走降级路径`
  );
}

// 步骤 B: validateIssue 校验 + 同步 audit
const requirements: Requirement[] = ext?.requirements ?? [];
const { kept: keptIssues, dropped: droppedIssues } = validateIssues(aiIssues, requirements);
let workingAudit = aiAudit;
if (droppedIssues.length > 0 && !auditIncomplete) {
  workingAudit = syncAuditAfterIssueDrop(workingAudit, droppedIssues.map(d => d.issue));
}

// 步骤 C: pad missing rows + 算分
let scoringAudit = workingAudit;
if (auditIncomplete) {
  scoringAudit = padMissingAuditRowsAsFail(workingAudit, reqCount, completeness.missing);
}
const computed = scoreFromAudit(scoringAudit, reqCount);

// 步骤 D: 对账（仅完整时）
if (!auditIncomplete) {
  const reconcile = reconcileAuditAndIssues(workingAudit, keptIssues);
  if (!reconcile.ok) {
    console.warn(`[score] audit/issues 对账警告:`, reconcile.warnings);
  }
}

// 步骤 E: 合成最终 scoring
let finalVerdict = synthesizeVerdict(computed, aiVerdictQualitative);
if (auditIncomplete) {
  finalVerdict += ` [⚠ AI 输出 audit 不完整：${completeness.missing.length} 项按 fail 计入]`;
}
if (droppedIssues.length > 0) {
  console.warn(
    `[score] 后置校验剔除 ${droppedIssues.length} 条违规 issue:`,
    droppedIssues.map((d) => `[${d.issue.checklist_item}] ${d.reason}`)
  );
  finalVerdict += ` [代码校验：剔除 ${droppedIssues.length} 条违规 issue]`;
}

const finalScoring: Scoring = {
  total_score: computed.total_score,
  grade: computed.grade,
  grade_label: computed.grade_label,
  dimensions: computed.dimensions.map(d => ({
    name: d.name, score: d.score, max: d.max, comment: d.comment,
  })),
  verdict: finalVerdict,
  issues: keptIssues,
};

// 注入回 result（前端形状不变）
(result as { scoring: Scoring }).scoring = finalScoring;
(result as { audit_table: AuditEntry[] }).audit_table = workingAudit;
```

- [ ] **Step 3: Add audit metadata to the return meta block**

Find the `return finalize(NextResponse.json({ result, runId, meta: { ... } }), ...)` near line 259-272. Update the meta object to:

```typescript
meta: {
  docLength: docText.length,
  clipped: clipped.length < docText.length,
  truncated,
  model,
  runId,
  audit_incomplete: auditIncomplete,
  audit_row_count: workingAudit.length,
  audit_fail_count: workingAudit.filter(r => r.verdict === "fail").length,
},
```

Also write the meta into the result object so `listRunLogs` can read it:

Just before the `return finalize(...)`, add:

```typescript
(result as { meta?: unknown }).meta = {
  audit_incomplete: auditIncomplete,
};
```

- [ ] **Step 4: Verify the route compiles**

Run: `node scripts/with-node.cjs node_modules/typescript/bin/tsc --noEmit`
Expected: clean compile.

- [ ] **Step 5: Commit**

```bash
git add app/api/score/route.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 13: score route 改造——audit-driven scoring

按 spec §7.1 步骤 A-E：
- A. validateAuditCompleteness 检查 N×13+5 行
- B. validateIssues + syncAuditAfterIssueDrop
- C. padMissingAuditRowsAsFail（降级时）+ scoreFromAudit
- D. reconcileAuditAndIssues 对账（warning，不阻断）
- E. synthesizeVerdict 合成 verdict + 注入 scoring

meta 加 audit_incomplete / audit_row_count / audit_fail_count 监控字段。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 14: Wire `app/api/rescore/route.ts` (mirror of Task 13)

**Files:**
- Modify: `app/api/rescore/route.ts`

- [ ] **Step 1: Update imports**

Edit `app/api/rescore/route.ts`. Replace lines 1-7 (imports):

```typescript
import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { getSystemPrompt, buildUserMessage } from "@/lib/scorePrompt";
import { synthesizeDocText } from "@/lib/synthesizeDoc";
import { makeRunId, hashPrompt, writeRunLog, type RunLog } from "@/lib/runLog";
import { validateIssues } from "@/lib/validateIssue";
import {
  validateAuditCompleteness,
  scoreFromAudit,
  synthesizeVerdict,
  syncAuditAfterIssueDrop,
  reconcileAuditAndIssues,
  padMissingAuditRowsAsFail,
} from "@/lib/auditTable";
import type { AuditEntry, Extraction, Issue, Requirement, Scoring } from "@/lib/types";
```

- [ ] **Step 2: Replace lines 172-190 (existing validateIssue + rescoreAfterValidation)**

Find the block:

```typescript
// 后置校验：剔除违规 issue + 回补分数
const scoring = (result as { scoring?: { ... } } | null)?.scoring;
if (scoring?.issues) {
  const { kept, dropped } = validateIssues(scoring.issues, requirements);
  // ...rescoreAfterValidation 老代码...
}
```

Replace with the audit-driven flow. **Key difference from score route**: `reqCount` uses `body.requirements.length`, not AI's extraction count (spec §7.2):

```typescript
// audit-driven scoring（spec §7.1 + §7.2 rescore 特殊处理）
const aiIssues = (result as { issues?: Issue[] } | null)?.issues ?? [];
const aiAudit = ((result as { audit_table?: AuditEntry[] } | null)?.audit_table) ?? [];
const aiVerdictQualitative = (result as { verdict_qualitative?: string } | null)?.verdict_qualitative ?? "";

// rescore: reqCount 用用户传入的 requirements（权威 N），不是 AI 重抽的
const reqCount = requirements.length;
const completeness = validateAuditCompleteness(aiAudit, reqCount);
const auditIncomplete = !completeness.ok;

if (auditIncomplete) {
  console.warn(
    `[rescore] audit_table 不完整 (missing=${completeness.missing.length}, extra=${completeness.extra.length}, invalid=${completeness.invalid.length})，走降级路径`
  );
}

const { kept: keptIssues, dropped: droppedIssues } = validateIssues(aiIssues, requirements);
let workingAudit = aiAudit;
if (droppedIssues.length > 0 && !auditIncomplete) {
  workingAudit = syncAuditAfterIssueDrop(workingAudit, droppedIssues.map(d => d.issue));
}

let scoringAudit = workingAudit;
if (auditIncomplete) {
  scoringAudit = padMissingAuditRowsAsFail(workingAudit, reqCount, completeness.missing);
}
const computed = scoreFromAudit(scoringAudit, reqCount);

if (!auditIncomplete) {
  const reconcile = reconcileAuditAndIssues(workingAudit, keptIssues);
  if (!reconcile.ok) {
    console.warn(`[rescore] audit/issues 对账警告:`, reconcile.warnings);
  }
}

let finalVerdict = synthesizeVerdict(computed, aiVerdictQualitative);
if (auditIncomplete) {
  finalVerdict += ` [⚠ AI 输出 audit 不完整：${completeness.missing.length} 项按 fail 计入]`;
}
if (droppedIssues.length > 0) {
  console.warn(
    `[rescore] 后置校验剔除 ${droppedIssues.length} 条违规 issue:`,
    droppedIssues.map((d) => `[${d.issue.checklist_item}] ${d.reason}`)
  );
  finalVerdict += ` [代码校验：剔除 ${droppedIssues.length} 条违规 issue]`;
}

const finalScoring: Scoring = {
  total_score: computed.total_score,
  grade: computed.grade,
  grade_label: computed.grade_label,
  dimensions: computed.dimensions.map(d => ({
    name: d.name, score: d.score, max: d.max, comment: d.comment,
  })),
  verdict: finalVerdict,
  issues: keptIssues,
};

(result as { scoring: Scoring }).scoring = finalScoring;
(result as { audit_table: AuditEntry[] }).audit_table = workingAudit;
(result as { meta?: unknown }).meta = { audit_incomplete: auditIncomplete };
```

- [ ] **Step 3: Update return meta block (around lines 192-205)**

Add audit metadata fields:

```typescript
meta: {
  docLength: docText.length,
  clipped: false,
  truncated,
  model,
  runId,
  isRescore: true,
  originRunId: origin_run_id ?? null,
  audit_incomplete: auditIncomplete,
  audit_row_count: workingAudit.length,
  audit_fail_count: workingAudit.filter(r => r.verdict === "fail").length,
},
```

- [ ] **Step 4: Verify compiles**

Run: `node scripts/with-node.cjs node_modules/typescript/bin/tsc --noEmit`
Expected: clean compile.

- [ ] **Step 5: Commit**

```bash
git add app/api/rescore/route.ts
git commit -m "$(cat <<'EOF'
audit-table 任务 14: rescore route 改造——audit-driven scoring

镜像 score route 任务 13 的改造，关键区别（spec §7.2）：
reqCount 用 body.requirements.length（用户传入的权威 N），
不是 AI 重抽的 result.extraction.requirements.length。

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Task 15: Final tsc + tests + lint

- [ ] **Step 1: Run TypeScript check**

Run: `node scripts/with-node.cjs node_modules/typescript/bin/tsc --noEmit`
Expected: clean compile (only any pre-existing baseline errors should remain).

- [ ] **Step 2: Run vitest**

Run: `npm test`
Expected: all tests pass — auditTable.test.ts (30+), validateIssue.test.ts (18, after deletion), sanitize.test.ts, synthesizeDoc.test.ts.

- [ ] **Step 3: If any test failed, fix and re-run**

Common issues:
- Stale import paths
- Type mismatches between AuditEntry and old Issue shape
- Missing await / returns

Fix iteratively until green.

- [ ] **Step 4: Verify SKILL.md size constraint met**

Run: `wc -c .skills/presales-full-review/SKILL.md`
Expected: ≤ 12,500 bytes.

If exceeds, audit Task 12 changes for unnecessary verbosity.

---

## Task 16: Manual integration verification

**Files:**
- Reference: `test-doc.txt`, runlogs from `logs/runs/`

This task verifies G1/G2/G3/G4 from spec §10.5 — the only way to confirm AI behavior under the new SKILL.md.

- [ ] **Step 1: Restart dev server (kill any stale process)**

Run: `cmd.exe //c "netstat -ano | findstr LISTENING | findstr :3000"`
If a PID is shown: `cmd.exe //c "taskkill /F /PID <pid>"`

Then in a separate background task: `npm run dev`

Wait until: `Ready in <ms>` appears in output.

- [ ] **Step 2: Run scoring on test-doc.txt (Run 1)**

```bash
curl -s -F "file=@D:/project/doc-scorer/test-doc.txt" \
  http://localhost:3000/api/score \
  -o "D:/project/doc-scorer/run1-audit.json" \
  -w "HTTP %{http_code}\n" --max-time 90
```

Inspect:
```bash
"C:\Users\17751\AppData\Local\nvm\v24.14.1\node.exe" -e "
const j = JSON.parse(require('fs').readFileSync('D:/project/doc-scorer/run1-audit.json', 'utf8'));
const s = j.result?.scoring;
const a = j.result?.audit_table;
console.log('runId:', j.runId);
console.log('total_score:', s?.total_score, 'grade:', s?.grade);
console.log('verdict:', s?.verdict);
console.log('audit_table rows:', a?.length, '(expected 31 for N=2)');
console.log('audit fail count:', a?.filter(r => r.verdict === 'fail').length);
console.log('audit pass count:', a?.filter(r => r.verdict === 'pass').length);
console.log('audit n-a count:', a?.filter(r => r.verdict === 'n-a').length);
console.log('issues count:', s?.issues?.length);
console.log('meta:', JSON.stringify(j.meta));
console.log();
console.log('--- issues ---');
s?.issues?.forEach((it, i) => console.log(i, 'cli=' + it.checklist_item, 'pri=' + it.priority, 'seq=' + it.seq, '|', it.problem?.slice(0, 50)));
"
```

**Verify**:
- `audit_table.length === 31` (G2)
- `meta.audit_incomplete === false` (G2)
- `total_score` is in [0, 100] and reflects audit pass ratio
- `verdict` starts with "总分 X 分，{label}。"
- `issues` count matches `audit fail count`
- Score is **lower than** old baseline of 50 (G3, expected ~25-35)

If audit_table is incomplete (`audit_incomplete: true`), inspect the runlog to see what AI omitted:
```bash
ls -t logs/runs/ | head -1   # most recent runlog
```

- [ ] **Step 3: Construct rescore body (simulate user accepts all proposals)**

```bash
"C:\Users\17751\AppData\Local\nvm\v24.14.1\node.exe" -e "
const fs = require('fs');
const j = JSON.parse(fs.readFileSync('D:/project/doc-scorer/run1-audit.json', 'utf8'));
const ext = j.result.extraction;
const proposals = j.result.proposals || [];
const propMap = new Map();
proposals.forEach(p => propMap.set(p.seq, p.proposed));
const requirements = ext.requirements.map(r => {
  const p = propMap.get(r.seq);
  if (!p) return r;
  return { ...r, name: p.name || r.name, description: p.description || r.description, reason: p.reason || r.reason };
});
const body = {
  extraction: { project_name: ext.project_name, delivery_date: ext.delivery_date, client_contact: ext.client_contact },
  requirements,
  originalRequirements: ext.requirements,
  origin_run_id: j.runId,
};
fs.writeFileSync('D:/project/doc-scorer/rescore-body-audit.json', JSON.stringify(body, null, 2));
console.log('rescore body written, requirements:', requirements.length);
"
```

- [ ] **Step 4: Run rescore (Run 2)**

```bash
curl -s -X POST -H "Content-Type: application/json" \
  --data @"D:/project/doc-scorer/rescore-body-audit.json" \
  http://localhost:3000/api/rescore \
  -o "D:/project/doc-scorer/run2-audit.json" \
  -w "HTTP %{http_code}\n" --max-time 120
```

Inspect with same node script as Step 2 (replace path).

**Verify**:
- `audit_table.length === 31`
- `total_score >= 90` (G1, **the key KPI**)
- `audit_table` mostly `verdict: "pass"`
- `verdict` starts with "总分 9X 分，A 良好。" or "S 优秀"
- Run 1 → Run 2 gap ≥ 50 (G3)

- [ ] **Step 5: Manual G4 verification — graceful degradation**

If Run 1 succeeded with complete audit, simulate degradation by manually editing a runlog or constructing a mock. Skip if not feasible; G4 is also covered by tasks 8/9 unit tests.

- [ ] **Step 6: Big-doc replay — 国电南瑞 docx**

If you have access to the file (referenced in spec §11.1), upload it via curl or browser. Verify:
- Either `audit_table.length === N×13+5` for N=9 (= 122)
- Or `audit_incomplete: true` with `total_score` close to 0 (degradation working as designed)

**Critical**: AI should NOT return `total_score=0` with empty everything else (the old failure mode). New schema makes this structurally impossible.

- [ ] **Step 7: Update MEMORY.md**

Edit `C:\Users\17751\.claude\projects\D--project-doc-scorer\memory\project_a3_critical_open_question.md` (path inferred from MEMORY.md reference). Mark the open question resolved with the new Run 1 / Run 2 numbers.

- [ ] **Step 8: Cleanup test artifacts**

```bash
rm "D:/project/doc-scorer/run1-audit.json" \
   "D:/project/doc-scorer/run2-audit.json" \
   "D:/project/doc-scorer/rescore-body-audit.json"
```

- [ ] **Step 9: Final commit**

```bash
git add docs/superpowers/specs/2026-05-01-audit-table-redesign-design.md  # if you back-fill 附录 14
git commit -m "$(cat <<'EOF'
audit-table 任务 16: 真实复测验证 G1-G4

Run 1: total_score=XX, audit 31 行（G2 ✓）
Run 2（全采纳）: total_score=YY ≥ 90（G1 ✓）
Gap +ZZ ≥ 50（G3 ✓）
graceful degradation: 单测覆盖 + 大文档复测降级路径正常（G4 ✓）

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Done Conditions

This implementation is complete when:

- [ ] All 16 tasks committed
- [ ] `npm test` green (auditTable: 30+; validateIssue: 18; sanitize / synthesizeDoc unchanged)
- [ ] `npx tsc --noEmit` clean
- [ ] `wc -c .skills/presales-full-review/SKILL.md` ≤ 12,500
- [ ] G1: Run 2（全采纳）`total_score ≥ 90`
- [ ] G2: 真实运行 `audit_table.length === N×13+5`（无降级）
- [ ] G3: Run 1 新公式分数 ≤ 旧公式分数（揭示漏报）
- [ ] G4: 降级路径在 audit 不完整时返回有效分数（手动 mock 或大文档复测）
- [ ] 国电南瑞 docx 不再返回 `total_score=0` 空指针类问题

---

## Dependencies between tasks

```
1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13 → 14 → 15 → 16
                                          ↘ (11 后 tsc 暂时红，13/14 修复)
```

- Tasks 1, 10, 12 are independent and can be parallel after task 1.
- Tasks 2-9 are sequential (each appends to auditTable.ts).
- Tasks 13, 14 depend on 2-9 + 11 + 12.
- Task 15 is the gate — it confirms everything compiles and tests pass.
- Task 16 is post-implementation verification.

---

## Skills to reference

- @superpowers:test-driven-development — every TDD task in this plan
- @superpowers:verification-before-completion — task 15/16
- @superpowers:systematic-debugging — if any task hits unexpected behavior
