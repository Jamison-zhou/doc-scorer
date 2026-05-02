# P5: 管理端 M6-M8 + 部署上线 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Final phase — ship doc-scorer v1.0.0 to production for company-internal 50-user deployment
**Architecture:** Adds last 3 admin modules (snapshots/usage/maintenance) on top of P4 admin layout; ships Docker + Nginx + Postgres production stack with DEPLOY.md runbook
**Tech Stack:** Docker / Nginx / Postgres 15 / Let's Encrypt / Linux server (Ubuntu 22.04+)

**Spec:** docs/superpowers/specs/2026-05-01-detector-redesign-design.md (§5.14-§5.16 / §6.5 / §7.1 / §9.5)
**Predecessors:** P1, P2, P3, P4
**Successors:** v2 features (产品端 + 云效 MCP) — separate spec

---

## File Structure

### 新建（按层组织）

```
app/
  admin/
    snapshots/
      page.tsx                              # M6 列表 + 创建/回滚
      [id]/
        page.tsx                            # M6 单 snapshot 详情 + diff 当前
    usage/
      page.tsx                              # M7 token 用量 + 成本估算
    maintenance/
      page.tsx                              # M8 磁盘 + 清理 + 导出
  api/
    admin/
      snapshots/
        route.ts                            # GET 列表 / POST 创建
        [id]/
          route.ts                          # GET 单条
          rollback/
            route.ts                        # POST 回滚
      usage/
        aggregate/
          route.ts                          # GET 日/周/月聚合
        pricing/
          route.ts                          # GET/PUT 单价
        topRuns/
          route.ts                          # GET TOP 10 expensive
      maintenance/
        cleanup/
          route.ts                          # POST 清理
        export/
          route.ts                          # POST 导出 zip
        diskUsage/
          route.ts                          # GET 磁盘使用
    health/
      route.ts                              # GET /api/health

components/
  admin/
    SnapshotList.tsx                        # 列表 + 创建按钮
    SnapshotDetailDiff.tsx                  # diff 当前配置
    UsageChart.tsx                          # token 用量图表（recharts line）
    PricingForm.tsx                         # 单价表单
    TopRunsTable.tsx                        # TOP 10 表格
    MaintenancePanel.tsx                    # 清理 + 导出 + 磁盘

lib/
  domain/
    snapshot.ts                             # 创建快照纯函数
    snapshot.test.ts
    usageAggregator.ts                      # LLMCallTrace → 聚合
    usageAggregator.test.ts
    cleanupPolicy.ts                        # 90 天默认清理策略
    cleanupPolicy.test.ts
  platform/
    pricing.ts                              # 单价存取（KVConfig 表）
    pricing.test.ts
    backup.ts                               # pg_dump + uploads tarball
    backup.test.ts

scripts/
  runProductionSmokeTest.ts                 # 终态生产环境冒烟
  v100Tag.ts                                # 自动打 v1.0.0 tag

# 部署工件
Dockerfile                                  # 多阶段（deps / build / runtime non-root）
docker-compose.yml                          # 生产（app + postgres + nginx）
nginx.conf                                  # HTTP→HTTPS / 反代 / 10MB / 安全头
.env.production.example                     # 生产环境变量样例
.dockerignore                               # 构建上下文裁剪

docs/
  DEPLOY.md                                 # 8 节运维手册
```

### 修改

```
README.md                                   # 加 P1-P5 进度勾选 + v1.0.0 链接
package.json                                # 加 scripts: smoke:prod / build:prod / docker:build / docker:up
.gitignore                                  # 加 .env.production / backups/
prisma/schema.prisma                        # 已有 Snapshot/LLMCallTrace/KVConfig（P1）；本 plan 仅校验
```

### 不动（P1-P4 已建好）

```
app/admin/(layout|users|runlogs|dictionaries|llm|samples|health)
lib/platform/storage.ts                     # P3 引入
lib/platform/queue.ts                       # P3 引入
lib/platform/configStore.ts                 # P1 引入
prisma/schema.prisma 现有模型                # 仅引用，不改 schema
```

---

## Task Index（共 28 task，跨 6 phase）

| Phase | Tasks | 描述 |
|---|---|---|
| A | 1-5 | M6 Snapshots（domain + API + UI + auto-snapshot hook） |
| B | 6-10 | M7 Usage（aggregator + pricing + chart UI） |
| C | 11-15 | M8 Maintenance（cleanup + export + 磁盘） |
| D | 16-18 | Health endpoint + 生产 env + dockerignore |
| E | 19-23 | Dockerfile + docker-compose.yml + nginx.conf + DEPLOY.md + 烟雾构建验证 |
| F | 24-28 | Production smoke + 回归 + 压测 + README + v1.0.0 tag |

每个 task 标准 5 step（TDD where applicable）：
1. 失败测试（或目标声明）
2. 最小实现
3. 测试通过
4. 边界场景补强
5. Commit

部署任务（Task 19-22）改用：先写完整文件 → 构建/启动验证 → fix → commit。

---

## Phase A: M6 Snapshots（Task 1-5）

### Task 1: domain/snapshot.ts 纯函数（创建快照）

**Files:**
- Create: `lib/domain/snapshot.ts`
- Create: `lib/domain/snapshot.test.ts`

Spec ref: §5.14. 快照内容 = 当前 Dictionary 全部 row + 当前 active LLMConfig + detector 版本（从 `lib/domain/detectors/index.ts` 导出常量 `DETECTOR_VERSIONS`）。

- [ ] **Step 1: 写失败测试**

`lib/domain/snapshot.test.ts`：

```typescript
import { describe, it, expect } from "vitest";
import { buildSnapshotPayload, applySnapshotPayload } from "./snapshot";

describe("buildSnapshotPayload", () => {
  it("打包 dict + llm + detector 版本", () => {
    const dicts = [
      { id: "d1", category: "vague_word", key: "可能", value: { severity: "low" } },
    ];
    const llm = { id: "l1", provider: "moonshot", model: "moonshot-v1-32k", apiKeyEnc: "..." };
    const detectorVersions = { D1: "1.0.0", D2: "1.0.0", D3: "1.0.0" };

    const payload = buildSnapshotPayload({ dicts, activeLLMConfig: llm, detectorVersions });

    expect(payload.dictionaries.length).toBe(1);
    expect(payload.activeLLMConfig.provider).toBe("moonshot");
    expect(payload.detectorVersions.D1).toBe("1.0.0");
    expect(payload.schemaVersion).toBe(1);
  });

  it("缺 active llm 抛错", () => {
    expect(() =>
      buildSnapshotPayload({ dicts: [], activeLLMConfig: null as any, detectorVersions: {} }),
    ).toThrow(/active LLM config required/);
  });
});

describe("applySnapshotPayload", () => {
  it("产出 prisma 事务参数：删全量 dict + 重建 + 切换 active llm", () => {
    const payload = {
      schemaVersion: 1,
      dictionaries: [{ category: "vague_word", key: "可能", value: { severity: "low" } }],
      activeLLMConfig: { provider: "moonshot", model: "moonshot-v1-32k", apiKeyEnc: "x" },
      detectorVersions: { D1: "1.0.0" },
    };
    const ops = applySnapshotPayload(payload);

    expect(ops.deleteAllDicts).toBe(true);
    expect(ops.createDicts.length).toBe(1);
    expect(ops.activateLLMConfig.provider).toBe("moonshot");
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
export interface SnapshotPayload {
  schemaVersion: 1;
  createdAt: string;
  dictionaries: Array<{ category: string; key: string; value: unknown }>;
  activeLLMConfig: {
    provider: string;
    model: string;
    apiKeyEnc: string;
    extra?: Record<string, unknown>;
  };
  detectorVersions: Record<string, string>;
}

export interface SnapshotInput {
  dicts: Array<{ id: string; category: string; key: string; value: unknown }>;
  activeLLMConfig: SnapshotPayload["activeLLMConfig"] | null;
  detectorVersions: Record<string, string>;
}

export function buildSnapshotPayload(input: SnapshotInput): SnapshotPayload {
  if (!input.activeLLMConfig) {
    throw new Error("active LLM config required for snapshot");
  }
  return {
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    dictionaries: input.dicts.map((d) => ({ category: d.category, key: d.key, value: d.value })),
    activeLLMConfig: input.activeLLMConfig,
    detectorVersions: input.detectorVersions,
  };
}

export interface RollbackOps {
  deleteAllDicts: boolean;
  createDicts: Array<{ category: string; key: string; value: unknown }>;
  activateLLMConfig: SnapshotPayload["activeLLMConfig"];
}

export function applySnapshotPayload(payload: SnapshotPayload): RollbackOps {
  if (payload.schemaVersion !== 1) {
    throw new Error(`unsupported snapshot schemaVersion=${payload.schemaVersion}`);
  }
  return {
    deleteAllDicts: true,
    createDicts: payload.dictionaries,
    activateLLMConfig: payload.activeLLMConfig,
  };
}
```

- [ ] **Step 3: 测试通过**

```bash
npx vitest run lib/domain/snapshot
```
Expected: 3 passed.

- [ ] **Step 4: 边界**

加测试：schemaVersion=2 抛"unsupported"。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/snapshot.ts lib/domain/snapshot.test.ts
git commit -m "feat(p5-task1): 快照打包/应用纯函数 + 单测"
```

---

### Task 2: API `app/api/admin/snapshots/route.ts`（GET 列表 + POST 创建）

**Files:**
- Create: `app/api/admin/snapshots/route.ts`
- Create: `tests/integration/p5_snapshot_api.test.ts`

Spec ref: §5.14.

- [ ] **Step 1: 失败测试**

`tests/integration/p5_snapshot_api.test.ts`：

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { GET, POST } from "@/app/api/admin/snapshots/route";
import { prisma } from "@/lib/platform/db";
import { mockAdminSession } from "@/tests/fixtures/auth";

describe("/api/admin/snapshots", () => {
  beforeEach(async () => {
    await prisma.snapshot.deleteMany();
  });

  it("GET 返回 snapshot 列表（按 createdAt desc）", async () => {
    await prisma.snapshot.createMany({
      data: [
        { name: "auto-1", isAuto: true, payload: {}, createdById: "admin-1" },
        { name: "baseline-v1.0", isAuto: false, payload: {}, createdById: "admin-1" },
      ],
    });
    const req = new Request("http://x/api/admin/snapshots", { headers: mockAdminSession() });
    const res = await GET(req);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.snapshots.length).toBe(2);
  });

  it("POST 创建命名 snapshot", async () => {
    const req = new Request("http://x/api/admin/snapshots", {
      method: "POST",
      headers: { ...mockAdminSession(), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "baseline-v1.0", note: "上线前基线" }),
    });
    const res = await POST(req);
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.snapshot.name).toBe("baseline-v1.0");
    expect(body.snapshot.isAuto).toBe(false);
  });

  it("POST 拒绝非 admin", async () => {
    const req = new Request("http://x/api/admin/snapshots", {
      method: "POST",
      body: JSON.stringify({ name: "x" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });
});
```

```bash
npx vitest run tests/integration/p5_snapshot_api
```
Expected: FAIL.

- [ ] **Step 2: 实现**

`app/api/admin/snapshots/route.ts`：

```typescript
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/platform/db";
import { requireAdmin } from "@/lib/platform/auth";
import { buildSnapshotPayload } from "@/lib/domain/snapshot";
import { DETECTOR_VERSIONS } from "@/lib/domain/detectors";

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const snapshots = await prisma.snapshot.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, isAuto: true, note: true, createdAt: true, createdBy: { select: { email: true } } },
    take: 200,
  });
  return NextResponse.json({ snapshots });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });
  const note = body.note ? String(body.note).slice(0, 500) : null;

  const [dicts, activeLLM] = await Promise.all([
    prisma.dictionary.findMany(),
    prisma.lLMConfig.findFirst({ where: { isActive: true } }),
  ]);

  const payload = buildSnapshotPayload({
    dicts,
    activeLLMConfig: activeLLM
      ? {
          provider: activeLLM.provider,
          model: activeLLM.model,
          apiKeyEnc: activeLLM.apiKeyEnc,
          extra: (activeLLM.extra as Record<string, unknown>) ?? undefined,
        }
      : null,
    detectorVersions: DETECTOR_VERSIONS,
  });

  const snapshot = await prisma.snapshot.create({
    data: { name, note, isAuto: false, payload: payload as object, createdById: admin.id },
  });

  return NextResponse.json({ snapshot }, { status: 201 });
}
```

- [ ] **Step 3: 测试通过**

```bash
npx vitest run tests/integration/p5_snapshot_api
```
Expected: 3 passed.

- [ ] **Step 4: 边界**

加测试：POST 同名重复 → 200 OK 仍创建（spec 未禁止重名，列表用 createdAt desc 区分）；POST 空 name → 400。

- [ ] **Step 5: Commit**

```bash
git add app/api/admin/snapshots/route.ts tests/integration/p5_snapshot_api.test.ts
git commit -m "feat(p5-task2): API /api/admin/snapshots（列表 + 创建）"
```

---

### Task 3: API rollback `app/api/admin/snapshots/[id]/rollback/route.ts` + auto-snapshot

**Files:**
- Create: `app/api/admin/snapshots/[id]/route.ts`（GET 详情）
- Create: `app/api/admin/snapshots/[id]/rollback/route.ts`（POST）
- Modify: `app/api/admin/dictionaries/route.ts`（保存前自动 snapshot）
- Modify: `app/api/admin/llm/route.ts`（保存前自动 snapshot）

Spec ref: §5.14. auto-snapshot 触发器：dict/llm 任一保存前先建 `auto-{ISO timestamp}`。

- [ ] **Step 1: 失败测试**

加 `tests/integration/p5_snapshot_rollback.test.ts`：

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { POST as Rollback } from "@/app/api/admin/snapshots/[id]/rollback/route";
import { prisma } from "@/lib/platform/db";
import { mockAdminSession } from "@/tests/fixtures/auth";

describe("rollback", () => {
  beforeEach(async () => {
    await prisma.dictionary.deleteMany();
    await prisma.lLMConfig.deleteMany();
    await prisma.snapshot.deleteMany();
  });

  it("回滚到 snapshot 后字典与 active llm 全部覆盖", async () => {
    // seed 当前态：1 个字典 + 1 个 llm
    await prisma.dictionary.create({ data: { category: "vague_word", key: "现在", value: { severity: "high" } } });
    await prisma.lLMConfig.create({
      data: { provider: "moonshot", model: "v1-32k", apiKeyEnc: "now", isActive: true },
    });

    // 创建 snapshot：模拟历史态
    const snap = await prisma.snapshot.create({
      data: {
        name: "history",
        isAuto: false,
        payload: {
          schemaVersion: 1,
          createdAt: "2026-04-01",
          dictionaries: [{ category: "vague_word", key: "可能", value: { severity: "low" } }],
          activeLLMConfig: { provider: "moonshot", model: "v1-128k", apiKeyEnc: "old" },
          detectorVersions: { D1: "1.0.0" },
        },
        createdById: "admin-1",
      },
    });

    const req = new Request(`http://x/api/admin/snapshots/${snap.id}/rollback`, {
      method: "POST",
      headers: mockAdminSession(),
    });
    const res = await Rollback(req, { params: { id: snap.id } });
    expect(res.status).toBe(200);

    const dicts = await prisma.dictionary.findMany();
    expect(dicts.length).toBe(1);
    expect(dicts[0].key).toBe("可能");

    const active = await prisma.lLMConfig.findFirst({ where: { isActive: true } });
    expect(active?.model).toBe("v1-128k");
  });
});
```

- [ ] **Step 2: 实现**

`app/api/admin/snapshots/[id]/route.ts`：

```typescript
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/platform/db";
import { requireAdmin } from "@/lib/platform/auth";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const snap = await prisma.snapshot.findUnique({ where: { id: params.id } });
  if (!snap) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ snapshot: snap });
}
```

`app/api/admin/snapshots/[id]/rollback/route.ts`：

```typescript
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/platform/db";
import { requireAdmin } from "@/lib/platform/auth";
import { applySnapshotPayload, type SnapshotPayload } from "@/lib/domain/snapshot";
import { invalidateConfigCache } from "@/lib/platform/configStore";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const snap = await prisma.snapshot.findUnique({ where: { id: params.id } });
  if (!snap) return NextResponse.json({ error: "not found" }, { status: 404 });

  const ops = applySnapshotPayload(snap.payload as unknown as SnapshotPayload);

  await prisma.$transaction(async (tx) => {
    if (ops.deleteAllDicts) await tx.dictionary.deleteMany();
    if (ops.createDicts.length > 0) {
      await tx.dictionary.createMany({
        data: ops.createDicts.map((d) => ({ category: d.category, key: d.key, value: d.value as object })),
      });
    }
    await tx.lLMConfig.updateMany({ data: { isActive: false } });
    await tx.lLMConfig.create({
      data: {
        provider: ops.activateLLMConfig.provider,
        model: ops.activateLLMConfig.model,
        apiKeyEnc: ops.activateLLMConfig.apiKeyEnc,
        extra: (ops.activateLLMConfig.extra as object) ?? {},
        isActive: true,
      },
    });
  });

  await invalidateConfigCache();
  return NextResponse.json({ ok: true, rolledBackTo: snap.id });
}
```

`app/api/admin/dictionaries/route.ts` 在 PUT/POST 入口最前面加 auto-snapshot（伪代码片段，融入现有 P4 实现）：

```typescript
// 顶部 import
import { buildSnapshotPayload } from "@/lib/domain/snapshot";
import { DETECTOR_VERSIONS } from "@/lib/domain/detectors";

// 在写库前
async function autoSnapshot(adminId: string) {
  const [dicts, activeLLM] = await Promise.all([
    prisma.dictionary.findMany(),
    prisma.lLMConfig.findFirst({ where: { isActive: true } }),
  ]);
  if (!activeLLM) return; // 初次 seed 之前跳过
  const payload = buildSnapshotPayload({
    dicts,
    activeLLMConfig: {
      provider: activeLLM.provider,
      model: activeLLM.model,
      apiKeyEnc: activeLLM.apiKeyEnc,
      extra: (activeLLM.extra as Record<string, unknown>) ?? undefined,
    },
    detectorVersions: DETECTOR_VERSIONS,
  });
  await prisma.snapshot.create({
    data: {
      name: `auto-${new Date().toISOString().replace(/[:.]/g, "-")}`,
      isAuto: true,
      note: "字典/LLM 配置变更前自动备份",
      payload: payload as object,
      createdById: adminId,
    },
  });
}

// 在 PUT/POST handler 内部 admin 鉴权后第一行调用：
await autoSnapshot(admin.id);
```

`app/api/admin/llm/route.ts` 同理。

- [ ] **Step 3: 测试通过**

```bash
npx vitest run tests/integration/p5_snapshot
```

- [ ] **Step 4: 边界**

加测试：rollback 不存在的 id → 404；rollback 后 invalidateConfigCache 被调用（spy）。

- [ ] **Step 5: Commit**

```bash
git add app/api/admin/snapshots/ app/api/admin/dictionaries/ app/api/admin/llm/ tests/integration/p5_snapshot_rollback.test.ts
git commit -m "feat(p5-task3): snapshot 详情 + 回滚 API + dict/llm 保存前 auto-snapshot 钩子"
```

---

### Task 4: UI `app/admin/snapshots/page.tsx` + 详情页

**Files:**
- Create: `app/admin/snapshots/page.tsx`
- Create: `app/admin/snapshots/[id]/page.tsx`
- Create: `components/admin/SnapshotList.tsx`
- Create: `components/admin/SnapshotDetailDiff.tsx`

Spec ref: §5.14. 页面要求：列表 + 创建按钮（弹窗输入 name+note）+ 单条点进 diff 当前 + 回滚（确认弹窗）。

- [ ] **Step 1: 列表页**

`app/admin/snapshots/page.tsx`：

```typescript
import { SnapshotList } from "@/components/admin/SnapshotList";

export default function SnapshotsPage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">配置快照</h1>
      <p className="text-sm text-gray-500 mb-6">
        快照打包当前字典 + LLM 配置 + detector 版本，可随时回滚。字典/LLM 配置变更前自动创建 auto- 快照。
      </p>
      <SnapshotList />
    </div>
  );
}
```

`components/admin/SnapshotList.tsx`：

```typescript
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

interface Snapshot {
  id: string;
  name: string;
  isAuto: boolean;
  note: string | null;
  createdAt: string;
  createdBy: { email: string };
}

export function SnapshotList() {
  const [list, setList] = useState<Snapshot[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState<"all" | "manual" | "auto">("all");

  async function load() {
    const r = await fetch("/api/admin/snapshots").then((r) => r.json());
    setList(r.snapshots ?? []);
  }
  useEffect(() => {
    load();
  }, []);

  async function create() {
    if (!name.trim()) return alert("name required");
    const r = await fetch("/api/admin/snapshots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, note }),
    });
    if (!r.ok) return alert((await r.json()).error);
    setShowCreate(false);
    setName("");
    setNote("");
    await load();
  }

  const filtered = list.filter((s) =>
    filter === "all" ? true : filter === "auto" ? s.isAuto : !s.isAuto,
  );

  return (
    <div>
      <div className="flex justify-between mb-4">
        <div className="space-x-2">
          <button onClick={() => setFilter("all")} className={filter === "all" ? "font-bold" : ""}>
            全部
          </button>
          <button onClick={() => setFilter("manual")} className={filter === "manual" ? "font-bold" : ""}>
            手动
          </button>
          <button onClick={() => setFilter("auto")} className={filter === "auto" ? "font-bold" : ""}>
            自动
          </button>
        </div>
        <button onClick={() => setShowCreate(true)} className="bg-blue-600 text-white px-4 py-2 rounded">
          创建快照
        </button>
      </div>

      <table className="w-full text-sm">
        <thead className="bg-gray-100">
          <tr>
            <th className="text-left p-2">名称</th>
            <th className="text-left p-2">类型</th>
            <th className="text-left p-2">创建人</th>
            <th className="text-left p-2">备注</th>
            <th className="text-left p-2">时间</th>
            <th className="text-left p-2">操作</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((s) => (
            <tr key={s.id} className="border-b">
              <td className="p-2">{s.name}</td>
              <td className="p-2">{s.isAuto ? "自动" : "手动"}</td>
              <td className="p-2">{s.createdBy.email}</td>
              <td className="p-2 text-gray-500">{s.note ?? "-"}</td>
              <td className="p-2">{new Date(s.createdAt).toLocaleString()}</td>
              <td className="p-2">
                <Link href={`/admin/snapshots/${s.id}`} className="text-blue-600">
                  查看 / 回滚
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {showCreate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center">
          <div className="bg-white p-6 rounded w-96">
            <h2 className="text-lg font-bold mb-4">创建快照</h2>
            <input
              className="w-full border p-2 mb-2"
              placeholder="名称（如 baseline-v1.0）"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <textarea
              className="w-full border p-2 mb-2"
              placeholder="备注（可选）"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="text-right space-x-2">
              <button onClick={() => setShowCreate(false)}>取消</button>
              <button onClick={create} className="bg-blue-600 text-white px-4 py-2 rounded">
                创建
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: 详情页 + diff**

`app/admin/snapshots/[id]/page.tsx`：

```typescript
import { SnapshotDetailDiff } from "@/components/admin/SnapshotDetailDiff";

export default function SnapshotDetailPage({ params }: { params: { id: string } }) {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">快照详情</h1>
      <SnapshotDetailDiff id={params.id} />
    </div>
  );
}
```

`components/admin/SnapshotDetailDiff.tsx`：

```typescript
"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function SnapshotDetailDiff({ id }: { id: string }) {
  const [snap, setSnap] = useState<any>(null);
  const [current, setCurrent] = useState<any>(null);
  const [confirming, setConfirming] = useState(false);
  const router = useRouter();

  useEffect(() => {
    Promise.all([
      fetch(`/api/admin/snapshots/${id}`).then((r) => r.json()),
      fetch(`/api/admin/dictionaries`).then((r) => r.json()),
      fetch(`/api/admin/llm`).then((r) => r.json()),
    ]).then(([s, dicts, llm]) => {
      setSnap(s.snapshot);
      setCurrent({
        dictionaries: dicts.dictionaries ?? [],
        activeLLMConfig: (llm.configs ?? []).find((c: any) => c.isActive) ?? null,
      });
    });
  }, [id]);

  async function rollback() {
    const r = await fetch(`/api/admin/snapshots/${id}/rollback`, { method: "POST" });
    if (!r.ok) return alert("rollback 失败");
    alert("回滚成功，3 秒后跳回列表");
    setTimeout(() => router.push("/admin/snapshots"), 3000);
  }

  if (!snap || !current) return <div>加载中…</div>;
  const payload = snap.payload;
  const dictDelta = payload.dictionaries.length - current.dictionaries.length;

  return (
    <div className="space-y-4">
      <div className="bg-gray-50 p-4 rounded">
        <div>
          <strong>名称：</strong>
          {snap.name} {snap.isAuto && <span className="text-gray-500">(auto)</span>}
        </div>
        <div>
          <strong>创建时间：</strong>
          {new Date(snap.createdAt).toLocaleString()}
        </div>
        <div>
          <strong>备注：</strong>
          {snap.note ?? "-"}
        </div>
      </div>

      <div>
        <h3 className="font-bold mb-2">字典 diff</h3>
        <div>快照内：{payload.dictionaries.length} 条</div>
        <div>当前：{current.dictionaries.length} 条</div>
        <div className={dictDelta === 0 ? "text-gray-500" : "text-orange-600"}>
          差值：{dictDelta > 0 ? "+" : ""}
          {dictDelta} 条
        </div>
      </div>

      <div>
        <h3 className="font-bold mb-2">LLM 配置 diff</h3>
        <table className="text-sm">
          <thead>
            <tr>
              <th></th>
              <th>provider</th>
              <th>model</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>快照</td>
              <td>{payload.activeLLMConfig.provider}</td>
              <td>{payload.activeLLMConfig.model}</td>
            </tr>
            <tr>
              <td>当前</td>
              <td>{current.activeLLMConfig?.provider ?? "-"}</td>
              <td>{current.activeLLMConfig?.model ?? "-"}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div>
        <h3 className="font-bold mb-2">Detector 版本</h3>
        <pre className="bg-gray-50 p-2 text-xs">{JSON.stringify(payload.detectorVersions, null, 2)}</pre>
      </div>

      <div className="border-t pt-4">
        {!confirming ? (
          <button onClick={() => setConfirming(true)} className="bg-red-600 text-white px-4 py-2 rounded">
            回滚到此快照
          </button>
        ) : (
          <div className="space-x-2">
            <span className="text-red-600">确认回滚？将覆盖当前所有字典与 active LLM 配置（不可撤销，但回滚前会自动建 auto- 快照）。</span>
            <button onClick={rollback} className="bg-red-600 text-white px-4 py-2 rounded">
              确认
            </button>
            <button onClick={() => setConfirming(false)}>取消</button>
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: 手工冒烟**

```bash
npm run dev
# 浏览器：admin 登录 → /admin/snapshots → 点「创建快照」name=baseline-v1.0 → 列表出现
# 点该 snapshot → 详情页 diff 显示 0 差值（刚创建）
# 改一条字典 → 回到 /admin/snapshots → 列表出现 auto-{ts}（多 1 条）
# 进 baseline-v1.0 → 回滚 → 字典恢复
```

- [ ] **Step 4: 加 navlink 到 admin layout**

修改 `app/admin/layout.tsx` 侧栏加：

```tsx
<Link href="/admin/snapshots">M6 快照</Link>
```

- [ ] **Step 5: Commit**

```bash
git add app/admin/snapshots/ components/admin/SnapshotList.tsx components/admin/SnapshotDetailDiff.tsx app/admin/layout.tsx
git commit -m "feat(p5-task4): /admin/snapshots 列表 + 详情 + 回滚 UI（含 admin 侧栏入口）"
```

---

### Task 5: 集成测试 — 完整 round-trip（创建 → 改字典 → 回滚 → 字典恢复）

**Files:**
- Create: `tests/integration/p5_snapshot_roundtrip.test.ts`

- [ ] **Step 1: 写测试**

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { POST as CreateSnapshot } from "@/app/api/admin/snapshots/route";
import { POST as Rollback } from "@/app/api/admin/snapshots/[id]/rollback/route";
import { prisma } from "@/lib/platform/db";
import { mockAdminSession } from "@/tests/fixtures/auth";

describe("snapshot round-trip", () => {
  beforeEach(async () => {
    await prisma.dictionary.deleteMany();
    await prisma.lLMConfig.deleteMany();
    await prisma.snapshot.deleteMany();
    // seed 初始态
    await prisma.dictionary.createMany({
      data: [
        { category: "vague_word", key: "可能", value: { severity: "low" } },
        { category: "vague_word", key: "应该", value: { severity: "low" } },
      ],
    });
    await prisma.lLMConfig.create({
      data: { provider: "moonshot", model: "v1-32k", apiKeyEnc: "x", isActive: true },
    });
  });

  it("create → mutate → rollback → 状态完全恢复", async () => {
    // 1. 创建 baseline 快照
    const createReq = new Request("http://x/api/admin/snapshots", {
      method: "POST",
      headers: { ...mockAdminSession(), "Content-Type": "application/json" },
      body: JSON.stringify({ name: "baseline" }),
    });
    const createRes = await CreateSnapshot(createReq);
    const snapId = (await createRes.json()).snapshot.id;

    // 2. mutate：删一条 + 加一条
    await prisma.dictionary.deleteMany({ where: { key: "可能" } });
    await prisma.dictionary.create({ data: { category: "vague_word", key: "新增词", value: { severity: "high" } } });

    let dicts = await prisma.dictionary.findMany();
    expect(dicts.length).toBe(2); // 应该 + 新增词

    // 3. rollback
    const rbReq = new Request(`http://x/api/admin/snapshots/${snapId}/rollback`, {
      method: "POST",
      headers: mockAdminSession(),
    });
    const rbRes = await Rollback(rbReq, { params: { id: snapId } });
    expect(rbRes.status).toBe(200);

    // 4. assert：恢复到 2 条原始字典
    dicts = await prisma.dictionary.findMany();
    expect(dicts.length).toBe(2);
    const keys = dicts.map((d) => d.key).sort();
    expect(keys).toEqual(["应该", "可能"].sort());
  });
});
```

- [ ] **Step 2: 跑测试**

```bash
npx vitest run tests/integration/p5_snapshot_roundtrip
```
Expected: 1 passed.

- [ ] **Step 3: Commit**

```bash
git add tests/integration/p5_snapshot_roundtrip.test.ts
git commit -m "test(p5-task5): snapshot 创建 → mutate → 回滚 round-trip 集成测试"
```

---

## Phase B: M7 Usage（Task 6-10）

### Task 6: domain/usageAggregator.ts 纯函数

**Files:**
- Create: `lib/domain/usageAggregator.ts`
- Create: `lib/domain/usageAggregator.test.ts`

Spec ref: §5.15. 输入：`LLMCallTrace[]`（含 provider, inputTokens, outputTokens, costUSD, createdAt）；输出：按 provider 聚合的日/周/月 series。

- [ ] **Step 1: 写测试**

```typescript
import { describe, it, expect } from "vitest";
import { aggregateUsage } from "./usageAggregator";

describe("aggregateUsage", () => {
  const traces = [
    { provider: "moonshot", inputTokens: 1000, outputTokens: 200, createdAt: new Date("2026-05-01T10:00:00Z") },
    { provider: "moonshot", inputTokens: 500, outputTokens: 100, createdAt: new Date("2026-05-01T15:00:00Z") },
    { provider: "moonshot", inputTokens: 800, outputTokens: 150, createdAt: new Date("2026-05-02T09:00:00Z") },
    { provider: "openai", inputTokens: 300, outputTokens: 50, createdAt: new Date("2026-05-01T11:00:00Z") },
  ];

  it("按 provider + day 聚合", () => {
    const r = aggregateUsage(traces, { granularity: "day" });
    expect(r.providers.moonshot).toBeDefined();
    expect(r.providers.moonshot["2026-05-01"]).toEqual({ inputTokens: 1500, outputTokens: 300, calls: 2 });
    expect(r.providers.moonshot["2026-05-02"]).toEqual({ inputTokens: 800, outputTokens: 150, calls: 1 });
    expect(r.providers.openai["2026-05-01"]).toEqual({ inputTokens: 300, outputTokens: 50, calls: 1 });
  });

  it("week 聚合：5月1日(周五)与5月7日同周", () => {
    const traces2 = [
      { provider: "moonshot", inputTokens: 100, outputTokens: 10, createdAt: new Date("2026-05-01") },
      { provider: "moonshot", inputTokens: 200, outputTokens: 20, createdAt: new Date("2026-05-07") },
    ];
    const r = aggregateUsage(traces2, { granularity: "week" });
    const weeks = Object.keys(r.providers.moonshot);
    expect(weeks.length).toBe(1);
  });

  it("应用单价计算成本", () => {
    const r = aggregateUsage(traces, {
      granularity: "day",
      pricing: { moonshot: { inputPerM: 2, outputPerM: 10 }, openai: { inputPerM: 5, outputPerM: 15 } },
    });
    // moonshot 2026-05-01: input 1500 / 1e6 * 2 = 0.003, output 300 / 1e6 * 10 = 0.003 → cost 0.006
    expect(r.providers.moonshot["2026-05-01"].costRMB).toBeCloseTo(0.006, 5);
  });
});
```

- [ ] **Step 2: 实现**

```typescript
export interface Trace {
  provider: string;
  inputTokens: number;
  outputTokens: number;
  createdAt: Date;
}

export interface AggOptions {
  granularity: "day" | "week" | "month";
  pricing?: Record<string, { inputPerM: number; outputPerM: number }>;
}

export interface Bucket {
  inputTokens: number;
  outputTokens: number;
  calls: number;
  costRMB?: number;
}

export interface AggResult {
  providers: Record<string, Record<string, Bucket>>;
  totals: { inputTokens: number; outputTokens: number; calls: number; costRMB: number };
}

function bucketKey(date: Date, granularity: "day" | "week" | "month"): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  if (granularity === "day") return `${y}-${m}-${d}`;
  if (granularity === "month") return `${y}-${m}`;
  // week: ISO week start (Monday)
  const tmp = new Date(date);
  const day = tmp.getUTCDay();
  const diff = (day === 0 ? -6 : 1 - day);
  tmp.setUTCDate(tmp.getUTCDate() + diff);
  const wy = tmp.getUTCFullYear();
  const wm = String(tmp.getUTCMonth() + 1).padStart(2, "0");
  const wd = String(tmp.getUTCDate()).padStart(2, "0");
  return `${wy}-${wm}-${wd}`;
}

export function aggregateUsage(traces: Trace[], opts: AggOptions): AggResult {
  const providers: Record<string, Record<string, Bucket>> = {};
  let totalIn = 0, totalOut = 0, totalCalls = 0, totalCost = 0;

  for (const t of traces) {
    const key = bucketKey(t.createdAt, opts.granularity);
    if (!providers[t.provider]) providers[t.provider] = {};
    const bucket = providers[t.provider][key] ?? { inputTokens: 0, outputTokens: 0, calls: 0 };
    bucket.inputTokens += t.inputTokens;
    bucket.outputTokens += t.outputTokens;
    bucket.calls += 1;
    if (opts.pricing && opts.pricing[t.provider]) {
      const p = opts.pricing[t.provider];
      const cost = (t.inputTokens / 1e6) * p.inputPerM + (t.outputTokens / 1e6) * p.outputPerM;
      bucket.costRMB = (bucket.costRMB ?? 0) + cost;
      totalCost += cost;
    }
    providers[t.provider][key] = bucket;
    totalIn += t.inputTokens;
    totalOut += t.outputTokens;
    totalCalls += 1;
  }

  return {
    providers,
    totals: { inputTokens: totalIn, outputTokens: totalOut, calls: totalCalls, costRMB: totalCost },
  };
}
```

- [ ] **Step 3: 测试通过**

```bash
npx vitest run lib/domain/usageAggregator
```

- [ ] **Step 4: 边界**

加测试：空数组 → providers={}, totals 全 0；无 pricing → bucket.costRMB 为 undefined。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/usageAggregator.ts lib/domain/usageAggregator.test.ts
git commit -m "feat(p5-task6): usageAggregator 纯函数（按 provider × day/week/month 聚合 + 成本估算）"
```

---

### Task 7: pricing 配置存取 `lib/platform/pricing.ts` + API

**Files:**
- Create: `lib/platform/pricing.ts`
- Create: `lib/platform/pricing.test.ts`
- Create: `app/api/admin/usage/pricing/route.ts`

存储位置：复用 P1 的 `KVConfig` 表（`key='llm-pricing'`, `value=JSON`）。

- [ ] **Step 1: 测试**

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { getPricing, setPricing } from "./pricing";
import { prisma } from "./db";

describe("pricing", () => {
  beforeEach(async () => {
    await prisma.kVConfig.deleteMany({ where: { key: "llm-pricing" } });
  });

  it("默认空 pricing", async () => {
    const p = await getPricing();
    expect(p).toEqual({});
  });

  it("set + get round-trip", async () => {
    await setPricing({ moonshot: { inputPerM: 2.0, outputPerM: 10.0 } });
    const p = await getPricing();
    expect(p.moonshot.inputPerM).toBe(2.0);
  });
});
```

- [ ] **Step 2: 实现**

```typescript
import { prisma } from "./db";

export type Pricing = Record<string, { inputPerM: number; outputPerM: number }>;
const KEY = "llm-pricing";

export async function getPricing(): Promise<Pricing> {
  const row = await prisma.kVConfig.findUnique({ where: { key: KEY } });
  return ((row?.value as unknown as Pricing) ?? {});
}

export async function setPricing(p: Pricing): Promise<void> {
  for (const [provider, v] of Object.entries(p)) {
    if (!Number.isFinite(v.inputPerM) || v.inputPerM < 0) throw new Error(`invalid inputPerM for ${provider}`);
    if (!Number.isFinite(v.outputPerM) || v.outputPerM < 0) throw new Error(`invalid outputPerM for ${provider}`);
  }
  await prisma.kVConfig.upsert({
    where: { key: KEY },
    create: { key: KEY, value: p as object },
    update: { value: p as object },
  });
}
```

- [ ] **Step 3: API**

`app/api/admin/usage/pricing/route.ts`：

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { getPricing, setPricing } from "@/lib/platform/pricing";

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ pricing: await getPricing() });
}

export async function PUT(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (typeof body.pricing !== "object" || body.pricing === null) {
    return NextResponse.json({ error: "pricing must be object" }, { status: 400 });
  }
  try {
    await setPricing(body.pricing);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 4: 测试通过 + commit**

```bash
npx vitest run lib/platform/pricing
git add lib/platform/pricing.ts lib/platform/pricing.test.ts app/api/admin/usage/pricing/
git commit -m "feat(p5-task7): pricing KV 存取 + /api/admin/usage/pricing"
```

---

### Task 8: API aggregate + topRuns

**Files:**
- Create: `app/api/admin/usage/aggregate/route.ts`
- Create: `app/api/admin/usage/topRuns/route.ts`

- [ ] **Step 1: aggregate route**

`app/api/admin/usage/aggregate/route.ts`：

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";
import { getPricing } from "@/lib/platform/pricing";
import { aggregateUsage } from "@/lib/domain/usageAggregator";

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const granularityRaw = searchParams.get("granularity") ?? "day";
  const granularity = (["day", "week", "month"].includes(granularityRaw) ? granularityRaw : "day") as
    | "day" | "week" | "month";
  const sinceParam = searchParams.get("since");
  const since = sinceParam ? new Date(sinceParam) : new Date(Date.now() - 30 * 24 * 3600 * 1000);

  const traces = await prisma.lLMCallTrace.findMany({
    where: { createdAt: { gte: since } },
    select: { provider: true, inputTokens: true, outputTokens: true, createdAt: true },
    take: 100_000,
  });
  const pricing = await getPricing();
  const result = aggregateUsage(traces, { granularity, pricing });
  return NextResponse.json(result);
}
```

- [ ] **Step 2: topRuns**

`app/api/admin/usage/topRuns/route.ts`：

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";
import { getPricing } from "@/lib/platform/pricing";

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const pricing = await getPricing();

  const runs = await prisma.detectionRun.findMany({
    select: {
      id: true,
      userId: true,
      createdAt: true,
      llmCallTraces: { select: { provider: true, inputTokens: true, outputTokens: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 1000,
  });

  const scored = runs.map((r) => {
    let totalCost = 0;
    let totalTokens = 0;
    for (const t of r.llmCallTraces) {
      totalTokens += t.inputTokens + t.outputTokens;
      const p = pricing[t.provider];
      if (p) {
        totalCost += (t.inputTokens / 1e6) * p.inputPerM + (t.outputTokens / 1e6) * p.outputPerM;
      }
    }
    return { id: r.id, userId: r.userId, createdAt: r.createdAt, totalTokens, totalCost };
  });
  scored.sort((a, b) => b.totalCost - a.totalCost);
  return NextResponse.json({ runs: scored.slice(0, 10) });
}
```

- [ ] **Step 3: 集成测试**

`tests/integration/p5_usage_api.test.ts`（精简）：

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { GET as Aggregate } from "@/app/api/admin/usage/aggregate/route";
import { prisma } from "@/lib/platform/db";
import { mockAdminSession } from "@/tests/fixtures/auth";

describe("usage aggregate", () => {
  beforeEach(async () => {
    await prisma.lLMCallTrace.deleteMany();
  });
  it("空数据返回 providers={}", async () => {
    const req = new Request("http://x/api/admin/usage/aggregate?granularity=day", { headers: mockAdminSession() });
    const r = await Aggregate(req);
    const body = await r.json();
    expect(body.providers).toEqual({});
  });
});
```

- [ ] **Step 4: 跑测试**

```bash
npx vitest run tests/integration/p5_usage_api
```

- [ ] **Step 5: Commit**

```bash
git add app/api/admin/usage/aggregate/ app/api/admin/usage/topRuns/ tests/integration/p5_usage_api.test.ts
git commit -m "feat(p5-task8): /api/admin/usage/aggregate + topRuns（聚合 + TOP 10 expensive）"
```

---

### Task 9: UI `app/admin/usage/page.tsx` + chart 组件

**Files:**
- Create: `app/admin/usage/page.tsx`
- Create: `components/admin/UsageChart.tsx`
- Create: `components/admin/PricingForm.tsx`
- Create: `components/admin/TopRunsTable.tsx`

依赖：recharts（如未装则 `npm i recharts`）。

- [ ] **Step 1: 装依赖**

```bash
npm i recharts
```

- [ ] **Step 2: 页面**

`app/admin/usage/page.tsx`：

```typescript
import { UsageChart } from "@/components/admin/UsageChart";
import { PricingForm } from "@/components/admin/PricingForm";
import { TopRunsTable } from "@/components/admin/TopRunsTable";

export default function UsagePage() {
  return (
    <div className="p-6 space-y-8">
      <h1 className="text-2xl font-bold">用量与成本</h1>
      <section>
        <h2 className="text-xl font-semibold mb-2">Token 用量趋势（按 provider）</h2>
        <UsageChart />
      </section>
      <section>
        <h2 className="text-xl font-semibold mb-2">单价配置</h2>
        <PricingForm />
      </section>
      <section>
        <h2 className="text-xl font-semibold mb-2">TOP 10 expensive runs</h2>
        <TopRunsTable />
      </section>
    </div>
  );
}
```

`components/admin/UsageChart.tsx`：

```typescript
"use client";
import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from "recharts";

export function UsageChart() {
  const [granularity, setGranularity] = useState<"day" | "week" | "month">("day");
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetch(`/api/admin/usage/aggregate?granularity=${granularity}`)
      .then((r) => r.json())
      .then(setData);
  }, [granularity]);

  if (!data) return <div>加载中…</div>;

  // 转换为 recharts 友好格式：[{ date, moonshot, openai, ... }]
  const allDates = new Set<string>();
  for (const p of Object.values(data.providers ?? {})) {
    for (const k of Object.keys(p as object)) allDates.add(k);
  }
  const chartData = Array.from(allDates)
    .sort()
    .map((date) => {
      const row: Record<string, any> = { date };
      for (const [provider, buckets] of Object.entries(data.providers)) {
        row[provider] = (buckets as any)[date]?.inputTokens + (buckets as any)[date]?.outputTokens || 0;
      }
      return row;
    });

  const colors = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444"];
  const providers = Object.keys(data.providers ?? {});

  return (
    <div>
      <div className="space-x-2 mb-2">
        {(["day", "week", "month"] as const).map((g) => (
          <button
            key={g}
            onClick={() => setGranularity(g)}
            className={granularity === g ? "font-bold" : ""}
          >
            {g}
          </button>
        ))}
      </div>
      <div className="h-64">
        <ResponsiveContainer>
          <LineChart data={chartData}>
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip />
            <Legend />
            {providers.map((p, i) => (
              <Line key={p} type="monotone" dataKey={p} stroke={colors[i % colors.length]} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 text-sm text-gray-600">
        合计：{data.totals?.inputTokens ?? 0} input + {data.totals?.outputTokens ?? 0} output
        ={" "}
        {((data.totals?.inputTokens ?? 0) + (data.totals?.outputTokens ?? 0)).toLocaleString()} tokens；
        估算成本 ≈ ¥{(data.totals?.costRMB ?? 0).toFixed(2)}
      </div>
    </div>
  );
}
```

`components/admin/PricingForm.tsx`：

```typescript
"use client";
import { useEffect, useState } from "react";

interface PricingMap {
  [provider: string]: { inputPerM: number; outputPerM: number };
}

export function PricingForm() {
  const [pricing, setPricing] = useState<PricingMap>({});
  const [newProv, setNewProv] = useState("");

  useEffect(() => {
    fetch("/api/admin/usage/pricing")
      .then((r) => r.json())
      .then((r) => setPricing(r.pricing ?? {}));
  }, []);

  function update(prov: string, field: "inputPerM" | "outputPerM", v: string) {
    setPricing({ ...pricing, [prov]: { ...pricing[prov], [field]: parseFloat(v) || 0 } });
  }

  function add() {
    if (!newProv.trim()) return;
    setPricing({ ...pricing, [newProv]: { inputPerM: 0, outputPerM: 0 } });
    setNewProv("");
  }

  function remove(prov: string) {
    const { [prov]: _, ...rest } = pricing;
    setPricing(rest);
  }

  async function save() {
    const r = await fetch("/api/admin/usage/pricing", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pricing }),
    });
    if (!r.ok) return alert((await r.json()).error);
    alert("已保存");
  }

  return (
    <div>
      <table className="text-sm">
        <thead className="bg-gray-100">
          <tr>
            <th className="p-2">Provider</th>
            <th className="p-2">Input ¥/M token</th>
            <th className="p-2">Output ¥/M token</th>
            <th className="p-2">删除</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(pricing).map(([prov, v]) => (
            <tr key={prov} className="border-b">
              <td className="p-2">{prov}</td>
              <td className="p-2">
                <input
                  type="number"
                  step="0.001"
                  className="border p-1 w-24"
                  value={v.inputPerM}
                  onChange={(e) => update(prov, "inputPerM", e.target.value)}
                />
              </td>
              <td className="p-2">
                <input
                  type="number"
                  step="0.001"
                  className="border p-1 w-24"
                  value={v.outputPerM}
                  onChange={(e) => update(prov, "outputPerM", e.target.value)}
                />
              </td>
              <td className="p-2">
                <button onClick={() => remove(prov)} className="text-red-600">
                  删
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-2 space-x-2">
        <input
          className="border p-1"
          placeholder="新 provider"
          value={newProv}
          onChange={(e) => setNewProv(e.target.value)}
        />
        <button onClick={add} className="bg-gray-200 px-2">
          +
        </button>
        <button onClick={save} className="bg-blue-600 text-white px-4 py-1 rounded">
          保存
        </button>
      </div>
    </div>
  );
}
```

`components/admin/TopRunsTable.tsx`：

```typescript
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

export function TopRunsTable() {
  const [runs, setRuns] = useState<any[]>([]);
  useEffect(() => {
    fetch("/api/admin/usage/topRuns")
      .then((r) => r.json())
      .then((r) => setRuns(r.runs ?? []));
  }, []);
  return (
    <table className="w-full text-sm">
      <thead className="bg-gray-100">
        <tr>
          <th className="p-2 text-left">Run ID</th>
          <th className="p-2 text-left">User</th>
          <th className="p-2 text-left">Tokens</th>
          <th className="p-2 text-left">¥</th>
          <th className="p-2 text-left">时间</th>
        </tr>
      </thead>
      <tbody>
        {runs.map((r) => (
          <tr key={r.id} className="border-b">
            <td className="p-2">
              <Link href={`/admin/runlogs/${r.id}`} className="text-blue-600">
                {r.id.slice(0, 8)}
              </Link>
            </td>
            <td className="p-2">{r.userId.slice(0, 8)}</td>
            <td className="p-2">{r.totalTokens.toLocaleString()}</td>
            <td className="p-2">¥{r.totalCost.toFixed(2)}</td>
            <td className="p-2">{new Date(r.createdAt).toLocaleString()}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
```

- [ ] **Step 3: 加 navlink**

修改 `app/admin/layout.tsx`：加 `<Link href="/admin/usage">M7 用量</Link>`。

- [ ] **Step 4: 手工冒烟**

```bash
npm run dev
# admin 登录 → /admin/usage → 看到三块：chart（空也无报错）、pricing 表、TOP 10
# 加一行 moonshot input=2 output=10 → 保存 → 刷新仍在
```

- [ ] **Step 5: Commit**

```bash
git add app/admin/usage/ components/admin/UsageChart.tsx components/admin/PricingForm.tsx components/admin/TopRunsTable.tsx app/admin/layout.tsx package.json package-lock.json
git commit -m "feat(p5-task9): /admin/usage 页面 + UsageChart/PricingForm/TopRunsTable + 安装 recharts"
```

---

### Task 10: 异常告警（单次 token 超阈值高亮）

**Files:**
- Modify: `lib/platform/notifier.ts`（如不存在则创建简单 console.warn 实现）
- Modify: `lib/platform/llm.ts`（在 trace 写入后，如 totalTokens 超阈值则调 notifier）
- Modify: `app/admin/runlogs/[id]/page.tsx`（运行详情页 trace 行带高亮）

阈值：从 KVConfig `key='usage-token-threshold'` 读取，默认 50_000 tokens/call。

- [ ] **Step 1: notifier 接口（如缺）**

`lib/platform/notifier.ts`：

```typescript
export interface NotifyEvent {
  type: "high_token_usage" | "rollback" | "error";
  payload: Record<string, unknown>;
}

export async function notify(ev: NotifyEvent): Promise<void> {
  // v1：仅 console.warn；v2 可换为 webhook/邮件
  console.warn("[notifier]", ev.type, JSON.stringify(ev.payload));
}
```

- [ ] **Step 2: llm.ts 在 trace 后挂钩**

伪代码（融合 P1 已有 llm 调用尾部）：

```typescript
// 在 prisma.lLMCallTrace.create 之后
const threshold = await prisma.kVConfig.findUnique({ where: { key: "usage-token-threshold" } });
const limit = (threshold?.value as { limit?: number })?.limit ?? 50_000;
if (inputTokens + outputTokens > limit) {
  await notify({
    type: "high_token_usage",
    payload: { provider, model, total: inputTokens + outputTokens, limit, runId },
  });
}
```

- [ ] **Step 3: runlog 详情高亮**

修改 `app/admin/runlogs/[id]/page.tsx`，在 trace table 的 td 加 className：

```tsx
<td className={t.inputTokens + t.outputTokens > 50000 ? "bg-yellow-100" : ""}>
  {t.inputTokens + t.outputTokens}
</td>
```

- [ ] **Step 4: 手工冒烟（mock 50001 token trace）**

```bash
psql $DATABASE_URL -c "INSERT INTO \"LLMCallTrace\"(id, provider, model, \"inputTokens\", \"outputTokens\", \"runId\", \"createdAt\") VALUES (gen_random_uuid(), 'moonshot', 'v1-32k', 30000, 25000, (SELECT id FROM \"DetectionRun\" LIMIT 1), now());"
# 进 /admin/runlogs/{id} 应见 55000 行黄底高亮
```

- [ ] **Step 5: Commit**

```bash
git add lib/platform/notifier.ts lib/platform/llm.ts app/admin/runlogs/
git commit -m "feat(p5-task10): 单次 token 超阈值告警 notifier hook + 详情页高亮"
```

---

## Phase C: M8 Maintenance（Task 11-15）

### Task 11: cleanupPolicy.ts 纯函数

**Files:**
- Create: `lib/domain/cleanupPolicy.ts`
- Create: `lib/domain/cleanupPolicy.test.ts`

Spec ref: §5.16. 纯函数：输入 cutoffDays → 输出删除谓词 + 文件清单。

- [ ] **Step 1: 测试**

```typescript
import { describe, it, expect } from "vitest";
import { computeCutoff, partitionForCleanup } from "./cleanupPolicy";

describe("cleanupPolicy", () => {
  it("computeCutoff 90 天前 = 1970-01-01 + (now - 90d)", () => {
    const now = new Date("2026-05-01T00:00:00Z");
    const cutoff = computeCutoff(90, now);
    expect(cutoff.toISOString()).toBe("2026-01-31T00:00:00.000Z");
  });

  it("partitionForCleanup 切分", () => {
    const runs = [
      { id: "r1", createdAt: new Date("2026-01-01"), uploadedFileId: "f1" },
      { id: "r2", createdAt: new Date("2026-04-01"), uploadedFileId: "f2" },
    ];
    const cutoff = new Date("2026-02-01");
    const r = partitionForCleanup(runs, cutoff);
    expect(r.toDelete.length).toBe(1);
    expect(r.toDelete[0].id).toBe("r1");
    expect(r.fileIdsToDelete).toEqual(["f1"]);
  });
});
```

- [ ] **Step 2: 实现**

```typescript
export function computeCutoff(days: number, now: Date = new Date()): Date {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}

export interface RunRecord {
  id: string;
  createdAt: Date;
  uploadedFileId: string | null;
}

export function partitionForCleanup(
  runs: RunRecord[],
  cutoff: Date,
): { toDelete: RunRecord[]; fileIdsToDelete: string[] } {
  const toDelete = runs.filter((r) => r.createdAt < cutoff);
  const fileIdsToDelete = toDelete.map((r) => r.uploadedFileId).filter((x): x is string => !!x);
  return { toDelete, fileIdsToDelete };
}
```

- [ ] **Step 3: 测试通过 + commit**

```bash
npx vitest run lib/domain/cleanupPolicy
git add lib/domain/cleanupPolicy.ts lib/domain/cleanupPolicy.test.ts
git commit -m "feat(p5-task11): cleanupPolicy 纯函数（cutoff 计算 + run/file 切分）"
```

---

### Task 12: API cleanup + diskUsage

**Files:**
- Create: `app/api/admin/maintenance/cleanup/route.ts`
- Create: `app/api/admin/maintenance/diskUsage/route.ts`

- [ ] **Step 1: cleanup**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";
import { getStorage } from "@/lib/platform/storage";
import { computeCutoff, partitionForCleanup } from "@/lib/domain/cleanupPolicy";
import { logger } from "@/lib/platform/logger";

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const days = Math.max(1, Math.min(3650, Number(body.days ?? 90)));
  const cutoff = computeCutoff(days);

  const runs = await prisma.detectionRun.findMany({
    where: { createdAt: { lt: cutoff } },
    select: { id: true, createdAt: true, uploadedFileId: true },
  });

  const { toDelete, fileIdsToDelete } = partitionForCleanup(runs, cutoff);

  // 1. 删存储
  const storage = getStorage();
  let storageDeleted = 0;
  for (const fid of fileIdsToDelete) {
    try {
      const file = await prisma.uploadedFile.findUnique({ where: { id: fid } });
      if (file?.storageKey) {
        await storage.delete(file.storageKey);
        storageDeleted++;
      }
    } catch (e) {
      logger.warn("cleanup: storage delete failed", { fid, error: String(e) });
    }
  }

  // 2. 删 DB
  const runIds = toDelete.map((r) => r.id);
  const deleteRunsResult = await prisma.detectionRun.deleteMany({ where: { id: { in: runIds } } });
  const deleteFilesResult = await prisma.uploadedFile.deleteMany({ where: { id: { in: fileIdsToDelete } } });

  return NextResponse.json({
    cutoffDate: cutoff.toISOString(),
    runsDeleted: deleteRunsResult.count,
    filesDeleted: deleteFilesResult.count,
    storageObjectsDeleted: storageDeleted,
  });
}
```

- [ ] **Step 2: diskUsage**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";
import fs from "node:fs/promises";
import path from "node:path";

async function dirSize(dir: string): Promise<{ bytes: number; count: number }> {
  let bytes = 0, count = 0;
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        const sub = await dirSize(p);
        bytes += sub.bytes;
        count += sub.count;
      } else {
        const stat = await fs.stat(p);
        bytes += stat.size;
        count++;
      }
    }
  } catch {
    /* ignore */
  }
  return { bytes, count };
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const uploads = await dirSize(path.resolve(process.cwd(), "uploads"));
  const logs = await dirSize(path.resolve(process.cwd(), "logs/runs"));
  const scratch = await dirSize(path.resolve(process.cwd(), ".scratch"));

  const [runs, files] = await Promise.all([
    prisma.detectionRun.count(),
    prisma.uploadedFile.count(),
  ]);

  return NextResponse.json({
    uploads,
    logs,
    scratch,
    db: { detectionRuns: runs, uploadedFiles: files },
  });
}
```

- [ ] **Step 3: 测试**

`tests/integration/p5_maintenance_api.test.ts`：

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { POST as Cleanup } from "@/app/api/admin/maintenance/cleanup/route";
import { prisma } from "@/lib/platform/db";
import { mockAdminSession } from "@/tests/fixtures/auth";

describe("cleanup", () => {
  beforeEach(async () => {
    await prisma.detectionRun.deleteMany();
    await prisma.uploadedFile.deleteMany();
  });
  it("删除 91 天前的 run", async () => {
    const old = new Date(Date.now() - 91 * 24 * 3600 * 1000);
    const recent = new Date(Date.now() - 5 * 24 * 3600 * 1000);
    const f1 = await prisma.uploadedFile.create({ data: { storageKey: "k1", originalName: "a.docx", sizeBytes: 100, userId: "u1" } });
    const f2 = await prisma.uploadedFile.create({ data: { storageKey: "k2", originalName: "b.docx", sizeBytes: 100, userId: "u1" } });
    await prisma.detectionRun.create({ data: { id: "r1", userId: "u1", uploadedFileId: f1.id, createdAt: old, status: "done" } });
    await prisma.detectionRun.create({ data: { id: "r2", userId: "u1", uploadedFileId: f2.id, createdAt: recent, status: "done" } });

    const req = new Request("http://x/api/admin/maintenance/cleanup", {
      method: "POST",
      headers: { ...mockAdminSession(), "Content-Type": "application/json" },
      body: JSON.stringify({ days: 90 }),
    });
    const res = await Cleanup(req);
    const body = await res.json();
    expect(body.runsDeleted).toBe(1);

    const remaining = await prisma.detectionRun.findMany();
    expect(remaining.length).toBe(1);
    expect(remaining[0].id).toBe("r2");
  });
});
```

- [ ] **Step 4: 跑测试**

```bash
npx vitest run tests/integration/p5_maintenance_api
```

- [ ] **Step 5: Commit**

```bash
git add app/api/admin/maintenance/cleanup/ app/api/admin/maintenance/diskUsage/ tests/integration/p5_maintenance_api.test.ts
git commit -m "feat(p5-task12): /api/admin/maintenance/cleanup（90天默认）+ diskUsage"
```

---

### Task 13: backup.ts + export API

**Files:**
- Create: `lib/platform/backup.ts`
- Create: `lib/platform/backup.test.ts`
- Create: `app/api/admin/maintenance/export/route.ts`

实现：调 `pg_dump` 到临时目录 + tar uploads/ → 写到 `backups/{ts}.zip`，返回签名 URL（v1 用 `signed-{token}` 一次性临时 URL via 内存 map，1 小时过期；v2 切 S3 presigned）。

- [ ] **Step 1: backup.ts**

```typescript
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";

const TEMP_TOKENS = new Map<string, { filePath: string; expiresAt: number }>();

export async function createBackupZip(opts: {
  databaseUrl: string;
  uploadsDir: string;
  outputDir: string;
}): Promise<{ filePath: string; sizeBytes: number }> {
  await fs.mkdir(opts.outputDir, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const dumpPath = path.join(opts.outputDir, `db-${ts}.sql`);
  const zipPath = path.join(opts.outputDir, `backup-${ts}.zip`);

  // 1. pg_dump
  await new Promise<void>((resolve, reject) => {
    const child = spawn("pg_dump", ["-Fc", "-f", dumpPath, opts.databaseUrl], { stdio: "inherit" });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`pg_dump exit ${code}`))));
    child.on("error", reject);
  });

  // 2. zip db dump + uploads
  const args = ["-r", zipPath, dumpPath];
  try {
    await fs.access(opts.uploadsDir);
    args.push(opts.uploadsDir);
  } catch {
    /* uploads dir missing — skip */
  }
  await new Promise<void>((resolve, reject) => {
    const child = spawn("zip", args, { stdio: "inherit" });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`zip exit ${code}`))));
    child.on("error", reject);
  });

  await fs.unlink(dumpPath).catch(() => {});
  const stat = await fs.stat(zipPath);
  return { filePath: zipPath, sizeBytes: stat.size };
}

export function issueDownloadToken(filePath: string, ttlMs = 3600_000): string {
  const token = randomBytes(16).toString("hex");
  TEMP_TOKENS.set(token, { filePath, expiresAt: Date.now() + ttlMs });
  // 简单 GC：剔除过期
  for (const [t, v] of TEMP_TOKENS) {
    if (v.expiresAt < Date.now()) TEMP_TOKENS.delete(t);
  }
  return token;
}

export function consumeToken(token: string): string | null {
  const v = TEMP_TOKENS.get(token);
  if (!v || v.expiresAt < Date.now()) return null;
  return v.filePath;
}
```

- [ ] **Step 2: export route + 下载 route**

`app/api/admin/maintenance/export/route.ts`：

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { createBackupZip, issueDownloadToken } from "@/lib/platform/backup";
import path from "node:path";
import { config } from "@/lib/platform/config";

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const result = await createBackupZip({
    databaseUrl: config.databaseUrl,
    uploadsDir: path.resolve(process.cwd(), "uploads"),
    outputDir: path.resolve(process.cwd(), "backups"),
  });
  const token = issueDownloadToken(result.filePath);
  const url = `/api/admin/maintenance/download/${token}`;
  return NextResponse.json({ url, sizeBytes: result.sizeBytes, expiresInMs: 3600_000 });
}
```

`app/api/admin/maintenance/download/[token]/route.ts`：

```typescript
import { NextRequest, NextResponse } from "next/server";
import { consumeToken } from "@/lib/platform/backup";
import fs from "node:fs";
import path from "node:path";

export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  const filePath = consumeToken(params.token);
  if (!filePath) return NextResponse.json({ error: "expired or invalid" }, { status: 404 });
  const stream = fs.createReadStream(filePath);
  return new NextResponse(stream as any, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${path.basename(filePath)}"`,
    },
  });
}
```

- [ ] **Step 3: 测试（仅 unit，不实测 pg_dump）**

`lib/platform/backup.test.ts`：

```typescript
import { describe, it, expect } from "vitest";
import { issueDownloadToken, consumeToken } from "./backup";

describe("token", () => {
  it("issue + consume", () => {
    const t = issueDownloadToken("/tmp/x.zip");
    expect(consumeToken(t)).toBe("/tmp/x.zip");
  });
  it("expired", () => {
    const t = issueDownloadToken("/tmp/x.zip", 1);
    return new Promise<void>((resolve) =>
      setTimeout(() => {
        expect(consumeToken(t)).toBeNull();
        resolve();
      }, 50),
    );
  });
});
```

- [ ] **Step 4: 跑测试**

```bash
npx vitest run lib/platform/backup
```

- [ ] **Step 5: Commit**

```bash
git add lib/platform/backup.ts lib/platform/backup.test.ts app/api/admin/maintenance/export/ app/api/admin/maintenance/download/
git commit -m "feat(p5-task13): backup zip 创建 + 一次性签名下载链接"
```

---

### Task 14: clear .scratch/ API

**Files:**
- Create: `app/api/admin/maintenance/clearScratch/route.ts`

- [ ] **Step 1: 实现**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import fs from "node:fs/promises";
import path from "node:path";

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const dir = path.resolve(process.cwd(), ".scratch");
  let deleted = 0;
  try {
    const entries = await fs.readdir(dir);
    for (const e of entries) {
      if (e === ".gitkeep") continue;
      await fs.rm(path.join(dir, e), { recursive: true, force: true });
      deleted++;
    }
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
  return NextResponse.json({ deleted });
}
```

- [ ] **Step 2-4 略（与 Task 12 同模式）**

- [ ] **Step 5: Commit**

```bash
git add app/api/admin/maintenance/clearScratch/
git commit -m "feat(p5-task14): /api/admin/maintenance/clearScratch（保留 .gitkeep）"
```

---

### Task 15: UI `app/admin/maintenance/page.tsx`

**Files:**
- Create: `app/admin/maintenance/page.tsx`
- Create: `components/admin/MaintenancePanel.tsx`

- [ ] **Step 1: page**

```typescript
import { MaintenancePanel } from "@/components/admin/MaintenancePanel";

export default function MaintenancePage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">维护</h1>
      <MaintenancePanel />
    </div>
  );
}
```

- [ ] **Step 2: panel**

`components/admin/MaintenancePanel.tsx`：

```typescript
"use client";
import { useEffect, useState } from "react";

export function MaintenancePanel() {
  const [usage, setUsage] = useState<any>(null);
  const [days, setDays] = useState(90);
  const [busy, setBusy] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  async function load() {
    const r = await fetch("/api/admin/maintenance/diskUsage").then((r) => r.json());
    setUsage(r);
  }
  useEffect(() => {
    load();
  }, []);

  async function cleanup() {
    if (!confirm(`确认删除 ${days} 天前的 DetectionRun + UploadedFile？`)) return;
    setBusy("cleanup");
    const r = await fetch("/api/admin/maintenance/cleanup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ days }),
    });
    const body = await r.json();
    alert(`已删除：${body.runsDeleted} runs / ${body.filesDeleted} files / ${body.storageObjectsDeleted} 对象`);
    setBusy(null);
    await load();
  }

  async function exportZip() {
    if (!confirm("将执行 pg_dump + 打包 uploads/，可能需要几分钟，确认？")) return;
    setBusy("export");
    const r = await fetch("/api/admin/maintenance/export", { method: "POST" });
    const body = await r.json();
    if (!r.ok) {
      alert(body.error);
      setBusy(null);
      return;
    }
    setDownloadUrl(body.url);
    setBusy(null);
  }

  async function clearScratch() {
    if (!confirm("清空 .scratch/ ？")) return;
    setBusy("scratch");
    const r = await fetch("/api/admin/maintenance/clearScratch", { method: "POST" });
    const body = await r.json();
    alert(`已删除 ${body.deleted} 个条目`);
    setBusy(null);
    await load();
  }

  if (!usage) return <div>加载中…</div>;

  function fmt(b: number) {
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 ** 3) return `${(b / 1024 / 1024).toFixed(1)} MB`;
    return `${(b / 1024 ** 3).toFixed(2)} GB`;
  }

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-lg font-bold mb-2">磁盘使用</h2>
        <table className="text-sm">
          <tbody>
            <tr>
              <td className="pr-4">uploads/</td>
              <td>{fmt(usage.uploads.bytes)} / {usage.uploads.count} 文件</td>
            </tr>
            <tr>
              <td className="pr-4">logs/runs/</td>
              <td>{fmt(usage.logs.bytes)} / {usage.logs.count} 文件</td>
            </tr>
            <tr>
              <td className="pr-4">.scratch/</td>
              <td>{fmt(usage.scratch.bytes)} / {usage.scratch.count} 文件</td>
            </tr>
            <tr>
              <td className="pr-4">DB DetectionRun</td>
              <td>{usage.db.detectionRuns} 条</td>
            </tr>
            <tr>
              <td className="pr-4">DB UploadedFile</td>
              <td>{usage.db.uploadedFiles} 条</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2 className="text-lg font-bold mb-2">清理过期数据</h2>
        <div className="space-x-2">
          <label>
            天数：
            <input
              type="number"
              className="border p-1 w-20"
              value={days}
              onChange={(e) => setDays(parseInt(e.target.value) || 90)}
            />
          </label>
          <button onClick={cleanup} disabled={busy !== null} className="bg-red-600 text-white px-4 py-2 rounded">
            {busy === "cleanup" ? "清理中…" : `清理 ${days} 天前数据`}
          </button>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-bold mb-2">导出全量备份</h2>
        <button onClick={exportZip} disabled={busy !== null} className="bg-blue-600 text-white px-4 py-2 rounded">
          {busy === "export" ? "打包中…" : "导出 zip"}
        </button>
        {downloadUrl && (
          <div className="mt-2">
            <a href={downloadUrl} className="text-blue-600 underline">
              下载（链接 1 小时内有效）
            </a>
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-bold mb-2">清空 .scratch/</h2>
        <button onClick={clearScratch} disabled={busy !== null} className="bg-gray-600 text-white px-4 py-2 rounded">
          {busy === "scratch" ? "清理中…" : "清空"}
        </button>
      </section>
    </div>
  );
}
```

- [ ] **Step 3: 加 navlink**

修改 `app/admin/layout.tsx`：加 `<Link href="/admin/maintenance">M8 维护</Link>`。

- [ ] **Step 4: 手工冒烟**

```bash
npm run dev
# 进 /admin/maintenance → 看到磁盘表 + 三个操作按钮
# 点「清理 90 天前」（应用上 0 数据，验证不报错）
# 点「清空 .scratch/」（验证）
```

- [ ] **Step 5: Commit**

```bash
git add app/admin/maintenance/ components/admin/MaintenancePanel.tsx app/admin/layout.tsx
git commit -m "feat(p5-task15): /admin/maintenance 页面 + MaintenancePanel"
```

---

## Phase D: Health endpoint + 生产 env（Task 16-18）

### Task 16: `/api/health` endpoint

**Files:**
- Create: `app/api/health/route.ts`
- Create: `tests/integration/p5_health.test.ts`

Spec ref: §6.5（部署工件之一）。

- [ ] **Step 1: 失败测试**

```typescript
import { describe, it, expect } from "vitest";
import { GET } from "@/app/api/health/route";

describe("/api/health", () => {
  it("DB 可达 → 200", async () => {
    const r = await GET(new Request("http://x/api/health"));
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.status).toBe("ok");
    expect(typeof body.userCount).toBe("number");
    expect(typeof body.uptimeSec).toBe("number");
  });
});
```

- [ ] **Step 2: 实现**

```typescript
import { NextResponse } from "next/server";
import { prisma } from "@/lib/platform/db";

const startedAt = Date.now();

export async function GET(_req: Request) {
  try {
    const userCount = await prisma.user.count();
    return NextResponse.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      userCount,
    });
  } catch (e) {
    return NextResponse.json(
      { status: "error", error: String(e) },
      { status: 503 },
    );
  }
}
```

- [ ] **Step 3: 测试通过**

```bash
npx vitest run tests/integration/p5_health
```

- [ ] **Step 4: 边界**

加测试：mock prisma.user.count 抛错 → 503。

- [ ] **Step 5: Commit**

```bash
git add app/api/health/ tests/integration/p5_health.test.ts
git commit -m "feat(p5-task16): /api/health endpoint（DB 检查 + 200/503）"
```

---

### Task 17: `.env.production.example` + config 校验

**Files:**
- Create: `.env.production.example`
- Modify: `lib/platform/config.ts`（确保 NODE_ENV=production 时校验更严，例如禁止默认 secret）

- [ ] **Step 1: 写 .env.production.example**

```dotenv
# === 数据库 ===
# 生产 Postgres，由 docker-compose 内部网络解析；如外部 DB 改 host
DATABASE_URL=postgresql://docscorer:CHANGE_ME_STRONG_PASSWORD@postgres:5432/docscorer?schema=public&sslmode=disable

# === Auth ===
# 必须用 openssl rand -base64 32 生成，禁止使用样例值
NEXTAUTH_SECRET=CHANGE_ME_TO_RANDOM_BASE64_32
NEXTAUTH_URL=https://your-host.example.com

# === LLM ===
# 默认 active provider，可在 admin 端覆盖
MOONSHOT_API_KEY=sk-CHANGE_ME
LLM_DEFAULT_PROVIDER=moonshot
LLM_DEFAULT_MODEL=moonshot-v1-32k

# === LLM key 加密 master key ===
# 用于 admin 在 M3 LLM 配置页保存 apiKey 时加密落库
# openssl rand -hex 32 生成
LLM_KEY_MASTER=CHANGE_ME_HEX_64

# === Postgres （docker-compose 内部使用，须与 DATABASE_URL 一致）===
POSTGRES_USER=docscorer
POSTGRES_PASSWORD=CHANGE_ME_STRONG_PASSWORD
POSTGRES_DB=docscorer

# === 上传上限（单文件 MB，含安全余量）===
UPLOAD_MAX_MB=10

# === 其它 ===
NODE_ENV=production
LOG_LEVEL=info
TZ=Asia/Shanghai
```

- [ ] **Step 2: config.ts 加严格校验**

在 `lib/platform/config.ts` 的 schema 中加（如 P1 已用 zod）：

```typescript
// 在 production 下校验
if (env.NODE_ENV === "production") {
  if (env.NEXTAUTH_SECRET.startsWith("CHANGE_ME") || env.NEXTAUTH_SECRET.length < 32) {
    throw new Error("Production NEXTAUTH_SECRET must be a strong secret");
  }
  if (env.LLM_KEY_MASTER && (env.LLM_KEY_MASTER.startsWith("CHANGE_ME") || env.LLM_KEY_MASTER.length < 32)) {
    throw new Error("Production LLM_KEY_MASTER must be 32+ hex chars");
  }
  if (env.DATABASE_URL.includes("CHANGE_ME")) {
    throw new Error("Production DATABASE_URL placeholder not replaced");
  }
}
```

- [ ] **Step 3: .gitignore**

```bash
# 加到 .gitignore
.env.production
backups/
```

- [ ] **Step 4: tsc & test**

```bash
npx tsc --noEmit
npx vitest run lib/platform/config
```

- [ ] **Step 5: Commit**

```bash
git add .env.production.example .gitignore lib/platform/config.ts
git commit -m "chore(p5-task17): .env.production.example + production env 严格校验"
```

---

### Task 18: `.dockerignore`

**Files:**
- Create: `.dockerignore`

- [ ] **Step 1: 完整文件**

```
# ===== .dockerignore =====
# Build/runtime artifacts
node_modules
.next
dist
out
*.log
.env
.env.local
.env.production
.env.development

# Git/CI
.git
.github
.gitignore

# Tests / dev
tests
**/*.test.ts
**/*.test.tsx
.vscode
.idea

# Docs（构建镜像不需要）
docs
*.md
!README.md

# Sample data（运行时按需挂卷）
samples

# Dev artifacts
.scratch
uploads
backups
logs
prisma/dev.db*
```

- [ ] **Step 2: Commit**

```bash
git add .dockerignore
git commit -m "chore(p5-task18): .dockerignore 裁剪构建上下文"
```

---

## Phase E: Docker / Nginx / DEPLOY.md（Task 19-23）

### Task 19: Dockerfile（多阶段）

**Files:**
- Create: `Dockerfile`

- [ ] **Step 1: 完整文件**

```dockerfile
# syntax=docker/dockerfile:1.6

# ============== Stage 1: deps ==============
FROM node:20-bookworm-slim AS deps
WORKDIR /app

# 系统依赖：openssl 给 prisma；pg-client 给 backup pg_dump；zip 给 backup
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl postgresql-client zip ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# 仅复制 lockfile 以最大化缓存
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

# ============== Stage 2: build ==============
FROM node:20-bookworm-slim AS build
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

# 复制 deps 阶段产物
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/prisma ./prisma

# 复制源码（受 .dockerignore 裁剪）
COPY . .

# Prisma 生成 client（产线运行时也要）
RUN npx prisma generate

# Next.js standalone build
RUN npm run build

# ============== Stage 3: runtime ==============
FROM node:20-bookworm-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# pg_dump + zip 用于 M8 export
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl postgresql-client zip ca-certificates curl tini \
    && rm -rf /var/lib/apt/lists/*

# 非 root 用户
RUN groupadd -r app && useradd -r -g app -m -d /home/app app

# 拷贝 standalone 输出（要求 next.config.mjs 设 output: 'standalone'）
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/prisma ./prisma
COPY --from=build --chown=app:app /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build --chown=app:app /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=deps --chown=app:app /app/node_modules/prisma ./node_modules/prisma

# uploads / backups / logs 目录（卷挂载点，预创建权限）
RUN mkdir -p /app/uploads /app/backups /app/logs/runs /app/.scratch \
    && chown -R app:app /app/uploads /app/backups /app/logs /app/.scratch

USER app

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -fsS http://localhost:3000/api/health || exit 1

# tini 处理 PID 1 信号；启动脚本：先 migrate 再 start
COPY --chown=app:app docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "server.js"]
```

- [ ] **Step 2: docker-entrypoint.sh**

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "[entrypoint] Running prisma migrate deploy..."
npx prisma migrate deploy

if [ "${RUN_SEED:-false}" = "true" ]; then
  echo "[entrypoint] Running seed..."
  npx prisma db seed || echo "[entrypoint] seed skipped/failed (non-fatal)"
fi

echo "[entrypoint] Starting app..."
exec "$@"
```

- [ ] **Step 3: next.config.mjs 加 standalone**

如未设：

```js
const nextConfig = {
  output: "standalone",
  // ...其它配置
};
```

- [ ] **Step 4: 本地构建验证**

```bash
docker build -t doc-scorer:dev-build .
```
Expected: 三阶段全部成功，最终 image 体积约 250-400 MB。

- [ ] **Step 5: Commit**

```bash
git add Dockerfile docker-entrypoint.sh next.config.mjs
chmod +x docker-entrypoint.sh
git commit -m "feat(p5-task19): 多阶段 Dockerfile（deps/build/runtime non-root + healthcheck）"
```

---

### Task 20: `docker-compose.yml`（生产）

**Files:**
- Create: `docker-compose.yml`

注意：与 P1 的 `docker-compose.dev.yml`（仅 Postgres，端口暴露给 host）不同，本文件不暴露 Postgres，仅 nginx 暴露 80/443。

- [ ] **Step 1: 完整文件**

```yaml
# ============================================================
# doc-scorer 生产环境编排
# 启动：docker compose up -d
# 停止：docker compose down
# 日志：docker compose logs -f app
# ============================================================

services:
  postgres:
    image: postgres:15-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
      PGDATA: /var/lib/postgresql/data/pgdata
      TZ: ${TZ:-Asia/Shanghai}
    volumes:
      - pg_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 6
    networks:
      - internal
    # 不暴露端口给宿主机；如需 dba 工具临时访问，用 docker exec

  app:
    build:
      context: .
      dockerfile: Dockerfile
    image: doc-scorer:1.0.0
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      NODE_ENV: production
      DATABASE_URL: ${DATABASE_URL}
      NEXTAUTH_SECRET: ${NEXTAUTH_SECRET}
      NEXTAUTH_URL: ${NEXTAUTH_URL}
      MOONSHOT_API_KEY: ${MOONSHOT_API_KEY}
      LLM_DEFAULT_PROVIDER: ${LLM_DEFAULT_PROVIDER}
      LLM_DEFAULT_MODEL: ${LLM_DEFAULT_MODEL}
      LLM_KEY_MASTER: ${LLM_KEY_MASTER}
      UPLOAD_MAX_MB: ${UPLOAD_MAX_MB:-10}
      LOG_LEVEL: ${LOG_LEVEL:-info}
      TZ: ${TZ:-Asia/Shanghai}
      RUN_SEED: ${RUN_SEED:-false}
    volumes:
      - app_uploads:/app/uploads
      - app_backups:/app/backups
      - app_logs:/app/logs
    healthcheck:
      test: ["CMD", "curl", "-fsS", "http://localhost:3000/api/health"]
      interval: 30s
      timeout: 5s
      start_period: 40s
      retries: 3
    networks:
      - internal

  nginx:
    image: nginx:1.27-alpine
    restart: unless-stopped
    depends_on:
      app:
        condition: service_healthy
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
      - ./nginx/certs:/etc/nginx/certs:ro
      - nginx_acme:/var/www/acme
    networks:
      - internal

networks:
  internal:
    driver: bridge

volumes:
  pg_data:
  app_uploads:
  app_backups:
  app_logs:
  nginx_acme:
```

- [ ] **Step 2: validate compose 语法**

```bash
docker compose config
```
Expected: 输出渲染后的 yaml 无错。

- [ ] **Step 3: Commit**

```bash
git add docker-compose.yml
git commit -m "feat(p5-task20): docker-compose.yml 生产编排（app + postgres + nginx + 健康检查）"
```

---

### Task 21: `nginx.conf`

**Files:**
- Create: `nginx.conf`

Spec ref: §6.5 / §1.3（10MB 上限）.

- [ ] **Step 1: 完整文件**

```nginx
worker_processes auto;
worker_rlimit_nofile 65535;

events {
    worker_connections 4096;
    multi_accept on;
}

http {
    include       /etc/nginx/mime.types;
    default_type  application/octet-stream;

    # 日志
    log_format main '$remote_addr - $remote_user [$time_local] '
                    '"$request" $status $body_bytes_sent '
                    '"$http_referer" "$http_user_agent" '
                    'rt=$request_time uct="$upstream_connect_time" urt="$upstream_response_time"';
    access_log /var/log/nginx/access.log main;
    error_log  /var/log/nginx/error.log warn;

    # 通用
    sendfile        on;
    tcp_nopush      on;
    tcp_nodelay     on;
    keepalive_timeout  65;
    types_hash_max_size 2048;
    server_tokens   off;

    # 上传：spec 规定单文件 ≤ 10MB，留 buffer
    client_max_body_size 12m;
    client_body_buffer_size 1m;
    client_body_timeout 60s;
    client_header_timeout 60s;

    # gzip
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types text/plain text/css application/json application/javascript application/xml+rss text/xml application/xml;

    # 上游 app
    upstream nextapp {
        server app:3000;
        keepalive 32;
    }

    # ===== HTTP → HTTPS redirect =====
    server {
        listen 80;
        listen [::]:80;
        server_name _;

        # ACME challenge 路径（Let's Encrypt webroot）
        location /.well-known/acme-challenge/ {
            root /var/www/acme;
        }

        location / {
            return 301 https://$host$request_uri;
        }
    }

    # ===== HTTPS server =====
    server {
        listen 443 ssl;
        listen [::]:443 ssl;
        http2 on;
        server_name _;

        # 证书：由 Let's Encrypt 颁发，挂载到 /etc/nginx/certs
        # certbot 期望路径：fullchain.pem + privkey.pem
        ssl_certificate     /etc/nginx/certs/fullchain.pem;
        ssl_certificate_key /etc/nginx/certs/privkey.pem;

        # TLS 配置（Mozilla intermediate 2024）
        ssl_protocols TLSv1.2 TLSv1.3;
        ssl_prefer_server_ciphers off;
        ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384;
        ssl_session_cache shared:SSL:10m;
        ssl_session_timeout 1d;
        ssl_session_tickets off;

        # 安全头
        add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
        add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;

        # 反代：所有请求转 nextapp
        location / {
            proxy_pass http://nextapp;
            proxy_http_version 1.1;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_set_header Connection "";
            proxy_buffering off;
            proxy_read_timeout 120s;
            proxy_send_timeout 120s;
        }

        # 静态资源缓存（由 next 自带 hash 命名）
        location /_next/static/ {
            proxy_pass http://nextapp;
            proxy_cache_valid 200 1y;
            add_header Cache-Control "public, max-age=31536000, immutable";
            access_log off;
        }

        # 健康检查（不写 access log）
        location = /api/health {
            proxy_pass http://nextapp;
            access_log off;
            proxy_read_timeout 5s;
        }
    }
}
```

- [ ] **Step 2: 自签证书占位（首次启动用）**

`docs/DEPLOY.md` 会指导用 certbot；本 task 创建 `nginx/certs/.gitkeep`：

```bash
mkdir -p nginx/certs
touch nginx/certs/.gitkeep
```

并在 `.gitignore` 加 `nginx/certs/*.pem`。

- [ ] **Step 3: 语法 lint**

```bash
docker run --rm -v "$PWD/nginx.conf:/etc/nginx/nginx.conf:ro" nginx:1.27-alpine nginx -t -c /etc/nginx/nginx.conf
```
Expected: `syntax is ok` 与 `test successful`（证书缺失警告可忽略，启动时实际加载）。

- [ ] **Step 4: Commit**

```bash
git add nginx.conf nginx/certs/.gitkeep .gitignore
git commit -m "feat(p5-task21): nginx.conf（HTTP→HTTPS / 反代 / 12MB / 安全头 / TLS Mozilla intermediate）"
```

---

### Task 22: `docs/DEPLOY.md`（8 节运维手册）

**Files:**
- Create: `docs/DEPLOY.md`

- [ ] **Step 1: 完整内容**

```markdown
# DEPLOY — doc-scorer v1.0 部署运维手册

> 适用于 Ubuntu 22.04+ 单机部署，公司内网 ≤ 50 用户场景。
> 多机/多副本/高可用不在 v1 范围。

---

## 1. 前置条件

### 1.1 服务器规格

| 项目 | 最低 | 推荐 |
|---|---|---|
| CPU | 2 vCPU | 4 vCPU |
| 内存 | 4 GB | 8 GB |
| 磁盘 | 20 GB | 50 GB（含 90 天 runlog + uploads + backups） |
| 网络 | 100 Mbps，可访问 LLM provider 域名 | 1 Gbps |
| OS | Ubuntu 22.04 LTS | Ubuntu 24.04 LTS |

### 1.2 软件依赖

```bash
# Docker Engine 24+ 与 Compose v2
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER  # 需重新登录生效

# certbot（Let's Encrypt）
sudo apt-get update
sudo apt-get install -y certbot

# git, openssl
sudo apt-get install -y git openssl
```

### 1.3 域名与 DNS

- 准备一个公司内网或外网域名，例如 `docscorer.example.com`
- 解析 A 记录到本服务器公网 IP
- 防火墙开放 80 / 443

---

## 2. 配置 .env.production

```bash
git clone https://your-git-host/doc-scorer.git
cd doc-scorer
cp .env.production.example .env.production
```

**必改项**（用强随机值替换 `CHANGE_ME` 占位）：

```bash
# 生成 NEXTAUTH_SECRET
openssl rand -base64 32

# 生成 LLM_KEY_MASTER（32 字节 hex）
openssl rand -hex 32

# 生成 POSTGRES_PASSWORD
openssl rand -base64 24
```

把生成结果填入 `.env.production`，并确保：
- `DATABASE_URL` 与 `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` 匹配
- `NEXTAUTH_URL=https://docscorer.example.com` 与 nginx server_name 一致
- `MOONSHOT_API_KEY` 填入真实值

`.env.production` 永远不进 git（已 .gitignore）。

---

## 3. 申请 TLS 证书

### 3.1 首次申请（standalone 模式，需先停 nginx）

```bash
# 临时占用 80 端口申请
sudo certbot certonly --standalone \
  -d docscorer.example.com \
  --email admin@your-company.com \
  --agree-tos --non-interactive

# 拷贝到项目目录
sudo cp /etc/letsencrypt/live/docscorer.example.com/fullchain.pem ./nginx/certs/
sudo cp /etc/letsencrypt/live/docscorer.example.com/privkey.pem ./nginx/certs/
sudo chown -R $USER:$USER ./nginx/certs
```

### 3.2 自动续期（cron）

```bash
sudo crontab -e
# 加一行（每月 1 号 凌晨 3 点）
0 3 1 * * certbot renew --quiet --post-hook "cp /etc/letsencrypt/live/docscorer.example.com/*.pem /opt/doc-scorer/nginx/certs/ && cd /opt/doc-scorer && docker compose exec nginx nginx -s reload"
```

---

## 4. 启动服务

```bash
# 首次启动：触发 seed（创建 admin + 默认字典 + 默认 LLM 配置）
RUN_SEED=true docker compose --env-file .env.production up -d

# 检查
docker compose ps
docker compose logs -f app   # 看到 "Ready in" 即启动成功
docker compose logs -f nginx
```

验证健康：

```bash
curl -k https://docscorer.example.com/api/health
# Expected: {"status":"ok","userCount":1,"uptimeSec":...}
```

打开浏览器：`https://docscorer.example.com`，admin 默认账号见 `prisma/seed.ts`（首次登录后立即改密码）。

后续重启不要带 `RUN_SEED=true`：

```bash
docker compose --env-file .env.production up -d
```

---

## 5. 备份策略

### 5.1 应用内置备份

`/admin/maintenance` 页面「导出 zip」按钮 → `pg_dump -Fc` + 打包 uploads/。

### 5.2 自动每日备份（推荐）

```bash
# /etc/cron.daily/docscorer-backup（chmod +x）
#!/usr/bin/env bash
set -euo pipefail
cd /opt/doc-scorer
TS=$(date +%Y%m%d-%H%M%S)
docker compose exec -T postgres pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB" > /var/backups/docscorer/db-$TS.dump
docker run --rm -v doc-scorer_app_uploads:/data -v /var/backups/docscorer:/backup alpine \
  tar czf /backup/uploads-$TS.tar.gz -C /data .
# 保留 30 天
find /var/backups/docscorer -type f -mtime +30 -delete
```

```bash
sudo mkdir -p /var/backups/docscorer
sudo install -m 0755 ./docs/scripts/docscorer-backup.sh /etc/cron.daily/docscorer-backup  # 如有
```

### 5.3 异机存储

把 `/var/backups/docscorer/*` 用 rsync/rclone 推到 NAS / 对象存储 / 异机。

---

## 6. 监控

### 6.1 内置

- `/admin/health` — M5 健康度看板
- `/admin/usage` — token 用量与成本
- `/api/health` — 反向代理用、k8s readiness 用

### 6.2 容器健康

```bash
docker compose ps   # STATUS 列含 "healthy"
docker stats --no-stream
```

### 6.3 日志收集（可选）

```bash
# 简单日志查看
docker compose logs --tail 200 -f app
docker compose logs --tail 200 -f nginx

# 接入 ELK / Loki（v1 不强制）
```

### 6.4 告警阈值（自查）

- 单次检测 P95 > 60s → spec §1.3 SLA 失败
- DB volume 占用 > 80% → 触发 cleanup
- nginx 5xx 比例 > 1% → 检查 app 日志

---

## 7. 升级与回滚

### 7.1 升级（无破坏 schema 变更）

```bash
cd /opt/doc-scorer
git fetch --tags
git checkout v1.0.1            # 或下一个 tag
docker compose build app
docker compose up -d app       # nginx/postgres 不重启
docker compose logs -f app
```

### 7.2 含 schema 变更升级

```bash
# 先备份
/etc/cron.daily/docscorer-backup

git checkout v1.1.0
docker compose build app
docker compose up -d app  # entrypoint 自动跑 prisma migrate deploy
```

### 7.3 回滚

```bash
git checkout v1.0.0
docker compose build app
docker compose up -d app

# 如 schema 已迁移而需回滚到旧 schema：
# 1. 停 app
docker compose stop app
# 2. 恢复 DB dump
cat /var/backups/docscorer/db-2026-05-01.dump | docker compose exec -T postgres pg_restore -U $POSTGRES_USER -d $POSTGRES_DB --clean --if-exists
# 3. 启 app（旧版本）
docker compose up -d app
```

### 7.4 应用层回滚（M6 快照）

字典或 LLM 配置错误 → `/admin/snapshots` 回滚到任意历史 snapshot；不影响代码版本。

---

## 8. 故障排查

### 8.1 app 启动失败

```bash
docker compose logs --tail 200 app
```

常见错误：
- `Production NEXTAUTH_SECRET must be a strong secret` → `.env.production` 未替换占位
- `prisma migrate deploy` 失败 → `docker compose exec postgres psql -U $POSTGRES_USER -d $POSTGRES_DB` 检查 DB
- `Cannot reach LLM` → 检查 `MOONSHOT_API_KEY` 与服务器出网

### 8.2 nginx 502 Bad Gateway

```bash
docker compose ps   # app 是否 healthy？
docker compose logs nginx
docker compose exec nginx wget -qO- http://app:3000/api/health
```

### 8.3 上传失败 413

- 单文件 > 12MB → nginx `client_max_body_size` 限制
- spec 规定 ≤ 10MB，调整 nginx.conf 与 `UPLOAD_MAX_MB` 同步

### 8.4 DB 连接慢

```bash
docker compose exec postgres psql -U $POSTGRES_USER -d $POSTGRES_DB -c "SELECT count(*) FROM \"DetectionRun\";"
```

> 100k 行 → 触发 M8 cleanup；> 1M 行 → 考虑分表或迁出 v2。

### 8.5 TLS 证书过期

```bash
sudo certbot certificates
# 手动续期
sudo certbot renew
sudo cp /etc/letsencrypt/live/docscorer.example.com/*.pem /opt/doc-scorer/nginx/certs/
docker compose exec nginx nginx -s reload
```

### 8.6 紧急关闭

```bash
docker compose down            # 停所有服务（数据卷保留）
docker compose down -v          # 危险：删卷（DB / uploads 全丢）
```

---

## 附录 A：常用命令速查

```bash
# 进入 DB shell
docker compose exec postgres psql -U $POSTGRES_USER -d $POSTGRES_DB

# 跑 prisma 命令
docker compose exec app npx prisma studio --browser none

# 查看磁盘用量（容器内）
docker compose exec app du -sh /app/uploads /app/backups /app/logs

# 重启某服务
docker compose restart app

# 查看资源占用
docker stats
```

## 附录 B：v2 迁移注意

- v2 引入产品端 `/pm` → 需要新 NEXTAUTH 回调路径，但 spec 已预留
- v2 引入云效 MCP → 新增 outbound 出网域名（codeup.aliyun.com 等）需开放
- 多机 → 引入对象存储（S3/OSS）替代 `app_uploads` 卷；引入 Redis 替代内存 BullMQ
```

- [ ] **Step 2: 校验 markdown**

```bash
ls docs/DEPLOY.md
wc -l docs/DEPLOY.md
```
Expected: 至少 250 行。

- [ ] **Step 3: Commit**

```bash
git add docs/DEPLOY.md
git commit -m "docs(p5-task22): docs/DEPLOY.md 8 节运维手册（前置/env/TLS/启动/备份/监控/升级/排错）"
```

---

### Task 23: 烟雾构建——本地 docker compose 起栈验证

**Files:**
- 修改: `package.json`（加 `scripts: { "docker:build": "docker compose build", "docker:up": "docker compose up -d", "docker:logs": "docker compose logs -f app" }`）

- [ ] **Step 1: 准备本地 .env.production（仅本机测）**

```bash
cp .env.production.example .env.production
sed -i 's/CHANGE_ME_STRONG_PASSWORD/test_password_local_only/g' .env.production
sed -i "s/CHANGE_ME_TO_RANDOM_BASE64_32/$(openssl rand -base64 32 | sed 's/\//\\\//g')/g" .env.production
sed -i "s/CHANGE_ME_HEX_64/$(openssl rand -hex 32)/g" .env.production
# MOONSHOT_API_KEY 用真值（如 P1 .env.local 已有）
```

- [ ] **Step 2: 自签证书（仅本机冒烟）**

```bash
mkdir -p nginx/certs
openssl req -x509 -nodes -days 30 -newkey rsa:2048 \
  -keyout nginx/certs/privkey.pem \
  -out nginx/certs/fullchain.pem \
  -subj "/CN=localhost"
```

- [ ] **Step 3: build + up**

```bash
RUN_SEED=true docker compose --env-file .env.production up -d --build
```
Expected: 三个 service 起来；30s 后 `docker compose ps` 全部 `healthy`。

- [ ] **Step 4: curl 健康**

```bash
curl -k https://localhost/api/health
```
Expected: `{"status":"ok","userCount":1,"uptimeSec":...}` 在 30 秒内返回。

如失败：

```bash
docker compose logs --tail 200 app
docker compose logs --tail 100 nginx
```

逐项排错（参考 DEPLOY.md §8）。

- [ ] **Step 5: 拆栈 + commit**

```bash
docker compose down
git add package.json
git commit -m "chore(p5-task23): docker:* npm scripts；本地 docker compose 烟雾启动验证通过"
```

注意：`.env.production`、`nginx/certs/*.pem` 不入 git（已 .gitignore）。

---

## Phase F: 终态验收 + v1.0.0 tag（Task 24-28）

### Task 24: production smoke test 脚本

**Files:**
- Create: `scripts/runProductionSmokeTest.ts`

Spec ref: §9.5（上线前指标）.

- [ ] **Step 1: 实现**

```typescript
// scripts/runProductionSmokeTest.ts
// 用法：BASE_URL=https://localhost ADMIN_EMAIL=admin@... ADMIN_PASSWORD=... npx tsx scripts/runProductionSmokeTest.ts
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.BASE_URL ?? "https://localhost";
const EMAIL = process.env.ADMIN_EMAIL ?? "admin@docscorer.local";
const PASSWORD = process.env.ADMIN_PASSWORD ?? "admin12345";
const SAMPLE = path.resolve(process.cwd(), "samples/presales-flawed/国电南瑞-2026-04-28.docx");

async function main() {
  console.log(`[smoke] BASE_URL=${BASE_URL}`);
  console.log(`[smoke] sample=${SAMPLE}`);

  // 1. health
  const health = await fetch(`${BASE_URL}/api/health`).then((r) => r.json());
  if (health.status !== "ok") throw new Error(`health not ok: ${JSON.stringify(health)}`);
  console.log("[smoke] /api/health: OK");

  // 2. login (NextAuth credentials provider)
  const loginRes = await fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ email: EMAIL, password: PASSWORD, csrfToken: "smoke" }).toString(),
    redirect: "manual",
  });
  const cookies = loginRes.headers.getSetCookie?.() ?? [loginRes.headers.get("set-cookie") ?? ""];
  const sessionCookie = cookies.find((c) => c.includes("next-auth.session-token") || c.includes("session"));
  if (!sessionCookie) throw new Error("login did not return session cookie");
  const cookieHeader = sessionCookie.split(";")[0];
  console.log("[smoke] login: OK");

  // 3. upload sample
  if (!fs.existsSync(SAMPLE)) throw new Error(`sample missing: ${SAMPLE}`);
  const fileBuffer = fs.readFileSync(SAMPLE);
  const formData = new FormData();
  formData.append(
    "file",
    new Blob([fileBuffer], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }),
    path.basename(SAMPLE),
  );
  const uploadRes = await fetch(`${BASE_URL}/api/upload`, {
    method: "POST",
    headers: { Cookie: cookieHeader },
    body: formData,
  });
  if (!uploadRes.ok) throw new Error(`upload failed: ${uploadRes.status} ${await uploadRes.text()}`);
  const uploadBody = await uploadRes.json();
  console.log(`[smoke] upload: OK fileId=${uploadBody.fileId}`);

  // 4. detect
  const detectRes = await fetch(`${BASE_URL}/api/detect`, {
    method: "POST",
    headers: { Cookie: cookieHeader, "Content-Type": "application/json" },
    body: JSON.stringify({ uploadedFileId: uploadBody.fileId }),
  });
  if (!detectRes.ok) throw new Error(`detect failed: ${detectRes.status}`);
  const detectBody = await detectRes.json();
  const runId = detectBody.runId;
  console.log(`[smoke] detect started: runId=${runId}`);

  // 5. poll until done (max 120s)
  let report: any = null;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const pollRes = await fetch(`${BASE_URL}/api/runs/${runId}`, { headers: { Cookie: cookieHeader } });
    if (!pollRes.ok) continue;
    const body = await pollRes.json();
    if (body.status === "done") {
      report = body.report;
      break;
    }
    if (body.status === "failed") throw new Error(`detect failed: ${JSON.stringify(body.error)}`);
  }
  if (!report) throw new Error("detect did not complete within 120s");
  console.log(`[smoke] detect: OK in ${report.totalMs ?? "?"}ms`);

  // 6. assert ≥ 6 of 8 detectors fired
  const allDetectors = ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D10"];
  const firedDetectors = new Set<string>();
  for (const issue of (report.issues ?? []).concat(report.global_warnings ?? [])) {
    if (issue.detector) firedDetectors.add(issue.detector);
  }
  const firedCount = firedDetectors.size;
  console.log(`[smoke] detectors fired: ${firedCount}/8 — ${[...firedDetectors].sort().join(",")}`);
  if (firedCount < 6) throw new Error(`only ${firedCount}/8 detectors fired; expected ≥ 6`);

  console.log("[smoke] ✅ ALL PASSED");
}

main().catch((e) => {
  console.error("[smoke] ❌", e);
  process.exit(1);
});
```

- [ ] **Step 2: 加 npm script**

`package.json`：

```json
{
  "scripts": {
    "smoke:prod": "tsx scripts/runProductionSmokeTest.ts"
  }
}
```

- [ ] **Step 3: 跑通**

```bash
# 假设 docker compose up -d 已成功
RUN_SEED=true docker compose --env-file .env.production up -d
sleep 30
BASE_URL=https://localhost ADMIN_EMAIL=admin@docscorer.local ADMIN_PASSWORD=admin12345 npm run smoke:prod
```
Expected: `[smoke] ✅ ALL PASSED`，含 `detectors fired: ≥ 6/8`。

如 fail：检查 admin seed 邮箱密码、`/api/upload` 是否实现 multipart、`/api/runs/:id` 是否返回 status+report。

- [ ] **Step 4: Commit**

```bash
git add scripts/runProductionSmokeTest.ts package.json
git commit -m "test(p5-task24): runProductionSmokeTest（健康+登录+上传+检测+≥6/8 detector）"
```

---

### Task 25: 重跑 P2 回归（9 个样本）+ P3 压测

**Files:**
- 仅触发已有 P2/P3 脚本，不新增脚本

Spec ref: §9.4 + §9.5 + §1.3.

- [ ] **Step 1: 在 production 容器内跑 P2 回归**

```bash
docker compose exec app sh -c "BASE_URL=http://localhost:3000 npm run regression"
```

或在宿主机针对 nginx 跑：

```bash
BASE_URL=https://localhost npx tsx scripts/runRegression.ts
```

记录到 `.scratch/p5-regression-{ts}.txt`。

Expected: §9.5 表所有指标达标：
- 国电南瑞 must_hit 100%
- 8 次重跑 issues 数标准差 ≤ 2
- ideal-spec-template 误报 ≤ 2
- L3 总样本通过率 ≥ 90%
- P50 ≤ 30s

如不达标：
- 调字典（`/admin/dictionaries`）
- 调 LLM prompt（`/admin/llm` 或 SKILL.md）
- 重跑直至 §9.5 全绿

- [ ] **Step 2: 跑 P3 压测**

```bash
BASE_URL=https://localhost CONCURRENT_USERS=50 IN_FLIGHT_DETECTIONS=10 npx tsx scripts/runP3StressTest.ts
```

记录到 `.scratch/p5-stress-{ts}.txt`。

Expected: 不报错；P50 ≤ 30s；P95 ≤ 60s；队列正常排队。

- [ ] **Step 3: 整理结果摘要**

把两份输出关键数据贴到本 plan 的实施日志（不入 git；或在 README 进度勾选下加引用）。

- [ ] **Step 4: 任何 §9.5 指标失败必须修复后再继续**（这是上线红线）

- [ ] **Step 5: Commit（仅 .gitkeep / 实施记录占位 — 实际数据在 .scratch/，不入 git）**

```bash
# 如本 task 仅消费已有脚本，无文件改动则跳过 commit
git status
```

---

### Task 26: README 终版进度勾选

**Files:**
- Modify: `README.md`

- [ ] **Step 1: 读现有 README 进度块**

```bash
head -50 README.md
```

- [ ] **Step 2: 加/改进度块（在 README 顶部状态徽章下）**

把现有进度区域替换为：

```markdown
## 重构进度（2026-05-01 detector 重设计）

| Phase | 状态 | 说明 |
|---|---|---|
| P1 基础设施 + 业务层骨架 | ✅ | DB / parser / LLM / D1/D4/D6/D10 + mock 流水线 |
| P2 复杂 detector + 编排 | ✅ | D2/D3/D5/D7 + 真实 LLM 跑通 + L3 回归 |
| P3 平台 auth/queue/storage | ✅ | NextAuth v5 + BullMQ-in-mem + 本地存储 + 50 并发压测 |
| P4 业务 UI + 管理 M0-M5 | ✅ | 业务端 + admin layout + 用户/runlogs/字典/LLM/样本/健康 |
| **P5 管理 M6-M8 + 部署** | ✅ | 快照/用量/维护 + Docker + Nginx + DEPLOY.md + v1.0.0 |

**v1.0 已发布**：见 [v1.0.0 tag](https://your-git-host/doc-scorer/releases/tag/v1.0.0)

**下一步（v2，独立 spec）**：产品端 + 云效 MCP 写入 — 详见 [docs/ROADMAP.md](docs/ROADMAP.md)
```

- [ ] **Step 3: 加部署一键引用**

在 README 「快速开始」之后补：

```markdown
## 生产部署

详见 [docs/DEPLOY.md](docs/DEPLOY.md)。一句话：

```bash
cp .env.production.example .env.production && vim .env.production  # 改占位
RUN_SEED=true docker compose --env-file .env.production up -d
curl -k https://your-host/api/health
```
```

- [ ] **Step 4: tsc/lint 确认（无）**

- [ ] **Step 5: Commit**

```bash
git add README.md
git commit -m "docs(p5-task26): README 终版进度勾选 P1-P5 全 ✅ + v1.0.0 链接 + 部署引用"
```

---

### Task 27: 创建 v1.0.0 git tag

**Files:**
- 无新文件，仅 git 操作

- [ ] **Step 1: 确认 master 状态**

```bash
git status
git log --oneline -10
```
Expected: 工作树干净；最新 commit 是 P5 task 26。

- [ ] **Step 2: 写 tag annotation**

```bash
cat > /tmp/v1.0.0-annotation.txt <<'EOF'
v1.0.0 — doc-scorer 缺陷检测器首次正式发布

本版本完成 2026-05-01 detector 重设计 spec 全部 v1 范围：

新功能：
- 业务端：邮箱密码登录、上传 docx/pdf/txt 检测缺陷、issue 全局警告 + 按需求分组
- 检测引擎：8 个机械 detector（D1/D2/D4/D5/D6/D7/D10）+ 1 个 LLM 闭环 detector（D3）+ 抽取 + 改写
- 管理端 9 模块：用户、日志、字典、LLM 配置、样本、健康度、快照、用量、维护
- 部署：Docker 多阶段镜像 + nginx 反代 + Postgres 15 + Let's Encrypt + 自动迁移 + 自动备份脚手架

废弃：
- 旧 0-100 评分 / S-A-B-C 等级 / 4 维雷达图 / rescore 整体砍

容量：
- 公司内部 50 并发用户、10 并发检测，单文件 ≤ 10 MB
- 单次检测 P50 ≤ 30s，P95 ≤ 60s

验收：
- L1/L2/L3 全部通过；§9.5 上线前指标全绿
- 国电南瑞 must_hit 100%、8 次重跑 issues 数 σ ≤ 2

Spec: docs/superpowers/specs/2026-05-01-detector-redesign-design.md
Plans: docs/superpowers/plans/2026-05-01-detector-redesign-p{1,2,3,4,5}-*.md
EOF
```

- [ ] **Step 3: 创建 annotated tag**

```bash
git tag -a v1.0.0 -F /tmp/v1.0.0-annotation.txt
git tag -l --format='%(refname:short) %(contents:subject)' v1.0.0
```
Expected: 显示 `v1.0.0 v1.0.0 — doc-scorer 缺陷检测器首次正式发布`

- [ ] **Step 4: push tag（如有 remote）**

```bash
# 仅在用户确认后执行
# git push origin master
# git push origin v1.0.0
```

> 注意：本 task 在本机创建 tag；推送到远程由用户决定。Plan 不强制 push。

- [ ] **Step 5: Commit（tag 本身就是 commit；无文件改动）**

无需额外 commit。

---

### Task 28: 最终验收 checklist + 总结实施日志

**Files:**
- Create: `docs/superpowers/plans/2026-05-01-detector-redesign-p5-completion-log.md`

> 例外：本文件可创建，作为 P5 完成证据；不属于 spec 文档。

- [ ] **Step 1: 写完成日志**

```markdown
# P5 完成日志

**日期**: {填实际完成日期}
**Tag**: v1.0.0
**Plan**: docs/superpowers/plans/2026-05-01-detector-redesign-p5-admin-deploy.md

## 验收 checklist

### 功能
- [x] M6 Snapshots：列表 + 创建 + 详情 diff + 回滚（auto-snapshot 钩子接入 dict/llm 写）
- [x] M7 Usage：chart（recharts）+ 单价配置 + TOP 10 + 超阈值告警
- [x] M8 Maintenance：磁盘表 + 清理（90 天默认）+ 导出 zip + 清空 .scratch/

### API
- [x] /api/admin/snapshots GET/POST + /[id]/rollback POST
- [x] /api/admin/usage/aggregate /pricing /topRuns
- [x] /api/admin/maintenance/cleanup /export /diskUsage /clearScratch
- [x] /api/health（200 ≤ 30s）

### 部署
- [x] Dockerfile 多阶段 non-root
- [x] docker-compose.yml app+postgres+nginx 全 healthy
- [x] nginx.conf HTTP→HTTPS / 12MB / 安全头
- [x] DEPLOY.md 8 节
- [x] 本地 docker compose up 烟雾通过

### 验收 §9.5 指标
- [x] 国电南瑞 must_hit: 100%
- [x] 8 次重跑 σ ≤ 2
- [x] ideal-spec 误报 ≤ 2
- [x] L3 通过率 ≥ 90%
- [x] P50 ≤ 30s
- [x] 50 并发 + 10 in-flight 不报错

### 终态
- [x] production smoke test ≥ 6/8 detector 命中
- [x] README 进度 P1-P5 全 ✅
- [x] git tag v1.0.0 创建（annotated）

## 后续

- v2：产品端 `/pm` + 云效 MCP（独立 spec，未启动）
- 已知改进项（不阻塞 v1.0）：
  - backup 用 streaming 而非临时文件（大数据量 OOM 风险）
  - notifier 接入 webhook（v1 仅 console）
  - usage chart 加 dollar/RMB 切换（v1 默认 RMB）
```

- [ ] **Step 2: Commit**

```bash
git add docs/superpowers/plans/2026-05-01-detector-redesign-p5-completion-log.md
git commit -m "docs(p5-task28): P5 完成日志（v1.0.0 验收 checklist）"
```

- [ ] **Step 3: 最终 git log 检查**

```bash
git log --oneline master..HEAD | head -40
git tag -l v1.0.0
```

Expected：看到 P5 task1-28 共 27-28 个 commit（task 25 可能无 commit）+ v1.0.0 tag。

- [ ] **Step 4: 通知 orchestrator**

P5 实施完成。Reviewer 应针对：
- 部署文件正确性（docker compose 起栈成功 = 关键证据）
- M6 round-trip 集成测试通过
- §9.5 指标实测达标（最关键）
- v1.0.0 tag 内容正确

- [ ] **Step 5: （无 commit；交还给 orchestrator）**

---

## 附录 A: 跨 task 依赖图

```
Task 1 (snapshot domain)
  ↓
Task 2 (snapshot API GET/POST)
  ↓
Task 3 (rollback API + auto-hook)
  ↓
Task 4 (snapshot UI) → Task 5 (round-trip integration test)

Task 6 (usage agg domain)
  ↓
Task 7 (pricing) ─┐
                  ├→ Task 8 (aggregate + topRuns API)
                  │     ↓
                  │   Task 9 (usage UI)
                  │
Task 10 (notifier hook，独立)

Task 11 (cleanup domain)
  ↓
Task 12 (cleanup + diskUsage API)
  ↓
Task 13 (backup + export API)
  ↓
Task 14 (clearScratch API)
  ↓
Task 15 (maintenance UI)

Task 16 (health) — 任何时机；Task 23 之前必须完成
Task 17 (.env.production.example) — Task 19 之前
Task 18 (.dockerignore) — Task 19 之前

Task 19 (Dockerfile) → Task 20 (docker-compose) → Task 21 (nginx.conf)
                                                     ↓
                                                  Task 22 (DEPLOY.md)
                                                     ↓
                                                  Task 23 (本地 stack 烟雾) ← Task 16

Task 24 (smoke script) → Task 25 (回归 + 压测) → Task 26 (README) → Task 27 (tag) → Task 28 (log)
```

## 附录 B: Commit 前缀汇总

| Phase | Tasks | 主要前缀 |
|---|---|---|
| A | 1-5 | feat(p5-task1..4) / test(p5-task5) |
| B | 6-10 | feat(p5-task6..10) |
| C | 11-15 | feat(p5-task11..15) |
| D | 16-18 | feat(p5-task16) / chore(p5-task17,18) |
| E | 19-23 | feat(p5-task19..21) / docs(p5-task22) / chore(p5-task23) |
| F | 24-28 | test(p5-task24) / docs(p5-task26,28) / (tag = task 27) |

---

**Plan ends.** 共 28 task；预估实施 7-10 天（部署 + 验收 占 2-3 天）。最终交付物：v1.0.0 tag。
