# Full Refactor Optimization Design

## Goal

Make doc-scorer easier to use, lighter to maintain, and safer to change without losing the current product direction: a strict but concrete presales document coach.

This is not a rewrite. It is a phased refactor that keeps working behavior, adds stronger verification, and removes weight around the highest-risk seams first.

## Current Evidence

- Branch: `codex/refactor-lightweight-superpowers`.
- Existing uncommitted user changes are present in:
  - `app/about/page.tsx`
  - `components/business/TopNav.tsx`
- `npm run build` currently fails before production output because of `react/no-unescaped-entities` lint errors in UI copy.
- `npm test` currently reports 42 passing test files, 6 failing true-DB integration suites, and 69 skipped tests. The failures are concentrated around Prisma DB cleanup/schema state, not a single domain unit.
- Largest files by line count include:
  - `app/detect/[id]/ReportView.tsx`
  - `app/detect/[id]/VerificationReportView.tsx`
  - `components/admin/UserTable.tsx`
  - `lib/platform/detectionWorker.ts`
  - `lib/platform/llm.ts`

## Scope Decomposition

The full objective spans multiple independent subsystems. Treat it as a program with separate specs/plans per phase:

1. Engineering health and lightweight cleanup.
2. Detection pipeline boundary refactor.
3. LLM and prompt governance.
4. Report page and verification UX simplification.
5. Admin/case/knowledge-base workflow consolidation.
6. Performance, observability, and deployment hardening.

Only phase 1 should execute first. Later phases depend on a stable build/test baseline.

## Recommended Architecture

### 1. Keep the Product Single-App

Stay on the current Next.js App Router app. Do not split into services yet. The system still benefits more from clearer module boundaries than from service boundaries.

### 2. Make the Detection Run a State Machine

`lib/platform/detectionWorker.ts` should gradually become an orchestrator that calls focused services:

- `DocumentIngestionService`: read file, parse document, sanitize text.
- `ReviewPipelineService`: run extraction and holistic review.
- `VerificationService`: run revision verification.
- `ScoringService`: compute grade and breakdown.
- `RunTraceService`: record LLM calls, stages, timings, and recoverable errors.
- `CaseArchivalService`: archive cases and update knowledge signals.

Each stage should have a clear input, output, error type, and test.

### 3. Version LLM Contracts

All LLM stages need explicit contracts:

- prompt version
- input schema
- output schema
- parsing/validation result
- fallback or retry rule
- trace metadata

The existing trace table is a good base. The next step is to make every LLM call explain which contract produced it.

### 4. Treat Reports as Versioned Documents

Detection reports stored in DB JSON should carry a report schema version. UI readers should tolerate old reports through a mapper layer instead of reading raw shape everywhere.

### 5. Keep UI on Atelier

Do not redesign the brand. The UI should remain restrained, dense, and instructional:

- advice-first
- clear issue evidence
- copyable rewrite suggestions
- no decorative AI gradient patterns
- no gamified score celebration

### 6. Isolate Non-Production Surfaces

Design previews, scratch scripts, sample tooling, and one-off imports should not increase production build and maintenance weight. They should either be:

- moved behind explicit development-only routes,
- excluded from production lint/build where safe,
- moved to scripts/docs,
- or removed when obsolete.

## Phase 1 Design: Engineering Health and Lightweight Cleanup

### Objective

Restore a trustworthy baseline before structural refactors:

- production build succeeds,
- default tests are explainable,
- non-production code is clearly isolated,
- first large-file split candidates are documented.

### What Changes

1. Fix low-risk build lint failures in UI text.
2. Identify why true-DB integration tests fail in the current local environment.
3. Add a documented test matrix:
   - fast default tests,
   - DB integration tests,
   - LLM/regression tests,
   - production build.
4. Decide how design-preview routes should be treated in production:
   - keep but lint-clean,
   - move under dev-only guard,
   - or exclude from production app.
5. Produce a prioritized split plan for the largest files.

### What Does Not Change Yet

- No detector behavior changes.
- No Prisma migration.
- No scoring formula change.
- No prompt changes.
- No UI redesign.
- No deletion of user changes.

## Phase 2 Design: Detection Pipeline Boundaries

Split only after phase 1 passes. The first concrete boundary should be document ingestion because it is deterministic and easier to test than LLM review.

Target movement:

```text
storage read + parse + sanitize
from detectionWorker.ts
to lib/platform/detection/documentIngestion.ts
```

Verification:

- existing worker tests continue to pass,
- new ingestion tests cover doc parser output and sanitizer application,
- worker becomes smaller without changing DB writes.

## Phase 3 Design: LLM Governance

Introduce prompt contracts without rewriting all prompts at once.

Target movement:

- Add a contract wrapper for extractor first.
- Add Zod validation for extractor output.
- Persist prompt/contract version in trace metadata where possible.

Verification:

- extractor tests cover invalid/missing requirement JSON,
- regression samples still parse,
- no unvalidated JSON reaches downstream scoring.

## Phase 4 Design: Report UX Simplification

Split report pages by user task, not by implementation convenience:

- score summary,
- prioritized issues,
- rewrite suggestions,
- verification progress,
- raw evidence/details.

The key improvement is usability: a presales engineer should know the next edit within 30 seconds.

## Phase 5 Design: Knowledge Loop

Make pattern candidates and standard modules show up where they help:

- in report recommendations,
- in admin review,
- in case detail,
- in future requirement conversion.

The knowledge base should become operational guidance, not only admin data.

## Phase 6 Design: Hardening

Finish with hardening after the core shape is stable:

- consistent permission guard helpers,
- run-level observability,
- token/cost summaries,
- production checklist refresh,
- canary regression script.

## Success Criteria

The full refactor is complete only when current evidence proves:

- `npm run build` passes.
- Fast test suite passes.
- DB integration suite either passes or has a documented, reproducible prerequisite command.
- Detection baseline behavior is preserved or intentionally versioned.
- Large production files have been split where they block maintainability.
- LLM stages have explicit contracts for at least extraction and holistic review.
- Report UX remains Atelier-aligned and is easier to act on.
- Non-production preview/scratch code no longer weighs down production confidence.

## Risks

- Refactoring prompt behavior too early can create invisible product regressions.
- Touching Prisma schema before test baseline is stable can make failures harder to diagnose.
- Splitting UI files without a user-task model can create more files but not less complexity.
- Removing design-preview routes without confirming current users may delete useful review artifacts.

## Decision

Start with Phase 1. It is the highest leverage because it turns the project from "probably works" into "can be changed safely." After Phase 1, execute the remaining phases one at a time with separate implementation plans.
