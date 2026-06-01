# Admin LLM API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure LLM config create schema, API-key masking, list item mapping, create payload defaults, duplicate responses, encryption-key response, and create response logic out of `app/api/admin/llm/route.ts`.

**Architecture:** Add `llmRouteModel.ts` beside the route. The model owns create validation schema, masking behavior, list DTO mapping, create data construction, duplicate response bodies, encryption-key failure body, and create success body. The route keeps permission checks, JSON parsing, Prisma reads/writes, config loading, and API-key encrypt/decrypt side effects.

**Tech Stack:** Next.js route handlers, Zod, Prisma payload objects, TypeScript, Vitest.

---

### Task 1: Admin LLM Route Model

**Files:**
- Create: `app/api/admin/llm/llmRouteModel.test.ts`
- Create: `app/api/admin/llm/llmRouteModel.ts`
- Modify: `app/api/admin/llm/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/llm/llmRouteModel.test.ts` covering create schema validation, API-key masking, list item mapping with successful/failed/no-key decrypt paths, create payload defaults, duplicate response bodies, encryption-key response body, and create success response.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/llm/llmRouteModel.test.ts`

Expected: FAIL because `./llmRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/admin/llm/llmRouteModel.ts` with the tested helpers, then simplify `route.ts` to import the schema and helpers while preserving permission, database, encryption, and decryption behavior.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/llm/llmRouteModel.test.ts
```

Expected: pass.

- [x] **Step 5: Run full verification**

Run:

```bash
npm test
npm run build
git diff --check
```

Expected: test suite and build pass. `git diff --check` may print existing LF/CRLF warnings but must exit 0.

- [x] **Step 6: Update progress note**

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin LLM API split and latest verification counts.
