# Admin LLM Test API Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move pure LLM test request construction, base URL fallback, timeout clamping, response/error bodies, and sample extraction out of `app/api/admin/llm/[id]/test/route.ts`.

**Architecture:** Add `llmTestRouteModel.ts` beside the route. The model owns not-found/config/decrypt error bodies, provider base URL fallback, endpoint construction, chat-completion test body, fetch headers, timeout clamping, upstream/fetch error bodies, sample extraction, and success body. The route keeps permission checks, route params, Prisma reads, config loading, API-key decryption, fetch execution, logging, and response transport.

**Tech Stack:** Next.js route handlers, TypeScript, Vitest.

---

### Task 1: Admin LLM Test Route Model

**Files:**
- Create: `app/api/admin/llm/[id]/test/llmTestRouteModel.test.ts`
- Create: `app/api/admin/llm/[id]/test/llmTestRouteModel.ts`
- Modify: `app/api/admin/llm/[id]/test/route.ts`

- [x] **Step 1: Write the failing test**

Create `llmTestRouteModel.test.ts` covering error bodies, base URL fallback, endpoint/request construction, timeout clamping, upstream/fetch error bodies, sample extraction, and success body.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- app/api/admin/llm/[id]/test/llmTestRouteModel.test.ts`

Expected: FAIL because `./llmTestRouteModel` does not exist.

- [x] **Step 3: Write minimal implementation**

Create `llmTestRouteModel.ts` with the tested helpers, then simplify the route handler while preserving permission checks, Prisma lookup, config/decrypt logging, fetch behavior, and response semantics.

- [x] **Step 4: Run targeted tests**

Run:

```bash
npm test -- app/api/admin/llm/[id]/test/llmTestRouteModel.test.ts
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

Append a new completed phase to `docs/superpowers/notes/2026-05-30-refactor-progress.md` with the admin LLM test API split and latest verification counts.
