# 会话回顾 · 部署准备冲刺

**日期**: 2026-05-07 ~ 05-08
**时长**: 约 24 小时（断续）
**主题**: 把本地原型 doc-scorer 推到可部署 + 修一批阻塞 / 误导性 bug + 业务端文档体验
**产出**: 57 commits · 88 files changed · +2,490 / -215 行

---

## 一、产出全景

### 五条工作主线

| # | 主线 | 主要 commit |
|---|---|---|
| 1 | 部署方案 + 部署产物 0→1 | `487d421` 商业方案 / `cf5c316` Dockerfile / `5460503` nginx / `4c0ca02` backup / `f4421bb` health |
| 2 | 5 维度并行代码审查 + 修复链 | `48702fb` RBAC 补 / `f820903` CSV / `63076e1` 限流 / `5b322f4` bcrypt / 共 22 commits |
| 3 | 性能 / schema 修复 | `d2a61ba` project_name / `dd7d53f` select 瘦身 / `62d0db0` trace 清理 / `3da77e5` schema drift sync |
| 4 | 业务正确性修复 | `e295c92` verification severity / `c3c6785` adoption 公式 / `5bd1573` restore 时间窗 / `9400caa` mode 提前 / `963e2c4` preflight 空文本 |
| 5 | 业务端文档体验 | `49b5e42` /help 6 章节 / `bc2a6a7` 引导浮窗 / `41f2d33` README 重写 / `dcc55d4` 6 张截图 / `cf3fc0f` 中文化 |

### 关键发现 / 修复

- **D0 沉默失败 → 假阴性误导**（影响最大 — 用户看到"AI 觉得文档完美"但其实没跑）
- **RBAC 页面层硬编码漏改**（pm/director 看到菜单但点不进去）
- **Vision 404 假性失败**（mimo-v2.5 不支持 image input，但代码默认传图）
- **D2-D10 detector 砍后没清下游 UI**（requirement_groups[i].issues 永远空，UI 还在显示 H0/M0/L0）
- **Schema drift 多处**（force_logout_at / 3 个 SQL 直加索引没声明到 schema.prisma）

---

## 二、做对了什么

### 1. brainstorming skill 「一次一问」机制有效
新功能（部署方案 / /help 页 / 开发者署名）都先走 brainstorming，问 3-5 个问题确认范围，再出 design 让用户拍板。避免直接撸代码后才发现方向错。

### 2. 5 维度并行审查 agent 范式
business / security / perf / test / deployment 五个独立维度并行 agent 审查 → 跨维度互补识别问题（一个 agent 漏的另一个能补）。比单线串行审查快 5 倍。

### 3. 修复 Agent 任务用文件白名单严格切片
第 1 批 3 个并行 agent（安全 / 测试 / 部署产物）改动 22 commits 零冲突——靠的是 prompt 里硬列「白名单」+「禁止改动」清单。

### 4. revert 比 reset 更安全
飞书 sink 误加（`d8406b1`）+ D0 软兜底设计错误（`a60f221`）都用 `git revert` 留下"为什么撤销"的痕迹，而不是 `reset --hard` 抹掉历史。

### 5. PR 风格 commit message
57 个 commit 全部按 `<type>(<scope>): <subject>` 格式，正文交代 why + 引用审查报告项。`git log --oneline` 一眼看出每个 commit 干了什么。

### 6. 测试基线对比验证改动
每次大改后跑全量 vitest，对比基线（524 passed / 0 failed / 6 skipped）确认没引入新 fail。这是 fix 链不出回归的根本保障。

### 7. 修问题用渐进策略
D0 沉默失败 → 第一版红色 banner 软兜底 → 用户觉得不彻底 → 第二版 retry + status=failed 严格模式。**先暴露再加固**比一步到位更稳。

---

## 三、踩的坑

按"代价"排序，最贵的在前面：

### 1. Agent 越界 + Prisma drift correction 误删索引（约 30 分钟救火）
Agent 3 原版 token 用尽中途停 + 越界给 User schema 加 `force_logout_at`（实际是早期 schema drift，不是越界）。我误判后撤掉，又跑 `prisma migrate dev` → Prisma 把 3 个 SQL 直加的索引误判为 drift 自动 drop。**根因**：项目里 `schema.prisma` 跟 `migrations/*.sql` 不同步是历史问题，没人审视。

### 2. 双 next dev 进程污染 .next 缓存（2 次，每次 5-10 分钟）
我启 preview server 时跟用户的 dev server 同时跑 → 共享 `.next` 目录互相覆盖 HMR 状态 → "missing required error components" 报错。**教训**：preview 跟 dev 二选一，不能并存。

### 3. 沉默吞错让 bug 像 feature
D0 失败 → `try/catch return null` → pipeline 拿 null 不知是"文本太短合法"还是"LLM 失败"→ 报告 status=completed → 用户以为"AI 觉得文档完美"。**根因**：bindLLMToRun 只在成功路径写 trace，throw 路径完全静默。

### 4. 设计假设跟现实不匹配（Vision 404）
代码默认所有 LLM 都能接 image input，docx 解析后无脑传图给 LLM。但 mimo-v2.5（小米 token plan 主力模型）不支持 vision → HTTP 404。**根因**：模型能力不应用代码假设，应该 DB 字段标注。

### 5. 架构变更没全链路审视（D2-D10 砍掉后）
旧 D2-D10 detector 砍掉后，`requirement_groups[i].issues` 永远是空数组，但 UI 还在显示 H0/M0/L0 + "本章节有 X 条问题"——结构性必然 0 条问题，让用户疑惑。**根因**：上游改了，下游 UI 没人审视。

### 6. Agent token 预算过度乐观
Agent 3 原版 11 项任务一个 sonnet agent 跑不下来（76k token / 中途停在 1.5 项）。**教训**：每个 agent 任务 ≤ 6 项，复杂任务拆。

### 7. UI 开发者文案太多英文 jargon
/help 页第一版给售前用，但里面到处是 LLM / WDD / status / LATEST / KPI / FAQ / nav / pill / NOTE / Q. 等。售前看不懂。**根因**：写文档时下意识用了内部术语。

### 8. Next 14 router cache 30s 让 onboarding 重弹
浮窗点完"我已了解"后切到 admin 再回首页，Next.js 客户端缓存的 RSC payload 还是旧 onboardedAt=null → 又弹。**教训**：写完操作后调 `router.refresh()` 强制重拉。

### 9. Chrome MCP 不支持 localhost
我以为 chrome MCP 装上就能截 dev server，但 Claude in Chrome 拒绝 localhost（硬限制）。绕了一圈才换 preview MCP。**教训**：用工具前先看限制清单。

### 10. preview_screenshot 没 save_to_disk 参数
preview MCP 截了 8 张图但只显示给我看，用户那边看不到，最后还得用户手动截一遍。**教训**：上下文里的 image 不等于落盘文件。

### 11. 第一波 RBAC 修复漏了 5 个页面
我修 10 个 admin page 的 `role !== "admin"` 硬编码，但 5 个相邻 page（admin/page / llm/page / users/page 等）漏了。审查 agent 后来发现的。**教训**：grep "role !== 'admin'" 必须搜全部，不能凭记忆。

### 12. error message 半中半英让用户懵
"Xiaomi 调用失败 (HTTP 404): {error JSON 一坨英文}" — 中文壳 + 英文核，用户看不懂。**教训**：错误信息要中文优先，原文括号附加。

---

## 四、给未来项目的 10 条原则

### 原则 1：失败必须可观测
任何后台异步流程（worker / LLM / cron）失败都要：
- 写到 DB（不只 console.log，落 LLMCallTrace / error_message 字段）
- UI 给用户清晰提示（`status=failed` 而不是 `completed + meta.error`）
- 错误信息**中文优先 + 保留原文**便于排错

### 原则 2：架构变更要全链路审视
上游每次改动（detector 砍/加 / schema 变更 / prompt 重写），都要 grep 所有下游消费者，问一遍"这条数据流的所有终点还对吗？"。否则会出现"代码逻辑没问题，但 UI 显示永远 0"这种结构性 bug。

### 原则 3：默认值要安全（fail-safe）
新增字段 `supports_vision` 默认 `false`（少功能但不崩），而不是 `true`。运维明确开启才启用。每次加新 feature flag 默认值就是"关"。

### 原则 4：Agent 任务范围要严格控制
- 单个 agent 任务量 ≤ 6 项
- prompt 必含「文件白名单」+「禁止改动」+「前置 agent 已做的事」
- token 预算紧的话主动缩减
- agent 跑完检查它有没有越界 / 漏做（不要全信 agent 自报的 status）

### 原则 5：测试基线先建立再改动
每次大改前先跑全量 vitest 拿到「基线数」（X passed / Y failed / Z skipped），改完跑全量对比。failed 数量增加 = 引入了 regression，必须先修再 commit。

### 原则 6：preview server 跟 dev server 不能并存
本地开发时只能跑一个 next dev 实例。要 preview 验证就让 user 停 dev server，要继续开发就停 preview。共享 `.next` 目录会污染 HMR。

### 原则 7：文档分受众，词汇分等级
- **README** → 开发者/运维（保留技术术语）
- **/about** → 所有用户（极简品牌）
- **/help** → 业务端用户（**口语化中文**，避免 LLM/KPI/tab/nav/pill 等内部 jargon）
- **部署方案** → 领导（商业语言 + 风险表 + 工作量预估）
- **/admin/runlogs** → PM（保留产品数据细节）

写每段文档前问自己：**这个词我妈看得懂吗？看不懂就换**。

### 原则 8：UI 数据源要跟数据流一致
不要在 UI 显示"永远是 0"或"永远是 null"的字段。如果某字段已废弃或当前没数据来源，从 UI 删掉，而不是显示空状态让用户疑惑。

### 原则 9：发现 bug 要追根因，不要表面修
D0 沉默失败 → 第一版红色 banner（软兜底，**像把毛巾盖住漏水**）→ 用户指出"应该 status=failed" → 第二版 retry + 严格 failed。**先思考"这个 bug 的语义本质是什么"再决定修复策略**。

### 原则 10：工具/服务限制要提前知道
对话型工具（Chrome MCP / preview MCP / Claude API）和外部服务（LLM 模型）都有自己的限制：
- Chrome MCP 不支持 localhost
- preview_screenshot 不能 save_to_disk
- Xiaomi mimo-v2.5 不支持 image input
- Next.js 14 router cache 30 秒
- Prisma migrate dev 会 drift correction

**用之前先看 docs / schema / 限制清单**，盲冲会浪费时间。

---

## 五、工具 / MCP 注意事项

### Claude in Chrome MCP
- ❌ 不支持 localhost（硬限制，跟用户 Chrome 设置无关）
- 如果要截 dev server，用 **Claude Preview MCP** 替代

### Claude Preview MCP
- ✅ 可以启 dev server + 截图 + DOM 操作
- ❌ `preview_screenshot` 没有 `save_to_disk` 参数（图只在对话上下文里）
- ⚠️ 跟用户 dev server 共享 `.next` → 二选一独占
- ⚠️ 默认 viewport 太窄，必须 `preview_resize` 调到 1440x900+

### Subagent (general-purpose / sonnet)
- ✅ 适合并行独立审查 / 修复任务
- ❌ token 预算紧，sonnet 单 agent 任务量 ≤ 6 项
- ⚠️ Agent 可能越界改动 — prompt 必须明确文件白名单
- ⚠️ Agent 完成后**不要全信它自报的 commit 数 / 状态**，要 git log + git diff 抽查

### Prisma Migrations
- ⚠️ `migrate dev` 会 **drift correction** 自动删除 schema 没声明但 DB 有的对象
- 修：定期跑 `migrate dev --create-only` 验证 migration 是空的（=完全 sync）
- 任何 SQL 直加的对象（索引 / 触发器 / 列）必须**同时声明到 schema.prisma**

### Next.js 14 缓存
- Server 端：`export const revalidate = X` SSR 缓存
- Client 端：**router cache 30 秒**（client-side navigation 之后）
- 写操作后调 `router.refresh()` 强制重拉 RSC

### Git
- 撤销已 commit 的改动用 `git revert`，不用 `git reset --hard`
- 工作树有 4 个 line-ending only 伪修改（CRLF/LF）一直会反复出现，是 Windows + autocrlf 的固有特性，可忽略
- 一次性根治：加 `.gitattributes` + `git add --renormalize .`

---

## 六、本次会话遗留的 backlog

留给未来：

| 项 | 严重度 | 说明 |
|---|---|---|
| D0 prompt 加 `affected_seqs` 字段 | 🟡 | 让 D0 issues 能反向投影到 requirement_groups 实现"按需求看问题" |
| Y1 walkChain RECURSIVE CTE | 🟡 | 当前 N 次串行查询，链长 5+ 时慢 |
| Y2 admin/overview Top 10 SQL 聚合下推 | 🟡 | 当前应用层拉 200 行 JSON 聚合 |
| migration `20260506240000` 改 CONCURRENTLY | 🟡 | 生产部署前手改 |
| 业务端 ReportView 也去掉 H/M/L 误导计数 | 🟢 | 这次只改了 admin 端 RunDetailGroups |
| ProjectCase 自动归档恢复 | 🟢 | 当前 worker 暂停了，需求来源转 D0 |
| 真实 docx 跑批回归确认评分分布 | 🟢 | 评分系统重设计后还没大规模回归 |

---

## 七、给下次类似会话的开局 checklist

如果下次也是"修一批 bug + 推部署"这种密集会话，建议开局先做：

- [ ] 跑全量 vitest 拿到当前基线数（passed / failed / skipped）
- [ ] git status 确认工作树干净
- [ ] 确认 dev server 状态（端口 / 进程 / Postgres）
- [ ] 列出本次目标 + 排优先级（必须做 / 应该做 / 可以做）
- [ ] 大任务先 brainstorming 出 design 再动手
- [ ] 用 subagent 时严格控制范围（≤ 6 项 / 文件白名单）
- [ ] 每次大改对比基线确认无 regression
- [ ] commit message 引用审查报告 / spec 项，便于追溯

---

**by Jamison⚡CodeNinja · 2026-05-08**
