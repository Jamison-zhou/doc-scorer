# P4: 业务端 UI + 管理端 M0-M5 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 P1+P2+P3（平台层、所有 detector、auth、API、queue、storage 全部就绪）之上，落地 spec §5 描述的全套用户可见界面——业务端"上传 → 实时阶段进度 → DetectionReport 报告 → 历史 → 误报反馈"四区域主页 + /runs/[id] 详情页 + /history 列表，以及管理端 M0-M5（用户 / 日志 / 字典 / LLM / 样本 / 健康度）六个模块和承载它们的 admin layout、聚合 API。
**Architecture:** Next.js 14 App Router 路由组（`app/(presales)/*` 业务端、`app/admin/*` 管理端）+ Server Component 拉数据 + Client Component 处理交互；轮询 `/api/detect/[id]` 用 SWR；高影响页（业务主页 / M1 详情 / M2 字典）显式调用 `superpowers-systems-design:frontend-design` skill 走一轮 visual companion 迭代，其余页面用基线 Tailwind；每个补充 API（admin CRUD / feedback / rerun / diff / regression）严格走 P3 已有的 `requireAdmin()` / `requireUser()` middleware 模式。
**Tech Stack:** Next.js 14 App Router / Tailwind / Server Components + Client Components / SWR or React Query for polling / Vitest + @testing-library/react / frontend-design skill for high-impact pages

**Spec:** docs/superpowers/specs/2026-05-01-detector-redesign-design.md (§5)
**Predecessors:** P1, P2, P3
**Successors:** P5 (M6-M8 + deploy)

---

## File Structure

### 新建（按层组织）

```
app/
  (presales)/
    layout.tsx                                      # 业务端 shell：top nav + 账户下拉
    page.tsx                                        # 主页 4 区域（A/B/C/D）
    page.test.tsx
    runs/
      [id]/
        page.tsx                                    # 报告详情页（无 A 区）
        page.test.tsx
    history/
      page.tsx                                      # 我的检测历史
      page.test.tsx
  admin/
    layout.tsx                                      # 管理端 top nav（M0-M8 + 退出）
    page.tsx                                        # admin 入口/概览
    users/
      page.tsx                                      # M0
    runlogs/
      page.tsx                                      # M1 列表
      [id]/
        page.tsx                                    # M1 详情 + LLM trace + rerun + diff
    dictionaries/
      page.tsx                                      # M2 八个 tab
    llm/
      page.tsx                                      # M3
    samples/
      page.tsx                                      # M4
    detectors/
      page.tsx                                      # M5
  components/
    SeverityBadge.tsx
    SeverityBadge.test.tsx
    IssueCard.tsx
    IssueCard.test.tsx
    RequirementGroupCard.tsx
    RequirementGroupCard.test.tsx
    UploadDropzone.tsx
    UploadDropzone.test.tsx
    StageProgress.tsx
    StageProgress.test.tsx
    GlobalWarningPanel.tsx
    GlobalWarningPanel.test.tsx
    DetectionReportView.tsx                         # 复用：B + C + D 三区
    DetectionReportView.test.tsx
    AccountDropdown.tsx
    Breadcrumb.tsx
    admin/
      AdminTopNav.tsx
      DictionaryTabsEditor.tsx
      DictionaryTabsEditor.test.tsx
      UserTable.tsx
      LLMConfigForm.tsx
      LLMTraceList.tsx
      SampleRegressionTable.tsx
      DetectorHealthTable.tsx
  api/
    admin/
      users/
        route.ts                                    # GET 列表 / POST 新建
        [id]/
          route.ts                                  # GET / PATCH / DELETE
          reset-password/
            route.ts
        import-csv/
          route.ts
      dictionaries/
        route.ts                                    # GET / PUT 全量字典
        [detectorId]/
          route.ts                                  # GET / PUT 单个
      llm/
        route.ts                                    # GET / POST / PATCH（active 切换走事务）
        [id]/
          route.ts
      samples/
        route.ts                                    # GET / POST
        [id]/
          route.ts
        run-regression/
          route.ts                                  # POST 触发后台 regression job
      detectors/
        health/
          route.ts                                  # M5 聚合统计
    feedback/
      route.ts                                      # 业务端误报反馈写 IssueFeedback
    runs/
      [id]/
        rerun/
          route.ts                                  # M1 详情：重新跑同文件
        diff/
          route.ts                                  # M1 详情：diff 上一次同文件结果

lib/
  platform/
    swrFetcher.ts                                   # 通用 fetcher + 401 跳 /login
    swrFetcher.test.ts
    csvParser.ts                                    # M0 CSV 导入解析（仅平台无业务）
    csvParser.test.ts
  domain/
    samples/
      regressionRunner.ts                           # 跑全部样本 + 对比 expected_issues
      regressionRunner.test.ts
    detectors/
      health.ts                                     # M5 计算逻辑（hit-rate / fp-count / 字典版本）
      health.test.ts
    runs/
      diff.ts                                       # 同文件两次 run 对 issue 配对（按 id）
      diff.test.ts

scripts/
  runRegression.ts                                  # 命令行入口：跑 samples/ 下所有样本
                                                    # 注：被 /api/admin/samples/run-regression 内部 spawn

tests/
  integration/
    p4_admin_users.test.ts                          # M0 CRUD + CSV 导入
    p4_admin_dict.test.ts                           # M2 保存 → invalidate → 下次检测用新字典
    p4_admin_llm.test.ts                            # M3 active 切换事务
    p4_admin_samples.test.ts                        # M4 跑全部 + diff 上次
    p4_admin_detectors.test.ts                      # M5 聚合统计
    p4_business_e2e.test.ts                         # 上传 → 轮询 → 报告 → 历史 → 详情 → 反馈
```

### 修改

```
package.json                                        # +swr @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom papaparse @types/papaparse
vitest.config.ts                                    # 增 jsdom environment 配置（针对 *.test.tsx）
.env.local.example                                  # +SAMPLES_DIR（默认 ./samples）
README.md                                           # 增"业务端使用 / 管理端模块"一节

prisma/schema.prisma                                # 已有 IssueFeedback / Sample / Dictionary / LLMConfig / DetectionRun，本期不增表。仅在 Sample 上加 expected_issues JSON 列校验（如 P3 未加）
                                                    # 必要时新增 RegressionRun 表（如 P3 未加，本 plan Task 24 落地）
```

### 删除（P3 遗留）

```
（无：P3 已清理 components/ReviewWorkbench.tsx 等旧 UI）
```

### 不动（P5 处理）

```
app/admin/snapshots/**                              # M6
app/admin/usage/**                                  # M7
app/admin/maintenance/**                            # M8
docker-compose.prod.yml / Dockerfile / nginx/**     # P5
```

---

## Phase A: 共享基础设施（Task 1-4）

### Task 1: 安装 UI 测试与轮询依赖

**Files:**
- Modify: `package.json`、`vitest.config.ts`、`.env.local.example`

- [ ] **Step 1: 工作区检查**

```bash
git status --short
git log --oneline -5
```
Expected: 工作区干净，HEAD 是 P3 最末 commit。

- [ ] **Step 2: 装运行时依赖**

```bash
npm install swr papaparse
npm install -D @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom @types/papaparse
```

- [ ] **Step 3: vitest.config.ts 增 jsdom 环境**

```ts
import { defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  resolve: { alias: { "@": resolve(__dirname, ".") } },
  test: {
    include: ["lib/**/*.test.ts", "lib/**/*.test.tsx", "tests/**/*.test.ts", "app/**/*.test.tsx"],
    environmentMatchGlobs: [
      ["app/**/*.test.tsx", "jsdom"],
      ["lib/**/*.test.tsx", "jsdom"],
      ["**/*.test.ts", "node"],
    ],
    setupFiles: ["./tests/setup-dom.ts"],
  },
});
```

- [ ] **Step 4: 新建 `tests/setup-dom.ts`**

```ts
import "@testing-library/jest-dom/vitest";
```

- [ ] **Step 5: .env.local.example 追加**

```
# P4 增加
SAMPLES_DIR=./samples
```

- [ ] **Step 6: commit**

```bash
git add package.json package-lock.json vitest.config.ts tests/setup-dom.ts .env.local.example
git commit -m "chore(p4-task1): add UI testing + polling deps"
```

### Task 2: lib/platform/swrFetcher.ts — 通用 fetcher

**Files:**
- Create: `lib/platform/swrFetcher.ts`、`lib/platform/swrFetcher.test.ts`

- [ ] **Step 1: 写测试**

```ts
// lib/platform/swrFetcher.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { swrFetcher } from "./swrFetcher";

describe("swrFetcher", () => {
  beforeEach(() => {
    global.fetch = vi.fn();
    vi.stubGlobal("location", { assign: vi.fn(), href: "" });
  });

  it("returns parsed json on 200", async () => {
    (global.fetch as any).mockResolvedValue({ ok: true, status: 200, json: async () => ({ a: 1 }) });
    expect(await swrFetcher("/x")).toEqual({ a: 1 });
  });

  it("redirects to /login on 401", async () => {
    (global.fetch as any).mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
    await expect(swrFetcher("/x")).rejects.toThrow("UNAUTHORIZED");
    expect(location.assign).toHaveBeenCalledWith("/login");
  });

  it("throws ApiError with body.message on 4xx/5xx", async () => {
    (global.fetch as any).mockResolvedValue({ ok: false, status: 500, json: async () => ({ message: "boom" }) });
    await expect(swrFetcher("/x")).rejects.toThrow("boom");
  });
});
```

- [ ] **Step 2: 实现**

```ts
// lib/platform/swrFetcher.ts
export async function swrFetcher<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "include", ...init });
  if (res.status === 401) {
    if (typeof location !== "undefined") location.assign("/login");
    throw new Error("UNAUTHORIZED");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}
```

- [ ] **Step 3: 跑测试 + commit**

```bash
npx vitest run lib/platform/swrFetcher.test.ts
git add lib/platform/swrFetcher.ts lib/platform/swrFetcher.test.ts
git commit -m "feat(p4-task2): swrFetcher with 401 redirect"
```

### Task 3: app/components/SeverityBadge.tsx + 测试

**Files:**
- Create: `app/components/SeverityBadge.tsx`、`app/components/SeverityBadge.test.tsx`

- [ ] **Step 1: 写测试**

```tsx
// app/components/SeverityBadge.test.tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { SeverityBadge } from "./SeverityBadge";

describe("SeverityBadge", () => {
  it("renders 高 with red class", () => {
    const { container } = render(<SeverityBadge severity="high" />);
    expect(screen.getByText("高")).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("bg-red-100");
  });
  it("renders 中 with amber class", () => {
    const { container } = render(<SeverityBadge severity="medium" />);
    expect(screen.getByText("中")).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("bg-amber-100");
  });
  it("renders 低 with slate class", () => {
    const { container } = render(<SeverityBadge severity="low" />);
    expect(screen.getByText("低")).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("bg-slate-100");
  });
});
```

- [ ] **Step 2: 实现**

```tsx
// app/components/SeverityBadge.tsx
import type { Severity } from "@/lib/domain/types";

const STYLES: Record<Severity, { label: string; cls: string }> = {
  high:   { label: "高", cls: "bg-red-100 text-red-800 border-red-200" },
  medium: { label: "中", cls: "bg-amber-100 text-amber-800 border-amber-200" },
  low:    { label: "低", cls: "bg-slate-100 text-slate-700 border-slate-200" },
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { label, cls } = STYLES[severity];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${cls}`}>
      {label}
    </span>
  );
}
```

- [ ] **Step 3: 跑测试 + commit**

```bash
npx vitest run app/components/SeverityBadge.test.tsx
git add app/components/SeverityBadge.tsx app/components/SeverityBadge.test.tsx
git commit -m "feat(p4-task3): SeverityBadge component"
```

### Task 4: app/components/IssueCard.tsx + RequirementGroupCard.tsx + GlobalWarningPanel.tsx

**Files:**
- Create:
  - `app/components/IssueCard.tsx`、`IssueCard.test.tsx`
  - `app/components/RequirementGroupCard.tsx`、`RequirementGroupCard.test.tsx`
  - `app/components/GlobalWarningPanel.tsx`、`GlobalWarningPanel.test.tsx`

- [ ] **Step 1: 写 IssueCard 测试（覆盖：默认折叠 evidence/suggestion / 复制 / "这是误报" 回调）**

```tsx
// app/components/IssueCard.test.tsx
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { IssueCard } from "./IssueCard";
import type { Issue } from "@/lib/domain/types";

const mkIssue = (over: Partial<Issue> = {}): Issue => ({
  id: "i1", detector_id: "D4", severity: "medium",
  message: "出现模糊词「适当」",
  evidence: "...原文片段...",
  suggestion: "...替换建议...",
  affected_seqs: [],
  ...over,
} as Issue);

describe("IssueCard", () => {
  it("renders detector_id + message + severity badge", () => {
    render(<IssueCard issue={mkIssue()} onMarkFalsePositive={() => {}} />);
    expect(screen.getByText("D4")).toBeInTheDocument();
    expect(screen.getByText(/适当/)).toBeInTheDocument();
    expect(screen.getByText("中")).toBeInTheDocument();
  });

  it("evidence is collapsed by default and expandable", async () => {
    const u = userEvent.setup();
    render(<IssueCard issue={mkIssue()} onMarkFalsePositive={() => {}} />);
    expect(screen.queryByText("...原文片段...")).not.toBeVisible?.() ?? expect(screen.queryByText("...原文片段...")).toBeNull();
    await u.click(screen.getByRole("button", { name: /证据/ }));
    expect(screen.getByText("...原文片段...")).toBeInTheDocument();
  });

  it("clicking 这是误报 calls onMarkFalsePositive(issue.id)", async () => {
    const u = userEvent.setup();
    const cb = vi.fn();
    render(<IssueCard issue={mkIssue()} onMarkFalsePositive={cb} />);
    await u.click(screen.getByRole("button", { name: /误报/ }));
    expect(cb).toHaveBeenCalledWith("i1");
  });

  it("clicking 复制 writes message to clipboard", async () => {
    const u = userEvent.setup();
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
    render(<IssueCard issue={mkIssue()} onMarkFalsePositive={() => {}} />);
    await u.click(screen.getByRole("button", { name: /复制/ }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining("适当"));
  });
});
```

- [ ] **Step 2: 实现 IssueCard**

```tsx
// app/components/IssueCard.tsx
"use client";
import { useState } from "react";
import { SeverityBadge } from "./SeverityBadge";
import type { Issue } from "@/lib/domain/types";

export function IssueCard({
  issue, onMarkFalsePositive,
}: { issue: Issue; onMarkFalsePositive: (id: string) => void }) {
  const [showEvidence, setShowEvidence] = useState(false);
  const [showSuggestion, setShowSuggestion] = useState(false);

  return (
    <div className="border rounded-lg p-3 bg-white space-y-2">
      <div className="flex items-center gap-2">
        <SeverityBadge severity={issue.severity} />
        <span className="text-xs font-mono text-slate-500">{issue.detector_id}</span>
        <span className="flex-1 text-sm">{issue.message}</span>
        <button className="text-xs text-slate-500 hover:text-slate-700"
                onClick={() => navigator.clipboard.writeText(issue.message + "\n\n" + (issue.evidence || ""))}>复制</button>
        <button className="text-xs text-orange-600 hover:text-orange-800"
                onClick={() => onMarkFalsePositive(issue.id)}>这是误报</button>
      </div>
      {issue.evidence && (
        <div>
          <button className="text-xs text-blue-600" onClick={() => setShowEvidence(v => !v)}>
            {showEvidence ? "收起证据" : "查看证据"}
          </button>
          {showEvidence && <pre className="mt-1 text-xs bg-slate-50 p-2 rounded whitespace-pre-wrap">{issue.evidence}</pre>}
        </div>
      )}
      {issue.suggestion && (
        <div>
          <button className="text-xs text-blue-600" onClick={() => setShowSuggestion(v => !v)}>
            {showSuggestion ? "收起建议" : "查看建议"}
          </button>
          {showSuggestion && <pre className="mt-1 text-xs bg-blue-50 p-2 rounded whitespace-pre-wrap">{issue.suggestion}</pre>}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: RequirementGroupCard 测试 + 实现（默认展开规则：含 high/medium 默认展开，全 low 默认折叠；issues 内按严重度倒序）**

```tsx
// app/components/RequirementGroupCard.tsx
"use client";
import { useState } from "react";
import { IssueCard } from "./IssueCard";
import { SeverityBadge } from "./SeverityBadge";
import type { Issue, Severity } from "@/lib/domain/types";

const ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

export function RequirementGroupCard({
  seq, name, issues, onMarkFalsePositive,
}: { seq: number; name: string; issues: Issue[]; onMarkFalsePositive: (id: string) => void }) {
  const counts = { high: 0, medium: 0, low: 0 };
  issues.forEach(i => { counts[i.severity] += 1; });
  const hasNonLow = counts.high > 0 || counts.medium > 0;
  const [open, setOpen] = useState(hasNonLow);
  const sorted = [...issues].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);

  return (
    <section className="border rounded-lg bg-white">
      <header onClick={() => setOpen(o => !o)}
              className="flex items-center gap-3 p-3 cursor-pointer hover:bg-slate-50">
        <span className="text-xs text-slate-500">#{seq}</span>
        <h3 className="flex-1 font-medium">{name}</h3>
        {counts.high > 0 && <span className="text-xs text-red-700">高 {counts.high}</span>}
        {counts.medium > 0 && <span className="text-xs text-amber-700">中 {counts.medium}</span>}
        {counts.low > 0 && <span className="text-xs text-slate-500">低 {counts.low}</span>}
        <span className="text-slate-400">{open ? "−" : "+"}</span>
      </header>
      {open && (
        <div className="px-3 pb-3 space-y-2">
          {sorted.map(i => <IssueCard key={i.id} issue={i} onMarkFalsePositive={onMarkFalsePositive} />)}
        </div>
      )}
    </section>
  );
}
```

```tsx
// app/components/RequirementGroupCard.test.tsx — 验证默认展开规则 + 排序
```

- [ ] **Step 4: GlobalWarningPanel 测试 + 实现（仅当 globalWarnings.length > 0 渲染；点 affected_seqs 跳到锚点）**

```tsx
// app/components/GlobalWarningPanel.tsx
"use client";
import { IssueCard } from "./IssueCard";
import type { Issue } from "@/lib/domain/types";

export function GlobalWarningPanel({
  warnings, onMarkFalsePositive,
}: { warnings: Issue[]; onMarkFalsePositive: (id: string) => void }) {
  if (warnings.length === 0) return null;
  return (
    <section className="border-2 border-red-200 rounded-lg p-3 bg-red-50">
      <h2 className="font-medium mb-2">全局问题（{warnings.length} 条）</h2>
      <div className="space-y-2">
        {warnings.map(w => <IssueCard key={w.id} issue={w} onMarkFalsePositive={onMarkFalsePositive} />)}
      </div>
    </section>
  );
}
```

- [ ] **Step 5: 跑全部组件测试 + commit**

```bash
npx vitest run app/components
git add app/components/IssueCard.tsx app/components/IssueCard.test.tsx \
        app/components/RequirementGroupCard.tsx app/components/RequirementGroupCard.test.tsx \
        app/components/GlobalWarningPanel.tsx app/components/GlobalWarningPanel.test.tsx
git commit -m "feat(p4-task4): IssueCard + RequirementGroupCard + GlobalWarningPanel"
```

---

## Phase B: 业务端 layout + 主页（Task 5-9）

### Task 5: app/(presales)/layout.tsx + AccountDropdown

**Files:**
- Create: `app/(presales)/layout.tsx`、`app/components/AccountDropdown.tsx`

- [ ] **Step 1: 实现 layout（Server Component，从 auth() 拉 session）**

```tsx
// app/(presales)/layout.tsx
import { auth } from "@/lib/platform/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AccountDropdown } from "../components/AccountDropdown";

export default async function PresalesLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b bg-white sticky top-0 z-10">
        <nav className="max-w-6xl mx-auto px-4 h-12 flex items-center gap-4">
          <Link href="/" className="font-semibold">doc-scorer</Link>
          <div className="flex-1" />
          <AccountDropdown name={session.user.name ?? session.user.email!} />
        </nav>
      </header>
      <main className="flex-1 bg-slate-50">{children}</main>
    </div>
  );
}
```

- [ ] **Step 2: AccountDropdown（Client，含「历史」「退出」）**

```tsx
// app/components/AccountDropdown.tsx
"use client";
import { useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";

export function AccountDropdown({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button className="text-sm" onClick={() => setOpen(o => !o)}>{name} ▾</button>
      {open && (
        <div className="absolute right-0 mt-1 w-40 bg-white border rounded shadow-md text-sm">
          <Link href="/history" className="block px-3 py-2 hover:bg-slate-50">历史</Link>
          <button className="block w-full text-left px-3 py-2 hover:bg-slate-50"
                  onClick={() => signOut({ callbackUrl: "/login" })}>退出</button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: commit**

```bash
git add app/(presales)/layout.tsx app/components/AccountDropdown.tsx
git commit -m "feat(p4-task5): presales layout + account dropdown"
```

### Task 6: UploadDropzone + StageProgress 组件

**Files:**
- Create: `app/components/UploadDropzone.tsx`(.test.tsx)、`app/components/StageProgress.tsx`(.test.tsx)

- [ ] **Step 1: UploadDropzone 测试（接受 .docx/.pdf/.txt；> 10MB 拒绝并报错）**

```tsx
// app/components/UploadDropzone.test.tsx — 略，覆盖 onFileSelected 回调 / 大小校验 / 类型校验
```

- [ ] **Step 2: 实现 UploadDropzone**

```tsx
// app/components/UploadDropzone.tsx
"use client";
import { useRef, useState } from "react";

const MAX = 10 * 1024 * 1024;
const ACCEPTED = [".docx", ".pdf", ".txt"];

export function UploadDropzone({ onFileSelected }: { onFileSelected: (f: File) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  function pick(file: File) {
    setError(null);
    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    if (!ACCEPTED.includes(ext)) return setError("仅支持 .docx / .pdf / .txt");
    if (file.size > MAX) return setError("文件不能超过 10MB");
    onFileSelected(file);
  }

  return (
    <div
      onDragOver={e => { e.preventDefault(); setDragActive(true); }}
      onDragLeave={() => setDragActive(false)}
      onDrop={e => { e.preventDefault(); setDragActive(false); if (e.dataTransfer.files[0]) pick(e.dataTransfer.files[0]); }}
      onClick={() => inputRef.current?.click()}
      className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer
                  ${dragActive ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-white"}`}
    >
      <p className="text-sm text-slate-600">拖拽文件到此或点击选择</p>
      <p className="text-xs text-slate-400 mt-1">支持 .docx / .pdf / .txt，单文件 ≤ 10MB</p>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      <input ref={inputRef} type="file" accept=".docx,.pdf,.txt" className="hidden"
             onChange={e => e.target.files?.[0] && pick(e.target.files[0])} />
    </div>
  );
}
```

- [ ] **Step 3: StageProgress 实现（5 个阶段：queued → parsing → extracting → detecting → completed）**

```tsx
// app/components/StageProgress.tsx
import type { RunStatus } from "@/lib/domain/types";
const STAGES: { key: RunStatus; label: string }[] = [
  { key: "queued",     label: "排队中" },
  { key: "parsing",    label: "解析" },
  { key: "extracting", label: "抽取" },
  { key: "detecting",  label: "检测" },
  { key: "completed",  label: "完成" },
];

export function StageProgress({ status }: { status: RunStatus }) {
  const idx = STAGES.findIndex(s => s.key === status);
  return (
    <ol className="flex items-center gap-2">
      {STAGES.map((s, i) => (
        <li key={s.key} className={`flex items-center gap-1 text-xs
          ${i < idx ? "text-green-600" : i === idx ? "text-blue-600 font-medium" : "text-slate-400"}`}>
          <span className={`w-2 h-2 rounded-full ${i <= idx ? "bg-current" : "bg-slate-300"}`} />
          {s.label}
          {i < STAGES.length - 1 && <span className="mx-1 text-slate-300">→</span>}
        </li>
      ))}
    </ol>
  );
}
```

- [ ] **Step 4: 跑测试 + commit**

```bash
npx vitest run app/components/UploadDropzone.test.tsx app/components/StageProgress.test.tsx
git add app/components/UploadDropzone.tsx app/components/UploadDropzone.test.tsx \
        app/components/StageProgress.tsx app/components/StageProgress.test.tsx
git commit -m "feat(p4-task6): UploadDropzone + StageProgress"
```

### Task 7: app/components/DetectionReportView.tsx — B+C+D 三区复用组件

**Files:**
- Create: `app/components/DetectionReportView.tsx`(.test.tsx)

- [ ] **Step 1: 测试（covers: B 区计数 / C 区仅在有 globalWarnings 时渲染 / D 区按 seq 排序）**

- [ ] **Step 2: 实现**

```tsx
// app/components/DetectionReportView.tsx
"use client";
import { GlobalWarningPanel } from "./GlobalWarningPanel";
import { RequirementGroupCard } from "./RequirementGroupCard";
import type { DetectionReport } from "@/lib/domain/types";

export function DetectionReportView({
  report, filename, elapsedMs, onDownload, onReupload, onMarkFalsePositive,
}: {
  report: DetectionReport;
  filename: string;
  elapsedMs: number;
  onDownload?: () => void;
  onReupload?: () => void;
  onMarkFalsePositive: (id: string) => void;
}) {
  const total = { high: 0, medium: 0, low: 0 };
  [...report.globalWarnings, ...report.groups.flatMap(g => g.issues)].forEach(i => { total[i.severity] += 1; });

  return (
    <div className="space-y-4">
      {/* Region B：摘要 */}
      <section className="border rounded-lg p-3 bg-white flex items-center gap-4">
        <div className="flex-1">
          <h2 className="font-medium">{filename}</h2>
          <p className="text-xs text-slate-500">{new Date(report.created_at).toLocaleString()} · 耗时 {(elapsedMs / 1000).toFixed(1)}s</p>
        </div>
        <span className="text-sm">高 <b className="text-red-700">{total.high}</b></span>
        <span className="text-sm">中 <b className="text-amber-700">{total.medium}</b></span>
        <span className="text-sm">低 <b className="text-slate-600">{total.low}</b></span>
        {onDownload && <button onClick={onDownload} className="text-sm border rounded px-2 py-1">下载 JSON</button>}
        {onReupload && <button onClick={onReupload} className="text-sm border rounded px-2 py-1">重新上传</button>}
      </section>

      {/* Region C：全局警告 */}
      <GlobalWarningPanel warnings={report.globalWarnings} onMarkFalsePositive={onMarkFalsePositive} />

      {/* Region D：分组 */}
      <div className="space-y-3">
        {[...report.groups].sort((a, b) => a.seq - b.seq).map(g => (
          <RequirementGroupCard key={g.seq} seq={g.seq} name={g.name} issues={g.issues}
                                onMarkFalsePositive={onMarkFalsePositive} />
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: commit**

```bash
git add app/components/DetectionReportView.tsx app/components/DetectionReportView.test.tsx
git commit -m "feat(p4-task7): DetectionReportView (B+C+D regions)"
```

### Task 8: app/api/feedback/route.ts — 误报反馈 API

**Files:**
- Create: `app/api/feedback/route.ts`、`tests/integration/p4_feedback.test.ts`

- [ ] **Step 1: 写集成测试（POST 必传 issue_id + run_id；写入 IssueFeedback 表；同 user 同 issue 二次提交不重复）**

- [ ] **Step 2: 实现**

```ts
// app/api/feedback/route.ts
import { NextResponse } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ message: "UNAUTHORIZED" }, { status: 401 });

  const { issue_id, run_id, kind = "false_positive", note } = await req.json();
  if (!issue_id || !run_id) return NextResponse.json({ message: "missing fields" }, { status: 400 });

  await db.issueFeedback.upsert({
    where: { user_id_issue_id: { user_id: session.user.id, issue_id } },
    update: { kind, note, run_id },
    create: { user_id: session.user.id, issue_id, run_id, kind, note },
  });
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 3: 跑测试 + commit**

```bash
npx vitest run tests/integration/p4_feedback.test.ts
git add app/api/feedback/route.ts tests/integration/p4_feedback.test.ts
git commit -m "feat(p4-task8): /api/feedback for IssueFeedback writes"
```

### Task 9: app/(presales)/page.tsx — 主页 4 区域 + 状态机 + 轮询

**Files:**
- Create: `app/(presales)/page.tsx`(.test.tsx)

- [ ] **Step 1: 状态机定义**

```ts
type UiState =
  | { kind: "idle" }
  | { kind: "uploading"; file: File }
  | { kind: "running"; runId: string; status: "queued"|"parsing"|"extracting"|"detecting"; file: File }
  | { kind: "completed"; runId: string; report: DetectionReport; filename: string; elapsedMs: number }
  | { kind: "failed"; error: string };
```

- [ ] **Step 2: 实现（Client Component；上传 → POST /api/detect → SWR useSWR(`/api/detect/${id}`, swrFetcher, { refreshInterval: 2500 }) 直到 completed）**

```tsx
// app/(presales)/page.tsx
"use client";
import { useState } from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import { UploadDropzone } from "@/app/components/UploadDropzone";
import { StageProgress } from "@/app/components/StageProgress";
import { DetectionReportView } from "@/app/components/DetectionReportView";

type Status = "queued"|"parsing"|"extracting"|"detecting"|"completed"|"failed";

export default function HomePage() {
  const [runId, setRunId] = useState<string | null>(null);
  const [filename, setFilename] = useState<string>("");
  const { data, error } = useSWR(
    runId ? `/api/detect/${runId}` : null,
    swrFetcher,
    { refreshInterval: (d: any) => (d?.status === "completed" || d?.status === "failed") ? 0 : 2500 },
  );
  const status: Status | undefined = data?.status;

  async function handleFile(file: File) {
    setFilename(file.name);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/detect", { method: "POST", body: fd, credentials: "include" });
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      alert(b.message || "上传失败"); return;
    }
    const { runId: id } = await res.json();
    setRunId(id);
  }

  async function markFalsePositive(issue_id: string) {
    if (!runId) return;
    await fetch("/api/feedback", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ issue_id, run_id: runId, kind: "false_positive" }),
      credentials: "include",
    });
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-4">
      {!runId && <UploadDropzone onFileSelected={handleFile} />}
      {runId && status && status !== "completed" && status !== "failed" && (
        <div className="border rounded-lg p-4 bg-white space-y-2">
          <h2 className="text-sm font-medium">{filename}</h2>
          <StageProgress status={status as any} />
        </div>
      )}
      {status === "failed" && (
        <div className="border border-red-200 bg-red-50 rounded-lg p-4 text-red-800">
          检测失败：{data?.error || "unknown"}
          <button className="ml-3 text-sm underline" onClick={() => { setRunId(null); }}>重新上传</button>
        </div>
      )}
      {status === "completed" && data?.report && (
        <DetectionReportView
          report={data.report}
          filename={filename}
          elapsedMs={data.elapsed_ms}
          onDownload={() => location.assign(`/api/detect/${runId}/download`)}
          onReupload={() => setRunId(null)}
          onMarkFalsePositive={markFalsePositive}
        />
      )}
      {error && <p className="text-sm text-red-600">{error.message}</p>}
    </div>
  );
}
```

- [ ] **Step 3: 跑业务端 e2e 测试占位（先 skip 详细 e2e，等 Task 25 集成）**

```bash
git add app/(presales)/page.tsx app/(presales)/page.test.tsx
git commit -m "feat(p4-task9): presales home page (4 regions + polling state machine)"
```

### Task 10: 主页视觉迭代（frontend-design skill）

**Files:**
- Modify: `app/(presales)/page.tsx`、`app/(presales)/layout.tsx`、`app/components/*`（仅样式）

- [ ] **Step 1: Invoke `superpowers-systems-design:frontend-design` skill with visual companion for page `/`. Iterate until user approval. Commit final visual design.**

  - 提供给 skill 的输入：当前 `app/(presales)/page.tsx` + `app/components/DetectionReportView.tsx` + spec §5.2
  - skill 流程：mood board → 风格选 → wireframe → 高保真 → 用户 OK
  - 实施时**只改样式与结构布局**，不动业务逻辑（state machine / fetcher 不变）

- [ ] **Step 2: 测试不能挂**

```bash
npx vitest run app/components app/(presales)
```

- [ ] **Step 3: commit（最终视觉）**

```bash
git add app/(presales) app/components
git commit -m "style(p4-task10): finalize presales home visual design via frontend-design skill"
```

---

## Phase C: 业务端详情页 + 历史页（Task 11-12）

### Task 11: app/(presales)/runs/[id]/page.tsx + 面包屑

**Files:**
- Create: `app/(presales)/runs/[id]/page.tsx`、`app/components/Breadcrumb.tsx`

- [ ] **Step 1: 实现 Breadcrumb**

```tsx
// app/components/Breadcrumb.tsx
import Link from "next/link";
export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav className="text-sm text-slate-600 flex items-center gap-1">
      {items.map((it, i) => (
        <span key={i}>
          {it.href ? <Link href={it.href} className="hover:text-slate-900">{it.label}</Link> : <span>{it.label}</span>}
          {i < items.length - 1 && <span className="mx-1 text-slate-400">/</span>}
        </span>
      ))}
    </nav>
  );
}
```

- [ ] **Step 2: 实现详情页（Server Component；从 DB 拉 run 后用 `<DetectionReportView>`，权限：仅本人 + admin 可看）**

```tsx
// app/(presales)/runs/[id]/page.tsx
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { notFound, redirect } from "next/navigation";
import { Breadcrumb } from "@/app/components/Breadcrumb";
import { DetectionReportView } from "@/app/components/DetectionReportView";
import { RunDetailActions } from "./RunDetailActions";

export default async function RunDetailPage({ params }: { params: { id: string } }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const run = await db.detectionRun.findUnique({ where: { id: params.id } });
  if (!run) notFound();
  if (run.user_id !== session.user.id && session.user.role !== "admin") notFound();
  if (run.status !== "completed") {
    return <p className="p-6 text-sm">报告未完成（状态：{run.status}）</p>;
  }
  const report = run.report as any;
  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-4">
      <Breadcrumb items={[{ label: "首页", href: "/" }, { label: "历史", href: "/history" }, { label: run.filename }]} />
      <RunDetailActions runId={run.id} />
      <DetectionReportView
        report={report}
        filename={run.filename}
        elapsedMs={run.elapsed_ms ?? 0}
        onMarkFalsePositive={() => {}}  // 详情页 client-only sub-component 处理
      />
    </div>
  );
}
```

```tsx
// app/(presales)/runs/[id]/RunDetailActions.tsx
"use client";
export function RunDetailActions({ runId }: { runId: string }) {
  return (
    <div className="flex gap-2">
      <a href={`/api/detect/${runId}/download`} className="text-sm border rounded px-2 py-1">下载 JSON</a>
    </div>
  );
}
```

- [ ] **Step 3: commit**

```bash
git add app/(presales)/runs app/components/Breadcrumb.tsx
git commit -m "feat(p4-task11): /runs/[id] persistent detail page with breadcrumb"
```

### Task 12: app/(presales)/history/page.tsx — 我的历史

**Files:**
- Create: `app/(presales)/history/page.tsx`、`app/api/history/route.ts`、相应测试

- [ ] **Step 1: 历史 API（GET 当前用户 DetectionRun 列表，按 created_at desc）**

```ts
// app/api/history/route.ts
import { NextResponse } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ message: "UNAUTHORIZED" }, { status: 401 });
  const runs = await db.detectionRun.findMany({
    where: { user_id: session.user.id },
    orderBy: { created_at: "desc" },
    select: {
      id: true, filename: true, created_at: true, status: true,
      counts_high: true, counts_medium: true, counts_low: true,
    },
    take: 200,
  });
  return NextResponse.json({ runs });
}
```

- [ ] **Step 2: 历史页（Server Component；列：时间 / 文件名 / 高/中/低 / 状态 / 操作（查看 / 删除））**

```tsx
// app/(presales)/history/page.tsx
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HistoryDeleteButton } from "./HistoryDeleteButton";

export default async function HistoryPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const runs = await db.detectionRun.findMany({
    where: { user_id: session.user.id },
    orderBy: { created_at: "desc" }, take: 200,
  });
  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <h1 className="text-lg font-medium mb-3">我的检测历史</h1>
      <table className="w-full text-sm">
        <thead className="text-left text-slate-500 border-b">
          <tr><th className="py-2">时间</th><th>文件名</th><th>计数</th><th>状态</th><th>操作</th></tr>
        </thead>
        <tbody>
          {runs.map(r => (
            <tr key={r.id} className="border-b">
              <td className="py-2">{r.created_at.toLocaleString()}</td>
              <td>{r.filename}</td>
              <td>高{r.counts_high} / 中{r.counts_medium} / 低{r.counts_low}</td>
              <td>{r.status}</td>
              <td>
                {r.status === "completed" && <Link href={`/runs/${r.id}`} className="text-blue-600 mr-2">查看</Link>}
                <HistoryDeleteButton runId={r.id} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 3: HistoryDeleteButton (Client) + DELETE /api/detect/[id]（admin 看历史不删，仅删本人）**

- [ ] **Step 4: commit**

```bash
git add app/(presales)/history app/api/history
git commit -m "feat(p4-task12): /history list + delete own runs"
```

---

## Phase D: 管理端 layout + 入口（Task 13）

### Task 13: app/admin/layout.tsx + AdminTopNav + app/admin/page.tsx

**Files:**
- Create: `app/admin/layout.tsx`、`app/components/admin/AdminTopNav.tsx`、`app/admin/page.tsx`

- [ ] **Step 1: layout（Server Component；middleware 已保证 admin only，再做防御性检查）**

```tsx
// app/admin/layout.tsx
import { auth } from "@/lib/platform/auth";
import { redirect } from "next/navigation";
import { AdminTopNav } from "../components/admin/AdminTopNav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "admin") redirect("/");
  return (
    <div className="min-h-screen flex flex-col">
      <AdminTopNav userName={session.user.name ?? session.user.email!} />
      <main className="flex-1 bg-slate-50">{children}</main>
    </div>
  );
}
```

- [ ] **Step 2: AdminTopNav（含 9 项链接 M0-M8 + 退出；M6/M7/M8 链接保留路径但 P4 内部页面尚不存在 → 显示但点进去 P5 实现）**

```tsx
// app/components/admin/AdminTopNav.tsx
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

const ITEMS = [
  { href: "/admin",              label: "首页" },
  { href: "/admin/users",        label: "用户" },
  { href: "/admin/runlogs",      label: "日志" },
  { href: "/admin/dictionaries", label: "字典" },
  { href: "/admin/llm",          label: "LLM" },
  { href: "/admin/samples",      label: "样本" },
  { href: "/admin/detectors",    label: "健康度" },
  { href: "/admin/snapshots",    label: "快照" },
  { href: "/admin/usage",        label: "用量" },
  { href: "/admin/maintenance",  label: "维护" },
];

export function AdminTopNav({ userName }: { userName: string }) {
  const pathname = usePathname();
  return (
    <header className="border-b bg-white sticky top-0 z-10">
      <nav className="max-w-7xl mx-auto px-4 h-12 flex items-center gap-1 overflow-x-auto">
        <span className="font-semibold mr-3">doc-scorer · admin</span>
        {ITEMS.map(it => (
          <Link key={it.href} href={it.href}
                className={`text-sm px-2 py-1 rounded
                  ${pathname === it.href || pathname.startsWith(it.href + "/")
                    ? "bg-slate-100 font-medium" : "text-slate-600 hover:bg-slate-50"}`}>
            {it.label}
          </Link>
        ))}
        <span className="flex-1" />
        <span className="text-xs text-slate-500">{userName}</span>
        <button onClick={() => signOut({ callbackUrl: "/login" })}
                className="text-sm text-slate-600 hover:text-red-600 ml-2">退出</button>
      </nav>
    </header>
  );
}
```

- [ ] **Step 3: app/admin/page.tsx — 概览（最近 30 天检测次数 / 用户数 / LLM 调用数 / 三个最常命中的 detector）**

- [ ] **Step 4: commit**

```bash
git add app/admin app/components/admin/AdminTopNav.tsx
git commit -m "feat(p4-task13): admin layout + top nav + home overview"
```

---

## Phase E: M0 用户管理（Task 14-16）

### Task 14: app/api/admin/users/* — CRUD + reset-password + import-csv

**Files:**
- Create:
  - `app/api/admin/users/route.ts`（GET 列表 + POST 新建）
  - `app/api/admin/users/[id]/route.ts`（GET / PATCH / DELETE）
  - `app/api/admin/users/[id]/reset-password/route.ts`
  - `app/api/admin/users/import-csv/route.ts`
  - `lib/platform/csvParser.ts`(.test.ts)
  - `tests/integration/p4_admin_users.test.ts`

- [ ] **Step 1: csvParser 平台模块（用 papaparse；输入 string，输出 `{ email; name; role }[]`，行级错误返回数组）**

- [ ] **Step 2: requireAdmin helper 复用 P3 已有；写 `users` CRUD route**

```ts
// app/api/admin/users/route.ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import bcrypt from "bcryptjs";

export async function GET() {
  await requireAdmin();
  const users = await db.user.findMany({
    select: { id: true, email: true, name: true, role: true, is_active: true,
              daily_quota: true, last_login_at: true, created_at: true },
    orderBy: { created_at: "desc" },
  });
  return NextResponse.json({ users });
}

export async function POST(req: Request) {
  await requireAdmin();
  const { email, name, role = "user", daily_quota = 100, password } = await req.json();
  if (!email) return NextResponse.json({ message: "email required" }, { status: 400 });
  const initial = password || Math.random().toString(36).slice(2, 10);
  const hash = await bcrypt.hash(initial, 10);
  const u = await db.user.create({
    data: { email, name, role, daily_quota, password_hash: hash, is_active: true },
  });
  return NextResponse.json({ id: u.id, email: u.email, initial_password: password ? undefined : initial });
}
```

- [ ] **Step 3: PATCH /[id] / DELETE /[id]（删除：软删 = is_active=false，硬删另开按钮 ?hard=1）**

- [ ] **Step 4: reset-password（生成新随机串，写 password_hash，返给 admin）**

- [ ] **Step 5: import-csv（解析 → 逐行 upsert by email；返回 `{ created, updated, skipped, errors[] }`）**

- [ ] **Step 6: 集成测试**

```ts
// tests/integration/p4_admin_users.test.ts —
//   - 非 admin 401
//   - admin 创建用户、改角色、重置密码
//   - 导入 CSV 成功 + 含错误行不中断
```

- [ ] **Step 7: commit**

```bash
git add app/api/admin/users lib/platform/csvParser* tests/integration/p4_admin_users.test.ts
git commit -m "feat(p4-task14): admin users CRUD + reset password + CSV import"
```

### Task 15: app/admin/users/page.tsx + UserTable

**Files:**
- Create: `app/admin/users/page.tsx`、`app/components/admin/UserTable.tsx`

- [ ] **Step 1: page (Server) 拉初始数据 + 渲染 `<UserTable initial={users} />`**

- [ ] **Step 2: UserTable (Client) — SWR + 操作按钮（改角色、改配额、启用/停用、重置密码、添加用户、批量导入 CSV）**

- [ ] **Step 3: commit**

```bash
git add app/admin/users app/components/admin/UserTable.tsx
git commit -m "feat(p4-task15): /admin/users page (M0)"
```

### Task 16: M0 验收

- [ ] 跑 `tests/integration/p4_admin_users.test.ts` 全通过
- [ ] 手测：admin 浏览器创建一个 user → 用 /login 登录成功 → 旧 admin 收回该用户 → 用户被踢

---

## Phase F: M1 日志列表 + 详情 + LLM trace + rerun + diff（Task 17-19）

### Task 17: app/admin/runlogs/page.tsx — 列表 + 筛选 + 折叠区统计

**Files:**
- Create: `app/admin/runlogs/page.tsx`
- Modify: P3 已有的 `/api/admin/runlogs/route.ts`，本任务**只增**全局统计聚合 endpoint：`/api/admin/runlogs/stats`

- [ ] **Step 1: stats API（30 天检测总数 / 按 provider 分组 token / 按 detector_id 命中数 / P50 + P95 耗时；用 Prisma `groupBy`）**

- [ ] **Step 2: page（Region A 筛选条 + Region B 列表 SWR + Region C 折叠 stats）**

- [ ] **Step 3: 「导出 CSV」按钮（前端把当前列表序列化为 CSV blob 下载，无需后端）**

- [ ] **Step 4: commit**

```bash
git add app/admin/runlogs/page.tsx app/api/admin/runlogs/stats
git commit -m "feat(p4-task17): /admin/runlogs list + filters + stats"
```

### Task 18: app/admin/runlogs/[id]/page.tsx — 详情 + LLM trace + rerun + diff

**Files:**
- Create:
  - `app/admin/runlogs/[id]/page.tsx`
  - `app/components/admin/LLMTraceList.tsx`
  - `app/api/runs/[id]/rerun/route.ts`
  - `app/api/runs/[id]/diff/route.ts`
  - `lib/domain/runs/diff.ts`(.test.ts)

- [ ] **Step 1: lib/domain/runs/diff.ts — 同文件两次 run 按 `issue.id` 配对；输出 `{ added: Issue[]; removed: Issue[]; unchanged: Issue[]; changed: { from: Issue; to: Issue }[] }`**

```ts
// lib/domain/runs/diff.ts
import type { DetectionReport, Issue } from "@/lib/domain/types";

export interface ReportDiff {
  added: Issue[];
  removed: Issue[];
  unchanged: Issue[];
  changed: { from: Issue; to: Issue }[];
}

function flatten(r: DetectionReport): Issue[] {
  return [...r.globalWarnings, ...r.groups.flatMap(g => g.issues)];
}

export function diffReports(prev: DetectionReport, next: DetectionReport): ReportDiff {
  const prevMap = new Map(flatten(prev).map(i => [i.id, i]));
  const nextMap = new Map(flatten(next).map(i => [i.id, i]));
  const added: Issue[] = [], removed: Issue[] = [], unchanged: Issue[] = [], changed: ReportDiff["changed"] = [];
  for (const [id, n] of nextMap) {
    const p = prevMap.get(id);
    if (!p) added.push(n);
    else if (p.message !== n.message || p.severity !== n.severity) changed.push({ from: p, to: n });
    else unchanged.push(n);
  }
  for (const [id, p] of prevMap) if (!nextMap.has(id)) removed.push(p);
  return { added, removed, unchanged, changed };
}
```

- [ ] **Step 2: rerun API（POST /api/runs/[id]/rerun → 复用 storage 拉原 docx → 入队跑一次 → 返回新 runId；记录 parent_run_id）**

```ts
// app/api/runs/[id]/rerun/route.ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { storage } from "@/lib/platform/storage";
import { detectionQueue } from "@/lib/platform/queue";

export async function POST(_: Request, { params }: { params: { id: string } }) {
  await requireAdmin();
  const orig = await db.detectionRun.findUnique({ where: { id: params.id } });
  if (!orig) return NextResponse.json({ message: "not found" }, { status: 404 });
  const buffer = await storage.read(orig.upload_path);
  const newRun = await db.detectionRun.create({
    data: {
      user_id: orig.user_id, filename: orig.filename, upload_path: orig.upload_path,
      status: "queued", parent_run_id: orig.id,
    },
  });
  await detectionQueue.enqueue({ runId: newRun.id, buffer, filename: orig.filename });
  return NextResponse.json({ runId: newRun.id });
}
```

- [ ] **Step 3: diff API（GET /api/runs/[id]/diff?against=<prevRunId>，默认 against = 同 user + 同 filename 的上一次 completed run）**

- [ ] **Step 4: 详情页（用 DetectionReportView 渲染 + LLMTraceList 渲染 LLMCall 行 + rerun + diff 按钮 + 显示 parent_run_id 链接）**

- [ ] **Step 5: 调用 frontend-design skill：Invoke `superpowers-systems-design:frontend-design` skill with visual companion for page `/admin/runlogs/[id]`. Iterate until user approval. Commit final visual design.**

  - skill 输入：信息密度高的详情页 mockup（B/C/D 三区 + LLMTraceList + rerun/diff 工具栏）
  - 关注点：四象限信息层级 / 长 prompt 折叠 / token 成本可视化

- [ ] **Step 6: commit**

```bash
git add app/admin/runlogs app/components/admin/LLMTraceList.tsx \
        app/api/runs/[id]/rerun/route.ts app/api/runs/[id]/diff/route.ts \
        lib/domain/runs/diff.ts lib/domain/runs/diff.test.ts
git commit -m "feat(p4-task18): runlog detail with LLM trace + rerun + diff"
git commit -m "style(p4-task18): finalize runlog detail visual via frontend-design skill" --allow-empty
```

### Task 19: M1 集成测试

**Files:**
- Create: `tests/integration/p4_runlog_detail.test.ts`

- [ ] 测：admin 看到他人 run / rerun 写 parent_run_id / diff 正确分类 added/removed/unchanged / 非 admin 401

```bash
git add tests/integration/p4_runlog_detail.test.ts
git commit -m "test(p4-task19): runlog detail rerun + diff integration"
```

---

## Phase G: M2 字典维护（Task 20-21）

### Task 20: app/api/admin/dictionaries/* — CRUD + invalidate

**Files:**
- Create:
  - `app/api/admin/dictionaries/route.ts`（GET 全部 8 个字典）
  - `app/api/admin/dictionaries/[detectorId]/route.ts`（GET 单 / PUT 整个字典对象）
  - `tests/integration/p4_admin_dict.test.ts`

- [ ] **Step 1: GET 全部字典（仅返回 §5.10 列出的 6 个 detector：D2 / D4 / D5 / D6 / D7 / D10；D1 与 D3 不暴露）**

- [ ] **Step 2: PUT [detectorId]（事务内：写 Dictionary 当前版本 + 写 DictionaryHistory 历史 + 调 `configStore.invalidate(detectorId)`）**

```ts
// app/api/admin/dictionaries/[detectorId]/route.ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { configStore } from "@/lib/platform/configStore";

const ALLOWED = new Set(["D2", "D4", "D5", "D6", "D7", "D10"]);

export async function PUT(req: Request, { params }: { params: { detectorId: string } }) {
  const session = await requireAdmin();
  const id = params.detectorId.toUpperCase();
  if (!ALLOWED.has(id)) return NextResponse.json({ message: "detector not editable" }, { status: 400 });
  const body = await req.json();
  // 校验：detector-specific schema（在 lib/domain/detectors/types.ts 已定义）
  await db.$transaction(async tx => {
    const cur = await tx.dictionary.findUnique({ where: { detector_id: id } });
    const newVer = (cur?.version ?? 0) + 1;
    await tx.dictionaryHistory.create({
      data: { detector_id: id, version: cur?.version ?? 0, content: cur?.content ?? {}, edited_by: session.user.id },
    });
    await tx.dictionary.upsert({
      where: { detector_id: id },
      update: { content: body, version: newVer, edited_by: session.user.id },
      create: { detector_id: id, content: body, version: newVer, edited_by: session.user.id },
    });
  });
  configStore.invalidate(id);
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 3: 测试**

```ts
// tests/integration/p4_admin_dict.test.ts
//   - PUT D4 写入 → configStore.get("D4") 立即返回新值
//   - PUT D1 → 400
//   - 写入失败时事务回滚（mock invalidate throw → 历史也回滚）
//   - 跨请求验证：先 PUT D4 含新词「合理优化」，再用业务端 detect 接口跑一次预设文本，issues 中能命中该新词
```

- [ ] **Step 4: commit**

```bash
git add app/api/admin/dictionaries tests/integration/p4_admin_dict.test.ts
git commit -m "feat(p4-task20): admin dictionaries API with version + invalidate"
```

### Task 21: app/admin/dictionaries/page.tsx + DictionaryTabsEditor

**Files:**
- Create: `app/admin/dictionaries/page.tsx`、`app/components/admin/DictionaryTabsEditor.tsx`(.test.tsx)

- [ ] **Step 1: DictionaryTabsEditor — 8 个 tab**
  - D4 模糊词：单列字符串数组
  - D5 边界（数据为空 / 失败 / 并发）：三个子列表
  - D6 设备型号：正则字符串数组（保存前 try `new RegExp()` 校验）
  - D7 端关键词映射：二级表（关键词 → expected_platform 枚举）
  - D10 业务空话：单列字符串数组
  - D2 同义词对：二级表（A 词 / B 词 / kind: equivalent | ignore_drift）

- [ ] **Step 2: 通用操作**
  - 「重置为代码默认值」（前端打 GET reset endpoint，从 `configStore.getDefaults(detectorId)` 读 seed）
  - 保存按钮：PUT 整个字典 → 成功 toast「下次检测立即生效」

- [ ] **Step 3: header 提示**：`<p className="text-xs">D1 与 D3 不在 M2 暴露（详见 spec §4.2.1 例外）</p>`

- [ ] **Step 4: 调用 frontend-design skill：Invoke `superpowers-systems-design:frontend-design` skill with visual companion for page `/admin/dictionaries`. Iterate until user approval. Commit final visual design.**

  - 重点 UX：tab 切换 / 二级表的增删改 inline 编辑模式 / 重置按钮的二次确认 / 「未保存改动」徽章

- [ ] **Step 5: commit**

```bash
git add app/admin/dictionaries app/components/admin/DictionaryTabsEditor.tsx app/components/admin/DictionaryTabsEditor.test.tsx
git commit -m "feat(p4-task21): /admin/dictionaries 8-tab editor"
git commit -m "style(p4-task21): finalize dictionaries visual via frontend-design skill" --allow-empty
```

---

## Phase H: M3 LLM 配置（Task 22-23）

### Task 22: app/api/admin/llm/* — 含 active 切换事务

**Files:**
- Create:
  - `app/api/admin/llm/route.ts`（GET 列表 / POST 新建）
  - `app/api/admin/llm/[id]/route.ts`（GET / PATCH / DELETE）
  - `app/api/admin/llm/[id]/test/route.ts`（POST 测试连接）
  - `app/api/admin/llm/[id]/activate/route.ts`（POST 激活，事务内把其他全部 is_active=false）
  - `tests/integration/p4_admin_llm.test.ts`

- [ ] **Step 1: PATCH [id] — 当 body.is_active === true 时走事务**

```ts
// app/api/admin/llm/[id]/activate/route.ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";

export async function POST(_: Request, { params }: { params: { id: string } }) {
  await requireAdmin();
  await db.$transaction([
    db.lLMConfig.updateMany({ where: { is_active: true }, data: { is_active: false } }),
    db.lLMConfig.update({ where: { id: params.id }, data: { is_active: true } }),
  ]);
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: 测试连接（用 LLM client 发一次 ping）**

- [ ] **Step 3: 集成测试：并发激活两个 config 时，最终唯一 active**

```bash
git add app/api/admin/llm tests/integration/p4_admin_llm.test.ts
git commit -m "feat(p4-task22): admin LLM API with active toggle in transaction"
```

### Task 23: app/admin/llm/page.tsx + 配额子页 + LLMConfigForm

**Files:**
- Create: `app/admin/llm/page.tsx`、`app/components/admin/LLMConfigForm.tsx`、`app/admin/llm/quotas/page.tsx`

- [ ] **Step 1: LLMConfigForm（Provider 下拉 + API Key 密文 + Base URL + Model + 温度 + 超时 + 重试 + 测试连接 + 保存 + 激活）**

- [ ] **Step 2: 配额管理子页（按用户列表，每行显示 daily_quota，inline 编辑 → PATCH /api/admin/users/[id]）**

- [ ] **Step 3: commit**

```bash
git add app/admin/llm app/components/admin/LLMConfigForm.tsx
git commit -m "feat(p4-task23): /admin/llm + per-user quota subpage"
```

---

## Phase I: M4 样本库 + 回归（Task 24-26）

### Task 24: prisma/schema.prisma 增 RegressionRun（如未存在） + lib/domain/samples/regressionRunner.ts

**Files:**
- Modify: `prisma/schema.prisma`（如 P3 未加 RegressionRun，本任务追加）
- Create: `lib/domain/samples/regressionRunner.ts`(.test.ts)

- [ ] **Step 1: schema 增 RegressionRun**

```prisma
model RegressionRun {
  id           String   @id @default(cuid())
  started_by   String
  started_at   DateTime @default(now())
  finished_at  DateTime?
  results      Json     // [{ sample_id, expected, actual, matched, missed, false_positive, status }]
  dict_versions Json    // { D1: 3, D4: 7, ... }
}
```

- [ ] **Step 2: regressionRunner 输入 `samples` 数组 + injected `runDetection(buffer)` → 输出 `RegressionResult[]`**

```ts
// lib/domain/samples/regressionRunner.ts
import type { Issue } from "@/lib/domain/types";

export interface SampleSpec {
  id: string;
  filename: string;
  buffer: Buffer;
  expected: {
    min_issues_must_hit?: { detector_id: string; pattern?: string }[];
    must_not_hit?: { detector_id: string; pattern?: string }[];
    tolerable_total_range?: [number, number];
  };
}
export interface RegressionResult {
  sample_id: string;
  expected_count: number;
  actual_count: number;
  matched: number;
  missed: number;
  false_positive: number;
  status: "pass" | "warn_missed" | "warn_fp" | "fail";
}

export async function runRegression(
  samples: SampleSpec[],
  detect: (buf: Buffer) => Promise<Issue[]>,
): Promise<RegressionResult[]> {
  const results: RegressionResult[] = [];
  for (const s of samples) {
    const issues = await detect(s.buffer);
    const must = s.expected.min_issues_must_hit ?? [];
    let matched = 0;
    for (const m of must) {
      if (issues.some(i => i.detector_id === m.detector_id && (!m.pattern || i.message.includes(m.pattern)))) matched++;
    }
    const missed = must.length - matched;
    const not = s.expected.must_not_hit ?? [];
    let fp = 0;
    for (const n of not) {
      if (issues.some(i => i.detector_id === n.detector_id && (!n.pattern || i.message.includes(n.pattern)))) fp++;
    }
    const expected_count = must.length;
    const actual_count = issues.length;
    let status: RegressionResult["status"] = "pass";
    if (missed > 0 && fp > 0) status = "fail";
    else if (missed > 0) status = "warn_missed";
    else if (fp > 0) status = "warn_fp";
    results.push({ sample_id: s.id, expected_count, actual_count, matched, missed, false_positive: fp, status });
  }
  return results;
}
```

- [ ] **Step 3: 单测 + commit**

```bash
git add prisma lib/domain/samples
git commit -m "feat(p4-task24): RegressionRun schema + regressionRunner"
```

### Task 25: scripts/runRegression.ts + app/api/admin/samples/run-regression/route.ts

**Files:**
- Create:
  - `scripts/runRegression.ts`（命令行：`tsx scripts/runRegression.ts`）
  - `app/api/admin/samples/route.ts`（GET 列表 / POST 新增样本 + expected_issues）
  - `app/api/admin/samples/[id]/route.ts`（GET / PATCH / DELETE）
  - `app/api/admin/samples/run-regression/route.ts`（POST 触发后台 job，立即返回 regression_run_id）
  - `app/api/admin/samples/regressions/[id]/route.ts`（GET 单次回归结果 + 上一次 diff）

- [ ] **Step 1: scripts/runRegression.ts — 读 SAMPLES_DIR 下所有样本 + expected.json + 跑 detect + 写 RegressionRun 表**

- [ ] **Step 2: API run-regression — fork `scripts/runRegression.ts`（用 `child_process.spawn`），返回 RegressionRun.id；前端轮询 `/api/admin/samples/regressions/[id]` 直到 finished_at 非空**

- [ ] **Step 3: 「将当前结果设为基线」 → 把 results 中的 actual_count + 真实命中拷回 sample.expected_issues，写 Sample 表**

- [ ] **Step 4: commit**

```bash
git add scripts/runRegression.ts app/api/admin/samples
git commit -m "feat(p4-task25): samples API + run-regression background job"
```

### Task 26: app/admin/samples/page.tsx + SampleRegressionTable

**Files:**
- Create: `app/admin/samples/page.tsx`、`app/components/admin/SampleRegressionTable.tsx`

- [ ] **Step 1: page — 列出样本 + 上传（multipart）+ 编辑 expected_issues 弹窗 + 「跑全部」按钮（触发 POST run-regression + SWR 轮询结果）**

- [ ] **Step 2: SampleRegressionTable — 列：样本 / 期望 / 实际 / 匹配 / 漏报 / 误报 / 状态（含 emoji，spec §5.12 已示例）**

- [ ] **Step 3: 「diff 上次回归运行」 — 对比当前 vs `RegressionRun.findMany({ orderBy: started_at desc, take: 2 })` 倒数第二条**

- [ ] **Step 4: commit**

```bash
git add app/admin/samples app/components/admin/SampleRegressionTable.tsx
git commit -m "feat(p4-task26): /admin/samples + run-regression UI"
```

---

## Phase J: M5 健康度（Task 27-28）

### Task 27: lib/domain/detectors/health.ts + app/api/admin/detectors/health/route.ts

**Files:**
- Create:
  - `lib/domain/detectors/health.ts`(.test.ts)
  - `app/api/admin/detectors/health/route.ts`

- [ ] **Step 1: health.ts 计算函数**

```ts
// lib/domain/detectors/health.ts
import type { DetectionRun, IssueFeedback, RegressionRun, Dictionary } from "@prisma/client";

export interface DetectorHealthRow {
  detector_id: string;
  total_runs: number;       // 累计跑过次数
  total_issues: number;     // 累计 issues 总数
  avg_issues_per_run: number;
  real_hit_rate: number;    // 30 天活跃率
  regression_hit_rate: number; // L3 must-hit / total
  fp_count: number;         // 用户标"误报"次数
  dict_version: number | null;
}

export function computeHealth(input: {
  runs30d: DetectionRun[];           // 仅 last 30d completed
  feedback: IssueFeedback[];
  latestRegression: RegressionRun | null;
  dictionaries: Dictionary[];
  detectorIds: string[];
}): DetectorHealthRow[] { /* … 纯函数 */ }
```

- [ ] **Step 2: API 聚合 — 拉数据丢给 computeHealth**

- [ ] **Step 3: 单测 + 集成测试 + commit**

```bash
git add lib/domain/detectors/health.ts lib/domain/detectors/health.test.ts \
        app/api/admin/detectors/health
git commit -m "feat(p4-task27): detector health aggregation API (M5)"
```

### Task 28: app/admin/detectors/page.tsx + DetectorHealthTable + drill-down + 角色聚合

**Files:**
- Create:
  - `app/admin/detectors/page.tsx`
  - `app/admin/detectors/[id]/page.tsx`（drill-down）
  - `app/components/admin/DetectorHealthTable.tsx`

- [ ] **Step 1: 主表格（8 行 detector × 7 列指标 + 字典版本号）**

- [ ] **Step 2: drill-down `[id]` — 历史命中分布柱图（用 SVG 自绘 / 不引图表库，spec 没要求酷炫） + 该 detector 上反复被标误报的 issue 列表（按 fp_count desc）**

- [ ] **Step 3: 「按角色聚合」开关 — 重新拉 health API + role=user|admin 过滤 runs**

- [ ] **Step 4: commit**

```bash
git add app/admin/detectors app/components/admin/DetectorHealthTable.tsx
git commit -m "feat(p4-task28): /admin/detectors health table + drill-down + role view"
```

---

## Phase K: 端到端验收（Task 29-30）

### Task 29: tests/integration/p4_business_e2e.test.ts — 业务端完整链路

**Files:**
- Create: `tests/integration/p4_business_e2e.test.ts`

- [ ] **Step 1: 用 supertest + Next 测试 server 跑：**
  1. POST /api/auth/callback/credentials 登录普通 user
  2. POST /api/detect 上传国电南瑞样本
  3. 轮询 /api/detect/[id] 直到 status=completed
  4. GET /api/detect/[id]/download 拿到 JSON
  5. POST /api/feedback 标第一条 issue 误报
  6. GET /api/history 看到该 run
  7. DELETE /api/detect/[id]（自删）
  8. admin 登录 → GET /api/admin/runlogs 仍然能看到该 run

- [ ] **Step 2: 跑通 + commit**

```bash
npx vitest run tests/integration/p4_business_e2e.test.ts
git add tests/integration/p4_business_e2e.test.ts
git commit -m "test(p4-task29): business end-to-end happy path"
```

### Task 30: P4 最终回归 + tag

**Files:**
- Modify: `README.md`

- [ ] **Step 1: README 增"业务端使用 / 管理端模块"一节，描述 9 个 admin 路由（M0-M8 中 M0-M5 实装、M6-M8 P5 实装）**

- [ ] **Step 2: 跑全部测试 + ESLint + tsc**

```bash
npx vitest run
npx eslint app lib --ext .ts,.tsx
npx tsc --noEmit
npm run build  # Next 构建跑通
```
Expected: 全绿。

- [ ] **Step 3: 手测验收清单**

  - [ ] presales 用户：上传 docx → 看到阶段进度依次推进 → 看到 DetectionReport（B+C+D 三区） → 排序正确 → 点「这是误报」成功（admin 在 M5 看到 fp_count++）
  - [ ] presales 用户：刷新主页 → /history 看到刚才的检测 → 点击「查看」 → /runs/[id] 显示同样报告（持久 URL）
  - [ ] admin：M0 创建一个 user → 该 user 能登录
  - [ ] admin：M1 列表筛选 + 全局统计折叠区可见 + P95 数值合理 + 详情页 LLM trace 展示完整
  - [ ] admin：M1 详情「重新跑一次」生效 + 「diff 上一次」分类正确（added/removed/unchanged）
  - [ ] admin：M2 字典编辑 D4 加一条 → 保存 → 立即用 /api/detect 跑预设文本 → 命中新字典词
  - [ ] admin：M2 D1/D3 不在 8 个 tab 中
  - [ ] admin：M3 添加新 LLM config + 激活 → 只剩这一个 is_active
  - [ ] admin：M4 「跑全部样本」 → 国电南瑞样本 status=pass 或 warn_missed（≤ 4 漏报） → 「设为基线」生效
  - [ ] admin：M5 8 个 detector 的 hit_rate 数字与 M1 列表 detector 命中数排行一致
  - [ ] 视觉：主页 / M1 详情 / M2 字典三页通过 frontend-design skill 走完一轮且 commit 上有 `style(p4-task*)`
  - [ ] 非 admin 访问 /admin/* → 重定向到 /

- [ ] **Step 4: 打 tag**

```bash
git tag -a p4-complete -m "P4: business UI + admin M0-M5 complete"
git log --oneline | head -40
```

- [ ] **Step 5: commit README**

```bash
git add README.md
git commit -m "docs(p4-task30): update README with business + admin usage"
```

---

## Acceptance Criteria（汇总）

- [x] 业务端 4 区域主页 + /runs/[id] + /history 全部跑通
- [x] M0 用户 CRUD + CSV 导入
- [x] M1 列表 + 详情 + LLM trace + rerun + diff
- [x] M2 八个字典 tab + 保存触发 invalidate
- [x] M3 LLMConfig CRUD + 激活事务
- [x] M4 样本库 + 跑全部回归 + 设基线 + diff 上次
- [x] M5 detector health 看板 + drill-down + 角色聚合
- [x] /api/feedback、/api/runs/[id]/rerun、/api/runs/[id]/diff 三个补充 API 单测/集成测试通过
- [x] 主页 + M1 详情 + M2 字典三页通过 frontend-design skill 单独迭代
- [x] tests/integration/p4_*.test.ts 全部绿
- [x] ESLint + tsc + Next build 绿

## Risks & Mitigations

| 风险 | 缓解 |
|---|---|
| frontend-design skill 迭代不可控时长 | 每个视觉 task 单列 commit，迭代未完成可先 land 业务逻辑，后续 commit 视觉 |
| M2 字典保存 → invalidate → detector 立即生效的并发竞态 | 集成测试 Task 20 Step 3 显式覆盖：先 PUT，再 detect，断言新词命中 |
| M4 跑全部回归耗时长，HTTP 30s 可能超时 | run-regression 走 spawn 异步 + RegressionRun 表持久化 + 前端 SWR 轮询 |
| LLM 激活事务在 PostgreSQL 默认隔离下并发激活两份 | Task 22 集成测试用 `Promise.all([activate(a), activate(b)])` 验证最终唯一 |
| jsdom 测试的 IntersectionObserver / ResizeObserver 缺失 | tests/setup-dom.ts 里 stub 这两个全局 API |
| Next 14 RSC + SWR 在 layout 拉数据被 hydrate mismatch | 严格区分 Server vs Client component，SWR 仅在 client 子组件 |
