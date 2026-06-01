# Round1 评审状态（2026-05-25）

> 验证：`npx tsc --noEmit` 通过；全量测试见 Round3 commit。`codex/refactor-lightweight-superpowers` 轻量重构收尾（2026-06-01）同样以 `tsc` + `npm test` + `npm run build` 为门禁；见 `docs/superpowers/notes/2026-05-30-refactor-progress.md`。

## 本 commit 已完成的 P1

| 领域 | 内容 |
|------|------|
| 安全 | 头像 GET/POST 鉴权与路径校验；注册路由 404；部门列表限流 |
| API | detect GET 带 `deleted_at`；multipart/LLM/import-csv/attach-solution 等错误对外脱敏 |
| 检测 UI | CompareView D0；HolisticReview 锚点；IssueItem 删除态；SolutionAttachSection |
| 管理端 | 概览/标准页文案诚实（区域、通过率）；CaseList 分页；UserTable 全量列表（无分页，footnote 已标注） |
| 帮助与个人 | help / onboarding / me 文案与 UI 对齐 |
| 测试 | `p3_quota` 时区断言修复 |

## Round2 已完成（2026-05-25）

| ID | 内容 |
|----|------|
| A1 | `p3_detect_post` 同步 `$transaction` / `assertDailyQuotaInTx` mock，14 条全绿 |
| A2 | 历史页假 Tab → 只读 stat badge +「状态筛选即将支持」 |
| A3 | AdminSidebar 轮询 `/api/health`（60s），显示正常/异常/DB 离线/检测中 |
| B1+B3 | `GET /api/admin/runlogs` 服务端分页筛选；导出带相同 query |
| B7 | `DEPLOY_COOKBOOK.md` 补充 trustHost / admin bypass 说明 |
| A4 | README 测试数同步为 526 |

## C1–C3 已完成（2026-05-25，拍板改法 A）

| ID | 内容 |
|----|------|
| C1-A | `PRODUCT.md` 增补 The Atelier 官方视觉说明，修订与已上线 UI 冲突的反例 |
| C2-A | `sharp` 上传后中心裁剪 256×256；`normalizeAvatarBuffer` + POST `/api/me/avatar` |
| C3-A | `design.css` 业务页断点；首页上传栅格、历史 latest 卡、报告 hero/标题行窄屏单列 |

## Round3 已完成（2026-05-25）

| ID | 内容 |
|----|------|
| B2-A | 历史页 100 条上限诚实文案 + 链到 `/help#history` |
| A2-B | 历史页状态 badge 可点击筛选，同步 `?status=` URL |
| B4-A | UserTable / users 页 / review 文档：明确全量列表无分页 |
| B6-A | RunLog 详情 trace take 50→200，截断时 footnote |
| — | help §4 历史与对比文案同步 |

## 当前遗留问题（按严重性）

### 高 / P0

（无。）

### 中 / P1 仍开放

（Round2–3 已关闭：历史假筛选、RunLogs 50 条上限、Sidebar 静态健康、p3_detect_post 失败、历史 100 条文案、UserTable 文档、trace 50 上限。）

### 低 / 文档与产品

| ID | 内容 | 状态 |
|----|------|------|
| C1 | `PRODUCT.md` 与 Atelier 文档对齐（改法 A） | ✅ 2026-05-25 |
| C2 | 头像服务端裁成正方形 256×256（改法 A，无前端裁剪 UI） | ✅ 2026-05-25 |
| C3 | `/`、`/history`、`/detect/[id]` 报告壳响应式（≤640px） | ✅ 2026-05-25 |
| B5 | samples / snapshots 分页（可选增强，未做） | 开放 |

## P2 待办汇总

1. **设计系统**：C1–C3 已落地；可选后续：头像前端裁剪 UI（C2-B）、更多业务页 responsive、B5 分页。
2. **Round1 审计余量**（按优先级择机）：detect 报告组件拆分、E2E 冒烟。
3. **可选增强**：LLM 管理页批量操作、标准模块编辑 UX、检测报告导出格式、B5 samples/snapshots 分页——见 ROADMAP。

## 分支状态

- `master` 领先 `origin/master`；**未 push**（按需 `git push`）。
