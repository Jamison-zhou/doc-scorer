# Full Refactor Optimization Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore a trustworthy build/test baseline and reduce production maintenance weight before deeper refactors.

**Architecture:** Keep the current Next.js app and Prisma schema intact. Fix deterministic lint/build blockers, document test modes, and isolate non-production surfaces without changing detector behavior.

**Tech Stack:** Next.js 14 App Router, React 18, TypeScript, Prisma 7, Vitest, PostgreSQL, NextAuth.

---

## Guardrails

- Do not modify `prisma/schema.prisma` in phase 1.
- Do not change detector behavior in `lib/domain/detectors`.
- Do not change prompt behavior in phase 1.
- Do not touch existing user edits in `app/about/page.tsx` or `components/business/TopNav.tsx` unless explicitly required by a verified build failure.
- Prefer small, verifiable edits.
- Record any test that requires a live DB instead of hiding failures.

## File Map

- Modify: `app/admin/conversions/page.tsx`
  - Fix JSX text lint caused by unescaped quotes.
- Modify: `app/design-preview/vellum/auth/page.tsx`
  - Fix JSX text lint caused by apostrophe in text.
- Modify: `app/help/page.tsx`
  - Fix JSX text lint caused by unescaped quotes in help copy.
- Modify: `components/admin/BreakdownView.tsx`
  - Fix JSX text lint caused by unescaped quotes.
- Modify: `components/admin/LLMConfigView.tsx`
  - Fix JSX text lint caused by unescaped quotes.
- Modify: `components/admin/MaintenancePanel.tsx`
  - Fix JSX text lint caused by unescaped quotes.
- Modify: `components/business/OnboardingGuide.tsx`
  - Fix JSX text lint caused by unescaped quotes.
- Create: `docs/superpowers/notes/2026-05-30-refactor-baseline.md`
  - Record current branch, dirty files, build result, test result, and next-phase split candidates.
- Optional Modify: `package.json`
  - Only if evidence shows test scripts need clearer separation between fast tests and true-DB tests.

## Task 1: Restore Production Build Lint Baseline

**Files:**
- Modify: `app/admin/conversions/page.tsx`
- Modify: `app/design-preview/vellum/auth/page.tsx`
- Modify: `app/help/page.tsx`
- Modify: `components/admin/BreakdownView.tsx`
- Modify: `components/admin/LLMConfigView.tsx`
- Modify: `components/admin/MaintenancePanel.tsx`
- Modify: `components/business/OnboardingGuide.tsx`

- [x] **Step 1: Reproduce current build failure**

Run:

```bash
npm run build
```

Expected current result: FAIL with `react/no-unescaped-entities` errors in the listed files.

- [x] **Step 2: Fix JSX quote lint without changing meaning**

Use one of these minimal forms:

```tsx
{"\"B 级需求清单 + 研发分工建议\""}
```

or replace ASCII quotes with Chinese corner brackets when the text is user-facing Chinese:

```tsx
「B 级需求清单 + 研发分工建议」
```

For English possessive text, use:

```tsx
EDITOR&apos;S MARK
```

- [x] **Step 3: Verify build moves past quote lint**

Run:

```bash
npm run build
```

Expected: no `react/no-unescaped-entities` errors. If a new type/build error appears, record it before fixing.

## Task 2: Explain Test Baseline

**Files:**
- Create: `docs/superpowers/notes/2026-05-30-refactor-baseline.md`
- Optional Modify: `package.json`

- [x] **Step 1: Run default tests**

Run:

```bash
npm test
```

Expected current result: most suites pass, true-DB integration suites fail if the local DB schema/test data is not prepared.

- [x] **Step 2: Identify DB-dependent suites**

Search:

```bash
rg "真 DB|DATABASE_URL|db\\." tests app -g "*.test.ts" -g "*.test.tsx"
```

Expected: list suites that should be treated as DB integration tests.

- [x] **Step 3: Document the baseline**

Create `docs/superpowers/notes/2026-05-30-refactor-baseline.md` with this structure:

```markdown
# Refactor Baseline, 2026-05-30

## Branch

- Current branch: `codex/refactor-lightweight-superpowers`
- Pre-existing dirty files:
  - `app/about/page.tsx`
  - `components/business/TopNav.tsx`

## Build

- Command: `npm run build`
- Result:
- Notes:

## Tests

- Command: `npm test`
- Result:
- DB-dependent failures:

## Large Files

- `app/detect/[id]/ReportView.tsx`
- `app/detect/[id]/VerificationReportView.tsx`
- `components/admin/UserTable.tsx`
- `lib/platform/detectionWorker.ts`
- `lib/platform/llm.ts`

## Phase 2 Candidates

1. Extract document ingestion from `lib/platform/detectionWorker.ts`.
2. Split report view into task-focused sections.
3. Introduce LLM contract validation for extractor.
```

- [x] **Step 4: If test scripts are misleading, add explicit scripts**

Only if the current `npm test` is expected to run true-DB tests by default and that is undesirable, modify `package.json` scripts with:

```json
{
  "test": "vitest run",
  "test:watch": "vitest",
  "test:db": "vitest run tests/integration app/api --pool=threads"
}
```

Do not add this script if it does not match actual suite layout.

Status: executed. True-DB suites are now gated behind `RUN_DB_TESTS=1`, and `package.json` exposes `test:db` and `test:e2e`.

## Task 3: Lightweight Production Surface Audit

**Files:**
- Modify: `docs/superpowers/notes/2026-05-30-refactor-baseline.md`

- [x] **Step 1: List production route groups**

Run:

```bash
rg --files app | sort
```

Expected: app routes including `app/design-preview`.

- [x] **Step 2: Decide treatment for design previews**

Record one of these decisions in the baseline note:

```markdown
## Design Preview Treatment

Decision: keep for now, but make lint-clean.
Reason: it is currently part of the app tree and build sees it. Removing or moving it requires a separate user-visible decision.
```

Do not delete design preview routes in phase 1.

## Task 4: Verify Phase 1

**Files:**
- Modify: `docs/superpowers/notes/2026-05-30-refactor-baseline.md`

- [x] **Step 1: Run build**

Run:

```bash
npm run build
```

Expected: PASS, or a documented next blocker unrelated to unescaped JSX entities.

- [x] **Step 2: Run default tests**

Run:

```bash
npm test
```

Expected: pass for non-DB suites; DB suite status documented.

- [x] **Step 3: Check working tree**

Run:

```bash
git status --short
```

Expected: only planned files plus the two pre-existing user-edited files.

## Completion Criteria

Phase 1 is complete when:

- `npm run build` no longer fails on JSX entity lint.
- Current test status is documented with DB-dependent suites called out.
- Non-production design preview treatment is documented.
- Large-file split candidates are recorded for phase 2.
- No detector, prompt, Prisma schema, or scoring behavior changed.
