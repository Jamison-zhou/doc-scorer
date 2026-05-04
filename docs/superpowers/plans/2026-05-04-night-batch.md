# Night Batch · 2026-05-04

opus 主会话一晚连做的批次,跨 6 大段。每完成一段一笔 commit。

跳过的项见底部「显式不做」。

---

## A · B 级需求清单生成器 V1(主项)

跟产品经理实际工作流(售前修完 → PM 拆 B 级需求 → 推云效)对齐。
内置用户 `需求文档转需求单v3.0.txt` 提示词作为 system prompt。

- [ ] Schema:`ProjectCase` 加 `requirements_breakdown Json?` + `breakdown_generated_at` + `breakdown_generated_by`
- [ ] Migration `add_requirements_breakdown`
- [ ] `lib/domain/requirementsBreakdown.ts` — LLM detector,JSON schema = `{baseline_version, breakdown:[{id,title,version,background,overview,scenarios,function_points,optimization,exception_scenarios?,dev_assignments[]}]}`
- [ ] `POST /api/admin/cases/[id]/generate-breakdown`(admin only,触发 LLM,写回 case)
- [ ] `components/admin/BreakdownView.tsx` — 渲染 + **富文本复制按钮**(`navigator.clipboard.write` 同时塞 `text/plain` markdown + `text/html` 渲染版,粘到云效保留格式)
- [ ] case 详情页加新 section "📋 B 级需求清单"
- [ ] 单元测试(mock LLM 测 schema 校验)
- [ ] commit: `feat(p5): B 级需求清单生成器 V1 (admin/cases 集成)`

---

## B · P0 紧急(可独立做的)

- [ ] **#3 归档判据**:改用 D0 综述 `themes.flatMap(items).filter(severity==='high').length === 0` 作为"通过";D1 high_count 不再参与
- [ ] **#4 业务端历史页 case chip**:链接改成 `/detect/[runId]`(售前能看的)而不是 `/admin/cases/[id]`
- [ ] **#1 `samples/expected/*.json` 删除**:D2-D10 已删,期望失效
- [ ] commit: `fix(p0): 归档判据 / case chip 链接 / 删过期 samples 期望`

---

## C · Admin 后台缺失模块批量补

### C.1 · 注册花名册管理 `/admin/roster`
- [ ] page.tsx + RosterTable 组件(CRUD)
- [ ] API:GET/POST/DELETE `/api/admin/roster`
- [ ] sidebar 加入口

### C.2 · 数据导出
- [ ] case 列表加"导出 CSV"按钮(全部 / 当前筛选)
- [ ] run 列表加"导出 CSV"按钮
- [ ] API:`GET /api/admin/cases/export.csv` + `/api/admin/runlogs/export.csv`

### C.3 · 用量与账单 `/admin/usage`
- [ ] page.tsx — 按用户 / 按月聚合 LLMCallTrace
- [ ] 估算成本(按 1k token = $0.001 占位)
- [ ] sidebar 占位改真链接

### C.4 · 系统设置 `/admin/settings`
- [ ] page.tsx — 展示 + 编辑 `daily_quota` 默认值 / `MAX_UPLOAD_BYTES` / 注册策略(roster only?)
- [ ] 用 SystemSetting 表(新建)持久化,fallback 到 env

### C.5 · 维护 `/admin/maintenance`
- [ ] page.tsx — 3 个按钮:GC 软删文件 / 清 30 天前 LLMCallTrace / 清 30 天前 LoginAttempt
- [ ] API:对应 3 个 POST endpoint

### C.6 · Snapshots `/admin/snapshots`
- [ ] page.tsx — Snapshot 表已有,补 UI:列表 + 创建 + 应用(回滚)
- [ ] API:`/api/admin/snapshots` CRUD

### C.7 · 标准系统 `/admin/standard-modules`(原 Phase C,提前)
**关键洞察(用户提醒):** sonnet 跑的 14 份 `.scratch/pattern-candidates/*.md` 就是
"反复出现的方案模式",可以直接当 PatternCandidate 种子导入,不用等案例数攒起来。
- [ ] Schema:`PatternCandidate` + `StandardModule` 两张表(见原 spec §2.1)
- [ ] Migration `add_pattern_candidate_and_standard_module`
- [ ] `scripts/importPatternCandidates.ts` — 把 .scratch/pattern-candidates/ 的
      14 份 markdown 导入 PatternCandidate 表(parse markdown → name/content/source_files/reuse_count)
- [ ] page.tsx 两 tab:**已发布标准模块** + **候选模式**
- [ ] API:`/api/admin/pattern-candidates` GET + PATCH(approve/reject) + `/promote-to-standard`
- [ ] sidebar "标准系统" 占位改真链接

### C.8 · sidebar 整理
- [ ] 把 P5 占位 → 真链接
- [ ] commit: `feat(admin): 补全 6 个后台模块 + 标准系统(用 sonnet 14 patterns 种子)`

---

## D · 业务端补全

### D.1 · `/me` 扩展
- [ ] 改密码表单
- [ ] 看自己 30 天用量(检测次数 / token)
- [ ] commit: `feat(business): /me 加改密码 + 个人用量`

### D.2 · 报告页加复制综述按钮
- [ ] HolisticReviewView 顶部加 [📋 复制综述] 按钮(plain + HTML 双格式入剪贴板)
- [ ] commit: `feat(report): 综述加富文本复制按钮`

---

## E · 工程清理

- [ ] 空目录 `app/api/runs/[runId]` 删
- [ ] `.scratch/dict-proposals/` 整目录删
- [ ] `.env.local` 旧 deepseek 凭证 3 行清
- [ ] `HolisticReviewView` 的 `anchor_issue_ids` 字段无用,清
- [ ] `aggregator detector_versions` 字段不再需要,清
- [ ] HERO 大数字简化(D1 通常 0,只留简洁 stat 行)
- [ ] 早期 P1-P4 spec/plan 归档到 `docs/superpowers/archive/`
- [ ] commit: `chore: 工程清理(死代码 / 旧 env / dead spec)`

---

## F · 测试覆盖

- [ ] D0 (`d0_holisticReview`) unit test(mock LLM 测 schema 校验 + 失败 fallback)
- [ ] docParser 复选框 ☑/□ 解析 test(3 种编码全转对)
- [ ] LLMClient vision messages 构造 test(校验 body content 数组形状)
- [ ] attach-solution + my-cases API test
- [ ] requirementsBreakdown test
- [ ] commit: `test(coverage): 补 D0 / vision / 复选框 / cases API / breakdown 测试`

---

## G · 显式不做(明确告诉用户)

- ❌ #2 切 LLMConfig active 模型 —— **用户操作** (admin/llm 激活)
- ❌ #5 D0 prompt 锐利度 —— 需要用户看综述反馈
- ❌ #11 vision 真实兼容性 —— 需要用户上传带图 docx 验证
- ❌ Phase B 相似检索 —— 仍需案例数攒起来 + embedding 基础设施(下次 batch)
- ❌ Phase D 要素拆解 —— 远期
- ✅ Phase C 提前到今晚做(sonnet 14 patterns 当种子,见 C.7)
- ❌ 操作审计日志 —— 影响所有 mutation 路径,值得单独的细致迭代
- ❌ 公告 / 通知中心 / PDF 导出 / 手机端响应式 —— 优先级不够
- ❌ GitHub remote + push + CI / Docker compose 部署 —— 用户运维选择

---

## 完成判据

- 每段 commit 后 `npx tsc --noEmit` + `npx vitest run` 双绿
- 最后 batch summary commit:`docs(plan): night-batch 2026-05-04 完成总结`

