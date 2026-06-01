# LLM Config View Boundaries Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce `components/admin/LLMConfigView.tsx` by extracting shared types, deterministic view helpers, SVG icons, and table rendering while preserving existing admin LLM CRUD behavior.

**Architecture:** Keep request orchestration in `LLMConfigView.tsx`: activate, delete, test connection, flash lifecycle, modal lifecycle, and router refresh. Move reusable contracts to `llmConfigTypes.ts`, pure display decisions to `llmConfigModel.ts`, SVG icons to `LLMConfigIcons.tsx`, and row/table rendering to `LLMConfigTable.tsx`.

**Tech Stack:** Next.js App Router, React client components, Vitest.

---

### Task 1: Shared Types And Model Helpers

**Files:**
- Create: `components/admin/llmConfigTypes.ts`
- Create: `components/admin/llmConfigModel.ts`
- Create: `components/admin/llmConfigModel.test.ts`
- Modify: `components/admin/LLMConfigForm.tsx`
- Modify: `components/admin/LLMConfigView.tsx`

- [ ] **Step 1: Add target tests**

Cover active counting, protocol metadata, parameter summary, action availability, and test-result summary:

```ts
expect(countActiveConfigs([active, inactive])).toBe(1);
expect(getApiProtocolMeta("anthropic")).toEqual({ label: "Anthropic API", title: "Anthropic Messages API" });
expect(getApiProtocolMeta("openai")).toEqual({ label: "OpenAI API", title: "OpenAI 兼容协议" });
expect(formatParameterSummary(active)).toBe("温度 0.2 / 超时 30000ms / 重试 2");
expect(canActivateConfig(active, null)).toBe(false);
expect(canActivateConfig(inactive, null)).toBe(true);
expect(canDeleteConfig(active, null)).toBe(false);
expect(canDeleteConfig(inactive, "inactive-id")).toBe(false);
expect(formatTestResultSummary({ id: "a", ok: true, latency_ms: 123, sample: "pong" })).toEqual({ ok: true, text: "✓ 123ms · pong" });
expect(formatTestResultSummary({ id: "a", ok: false, error: "bad key" })).toEqual({ ok: false, text: "✗ bad key" });
```

- [ ] **Step 2: Run target test and confirm it fails**

Run: `npm test -- components/admin/llmConfigModel.test.ts`

Expected: fail because helper modules do not exist.

- [ ] **Step 3: Create shared types and helpers**

Move `LLMConfigItem`, view props, test-result, and flash types into `llmConfigTypes.ts`. Implement helpers in `llmConfigModel.ts`.

- [ ] **Step 4: Update type imports**

Change `LLMConfigForm.tsx` to import `LLMConfigItem` from `./llmConfigTypes`. Keep `LLMConfigView.tsx` re-exporting `LLMConfigItem` for any existing callers.

- [ ] **Step 5: Run target test**

Run: `npm test -- components/admin/llmConfigModel.test.ts`

Expected: pass.

### Task 2: Icons And Table Boundary

**Files:**
- Create: `components/admin/LLMConfigIcons.tsx`
- Create: `components/admin/LLMConfigTable.tsx`
- Modify: `components/admin/LLMConfigView.tsx`

- [ ] **Step 1: Extract icons**

Move the inline `Ico` and `I` icon map into `LLMConfigIcons.tsx` as `LLM_CONFIG_ICONS`.

- [ ] **Step 2: Extract table**

Move the complete table markup, row action buttons, active/inactive tags, vision badge, empty state, and inline test result display into `LLMConfigTable.tsx`.

- [ ] **Step 3: Wire callbacks**

`LLMConfigTable` receives `items`, `busyId`, `testResult`, `onTest`, `onActivate`, `onEdit`, and `onDelete`. It does not own fetches, modals, router refresh, or flash state.

### Task 3: Verification And Progress Record

**Files:**
- Modify: `docs/superpowers/notes/2026-05-30-refactor-progress.md`

- [ ] **Step 1: Run target test**

Run: `npm test -- components/admin/llmConfigModel.test.ts`

Expected: pass.

- [ ] **Step 2: Run full tests**

Run: `npm test`

Expected: pass with the known skipped true-DB suites.

- [ ] **Step 3: Run production build**

Run: `npm run build`

Expected: pass; known warnings may remain (`pg-native`, `app/layout.tsx` custom font, Prisma static-generation warning).

- [ ] **Step 4: Run whitespace check**

Run: `git diff --check`

Expected: exit code 0. LF/CRLF warnings are acceptable on this Windows workspace.

- [ ] **Step 5: Update progress notes**

Add Phase 5h to `docs/superpowers/notes/2026-05-30-refactor-progress.md`, record target/full verification, and record line movement for `components/admin/LLMConfigView.tsx`.

No commit: the user explicitly requested no commit in this thread.
