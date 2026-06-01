# Admin Settings Boundaries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce `app/admin/settings/page.tsx` by extracting settings data loading, environment/default handling, active LLM display helpers, and focused read-only settings components.

**Architecture:** Keep auth/permission redirects and page heading in `page.tsx`. Move database aggregation and environment collection to `settingsData.ts`, deterministic masking/default/format helpers to `settingsModel.ts`, and the KPI strip, active LLM card, and environment table into focused server components.

**Tech Stack:** Next.js App Router server components, Prisma, Vitest, existing admin CSS classes.

---

### Task 1: Settings Model Helpers And Tests

**Files:**
- Create: `app/admin/settings/settingsTypes.ts`
- Create: `app/admin/settings/settingsModel.ts`
- Create: `app/admin/settings/settingsModel.test.ts`

- [x] **Step 1: Add target tests**

Cover:

```ts
expect(maskDatabaseUrl(undefined)).toBe("(unset)");
expect(maskDatabaseUrl("postgres://user:secret@host:5432/db")).toBe("postgres://user:***@host:5432/db");
expect(buildSettingsEnv({ NODE_ENV: "test", DATABASE_URL: "postgres://u:p@h/db" }).NODE_ENV).toBe("test");
expect(buildSettingsEnv({}).MAX_UPLOAD_BYTES).toBe("10485760 (10MB default)");
expect(buildSettingsEnv({}).LLM_PROVIDER).toBe("(auto)");
expect(isMutedEnvValue("(unset)")).toBe(true);
expect(isMutedEnvValue("100 (default)")).toBe(true);
expect(isMutedEnvValue("production")).toBe(false);
expect(formatSettingsCount(12345)).toBe("12,345");
expect(formatActiveLlmBaseUrl(null)).toBe("(用服务商默认地址)");
expect(formatActiveLlmParams({ temperature: 0.2, timeout_ms: 30000 })).toBe("0.2 / 30000ms");
```

- [x] **Step 2: Run target test and confirm it fails**

Run: `npm test -- app/admin/settings/settingsModel.test.ts`

Expected: fail because model modules do not exist.

- [x] **Step 3: Create types and model module**

Export:
- `SettingsEnv`
- `SettingsActiveLlm`
- `SettingsInfo`
- `maskDatabaseUrl`
- `buildSettingsEnv`
- `isMutedEnvValue`
- `formatSettingsCount`
- `formatActiveLlmBaseUrl`
- `formatActiveLlmParams`

- [x] **Step 4: Run target test**

Run: `npm test -- app/admin/settings/settingsModel.test.ts`

Expected: pass.

### Task 2: Data Loader Boundary

**Files:**
- Create: `app/admin/settings/settingsData.ts`
- Modify: `app/admin/settings/page.tsx`

- [x] **Step 1: Move database and environment loading**

Create `loadSettingsInfo(env = process.env): Promise<SettingsInfo>` with the current active LLM query and counts.

- [x] **Step 2: Wire page data loading**

Update `page.tsx` to call `loadSettingsInfo()` and remove inline database/env construction.

### Task 3: Settings Rendering Components

**Files:**
- Create: `app/admin/settings/SettingsKpiStrip.tsx`
- Create: `app/admin/settings/ActiveLlmCard.tsx`
- Create: `app/admin/settings/SettingsEnvTable.tsx`
- Modify: `app/admin/settings/page.tsx`

- [x] **Step 1: Extract KPI strip**

Move the four database count cards into `SettingsKpiStrip.tsx`. It receives `info: SettingsInfo`.

- [x] **Step 2: Extract active LLM card**

Move the active LLM section and empty warning into `ActiveLlmCard.tsx`. It receives `activeLlm: SettingsActiveLlm | null`.

- [x] **Step 3: Extract environment table**

Move the read-only environment variable table into `SettingsEnvTable.tsx`. It receives `env: SettingsEnv`.

- [x] **Step 4: Simplify page composition**

`page.tsx` should keep only:
- auth
- permission redirect
- `loadSettingsInfo()`
- page heading
- the three extracted settings components
- the final optimization note

### Task 4: Verification And Progress Record

**Files:**
- Modify: `docs/superpowers/notes/2026-05-30-refactor-progress.md`

- [x] **Step 1: Run target test**

Run: `npm test -- app/admin/settings/settingsModel.test.ts`

Expected: pass.

- [x] **Step 2: Run full tests**

Run: `npm test`

Expected: pass with the known skipped true-DB suites.

- [x] **Step 3: Run production build**

Run: `npm run build`

Expected: pass; known warnings may remain (`pg-native`, `app/layout.tsx` custom font, Prisma static-generation warning).

- [x] **Step 4: Run whitespace check**

Run: `git diff --check`

Expected: exit code 0. LF/CRLF warnings are acceptable on this Windows workspace.

- [x] **Step 5: Update progress notes**

Add Phase 5m to `docs/superpowers/notes/2026-05-30-refactor-progress.md`, record target/full verification, and record line movement for `app/admin/settings/page.tsx`.

No commit: the user explicitly requested no commit in this thread.
