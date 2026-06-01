# Refactor Progress, 2026-05-30

## Completed Phases

1. Phase 1: build and default test baseline.
2. Phase 2: document ingestion boundary.
3. Phase 3a: extractor LLM contract.
4. Phase 3b: D0 holistic-review LLM contract.
5. Phase 4a: report Markdown formatter boundary.
6. Phase 6a: LLM JSON repair boundary.
7. Phase 6b: LLM model compatibility boundary.
8. Phase 6c: LLM HTTP error boundary.
9. Phase 6d: LLM API key crypto boundary.
10. Phase 6e: LLM vision gating boundary.
11. Phase 6f: LLM vision content builder boundary.
12. Phase 6g: OpenAI-compatible LLM client boundary.
13. Phase 6h: Anthropic LLM client boundary.
14. Phase 4b: report score and issue-list component boundaries.
15. Phase 4c: report status/action and view-model boundaries.
16. Phase 4d: verification report issue-group, modal, and view-model boundaries.
17. Phase 1b: documented test matrix and DB/E2E prerequisites.
18. Phase 1c: moved design-preview pages out of the production app route tree.
19. Phase 5a: user table types, view-model, row, icon, and modal boundaries.
20. Phase 5b: case detail types, view-model, read-only subviews, and edit-modal boundaries.
21. Phase 5c: standard-modules types, view-model, table, and drawer boundaries.
22. Phase 5d: run-actions types, view-model, preview-modal, and diff-modal boundaries.
23. Phase 5e: register form schema/model, CTA, and password-field boundaries.
24. Phase 5f: history-list types, pure helpers, and archived-case chip boundary.
25. Phase 5g: dropzone upload model helpers and status-view boundaries.
26. Phase 5h: LLM config types, view-model helpers, icon, and table boundaries.
27. Phase 5i: maintenance action contracts, confirmation/log helpers, action-list, and log-view boundaries.
28. Phase 5j: usage stats data loader, anonymous aggregation helpers, KPI, trend, stage-table, and team-card boundaries.
29. Phase 5k: conversions-list paging/status helpers, data loader, empty state, table, and pagination boundaries.
30. Phase 5l: conversion-detail display helpers, data loader, breadcrumb, header, status notice, and breakdown-section boundaries.
31. Phase 5m: settings environment/default helpers, data loader, KPI strip, active-LLM card, and env-table boundaries.
32. Phase 5n: samples filter/KPI/date helpers, disabled actions, readiness notice, category filter, table, and footnote boundaries.
33. Phase 5o: snapshots display/payload helpers, timeline, empty state, and create-modal boundaries.
34. Phase 6i: detect API upload/history pure helpers and route-model boundary.
35. Phase 5p: samples page expected-issue/category data-shaping boundary.
36. Phase 6j: conversions API request validation, pagination, and response mapping boundary.
37. Phase 6k: attach-solution API upload/run-blocker/payload boundary.
38. Phase 6l: feedback API body validation, issue lookup, blocker, upsert, and response boundary.
39. Phase 6m: detect-detail GET/DELETE access and response mapping boundary.
40. Phase 6n: admin-search query normalization, label, date, and result mapping boundary.
41. Phase 6o: admin-cases list query, filter, archived count, response, and manual create payload boundary.
42. Phase 6p: admin-case-detail response, reviewer update, standard-module usage, and not-found error boundary.
43. Phase 6q: register API account normalization, roster blockers, uniqueness conflict, and create-payload boundary.
44. Phase 6r: admin-users create schema, email normalization, default quota, initial password, and response boundary.
45. Phase 6s: admin-user-detail patch schema, self-guard, force-logout, soft-delete, and not-found boundary.
46. Phase 6t: admin LLM detail patch schema, update payload, duplicate/conflict, encryption-key, and delete-blocker boundary.
47. Phase 6u: admin LLM list/create schema, API-key masking, default payload, duplicate, and encryption-key boundary.
48. Phase 6v: detect preflight error/success body, multipart field, previous-run blocker, no-text fallback, and recommendation boundary.
49. Phase 6w: admin users import-csv file validation, row-limit, counters, row-failure, password, and create/update payload boundary.
50. Phase 6x: me-avatar upload validation, format mismatch, error body, URL, and update-payload boundary.
51. Phase 6y: admin maintenance request schema, cutoff/operator, confirm/log, affected, orphan-id, and candidate response boundary.
52. Phase 6z: detect-download access, not-ready, pretty JSON, UTC filename, and attachment-header boundary.
53. Phase 6aa: admin run raw-docx/preview-pdf shared file blocker, error body, filename, and inline-header boundary.
54. Phase 6ab: admin runlogs list serialization, CSV export, export headers, stats cutoff, percentile, provider, and cache-header boundary.
55. Phase 6ac: admin cases export query mapping, where construction, CSV escaping, reviewer, CSV body, limit, and attachment-header boundary.
56. Phase 6ad: admin snapshots create schema, invalid/list/created responses, creator fallback, detector-version, create-payload, and unique-name boundary.
57. Phase 6ae: admin sidebar-counts cutoff, raw-row mapping, zero fallback, and cache-header boundary.
58. Phase 6af: uploads guard path whitelist, run-id extraction, upload error bodies, content-type, and cache-header boundary.
59. Phase 6ag: pattern-candidate detail serialization, PATCH status validation, review update, update response, and small-body boundary.
60. Phase 6ah: pattern-candidate promote conflict responses, promoted-by selection, module create payload, candidate update payload, and success-body boundary.
61. Phase 6ai: runs rerun/baseline shared access, quota response, create payload, queue payload, enqueue error, and success-body boundary.
62. Phase 6aj: admin case generate-breakdown source text, project-name fallback, LLM error body, generated-by, update payload, and success-body boundary.
63. Phase 6ak: admin LLM test base URL, endpoint, prompt body, headers, timeout clamp, error bodies, sample extraction, and success-body boundary.
64. Phase 6al: cases/mine query parsing, cursor handling, where/take helpers, response mapping, cache header, and unauthorized-body boundary.
65. Phase 6am: runs diff access, current-run blocker, previous-run where helper, no-previous body, and diff response mapping boundary.
66. Phase 6an: admin standard-module detail serialization, PATCH validation, update payload, update response, and small-body boundary.
67. Phase 6ao: me-password body validation, same-password guard, update payload, success body, and small error-body boundary.
68. Phase 6ap: me profile unauthorized/not-found bodies, quota response, pattern trend, and response mapping boundary.
69. Phase 6aq: health status, LLM-config detection, full body, and HEAD status boundary.
70. Phase 6ar: admin roster list query, create body validation, single/batch payload, and success/error body boundary.
71. Phase 6as: admin roster detail PATCH validation, delete mode, soft-delete payload, and small response-body boundary.
72. Phase 6at: pattern-candidates list status parsing, Prisma query, source-file count, date serialization, and response-body boundary.
73. Phase 6au: standard-modules active parsing, Prisma query, owner/candidate mapping, date serialization, and response-body boundary.
74. Phase 6av: conversion detail select query, not-found body, date serialization, run/file flattening, and response-body boundary.
75. Phase 6aw: history API limit parsing, invalid-input body, query args, no-store headers, and response-body boundary.
76. Phase 6ax: admin case attach-solution body validation, case query, conflict/not-found bodies, transaction payloads, and success-body boundary.
77. Phase 6ay: admin reset-password self-guard, target query, update payload, not-found body, and success-body boundary.
78. Phase 6az: admin snapshot detail/delete query args, not-found body, delete success body, and detail serialization boundary.
79. Phase 6ba: admin LLM activate lookup args, deactivate-all args, activate args, updated-by fallback, not-found body, and success-body boundary.
80. Phase 6bb: avatar read unauthorized/forbidden/not-found/read-failed bodies, access decision, and image response-header boundary.
81. Phase 6bc: auth departments client-IP parsing, rate-limit response, roster query, no-store headers, and departments body boundary.
82. Phase 6bd: force-logout-check secret selection, JWT token options, token identity validation, and response-body boundary.
83. Phase 6be: admin users import CSV template body, UTF-8 BOM, and download-header boundary.
84. Phase 6bf: admin permissions removed endpoint status and body boundary.
85. Phase 6bg: me onboard user-id, unauthorized, update payload, and success-body boundary.
86. Phase 5q: admin home range parsing, daily count filling, AI status, and sparkline helper boundary.
87. Phase 5r: admin overview range, aggregate row, theme, and display helper boundary.
88. Phase 5s: runlogs table formatting, query-state, status, grade, and token-usage helper boundary.
89. Phase 5t: case list filter parsing, URL/API query construction, initial detection, API row mapping, KPI data, and outcome display helper boundary.
90. Phase 5u: holistic review counts, audited-clean section hints, severity metadata, filtering, rich-text segmentation, and clipboard renderer boundary.
91. Phase 5v: compare view tagged issue diff, holistic diff, holistic-mode detection, row filtering/counting/sorting, and date formatting boundary.
92. Phase 5w: roster table search normalization, department aggregation, status/department/search filtering, KPI counts, pagination, and batch-paste parsing boundary.
93. Phase 5x: admin ops cutoff, latency percentile, fail-rate, AI status, error ratio, and token-format helper boundary.
94. Phase 5y: command palette search URL, shortcut detection, result grouping, active-index navigation, and target lookup boundary.
95. Phase 5z: login form account validation, account normalization, error mapping, and sign-in payload boundary.
96. Phase 5aa: user detail header role label, contact/date display, patch decision, delete copy, and reset-password parsing boundary.
97. Phase 5ab: help page table-of-contents, screenshot metadata, quota display, and article primitive boundaries.
98. Phase 5ac: admin user detail KPI, score trend, status, time, upload-size, table, and file-list boundaries.
99. Phase 5ad: admin runlog detail metrics, status, trace serialization, D0 section, and page-part boundaries.
100. Phase 5ae: detect report page compare selection, route-mode, completion timestamp, initial case, and failed-view boundaries.
101. Phase 5af: user-table modal quota, add-user payload, CSV display model, modal-shell, add-user, import, and reset-password component boundaries.
102. Phase 5ag: runlogs table status-chip, pagination, shared-type, stats panel, filter bar, data table, row, and footnote boundaries.
103. Phase 5ah: runlogs parts latency-row, token-card state, stats panel file, and data-table file boundaries.

## Current Verification

- Targeted document-ingestion and worker tests: passed.
- Targeted extractor contract/extractor/pipeline tests: passed.
- Targeted D0 contract/D0/pipeline tests: passed.
- Targeted report Markdown helper tests: passed.
- Targeted report and verification component/view-model tests: passed.
- Targeted LLM JSON repair/model compatibility/HTTP error/API key crypto/vision gating/vision content tests: passed.
- Targeted OpenAI-compatible and Anthropic LLM public-entry tests: passed.
- Targeted user-table view-model tests: passed.
- Targeted case-detail view-model tests: passed.
- Targeted standard-modules view-model tests: passed.
- Targeted run-actions view-model tests: passed.
- Targeted register-form model tests: passed.
- Targeted history-list model tests: passed.
- Targeted dropzone model tests: passed.
- Targeted LLM config model tests: passed.
- Targeted maintenance model tests: passed.
- Targeted usage model tests: passed.
- Targeted conversions-list model tests: passed.
- Targeted conversion-detail model tests: passed.
- Targeted settings model tests: passed.
- Targeted samples panel model tests: passed.
- Targeted snapshots panel model tests: passed.
- Targeted detect route model and POST route tests: passed.
- Targeted samples page model and samples panel model tests: passed.
- Targeted conversions API route model and conversion-list model tests: passed.
- Targeted attach-solution route model and route tests: passed.
- Targeted feedback route model and feedback POST route tests: passed.
- Targeted detect-detail route model and GET route tests: passed.
- Targeted admin-search route model tests: passed.
- Targeted admin-cases route model tests: passed.
- Targeted admin-case-detail route model tests: passed.
- Targeted register route model tests: passed.
- Targeted admin-users route model tests: passed.
- Targeted admin-user-detail route model tests: passed.
- Targeted admin LLM detail route model tests: passed.
- Targeted admin LLM route model tests: passed.
- Targeted detect preflight route model tests: passed.
- Targeted admin users import-csv route model tests: passed.
- Targeted me-avatar route model tests: passed.
- Targeted admin maintenance route model tests: passed.
- Targeted detect-download route model and integration tests: passed.
- Targeted admin run file response model tests: passed.
- Targeted admin runlogs route model tests: passed.
- Targeted admin cases export route model tests: passed.
- Targeted admin snapshots route model tests: passed.
- Targeted admin sidebar-counts route model tests: passed.
- Targeted uploads guard route model tests: passed.
- Targeted pattern-candidate detail route model tests: passed.
- Targeted pattern-candidate promote route model tests: passed.
- Targeted runs rerun route model tests: passed.
- Targeted admin case generate-breakdown route model tests: passed.
- Targeted admin LLM test route model tests: passed.
- Targeted cases/mine route model tests: passed.
- Targeted runs diff route model tests: passed.
- Targeted admin standard-module detail route model tests: passed.
- Targeted me-password route model tests: passed.
- Targeted me route model tests: passed.
- Targeted health route model tests: passed.
- Targeted admin roster route model tests: passed.
- Targeted admin roster detail route model tests: passed.
- Targeted pattern-candidates route model tests: passed.
- Targeted standard-modules route model tests: passed.
- Targeted conversion detail route model tests: passed.
- Targeted history route model tests: passed.
- Targeted admin case attach-solution route model tests: passed.
- Targeted admin reset-password route model tests: passed.
- Targeted admin snapshot detail route model tests: passed.
- Targeted admin LLM activate route model tests: passed.
- Targeted avatar read route model tests: passed.
- Targeted auth departments route model tests: passed.
- Targeted force-logout-check route model tests: passed.
- Targeted admin users import-csv template route model tests: passed.
- Targeted admin permissions removed route model tests: passed.
- Targeted me onboard route model tests: passed.
- Targeted admin home model tests: passed.
- Targeted admin overview model tests: passed.
- Targeted runlogs table model tests: passed.
- Targeted case list model tests: passed.
- Targeted holistic review view model tests: passed.
- Targeted compare view model tests: passed.
- Targeted roster table model tests: passed.
- Targeted admin ops page model tests: passed.
- Targeted command palette model tests: passed.
- Targeted login form model tests: passed.
- Targeted user detail header model tests: passed.
- Targeted help page model tests: passed.
- Targeted admin user detail page model tests: passed.
- Targeted admin runlog detail page model tests: passed.
- Targeted detect report page model tests: passed.
- Targeted user-table modal model tests: passed.
- `npx tsc --noEmit`: passed (2026-06-01 wrap-up; test-only TS fixes in cases/sidebar/extractor tests).
- `npm run test:db`: passed (2026-06-01; 5 files / 58 tests).
- Dual-remote push (2026-06-01): `origin` Codeup + `github` https://github.com/Jamison-zhou/doc-scorer — branch `codex/refactor-lightweight-superpowers` @ `17b20b6`.
- `npm test`: passed, 144 passed test files, 6 skipped true-DB suites, 940 passed tests, 69 skipped tests.
- `npm run build`: passed.
- `docs/testing.md`: documents default, true-DB, true-DB+LLM, and build gates.
- `app/design-preview` no longer exists; preview source files are preserved under `docs/design-preview-app`.
- Production build now generates 60 static pages instead of 73; `/design-preview` routes no longer appear in the route list.

## File Size Movement

- `lib/platform/llm.ts`: reduced from 642 lines to 173 lines by extracting provider clients and helper boundaries.
- `app/detect/[id]/ReportView.tsx`: reduced from about 1000 lines to 509 lines by extracting score summary, issue-list, report-status, and view-model modules.
- `app/detect/[id]/VerificationReportView.tsx`: reduced from 1014 lines to 576 lines by extracting issue groups, rerun modal, and verification view-model modules.
- `app/detect/[id]/HolisticReviewView.tsx`: reduced from 499 lines to 395 lines by extracting counts, audited-clean section hints, severity metadata, filtering, rich-text segmentation, and clipboard renderers into `holisticReviewViewModel.ts`.
- `app/detect/[id]/CompareView.tsx`: reduced from 394 lines to 305 lines by extracting tagged issue diff construction, D0 holistic diff construction, holistic-mode detection, compare-row filtering/counting/sorting, and date formatting into `compareViewModel.ts`.
- `components/admin/UserTable.tsx`: reduced from 914 lines to 285 lines by extracting user-table types, pure helpers, row rendering, shared icons, and modal components.
- `components/admin/users/UserTableModals.tsx`: reduced from 366 lines to 3 lines by extracting quota/payload/import-display helpers, a shared modal shell, and the add-user, CSV import, and reset-password modals into focused files.
- `components/admin/UserDetailHeader.tsx`: reduced from 324 lines to 317 lines by extracting role labels, contact fallback, full timestamp formatting, editable patch decisions, delete confirmation copy, and reset-password parsing into `userDetailHeaderModel.ts`.
- `app/help/page.tsx`: reduced from 339 lines to 200 lines by extracting table-of-contents data, screenshot metadata, top-nav quota mapping, and reusable article primitives into `helpPageModel.ts` and `helpPageParts.tsx`.
- `app/admin/users/[id]/page.tsx`: reduced from 306 lines to 111 lines by extracting KPI rows, score-trend ordering, status labels/classes, elapsed-time/date/upload-size formatting, recent-run table, and upload-file list into `userDetailPageModel.ts` and `UserDetailPageParts.tsx`.
- `app/admin/runlogs/[id]/page.tsx`: reduced from 230 lines to 96 lines by extracting token/size/time/status helpers, metric-row construction, trace serialization, breadcrumb/header/actions, metrics row, failure banner, and D0 holistic section into `runlogDetailPageModel.ts` and `RunlogDetailPageParts.tsx`.
- `app/detect/[id]/page.tsx`: reduced from 283 lines to 222 lines by extracting compare-id normalization, previous-run fallback selection, compare visibility, route-mode selection, completed timestamp fallback, solution-attach initial case mapping, and failed-view rendering into `reportPageModel.ts` and `ReportPageParts.tsx`.
- `components/admin/ReviewMode.tsx`: reduced from 323 lines to 306 lines by extracting outcome options, issue-count chips, PATCH body construction, and keyboard action mapping into `reviewModeModel.ts`.
- `components/admin/AdminTopBar.tsx`: reduced from 314 lines to 290 lines by extracting path-derived section labels, avatar fallback text, range pill constants, active range selection, and search hint copy into `adminTopBarModel.ts`.
- `components/admin/BreakdownView.tsx`: reduced from 305 lines to 228 lines by extracting generation request selection, generation response parsing, generated-at display formatting, and Markdown/HTML clipboard rendering into `breakdownViewModel.ts`.
- `components/admin/AdminSidebar.tsx`: reduced from 294 lines to 266 lines by extracting compact count formatting, active-link detection, permission filtering, async count normalization, and health-status display mapping into `adminSidebarModel.ts`.
- `components/admin/LLMConfigForm.tsx`: reduced from 270 lines to 239 lines by extracting provider presets, initial form state, preset switching, provider/hint derivation, validation, and save request construction into `llmConfigFormModel.ts`.
- `app/admin/role-reference/page.tsx`: reduced from 280 lines to 248 lines by extracting active role order, role labels, permission labels, short permission keys, permission-set construction, and admin override checks into `roleReferenceModel.ts`.
- `app/admin/standards/page.tsx`: reduced from 274 lines to 272 lines by extracting coverage-rate calculation, module sorting, reuse-count fallback, reviewer fallback, and pending-overflow visibility into `standardsPageModel.ts`.
- `components/admin/CaseList.tsx`: reduced from 503 lines to 400 lines by extracting filter parsing, URL/API query construction, initial detection, API row mapping, KPI data, and outcome display helpers into `caseListModel.ts`.
- `components/admin/CaseDetail.tsx`: reduced from 750 lines to 401 lines by extracting case-detail types, pure helpers, read-only subviews, and the edit modal.
- `components/admin/RosterTable.tsx`: reduced from 378 lines to 334 lines by extracting search normalization, department aggregation, filters, KPI counts/data, pagination, and batch-paste parsing into `rosterTableModel.ts`.
- `components/admin/StandardModulesPanel.tsx`: reduced from 655 lines to 192 lines by extracting standard-module contracts, pure helpers, module/candidate tables, and the detail drawer.
- `components/admin/RunActions.tsx`: reduced from 574 lines to 136 lines by extracting run-action contracts, pure helpers, preview modal, and diff modal.
- `components/admin/RunLogsTable.tsx`: reduced from 493 lines to 104 lines by extracting date/duration/token formatting, query-state construction, status chips, pagination, status/grade/token metadata, shared types, stats panel, filter bar, table, row rendering, badges, and footnote into `runLogsTableModel.ts`, `runLogsTableTypes.ts`, and `RunLogsTableParts.tsx`.
- `components/admin/RunLogsTableParts.tsx`: reduced from 404 lines to 94 lines by extracting stats-card display decisions into `runLogsTableModel.ts`, moving the stats panel/cards into `RunLogsStatsPanel.tsx`, and moving table/row/badge rendering into `RunLogsDataTable.tsx`.
- `components/admin/CommandPalette.tsx`: reduced from 397 lines to 387 lines by extracting search URL construction, shortcut detection, stable result grouping, active-index navigation, and active target lookup into `commandPaletteModel.ts`.
- `components/admin/LLMConfigView.tsx`: reduced from 302 lines to 180 lines by extracting shared types, pure helpers, icons, and the provider table.
- `components/admin/MaintenancePanel.tsx`: reduced from 173 lines to 112 lines by extracting maintenance action contracts, pure helpers, action-list, and log-view components.
- `app/admin/usage/page.tsx`: reduced from 414 lines to 51 lines by extracting usage data loading, pure anonymous aggregation helpers, and dashboard presentation components.
- `app/admin/conversions/page.tsx`: reduced from 245 lines to 57 lines by extracting conversion-list data loading, paging/status helpers, empty state, table, and pagination components.
- `app/admin/conversions/[id]/page.tsx`: reduced from 172 lines to 38 lines by extracting conversion-detail data loading, display helpers, breadcrumb, header, status notice, and breakdown-section components.
- `app/admin/overview/page.tsx`: reduced from 512 lines to 425 lines by extracting range parsing, local date bounds, aggregate row mapping, theme aggregation, and display helpers into `overviewModel.ts`.
- `app/admin/settings/page.tsx`: reduced from 140 lines to 56 lines by extracting settings data loading, environment/default helpers, KPI strip, active-LLM card, and env-table components.
- `components/admin/SamplesPanel.tsx`: reduced from 185 lines to 60 lines by extracting samples filter/KPI/date helpers, disabled actions, readiness notice, category filter, table, and footnote components.
- `components/admin/SnapshotsPanel.tsx`: reduced from 158 lines to 67 lines by extracting snapshots display/payload helpers, timeline, empty state, and create-modal components.
- `app/(auth)/register/RegisterForm.tsx`: reduced from 628 lines to 325 lines by extracting schema/model helpers, the CTA button, and password-field rendering.
- `app/(auth)/login/LoginForm.tsx`: reduced from 350 lines to 321 lines by extracting account validation, normalization, lockout/NextAuth error copy, and credentials sign-in payload construction into `loginFormModel.ts`.
- `app/admin/page.tsx`: reduced from 521 lines to 479 lines by extracting range parsing, daily count filling, AI status mapping, and sparkline helpers into `adminHomeModel.ts`.
- `app/admin/ops/page.tsx`: reduced from 428 lines to 402 lines by extracting cutoff dates, latency percentiles, fail rate, AI status text, error aggregation ratios, and token formatting into `opsPageModel.ts`.
- `app/HistoryList.tsx`: reduced from 559 lines to 440 lines by extracting shared types/helpers and archived-case chip rendering.
- `app/Dropzone.tsx`: reduced from 558 lines to 319 lines by extracting upload model helpers and status-view components.
- `app/api/detect/route.ts`: reduced from 349 lines to 311 lines by extracting upload limit/docx/form/quota/run-data/history mapping helpers into `detectRouteModel.ts`.
- `app/admin/samples/page.tsx`: reduced from 54 lines to 23 lines by extracting expected-issue counting, row mapping, and category aggregation into `samplesPageModel.ts`.
- `app/api/admin/conversions/route.ts`: reduced from 232 lines to 196 lines by extracting run-id parsing, run conversion blockers, project-name fallback, pagination, and list-item mapping into `conversionsRouteModel.ts`.
- `app/api/runs/[id]/attach-solution/route.ts`: reduced from 211 lines to 189 lines by extracting upload limit/docx/file-id helpers, run blockers, title derivation, and DB payload builders into `attachSolutionRouteModel.ts`.
- `app/api/detect/[id]/feedback/route.ts`: reduced from 198 lines to 147 lines by extracting Zod body validation, report issue lookup, permission/status blockers, upsert args, and success-body mapping into `feedbackRouteModel.ts`.
- `app/api/detect/[id]/route.ts`: reduced from 183 lines to 70 lines by extracting GET/DELETE access blockers and status-specific response mapping into `detectDetailRouteModel.ts`.
- `app/api/admin/search/route.ts`: reduced from 172 lines to 81 lines by extracting query normalization, labels, date formatting, and result mapping into `searchRouteModel.ts`.
- `app/api/admin/cases/route.ts`: reduced from 184 lines to 105 lines by extracting list query parsing, Prisma filters, archived counting, response shaping, run-link blockers, and manual create payloads into `casesRouteModel.ts`.
- `app/api/admin/cases/[id]/route.ts`: reduced from 159 lines to 125 lines by extracting detail/delete responses, reviewer update payloads, standard-module change detection, usage-count updates, and Prisma P2025 detection into `caseDetailRouteModel.ts`.
- `app/api/auth/register/route.ts`: reduced from 179 lines to 94 lines by extracting schema validation, account normalization, rate-limit formatting, roster blockers, create payloads, and Prisma P2002 response mapping into `registerRouteModel.ts`.
- `app/api/admin/users/route.ts`: reduced from 124 lines to 73 lines by extracting create schema, email normalization, quota defaults, initial-password formatting, create payloads, and response shaping into `usersRouteModel.ts`.
- `app/api/admin/users/[id]/route.ts`: reduced from 132 lines to 99 lines by extracting patch schema, empty/self guards, force-logout decisions, soft-delete payloads, response wrappers, and Prisma P2025 detection into `userDetailRouteModel.ts`.
- `app/api/admin/llm/[id]/route.ts`: reduced from 134 lines to 92 lines by extracting patch schema, update payload construction, provider/model duplicate mapping, encryption-key failure body, unique/not-found error mapping, and delete blockers into `llmDetailRouteModel.ts`.
- `app/api/admin/llm/route.ts`: reduced from 120 lines to 72 lines by extracting create schema, API-key masking, list DTO mapping, create defaults, duplicate responses, encryption-key failure body, and create response shaping into `llmRouteModel.ts`.
- `app/api/detect/preflight/route.ts`: reduced from 131 lines to 64 lines by extracting preflight response bodies, multipart field validation, previous-run blockers, no-comparable-text fallback, and recommendation logic into `preflightRouteModel.ts`.
- `app/api/admin/users/import-csv/route.ts`: reduced from 112 lines to 69 lines by extracting file validation, row-limit response, counters, failed-row errors, random password formatting, and create/update payload helpers into `importCsvRouteModel.ts`.
- `app/api/me/avatar/route.ts`: reduced from 134 lines to 92 lines by extracting upload validation, format mismatch responses, image/storage/database error bodies, avatar URL formatting, and update payload helpers into `avatarRouteModel.ts`.
- `app/api/admin/maintenance/route.ts`: reduced from 105 lines to 90 lines by extracting request schema, cutoff/operator derivation, confirm response, audit log line, affected response, orphan-id mapping, and candidate response helpers into `maintenanceRouteModel.ts`.
- `app/api/detect/[id]/download/route.ts`: reduced from 130 lines to 58 lines by extracting download access checks, no-store error bodies, not-ready blockers, pretty JSON fallback, UTC filename formatting, and attachment headers into `downloadRouteModel.ts`.
- `app/api/admin/runs/[id]/raw-docx/route.ts`: reduced from 88 lines to 49 lines by sharing run-file blockers, storage error bodies, and inline DOCX headers through `runFileResponseModel.ts`.
- `app/api/admin/runs/[id]/preview-pdf/route.ts`: reduced from 88 lines to 56 lines by sharing run-file blockers, storage/PDF error bodies, PDF filename conversion, and inline PDF headers through `runFileResponseModel.ts`.
- `app/api/admin/runlogs/route.ts`: reduced from 89 lines to 48 lines by extracting list row serialization into `runlogsRouteModel.ts`.
- `app/api/admin/runlogs/export/route.ts`: reduced from 82 lines to 49 lines by extracting CSV escaping, elapsed/user formatting, CSV assembly, export limit, and attachment headers into `runlogsRouteModel.ts`.
- `app/api/admin/runlogs/stats/route.ts`: reduced from 48 lines to 46 lines by extracting stats cutoff, latency percentiles, fail rate, provider token summary, and cache headers into `runlogsRouteModel.ts`.
- `app/api/admin/cases/export/route.ts`: reduced from 86 lines to 48 lines by extracting export query mapping, Prisma where construction, CSV escaping, reviewer formatting, CSV body assembly, export limit, and attachment headers into `caseExportRouteModel.ts`.
- `app/api/admin/snapshots/route.ts`: reduced from 86 lines to 72 lines by extracting create schema, invalid/list/created responses, creator fallback, detector versions, create payload, and unique-name error mapping into `snapshotsRouteModel.ts`.
- `app/api/admin/sidebar-counts/route.ts`: reduced from 47 lines to 46 lines by extracting 30-day cutoff calculation, raw BigInt row mapping, zero fallback, and cache headers into `sidebarCountsRouteModel.ts`.
- `app/api/uploads/[...path]/route.ts`: reduced from 87 lines to 71 lines by extracting upload path validation, run-id extraction, upload error bodies, content-type lookup, and file cache headers into `uploadsRouteModel.ts`.
- `app/api/admin/pattern-candidates/[id]/route.ts`: reduced from 94 lines to 83 lines by extracting detail date serialization, PATCH status validation, review update payload, update response shaping, and small error/success bodies into `patternCandidateDetailRouteModel.ts`.
- `app/api/admin/pattern-candidates/[id]/promote/route.ts`: reduced from 78 lines to 75 lines by extracting promote conflict responses, promoted-by selection, module create payload, candidate update payload, and success body into `patternCandidatePromoteRouteModel.ts`.
- `app/api/runs/[id]/rerun/route.ts`: reduced from 88 lines to 79 lines by extracting shared rerun access, quota, create payload, queue payload, enqueue error, and success bodies into `runRerunRouteModel.ts`.
- `app/api/runs/[id]/rerun-baseline/route.ts`: reduced from 105 lines to 95 lines by sharing rerun access, quota, create payload, queue payload, enqueue error, and success bodies through `runRerunRouteModel.ts`.
- `app/api/admin/cases/[id]/generate-breakdown/route.ts`: reduced from 88 lines to 87 lines by extracting source-text selection, project-name fallback, LLM error bodies, generated-by derivation, update payload, and success body into `caseGenerateBreakdownRouteModel.ts`.
- `app/api/admin/llm/[id]/test/route.ts`: reduced from 79 lines to 66 lines by extracting base URL fallback, endpoint, prompt body, headers, timeout clamp, error bodies, sample extraction, and success body into `llmTestRouteModel.ts`.
- `app/api/cases/mine/route.ts`: reduced from 72 lines to 53 lines by extracting query parsing, cursor handling, where/take helpers, response mapping, cache header, and unauthorized body into `casesMineRouteModel.ts`.
- `app/api/runs/[id]/diff/route.ts`: reduced from 68 lines to 64 lines by extracting access checks, current-run blockers, previous-run query construction, no-previous body, and diff response mapping into `runDiffRouteModel.ts`.
- `app/api/admin/standard-modules/[id]/route.ts`: reduced from 68 lines to 58 lines by extracting detail serialization, PATCH body validation, update payload, update response, and small error bodies into `standardModuleDetailRouteModel.ts`.
- `app/api/me/password/route.ts`: reduced from 69 lines to 62 lines by extracting body validation, same-password check, update payload, success body, and small error bodies into `passwordRouteModel.ts`.
- `app/api/me/route.ts`: reduced from 66 lines to 40 lines by extracting unauthorized/not-found bodies, quota display mapping, pattern trend calculation, and response shaping into `meRouteModel.ts`.
- `app/api/health/route.ts`: reduced from 76 lines to 47 lines by extracting health status, LLM-config detection, GET body, and HEAD status helpers into `healthRouteModel.ts`.
- `app/api/admin/roster/route.ts`: reduced from 68 lines to 53 lines by extracting list query args, create body validation, single/batch create payloads, and success/error bodies into `rosterRouteModel.ts`.
- `app/api/admin/roster/[id]/route.ts`: reduced from 49 lines to 48 lines by extracting PATCH validation, delete-mode selection, soft-delete payload, and small response bodies into `rosterDetailRouteModel.ts`.
- `app/api/admin/pattern-candidates/route.ts`: reduced from 61 lines to 22 lines by extracting status parsing, Prisma query construction, row serialization, and list response shaping into `patternCandidatesRouteModel.ts`.
- `app/api/admin/standard-modules/route.ts`: reduced from 63 lines to 21 lines by extracting active parsing, Prisma query construction, owner/candidate mapping, date serialization, and response shaping into `standardModulesRouteModel.ts`.
- `app/api/admin/conversions/[id]/route.ts`: reduced from 56 lines to 22 lines by extracting select query args, not-found body, date serialization, run/file flattening, and response shaping into `conversionDetailRouteModel.ts`.
- `app/api/history/route.ts`: reduced from 37 lines to 35 lines by extracting limit parsing, invalid-input body, query args, no-store headers, and response shaping into `historyRouteModel.ts`.
- `app/api/admin/cases/[id]/attach-solution/route.ts`: delegates body validation, case query args, conflict/not-found bodies, transaction payloads, and success body to `adminCaseAttachSolutionRouteModel.ts`.
- `app/api/admin/users/[id]/reset-password/route.ts`: delegates self-guard, target query args, update payload, not-found body, and success body to `resetPasswordRouteModel.ts`.
- `app/api/admin/snapshots/[id]/route.ts`: delegates detail/delete query args, not-found body, delete success body, and detail serialization to `snapshotDetailRouteModel.ts`.
- `app/api/admin/llm/[id]/activate/route.ts`: delegates lookup args, deactivate-all args, activate args, updated-by fallback, not-found body, and success body to `llmActivateRouteModel.ts`.
- `app/api/avatar/[userId]/route.ts`: delegates access decisions, unauthorized/forbidden/not-found/read-failed bodies, and image response headers to `avatarReadRouteModel.ts`.
- `app/api/auth/departments/route.ts`: reduced from 32 lines to 30 lines by extracting client-IP parsing, rate-limit response, roster query args, no-store headers, and response body into `departmentsRouteModel.ts`.
- `app/api/auth/force-logout-check/route.ts`: delegates secret selection, JWT token options, token identity validation, forced/unauthorized/missing-secret/success bodies to `forceLogoutCheckRouteModel.ts`.
- `app/api/admin/users/import-csv/template/route.ts`: reduced from 28 lines to 22 lines by extracting CSV template body, UTF-8 BOM, and download headers into `importCsvTemplateRouteModel.ts`.
- `app/api/admin/permissions/route.ts`: delegates the removed endpoint status and response body to `permissionsRouteModel.ts`.
- `app/api/me/onboard/route.ts`: delegates user-id extraction, unauthorized response, idempotent update payload, and success body to `meOnboardRouteModel.ts`.

## Remaining Build Warnings

- Optional `pg-native` dependency warning from `pg`.
- Custom font warning from `app/layout.tsx`.
- Prisma `$queryRaw` warning during static generation, build still completes.

## Known Unrelated Dirty Files

These were present before the refactor work and were not intentionally changed by this sequence:

- `app/about/page.tsx`
- `components/business/TopNav.tsx`

## Good Next Refactor Targets

1. Continue consolidating admin/case/knowledge-base workflows.
2. Add run-level observability and cost summaries.
3. Decide whether the known build warnings should be fixed or documented as accepted deployment noise.
4. Continue simplifying report page composition if more UX changes are needed.
5. Audit the next large API route handlers.
