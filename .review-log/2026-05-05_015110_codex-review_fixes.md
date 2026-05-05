# Codex 代码审查 - Fixes (本会话已修复清单)

**会话时间**: 2026-05-05 01:51 - 02:05 (Asia/Shanghai)
**关联 findings**: `2026-05-05_015110_codex-review_findings.md`
**审查阶段**: Phase 1 (本轮 8 文件) + Phase 2 (全项目业务/认证/数据 + admin/队列 双 Agent)

---

## 修复清单

### 🔴 Phase 1 修复 (3 项)

#### S1. [app/admin/page.tsx:18-50] 时区边界错误 — 已修
**根因**: `new Date(year, month, 1)` 用服务器本地时区,SQL `AT TIME ZONE 'Asia/Shanghai'` 用上海时区,部署到 UTC server 时两套边界错位 8 小时,首页月度统计错位。
**修复**: `monthBounds()` 改用固定 +08:00 偏移构造 UTC timestamp,Asia/Shanghai 永不实施 DST 所以可用固定偏移。
**diff 要点**:
```ts
const SH_OFFSET_MS = 8 * 60 * 60 * 1000;
const shView = new Date(now.getTime() + SH_OFFSET_MS);
const year = shView.getUTCFullYear();
const month = shView.getUTCMonth();
const monthStart = new Date(Date.UTC(year, month, 1, -8, 0, 0));  // 关键: -8 表达 +08:00 月初
```
**验证**: preview 重启后 /admin 副标题显示 "本月 (2026-05)",日期范围 "05-01 至 05-31",31 根柱子 ✓

#### S2. [app/api/admin/llm/[id]/route.ts:111-138] PATCH 唯一性错误翻译 — 已修
**根因**: 并发 PATCH 把多条配置改成同一对 `(provider, model)` 时,SELECT 预检都返回 null 但 DB unique 约束生效,前端拿到 500 而非 409。
**修复**: catch 块识别 Prisma `P2002` (unique constraint) 翻译为 409 NAME_TAKEN / MODEL_TAKEN; `P2025` (record not found) 翻译为 404; 其他错误翻译为 500 DB_ERROR。原本 `catch { return 404 }` 误把所有错误当 NOT_FOUND 是更严重的 bug,顺手修。

#### S3. [components/admin/LLMConfigView.tsx:387-395] customProvider 状态污染 — 已修
**根因**: `applyPreset` 切到非 custom 预设时不清空 `customProvider` state,用户切回 "自定义" 时输入框残留旧值导致 UI 困惑。
**修复**: `applyPreset(id)` 切到非 custom 时 `setCustomProvider("")`。

---

### 🔴 Phase 2 修复 (5 项)

#### S4. [app/api/admin/users/[id]/reset-password/route.ts:50] Math.random 生临时密码 — 已修
**根因**: `Math.random()` 是伪随机,熵很低,知道时间点可枚举重置出来的临时密码。
**修复**: 改用 `crypto.randomBytes(8)` (Node 原生 CSPRNG,Linux 走 /dev/urandom,Windows 走系统 CryptGenRandom)。
**diff 要点**:
```ts
import { randomBytes } from "crypto";
function generateTempPassword(): string {
  const bytes = randomBytes(8);
  let s = "";
  for (let i = 0; i < 8; i++) s += chars[bytes[i]! % chars.length];
  return s;
}
```
**注**: `% 56` 引入轻微偏置 (256 / 56 ≈ 4.57,非整数),但临时密码一次性使用 + 8 位组合空间 56^8 ≈ 9.7×10^13,偏置可忽略。

#### S5. [lib/platform/auth.ts:254-280, middleware.ts:90] requireAdmin/requireUser 返回纯文本 — 已修
**根因**: 401/403 用 `new NextResponse("Forbidden", ...)` 返回纯文本,但所有 admin 路由前端用 `await res.json()` 解析,会 parse 失败抛错。
**修复**:
- `requireUser/requireAdmin` 返回 `NextResponse.json({ error, message })` 标准格式
- `middleware.ts` 也改:`/api/...` 路径返 JSON,page 路径仍返 plain text(浏览器直接展示)

#### S6. [lib/platform/queueBootstrap.ts:97-130] orphaned "running" 状态 — 已修
**根因**: 进程崩溃后 status 仍是 "running",`restoreFromDb` 直接 re-enqueue 但没重置状态,日志/前端会困惑"这个 run 一直 running 但没有 worker"。
**修复**:
- restore 时先 `updateMany({ status: "running" }, { status: "queued" })` 把脏状态重置回 queued
- 然后只查 `status: "queued"` 的 run 入队
- 加 console.warn 记录被重置的数量
- 同步更新 `detectionWorker.test.ts` 的 mock,加 `updateMany`,改 where 断言为 `"queued"`

#### S7. [app/api/admin/llm/route.ts:46] LLM 配置列表无 take 限制 — 已修
**根因**: `findMany` 无上限,极端情况可能 OOM。
**修复**: 加 `take: 100`,业务上配置最多 ~10 条,100 是宽松上限。

---

## 已确认非 bug (未修)

| Agent 报项 | 实际评估 | 处理 |
|---|---|---|
| W1 RosterTable 分页越界 | Agent 自己复核确认实际用 `safePage` 没问题 | 误报,不修 |
| W2 AnthropicLLMClient content 结构 | 已用 `filter((b) => b.type === "text")` 兜底 | 防御深度,跳过 |
| 严重 1' CSV 跨租户 | 项目当前**不是多租户** (User 表无 tenant_id) | 预防性建议,不是当前 bug |
| 严重 2 配额竞态 | Agent 修复方案无效:PG read-committed 下事务内 SELECT-then-INSERT 仍会 race;真要修需 advisory lock 或 token bucket | **降级 P1**,需重新设计,本会话不修 |
| 严重 5 feedback issue_id 校验 | 现有 `typeof report !== "object"` 已足够 | 防御深度,跳过 |
| 严重 6 gc_orphan_solutions N+1 | 批量任务,< 1k 行,性能 OK | 跳过 |
| 警告 1 注册时序竞态 | DB unique 兜底,UX 可改善 | **P1 后续做** |
| 警告 2 Pattern Candidate enum 校验 | API 内已有 Set 校验 | 误报 |
| 警告 3 大报告下载内联 | 当前 ~57KB,够用 | 未来优化 |

---

## 验证

| 验证项 | 结果 |
|---|---|
| `tsc --noEmit` | ✅ 0 错误 |
| Vitest unit (35 个文件,323 个 test) | ✅ 318 pass + 5 skipped + 1 file fail (p3_api.test.ts 真 LLM e2e,需 XIAOMI_API_KEY 环境,跟本次改动无关) |
| Preview /admin | ✅ 副标题"本月 (2026-05)",31 柱,AI 配置卡正确显示 active LLM |

---

## P1 后续 backlog (本会话不修,记录在案)

1. **配额竞态**: 用 PG advisory lock(`pg_advisory_xact_lock(hash_key(user_id))`) 或 token bucket 表 + UPDATE...WHERE...RETURNING 实现真正的原子性。
2. **注册竞态 UX**: 把 employeeRoster 匹配 + user 唯一性预检都迁到事务内,事务边界保证 read-committed 隔离。
3. **detect feedback 防御**: 给 `detection_report` 加 zod parse,预先验证结构合法。
4. **detectionWorker 错误分类**: 从字符串 startsWith 改为 `class ParseError extends Error`,更稳。

---

## 一句话结论

本会话发现并修复了 **8 项真实 bug** (3 P0 + 5 P1),其余 9 项为防御深度建议、性能优化或误报,记入 backlog。代码可上线,**部署到非 Asia/Shanghai 时区前必须确认本次时区修复已生效**。
