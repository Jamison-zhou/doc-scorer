# Codex 代码审查 - Findings

**会话时间**: 2026-05-05 01:51 (Asia/Shanghai)
**审查范围**: 本轮改造涉及到的 8 个核心文件 + 关联 schema/auth
**审查方式**: Phase 2A grep 批量规范扫描 + Phase 2B Explore agent 逐文件深度逻辑审查

---

## 审查范围

### 本轮改动文件
1. `app/admin/page.tsx` — 概览首页（30 天 → 当月窗口）
2. `app/admin/usage/page.tsx` — 用量统计（去掉单价 + 检测阶段术语化）
3. `app/admin/llm/page.tsx` — LLM 配置 SSR
4. `app/api/admin/llm/route.ts` — POST/GET LLMConfig
5. `app/api/admin/llm/[id]/route.ts` — PATCH/DELETE LLMConfig
6. `components/admin/LLMConfigView.tsx` — LLM 配置表单（10 服务商预设 + 协议下拉）
7. `components/admin/RosterTable.tsx` — 花名册（搜索/部门下拉/分页）
8. `components/admin/CaseList.tsx` — 案例库整行可点
9. `components/admin/SamplesPanel.tsx` — 待实现 banner
10. `components/admin/UserTable.tsx` — 删三点占位
11. `components/admin/AdminTopBar.tsx` — 删 ⌘K 占位搜索
12. `lib/platform/llm.ts` — 新增 AnthropicLLMClient 协议路由
13. `prisma/schema.prisma` — `api_protocol` + `(provider, model)` unique

### Phase 2A 批量规范扫描结果
- ❌ `as any` 滥用：仅出现在 test/Prisma adapter（合理）
- ✅ `@ts-ignore` / `@ts-nocheck`：无
- ✅ `dangerouslySetInnerHTML`：全部用于硬编码 SVG path 字符串（非用户输入），安全
- ✅ 空 catch 块：无
- ✅ `parseInt` 无 radix：仅 1 处 `MaintenancePanel.tsx:108`，但被 `Math.max(1, Math.min(365, ...))` 兜底，影响极小
- ✅ `==` / `!=` 松散比较：无
- ✅ `console.log` 残留：仅 queueBootstrap 关停日志（合理）
- ✅ `$queryRaw` SQL 注入：无（全部参数化）
- ✅ admin 路由 `requireAdmin()`：26/26 全部覆盖
- ✅ `setInterval` cleanup：所有 useEffect 内的 setInterval 都有 cleanup 函数

---

## Phase 2B 深度逻辑审查发现

### 🔴 严重 (3 项)

#### S1. [app/admin/page.tsx:34] 时区边界错误 — server 时区漂移导致月度统计错位

**问题**: `monthBounds()` 用 `new Date(year, month, 1)` 创建月初 timestamp,使用的是 **server 本地时区**。但下方 SQL `to_char(started_at AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD')` 又强制按 Asia/Shanghai 切日。

**复现**:
- 当前在 Windows / Asia/Shanghai 本地：无问题
- **生产部署到 docker / cloud(默认 UTC)**:
  - `new Date(2026, 4, 1)` 得到 `2026-05-01T00:00:00 UTC` = `2026-05-01T08:00:00+08`(Asia/Shanghai 视角)
  - 但 SQL 视角是"5月1日北京时间"应该从 `2026-04-30T16:00:00 UTC` 开始
  - 结果:**5 月 1 日 0:00-8:00 北京时间的数据丢失,4 月 30 日 16:00-24:00 数据被错算成 5 月**
- 影响:首页 KPI 检测次数 / 趋势柱状 / 环比对比都偏移

**修复方案**: 用固定 +08:00 偏移构造 UTC timestamp(Asia/Shanghai 无 DST):
```ts
function monthBounds() {
  const now = new Date();
  // 当前在 Asia/Shanghai 看到的年/月
  const offsetMs = 8 * 60 * 60 * 1000;
  const shZ = new Date(now.getTime() + offsetMs);
  const year = shZ.getUTCFullYear();
  const month = shZ.getUTCMonth();
  // Asia/Shanghai 月初的 UTC 时间 = 该月 1 日 -08:00
  const monthStart = new Date(Date.UTC(year, month, 1, -8, 0, 0));
  const monthEnd = new Date(Date.UTC(year, month + 1, 1, -8, 0, 0));
  const prevMonthStart = new Date(Date.UTC(year, month - 1, 1, -8, 0, 0));
  const prevMonthEnd = monthStart;
  // ...
}
```

**严重度**: 🔴 — 当前 dev 环境无影响,但**部署即翻车**。

---

#### S2. [app/api/admin/llm/[id]/route.ts:75-89] TOCTOU 竞态 — (provider, model) 唯一性预检无锁

**问题**: PATCH 路由先 SELECT 检查 `(provider, model)` 是否冲突,再 UPDATE。两个并发请求可能都通过预检。

**复现**: 两个 admin 同时编辑两条不同配置 → 都改成同一对 `(provider, model)` → 两个 SELECT 都返回 null → 两个 UPDATE 一个成功一个被 DB unique 约束拒绝(返回 500 而非 409 友好错误)。

**严重度**: 🔴 标记为严重(虽然实际危害低 — admin 并发编辑同资源极罕见 + DB 唯一约束兜底),但响应码不友好。

**修复方案**: 包入 `db.$transaction()`:
```ts
const result = await db.$transaction(async (tx) => {
  // ... uniqueness pre-check + update 都在同一事务
  // PostgreSQL 默认 read-committed 隔离级别下并发预检仍可能 race
  // 兜底:catch unique constraint error → 翻成 409
});
```
或更简单:在 PATCH update 时用 try/catch 捕获 P2002 错误,翻译成 409。

---

#### S3. [components/admin/LLMConfigView.tsx:387-395] 编辑模式下 customProvider 残留 — 提交错误的 provider

**问题**: `applyPreset(id)` 切到非 custom 预设时,**不清空 `customProvider`**。但提交时:
```ts
const effectiveProvider = presetId === "custom" ? customProvider.trim() : presetId;
```
只看 presetId,所以提交的 provider 实际是 presetId。看似 OK,但 `customProvider` 状态污染会在用户切回 "自定义" 时显示旧的 provider 名,导致迷惑性 UX。

**复现**: 编辑配置 → 改预设 OpenAI → 切到"自定义" → 输入框里出现旧的 customProvider 字符串。

**严重度**: 🟡(其实是 warning 级 UX bug,不会导致数据错误。但 agent 报为 🔴 是因为忽略了 effectiveProvider 优先级)。

**修复方案**: `applyPreset` 切到非 custom 预设时清空 `customProvider`:
```ts
function applyPreset(id: string): void {
  setPresetId(id);
  const preset = PROVIDER_PRESETS.find((p) => p.id === id);
  if (id !== "custom") setCustomProvider("");  // 清空
  // ...
}
```

---

### 🟡 警告 (Agent 报 2 项,经主审复核)

- **W1 RosterTable 分页越界**:Agent 自己也确认实际代码用的是 `safePage`,没有越界。**误报,不修。**
- **W2 AnthropicLLMClient content 结构**:实际代码 `filter((b) => b.type === "text")` 已经兜底,不是 bug。**不修。**

### 🔵 建议 (跳过 — 当前用户量极小)

- usage 页 LIMIT/timeout 优化:用户量 < 100 不需要
- CaseList 行点击防抖:实际用 React router push 是同步的,不会触发两次跳转

---

## 修复清单

| # | 文件 | 改动 | 优先级 |
|---|---|---|---|
| S1 | `app/admin/page.tsx` | `monthBounds()` 改用 UTC +8 偏移 | P0 |
| S2 | `app/api/admin/llm/[id]/route.ts` | PATCH 加 P2002 catch 翻译为 409 | P1 |
| S3 | `components/admin/LLMConfigView.tsx` | `applyPreset` 清空 `customProvider` | P1 |

---

## 结论

⚠️ **需修复 3 项**(2 P0 + 1 P1)。其中 S1 是上线前必须修的部署阻塞型 bug。其余通过。
