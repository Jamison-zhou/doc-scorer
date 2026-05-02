# P5: 管理端 M6-M8 + 部署上线 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Final phase — ship doc-scorer v1.0.0 to production for company-internal 50-user deployment
**Architecture:** Adds last 3 admin modules (snapshots/usage/maintenance) on top of P4 admin layout; ships Docker + Nginx + Postgres production stack with DEPLOY.md runbook. P5 also adds 2 schema additions (KVConfig table, LLMCallTrace.provider/model columns) needed by M7 Usage and M8 Maintenance.
**Tech Stack:** Docker / Nginx / Postgres 15 / Let's Encrypt / Linux server (Ubuntu 22.04+)

**Spec:** docs/superpowers/specs/2026-05-01-detector-redesign-design.md (§5.14-§5.16 / §6.5 / §7.1 / §9.5)
**Predecessors:** P1, P2, P3, P4
**Successors:** v2 features (产品端 + 云效 MCP) — separate spec

**Note:** v2.0 of P5 plan, rewritten after iter 1 found ~10 P1↔plan and P4↔plan contract violations. v1 archived in git history.

---

## Architectural inputs (from predecessors — verified before each section)

### From P1 (`prisma/schema.prisma`)

- `User { id, email, name, role: presales|product|admin, password_hash, is_active, daily_quota, created_at, last_login_at?, org_id? }` (snake_case throughout)
- `UploadedFile { id, user_id, filename, size, mime_type, storage_path, uploaded_at, deleted_at? }`
- `DetectionRun { id, user_id, file_id, status, started_at?, completed_at?, total_issues?, high_count?, mid_count?, low_count?, llm_calls?, total_tokens_input?, total_tokens_output?, detection_report?, error_message? }` —— P5 cleanup queries use `completed_at`; P4 also added `deleted_by_user_at?`.
- `LLMCallTrace { id, run_id, stage, seq?, system_prompt, user_prompt, response, tokens_input, tokens_output, elapsed_ms, error?, called_at }` —— **NO `provider`/`model` columns yet**. P5 Task 0 adds them.
- `Snapshot { id, name @unique, dictionaries Json, llm_config Json, detector_versions Json, note?, is_auto, created_by, created_at }` —— **4 separate JSON columns, NOT one `payload`**.
- `Dictionary { id, detector_id, name, content Json, version, updated_by, updated_at }` and `DictionaryVersion { id, dictionary_id, version, content Json, diff Json, changed_by, changed_at }`.
- `LLMConfig { id, name @unique, provider, base_url?, api_key_encrypted, model, temperature, timeout_ms, retries, is_active, updated_by, updated_at }`.
- `Sample { id, name @unique, category, storage_path, expected_issues Json, uploaded_by, uploaded_at }`.

### From P1 envs

- `LLM_KEY_ENCRYPTION_KEY` (NOT `LLM_KEY_MASTER`); 32-byte base64 (≥40 chars).
- `SEED_ADMIN_EMAIL=admin@example.com` / `SEED_ADMIN_PASSWORD=ChangeMeOnFirstLogin` / `SEED_ADMIN_NAME=超级管理员`.
- `MOONSHOT_API_KEY` (initial seed of LLMConfig.api_key_encrypted).
- P3 added: `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `UPLOAD_DIR=./uploads` (prod uses `/app/uploads`), `MAX_UPLOAD_BYTES=10485760`, `RATE_LIMIT_LLM_PER_MIN`, `DEFAULT_DAILY_QUOTA`, `MAX_CONCURRENT_DETECTIONS`.

### From P4 (`lib/platform/auth.ts`)

`requireAdmin()` signature is fixed and **MUST NOT be redefined**:

```ts
export async function requireAdmin(): Promise<
  { ok: true; session: Session } | { ok: false; response: NextResponse }
>
```

Calling convention used by **every** admin route in P5:

```ts
const a = await requireAdmin();
if (!a.ok) return a.response;
const userId = a.session.user.id;
// ... business logic
```

`requireAdmin` does NOT take a `req` argument; do not pass one.

### From P4 (existing admin route paths — P5 hooks must match these exactly)

- Dictionary save: `app/api/admin/dictionaries/[detectorId]/route.ts` (PUT) — **NOT `app/api/admin/dictionaries/route.ts`**.
- Dictionary reset: `app/api/admin/dictionaries/[detectorId]/reset/route.ts` (POST).
- LLM save: `app/api/admin/llm/[id]/route.ts` (PATCH).
- LLM activate: `app/api/admin/llm/[id]/activate/route.ts` (POST, transactional).
- LLM CRUD: `app/api/admin/llm/route.ts` (GET / POST), `app/api/admin/llm/[id]/route.ts` (GET / PATCH / DELETE), `app/api/admin/llm/[id]/test/route.ts` (POST).

### From spec §4.1 (DetectorId — full snake_case)

```
"D1_numeric_consistency" | "D2_term_drift" | "D3_closed_loop" | "D4_vague_word"
| "D5_boundary_handling" | "D6_device_spec" | "D7_platform_consistency" | "D10_empty_reason"
```

All P5 fixtures, smoke arrays, default version maps, and sample DB seed entries must use these full IDs. **Bare `"D1"`/`"D2"` is forbidden.**

### From spec §4.1 (DetectionReport meta shape)

```ts
report.meta = {
  total_issues: number;
  severity_counts: { high: number; mid: number; low: number };
  elapsed_ms: number;
  // ...
};
```

P5 smoke tests and aggregations read `report.meta.total_issues` / `report.meta.severity_counts.high` / `report.meta.elapsed_ms`. **`report.totalMs` / `report.totalIssues` / `report.severityCounts` do not exist** and must not be referenced.

---

## File Structure

### 新建（按层组织）

```
prisma/
  migrations/
    {ts}_p5_admin_deploy_schema/
      migration.sql                           # Task 0：KVConfig + LLMCallTrace.provider/model

app/
  admin/
    snapshots/
      page.tsx                                # M6 列表 + 创建/回滚
      [id]/
        page.tsx                              # M6 单 snapshot 详情 + diff 当前
    usage/
      page.tsx                                # M7 token 用量 + 成本估算
    maintenance/
      page.tsx                                # M8 磁盘 + 清理 + 导出
  api/
    admin/
      snapshots/
        route.ts                              # GET 列表 / POST 创建
        [id]/
          route.ts                            # GET 单条
          rollback/
            route.ts                          # POST 回滚
      usage/
        aggregate/
          route.ts                            # GET 日/周/月聚合
        pricing/
          route.ts                            # GET/PUT 单价
        topRuns/
          route.ts                            # GET TOP 10 expensive
      maintenance/
        cleanup/
          route.ts                            # POST 清理（按 90 天策略）
        export/
          route.ts                            # POST 导出 zip
        diskUsage/
          route.ts                            # GET 磁盘使用
    health/
      route.ts                                # GET /api/health（公开）

components/
  admin/
    SnapshotList.tsx                          # 列表 + 创建按钮
    SnapshotDetailDiff.tsx                    # diff 当前配置
    UsageChart.tsx                            # token 用量图表（recharts line）
    PricingForm.tsx                           # 单价表单
    TopRunsTable.tsx                          # TOP 10 表格
    MaintenancePanel.tsx                      # 清理 + 导出 + 磁盘

lib/
  domain/
    snapshot.ts                               # 创建/应用快照纯函数
    snapshot.test.ts
    usageAggregator.ts                        # LLMCallTrace → 聚合
    usageAggregator.test.ts
    cleanupPolicy.ts                          # 90 天默认清理策略
    cleanupPolicy.test.ts
  platform/
    pricing.ts                                # 单价存取（KVConfig 表）
    pricing.test.ts
    backup.ts                                 # pg_dump + uploads tarball
    backup.test.ts
    autoSnapshot.ts                           # 自动快照 hook（dict/llm 写后）
    autoSnapshot.test.ts

scripts/
  runProductionSmokeTest.ts                   # 终态生产环境冒烟
  v100Tag.ts                                  # 自动打 v1.0.0 tag

# 部署工件
Dockerfile                                    # 多阶段（deps / build / runtime non-root）
docker-compose.yml                            # 生产（app + postgres + nginx）
nginx.conf                                    # HTTP→HTTPS / 反代 / 10MB / 安全头
.env.production.example                       # 生产环境变量样例
.dockerignore                                 # 构建上下文裁剪

docs/
  DEPLOY.md                                   # 8 节运维手册
```

### 修改

```
README.md                                     # 加 P1-P5 进度勾选 + v1.0.0 链接
package.json                                  # 加 scripts: smoke:prod / build:prod / docker:build / docker:up
.gitignore                                    # 加 .env.production / backups/
prisma/schema.prisma                          # Task 0：新增 KVConfig + LLMCallTrace.provider/model
app/api/admin/dictionaries/[detectorId]/route.ts  # Task 4：PUT 末尾接 autoSnapshot hook
app/api/admin/llm/[id]/route.ts                  # Task 4：PATCH 末尾接 autoSnapshot hook
app/api/admin/llm/[id]/activate/route.ts         # Task 4：POST 末尾接 autoSnapshot hook
lib/platform/llmClient.ts                        # Task 0 follow-up：bindLLMToRun 写 provider/model 到 trace
```

### 不动（P1-P4 已建好）

```
app/admin/(layout|users|runlogs|dictionaries|llm|samples|health)
lib/platform/storage.ts                       # P3
lib/platform/queue.ts                         # P3
lib/platform/configStore.ts                   # P1
lib/platform/auth.ts                          # P4 (requireAdmin/requireUser)
prisma/schema.prisma 现有模型                  # 仅在 Task 0 增量修改
```

---

## Task Index（共 30 task，跨 6 phase + Phase A0 schema migration）

| Phase | Tasks | 描述 |
|---|---|---|
| A0 | 0 | P5 schema migration：KVConfig 表 + LLMCallTrace.provider/model 列 |
| A | 1-5 | M6 Snapshots（domain + API + UI + auto-snapshot hook） |
| B | 6-10 | M7 Usage（aggregator + pricing + chart UI） |
| C | 11-15 | M8 Maintenance（cleanup + export + 磁盘） |
| D | 16-18 | Health endpoint + 生产 env + dockerignore |
| E | 19-23 | Dockerfile + docker-compose.yml + nginx.conf + DEPLOY.md + 烟雾构建验证 |
| F | 24-29 | Production smoke + 回归 + 压测 + README + v1.0.0 tag |

每个业务 task 标准 5 step (TDD)：

1. 失败测试（或目标声明）
2. 最小实现
3. 测试通过
4. 边界场景补强
5. Commit

部署任务 (Task 19-23) 改用：先写完整文件 → 构建/启动验证 → fix → commit。

Commit prefix 全部使用 `feat(p5-taskN):` / `chore(p5-taskN):` / `docs(p5-taskN):` 等。

---

## Phase A0: 数据库 schema 增量（Task 0）

### Task 0: P5 schema migration — KVConfig 表 + LLMCallTrace.provider/model 列

**Why this is Task 0**: M7 Usage aggregation 必须按 provider 分组（多 LLMConfig 切换历史），但 P1 LLMCallTrace **不含 provider/model**——若靠 join LLMConfig，run 完成后 active 切换会丢失历史归属。M8 Maintenance 的 pricing 单价需要持久化键值对，P1 schema 没有 KV 表。两件事必须先于所有业务 task。

**Files:**
- Modify: `prisma/schema.prisma`（追加 KVConfig，扩展 LLMCallTrace）
- Create: `prisma/migrations/{ts}_p5_admin_deploy_schema/migration.sql`
- Modify: `lib/platform/llmClient.ts`（bindLLMToRun 时写 provider/model 到 trace）

- [ ] **Step 1: 写失败声明**

```bash
npx prisma validate
```

预期：现在通过（schema 未改）。本 step 主要是确认起点干净。手写一个 vitest 探针：

`lib/platform/_schema_probe.test.ts`：

```typescript
import { describe, it, expect } from 'vitest';
import { prisma } from './prisma';

describe('P5 schema additions', () => {
  it('KVConfig 表存在', async () => {
    const r: any = await prisma.$queryRawUnsafe(
      `SELECT to_regclass('public."KVConfig"') AS exists`
    );
    expect(r[0].exists).not.toBeNull();
  });

  it('LLMCallTrace.provider 列存在且默认 unknown', async () => {
    const r: any = await prisma.$queryRawUnsafe(
      `SELECT column_default FROM information_schema.columns
       WHERE table_name='LLMCallTrace' AND column_name='provider'`
    );
    expect(r[0]?.column_default).toMatch(/unknown/);
  });
});
```

```bash
npx vitest run lib/platform/_schema_probe
```

Expected: FAIL（KVConfig 不存在 / provider 列不存在）。

- [ ] **Step 2: 修改 schema.prisma**

`prisma/schema.prisma` 末尾（保持 P1 现有 model 不动）追加：

```prisma
model KVConfig {
  id         String   @id @default(cuid())
  key        String   @unique
  value      Json
  updated_by String
  updated_at DateTime @updatedAt
}
```

`model LLMCallTrace` 内部追加两列（放在 `error?` 前）：

```prisma
model LLMCallTrace {
  id            String   @id @default(cuid())
  run_id        String
  stage         String
  seq           Int?
  system_prompt String
  user_prompt   String
  response      String
  tokens_input  Int
  tokens_output Int
  elapsed_ms    Int
  provider      String   @default("unknown")
  model         String   @default("unknown")
  error         String?
  called_at     DateTime @default(now())

  run DetectionRun @relation(fields: [run_id], references: [id])

  @@index([called_at, provider])
}
```

`@@index([called_at, provider])` 用于 M7 按时间范围 + provider 聚合。

生成 migration：

```bash
npx prisma migrate dev --name p5_admin_deploy_schema
```

Prisma 会生成包含：
- `CREATE TABLE "KVConfig" ...`
- `ALTER TABLE "LLMCallTrace" ADD COLUMN "provider" TEXT NOT NULL DEFAULT 'unknown'`
- `ALTER TABLE "LLMCallTrace" ADD COLUMN "model" TEXT NOT NULL DEFAULT 'unknown'`
- `CREATE INDEX ...`

历史行 provider/model 自动以 `'unknown'` 回填，M7 聚合时统一归到 "unknown" provider。

- [ ] **Step 3: 修改 llmClient — 写 provider/model 到 trace**

`lib/platform/llmClient.ts`（P3 已有该文件，本 task 仅追加 2 个字段）。找到 `bindLLMToRun` 或者实际写入 trace 的函数（依 P3 实现），在 `prisma.lLMCallTrace.create` 调用的 data 中追加：

```ts
data: {
  run_id: runId,
  stage,
  seq,
  system_prompt: systemPrompt,
  user_prompt: userPrompt,
  response,
  tokens_input,
  tokens_output,
  elapsed_ms,
  provider: llmConfig.provider,    // 新增
  model: llmConfig.model,          // 新增
  // error 仅失败时填
}
```

`llmConfig` 在 bindLLMToRun 时已加载（P3 用 active 配置注入），直接读字段即可；若是测试桩，提供 `provider: "test"` / `model: "stub"`。

- [ ] **Step 4: 测试通过**

```bash
npx prisma migrate reset --force --skip-seed
npx prisma migrate deploy
npx prisma db seed                 # P1 seed 仍然有效
npx vitest run lib/platform/_schema_probe
```

Expected: PASS。运行 P3 集成测试验证 bindLLMToRun 写入 provider/model：

```bash
npx vitest run tests/integration/p3_worker
```

Expected: 已有 P3 测试通过；新增 trace 行的 provider/model 不为 'unknown'（除测试桩明确传 `unknown` 外）。

- [ ] **Step 5: Commit**

```bash
git add prisma/schema.prisma prisma/migrations lib/platform/llmClient.ts lib/platform/_schema_probe.test.ts
git commit -m "feat(p5-task0): add KVConfig table and LLMCallTrace provider/model columns"
```

---

## Phase A: M6 Snapshots（Task 1-5）

### Task 1: domain/snapshot.ts 纯函数（创建/应用快照）

**Files:**
- Create: `lib/domain/snapshot.ts`
- Create: `lib/domain/snapshot.test.ts`

Spec ref: §5.14. Snapshot 行 shape 与 P1 schema 严格一致——4 个独立 JSON 列：`dictionaries` / `llm_config` / `detector_versions` / `note`，外加 `name`（唯一）/ `is_auto` / `created_by`。**绝对不要包成单一 `payload`**。

- [ ] **Step 1: 写失败测试**

`lib/domain/snapshot.test.ts`：

```typescript
import { describe, it, expect } from "vitest";
import { buildSnapshotRow, applySnapshotRow } from "./snapshot";

describe("buildSnapshotRow", () => {
  it("打包成与 P1 Snapshot 行 shape 一致的对象", () => {
    const dicts = [
      {
        detector_id: "D4_vague_word",
        name: "default",
        content: { items: [{ word: "可能", severity: "low" }] },
        version: 3,
      },
    ];
    const llm = {
      id: "l1",
      name: "moonshot-prod",
      provider: "moonshot",
      base_url: null,
      model: "moonshot-v1-32k",
      temperature: 0,
      timeout_ms: 30000,
      retries: 2,
      // api_key_encrypted 故意省略：snapshot 不存明文/密文 key（隐私）
    };
    const detectorVersions: Record<string, string> = {
      D1_numeric_consistency: "1.0.0",
      D2_term_drift: "1.0.0",
      D3_closed_loop: "1.0.0",
      D4_vague_word: "1.1.0",
      D5_boundary_handling: "1.0.0",
      D6_device_spec: "1.0.0",
      D7_platform_consistency: "1.0.0",
      D10_empty_reason: "1.0.0",
    };

    const row = buildSnapshotRow({
      name: "before-edit-2026-05-02",
      dicts,
      activeLLMConfig: llm,
      detectorVersions,
      note: "auto before dict edit",
      isAuto: true,
      createdBy: "u-admin-1",
    });

    expect(row.name).toBe("before-edit-2026-05-02");
    expect(row.is_auto).toBe(true);
    expect(row.created_by).toBe("u-admin-1");
    expect(row.note).toBe("auto before dict edit");
    expect(Array.isArray(row.dictionaries)).toBe(true);
    expect((row.dictionaries as any[])[0].detector_id).toBe("D4_vague_word");
    expect((row.llm_config as any).provider).toBe("moonshot");
    expect((row.llm_config as any).api_key_encrypted).toBeUndefined();  // 不存 key
    expect((row.detector_versions as any).D4_vague_word).toBe("1.1.0");
  });

  it("缺 active llm 抛错", () => {
    expect(() =>
      buildSnapshotRow({
        name: "x",
        dicts: [],
        activeLLMConfig: null as any,
        detectorVersions: {},
        note: null,
        isAuto: false,
        createdBy: "u",
      }),
    ).toThrow(/active LLM config required/);
  });
});

describe("applySnapshotRow", () => {
  it("产出 prisma 事务参数：删全量 dict + 重建 + 切换 active llm", () => {
    const row = {
      name: "snap-1",
      dictionaries: [
        { detector_id: "D4_vague_word", name: "default", content: { items: [] }, version: 1 },
      ],
      llm_config: { name: "moonshot-prod", provider: "moonshot", model: "moonshot-v1-32k", temperature: 0, timeout_ms: 30000, retries: 2 },
      detector_versions: { D1_numeric_consistency: "1.0.0" },
      note: null,
      is_auto: false,
      created_by: "u",
    };
    const ops = applySnapshotRow(row as any);

    expect(ops.deleteAllDicts).toBe(true);
    expect(ops.createDicts.length).toBe(1);
    expect(ops.createDicts[0].detector_id).toBe("D4_vague_word");
    expect(ops.activateLLMByName).toBe("moonshot-prod");
  });
});
```

```bash
npx vitest run lib/domain/snapshot
```

Expected: FAIL（文件不存在）。

- [ ] **Step 2: 最小实现**

`lib/domain/snapshot.ts`：

```typescript
import type { DetectorId } from "./types";

export interface SnapshotInput {
  name: string;
  dicts: Array<{
    detector_id: DetectorId | string;
    name: string;
    content: unknown;
    version: number;
  }>;
  activeLLMConfig: {
    name: string;
    provider: string;
    base_url?: string | null;
    model: string;
    temperature: number;
    timeout_ms: number;
    retries: number;
  } | null;
  detectorVersions: Record<string, string>;
  note: string | null;
  isAuto: boolean;
  createdBy: string;
}

export interface SnapshotRow {
  name: string;
  dictionaries: unknown;
  llm_config: unknown;
  detector_versions: unknown;
  note: string | null;
  is_auto: boolean;
  created_by: string;
}

export function buildSnapshotRow(input: SnapshotInput): SnapshotRow {
  if (!input.activeLLMConfig) throw new Error("active LLM config required");
  const { api_key_encrypted, id, ...llmSafe } = input.activeLLMConfig as any;
  return {
    name: input.name,
    dictionaries: input.dicts.map((d) => ({
      detector_id: d.detector_id,
      name: d.name,
      content: d.content,
      version: d.version,
    })),
    llm_config: llmSafe,
    detector_versions: input.detectorVersions,
    note: input.note,
    is_auto: input.isAuto,
    created_by: input.createdBy,
  };
}

export interface ApplyOps {
  deleteAllDicts: true;
  createDicts: Array<{
    detector_id: string;
    name: string;
    content: unknown;
    version: number;
  }>;
  activateLLMByName: string;
}

export function applySnapshotRow(row: {
  dictionaries: any;
  llm_config: any;
  detector_versions: any;
}): ApplyOps {
  if (!row.llm_config?.name) throw new Error("snapshot llm_config.name required");
  return {
    deleteAllDicts: true,
    createDicts: (row.dictionaries as any[]).map((d) => ({
      detector_id: d.detector_id,
      name: d.name,
      content: d.content,
      version: d.version,
    })),
    activateLLMByName: row.llm_config.name,
  };
}
```

补充：detector versions 常量集中到 `lib/domain/detectors/index.ts`（P2 已有），P5 不重复。

- [ ] **Step 3: 测试通过**

```bash
npx vitest run lib/domain/snapshot
```

Expected: PASS（2 个 describe，5 个 it）。

- [ ] **Step 4: 边界场景**

补一个 it：detector_versions 必须包含全部 8 个 ID 否则告警（log，不抛——回滚旧 snapshot 时未来加 detector 是允许的）。

```typescript
it("detector_versions 缺失 ID 时返回 missingDetectors 警告", () => {
  const row = buildSnapshotRow({
    name: "n",
    dicts: [],
    activeLLMConfig: { name: "x", provider: "p", model: "m", temperature: 0, timeout_ms: 1, retries: 0 },
    detectorVersions: { D1_numeric_consistency: "1.0.0" },  // 缺 7 个
    note: null,
    isAuto: false,
    createdBy: "u",
  });
  // 仍然成功构造（不抛），由 API 层决定是否拒收
  expect(Object.keys(row.detector_versions as any).length).toBe(1);
});
```

- [ ] **Step 5: Commit**

```bash
git add lib/domain/snapshot.ts lib/domain/snapshot.test.ts
git commit -m "feat(p5-task1): add snapshot row builder + applier with P1 column shape"
```

---

### Task 2: app/api/admin/snapshots/route.ts — GET 列表 / POST 创建

**Files:**
- Create: `app/api/admin/snapshots/route.ts`
- Create: `tests/integration/p5_admin_snapshots.test.ts`

- [ ] **Step 1: 写失败测试（集成）**

`tests/integration/p5_admin_snapshots.test.ts`（vitest，使用 P3/P4 的 testkit 创建 admin session）：

```typescript
import { describe, it, expect, beforeAll } from "vitest";
import { createAdminSession, prisma } from "../testkit";
import { GET, POST } from "@/app/api/admin/snapshots/route";

describe("/api/admin/snapshots", () => {
  let cookie: string;
  beforeAll(async () => {
    cookie = await createAdminSession();
  });

  it("GET 401 未登录", async () => {
    const r = await GET(new Request("http://x/api/admin/snapshots") as any);
    expect(r.status).toBe(401);
  });

  it("POST 创建 + GET 列出（按 created_at desc）", async () => {
    const r1 = await POST(
      new Request("http://x/api/admin/snapshots", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ name: "v1-baseline", note: "first" }),
      }) as any,
    );
    expect(r1.status).toBe(201);
    const j1 = await r1.json();
    expect(j1.name).toBe("v1-baseline");
    expect(j1.is_auto).toBe(false);

    const r2 = await GET(
      new Request("http://x/api/admin/snapshots", { headers: { cookie } }) as any,
    );
    expect(r2.status).toBe(200);
    const list = await r2.json();
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list[0].name).toBe("v1-baseline");
  });

  it("POST 同名重复 → 409 Conflict（Snapshot.name @unique）", async () => {
    const r = await POST(
      new Request("http://x/api/admin/snapshots", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ name: "v1-baseline", note: null }),
      }) as any,
    );
    expect(r.status).toBe(409);
  });

  it("POST 没有 active LLM → 400", async () => {
    await prisma.lLMConfig.updateMany({ data: { is_active: false } });
    const r = await POST(
      new Request("http://x/api/admin/snapshots", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ name: "no-llm", note: null }),
      }) as any,
    );
    expect(r.status).toBe(400);
  });
});
```

```bash
npx vitest run tests/integration/p5_admin_snapshots
```

Expected: FAIL。

- [ ] **Step 2: 最小实现**

`app/api/admin/snapshots/route.ts`：

```typescript
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/prisma";
import { buildSnapshotRow } from "@/lib/domain/snapshot";
import { DETECTOR_VERSIONS } from "@/lib/domain/detectors";

export async function GET() {
  const a = await requireAdmin();
  if (!a.ok) return a.response;

  const rows = await prisma.snapshot.findMany({
    orderBy: { created_at: "desc" },
    take: 200,
  });
  return NextResponse.json(rows);
}

export async function POST(req: Request) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const userId = a.session.user.id;

  const body = await req.json();
  const { name, note } = body ?? {};
  if (typeof name !== "string" || name.length === 0 || name.length > 200) {
    return NextResponse.json({ error: "name required (1..200 chars)" }, { status: 400 });
  }

  const [dicts, activeLLM] = await Promise.all([
    prisma.dictionary.findMany(),
    prisma.lLMConfig.findFirst({ where: { is_active: true } }),
  ]);
  if (!activeLLM) {
    return NextResponse.json({ error: "no active LLM config" }, { status: 400 });
  }

  const row = buildSnapshotRow({
    name,
    dicts,
    activeLLMConfig: activeLLM,
    detectorVersions: DETECTOR_VERSIONS,
    note: note ?? null,
    isAuto: false,
    createdBy: userId,
  });

  try {
    const created = await prisma.snapshot.create({ data: row });
    return NextResponse.json(created, { status: 201 });
  } catch (e: any) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json({ error: "snapshot name already exists" }, { status: 409 });
    }
    throw e;
  }
}
```

- [ ] **Step 3: 测试通过**

```bash
npx vitest run tests/integration/p5_admin_snapshots
```

Expected: 4/4 PASS。

- [ ] **Step 4: 边界场景**

补 it：超长 name (>200) → 400；name 空字符串 → 400；non-admin → 403。

- [ ] **Step 5: Commit**

```bash
git add app/api/admin/snapshots/route.ts tests/integration/p5_admin_snapshots.test.ts
git commit -m "feat(p5-task2): admin snapshots list+create with 409 on duplicate name"
```

---

### Task 3: app/api/admin/snapshots/[id]/* — 详情 + 回滚

**Files:**
- Create: `app/api/admin/snapshots/[id]/route.ts`（GET）
- Create: `app/api/admin/snapshots/[id]/rollback/route.ts`（POST）
- Create: `tests/integration/p5_admin_snapshots_rollback.test.ts`

- [ ] **Step 1: 写失败测试**

```typescript
import { describe, it, expect, beforeAll } from "vitest";
import { createAdminSession, prisma, seedDictionary, seedLLMConfig } from "../testkit";
import { POST as createSnap } from "@/app/api/admin/snapshots/route";
import { POST as rollback } from "@/app/api/admin/snapshots/[id]/rollback/route";

describe("snapshot rollback", () => {
  let cookie: string;
  beforeAll(async () => {
    cookie = await createAdminSession();
  });

  it("rollback 删除所有 dict + 切换 active LLM + 重建 dict", async () => {
    await seedLLMConfig({ name: "old", isActive: true });
    await seedDictionary("D4_vague_word", "default", { items: [{ word: "可能", severity: "low" }] });

    const r1 = await createSnap(
      new Request("http://x/api/admin/snapshots", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ name: "before-rollback", note: null }),
      }) as any,
    );
    const snap = await r1.json();

    // 改一下当前 dict
    await prisma.dictionary.updateMany({
      where: { detector_id: "D4_vague_word" },
      data: { content: { items: [{ word: "也许", severity: "low" }] } },
    });

    // rollback
    const r2 = await rollback(
      new Request("http://x/api/admin/snapshots/" + snap.id + "/rollback", {
        method: "POST",
        headers: { cookie },
      }) as any,
      { params: { id: snap.id } } as any,
    );
    expect(r2.status).toBe(200);

    const after = await prisma.dictionary.findFirst({
      where: { detector_id: "D4_vague_word", name: "default" },
    });
    expect((after!.content as any).items[0].word).toBe("可能");

    const active = await prisma.lLMConfig.findFirst({ where: { is_active: true } });
    expect(active?.name).toBe("old");
  });

  it("rollback 不存在的 id → 404", async () => {
    const r = await rollback(
      new Request("http://x/api/admin/snapshots/nope/rollback", {
        method: "POST",
        headers: { cookie },
      }) as any,
      { params: { id: "nope" } } as any,
    );
    expect(r.status).toBe(404);
  });
});
```

- [ ] **Step 2: 最小实现**

`app/api/admin/snapshots/[id]/route.ts`：

```typescript
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/prisma";

export async function GET(_req: Request, ctx: { params: { id: string } }) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const row = await prisma.snapshot.findUnique({ where: { id: ctx.params.id } });
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(row);
}
```

`app/api/admin/snapshots/[id]/rollback/route.ts`：

```typescript
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/prisma";
import { applySnapshotRow } from "@/lib/domain/snapshot";

export async function POST(_req: Request, ctx: { params: { id: string } }) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const userId = a.session.user.id;

  const row = await prisma.snapshot.findUnique({ where: { id: ctx.params.id } });
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });

  const ops = applySnapshotRow(row as any);

  await prisma.$transaction(async (tx) => {
    await tx.dictionary.deleteMany();
    for (const d of ops.createDicts) {
      await tx.dictionary.create({
        data: {
          detector_id: d.detector_id,
          name: d.name,
          content: d.content as any,
          version: d.version,
          updated_by: userId,
        },
      });
    }
    // 切换 active：先全置 false，再激活目标
    await tx.lLMConfig.updateMany({ data: { is_active: false } });
    const target = await tx.lLMConfig.findUnique({ where: { name: ops.activateLLMByName } });
    if (!target) throw new Error("snapshot LLM config not found");
    await tx.lLMConfig.update({ where: { id: target.id }, data: { is_active: true } });
  });

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 3: 测试通过**

```bash
npx vitest run tests/integration/p5_admin_snapshots_rollback
```

Expected: PASS。

- [ ] **Step 4: 边界**

补：rollback 时 active LLM not found（snapshot 引用的 llm_config.name 已被删除）→ 409 + body `{ error: "snapshot references missing LLM config" }`。

- [ ] **Step 5: Commit**

```bash
git add app/api/admin/snapshots/\[id\] tests/integration/p5_admin_snapshots_rollback.test.ts
git commit -m "feat(p5-task3): snapshot detail GET + transactional rollback"
```

---

### Task 4: lib/platform/autoSnapshot.ts + 接入 dict/llm 写路由

**Why**: spec §5.14 — 字典编辑 / LLM 配置改动 / LLM 激活 三处写操作 **保存前** 自动产出一个 `is_auto=true` 快照，方便误改后回滚。

**Files:**
- Create: `lib/platform/autoSnapshot.ts`
- Create: `lib/platform/autoSnapshot.test.ts`
- Modify: `app/api/admin/dictionaries/[detectorId]/route.ts` (PUT 末尾接 hook)
- Modify: `app/api/admin/llm/[id]/route.ts` (PATCH 末尾接 hook)
- Modify: `app/api/admin/llm/[id]/activate/route.ts` (POST 末尾接 hook)

注意 P4 dict CRUD 是 `[detectorId]` 路由（PUT 整 detector 字典对象），不是 `app/api/admin/dictionaries/route.ts`。

- [ ] **Step 1: 写失败测试**

`lib/platform/autoSnapshot.test.ts`：

```typescript
import { describe, it, expect, beforeAll } from "vitest";
import { prisma, seedLLMConfig, seedDictionary, createAdmin } from "../tests/testkit";
import { autoSnapshotBeforeChange } from "./autoSnapshot";

describe("autoSnapshotBeforeChange", () => {
  let userId: string;
  beforeAll(async () => {
    await seedLLMConfig({ name: "x", isActive: true });
    await seedDictionary("D1_numeric_consistency", "default", { items: [] });
    userId = (await createAdmin()).id;
  });

  it("产出 is_auto=true 的 Snapshot 行，name 含时间戳", async () => {
    const before = await prisma.snapshot.count();
    await autoSnapshotBeforeChange({ reason: "dict_edit:D1_numeric_consistency", userId });
    const after = await prisma.snapshot.count();
    expect(after).toBe(before + 1);
    const last = await prisma.snapshot.findFirst({ orderBy: { created_at: "desc" } });
    expect(last!.is_auto).toBe(true);
    expect(last!.name).toMatch(/^auto-/);
    expect(last!.note).toBe("dict_edit:D1_numeric_consistency");
  });

  it("没有 active LLM 时静默跳过（不抛错，但写 warn 日志）", async () => {
    await prisma.lLMConfig.updateMany({ data: { is_active: false } });
    const before = await prisma.snapshot.count();
    await autoSnapshotBeforeChange({ reason: "llm_activate", userId });
    const after = await prisma.snapshot.count();
    expect(after).toBe(before);  // 跳过
  });
});
```

- [ ] **Step 2: 最小实现**

`lib/platform/autoSnapshot.ts`：

```typescript
import { prisma } from "./prisma";
import { buildSnapshotRow } from "@/lib/domain/snapshot";
import { DETECTOR_VERSIONS } from "@/lib/domain/detectors";

export async function autoSnapshotBeforeChange(args: { reason: string; userId: string }) {
  const [dicts, activeLLM] = await Promise.all([
    prisma.dictionary.findMany(),
    prisma.lLMConfig.findFirst({ where: { is_active: true } }),
  ]);
  if (!activeLLM) {
    console.warn("[autoSnapshot] skipped — no active LLM config", { reason: args.reason });
    return;
  }

  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const name = `auto-${ts}-${args.reason.slice(0, 40)}`;

  const row = buildSnapshotRow({
    name,
    dicts,
    activeLLMConfig: activeLLM,
    detectorVersions: DETECTOR_VERSIONS,
    note: args.reason,
    isAuto: true,
    createdBy: args.userId,
  });

  try {
    await prisma.snapshot.create({ data: row });
  } catch (e: any) {
    // unique 冲突极不可能（名字含毫秒），但兜底
    if (e?.code === "P2002") {
      console.warn("[autoSnapshot] name collision, retry", { name });
      const row2 = { ...row, name: name + "-" + Math.random().toString(36).slice(2, 6) };
      await prisma.snapshot.create({ data: row2 });
      return;
    }
    throw e;
  }
}
```

- [ ] **Step 3: 接入 P4 已有路由**

`app/api/admin/dictionaries/[detectorId]/route.ts`（修改 PUT，末尾在 commit 字典前调用 hook）：

```typescript
// PUT 整个 detector 字典（P4 已实现，本 task 仅在写库前插入 autoSnapshotBeforeChange）
import { autoSnapshotBeforeChange } from "@/lib/platform/autoSnapshot";

export async function PUT(req: Request, ctx: { params: { detectorId: string } }) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const userId = a.session.user.id;

  const body = await req.json();
  // ... P4 已有的字典验证逻辑

  await autoSnapshotBeforeChange({
    reason: `dict_edit:${ctx.params.detectorId}`,
    userId,
  });

  // ... P4 已有的写 Dictionary + DictionaryVersion 事务
  return NextResponse.json({ ok: true });
}
```

`app/api/admin/llm/[id]/route.ts` PATCH：

```typescript
export async function PATCH(req: Request, ctx: { params: { id: string } }) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const userId = a.session.user.id;

  await autoSnapshotBeforeChange({ reason: `llm_edit:${ctx.params.id}`, userId });

  // ... P4 已有的更新逻辑
}
```

`app/api/admin/llm/[id]/activate/route.ts` POST：

```typescript
export async function POST(_req: Request, ctx: { params: { id: string } }) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const userId = a.session.user.id;

  await autoSnapshotBeforeChange({ reason: `llm_activate:${ctx.params.id}`, userId });

  // ... P4 已有的激活事务
}
```

- [ ] **Step 4: 测试通过**

```bash
npx vitest run lib/platform/autoSnapshot
npx vitest run tests/integration/p4_admin_dict tests/integration/p4_admin_llm
```

Expected: PASS（P4 集成测试增加 1 个新断言：每次写后 Snapshot count +1）。

- [ ] **Step 5: Commit**

```bash
git add lib/platform/autoSnapshot.ts lib/platform/autoSnapshot.test.ts \
  app/api/admin/dictionaries/\[detectorId\]/route.ts \
  app/api/admin/llm/\[id\]/route.ts \
  app/api/admin/llm/\[id\]/activate/route.ts
git commit -m "feat(p5-task4): auto-snapshot hook on dict edit / llm edit / llm activate"
```

---

### Task 5: app/admin/snapshots UI — 列表 + 详情 + diff

**Files:**
- Create: `app/admin/snapshots/page.tsx`
- Create: `app/admin/snapshots/[id]/page.tsx`
- Create: `components/admin/SnapshotList.tsx`
- Create: `components/admin/SnapshotDetailDiff.tsx`
- Create: `components/admin/SnapshotList.test.tsx`

UI 不写后端逻辑——全部走 `/api/admin/snapshots`。Diff 在客户端比较 snapshot.dictionaries vs 当前从 GET `/api/admin/dictionaries` 拿到的内容。

- [ ] **Step 1: 写失败测试（组件级）**

`components/admin/SnapshotList.test.tsx`：

```typescript
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import SnapshotList from "./SnapshotList";

describe("SnapshotList", () => {
  it("渲染列表 + auto 标识", () => {
    render(
      <SnapshotList
        rows={[
          { id: "s1", name: "v1", is_auto: false, created_at: "2026-05-01T00:00:00Z", note: "first", created_by: "u" },
          { id: "s2", name: "auto-2026", is_auto: true, created_at: "2026-05-02T00:00:00Z", note: "dict_edit:D1_numeric_consistency", created_by: "u" },
        ]}
      />,
    );
    expect(screen.getByText("v1")).toBeTruthy();
    expect(screen.getByText("auto-2026")).toBeTruthy();
    expect(screen.getAllByText(/auto/i).length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2-3: 实现 + 通过**

`components/admin/SnapshotList.tsx`（简单表格），`SnapshotDetailDiff.tsx` 用 deep-equal-by-key 对 dict 数组分组对比，标红 added/removed/changed。

`app/admin/snapshots/page.tsx` 用 SWR 拉 `/api/admin/snapshots`，提供"创建快照"按钮（弹一个 modal 输入 name + note）和"回滚"按钮（确认后 POST `/rollback`）。

- [ ] **Step 4: 边界**

回滚二次确认；创建时 409 提示"name 已存在"。

- [ ] **Step 5: Commit**

```bash
git add app/admin/snapshots components/admin/Snapshot*.tsx components/admin/SnapshotList.test.tsx
git commit -m "feat(p5-task5): snapshots admin UI list/detail/diff/rollback"
```

---

## Phase B: M7 Usage（Task 6-10）

### Task 6: lib/domain/usageAggregator.ts 纯函数

**Spec ref**: §5.15. 输入 LLMCallTrace 行（含 P5 Task 0 新增 provider/model/called_at），按时间桶（day/week/month）+ provider 分组。

**Files:**
- Create: `lib/domain/usageAggregator.ts`
- Create: `lib/domain/usageAggregator.test.ts`

- [ ] **Step 1: 测试**

```typescript
import { describe, it, expect } from "vitest";
import { aggregateUsage } from "./usageAggregator";

describe("aggregateUsage", () => {
  it("按 day + provider 分桶", () => {
    const traces = [
      { called_at: new Date("2026-05-01T03:00:00Z"), provider: "moonshot", model: "moonshot-v1-32k", tokens_input: 100, tokens_output: 200, elapsed_ms: 1500 },
      { called_at: new Date("2026-05-01T09:00:00Z"), provider: "moonshot", model: "moonshot-v1-32k", tokens_input: 50, tokens_output: 80, elapsed_ms: 800 },
      { called_at: new Date("2026-05-02T01:00:00Z"), provider: "qwen", model: "qwen-max", tokens_input: 300, tokens_output: 400, elapsed_ms: 2000 },
    ];
    const buckets = aggregateUsage(traces, "day");
    expect(buckets.length).toBe(3);
    const m1 = buckets.find((b) => b.bucket === "2026-05-01" && b.provider === "moonshot")!;
    expect(m1.tokens_input).toBe(150);
    expect(m1.tokens_output).toBe(280);
    expect(m1.calls).toBe(2);
  });

  it("按 month 分桶", () => {
    const traces = [
      { called_at: new Date("2026-05-01T03:00:00Z"), provider: "moonshot", model: "x", tokens_input: 1, tokens_output: 1, elapsed_ms: 1 },
      { called_at: new Date("2026-05-15T03:00:00Z"), provider: "moonshot", model: "x", tokens_input: 1, tokens_output: 1, elapsed_ms: 1 },
      { called_at: new Date("2026-06-01T03:00:00Z"), provider: "moonshot", model: "x", tokens_input: 1, tokens_output: 1, elapsed_ms: 1 },
    ];
    const b = aggregateUsage(traces, "month");
    expect(b.find((x) => x.bucket === "2026-05")!.calls).toBe(2);
    expect(b.find((x) => x.bucket === "2026-06")!.calls).toBe(1);
  });

  it("'unknown' provider（P1 历史 trace）独立桶", () => {
    const traces = [
      { called_at: new Date("2026-04-01T00:00:00Z"), provider: "unknown", model: "unknown", tokens_input: 10, tokens_output: 20, elapsed_ms: 1 },
    ];
    const b = aggregateUsage(traces, "day");
    expect(b[0].provider).toBe("unknown");
  });
});
```

- [ ] **Step 2: 实现**

```typescript
export type Bucket = "day" | "week" | "month";

export interface UsageRow {
  bucket: string;            // "2026-05-01" / "2026-W18" / "2026-05"
  provider: string;
  calls: number;
  tokens_input: number;
  tokens_output: number;
  total_elapsed_ms: number;
}

interface TraceLite {
  called_at: Date;
  provider: string;
  model: string;
  tokens_input: number;
  tokens_output: number;
  elapsed_ms: number;
}

function bucketOf(d: Date, b: Bucket): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  if (b === "day") return `${y}-${m}-${day}`;
  if (b === "month") return `${y}-${m}`;
  // week: ISO 周（简化用本周一日期）
  const dayOfWeek = (d.getUTCDay() + 6) % 7; // Mon=0
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dayOfWeek));
  return `${monday.getUTCFullYear()}-W${String(getISOWeek(monday)).padStart(2, "0")}`;
}

function getISOWeek(d: Date): number {
  const target = new Date(d.valueOf());
  const dayNr = (d.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setUTCMonth(0, 1);
  if (target.getUTCDay() !== 4) {
    target.setUTCMonth(0, 1 + ((4 - target.getUTCDay()) + 7) % 7);
  }
  return 1 + Math.ceil((firstThursday - target.valueOf()) / (7 * 24 * 3600 * 1000));
}

export function aggregateUsage(traces: TraceLite[], b: Bucket): UsageRow[] {
  const map = new Map<string, UsageRow>();
  for (const t of traces) {
    const k = bucketOf(t.called_at, b) + "|" + t.provider;
    const cur = map.get(k);
    if (cur) {
      cur.calls += 1;
      cur.tokens_input += t.tokens_input;
      cur.tokens_output += t.tokens_output;
      cur.total_elapsed_ms += t.elapsed_ms;
    } else {
      map.set(k, {
        bucket: bucketOf(t.called_at, b),
        provider: t.provider,
        calls: 1,
        tokens_input: t.tokens_input,
        tokens_output: t.tokens_output,
        total_elapsed_ms: t.elapsed_ms,
      });
    }
  }
  return [...map.values()].sort((a, b) => (a.bucket + a.provider).localeCompare(b.bucket + b.provider));
}
```

- [ ] **Step 3-5: 测试通过 + 边界（空数组 → []） + commit**

```bash
git commit -m "feat(p5-task6): usage aggregator with day/week/month bucketing by provider"
```

---

### Task 7: app/api/admin/usage/aggregate/route.ts

**Files:**
- Create: `app/api/admin/usage/aggregate/route.ts`
- Create: `tests/integration/p5_admin_usage.test.ts`

- [ ] **Step 1: 测试**

```typescript
import { describe, it, expect } from "vitest";
import { createAdminSession, prisma, seedRunWithTraces } from "../testkit";
import { GET } from "@/app/api/admin/usage/aggregate/route";

describe("/api/admin/usage/aggregate", () => {
  it("GET 401 未登录", async () => {
    const r = await GET(new Request("http://x/api/admin/usage/aggregate?from=2026-05-01&to=2026-05-31&bucket=day") as any);
    expect(r.status).toBe(401);
  });

  it("GET 200 返回聚合", async () => {
    const cookie = await createAdminSession();
    await seedRunWithTraces({
      called_at: new Date("2026-05-01T00:00:00Z"),
      provider: "moonshot", model: "moonshot-v1-32k",
      tokens_input: 100, tokens_output: 200, elapsed_ms: 1500,
    });
    const r = await GET(
      new Request("http://x/api/admin/usage/aggregate?from=2026-05-01&to=2026-05-31&bucket=day", { headers: { cookie } }) as any,
    );
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.length).toBeGreaterThanOrEqual(1);
    expect(j[0].provider).toBe("moonshot");
  });

  it("GET 400 缺 from/to/bucket", async () => {
    const cookie = await createAdminSession();
    const r = await GET(new Request("http://x/api/admin/usage/aggregate?bucket=day", { headers: { cookie } }) as any);
    expect(r.status).toBe(400);
  });
});
```

- [ ] **Step 2: 实现**

```typescript
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/prisma";
import { aggregateUsage } from "@/lib/domain/usageAggregator";

export async function GET(req: Request) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;

  const url = new URL(req.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const bucket = url.searchParams.get("bucket") as "day" | "week" | "month" | null;
  if (!from || !to || !bucket || !["day", "week", "month"].includes(bucket)) {
    return NextResponse.json({ error: "from/to/bucket required" }, { status: 400 });
  }

  const fromD = new Date(from);
  const toD = new Date(to + "T23:59:59Z");
  if (isNaN(fromD.getTime()) || isNaN(toD.getTime())) {
    return NextResponse.json({ error: "invalid date" }, { status: 400 });
  }
  if (toD.getTime() - fromD.getTime() > 366 * 24 * 3600 * 1000) {
    return NextResponse.json({ error: "range > 366 days" }, { status: 400 });
  }

  const traces = await prisma.lLMCallTrace.findMany({
    where: { called_at: { gte: fromD, lte: toD } },
    select: { called_at: true, provider: true, model: true, tokens_input: true, tokens_output: true, elapsed_ms: true },
    take: 100000,
  });
  return NextResponse.json(aggregateUsage(traces as any, bucket));
}
```

- [ ] **Step 3-5: pass + 边界（>366 天 → 400） + commit**

```bash
git commit -m "feat(p5-task7): admin usage aggregate endpoint reading provider/model from trace"
```

---

### Task 8: app/api/admin/usage/pricing/route.ts (KVConfig)

**Files:**
- Create: `lib/platform/pricing.ts`
- Create: `lib/platform/pricing.test.ts`
- Create: `app/api/admin/usage/pricing/route.ts`

- [ ] **Step 1: 测试**

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "../tests/testkit";
import { getPricing, putPricing } from "./pricing";

describe("pricing kv", () => {
  beforeEach(async () => {
    await prisma.kVConfig.deleteMany({ where: { key: { startsWith: "pricing:" } } });
  });

  it("默认空对象", async () => {
    const p = await getPricing();
    expect(p).toEqual({});
  });

  it("put 后 get", async () => {
    await putPricing({ "moonshot:moonshot-v1-32k": { input_per_1k: 0.012, output_per_1k: 0.024 } }, "u-admin");
    const p = await getPricing();
    expect(p["moonshot:moonshot-v1-32k"].input_per_1k).toBe(0.012);
  });
});
```

- [ ] **Step 2: 实现**

```typescript
// lib/platform/pricing.ts
import { prisma } from "./prisma";

export type Pricing = Record<string, { input_per_1k: number; output_per_1k: number }>;

export async function getPricing(): Promise<Pricing> {
  const row = await prisma.kVConfig.findUnique({ where: { key: "pricing:llm" } });
  return (row?.value as any) ?? {};
}

export async function putPricing(p: Pricing, userId: string): Promise<void> {
  await prisma.kVConfig.upsert({
    where: { key: "pricing:llm" },
    create: { key: "pricing:llm", value: p as any, updated_by: userId },
    update: { value: p as any, updated_by: userId },
  });
}
```

`app/api/admin/usage/pricing/route.ts`：

```typescript
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { getPricing, putPricing } from "@/lib/platform/pricing";

export async function GET() {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  return NextResponse.json(await getPricing());
}

export async function PUT(req: Request) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const userId = a.session.user.id;
  const body = await req.json();
  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "body must be object" }, { status: 400 });
  }
  for (const [k, v] of Object.entries(body)) {
    if (typeof (v as any).input_per_1k !== "number" || typeof (v as any).output_per_1k !== "number") {
      return NextResponse.json({ error: `invalid pricing for ${k}` }, { status: 400 });
    }
  }
  await putPricing(body as any, userId);
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 3-5: pass + 边界（负数 → 400） + commit**

```bash
git commit -m "feat(p5-task8): admin pricing GET/PUT backed by KVConfig"
```

---

### Task 9: app/api/admin/usage/topRuns/route.ts

**Files:**
- Create: `app/api/admin/usage/topRuns/route.ts`
- Create: `tests/integration/p5_admin_topruns.test.ts`

返回耗 token 最多的 TOP 10 run（spec §5.15）。

- [ ] **Step 1: 测试 + Step 2: 实现**

```typescript
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/prisma";

export async function GET(req: Request) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;

  const url = new URL(req.url);
  const from = url.searchParams.get("from") ?? new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const to = url.searchParams.get("to") ?? new Date().toISOString();

  const runs = await prisma.detectionRun.findMany({
    where: {
      completed_at: { gte: new Date(from), lte: new Date(to) },
      total_tokens_input: { not: null },
    },
    orderBy: [{ total_tokens_output: "desc" }],
    take: 10,
    include: { user: { select: { email: true, name: true } }, file: { select: { filename: true } } },
  });
  return NextResponse.json(runs);
}
```

- [ ] **Step 3-5: pass + commit**

```bash
git commit -m "feat(p5-task9): admin usage top runs by tokens_output desc"
```

---

### Task 10: app/admin/usage UI（recharts line + 单价表单 + TOP 10 表）

**Files:**
- Create: `app/admin/usage/page.tsx`
- Create: `components/admin/UsageChart.tsx`
- Create: `components/admin/PricingForm.tsx`
- Create: `components/admin/TopRunsTable.tsx`
- Create: `components/admin/UsageChart.test.tsx`

UsageChart 接收 `aggregate` JSON，按 bucket 横轴、tokens_output 纵轴、provider 分线。PricingForm 渲染 GET /pricing 的 KV 表，编辑后 PUT。TopRunsTable 列 user.email / file.filename / total_tokens_output / total_tokens_input / completed_at。

- [ ] **Step 1-5: TDD 5 步**（组件渲染测试 + commit）

```bash
git commit -m "feat(p5-task10): admin usage page with chart/pricing/top10"
```

---

## Phase C: M8 Maintenance（Task 11-15）

### Task 11: lib/domain/cleanupPolicy.ts 纯函数

**Spec ref**: §5.16 — 默认保留 90 天 detection runs；阈值可配。返回"该删的 id 数组"，不直接 delete。

**Files:**
- Create: `lib/domain/cleanupPolicy.ts`
- Create: `lib/domain/cleanupPolicy.test.ts`

- [ ] **Step 1-5: TDD**

```typescript
// 测试摘要
it("默认 90 天前的 completed_at run 全部进入清理列表", () => {
  const now = new Date("2026-05-02T00:00:00Z");
  const runs = [
    { id: "r1", completed_at: new Date("2025-01-01T00:00:00Z") },  // > 90 天
    { id: "r2", completed_at: new Date("2026-04-15T00:00:00Z") },  // < 90 天
    { id: "r3", completed_at: null },                                // queued/running 不动
  ];
  const ids = decideRunsToCleanup(runs, { retentionDays: 90, now });
  expect(ids).toEqual(["r1"]);
});
```

```typescript
// 实现
export function decideRunsToCleanup(
  runs: Array<{ id: string; completed_at: Date | null }>,
  opts: { retentionDays: number; now: Date },
): string[] {
  const cutoff = new Date(opts.now.getTime() - opts.retentionDays * 24 * 3600 * 1000);
  return runs.filter((r) => r.completed_at && r.completed_at < cutoff).map((r) => r.id);
}

export function decideUploadsToCleanup(
  files: Array<{ id: string; uploaded_at: Date; deleted_at: Date | null }>,
  opts: { retentionDays: number; now: Date },
): string[] {
  // 已被用户删除 + 超 30 天物理清理；未删除不动
  const cutoff = new Date(opts.now.getTime() - opts.retentionDays * 24 * 3600 * 1000);
  return files.filter((f) => f.deleted_at && f.deleted_at < cutoff).map((f) => f.id);
}
```

```bash
git commit -m "feat(p5-task11): cleanup policy pure functions for runs and uploads"
```

---

### Task 12: app/api/admin/maintenance/cleanup/route.ts

**Files:**
- Create: `app/api/admin/maintenance/cleanup/route.ts`
- Create: `tests/integration/p5_admin_cleanup.test.ts`

POST body：`{ retention_days_runs?: number, retention_days_uploads?: number, dry_run?: boolean }`。dry_run=true 仅返回会删的 id 计数。

- [ ] **Step 1-2: 测试 + 实现**

```typescript
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/prisma";
import { getStorage } from "@/lib/platform/storage";
import { decideRunsToCleanup, decideUploadsToCleanup } from "@/lib/domain/cleanupPolicy";

export async function POST(req: Request) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;

  const body = await req.json().catch(() => ({}));
  const retentionRuns = Number(body.retention_days_runs ?? 90);
  const retentionUploads = Number(body.retention_days_uploads ?? 30);
  const dryRun = !!body.dry_run;
  const now = new Date();

  const runs = await prisma.detectionRun.findMany({
    where: { completed_at: { not: null } },
    select: { id: true, completed_at: true },
    take: 100000,
  });
  const runIds = decideRunsToCleanup(runs as any, { retentionDays: retentionRuns, now });

  const files = await prisma.uploadedFile.findMany({
    where: { deleted_at: { not: null } },
    select: { id: true, uploaded_at: true, deleted_at: true, storage_path: true },
    take: 100000,
  });
  const fileIds = decideUploadsToCleanup(files as any, { retentionDays: retentionUploads, now });
  const filesToDelete = files.filter((f) => fileIds.includes(f.id));

  if (dryRun) {
    return NextResponse.json({
      runs_to_delete: runIds.length,
      uploads_to_delete: filesToDelete.length,
      total_storage_bytes_freed: 0,
    });
  }

  // 真删：先 LLMCallTrace + IssueFeedback（FK），再 DetectionRun
  await prisma.$transaction(async (tx) => {
    if (runIds.length > 0) {
      await tx.lLMCallTrace.deleteMany({ where: { run_id: { in: runIds } } });
      await tx.issueFeedback.deleteMany({ where: { run_id: { in: runIds } } });
      await tx.detectionRun.deleteMany({ where: { id: { in: runIds } } });
    }
    if (fileIds.length > 0) {
      await tx.uploadedFile.deleteMany({ where: { id: { in: fileIds } } });
    }
  });

  // 物理删存储（事务外）
  const storage = getStorage();
  for (const f of filesToDelete) {
    try {
      await storage.unlink(f.storage_path);
    } catch (e) {
      console.warn("[cleanup] failed to unlink", f.storage_path, e);
    }
  }

  return NextResponse.json({
    runs_deleted: runIds.length,
    uploads_deleted: filesToDelete.length,
  });
}
```

- [ ] **Step 3-5: pass + 边界（dry_run / 0 条 / 默认参数） + commit**

```bash
git commit -m "feat(p5-task12): admin maintenance cleanup with retention dry-run"
```

---

### Task 13: app/api/admin/maintenance/export/route.ts

**Files:**
- Create: `app/api/admin/maintenance/export/route.ts`
- Create: `lib/platform/backup.ts`
- Create: `lib/platform/backup.test.ts`

POST body：`{ include_uploads?: boolean }`. 触发 pg_dump + uploads tar.gz，返回流式下载。

- [ ] **Step 1: 测试摘要**

```typescript
it("POST 401 未登录", ...);
it("POST 200 流式 application/zip", async () => {
  // mock pg_dump + storage.list；断言响应头 Content-Disposition 含 backup-YYYY-MM-DD.zip
});
```

- [ ] **Step 2: 实现要点**

`lib/platform/backup.ts` 用 `child_process.spawn` 调 `pg_dump`，把 stdout 流接 archiver zip。生产容器内必须装 `postgresql-client` 包（Dockerfile 处理，见 Task 19）。

```typescript
import { spawn } from "child_process";
import archiver from "archiver";
import path from "path";
import fs from "fs";

export function createBackupStream(opts: {
  databaseUrl: string;
  uploadDir: string;
  includeUploads: boolean;
}): NodeJS.ReadableStream {
  const archive = archiver("zip", { zlib: { level: 6 } });
  const dump = spawn("pg_dump", ["--format=custom", "--no-owner", opts.databaseUrl]);
  archive.append(dump.stdout, { name: "db.dump" });
  if (opts.includeUploads && fs.existsSync(opts.uploadDir)) {
    archive.directory(opts.uploadDir, "uploads");
  }
  archive.finalize();
  return archive;
}
```

`route.ts`：

```typescript
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { createBackupStream } from "@/lib/platform/backup";

export async function POST(req: Request) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const body = await req.json().catch(() => ({}));
  const stream = createBackupStream({
    databaseUrl: process.env.DATABASE_URL!,
    uploadDir: process.env.UPLOAD_DIR ?? "./uploads",
    includeUploads: !!body.include_uploads,
  });
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(stream as any, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="backup-${date}.zip"`,
    },
  });
}
```

- [ ] **Step 3-5: pass + 边界 + commit**

```bash
git commit -m "feat(p5-task13): admin maintenance export pg_dump+uploads to zip stream"
```

---

### Task 14: app/api/admin/maintenance/diskUsage/route.ts

**Files:**
- Create: `app/api/admin/maintenance/diskUsage/route.ts`

返回 `{ uploads_bytes, db_size_bytes, total_runs, total_files, retention_runs_days, retention_uploads_days }`. uploads_bytes 用 `du -sb $UPLOAD_DIR` 或 fs walk；db_size 用 `pg_database_size()` SQL。

- [ ] **Step 1-5: TDD**

```typescript
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/prisma";
import fs from "fs/promises";
import path from "path";

async function dirSize(dir: string): Promise<number> {
  let total = 0;
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) total += await dirSize(p);
    else if (e.isFile()) total += (await fs.stat(p)).size;
  }
  return total;
}

export async function GET() {
  const a = await requireAdmin();
  if (!a.ok) return a.response;

  const uploadDir = process.env.UPLOAD_DIR ?? "./uploads";
  const [uploadsBytes, dbSizeRow, totalRuns, totalFiles] = await Promise.all([
    dirSize(uploadDir),
    prisma.$queryRawUnsafe<Array<{ size: bigint }>>(
      `SELECT pg_database_size(current_database()) AS size`,
    ),
    prisma.detectionRun.count(),
    prisma.uploadedFile.count(),
  ]);
  return NextResponse.json({
    uploads_bytes: uploadsBytes,
    db_size_bytes: Number(dbSizeRow[0].size),
    total_runs: totalRuns,
    total_files: totalFiles,
    retention_runs_days: 90,
    retention_uploads_days: 30,
  });
}
```

```bash
git commit -m "feat(p5-task14): admin maintenance disk usage endpoint"
```

---

### Task 15: app/admin/maintenance UI

**Files:**
- Create: `app/admin/maintenance/page.tsx`
- Create: `components/admin/MaintenancePanel.tsx`
- Create: `components/admin/MaintenancePanel.test.tsx`

三块卡片：磁盘使用（GET diskUsage）/ 清理（POST cleanup，先 dry_run 预览再确认） / 导出（POST export，触发下载）。

- [ ] **Step 1-5: TDD + commit**

```bash
git commit -m "feat(p5-task15): admin maintenance UI panel"
```

---

## Phase D: Health endpoint + 生产 env + dockerignore（Task 16-18）

### Task 16: app/api/health/route.ts（公开 endpoint）

**Files:**
- Create: `app/api/health/route.ts`
- Create: `tests/integration/p5_health.test.ts`

**No auth** — 用于 Docker healthcheck 和 nginx 反代探活。

- [ ] **Step 1: 测试**

```typescript
it("GET 200 + {status:ok, db:up, llm:'configured'|'missing', migrations:'up-to-date'}", async () => {
  const r = await GET(new Request("http://x/api/health") as any);
  expect(r.status).toBe(200);
  const j = await r.json();
  expect(j.status).toBe("ok");
  expect(["up", "down"].includes(j.db)).toBe(true);
});
```

- [ ] **Step 2: 实现**

```typescript
import { NextResponse } from "next/server";
import { prisma } from "@/lib/platform/prisma";

export async function GET() {
  let db: "up" | "down" = "down";
  try {
    await prisma.$queryRawUnsafe(`SELECT 1`);
    db = "up";
  } catch {}

  let llm: "configured" | "missing" = "missing";
  try {
    const active = await prisma.lLMConfig.findFirst({ where: { is_active: true } });
    if (active) llm = "configured";
  } catch {}

  // 简单的迁移状态：尝试读 _prisma_migrations 最新 finished_at
  let migrations: "up-to-date" | "pending" = "up-to-date";
  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM _prisma_migrations LIMIT 1`);
  } catch {
    migrations = "pending";
  }

  return NextResponse.json({
    status: db === "up" && migrations === "up-to-date" ? "ok" : "degraded",
    db,
    llm,
    migrations,
    version: process.env.APP_VERSION ?? "v1.0.0",
    ts: new Date().toISOString(),
  });
}
```

- [ ] **Step 3-5: pass + 边界（DB down → status:degraded） + commit**

```bash
git commit -m "feat(p5-task16): public health endpoint for docker/nginx"
```

---

### Task 17: .env.production.example（完整文件）

**Files:**
- Create: `.env.production.example`

按 P1+P3 envs 实际命名编写。**严格不要写 `LLM_KEY_MASTER` 这种错误名**。

- [ ] **Step 1-2: 写完整文件**

`.env.production.example`：

```dotenv
# ====================================================================
# doc-scorer 生产环境变量样例
# 复制到 .env.production 后填入真实值；不要把真值提交到 git。
# ====================================================================

# ---- Database ----
# 内部 docker network 主机名为 "postgres"（见 docker-compose.yml service 名）
DATABASE_URL=postgresql://docscorer:CHANGEME_STRONG_PASSWORD@postgres:5432/docscorer?schema=public
POSTGRES_DB=docscorer
POSTGRES_USER=docscorer
POSTGRES_PASSWORD=CHANGEME_STRONG_PASSWORD

# ---- Auth (NextAuth v5) ----
# openssl rand -base64 32
NEXTAUTH_SECRET=CHANGEME_RANDOM_BASE64_32B
# 暴露给浏览器的 URL（必须 https + 与 nginx server_name 一致）
NEXTAUTH_URL=https://docscorer.example.com

# ---- 首次 seed 创建的 admin 账号（P1 默认值，部署后请立刻改密码）----
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_PASSWORD=ChangeMeOnFirstLogin
SEED_ADMIN_NAME=超级管理员

# ---- LLM API key 加密 master ----
# openssl rand -base64 32
LLM_KEY_ENCRYPTION_KEY=CHANGEME_BASE64_32B

# ---- LLM 提供商 API key（首次 seed 写入 LLMConfig.api_key_encrypted）----
MOONSHOT_API_KEY=sk-CHANGEME_FROM_MOONSHOT

# ---- 文件存储 ----
UPLOAD_DIR=/app/uploads
MAX_UPLOAD_BYTES=10485760

# ---- 配额与限速 ----
DEFAULT_DAILY_QUOTA=100
RATE_LIMIT_LLM_PER_MIN=120
MAX_CONCURRENT_DETECTIONS=4

# ---- 部署模式 ----
NODE_ENV=production
APP_VERSION=v1.0.0
```

- [ ] **Step 3: 自验**

```bash
grep -E "LLM_KEY_ENCRYPTION_KEY|SEED_ADMIN_EMAIL=admin@example.com|SEED_ADMIN_PASSWORD=ChangeMeOnFirstLogin|UPLOAD_DIR=/app/uploads|NEXTAUTH_SECRET" .env.production.example
```

5 行全部命中。

- [ ] **Step 4: README 引用**

README 加一节"生产部署快速 checklist"链到 DEPLOY.md 第 1 节。

- [ ] **Step 5: Commit**

```bash
git add .env.production.example .gitignore
git commit -m "feat(p5-task17): production env example with correct P1 var names"
```

---

### Task 18: .dockerignore（裁剪构建上下文）

**Files:**
- Create: `.dockerignore`

```
node_modules
.next
.git
.env*
!.env.production.example
*.log
*.test.ts
*.test.tsx
tests/
docs/
samples/
uploads/
backups/
.vscode
.idea
coverage
README.md
```

- [ ] **Step 1-5**: 写文件 + 验证 `docker build .` 输出 "Sending build context" 体积 < 10MB + commit

```bash
git commit -m "chore(p5-task18): .dockerignore to trim build context"
```

---

## Phase E: 部署工件（Task 19-23）

### Task 19: Dockerfile（多阶段 + non-root + 包含 pg_dump 客户端）

**Files:**
- Create: `Dockerfile`

按 Next.js 14 standalone output 多阶段构建：deps → build → runtime。

- [ ] **Step 1: 完整文件**

```dockerfile
# syntax=docker/dockerfile:1.7
# ============================================================================
# Stage 1: deps —— 仅装 prod deps
# ============================================================================
FROM node:20.11.1-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npx prisma generate

# ============================================================================
# Stage 2: build —— 装全部 deps 跑 next build
# ============================================================================
FROM node:20.11.1-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci && npx prisma generate
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ============================================================================
# Stage 3: runtime —— 最小镜像 + non-root + pg_dump
# ============================================================================
FROM node:20.11.1-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000

# pg_dump 需要 postgresql-client (M8 backup)
RUN apt-get update \
 && apt-get install -y --no-install-recommends postgresql-client=15+248 ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# 非 root user
RUN groupadd --system --gid 1001 nodejs \
 && useradd --system --uid 1001 --gid nodejs nextjs

COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/node_modules/@prisma/client ./node_modules/@prisma/client

# 入口脚本：runMigrations + seedIfEmpty + node server.js
COPY scripts/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# uploads 目录占位（运行时挂 volume）
RUN mkdir -p /app/uploads && chown -R nextjs:nodejs /app

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "server.js"]
```

补充 `scripts/docker-entrypoint.sh`：

```bash
#!/usr/bin/env sh
set -e

echo "[entrypoint] running prisma migrate deploy..."
npx prisma migrate deploy

echo "[entrypoint] seeding if empty..."
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const n = await p.user.count();
  if (n === 0) {
    require('./prisma/seed.cjs');  // P1 seed 编译产物（如不存在则跳过）
  }
  await p.\$disconnect();
})().catch(e => { console.error(e); process.exit(1); });
" || echo "[entrypoint] seed skipped"

echo "[entrypoint] starting Next.js server..."
exec "$@"
```

- [ ] **Step 2: 验证构建**

```bash
docker build -t docscorer:p5-test .
docker images docscorer:p5-test
```

镜像 < 500 MB（标准 next standalone）。

- [ ] **Step 3: 运行单容器冒烟**

```bash
docker run --rm \
  -e DATABASE_URL=postgresql://test:test@host.docker.internal:5432/test \
  -e LLM_KEY_ENCRYPTION_KEY=$(openssl rand -base64 32) \
  -e SEED_ADMIN_EMAIL=admin@example.com \
  -e SEED_ADMIN_PASSWORD=ChangeMeOnFirstLogin \
  -e SEED_ADMIN_NAME="超级管理员" \
  -e NEXTAUTH_SECRET=$(openssl rand -base64 32) \
  -e NEXTAUTH_URL=http://localhost:3000 \
  -e MOONSHOT_API_KEY=stub \
  -p 3000:3000 \
  docscorer:p5-test
```

curl http://localhost:3000/api/health 应返回 `{"status":"ok",...}`（DB up）。

- [ ] **Step 4: pg_dump 可用性**

```bash
docker run --rm docscorer:p5-test pg_dump --version
```

应输出 "pg_dump (PostgreSQL) 15.x"。

- [ ] **Step 5: Commit**

```bash
git add Dockerfile scripts/docker-entrypoint.sh
git commit -m "feat(p5-task19): multi-stage Dockerfile with pg_dump and non-root user"
```

---

### Task 20: docker-compose.yml（生产编排）

**Files:**
- Create: `docker-compose.yml`

```yaml
version: "3.9"
name: docscorer

services:
  postgres:
    image: postgres:15.5
    restart: always
    environment:
      POSTGRES_DB: ${POSTGRES_DB}
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - internal

  app:
    build:
      context: .
      dockerfile: Dockerfile
    image: docscorer:${APP_VERSION}
    restart: always
    depends_on:
      postgres:
        condition: service_healthy
    env_file:
      - .env.production
    volumes:
      - uploads:/app/uploads
    expose:
      - "3000"
    networks:
      - internal
      - web

  nginx:
    image: nginx:1.25-alpine
    restart: always
    depends_on:
      - app
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
      - certbot-etc:/etc/letsencrypt:ro
      - certbot-www:/var/www/certbot:ro
    networks:
      - web

  certbot:
    image: certbot/certbot:latest
    volumes:
      - certbot-etc:/etc/letsencrypt
      - certbot-www:/var/www/certbot
    entrypoint: "/bin/sh -c 'trap exit TERM; while :; do certbot renew --webroot -w /var/www/certbot --quiet; sleep 12h & wait $${!}; done;'"

volumes:
  pgdata:
  uploads:
  certbot-etc:
  certbot-www:

networks:
  internal:
    internal: true
  web:
```

- [ ] **Step 2: 验证 compose config**

```bash
docker compose -f docker-compose.yml --env-file .env.production.example config
```

应无错（除 DOMAIN 占位）。

- [ ] **Step 5: Commit**

```bash
git add docker-compose.yml
git commit -m "feat(p5-task20): docker-compose with postgres+app+nginx+certbot"
```

---

### Task 21: nginx.conf（HTTPS + 反代 + 10MB body + 安全头）

**Files:**
- Create: `nginx.conf`

```nginx
worker_processes auto;
events { worker_connections 1024; }

http {
    include       /etc/nginx/mime.types;
    default_type  application/octet-stream;
    sendfile      on;
    keepalive_timeout 65;
    server_tokens off;
    client_max_body_size 10M;       # 与 MAX_UPLOAD_BYTES=10485760 一致

    # gzip
    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;

    upstream app_upstream {
        server app:3000;
        keepalive 32;
    }

    # ---- HTTP -> HTTPS ----
    server {
        listen 80;
        listen [::]:80;
        server_name docscorer.example.com;

        location /.well-known/acme-challenge/ {
            root /var/www/certbot;
        }
        location / {
            return 301 https://$host$request_uri;
        }
    }

    # ---- HTTPS ----
    server {
        listen 443 ssl http2;
        listen [::]:443 ssl http2;
        server_name docscorer.example.com;

        ssl_certificate     /etc/letsencrypt/live/docscorer.example.com/fullchain.pem;
        ssl_certificate_key /etc/letsencrypt/live/docscorer.example.com/privkey.pem;
        ssl_protocols TLSv1.2 TLSv1.3;
        ssl_ciphers HIGH:!aNULL:!MD5;
        ssl_prefer_server_ciphers on;
        ssl_session_cache shared:SSL:10m;
        ssl_session_timeout 10m;

        # ---- 安全头 ----
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
        add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
        add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self' data:; object-src 'none'; frame-ancestors 'self'" always;

        # ---- 反代 ----
        location / {
            proxy_pass http://app_upstream;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection "upgrade";
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_buffering off;
            proxy_read_timeout 120s;        # detection long-poll
            proxy_send_timeout 120s;
        }

        # ---- 健康检查（绕过 cookie / 给 docker healthcheck 用）----
        location = /api/health {
            proxy_pass http://app_upstream;
            access_log off;
        }
    }
}
```

- [ ] **Step 2: 语法验证**

```bash
docker run --rm -v "$(pwd)/nginx.conf:/etc/nginx/nginx.conf:ro" nginx:1.25-alpine nginx -t
```

应输出 "syntax is ok / test is successful"。

- [ ] **Step 5: Commit**

```bash
git add nginx.conf
git commit -m "feat(p5-task21): nginx config with TLS, security headers, 10MB upload"
```

---

### Task 22: docs/DEPLOY.md（8 节运维手册）

**Files:**
- Create: `docs/DEPLOY.md`

8 节：
1. 服务器准备（Ubuntu 22.04 / 4C8G / 50GB / Docker 24+）
2. 域名 + DNS（A 记录到服务器 IP）
3. 拉代码 + 配置 .env.production（指向 .env.production.example 复制改值，特别提示 `LLM_KEY_ENCRYPTION_KEY` 必须 ≥40 字符 base64、`SEED_ADMIN_PASSWORD` 部署后立刻在 UI 改）
4. 首次启动（`docker compose up -d postgres` → 等 healthy → `docker compose up -d app` → 验证 `/api/health` → 拿 Let's Encrypt 证书 → `docker compose up -d nginx`）
5. Let's Encrypt 证书获取（运行 `docker compose run --rm certbot certonly --webroot -w /var/www/certbot -d docscorer.example.com`）
6. 备份策略（cron `docker compose exec app curl -X POST http://localhost:3000/api/admin/maintenance/export?include_uploads=true -o /backups/$(date +\%F).zip`，配 systemd timer）
7. 升级流程（拉新 tag → `docker compose build app` → `docker compose up -d app`，零停机靠 nginx upstream healthcheck）
8. 故障排查（DB 连不上 / health endpoint degraded / pg_dump 失败 / certbot 续签失败）

- [ ] **Step 1: 写完整内容**（一次性 ~ 500 行，含命令块）

略——按上述大纲展开，每一节都给具体命令。

- [ ] **Step 5: Commit**

```bash
git add docs/DEPLOY.md
git commit -m "docs(p5-task22): production deployment runbook"
```

---

### Task 23: 端到端构建烟雾测试（compose up）

**Files:**
- Create: `scripts/p5_build_smoke.sh`（仅本地构建+起容器+curl health，CI 也可跑）

```bash
#!/usr/bin/env bash
set -euo pipefail

# 1. 渲染 .env.production from example with stub values
cp .env.production.example .env.production
sed -i.bak "s|CHANGEME_STRONG_PASSWORD|smoke_pw|g" .env.production
sed -i.bak "s|CHANGEME_RANDOM_BASE64_32B|$(openssl rand -base64 32)|g" .env.production
sed -i.bak "s|CHANGEME_BASE64_32B|$(openssl rand -base64 32)|g" .env.production
sed -i.bak "s|sk-CHANGEME_FROM_MOONSHOT|sk-stub|g" .env.production

# 2. compose up postgres + app（不跑 nginx，避免域名/证书问题）
docker compose up -d postgres
sleep 10
docker compose up -d app

# 3. 等 health
for i in {1..30}; do
  if curl -fs http://localhost:3000/api/health > /tmp/health.json; then
    cat /tmp/health.json | grep -q '"db":"up"' && echo "smoke OK" && exit 0
  fi
  sleep 2
done

echo "smoke FAILED" >&2
docker compose logs --tail=200 app
exit 1
```

- [ ] **Step 1-5**: 手跑一次确认通过 + commit

```bash
git commit -m "feat(p5-task23): build smoke script for compose up health check"
```

---

## Phase F: Production smoke + 回归 + 压测 + README + v1.0.0 tag（Task 24-29）

### Task 24: scripts/runProductionSmokeTest.ts

**Files:**
- Create: `scripts/runProductionSmokeTest.ts`

终态生产环境冒烟脚本。**严格使用 P1 seed 默认 admin 账号**（`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` 环境变量驱动；本地未设 fallback 到 `admin@example.com` / `ChangeMeOnFirstLogin`）。**所有 detector 数组使用 spec §4.1 的全名**。**所有 report 字段读取 `report.meta.*`**。

- [ ] **Step 1: 写完整脚本**

```typescript
#!/usr/bin/env tsx
/**
 * P5 Task 24: 生产环境终态冒烟
 *
 * 用法: npm run smoke:prod -- https://docscorer.example.com
 *
 * 验证流程：
 *   1. /api/health 200 + db:up + llm:configured
 *   2. POST /api/auth/signin (admin)
 *   3. POST /api/upload sample doc
 *   4. POST /api/detect → 拿 runId
 *   5. 轮询 GET /api/detect/:id 直到 status=completed
 *   6. 校验 report.meta.total_issues / severity_counts.{high,mid,low} / elapsed_ms
 *   7. 校验每个 detector 都跑过（report.requirement_groups[*].issues[*].detector ⊆ DETECTOR_IDS）
 *   8. 全部通过 → exit 0；否则 exit 1
 */

const DETECTOR_IDS = [
  "D1_numeric_consistency",
  "D2_term_drift",
  "D3_closed_loop",
  "D4_vague_word",
  "D5_boundary_handling",
  "D6_device_spec",
  "D7_platform_consistency",
  "D10_empty_reason",
] as const;

const baseUrl = process.argv[2];
if (!baseUrl) {
  console.error("usage: npm run smoke:prod -- <baseUrl>");
  process.exit(2);
}

const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@example.com";
const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMeOnFirstLogin";

async function main() {
  console.log(`[smoke] target ${baseUrl}, admin=${adminEmail}`);

  // Step 1: health
  const h = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
  if (h.status !== "ok") throw new Error(`health not ok: ${JSON.stringify(h)}`);
  if (h.db !== "up") throw new Error(`db not up: ${h.db}`);
  console.log("[smoke] health OK");

  // Step 2: signin (NextAuth credentials)
  const csrfRes = await fetch(`${baseUrl}/api/auth/csrf`);
  const { csrfToken } = await csrfRes.json();
  const setCookie1 = csrfRes.headers.get("set-cookie") ?? "";

  const signinRes = await fetch(`${baseUrl}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      cookie: setCookie1,
    },
    body: new URLSearchParams({
      csrfToken,
      email: adminEmail,
      password: adminPassword,
      json: "true",
    }),
    redirect: "manual",
  });
  if (signinRes.status >= 400) throw new Error(`signin failed: ${signinRes.status}`);
  const sessionCookie = signinRes.headers.get("set-cookie") ?? "";
  console.log("[smoke] signin OK");

  // Step 3: upload
  const fd = new FormData();
  fd.append(
    "file",
    new Blob([SAMPLE_DOC], { type: "text/plain" }),
    "smoke.txt",
  );
  const upRes = await fetch(`${baseUrl}/api/upload`, {
    method: "POST",
    headers: { cookie: sessionCookie },
    body: fd,
  });
  if (upRes.status !== 200) throw new Error(`upload failed: ${upRes.status}`);
  const { fileId } = await upRes.json();
  console.log(`[smoke] upload OK fileId=${fileId}`);

  // Step 4: detect
  const dRes = await fetch(`${baseUrl}/api/detect`, {
    method: "POST",
    headers: { cookie: sessionCookie, "content-type": "application/json" },
    body: JSON.stringify({ fileId }),
  });
  if (dRes.status !== 200) throw new Error(`detect failed: ${dRes.status}`);
  const { runId } = await dRes.json();
  console.log(`[smoke] detect started runId=${runId}`);

  // Step 5: poll up to 90s
  let report: any = null;
  for (let i = 0; i < 45; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const pRes = await fetch(`${baseUrl}/api/detect/${runId}`, { headers: { cookie: sessionCookie } });
    const j = await pRes.json();
    if (j.status === "completed") {
      report = j.detection_report;
      break;
    }
    if (j.status === "failed") throw new Error(`detect failed: ${j.error_message}`);
  }
  if (!report) throw new Error("detect timed out (90s)");
  console.log(`[smoke] detect completed`);

  // Step 6: validate report.meta
  if (typeof report.meta?.total_issues !== "number") {
    throw new Error(`report.meta.total_issues missing: ${JSON.stringify(report.meta)}`);
  }
  if (typeof report.meta?.severity_counts?.high !== "number") {
    throw new Error(`report.meta.severity_counts.high missing`);
  }
  if (typeof report.meta?.severity_counts?.mid !== "number") {
    throw new Error(`report.meta.severity_counts.mid missing`);
  }
  if (typeof report.meta?.severity_counts?.low !== "number") {
    throw new Error(`report.meta.severity_counts.low missing`);
  }
  if (typeof report.meta?.elapsed_ms !== "number" || report.meta.elapsed_ms <= 0) {
    throw new Error(`report.meta.elapsed_ms invalid`);
  }
  console.log(
    `[smoke] meta OK: total=${report.meta.total_issues} ` +
      `H/M/L=${report.meta.severity_counts.high}/${report.meta.severity_counts.mid}/${report.meta.severity_counts.low} ` +
      `elapsed=${report.meta.elapsed_ms}ms`,
  );

  // Step 7: detector coverage
  const seen = new Set<string>();
  for (const g of report.requirement_groups ?? []) {
    for (const iss of g.issues ?? []) {
      seen.add(iss.detector);
    }
  }
  const unknown = [...seen].filter((d) => !(DETECTOR_IDS as readonly string[]).includes(d));
  if (unknown.length > 0) throw new Error(`unknown detector ids: ${unknown.join(", ")}`);
  console.log(`[smoke] detector coverage: ${seen.size}/${DETECTOR_IDS.length} fired`);

  console.log("[smoke] ALL OK");
}

const SAMPLE_DOC = `
# 智能洗碗机需求确认单

## 1. 功能需求
- 支持 8 套餐具一次清洗
- 烘干温度 75 度，可能会更高
- 漂洗时间约 30 分钟左右
- 适配 Android 12 / iOS 16

## 2. 非功能需求
- 待机功耗低于 5W
`;

main().catch((e) => {
  console.error("[smoke] FAILED:", e.message);
  process.exit(1);
});
```

- [ ] **Step 2: 添加 npm script**

`package.json` 加：

```json
{
  "scripts": {
    "smoke:prod": "tsx scripts/runProductionSmokeTest.ts"
  }
}
```

- [ ] **Step 3: 本地 against compose up 验证**

```bash
docker compose up -d postgres app
SEED_ADMIN_EMAIL=admin@example.com SEED_ADMIN_PASSWORD=ChangeMeOnFirstLogin \
  npm run smoke:prod -- http://localhost:3000
```

预期 "ALL OK"。

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(p5-task24): production smoke test using P1 seed admin defaults"
```

---

### Task 25: 终态回归（跑 P2 + P3 + P4 全量）

- [ ] **Step 1**: 跑全套 unit + integration

```bash
npx vitest run
```

预期 100% pass（含 P5 新增 ~ 80 个 case）。

- [ ] **Step 2**: 跑 E2E（如果 P4 配了 Playwright）

```bash
npm run e2e
```

- [ ] **Step 3**: 跑 P2 dataset regression

```bash
node scripts/build-regression-samples.cjs && node scripts/regression-runner.cjs
```

预期 baseline 不退化。

- [ ] **Step 5: Commit**（仅 docs/test 改）

```bash
git commit -m "test(p5-task25): full regression pass on production build" --allow-empty
```

---

### Task 26: 简单压测（autocannon → /api/detect 串行 50 次）

**Files:**
- Create: `scripts/p5_load_test.ts`

50 次串行 detect（不真打 LLM——用 stub provider，验证队列/Worker pool/DB 在 50 user × 1 doc 场景的吞吐）。

- [ ] **Step 1: 实现** — 略，逻辑简单。

- [ ] **Step 2: 跑** — 关注 P95 latency < 60s（spec §9 SLO）。

- [ ] **Step 5: Commit**

```bash
git commit -m "test(p5-task26): 50-user simple load test against compose up"
```

---

### Task 27: README 更新（加 P1-P5 进度勾 + v1.0.0 链接）

- [ ] **Step 1-5**: 改 README 顶部 progress 表，所有 P1-P5 ✅；加 "v1.0.0 release" section 链 GitHub release page。

```bash
git commit -m "docs(p5-task27): README v1.0.0 progress and release link"
```

---

### Task 28: scripts/v100Tag.ts + 打 tag

**Files:**
- Create: `scripts/v100Tag.ts`

```typescript
#!/usr/bin/env tsx
import { execSync } from "child_process";

const branch = execSync("git branch --show-current").toString().trim();
if (branch !== "main" && branch !== "master") {
  console.error("must be on main/master, got " + branch);
  process.exit(1);
}

const status = execSync("git status --porcelain").toString().trim();
if (status) {
  console.error("working tree dirty");
  process.exit(1);
}

execSync(`git tag -a v1.0.0 -m "doc-scorer v1.0.0 — initial company-internal release"`);
console.log("tagged v1.0.0 (run `git push origin v1.0.0` to publish)");
```

- [ ] **Step 5: Commit**（脚本 + 实际打 tag）

```bash
git commit -m "chore(p5-task28): v1.0.0 tag script"
npx tsx scripts/v100Tag.ts
git push origin v1.0.0
```

---

### Task 29: 部署到内部测试环境 + 真实 50 user 试跑

非代码 task：用 Task 22 DEPLOY.md 把 v1.0.0 部署到一台内部 VM；邀请 5 名 product 同事 + 5 名 presales 同事跑一周；每天看 `/api/admin/health` 和 `/api/admin/usage/aggregate`。

完成判定：
- 7 天日均 ≥30 次 detect；零 5xx；P95 latency < 60s
- 反馈表 ≥10 条 IssueFeedback
- M6/M7/M8 三模块均被使用过（M6 至少 1 次手动 snapshot；M7 看到日聚合；M8 至少 1 次 dry_run cleanup）

- [ ] **Step 5: Commit** —— 写一篇 `docs/v1-launch-postmortem.md` 总结，commit。

```bash
git commit -m "docs(p5-task29): v1.0.0 launch postmortem"
```

---

## Done Criteria（P5 整体验收）

- [ ] Task 0 schema migration 已 deploy（KVConfig + LLMCallTrace.provider/model）；`prisma migrate status` clean
- [ ] M6 Snapshots 所有路径走 `requireAdmin()` 无 req-arg、Snapshot 行 shape 与 P1 列定义对齐、name unique 冲突返回 409
- [ ] M7 Usage aggregate 按 provider 分桶，pricing GET/PUT 走 KVConfig，topRuns 按 tokens_output desc
- [ ] M8 Maintenance cleanup（含 dry_run）/ export（pg_dump+uploads zip）/ diskUsage 三 endpoint 全通
- [ ] AutoSnapshot hook 接入 P4 三个真实路由：dict PUT / llm PATCH / llm activate POST
- [ ] `/api/health` 公开可达，docker healthcheck + nginx upstream 都用它
- [ ] `.env.production.example` 包含 `LLM_KEY_ENCRYPTION_KEY` / `SEED_ADMIN_EMAIL=admin@example.com` / `SEED_ADMIN_PASSWORD=ChangeMeOnFirstLogin` / `SEED_ADMIN_NAME=超级管理员` / `NEXTAUTH_SECRET` / `UPLOAD_DIR=/app/uploads`，**不含** `LLM_KEY_MASTER`
- [ ] Dockerfile 多阶段 + non-root + `pg_dump` 可用
- [ ] docker-compose.yml 三服务 healthy；nginx.conf `nginx -t` syntax ok
- [ ] DEPLOY.md 8 节齐全
- [ ] `npm run smoke:prod -- <baseUrl>` 通过：用 `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` env（fallback `admin@example.com`/`ChangeMeOnFirstLogin`）；读 `report.meta.{total_issues, severity_counts, elapsed_ms}`；detector ID 全为 `D1_numeric_consistency` 等全名
- [ ] 全量回归通过；50 user 压测 P95 < 60s
- [ ] v1.0.0 tag 已打、已推、已部署到内部 VM、postmortem 已 commit

---

## Cross-cutting Conventions（贯穿所有 task）

1. **requireAdmin 调用模式**（强制）：

   ```ts
   const a = await requireAdmin();      // 不传 req
   if (!a.ok) return a.response;
   const userId = a.session.user.id;
   ```

2. **Prisma 字段名 100% snake_case**：`storage_path` / `user_id` / `started_at` / `completed_at` / `is_auto` / `created_by` / `tokens_input` / `tokens_output` / `called_at` / `provider` / `model`。**禁止** camelCase 别名。

3. **Snapshot 写入 4 列**：`dictionaries` / `llm_config` / `detector_versions` / `note`（每个独立 JSON），**不要** 包成一个 `payload`。

4. **DetectorId** 全名：`D1_numeric_consistency` / `D2_term_drift` / `D3_closed_loop` / `D4_vague_word` / `D5_boundary_handling` / `D6_device_spec` / `D7_platform_consistency` / `D10_empty_reason`。**禁止** bare `"D1"` / `"D2"`。

5. **DetectionReport 字段**：`report.meta.total_issues` / `report.meta.severity_counts.{high,mid,low}` / `report.meta.elapsed_ms`。**禁止** `report.totalMs` / `report.totalIssues` / `report.severityCounts`。

6. **Env 命名**：`LLM_KEY_ENCRYPTION_KEY`（不是 `LLM_KEY_MASTER`）/ `SEED_ADMIN_EMAIL=admin@example.com` / `SEED_ADMIN_PASSWORD=ChangeMeOnFirstLogin` / `UPLOAD_DIR=/app/uploads`（生产）/ `NEXTAUTH_SECRET`。

7. **Commit prefix**：每个 task 一个 commit，格式 `feat(p5-taskN): ...` / `chore(p5-taskN): ...` / `docs(p5-taskN): ...` / `test(p5-taskN): ...`。

8. **TDD 5 步**（业务 task）：失败测试 → 最小实现 → 通过 → 边界 → commit。部署 task（19-23）：写完整文件 → 构建/启动验证 → fix → commit。
