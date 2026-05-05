# 全项目改进 Backlog (Brainstorming 输出)

**会话时间**: 2026-05-05 02:02 (Asia/Shanghai)
**生成方式**: brainstorming skill (交互式问答跳过 — 用户已休息)
**项目定位**: 售前文档"教官式"评审工具,严师人设 — 建议比分数重要
**当前阶段**: v1 多用户 + admin 后台基础完成,准备进入 v2 产品端 /pm

---

## 目录

- [🚀 P0 新功能 (业务核心,直接驱动核心成功指标)](#p0-新功能)
- [🎨 P0 UX 改进 (用户当前不满 / 体验断点)](#p0-ux-改进)
- [⚡ P1 性能优化 (用户量上来才会痛)](#p1-性能优化)
- [🛡️ P1 安全/可靠性](#p1-安全可靠性)
- [🧹 P1 技术债](#p1-技术债)
- [📊 P1 数据/可观测性](#p1-数据可观测性)
- [🧪 P2 测试/QA](#p2-测试qa)
- [🌟 P2 长期愿景 (v2 / v3)](#p2-长期愿景)

---

## P0 新功能

### #1 ⭐⭐⭐ 让"教官式建议"真正可一键复制套用
**价值**: PRODUCT.md 写"建议即产品",但当前用户拿到改写建议要手动复制 → 粘回 docx → 自己合并。**做一个"应用建议到原文段"按钮:同时复制原段 + 建议段,带 markdown 格式标记,粘到 word 里直接替换。**
**工作量**: M (改 IssueItem.tsx + 加 clipboard rich-text 兼容)
**关联文件**: `app/detect/[id]/IssueItem.tsx`, `components/business/CopyButtons.tsx`
**指标**: 用户粘贴成功率 / 单个 issue 平均处理时间

---

### #2 ⭐⭐⭐ 检测项排行榜 - 真接数据,不再写死
**价值**: 概览页"命中最多的检测项"已删占位,但**这个数据本身价值很高**(指导规则优化 + 文档模板优化)。当前 D0 + D1 只有 2 个 detector,但 D0 内部产出多个 finding 类别 (LLM 输出 finding[] 含 detector_id 字段)。把这个数据真聚合出来。
**工作量**: M (DetectionRun.detection_report JSONB 字段已经有 finding 数组,Prisma 的 jsonb 路径查询 + 聚合可行)
**关联文件**: `app/admin/page.tsx`, `app/api/admin/runlogs/stats/route.ts`

---

### #3 ⭐⭐⭐ 接 Anthropic Claude (本会话已加协议层,缺真实模型测试)
**价值**: 本轮已经在 LLMConfig 加了 `api_protocol` + AnthropicLLMClient,但**没真测过**。让用户在 admin/llm 加一条 Anthropic 配置 + 跑一次检测验证。验证完后默认切到 Claude (D0 综述质量明显高于 mimo)。
**工作量**: S (创建配置 + 跑一次检测)
**关联文件**: `lib/platform/llm.ts:198-330` (本轮新增), `app/admin/llm`

---

### #4 ⭐⭐ 样本回归测试真做
**价值**: PRODUCT.md 强调"教育导向 + 拦截不合格 + 沉淀基线",**回归测试是保证模型升级不退化的核心**。当前 SamplesPanel 全 disabled。
**工作量**: L (`prisma/schema` 加 RegressionRun 表 + 跑回归脚本 + 对比逻辑 + UI)
**关联文件**: `app/admin/samples/page.tsx`, `lib/platform/regressionRunner.ts` (待建)
**注**: README 已经有 `scripts/runRegression.ts`,但产出没接到 UI

---

### #5 ⭐⭐ 个人配额可视化 + 即将耗尽提醒
**价值**: 当前 daily_quota=20 默认,用户不知道自己用了多少。在顶栏 / 上传按钮旁显示 "今日已用 12/20",剩 < 5 时变橙警示。
**工作量**: S (复用 `/api/me` 的 quota 数据)
**关联文件**: `app/me/page.tsx`, `components/business/QuotaBadge.tsx` (待建)

---

### #6 ⭐⭐ 检测结果导出 PDF / 钉钉群通知
**价值**: 售前提交文档时常需要"附检测报告"给项目经理。当前只能截图。出 PDF + 一键发钉钉群可大幅减少操作摩擦。
**工作量**: M (PDF 用 puppeteer 或 react-pdf;钉钉用 webhook bot)
**关联文件**: `app/detect/[id]/ReportView.tsx`, `lib/platform/integrations/dingtalk.ts` (待建)

---

### #7 ⭐⭐ 文档前后版本对比 (v1 vs v2 检测结果)
**价值**: 用户改完一版重新检测,要知道**"刚才说的问题改了吗?新引入了什么问题?"** 当前要打开两个 tab 比对。做"差异视图":左侧旧 issues,右侧新 issues,标"已解决/仍在/新引入"。
**工作量**: M (基于 file 的 hash 关联 detection_run,+ 一个 diff 渲染组件)
**关联文件**: `app/detect/[id]/page.tsx`, `lib/domain/runs/diff.ts` (待建)

---

### #8 ⭐⭐ 检测进度透明化 (耗时 30-90 秒太长,用户会以为卡了)
**价值**: 当前 P50 耗时 36s,P95 94s。用户上传后只看到 spinner,体验很差。展示"正在抽取需求 → 正在做全文综述 → 正在生成改写 → 完成 X%"。
**工作量**: M (改 ProgressView,需要 detection worker 写细粒度 stage 字段)
**关联文件**: `app/detect/[id]/ProgressView.tsx`, `lib/platform/detectionWorker.ts`

---

## P0 UX 改进

### #9 ⭐⭐ 全局搜索功能真实现 (本轮已删占位,但用户指出"我想要这个")
**价值**: 用户当前要找 "上周 X 文档的检测结果",只能手动翻 history。做 ⌘K 命令面板:搜文档名 / 用户 / 检测项 ID。
**工作量**: M (用 cmdk 包 + Postgres `ILIKE` 跨表搜)
**关联文件**: 新建 `components/admin/CommandPalette.tsx` + `app/api/admin/search/route.ts`
**注**: 跟我刚删的占位按钮形成闭环 — 这次是真做

---

### #10 ⭐⭐ 概览页"AI 配置"卡可点跳到 /admin/llm
**价值**: 现在显示"xiaomi-mimo-v2.5 · OpenAI 兼容 · mimo-v2.5",但点击没反应。常见 admin 操作是"看到状态卡 → 想跳进去管理"。
**工作量**: XS (一行 Link)
**关联文件**: `app/admin/page.tsx`

---

### #11 ⭐⭐ 用户管理"批量导入 CSV" 文档下载模板
**价值**: 当前批量导入要用户自己摸索字段名。提供"下载模板.csv"按钮,带表头 + 一行示例。降低 admin 配置摩擦。
**工作量**: S (静态文件 / 动态生成路由)
**关联文件**: `components/admin/UserTable.tsx` (CsvImport modal)

---

### #12 ⭐⭐ 花名册批量粘贴: 上传 .xlsx 而不只是手贴
**价值**: HR 通常给出 Excel 名单,当前要复制粘贴。直接拖 .xlsx 到弹窗解析。
**工作量**: M (引入 xlsx 包或用 sheet.js)
**关联文件**: `components/admin/RosterTable.tsx`

---

### #13 ⭐ 案例库筛选状态加 URL 同步 (刷新页保留筛选条件)
**价值**: 当前 `/admin/cases` 的 outcomeFilter / search / hasSolution 全是 React state,刷新就丢。加 URL `?outcome=draft&search=xxx` 同步,可分享筛选结果链接。
**工作量**: S (Next router useSearchParams + replaceState)
**关联文件**: `components/admin/CaseList.tsx`

---

### #14 ⭐ 表格行支持中键 / Cmd+Click 在新 tab 打开详情
**价值**: 浏览器原生体验。当前案例库整行可点 (本轮加的) 直接 `router.push`,中键 / Cmd+Click 不会新 tab。把 onClick 改成检测 modifier key,或者干脆把整行包到 `<Link>` (但要注意嵌套 link 的 a11y 问题)。
**工作量**: S
**关联文件**: `components/admin/CaseList.tsx` 行 222-256

---

### #15 ⭐ 弹窗按 ESC 关闭 (admin 多个 modal 已有,业务端可能漏)
**价值**: 一致性。本轮检查的 LLMConfigView FormModal 有 ESC 处理,但部分 modal (如 detect/[id] 的 IssueDetail) 可能没有。统一加 ESC + 焦点陷阱。
**工作量**: S (抽个 useModalShortcuts hook)

---

## P1 性能优化

### #16 配额竞态修复 (审查 P1 backlog)
**价值**: 配额检查 SELECT-then-INSERT 在并发下漏算。修法:用 PG advisory lock `pg_advisory_xact_lock(hash_int(user_id))` 或 token bucket 表 + UPDATE...RETURNING (原子递减)。
**工作量**: M
**关联文件**: `lib/platform/rateLimit.ts:198-223`

---

### #17 用量页用户排名查询加索引
**价值**: 当前 raw SQL `JOIN DetectionRun + LLMCallTrace` GROUP BY user_id ORDER BY tokens DESC,无组合索引,数据上来会慢。加 `(user_id, called_at)` 复合索引到 LLMCallTrace + `(run_id)` 索引保留。
**工作量**: S (一条 migration)
**关联文件**: `app/admin/usage/page.tsx:53-63`

---

### #18 概览页 30 天 detail runs aggregate → 用 SQL aggregate 函数
**价值**: 当前查 30 天所有 completed runs 全字段 + JS 端排序计算 P50/P95。100k+ runs 时会慢。用 PG `percentile_cont(0.5/0.95)` 直接出。
**工作量**: M (改 raw query)
**关联文件**: `app/admin/page.tsx:79-91`

---

### #19 detect 检测主流程并行: D0 + D1 同时跑
**价值**: 当前 P95 94s,一个原因是 D0 (LLM 综述,~30s) + D1 (数值检测,~5s) 串行。两者无依赖,可并行。
**工作量**: S (Promise.all)
**关联文件**: `lib/domain/pipeline.ts`

---

### #20 LLM 调用加 prompt cache (Anthropic / Moonshot 都支持)
**价值**: 检测每个文档的 system prompt 是固定的,~2k tokens。开 prompt cache 后 system 部分只算一次费用,后续 cache hit 90% 折扣。已经有 POC: `docs/poc-results/2026-05-01-moonshot-cache.md`,但没接生产。
**工作量**: M (改 LLM client header + 跟 Anthropic ext-cache-control beta)
**关联文件**: `lib/platform/llm.ts`

---

### #21 业务端首页 history list 真分页
**价值**: 当前 `/api/cases/mine` 默认 limit 50,数据上来会一次拉太多。加滚动分页 / 加载更多。
**工作量**: S
**关联文件**: `app/HistoryList.tsx`, `app/api/cases/mine/route.ts`

---

## P1 安全/可靠性

### #22 注册流程时序竞态修复 (Phase 2 审查警告)
**价值**: roster 匹配 + user 唯一性预检 → INSERT 之间有 race window。包到事务里 + 捕获 P2002 翻译为友好错误。
**工作量**: S
**关联文件**: `app/api/auth/register/route.ts:70-89`

---

### #23 API 速率限制 (rate limit per IP / per user)
**价值**: 当前只有日配额,无短时窗速率限制。攻击者可一秒内打 100 个 register / login 请求(虽然 auth-lockout 有 lock,但 register 没有)。引入 Redis token bucket 或 Next 的 unstable_cache。
**工作量**: M
**关联文件**: 新建 `lib/platform/rateLimitMiddleware.ts`

---

### #24 文件上传 mime type 严格校验 + 路径穿越防护
**价值**: 当前看 [api/detect/route.ts:126](app/api/detect/route.ts:126) 只检查 `file.type === DOCX_MIME`,但 file.type 是客户端发的可伪造。应该看 magic bytes (前 4 字节 `PK\x03\x04` 是 zip)。
**工作量**: S
**关联文件**: `app/api/detect/route.ts:120-140`

---

### #25 admin/maintenance 的 GC 操作加二次确认 + 审计日志
**价值**: `gc_orphan_solutions` 等操作直接物理删除,删错没法恢复。加"输入 'CONFIRM' 才能删 + 删除前 dump 一份 JSON 到日志"。
**工作量**: S
**关联文件**: `app/admin/maintenance/page.tsx`, `app/api/admin/maintenance/route.ts`

---

### #26 LLMCallTrace 写入失败不应让检测主流程失败
**价值**: 当前 trace 写 DB 失败可能让整个 detection run 标 failed。trace 是观测性数据,应该 best-effort,失败只 console.error。
**工作量**: S
**关联文件**: `lib/platform/tracking.ts` (如存在) / `lib/platform/detectionWorker.ts`

---

### #27 password_hash 字段加 select: false 防止意外泄漏
**价值**: 当前 User 查询时如果手滑写了 `select: { ... }` 漏掉显式排除,可能把 hash 暴露给前端。Prisma 用 `@@ignore` 或在所有 user select 外加封装函数 `userPublic()`。
**工作量**: S
**关联文件**: `prisma/schema.prisma`, `lib/platform/db.ts`

---

## P1 技术债

### #28 LLMConfigView FormModal (615 行) 拆分
**价值**: 单文件 615 行,FormModal 一个组件占 230 行。拆出 `<ProviderSelect>` + `<ApiProtocolSelect>` + `<ConnectionFields>` 3 个子组件。Maintainability + 容易加新字段。
**工作量**: S (纯重构)
**关联文件**: `components/admin/LLMConfigView.tsx`

---

### #29 admin sidebar count badges 接真实数 (已经接但 sidebar-counts 路由可优化)
**价值**: AdminSidebar 显示用户/案例/运行日志数量,每 30s 刷一次。当前 `/api/admin/sidebar-counts` 是 4 个独立 count() 查询。可合并为 1 条 raw SQL `SELECT (SELECT count(*) FROM ...) AS users, ...`,DB roundtrip 4 → 1。
**工作量**: S
**关联文件**: `components/admin/AdminSidebar.tsx`, `app/api/admin/sidebar-counts/route.ts`

---

### #30 statusCard 提到 sidebar 概览组件抽象 (重复代码)
**价值**: AdminTopBar / 概览页 / sidebar 各有自己的 StatusCard 实现。抽成 `<StatusBadge variant=ok|warn|bad title=... line=... />`。
**工作量**: S
**关联文件**: `components/admin/StatusBadge.tsx` (待建)

---

### #31 D2-D10 字典化 detector 残留 cleanup
**价值**: 注释和测试代码里还有 D2/D3/D4 references。schema.prisma 的注释明确写了"字典体系不再使用",但 [app/admin/usage/page.tsx STAGE_LABEL] 还有 `extract / d3 / d0_holistic / requirements_breakdown / rewrite` 5 项 — d3 实际还活着 (闭环承诺检测) 还是死了?需要确认。
**工作量**: S (盘一遍 detector 实际状态,删死代码)
**关联文件**: 全项目搜 `D[2-9]`、`detector_id`

---

### #32 删 .skills/presales-full-review (已修改但 untracked)
**价值**: git status 显示 `M .skills/presales-full-review/SKILL.md` — 这是某个未启用 skill 的修改。看一下要么 commit 要么 revert,不要长期挂着 dirty 状态。
**工作量**: XS

---

### #33 next.config.mjs 未提交修改
**价值**: 同上。git status 一直显示 `M next.config.mjs`。看一下。
**工作量**: XS

---

## P1 数据/可观测性

### #34 接入 OpenTelemetry / Sentry (生产必备)
**价值**: 当前所有错误都靠 console.error。生产部署后没有错误聚合 / 用户错误率监控。Next.js 14 OpenTelemetry SDK 一行 npm install。
**工作量**: M
**关联文件**: 新建 `instrumentation.ts`

---

### #35 LLM 调用记录加 latency_ms / model_version 字段
**价值**: 当前 LLMCallTrace 没记 elapsed_ms,无法画"今天 LLM P95 耗时趋势"。加上后能看到模型变慢 / 限流的早期信号。
**工作量**: S (schema 加字段 + tracking 写)
**关联文件**: `prisma/schema.prisma`, `lib/platform/llm.ts`

---

### #36 用户最后活跃时间字段
**价值**: 当前 User 表只有 `last_login_at`,但用户登录后可能挂在那边不动。加"last_action_at" 反映真实活跃度,admin 可基于此识别"僵尸账号"。
**工作量**: S (middleware 内更新)

---

## P2 测试/QA

### #37 集成测试 e2e (p3_api.test.ts) 当前需要真 LLM key,加 mock 模式
**价值**: 该测试现在 fail (本会话观察到),因为需要 XIAOMI_API_KEY env。MockLLMClient 已经有,把 e2e 测改成"可选 mock 跑 / 真实跑双模式"。
**工作量**: S
**关联文件**: `tests/integration/p3_api.test.ts`

---

### #38 加 Playwright 端到端 UI 测试 (登录 → 上传 → 看报告)
**价值**: 当前所有测试都是 unit / integration,没有真浏览器测试。一旦改 UI 容易破其它路径。
**工作量**: L (Playwright setup + 写 5-10 个核心流程脚本)

---

### #39 视觉回归测试 (Percy / Chromatic)
**价值**: design 强调"严师人设",视觉一致性高优先。改 CSS 时容易破。集成 Percy 自动截图比对。
**工作量**: M

---

## P2 长期愿景 (v2 / v3)

### #40 ⭐⭐ /pm 产品端 (ROADMAP v2)
**价值**: 已经在 ROADMAP 写好。售前提交检测后,PM 在 /pm 看 issue 列表,点"已知" → MCP 写到云效项目需求。**这是把"教官"从单点工具升级为团队协作平台**的关键一步。
**工作量**: XL (新模块 + 云效 MCP 集成)
**关联文件**: 待建 `app/pm/*`, `lib/platform/integrations/yunxiao.ts`

---

### #41 ⭐ 检测项可解释性: 鼠标悬停某 finding 看"为什么 LLM 这么判"
**价值**: 教育导向。当前 finding 给一句话原因,但用户想知道"模型怎么推理出这个的"。在 LLMCallTrace 里存一份 reasoning 链路,前端 hover 展开。
**工作量**: M (Anthropic 有 extended thinking,展开 reasoning_content)
**关联文件**: `lib/domain/aggregator.ts`, `app/detect/[id]/IssueItem.tsx`

---

### #42 ⭐ 团队 leaderboard (审慎: PRODUCT.md 反对游戏化)
**价值**: PRODUCT 明确反"勋章 / 进度条",但展示"本月团队检测次数 / 高频问题 TOP3"是数据透明,不是游戏化。可以做一个 "团队周报" 邮件,每周一发。
**工作量**: M
**注意**: 要严格按 PRODUCT.md 把控,不要演变成游戏化 — 否则违反产品哲学

---

### #43 SSO (钉钉 / 企微) — v3
**价值**: 当前邮箱 + 密码登录,公司用 SSO 后免去用户记一套独立密码。
**工作量**: L (NextAuth provider 自定义)

---

### #44 多组织真多租户 (引入 org_id) — v3
**价值**: 路线已规划。本轮 review 也注意到"CSV 导出无 tenant 过滤"是预防性建议 — 等真上多租户时一起做。
**工作量**: XL

---

## 优先级摘要

| 时间窗口 | 重点 |
|---|---|
| **本周** (P0) | #1 (复制套用) #3 (Anthropic 验证) #5 (配额可视化) #10 (AI 配置卡可点) #11 (CSV 模板) #14 (中键打开) |
| **本月** (P1) | #2 (检测项排行) #4 (回归测试) #7 (版本对比) #8 (进度透明) #16 (配额竞态) #20 (prompt cache) |
| **本季** (P1+P2) | #6 (PDF/钉钉) #9 (全局搜索) #34 (Sentry) #37-39 (测试体系) |
| **下半年** (P2) | #40 (/pm) #41 (可解释) #43-44 (SSO + 多租户) |

---

## 总数

**44 个 idea**,按优先级、模块、工作量都做了标记。每个都有具体的关联文件 / 实施提示。

醒来选 3-5 个对路子的告诉我,我直接写 plan + 实施。如果想先看每个 idea 的更多细节,告诉我编号即可。
