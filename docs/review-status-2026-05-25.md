# Round1 评审状态（2026-05-25）

> 验证：`npx tsc --noEmit` 通过；全量测试 520 通过 / 6 失败（`tests/integration/p3_detect_post.test.ts`，$transaction mock 未跟上 detect 改动）。

## 本 commit 已完成的 P1

| 领域 | 内容 |
|------|------|
| 安全 | 头像 GET/POST 鉴权与路径校验；注册路由 404；部门列表限流 |
| API | detect GET 带 `deleted_at`；multipart/LLM/import-csv/attach-solution 等错误对外脱敏 |
| 检测 UI | CompareView D0；HolisticReview 锚点；IssueItem 删除态；SolutionAttachSection |
| 管理端 | 概览/标准页文案诚实（区域、通过率）；CaseList / UserTable 分页 |
| 帮助与个人 | help / onboarding / me 文案与 UI 对齐 |
| 测试 | `p3_quota` 时区断言修复 |

## 当前遗留问题（按严重性）

### 高 / P0

（无新增未关闭项；Round1 P0 已在上一 commit 处理。）

### 中 / P1 仍开放

- **历史页假筛选按钮**：样式像可点 Tab，但 `pointerEvents: none`，用户点了没反应，属于「界面说一套做一套」。
- **RunLogs 列表**：SSR 固定 `take: 50`，无服务端分页，日志多了只能看到最近 50 条。
- **AdminSidebar「服务正常」**：静态文案 + 本地时间，未接 `/api/health` 或等价探测。
- **p3_detect_post 6 条失败**：detect 路由改用 `$transaction` 后，集成测试 mock 未同步，CI/本地全绿被挡。

### 低 / 文档与产品（非 bug）

- **admin 角色 bypass、`trustHost`**：有意为之，需在运维/安全文档写清边界，避免当漏洞反复修。
- **设计 P1 未决**：`PRODUCT.md` 与 Atelier 视觉、头像规格变体、移动端响应式——需产品拍板后再动代码。

## P2 待办汇总

下一批「值得做、但不挡上线 honesty/安全」的工作：

1. **测试债**：修复 `p3_detect_post.test.ts` 的 Prisma `$transaction` mock，恢复 detect POST 集成覆盖。
2. **历史页**：要么实现真实状态筛选（URL + 查询），要么改成不可点击样式并注明「即将支持」。
3. **RunLogs**：服务端分页 + 筛选参数（时间/用户/状态），与 UserTable 模式对齐。
4. **AdminSidebar 健康态**：轮询或进入时请求 health，失败时显示 degraded/离线，勿永远「服务正常」。
5. **设计系统**：统一 Atelier token 与 `PRODUCT.md` 命名；头像裁剪/尺寸变体；关键页 responsive 断点验收。
6. **Round1 审计余量**（按优先级择机）：更大块 refactor（detect 报告组件拆分）、E2E 冒烟、运维文档补全 bypass/trustHost 说明。
7. **可选增强**：LLM 管理页批量操作、标准模块编辑 UX、检测报告导出格式——见 ROADMAP，非本轮必须。

## 分支状态

- `master` 领先 `origin/master` 5 commits；本 commit 后为 6 commits，**未 push**（按需 `git push`）。
