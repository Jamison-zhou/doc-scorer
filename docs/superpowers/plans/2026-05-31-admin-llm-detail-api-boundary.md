# Admin LLM Detail API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure LLM config patch schema, update payload, duplicate/conflict response mapping, delete blockers, and response bodies out of `app/api/admin/llm/[id]/route.ts`.

**Architecture:** Add `llmDetailRouteModel.ts` beside the route. The model owns patch validation schema, update data construction, next provider/model derivation, duplicate response bodies, Prisma unique/not-found detection, encryption-key failure response, and delete blockers. The route keeps permission checks, JSON parsing, Prisma reads/writes, config loading, API-key encryption, and deletion side effects.

**Tech Stack:** Next.js route handlers, Zod, Prisma payload objects, TypeScript, Vitest.

---

### Task 1: Admin LLM Detail Route Model

**Files:**
- Create: `app/api/admin/llm/[id]/llmDetailRouteModel.test.ts`
- Create: `app/api/admin/llm/[id]/llmDetailRouteModel.ts`
- Modify: `app/api/admin/llm/[id]/route.ts`

- [x] **Step 1: Write the failing test**

Create `app/api/admin/llm/[id]/llmDetailRouteModel.test.ts` covering patch schema validation, update data construction, provider/model derivation, duplicate responses, unique-conflict mapping, delete blockers, and success response bodies.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/llm/[id]/llmDetailRouteModel.test.ts`

Expected: FAIL because `./llmDetailRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `app/api/admin/llm/[id]/llmDetailRouteModel.ts` with the tested helpers, then simplify `route.ts` to import the schema and helpers while preserving permission, database, encryption, and deletion behavior.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/llm/[id]/llmDetailRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin LLM detail API split and latest verification counts.
