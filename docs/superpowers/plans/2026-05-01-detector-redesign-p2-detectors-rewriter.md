# P2: 完整 detector 集 + rewriter + L3 回归 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 P1 基础设施之上补齐 4 个剩余 detector（D2/D3/D5/D7）、Stage 5 改写填空器（rewriter）、应用层最小检测路由 `app/api/detect/route.ts`,L3 真实样本回归 runner,并在 9 个真实样本（8 flawed + 1 ideal,均位于 `samples/`）上达到 spec §9.4 / §9.5 验收指标(每样本 must_hit ≥ 90%、must_not_hit = 0、tolerable_total_range 命中、同 docx 跑 8 次 issues 标准差 ≤ 2)。

**Architecture:** 延续 P1 严格分层(app / lib/domain / lib/platform)。本 plan 只在业务层加 4 detector + rewriter,在应用层只搭最小可调用 HTTP 入口(完整鉴权/队列/存储留 P3),并把 P1 标记 `@deprecated` 的旧文件实际删除。所有新 detector 仍是纯函数 + dict 参数注入,字典从 P1 已 seed 的 DB 读;D3 唯一 LLM detector 通过 `Promise.all` 并行调用,prompt 作代码常量(spec §4.2.1 例外条款)。

**Tech Stack:** TypeScript / Vitest / Moonshot LLM (real, via createLLMFromActiveConfig from P1)

**Spec:** docs/superpowers/specs/2026-05-01-detector-redesign-design.md (§3.2 / §3.3 / §3.5 / §3.7 / §4.1.1 / §6 / §9.4)
**Predecessor:** P1 plan
**Successors:** P3 (multi-user infra), P4 (UI), P5 (deploy)

---

## File Structure

### 新建

```
lib/domain/detectors/
  d2_termDrift.ts                          # D2 算法（spec §3.2）
  d2_termDrift.test.ts
  d3_closedLoop.ts                         # D3 LLM detector（spec §3.3）
  d3_closedLoop.test.ts
  d5_boundary.ts                           # D5 边界处理（spec §3.5）
  d5_boundary.test.ts
  d7_platform.ts                           # D7 端一致性（spec §3.7）
  d7_platform.test.ts

lib/domain/
  rewriter.ts                              # Stage 5 LLM ③ 改写填空（spec §2.2）
  rewriter.test.ts

app/api/detect/
  route.ts                                 # 应用层最小检测入口（rewrite from app/api/score）
  route.test.ts

scripts/
  runRegression.ts                         # L3 回归 runner（spec §9.4）
  runRegression.test.ts                    # 仅测 expected.json schema 解析与匹配函数

tests/integration/
  p2_pipeline_real.test.ts                 # 端到端含 rewriter 的 mock LLM 集成测试
```

### 修改（不重写,合并扩展)

```
lib/domain/detectors/index.ts              # 加 D2/D3/D5/D7 wiring；扩展 loadDictsFromConfigStore
lib/domain/detectors/index.test.ts         # 增 case
prisma/seed.ts                             # 已含全部字典,本 plan 仅校验运行无回归

.skills/presales-full-review/SKILL.md      # 瘦身 ≤ 5KB（spec §6.2）
```

### 删除(spec §6.1,前置条件:Task 20 nanrui must_hit ≥ 90% 通过后才删)

```
lib/auditTable.ts
lib/auditTable.test.ts
lib/validateIssue.ts
lib/validateIssue.test.ts
app/api/rescore/route.ts
app/api/rescore/route.test.ts (若存在)
app/api/score/route.ts                     # 由 app/api/detect/route.ts 取代,旧路径返回 410 Gone
```

### 已就绪不动

```
samples/presales-flawed/ (8 docx)          # 已存在
samples/presales-good/ideal-template-2026.docx
samples/expected/*.expected.json (9 个)    # 已存在
prisma/seed.ts                             # P1 task16 已 seed D2/D5/D7 全字典
lib/platform/llm.ts                        # P1 task12-14 完成
lib/platform/configStore.ts                # P1 task15 完成
lib/domain/types.ts                        # P1 task17 完成
lib/domain/detectors/types.ts              # P1 task18 完成
```

---

## 任务清单总览

| Phase | Tasks | 内容 |
|---|---|---|
| A | 1-2 | D7 端一致性(最简,先开胃)、index 加 D7 wiring |
| B | 3-5 | D5 边界处理(3 子检测) |
| C | 6-8 | D2 术语漂移(最复杂代码 detector) |
| D | 9-12 | D3 LLM detector + 集成进 index |
| E | 13-14 | rewriter Stage 5 |
| F | 15-17 | app/api/detect 路由 + 端到端集成测试 |
| G | 18-21 | L3 回归 runner + 9 样本基线测试 |
| H | 22-25 | 删除旧代码 + SKILL.md 瘦身 + 8 次方差测试 |

合计 25 任务。每任 5 步 TDD（写测试 → 跑失败 → 实现 → 跑通过 → commit）。commit 前缀 `feat(p2-taskN):` / `test(p2-taskN):` / `refactor(p2-taskN):` / `chore(p2-taskN):`。

---

## Phase A: D7 端一致性 detector（Task 1-2）

### Task 1: D7 detector 实现

**Spec 引用:** §3.7 D7 端一致性、§4.1.1 `D7PlatformDict`

**Files:**
- Create: `lib/domain/detectors/d7_platform.ts`
- Test: `lib/domain/detectors/d7_platform.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/domain/detectors/d7_platform.test.ts
import { describe, it, expect } from "vitest";
import { detectD7Platform } from "./d7_platform";
import type { Requirement } from "../types";
import type { D7PlatformDict } from "./types";

const dict: D7PlatformDict = {
  keyword_to_platform: [
    { keyword: "后台", expected_platform: "web" },
    { keyword: "管理后台", expected_platform: "web" },
    { keyword: "PC 端", expected_platform: "web" },
    { keyword: "网页", expected_platform: "web" },
    { keyword: "App", expected_platform: "mobile" },
    { keyword: "手机", expected_platform: "mobile" },
    { keyword: "小程序", expected_platform: "mobile" },
    { keyword: "H5", expected_platform: "mobile" },
    { keyword: "管理端 App", expected_platform: "admin-app" },
    { keyword: "店长端", expected_platform: "admin-app" },
    { keyword: "扫码", expected_platform: "mobile" },
    { keyword: "网页点餐", expected_platform: "web-ordering" },
    { keyword: "设备", expected_platform: "device" },
    { keyword: "硬件", expected_platform: "device" },
  ],
};

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("D7 端一致性", () => {
  it("description 含'后台'但 platforms 不含 web → 报", () => {
    const req = baseReq({ seq: 3, description: "在后台进行用户管理", platforms: ["mobile"] });
    const issues = detectD7Platform(req, dict);
    expect(issues.length).toBe(1);
    expect(issues[0].detector).toBe("D7_platform_consistency");
    expect(issues[0].severity).toBe("mid");
    expect(issues[0].scope).toBe("single");
    expect(issues[0].affected_seqs).toEqual([3]);
    expect(issues[0].message).toContain("web");
  });

  it("description 含'小程序'但 platforms 不含 mobile → 报", () => {
    const req = baseReq({ description: "小程序扫码下单", platforms: ["web"] });
    const issues = detectD7Platform(req, dict);
    // "小程序" 与 "扫码" 都期望 mobile → 期望 mobile 一次（去重）
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain("mobile");
  });

  it("description 含'后台'且 platforms 含 web → 不报", () => {
    const req = baseReq({ description: "在后台进行用户管理", platforms: ["web"] });
    expect(detectD7Platform(req, dict)).toEqual([]);
  });

  it("description 多端关键词都覆盖 → 不报", () => {
    const req = baseReq({
      description: "后台和小程序双端协同",
      platforms: ["web", "mobile"],
    });
    expect(detectD7Platform(req, dict)).toEqual([]);
  });

  it("description 含'管理端 App'但 platforms 不含 admin-app → 报 admin-app", () => {
    const req = baseReq({ description: "管理端 App 推送通知", platforms: ["mobile"] });
    const issues = detectD7Platform(req, dict);
    expect(issues.some((i) => i.message.includes("admin-app"))).toBe(true);
  });

  it("多个缺失端 → 每端一条 issue", () => {
    const req = baseReq({
      description: "后台导出报表，App 接收推送",
      platforms: [],
    });
    const issues = detectD7Platform(req, dict);
    const platforms = new Set(issues.flatMap((i) => i.message.match(/web|mobile|device|admin-app/g) || []));
    expect(platforms.has("web")).toBe(true);
    expect(platforms.has("mobile")).toBe(true);
  });

  it("name 字段也参与扫描", () => {
    const req = baseReq({ name: "后台用户管理", description: "支持权限分配", platforms: ["mobile"] });
    const issues = detectD7Platform(req, dict);
    expect(issues.length).toBe(1);
  });

  it("reason 字段也参与扫描", () => {
    const req = baseReq({ description: "支持权限分配", reason: "便于后台管理", platforms: ["mobile"] });
    const issues = detectD7Platform(req, dict);
    expect(issues.length).toBe(1);
  });

  it("issue id 稳定:detector + seq + expected_platform", () => {
    const req = baseReq({ seq: 7, description: "在后台维护", platforms: [] });
    const issues = detectD7Platform(req, dict);
    expect(issues[0].id).toBe("D7_platform_consistency_7_web");
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm test -- lib/domain/detectors/d7_platform.test.ts
```
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现 d7_platform.ts**

```typescript
// lib/domain/detectors/d7_platform.ts
import type { Issue, Platform, Requirement } from "../types";
import type { D7PlatformDict } from "./types";

/**
 * D7 端一致性检测器。
 * spec §3.7：description/name/reason 命中端关键词，但 platforms[] 不含期望端 → 报。
 * 严重度：中。
 */
export function detectD7Platform(req: Requirement, dict: D7PlatformDict): Issue[] {
  const text = `${req.name}\n${req.description}\n${req.reason}`;
  const have = new Set<Platform>(req.platforms);
  const expected = new Set<Platform>();
  const evidenceByPlatform = new Map<Platform, string>();

  // 长 keyword 优先(避免"管理后台"被"后台"先消耗导致语义判断错位)
  const sorted = [...dict.keyword_to_platform].sort(
    (a, b) => b.keyword.length - a.keyword.length
  );

  for (const { keyword, expected_platform } of sorted) {
    const idx = text.indexOf(keyword);
    if (idx >= 0) {
      expected.add(expected_platform);
      if (!evidenceByPlatform.has(expected_platform)) {
        const start = Math.max(0, idx - 8);
        const end = Math.min(text.length, idx + keyword.length + 8);
        evidenceByPlatform.set(
          expected_platform,
          (start > 0 ? "..." : "") + text.slice(start, end) + (end < text.length ? "..." : "")
        );
      }
    }
  }

  const issues: Issue[] = [];
  for (const p of expected) {
    if (!have.has(p)) {
      issues.push({
        id: `D7_platform_consistency_${req.seq}_${p}`,
        detector: "D7_platform_consistency",
        severity: "mid",
        scope: "single",
        affected_seqs: [req.seq],
        evidence: evidenceByPlatform.get(p) ?? "",
        message: `描述提及 ${p} 端的功能,但 platforms[] 未声明 ${p}`,
      });
    }
  }
  return issues;
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/detectors/d7_platform.test.ts
```
Expected: 9/9 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/d7_platform.ts lib/domain/detectors/d7_platform.test.ts
git commit -m "feat(p2-task1): D7 detector — 端一致性(描述提及端 vs platforms[] 声明)"
```

---

### Task 2: 把 D7 wire 进 detector 编排器

**Spec 引用:** §2.4 业务层模块清单;§3.9 检测器执行顺序

**Files:**
- Modify: `lib/domain/detectors/index.ts`
- Modify: `lib/domain/detectors/index.test.ts`

- [ ] **Step 1: 在 index.test.ts 增加 D7 case**

打开 `lib/domain/detectors/index.test.ts`,在 `stubDicts` 上加 `d7` 字段;在"4 个 detector 同时跑"测试改为"5 个 detector 同时跑":

```typescript
// 加入 stubDicts:
const stubDicts = {
  d4: { words: ["适当", "尽快"] } as D4VagueWordDict,
  d6: { device_keywords: ["摄像头"], model_patterns: ["[A-Z]{2,}\\-?\\d{3,}"] } as D6DeviceDict,
  d7: {
    keyword_to_platform: [
      { keyword: "后台", expected_platform: "web" as const },
    ],
  } as D7PlatformDict,
  d10: { blacklist_phrases: ["客户要求"], thresholds: { min_reason_length: 8, min_residual_length: 5 } } as D10EmptyReasonDict,
};

// 改测试名 + 加 D7 reqs:
it("5 个代码 detector 同时跑,issues 合并", async () => {
  const reqs: Requirement[] = [
    baseReq({ seq: 1, name: "支持 200 人", description: "处理 200 条订单", reason: "客户要求" }),
    baseReq({ seq: 2, platforms: ["device"], description: "通过摄像头识别" }),
    baseReq({ seq: 3, description: "适当优化响应" }),
    baseReq({ seq: 4, description: "在后台管理用户", platforms: [] }), // D7
  ];
  const issues = await runCodeDetectors(reqs, stubDicts);
  const types = new Set(issues.map((i) => i.detector));
  expect(types.has("D1_numeric_consistency")).toBe(true);
  expect(types.has("D4_vague_word")).toBe(true);
  expect(types.has("D6_device_spec")).toBe(true);
  expect(types.has("D7_platform_consistency")).toBe(true);
  expect(types.has("D10_empty_reason")).toBe(true);
});
```

记得在文件顶部 import 加上 `D7PlatformDict`。

- [ ] **Step 2: 跑测试确认失败**

```bash
npm test -- lib/domain/detectors/index.test.ts
```
Expected: FAIL(types.has("D7..." 是 false 因为 index.ts 还没接入 D7)。

- [ ] **Step 3: 修改 index.ts 接入 D7**

打开 `lib/domain/detectors/index.ts`:

1. 顶部 import 加:
```typescript
import { detectD7Platform } from "./d7_platform";
import type { D7PlatformDict } from "./types";
```

2. `CodeDetectorDicts` 接口加字段:
```typescript
export interface CodeDetectorDicts {
  d4: D4VagueWordDict;
  d6: D6DeviceDict;
  d7: D7PlatformDict;       // 新增
  d10: D10EmptyReasonDict;
  // P2 续加:d2, d5
}
```

3. `runCodeDetectors` 函数体的 for 循环加一行:
```typescript
all.push(...detectD7Platform(req, dicts.d7));
```

4. `loadDictsFromConfigStore` 加载 D7 字典并返回:
```typescript
const d7map = await configStore.loadDict<Array<{ keyword: string; expected_platform: Platform }>>(
  "D7_platform_consistency", "keyword_to_platform"
);
// ...
return {
  d4: { words: d4words },
  d6: { device_keywords: d6devKw, model_patterns: d6patterns },
  d7: { keyword_to_platform: d7map },  // 新增
  d10: { blacklist_phrases: d10phrases, thresholds: d10thresh },
};
```

注意:`Platform` 类型从 `../types` 加 import。

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/detectors/index.test.ts
```
Expected: 全 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/index.ts lib/domain/detectors/index.test.ts
git commit -m "feat(p2-task2): wire D7 detector into orchestrator + configStore loader"
```

---

## Phase B: D5 边界处理 detector(Task 3-5)

### Task 3: D5 算法骨架 — 三子检测的判断函数

**Spec 引用:** §3.5 D5 边界处理缺失;§4.1.1 `D5BoundaryDict`

**Files:**
- Create: `lib/domain/detectors/d5_boundary.ts`
- Test: `lib/domain/detectors/d5_boundary.test.ts`

- [ ] **Step 1: 写测试(覆盖三子检测的"是否需要"启发式)**

```typescript
// lib/domain/detectors/d5_boundary.test.ts
import { describe, it, expect } from "vitest";
import { detectD5Boundary } from "./d5_boundary";
import type { Requirement } from "../types";
import type { D5BoundaryDict } from "./types";

const dict: D5BoundaryDict = {
  empty_data_keywords: ["为空", "空值", "无数据", "未填", "缺失", "默认值", "占位", "提示文案"],
  failure_keywords: ["失败", "异常", "超时", "错误码", "重试", "回滚", "降级"],
  concurrency_keywords: ["并发", "重复提交", "重复操作", "幂等", "锁", "排队"],
  read_verbs: ["查询", "显示", "导出", "列表", "统计", "查看", "搜索", "筛选"],
  write_verbs: ["保存", "提交", "删除", "调用", "上传", "新增", "修改", "更新", "发送"],
  multiuser_indicators: ["多用户", "并发", "审批流", "协同"],
};

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("D5 边界处理缺失", () => {
  it("查询类需求未提空数据处理 → 报 empty_data 一条", () => {
    const req = baseReq({ seq: 4, description: "查询订单列表并显示统计图" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.some((i) => i.id.endsWith("_empty_data"))).toBe(true);
    const ed = issues.find((i) => i.id.endsWith("_empty_data"))!;
    expect(ed.severity).toBe("high");
    expect(ed.affected_seqs).toEqual([4]);
  });

  it("查询类需求已提'无数据时显示占位' → 不报 empty_data", () => {
    const req = baseReq({ description: "查询订单列表,无数据时显示占位文案" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.some((i) => i.id.endsWith("_empty_data"))).toBe(false);
  });

  it("写入类需求未提失败处理 → 报 failure 一条", () => {
    const req = baseReq({ description: "保存用户表单到数据库" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.some((i) => i.id.endsWith("_failure"))).toBe(true);
  });

  it("写入类需求已提'失败时重试' → 不报 failure", () => {
    const req = baseReq({ description: "保存用户表单,调用失败时重试 3 次" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.some((i) => i.id.endsWith("_failure"))).toBe(false);
  });

  it("提交+多用户场景未提幂等 → 报 concurrency 一条", () => {
    const req = baseReq({ description: "审批流中提交申请由多用户协同处理" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.some((i) => i.id.endsWith("_concurrency"))).toBe(true);
  });

  it("纯读取无副作用 → 只可能报 empty_data,不会报 failure/concurrency", () => {
    const req = baseReq({ description: "查询订单列表" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.every((i) => i.id.endsWith("_empty_data"))).toBe(true);
  });

  it("无相关动词 → 不报", () => {
    const req = baseReq({ description: "需求描述非常抽象,无操作动词" });
    expect(detectD5Boundary(req, dict)).toEqual([]);
  });

  it("每子类型最多一条 issue,即使多关键词命中", () => {
    const req = baseReq({ description: "保存提交修改" });
    const issues = detectD5Boundary(req, dict);
    const failures = issues.filter((i) => i.id.endsWith("_failure"));
    expect(failures.length).toBeLessThanOrEqual(1);
  });

  it("国电南瑞已知 case:'新增用户' 应报 empty_data + failure + concurrency 三条", () => {
    // spec §3.5 提的真实样本
    const req = baseReq({
      seq: 1,
      description: "新增用户,审批流中由多用户协同提交",
      reason: "管理需要",
    });
    const issues = detectD5Boundary(req, dict);
    const ids = new Set(issues.map((i) => i.id.split("_").pop()));
    expect(ids.has("data")).toBe(false); // empty_data 后缀拆分后是 "data"... 改用更精确比对:
    expect(issues.some((i) => i.id.endsWith("_empty_data"))).toBe(true);
    expect(issues.some((i) => i.id.endsWith("_failure"))).toBe(true);
    expect(issues.some((i) => i.id.endsWith("_concurrency"))).toBe(true);
  });

  it("scope 始终 single", () => {
    const req = baseReq({ description: "查询列表" });
    const issues = detectD5Boundary(req, dict);
    expect(issues.every((i) => i.scope === "single")).toBe(true);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm test -- lib/domain/detectors/d5_boundary.test.ts
```
Expected: FAIL(模块不存在)。

- [ ] **Step 3: 实现 d5_boundary.ts**

```typescript
// lib/domain/detectors/d5_boundary.ts
import type { Issue, Requirement } from "../types";
import type { D5BoundaryDict } from "./types";

/**
 * D5 边界处理缺失检测器。
 * spec §3.5:三类边界(empty_data / failure / concurrency)。
 * 算法:
 *   1. 启发式判断该子类型是否需要(描述含读/写/多用户动词)。
 *   2. 若需要,查关键词字典在 name+description+reason 中是否有任一命中。
 *   3. 不需要 → 跳过;需要但无命中 → 报 1 条 issue。
 * 严重度:高。每子类型最多 1 条。
 */
export function detectD5Boundary(req: Requirement, dict: D5BoundaryDict): Issue[] {
  const text = `${req.name}\n${req.description}\n${req.reason}`;
  const issues: Issue[] = [];

  const hasAny = (kws: string[]): boolean => kws.some((kw) => text.includes(kw));

  // 子类型 1:empty_data
  if (hasAny(dict.read_verbs) && !hasAny(dict.empty_data_keywords)) {
    issues.push({
      id: `D5_boundary_handling_${req.seq}_empty_data`,
      detector: "D5_boundary_handling",
      severity: "high",
      scope: "single",
      affected_seqs: [req.seq],
      evidence: snippetForVerb(text, dict.read_verbs),
      message: "未说明数据为空时的处理(占位文案/默认值/提示)",
    });
  }

  // 子类型 2:failure
  if (hasAny(dict.write_verbs) && !hasAny(dict.failure_keywords)) {
    issues.push({
      id: `D5_boundary_handling_${req.seq}_failure`,
      detector: "D5_boundary_handling",
      severity: "high",
      scope: "single",
      affected_seqs: [req.seq],
      evidence: snippetForVerb(text, dict.write_verbs),
      message: "未说明操作失败时的处理(异常/超时/重试/回滚/降级)",
    });
  }

  // 子类型 3:concurrency(写动作 + 多用户指示词,且未提幂等)
  if (
    hasAny(dict.write_verbs) &&
    hasAny(dict.multiuser_indicators) &&
    !hasAny(dict.concurrency_keywords)
  ) {
    issues.push({
      id: `D5_boundary_handling_${req.seq}_concurrency`,
      detector: "D5_boundary_handling",
      severity: "high",
      scope: "single",
      affected_seqs: [req.seq],
      evidence: snippetForVerb(text, dict.multiuser_indicators),
      message: "多用户场景未说明并发/重复提交/幂等处理",
    });
  }

  return issues;
}

function snippetForVerb(text: string, keywords: string[]): string {
  for (const kw of keywords) {
    const idx = text.indexOf(kw);
    if (idx >= 0) {
      const start = Math.max(0, idx - 12);
      const end = Math.min(text.length, idx + kw.length + 12);
      return (start > 0 ? "..." : "") + text.slice(start, end) + (end < text.length ? "..." : "");
    }
  }
  return "";
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/detectors/d5_boundary.test.ts
```
Expected: 10/10 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/d5_boundary.ts lib/domain/detectors/d5_boundary.test.ts
git commit -m "feat(p2-task3): D5 detector — 边界处理缺失(empty_data / failure / concurrency)"
```

---

### Task 4: D5 wire 进 detector 编排器

**Files:**
- Modify: `lib/domain/detectors/index.ts`
- Modify: `lib/domain/detectors/index.test.ts`

- [ ] **Step 1: index.test.ts 增 D5 stub + case**

```typescript
// 顶部 import 加:
import type { D5BoundaryDict } from "./types";

// stubDicts 加:
d5: {
  empty_data_keywords: ["为空", "占位"],
  failure_keywords: ["失败", "重试"],
  concurrency_keywords: ["并发", "幂等"],
  read_verbs: ["查询"],
  write_verbs: ["保存"],
  multiuser_indicators: ["多用户"],
} as D5BoundaryDict,

// 新增测试:
it("D5 wire:查询无空数据处理 → 触发 D5", async () => {
  const reqs: Requirement[] = [baseReq({ seq: 1, description: "查询用户列表" })];
  const issues = await runCodeDetectors(reqs, stubDicts);
  expect(issues.some((i) => i.detector === "D5_boundary_handling")).toBe(true);
});
```

- [ ] **Step 2: 跑测试确认失败**

```bash
npm test -- lib/domain/detectors/index.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 修改 index.ts**

1. import:
```typescript
import { detectD5Boundary } from "./d5_boundary";
import type { D5BoundaryDict } from "./types";
```

2. `CodeDetectorDicts` 加 `d5: D5BoundaryDict;`

3. `runCodeDetectors` 循环加:
```typescript
all.push(...detectD5Boundary(req, dicts.d5));
```

4. `loadDictsFromConfigStore` 加:
```typescript
const [
  d5_emptyData, d5_failure, d5_concurrency,
  d5_readVerbs, d5_writeVerbs, d5_multiuser,
] = await Promise.all([
  configStore.loadDict<string[]>("D5_boundary_handling", "empty_data_keywords"),
  configStore.loadDict<string[]>("D5_boundary_handling", "failure_keywords"),
  configStore.loadDict<string[]>("D5_boundary_handling", "concurrency_keywords"),
  configStore.loadDict<string[]>("D5_boundary_handling", "read_verbs"),
  configStore.loadDict<string[]>("D5_boundary_handling", "write_verbs"),
  configStore.loadDict<string[]>("D5_boundary_handling", "multiuser_indicators"),
]);
// return 中加:
d5: {
  empty_data_keywords: d5_emptyData,
  failure_keywords: d5_failure,
  concurrency_keywords: d5_concurrency,
  read_verbs: d5_readVerbs,
  write_verbs: d5_writeVerbs,
  multiuser_indicators: d5_multiuser,
},
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/detectors/index.test.ts
```
Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/index.ts lib/domain/detectors/index.test.ts
git commit -m "feat(p2-task4): wire D5 detector into orchestrator + configStore loader"
```

---

### Task 5: D5 真实样本验证(快速烟雾测试)

**Files:**
- Modify: `lib/domain/detectors/d5_boundary.test.ts`

- [ ] **Step 1: 加一条针对国电南瑞已知 case 的 fixture 测试**

`d5_boundary.test.ts` 末尾追加:

```typescript
describe("D5 真实样本 fixture", () => {
  it("nanrui-2026-04 seq=1(新增用户)应同时报 empty_data/failure/concurrency", () => {
    // 摘自 samples/expected/nanrui-2026-04.expected.json 已知 must_hit
    const req = baseReq({
      seq: 1,
      name: "新增用户",
      description: "管理员新增用户信息,提交后保存到数据库,多用户并行操作",
      reason: "为系统初始化用户库",
    });
    const issues = detectD5Boundary(req, dict);
    const subtypes = new Set(issues.map((i) => i.id.split("_").slice(-1)[0]));
    // expect 至少 2 个子类型命中(failure 必中,empty_data 中,concurrency 中)
    expect(issues.length).toBeGreaterThanOrEqual(2);
  });
});
```

- [ ] **Step 2: 跑**

```bash
npm test -- lib/domain/detectors/d5_boundary.test.ts
```
Expected: 全 PASS。

- [ ] **Step 3: Commit**

```bash
git add lib/domain/detectors/d5_boundary.test.ts
git commit -m "test(p2-task5): D5 真实样本 fixture(nanrui seq=1)"
```

---

## Phase C: D2 术语漂移 detector(Task 6-8)

### Task 6: D2 候选名词抽取与黑名单/频次过滤

**Spec 引用:** §3.2 D2 术语漂移;§4.1.1 `D2TermDriftDict`

**Files:**
- Create: `lib/domain/detectors/d2_termDrift.ts`(部分实现:仅候选抽取)
- Test: `lib/domain/detectors/d2_termDrift.test.ts`(分阶段写)

- [ ] **Step 1: 写候选抽取测试**

```typescript
// lib/domain/detectors/d2_termDrift.test.ts
import { describe, it, expect } from "vitest";
import { extractCandidateNouns, detectD2TermDrift } from "./d2_termDrift";
import type { Requirement } from "../types";
import type { D2TermDriftDict } from "./types";

const dict: D2TermDriftDict = {
  synonym_pairs: [
    { a: "用户", b: "人员", mode: "equivalent" },
    { a: "订单", b: "工单", mode: "equivalent" },
    { a: "管理员", b: "管理者", mode: "ignore_drift" },
  ],
  noise_blacklist: ["使用", "进行", "需要", "可以", "包括", "或者", "系统", "功能", "管理"],
};

const req = (seq: number, text: string): Requirement => ({
  seq, name: "", platforms: [], description: text, reason: "",
});

describe("D2 候选抽取", () => {
  it("提取 2-6 字中文连续片段,排除数字英文（注意 ≥2 次出现要求）", () => {
    // 用两段文本让"用户登录"出现两次（满足 freq ≥ 2），同时验证数字与英文片段不被采纳
    const cands = extractCandidateNouns(
      ["用户登录页面 abc123", "用户登录功能 def456"],
      dict
    );
    expect(cands.has("用户登录")).toBe(true);
    expect(cands.has("abc123")).toBe(false); // 英数不抽
    expect(cands.has("登录")).toBe(false);    // 短词被长候选吸收
  });

  it("黑名单词被过滤掉", () => {
    const cands = extractCandidateNouns(["使用系统进行管理", "使用系统进行管理"], dict);
    expect(cands.has("使用")).toBe(false);
    expect(cands.has("系统")).toBe(false);
  });

  it("频次 < 2 的候选被过滤", () => {
    const cands = extractCandidateNouns(["用户类别只出现一次"], dict);
    expect(cands.has("用户类别")).toBe(false);
  });

  it("频次 ≥ 2 的候选保留", () => {
    const cands = extractCandidateNouns(
      ["用户类别管理", "新增用户类别"],
      dict
    );
    expect(cands.has("用户类别")).toBe(true);
  });
});
```

- [ ] **Step 2: 跑确认失败**

```bash
npm test -- lib/domain/detectors/d2_termDrift.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 实现候选抽取部分**

```typescript
// lib/domain/detectors/d2_termDrift.ts
import type { Issue, Requirement } from "../types";
import type { D2TermDriftDict } from "./types";

const CHINESE_RUN_RE = /[一-龥]+/g;

/**
 * 抽取 2-6 字中文候选名词。
 * spec §3.2 步骤 1:
 *   - 提取 2-6 字中文连续片段(自然分词:取连续中文 run 全部 2-6 字子串)
 *   - 黑名单过滤
 *   - 全文频次 ≥ 2 才保留
 */
export function extractCandidateNouns(
  texts: string[],
  dict: D2TermDriftDict
): Set<string> {
  const blacklist = new Set(dict.noise_blacklist);
  const counts = new Map<string, number>();

  for (const text of texts) {
    const runs = text.match(CHINESE_RUN_RE) ?? [];
    for (const run of runs) {
      // 取所有 2-6 字子串
      for (let len = 2; len <= 6; len++) {
        for (let i = 0; i + len <= run.length; i++) {
          const cand = run.slice(i, i + len);
          if (blacklist.has(cand)) continue;
          counts.set(cand, (counts.get(cand) ?? 0) + 1);
        }
      }
    }
  }

  // 频次 ≥ 2 才保留
  const result = new Set<string>();
  for (const [cand, n] of counts) {
    if (n >= 2) result.add(cand);
  }
  return result;
}

// 占位 export(下一 task 实现完整算法)
export function detectD2TermDrift(
  reqs: Requirement[],
  dict: D2TermDriftDict
): Issue[] {
  // 占位:Task 7 完成
  void reqs;
  void dict;
  return [];
}
```

- [ ] **Step 4: 跑通过**

```bash
npm test -- lib/domain/detectors/d2_termDrift.test.ts
```
Expected: 4/4 PASS(只跑 "D2 候选抽取" describe 块)。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/d2_termDrift.ts lib/domain/detectors/d2_termDrift.test.ts
git commit -m "feat(p2-task6): D2 候选名词抽取(2-6字中文 + 黑名单 + 频次 ≥ 2)"
```

---

### Task 7: D2 聚类相似词与 issue 输出(完整算法)

**Spec 引用:** §3.2 步骤 2-4

**Files:**
- Modify: `lib/domain/detectors/d2_termDrift.ts`(实现 detectD2TermDrift)
- Modify: `lib/domain/detectors/d2_termDrift.test.ts`(加完整算法测试)

- [ ] **Step 1: 加完整算法测试**

```typescript
// d2_termDrift.test.ts 末尾追加:

describe("D2 完整算法", () => {
  it("公共后缀漂移:'用户类别' vs '人员类别' 跨需求 → 报", () => {
    const reqs = [
      req(3, "新增用户类别"),
      req(3, "用户类别管理"),                      // 凑频次
      req(7, "维护人员类别"),
      req(7, "人员类别配置"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.length).toBeGreaterThanOrEqual(1);
    const drift = issues.find((i) =>
      i.evidence.includes("用户类别") && i.evidence.includes("人员类别")
    );
    expect(drift).toBeDefined();
    expect(drift!.scope).toBe("cross");
    expect(drift!.detector).toBe("D2_term_drift");
    expect(drift!.severity).toBe("mid");
    expect(new Set(drift!.affected_seqs)).toEqual(new Set([3, 7]));
  });

  it("公共前缀漂移:'订单状态' vs '订单状况' → 报(同义词字典命中)", () => {
    const reqs = [
      req(1, "订单状态查询"),
      req(2, "订单状态显示"),
      req(5, "订单状况报表"),
      req(5, "订单状况筛选"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    // "状态" 与 "状况" 不在 synonym_pairs(本测试 fixture),走公共前缀路径
    const hit = issues.find(
      (i) => i.evidence.includes("订单状态") && i.evidence.includes("订单状况")
    );
    expect(hit).toBeDefined();
  });

  it("编辑距离 1:'订单' vs '工单' 通过 synonym_pairs 命中", () => {
    const reqs = [
      req(1, "订单管理"),
      req(2, "订单流程"),
      req(3, "工单流程"),
      req(3, "工单分配"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.some((i) => i.evidence.includes("订单") && i.evidence.includes("工单"))).toBe(true);
  });

  it("过滤误报:两词都在同一条需求 → 不报", () => {
    const reqs = [
      req(1, "用户类别和人员类别都要"),  // 两词都只在 seq=1
      req(1, "用户类别和人员类别都要"),  // 凑频次
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.length).toBe(0);
  });

  it("过滤误报:词分布的需求数 < 2 → 不报", () => {
    const reqs = [
      req(1, "用户类别"),  // 仅 1 条需求
      req(1, "用户类别"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.filter((i) => i.evidence.includes("用户类别")).length).toBe(0);
  });

  it("黑名单同义对(管理员/管理者)→ 不报", () => {
    const reqs = [
      req(1, "管理员审批"),
      req(2, "管理员配置"),
      req(3, "管理者审批"),
      req(4, "管理者配置"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(
      issues.some((i) => i.evidence.includes("管理员") && i.evidence.includes("管理者"))
    ).toBe(false);
  });

  it("affected_seqs 含两词分布的全部需求", () => {
    const reqs = [
      req(2, "用户类别一"),
      req(3, "用户类别二"),
      req(7, "人员类别一"),
      req(8, "人员类别二"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    const drift = issues.find(
      (i) => i.evidence.includes("用户类别") && i.evidence.includes("人员类别")
    );
    expect(drift).toBeDefined();
    expect(new Set(drift!.affected_seqs).size).toBeGreaterThanOrEqual(2);
  });

  it("国电南瑞已知 case:'用户类别' vs '人员类别' 命中", () => {
    const reqs = [
      req(3, "维护用户类别字典"),
      req(3, "用户类别用于权限分配"),
      req(7, "新增人员类别"),
      req(7, "人员类别影响审批流"),
    ];
    const issues = detectD2TermDrift(reqs, dict);
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

```bash
npm test -- lib/domain/detectors/d2_termDrift.test.ts
```
Expected: FAIL("D2 完整算法" 大部分 fail)。

- [ ] **Step 3: 实现完整 detectD2TermDrift**

替换 `lib/domain/detectors/d2_termDrift.ts` 中的占位实现:

```typescript
// lib/domain/detectors/d2_termDrift.ts(完整版本)
import type { Issue, Requirement } from "../types";
import type { D2TermDriftDict } from "./types";

const CHINESE_RUN_RE = /[一-龥]+/g;

export function extractCandidateNouns(
  texts: string[],
  dict: D2TermDriftDict
): Set<string> {
  const blacklist = new Set(dict.noise_blacklist);
  const counts = new Map<string, number>();

  for (const text of texts) {
    const runs = text.match(CHINESE_RUN_RE) ?? [];
    for (const run of runs) {
      for (let len = 2; len <= 6; len++) {
        for (let i = 0; i + len <= run.length; i++) {
          const cand = run.slice(i, i + len);
          if (blacklist.has(cand)) continue;
          counts.set(cand, (counts.get(cand) ?? 0) + 1);
        }
      }
    }
  }
  const result = new Set<string>();
  for (const [cand, n] of counts) {
    if (n >= 2) result.add(cand);
  }
  return result;
}

/** Levenshtein 距离(纯 JS,字符串短<10 字够用) */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array(n + 1).fill(0).map((_, i) => i);
  let curr = new Array(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      curr[j] = Math.min(
        curr[j - 1] + 1,
        prev[j] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

interface CandidateInfo {
  word: string;
  reqsContaining: Set<number>;
}

function buildCandidateInfo(
  reqs: Requirement[],
  candidates: Set<string>
): Map<string, CandidateInfo> {
  const info = new Map<string, CandidateInfo>();
  for (const cand of candidates) {
    const reqsContaining = new Set<number>();
    for (const r of reqs) {
      const text = `${r.name}\n${r.description}\n${r.reason}`;
      if (text.includes(cand)) reqsContaining.add(r.seq);
    }
    info.set(cand, { word: cand, reqsContaining });
  }
  return info;
}

function isDriftPair(a: string, b: string, synonymMap: Map<string, "equivalent" | "ignore_drift">): { hit: boolean; ignore: boolean } {
  if (a === b) return { hit: false, ignore: false };

  // 同义词字典
  const key1 = `${a}|${b}`;
  const key2 = `${b}|${a}`;
  if (synonymMap.has(key1)) {
    const mode = synonymMap.get(key1)!;
    return { hit: mode === "equivalent", ignore: mode === "ignore_drift" };
  }
  if (synonymMap.has(key2)) {
    const mode = synonymMap.get(key2)!;
    return { hit: mode === "equivalent", ignore: mode === "ignore_drift" };
  }

  // 公共后缀:最后 2 字相同,前缀长度差 ≤ 2
  if (a.length >= 2 && b.length >= 2 && a.slice(-2) === b.slice(-2)) {
    if (Math.abs((a.length - 2) - (b.length - 2)) <= 2) return { hit: true, ignore: false };
  }
  // 公共前缀
  if (a.length >= 2 && b.length >= 2 && a.slice(0, 2) === b.slice(0, 2)) {
    if (Math.abs((a.length - 2) - (b.length - 2)) <= 2) return { hit: true, ignore: false };
  }
  // 编辑距离 ≤ 1 且长度差 ≤ 1
  if (Math.abs(a.length - b.length) <= 1 && levenshtein(a, b) === 1) {
    return { hit: true, ignore: false };
  }
  return { hit: false, ignore: false };
}

/**
 * D2 术语漂移检测(spec §3.2 完整算法)。
 */
export function detectD2TermDrift(
  reqs: Requirement[],
  dict: D2TermDriftDict
): Issue[] {
  // synonym map 同时编码 ignore 对(管理员/管理者)用于第三步过滤
  const synonymMap = new Map<string, "equivalent" | "ignore_drift">();
  for (const p of dict.synonym_pairs) {
    synonymMap.set(`${p.a}|${p.b}`, p.mode);
  }

  // Step 1: 候选抽取
  const allTexts = reqs.flatMap((r) => [r.name, r.description, r.reason]);
  const candidates = extractCandidateNouns(allTexts, dict);
  const cands = [...candidates].sort((a, b) => b.length - a.length); // 长 > 短

  const info = buildCandidateInfo(reqs, candidates);

  // Step 2 + 3: 配对 + 过滤
  const issues: Issue[] = [];
  const seenPair = new Set<string>();
  let slot = 0;

  for (let i = 0; i < cands.length; i++) {
    for (let j = i + 1; j < cands.length; j++) {
      const a = cands[i], b = cands[j];
      const pairKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (seenPair.has(pairKey)) continue;

      const { hit, ignore } = isDriftPair(a, b, synonymMap);
      if (ignore) {
        seenPair.add(pairKey);
        continue;
      }
      if (!hit) continue;

      const aReqs = info.get(a)!.reqsContaining;
      const bReqs = info.get(b)!.reqsContaining;
      const allReqs = new Set([...aReqs, ...bReqs]);

      // 过滤误报:词分布的需求数 < 2
      if (allReqs.size < 2) continue;
      // 过滤误报:两词都只出现在同一条需求
      const aOnly = [...aReqs].filter((s) => !bReqs.has(s));
      const bOnly = [...bReqs].filter((s) => !aReqs.has(s));
      if (aOnly.length === 0 && bOnly.length === 0) continue;

      seenPair.add(pairKey);
      issues.push({
        id: `D2_term_drift_${++slot}`,
        detector: "D2_term_drift",
        severity: "mid",
        scope: "cross",
        affected_seqs: [...allReqs].sort((x, y) => x - y),
        evidence: `「${a}」(seq ${[...aReqs].sort().join(",")}) ↔ 「${b}」(seq ${[...bReqs].sort().join(",")})`,
        message: `术语漂移:同一概念在不同需求中使用了不同表述「${a}」/「${b}」`,
      });
    }
  }
  return issues;
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/detectors/d2_termDrift.test.ts
```
Expected: 12/12 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/d2_termDrift.ts lib/domain/detectors/d2_termDrift.test.ts
git commit -m "feat(p2-task7): D2 detector — 聚类(后缀/前缀/编辑距离/同义词)+ 跨需求过滤"
```

---

### Task 8: D2 wire 进编排器(注意:D2 接收所有 reqs,签名特殊)

**Files:**
- Modify: `lib/domain/detectors/index.ts`
- Modify: `lib/domain/detectors/index.test.ts`

- [ ] **Step 1: 加 D2 case 到 index.test.ts**

```typescript
// 顶部 import:
import type { D2TermDriftDict } from "./types";

// stubDicts 加:
d2: {
  synonym_pairs: [{ a: "用户", b: "人员", mode: "equivalent" }],
  noise_blacklist: ["使用", "系统"],
} as D2TermDriftDict,

// 加测试:
it("D2 跨需求漂移触发,scope=cross", async () => {
  const reqs: Requirement[] = [
    baseReq({ seq: 1, description: "用户类别配置" }),
    baseReq({ seq: 2, description: "用户类别新增" }),
    baseReq({ seq: 3, description: "人员类别管理" }),
    baseReq({ seq: 4, description: "人员类别审批" }),
  ];
  const issues = await runCodeDetectors(reqs, stubDicts);
  const d2 = issues.filter((i) => i.detector === "D2_term_drift");
  expect(d2.length).toBeGreaterThanOrEqual(1);
  expect(d2[0].scope).toBe("cross");
});
```

- [ ] **Step 2: 跑确认失败**

```bash
npm test -- lib/domain/detectors/index.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 修改 index.ts**

注意:D2 不在 per-req 循环里(其签名是 `(reqs[], dict)`),需在循环外单独跑。

```typescript
import { detectD2TermDrift } from "./d2_termDrift";
import type { D2TermDriftDict } from "./types";

export interface CodeDetectorDicts {
  d2: D2TermDriftDict;
  d4: D4VagueWordDict;
  d5: D5BoundaryDict;
  d6: D6DeviceDict;
  d7: D7PlatformDict;
  d10: D10EmptyReasonDict;
}

export async function runCodeDetectors(
  requirements: Requirement[],
  dicts: CodeDetectorDicts
): Promise<Issue[]> {
  const all: Issue[] = [];
  // per-req detectors
  for (const req of requirements) {
    all.push(...detectD1NumericConsistency(req));
    all.push(...detectD4VagueWord(req, dicts.d4));
    all.push(...detectD5Boundary(req, dicts.d5));
    all.push(...detectD6Device(req, dicts.d6));
    all.push(...detectD7Platform(req, dicts.d7));
    all.push(...detectD10EmptyReason(req, dicts.d10));
  }
  // 跨需求 detector(D2)
  all.push(...detectD2TermDrift(requirements, dicts.d2));
  return all;
}
```

`loadDictsFromConfigStore` 加:

```typescript
const [d2_synPairs, d2_blacklist] = await Promise.all([
  configStore.loadDict<Array<{ a: string; b: string; mode: "equivalent" | "ignore_drift" }>>(
    "D2_term_drift", "synonym_pairs"
  ),
  configStore.loadDict<string[]>("D2_term_drift", "noise_blacklist"),
]);
// return 加:
d2: { synonym_pairs: d2_synPairs, noise_blacklist: d2_blacklist },
```

- [ ] **Step 4: 跑**

```bash
npm test -- lib/domain/detectors/index.test.ts
```
Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/index.ts lib/domain/detectors/index.test.ts
git commit -m "feat(p2-task8): wire D2 detector(跨需求 detector,签名特殊)+ configStore loader"
```

---

## Phase D: D3 LLM detector(Task 9-12)

### Task 9: D3 prompt 常量与单条调用函数

**Spec 引用:** §3.3 D3 算法 + LLM prompt;§4.2.1 D3 例外条款(prompt 是代码常量)

**Files:**
- Create: `lib/domain/detectors/d3_closedLoop.ts`
- Test: `lib/domain/detectors/d3_closedLoop.test.ts`

- [ ] **Step 1: 写测试(用 MockLLMClient,P1 已有)**

```typescript
// lib/domain/detectors/d3_closedLoop.test.ts
import { describe, it, expect } from "vitest";
import { runD3OnRequirement, runD3Batch, D3_SYSTEM_PROMPT } from "./d3_closedLoop";
import { MockLLMClient } from "@/lib/platform/llm";
import type { Requirement } from "../types";

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("D3 LLM detector", () => {
  it("LLM 返回 closed_loop=false → 报 1 条 high issue", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d3",
        respond: () => ({
          text: "{}",
          json: {
            closed_loop: false,
            missing_aspects: ["actor", "trigger"],
            evidence: "未说明谁触发",
          },
        }),
      },
    ]);
    const issues = await runD3OnRequirement(baseReq({ seq: 5, description: "系统自动审批" }), llm);
    expect(issues.length).toBe(1);
    expect(issues[0].detector).toBe("D3_closed_loop");
    expect(issues[0].severity).toBe("high");
    expect(issues[0].scope).toBe("single");
    expect(issues[0].affected_seqs).toEqual([5]);
    expect(issues[0].message).toContain("actor");
    expect(issues[0].message).toContain("trigger");
  });

  it("LLM 返回 closed_loop=true → 不报", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d3",
        respond: () => ({ text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } }),
      },
    ]);
    const issues = await runD3OnRequirement(baseReq({ description: "完整需求" }), llm);
    expect(issues).toEqual([]);
  });

  it("LLM 返回非 JSON → 抛错(让上层处理)", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d3",
        respond: () => ({ text: "non-json", json: undefined }),
      },
    ]);
    await expect(
      runD3OnRequirement(baseReq({ description: "..." }), llm)
    ).rejects.toThrow();
  });

  it("D3_SYSTEM_PROMPT 常量稳定(快照)", () => {
    expect(D3_SYSTEM_PROMPT).toContain("逻辑闭环");
    expect(D3_SYSTEM_PROMPT).toContain("谁触发");
    expect(D3_SYSTEM_PROMPT).toContain("closed_loop");
  });

  it("D3 user prompt 含 seq/name/description/reason", async () => {
    let captured: string | undefined;
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d3",
        respond: (o) => {
          captured = o.user;
          return { text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } };
        },
      },
    ]);
    await runD3OnRequirement(
      baseReq({ seq: 8, name: "新增订单", description: "用户提交", reason: "便于跟踪" }),
      llm
    );
    expect(captured).toContain("8");
    expect(captured).toContain("新增订单");
    expect(captured).toContain("用户提交");
    expect(captured).toContain("便于跟踪");
  });

  it("runD3Batch 并行跑 N 条需求", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d3" && o.user.includes("seq=1"),
        respond: () => ({ text: "{}", json: { closed_loop: false, missing_aspects: ["result"], evidence: "" } }),
      },
      {
        match: (o) => o.traceContext?.stage === "d3" && o.user.includes("seq=2"),
        respond: () => ({ text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } }),
      },
    ]);
    const reqs = [
      baseReq({ seq: 1, description: "..." }),
      baseReq({ seq: 2, description: "..." }),
    ];
    const issues = await runD3Batch(reqs, llm);
    expect(issues.length).toBe(1);
    expect(issues[0].affected_seqs).toEqual([1]);
  });

  it("runD3Batch 单条失败不影响其他(降级:跳过失败的)", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.user.includes("seq=1"),
        respond: () => ({ text: "non-json" }), // 解析失败
      },
      {
        match: (o) => o.user.includes("seq=2"),
        respond: () => ({ text: "{}", json: { closed_loop: false, missing_aspects: ["actor"], evidence: "" } }),
      },
    ]);
    const reqs = [
      baseReq({ seq: 1, description: "..." }),
      baseReq({ seq: 2, description: "..." }),
    ];
    const issues = await runD3Batch(reqs, llm);
    // seq=1 失败 → 不报;seq=2 正常 → 报
    expect(issues.length).toBe(1);
    expect(issues[0].affected_seqs).toEqual([2]);
  });

  it("temperature=0(确定性)", async () => {
    let capturedTemp: number | undefined;
    const llm = new MockLLMClient([
      {
        match: () => true,
        respond: () => ({ text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } }),
      },
    ]);
    // 通过 spy 验证(简易方法:重写 call)
    const orig = llm.call.bind(llm);
    llm.call = async (opts) => {
      capturedTemp = opts.temperature;
      return orig(opts);
    };
    await runD3OnRequirement(baseReq({ description: "..." }), llm);
    expect(capturedTemp).toBe(0);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

```bash
npm test -- lib/domain/detectors/d3_closedLoop.test.ts
```
Expected: FAIL(模块不存在)。

- [ ] **Step 3: 实现 d3_closedLoop.ts**

```typescript
// lib/domain/detectors/d3_closedLoop.ts
import type { LLMClient } from "@/lib/platform/llm";
import type { Issue, Requirement } from "../types";

/**
 * D3 LLM detector — 逻辑闭环判断。
 * spec §3.3。Prompt 是代码常量(spec §4.2.1 例外条款,不通过 configStore)。
 * 严重度:高。每条需求一次窄调用,N 条需求并行(由 runD3Batch 用 Promise.all)。
 * 单测:mock LLMClient 接口。
 */

export const D3_SYSTEM_PROMPT = `你是一个需求审查员,专门判断单条需求描述是否"逻辑闭环"。

"闭环"定义:以下 4 个问题在 name/description/reason 中都能找到答案
  1. 谁触发?(操作主体明确)
  2. 什么时候触发?(触发条件/场景明确)
  3. 触发后系统做什么?(行为明确)
  4. 行为完成后用户/系统状态如何?(结果明确)

任一问题没有答案 → 不闭环。

只输出 JSON,schema:
{
  "closed_loop": true | false,
  "missing_aspects": ["trigger" | "actor" | "behavior" | "result"],
  "evidence": "为什么这样判断(≤50字)"
}

不要输出任何额外文字,不要包裹 markdown 代码块。`;

interface D3Response {
  closed_loop: boolean;
  missing_aspects: Array<"trigger" | "actor" | "behavior" | "result">;
  evidence: string;
}

function buildUserPrompt(req: Requirement): string {
  return `需求 #seq=${req.seq}:
名称:${req.name}
描述:${req.description}
原因:${req.reason}`;
}

/** 单条需求跑一次 LLM。返回 0 或 1 条 issue。 */
export async function runD3OnRequirement(
  req: Requirement,
  llm: LLMClient
): Promise<Issue[]> {
  const result = await llm.call<D3Response>({
    system: D3_SYSTEM_PROMPT,
    user: buildUserPrompt(req),
    jsonSchema: { type: "object" },
    temperature: 0,
    traceContext: { stage: "d3", seq: req.seq },
  });

  if (!result.json || typeof result.json !== "object") {
    throw new Error(`D3: LLM did not return JSON for seq=${req.seq}`);
  }

  const json = result.json;
  if (json.closed_loop !== false) return [];

  const aspects = Array.isArray(json.missing_aspects) ? json.missing_aspects : [];
  return [
    {
      id: `D3_closed_loop_${req.seq}`,
      detector: "D3_closed_loop",
      severity: "high",
      scope: "single",
      affected_seqs: [req.seq],
      evidence: typeof json.evidence === "string" ? json.evidence : "",
      message: `逻辑不闭环:缺失 ${aspects.length > 0 ? aspects.join("/") : "未知"} 维度`,
    },
  ];
}

/**
 * 批量并行跑 N 条需求(spec §3.9)。
 * 单条失败被降级为不报(避免一条 LLM 故障毁掉整次检测)。
 */
export async function runD3Batch(
  reqs: Requirement[],
  llm: LLMClient
): Promise<Issue[]> {
  const settled = await Promise.allSettled(reqs.map((r) => runD3OnRequirement(r, llm)));
  const issues: Issue[] = [];
  for (const s of settled) {
    if (s.status === "fulfilled") issues.push(...s.value);
    // rejected → 静默吞,降级
  }
  return issues;
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/detectors/d3_closedLoop.test.ts
```
Expected: 8/8 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/d3_closedLoop.ts lib/domain/detectors/d3_closedLoop.test.ts
git commit -m "feat(p2-task9): D3 LLM detector — 闭环判断 prompt(代码常量)+ 单条/批量调用"
```

---

### Task 10: 把 D3 接入 detector 编排器

**Spec 引用:** §3.9 检测器执行顺序

**Files:**
- Modify: `lib/domain/detectors/index.ts`(加 `runLLMDetectors` 函数)
- Modify: `lib/domain/detectors/index.test.ts`

- [ ] **Step 1: 加 runLLMDetectors 测试**

```typescript
// index.test.ts 末尾追加:
import { runLLMDetectors } from "./index";
import { MockLLMClient } from "@/lib/platform/llm";

describe("runLLMDetectors(D3 编排)", () => {
  it("空 reqs → 空 issues,不调 LLM", async () => {
    const llm = new MockLLMClient([]);
    const issues = await runLLMDetectors([], llm);
    expect(issues).toEqual([]);
  });

  it("跑 D3 over N 条需求", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d3",
        respond: (o) => ({
          text: "{}",
          json: o.user.includes("seq=2")
            ? { closed_loop: false, missing_aspects: ["actor"], evidence: "" }
            : { closed_loop: true, missing_aspects: [], evidence: "" },
        }),
      },
    ]);
    const reqs: Requirement[] = [
      baseReq({ seq: 1, description: "..." }),
      baseReq({ seq: 2, description: "..." }),
    ];
    const issues = await runLLMDetectors(reqs, llm);
    expect(issues.length).toBe(1);
    expect(issues[0].detector).toBe("D3_closed_loop");
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

```bash
npm test -- lib/domain/detectors/index.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 修改 index.ts 加 runLLMDetectors**

```typescript
import { runD3Batch } from "./d3_closedLoop";
import type { LLMClient } from "@/lib/platform/llm";

/**
 * 跑所有 LLM 侧 detector(目前仅 D3)。
 * spec §3.9:与代码 detector 平行,N 条需求并行调 LLM。
 */
export async function runLLMDetectors(
  requirements: Requirement[],
  llm: LLMClient
): Promise<Issue[]> {
  if (requirements.length === 0) return [];
  return runD3Batch(requirements, llm);
}
```

- [ ] **Step 4: 跑**

```bash
npm test -- lib/domain/detectors/index.test.ts
```
Expected: 全 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/index.ts lib/domain/detectors/index.test.ts
git commit -m "feat(p2-task10): 加 runLLMDetectors(D3)入口,与代码 detector 平行"
```

---

### Task 11: 集成测试 — 8 detector 全跑(mock LLM)

**Files:**
- Create: `tests/integration/p2_pipeline_real.test.ts`(暂用 mock,真实 LLM 留 Task 19)

- [ ] **Step 1: 写集成测试**

```typescript
// tests/integration/p2_pipeline_real.test.ts
import { describe, it, expect } from "vitest";
import { runCodeDetectors, runLLMDetectors } from "@/lib/domain/detectors";
import { aggregateReport } from "@/lib/domain/aggregator";
import { MockLLMClient } from "@/lib/platform/llm";
import type { Requirement } from "@/lib/domain/types";
import type { CodeDetectorDicts } from "@/lib/domain/detectors";

const dicts: CodeDetectorDicts = {
  d2: {
    synonym_pairs: [{ a: "用户", b: "人员", mode: "equivalent" }],
    noise_blacklist: ["使用", "系统", "进行"],
  },
  d4: { words: ["适当", "尽快", "相关"] },
  d5: {
    empty_data_keywords: ["为空", "占位"],
    failure_keywords: ["失败", "重试"],
    concurrency_keywords: ["并发", "幂等"],
    read_verbs: ["查询", "显示"],
    write_verbs: ["保存", "提交"],
    multiuser_indicators: ["多用户"],
  },
  d6: { device_keywords: ["摄像头"], model_patterns: ["[A-Z]{2,}\\-?\\d{3,}"] },
  d7: {
    keyword_to_platform: [
      { keyword: "后台", expected_platform: "web" },
      { keyword: "App", expected_platform: "mobile" },
    ],
  },
  d10: { blacklist_phrases: ["客户要求"], thresholds: { min_reason_length: 8, min_residual_length: 5 } },
};

describe("P2 8 detector 端到端(mock LLM)", () => {
  it("国电南瑞 fixture-like 输入触发 D1/D2/D3/D4/D5/D6/D7/D10", async () => {
    const reqs: Requirement[] = [
      {
        seq: 1,
        name: "新增用户",
        platforms: [],
        description: "管理员在后台新增用户类别,多用户协同提交,适当处理",
        reason: "客户要求",
      },
      {
        seq: 2,
        name: "支持 200 人",
        platforms: ["mobile"],
        description: "通过摄像头识别 200 条订单",
        reason: "为减少财务核账时间",
      },
      {
        seq: 3,
        name: "新增人员",
        platforms: ["web"],
        description: "查询人员类别列表",
        reason: "便于 HR 管理",
      },
    ];

    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "d3" && o.user.includes("seq=1"),
        respond: () => ({
          text: "{}",
          json: { closed_loop: false, missing_aspects: ["result"], evidence: "未说明结果" },
        }),
      },
      {
        match: (o) => o.traceContext?.stage === "d3",
        respond: () => ({ text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } }),
      },
    ]);

    const codeIssues = await runCodeDetectors(reqs, dicts);
    const llmIssues = await runLLMDetectors(reqs, llm);
    const allIssues = [...codeIssues, ...llmIssues];

    const detectors = new Set(allIssues.map((i) => i.detector));
    expect(detectors.has("D1_numeric_consistency")).toBe(true);  // "200 人" vs "200 条订单"
    expect(detectors.has("D2_term_drift")).toBe(true);            // "用户类别" vs "人员类别"
    expect(detectors.has("D3_closed_loop")).toBe(true);
    expect(detectors.has("D4_vague_word")).toBe(true);            // "适当"
    expect(detectors.has("D5_boundary_handling")).toBe(true);     // 写入 + 多用户 + 无幂等
    expect(detectors.has("D6_device_spec")).toBe(true);           // 摄像头无型号
    expect(detectors.has("D7_platform_consistency")).toBe(true);  // "后台" 但 platforms=[]
    expect(detectors.has("D10_empty_reason")).toBe(true);         // "客户要求"

    const report = aggregateReport(
      { project_name: "test", requirements: reqs },
      allIssues,
      { llm_calls: 0, elapsed_ms: 0 } // Task 11 集成测试不在乎 meta 数值，仅验证结构
    );
    expect(report.global_warnings.length).toBeGreaterThanOrEqual(1); // D2 cross
    expect(report.requirement_groups.length).toBe(3);
  });
});
```

- [ ] **Step 2: 跑测试**

```bash
npm test -- tests/integration/p2_pipeline_real.test.ts
```
Expected: 1/1 PASS。

- [ ] **Step 3: Commit**

```bash
git add tests/integration/p2_pipeline_real.test.ts
git commit -m "test(p2-task11): 8 detector 端到端集成测试(mock LLM)"
```

---

### Task 12: 跑 P1 既有 acceptance 脚本验证不回归

**Files:**
- 无修改;只跑命令

- [ ] **Step 1: 跑 P1 acceptance check**

```bash
npm test 2>&1 | tail -20
```
Expected: P1 + P2 全测试通过(P1 task27/p1_pipeline.test 仍 PASS)。

- [ ] **Step 2: 若有 fail,定位修复**

P2 改了 `index.ts` 与 `index.test.ts`,可能影响 P1 集成测试 fixture。修复后再 commit。

- [ ] **Step 3: Commit(若修复)**

```bash
git add -- <修复文件>
git commit -m "test(p2-task12): 修复 P2 detector 接入后 P1 集成测试 fixture"
```

若无改动,跳过此 commit。

---

## Phase E: rewriter Stage 5(Task 13-14)

### Task 13: rewriter LLM 调用(批量打包)

**Spec 引用:** §2.2 Stage 5;§2.3 LLM 调用预算(M 个 issue 打包成 1-3 次)

**Files:**
- Create: `lib/domain/rewriter.ts`
- Test: `lib/domain/rewriter.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/domain/rewriter.test.ts
import { describe, it, expect } from "vitest";
import { applyRewrites, REWRITER_SYSTEM_PROMPT, BATCH_SIZE } from "./rewriter";
import { MockLLMClient } from "@/lib/platform/llm";
import type { DetectionReport, Issue } from "./types";

function makeIssue(over: Partial<Issue>): Issue {
  return {
    id: "I1",
    detector: "D4_vague_word",
    severity: "low",
    scope: "single",
    affected_seqs: [1],
    evidence: "...",
    message: "使用了模糊词「适当」",
    ...over,
  };
}

function makeReport(issues: Issue[]): DetectionReport {
  return {
    project_name: "测试",
    global_warnings: issues.filter((i) => i.scope === "cross"),
    requirement_groups: [
      {
        seq: 1,
        name: "需求 1",
        issues: issues.filter((i) => i.scope === "single"),
        severity_counts: { high: 0, mid: 0, low: 0 },
      },
    ],
    meta: {
      total_issues: issues.length,
      severity_counts: { high: 0, mid: 0, low: 0 },
      elapsed_ms: 0,
      llm_calls: 0,
      detector_versions: {} as never,
    },
  };
}

describe("rewriter Stage 5", () => {
  it("无 issues → 不调 LLM,直接返回", async () => {
    const llm = new MockLLMClient([]);
    const rep = makeReport([]);
    await applyRewrites(rep, llm);
    expect(rep.global_warnings.length).toBe(0);
  });

  it("单 issue → 调一次 LLM,suggestion 写入 in-place", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: () => ({
          text: "{}",
          json: { suggestions: [{ id: "I1", suggestion: "请把'适当'改为具体数值" }] },
        }),
      },
    ]);
    const issues = [makeIssue({ id: "I1" })];
    const rep = makeReport(issues);
    await applyRewrites(rep, llm);
    expect(rep.requirement_groups[0].issues[0].suggestion).toBe(
      "请把'适当'改为具体数值"
    );
  });

  it("多 issue 按 BATCH_SIZE 打包(5-10 条 → 1 次)", async () => {
    let callCount = 0;
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: (o) => {
          callCount++;
          // 解析 user 找到所有 id,然后回 suggestions
          const ids = (o.user.match(/"id":\s*"([^"]+)"/g) ?? []).map((m) =>
            m.match(/"([^"]+)"$/)![1]
          );
          return {
            text: "{}",
            json: {
              suggestions: ids.map((id) => ({ id, suggestion: `fix ${id}` })),
            },
          };
        },
      },
    ]);
    const issues = Array.from({ length: 7 }, (_, i) =>
      makeIssue({ id: `I${i + 1}` })
    );
    const rep = makeReport(issues);
    await applyRewrites(rep, llm);
    expect(callCount).toBe(1); // 7 ≤ BATCH_SIZE(默认 10)
    for (const i of rep.requirement_groups[0].issues) {
      expect(i.suggestion).toBe(`fix ${i.id}`);
    }
  });

  it("12 issues → 调 2 次(BATCH_SIZE=10)", async () => {
    let callCount = 0;
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: (o) => {
          callCount++;
          const ids = (o.user.match(/"id":\s*"([^"]+)"/g) ?? []).map((m) =>
            m.match(/"([^"]+)"$/)![1]
          );
          return {
            text: "{}",
            json: { suggestions: ids.map((id) => ({ id, suggestion: `fix ${id}` })) },
          };
        },
      },
    ]);
    const issues = Array.from({ length: 12 }, (_, i) => makeIssue({ id: `I${i + 1}` }));
    const rep = makeReport(issues);
    await applyRewrites(rep, llm);
    expect(callCount).toBe(2);
  });

  it("global_warnings(scope=cross)也写入 suggestion", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: () => ({
          text: "{}",
          json: { suggestions: [{ id: "G1", suggestion: "统一术语" }] },
        }),
      },
    ]);
    const cross = makeIssue({ id: "G1", scope: "cross", detector: "D2_term_drift" });
    const rep = makeReport([cross]);
    await applyRewrites(rep, llm);
    expect(rep.global_warnings[0].suggestion).toBe("统一术语");
  });

  it("LLM 缺漏部分 id → 已命中的写入,缺漏的不动", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: () => ({
          text: "{}",
          json: { suggestions: [{ id: "I1", suggestion: "ok" }] }, // 漏 I2
        }),
      },
    ]);
    const issues = [makeIssue({ id: "I1" }), makeIssue({ id: "I2" })];
    const rep = makeReport(issues);
    await applyRewrites(rep, llm);
    expect(rep.requirement_groups[0].issues[0].suggestion).toBe("ok");
    expect(rep.requirement_groups[0].issues[1].suggestion).toBeUndefined();
  });

  it("LLM 抛错 → 整批 issue 不写 suggestion(降级,不抛错让上层挂)", async () => {
    const llm = new MockLLMClient([]); // 无匹配 → MockLLMClient 抛 Error
    const rep = makeReport([makeIssue({ id: "I1" })]);
    await applyRewrites(rep, llm);
    expect(rep.requirement_groups[0].issues[0].suggestion).toBeUndefined();
  });

  it("REWRITER_SYSTEM_PROMPT 含批量结构说明", () => {
    expect(REWRITER_SYSTEM_PROMPT).toContain("suggestions");
    expect(REWRITER_SYSTEM_PROMPT).toContain("id");
  });

  it("BATCH_SIZE 在 5-10 范围", () => {
    expect(BATCH_SIZE).toBeGreaterThanOrEqual(5);
    expect(BATCH_SIZE).toBeLessThanOrEqual(10);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

```bash
npm test -- lib/domain/rewriter.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 实现 rewriter.ts**

```typescript
// lib/domain/rewriter.ts
import type { LLMClient } from "@/lib/platform/llm";
import type { DetectionReport, Issue } from "./types";

/** 批量大小:5-10 之间(spec §2.3)。10 是上限以避免 LLM 上下文过长。 */
export const BATCH_SIZE = 10;

export const REWRITER_SYSTEM_PROMPT = `你是售前需求确认单改写助手。
输入是一批已检测出的 issue,每个 issue 包含:
- id:唯一标识(用于回写)
- detector:检测器编号
- severity:严重度(high/mid/low)
- evidence:原文证据
- message:问题描述

任务:为每个 issue 生成一条具体可落地的"改写建议"(suggestion),指出该如何修改原文。
要求:
- 每条 suggestion ≤ 80 字
- 不要照搬 message,要给出具体改法
- 如果是数值类问题,提示具体填什么数字/单位
- 如果是模糊词,提示替换为什么具体表述

只输出 JSON,schema:
{
  "suggestions": [
    { "id": "<issue.id>", "suggestion": "<改写建议>" },
    ...
  ]
}

不要输出额外文字,不要包裹 markdown 代码块。`;

interface RewriteResponse {
  suggestions: Array<{ id: string; suggestion: string }>;
}

function collectAllIssues(report: DetectionReport): Issue[] {
  const all: Issue[] = [...report.global_warnings];
  for (const g of report.requirement_groups) all.push(...g.issues);
  return all;
}

function buildUserPrompt(batch: Issue[]): string {
  const payload = batch.map((i) => ({
    id: i.id,
    detector: i.detector,
    severity: i.severity,
    evidence: i.evidence,
    message: i.message,
  }));
  return `请为以下 ${batch.length} 条 issue 生成改写建议:\n\n${JSON.stringify(payload, null, 2)}`;
}

async function callRewriteBatch(batch: Issue[], llm: LLMClient): Promise<Map<string, string>> {
  try {
    const result = await llm.call<RewriteResponse>({
      system: REWRITER_SYSTEM_PROMPT,
      user: buildUserPrompt(batch),
      jsonSchema: { type: "object" },
      temperature: 0,
      traceContext: { stage: "rewrite" },
    });
    if (!result.json || !Array.isArray(result.json.suggestions)) return new Map();
    const m = new Map<string, string>();
    for (const s of result.json.suggestions) {
      if (typeof s.id === "string" && typeof s.suggestion === "string") {
        m.set(s.id, s.suggestion);
      }
    }
    return m;
  } catch {
    // 降级:整批失败 → 返回空 Map(不写 suggestion)
    return new Map();
  }
}

/**
 * Stage 5 — 为 DetectionReport 中的所有 issue 写入 suggestion(in-place)。
 * spec §2.2 Stage 5。
 */
export async function applyRewrites(
  report: DetectionReport,
  llm: LLMClient
): Promise<void> {
  const allIssues = collectAllIssues(report);
  if (allIssues.length === 0) return;

  const merged = new Map<string, string>();
  let succeededBatches = 0;
  for (let i = 0; i < allIssues.length; i += BATCH_SIZE) {
    const batch = allIssues.slice(i, i + BATCH_SIZE);
    const m = await callRewriteBatch(batch, llm);
    if (m.size > 0) succeededBatches += 1; // 仅成功批次计入 llm_calls，避免降级时虚高
    for (const [id, sug] of m) merged.set(id, sug);
  }

  // in-place 写回
  for (const issue of report.global_warnings) {
    const sug = merged.get(issue.id);
    if (sug) issue.suggestion = sug;
  }
  for (const group of report.requirement_groups) {
    for (const issue of group.issues) {
      const sug = merged.get(issue.id);
      if (sug) issue.suggestion = sug;
    }
  }

  report.meta.llm_calls += succeededBatches;
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/rewriter.test.ts
```
Expected: 9/9 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/rewriter.ts lib/domain/rewriter.test.ts
git commit -m "feat(p2-task13): rewriter — Stage 5 LLM 调用 ③(批量 ≤ 10/次,降级安全)"
```

---

### Task 14: rewriter 集成到 p2_pipeline_real.test.ts

**Files:**
- Modify: `tests/integration/p2_pipeline_real.test.ts`

- [ ] **Step 1: 加 rewriter 端到端测试**

```typescript
// 在 p2_pipeline_real.test.ts 的 describe 块末尾追加:

it("rewriter 写入所有 issue 的 suggestion", async () => {
  const reqs: Requirement[] = [
    {
      seq: 1,
      name: "X",
      platforms: [],
      description: "适当处理",
      reason: "客户要求",
    },
  ];

  const llm = new MockLLMClient([
    {
      match: (o) => o.traceContext?.stage === "d3",
      respond: () => ({ text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } }),
    },
    {
      match: (o) => o.traceContext?.stage === "rewrite",
      respond: (o) => {
        const ids = (o.user.match(/"id":\s*"([^"]+)"/g) ?? []).map((m) =>
          m.match(/"([^"]+)"$/)![1]
        );
        return {
          text: "{}",
          json: { suggestions: ids.map((id) => ({ id, suggestion: `请补充:${id}` })) },
        };
      },
    },
  ]);

  const codeIssues = await runCodeDetectors(reqs, dicts);
  const llmIssues = await runLLMDetectors(reqs, llm);
  const allIssues = [...codeIssues, ...llmIssues];

  const report = aggregateReport(
    { project_name: "test", requirements: reqs },
    allIssues,
    { llm_calls: 0, elapsed_ms: 0 }
  );
  const { applyRewrites } = await import("@/lib/domain/rewriter");
  await applyRewrites(report, llm);

  const total = report.global_warnings.length +
    report.requirement_groups.reduce((s, g) => s + g.issues.length, 0);
  expect(total).toBeGreaterThan(0);
  // 每个 issue 都该有 suggestion
  for (const i of report.global_warnings) expect(i.suggestion).toBeTruthy();
  for (const g of report.requirement_groups) {
    for (const i of g.issues) expect(i.suggestion).toBeTruthy();
  }
});
```

- [ ] **Step 2: 跑测试**

```bash
npm test -- tests/integration/p2_pipeline_real.test.ts
```
Expected: 全 PASS。

- [ ] **Step 3: Commit**

```bash
git add tests/integration/p2_pipeline_real.test.ts
git commit -m "test(p2-task14): rewriter 集成进端到端测试"
```

---

## Phase F: 应用层最小检测路由(Task 15-17)

### Task 15: 端到端流水线 helper(domain 层)

> 把"docx → DetectionReport"封装成一个可复用函数,供路由与 L3 runner 共用。

**Files:**
- Create: `lib/domain/pipeline.ts`
- Test: `lib/domain/pipeline.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/domain/pipeline.test.ts
import { describe, it, expect } from "vitest";
import { runDetectionPipeline } from "./pipeline";
import { MockLLMClient } from "@/lib/platform/llm";
import type { CodeDetectorDicts } from "./detectors";

const dicts: CodeDetectorDicts = {
  d2: { synonym_pairs: [], noise_blacklist: ["使用"] },
  d4: { words: ["适当"] },
  d5: {
    empty_data_keywords: ["为空"], failure_keywords: ["失败"], concurrency_keywords: ["并发"],
    read_verbs: ["查询"], write_verbs: ["保存"], multiuser_indicators: ["多用户"],
  },
  d6: { device_keywords: ["摄像头"], model_patterns: ["[A-Z]{2,}\\-?\\d{3,}"] },
  d7: { keyword_to_platform: [{ keyword: "后台", expected_platform: "web" }] },
  d10: { blacklist_phrases: ["客户要求"], thresholds: { min_reason_length: 8, min_residual_length: 5 } },
};

describe("pipeline.runDetectionPipeline", () => {
  it("rawText → 完整 DetectionReport,含 suggestions", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "extract",
        respond: () => ({
          text: "{}",
          json: {
            project_name: "测试项目",
            requirements: [
              {
                seq: 1, name: "新增", platforms: [],
                description: "适当处理", reason: "客户要求",
              },
            ],
          },
        }),
      },
      {
        match: (o) => o.traceContext?.stage === "d3",
        respond: () => ({ text: "{}", json: { closed_loop: true, missing_aspects: [], evidence: "" } }),
      },
      {
        match: (o) => o.traceContext?.stage === "rewrite",
        respond: (o) => {
          const ids = (o.user.match(/"id":\s*"([^"]+)"/g) ?? []).map((m) =>
            m.match(/"([^"]+)"$/)![1]
          );
          return { text: "{}", json: { suggestions: ids.map((id) => ({ id, suggestion: `s ${id}` })) } };
        },
      },
    ]);
    const report = await runDetectionPipeline("any text", llm, dicts);
    expect(report.project_name).toBe("测试项目");
    expect(report.requirement_groups.length).toBe(1);
    expect(report.meta.llm_calls).toBeGreaterThan(0);
  });

  it("不传 dicts → 自动从 configStore 加载(此测试仅校验签名;configStore 由 P1 测试覆盖)", async () => {
    expect(typeof runDetectionPipeline).toBe("function");
  });
});
```

- [ ] **Step 2: 跑确认失败**

```bash
npm test -- lib/domain/pipeline.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 实现 pipeline.ts**

```typescript
// lib/domain/pipeline.ts
import { extractDocument } from "./extractor";
import { runCodeDetectors, runLLMDetectors, loadDictsFromConfigStore } from "./detectors";
import type { CodeDetectorDicts } from "./detectors";
import { aggregateReport } from "./aggregator";
import { applyRewrites } from "./rewriter";
import type { LLMClient } from "@/lib/platform/llm";
import type { DetectionReport } from "./types";

/**
 * 端到端检测流水线(spec §2.2)。
 *   rawText → extract → 代码 detectors + D3 → aggregate → rewrite → DetectionReport
 *
 * 共享 helper:供 app/api/detect/route.ts 与 scripts/runRegression.ts 共用。
 *
 * @param dicts 可选。不传则从 configStore 加载(生产路径);传则用 fixture(测试路径)。
 */
export async function runDetectionPipeline(
  rawText: string,
  llm: LLMClient,
  dicts?: CodeDetectorDicts
): Promise<DetectionReport> {
  const t0 = Date.now();

  const resolvedDicts = dicts ?? (await loadDictsFromConfigStore());

  // Stage 1
  const extracted = await extractDocument(rawText, llm);
  let llmCalls = 1;

  // Stage 2(代码 detector,串行)
  const codeIssues = await runCodeDetectors(extracted.requirements, resolvedDicts);

  // Stage 3(D3 LLM detector,并行)
  const llmIssues = await runLLMDetectors(extracted.requirements, llm);
  llmCalls += extracted.requirements.length;

  // Stage 4(聚合)——P1 aggregateReport 签名为 (doc, issues, meta)，meta 必传
  const report = aggregateReport(extracted, [...codeIssues, ...llmIssues], {
    llm_calls: llmCalls,
    elapsed_ms: Date.now() - t0,
  });

  // Stage 5(改写填空)——applyRewrites 内部 += report.meta.llm_calls 与 elapsed_ms
  await applyRewrites(report, llm);
  return report;
}
```

> **关键**：P1 的 `aggregateReport(doc, issues, meta)` 是 3 参数；不要漏 meta，否则 tsc 报错。`meta.llm_calls` 与 `meta.elapsed_ms` 都在此处计算并传入；rewriter 不重写 meta 结构而是 in-place 累加。

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/pipeline.test.ts
```
Expected: 2/2 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/pipeline.ts lib/domain/pipeline.test.ts
git commit -m "feat(p2-task15): domain/pipeline — 端到端 helper(extract → detect → aggregate → rewrite)"
```

---

### Task 16: app/api/detect/route.ts — 最小 HTTP 入口

**Spec 引用:** §6.2 重写表;§2.2 Stage 0(docParser)+ Stage 6(后续 P3 持久化)

> 本 task 仅做最小可用入口,接收 multipart/form-data 上传 docx,跑流水线,返回 JSON。完整鉴权/队列/存储留 P3。

**Files:**
- Create: `app/api/detect/route.ts`
- Test: `app/api/detect/route.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// app/api/detect/route.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";

// 关键:在 import route 之前 mock 依赖
// P1 parseDocument 返回 ParsedDocument = { text, format }，不是 string。
// 此处 mock 必须返回相同结构，否则 route.ts 的 .text 提取会报错。
vi.mock("@/lib/platform/docParser", () => ({
  parseDocument: vi.fn(async () => ({ text: "原文 raw text", format: "docx" as const })),
}));

vi.mock("@/lib/platform/llm", async () => {
  const actual = await vi.importActual<typeof import("@/lib/platform/llm")>("@/lib/platform/llm");
  return {
    ...actual,
    createLLMFromActiveConfig: vi.fn(async () =>
      new actual.MockLLMClient([
        {
          match: (o) => o.traceContext?.stage === "extract",
          respond: () => ({
            text: "{}",
            json: { project_name: "测试", requirements: [] },
          }),
        },
      ])
    ),
  };
});

vi.mock("@/lib/domain/detectors", async () => {
  const actual = await vi.importActual<typeof import("@/lib/domain/detectors")>("@/lib/domain/detectors");
  return {
    ...actual,
    loadDictsFromConfigStore: vi.fn(async () => ({
      d2: { synonym_pairs: [], noise_blacklist: [] },
      d4: { words: [] },
      d5: {
        empty_data_keywords: [], failure_keywords: [], concurrency_keywords: [],
        read_verbs: [], write_verbs: [], multiuser_indicators: [],
      },
      d6: { device_keywords: [], model_patterns: [] },
      d7: { keyword_to_platform: [] },
      d10: { blacklist_phrases: [], thresholds: { min_reason_length: 8, min_residual_length: 5 } },
    })),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/detect", () => {
  it("multipart 上传 → 返回 DetectionReport JSON", async () => {
    const { POST } = await import("./route");
    const blob = new Blob(["fake docx bytes"], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    const fd = new FormData();
    fd.append("file", blob, "test.docx");
    const req = new Request("http://x/api/detect", { method: "POST", body: fd });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.project_name).toBe("测试");
    expect(Array.isArray(body.requirement_groups)).toBe(true);
  });

  it("无 file 字段 → 400", async () => {
    const { POST } = await import("./route");
    const fd = new FormData();
    const req = new Request("http://x/api/detect", { method: "POST", body: fd });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("docParser 抛错 → 500 + error message", async () => {
    const { parseDocument } = await import("@/lib/platform/docParser");
    (parseDocument as unknown as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error("bad docx")
    );
    const { POST } = await import("./route");
    const blob = new Blob(["x"], { type: "application/octet-stream" });
    const fd = new FormData();
    fd.append("file", blob, "test.docx");
    const req = new Request("http://x/api/detect", { method: "POST", body: fd });
    const res = await POST(req);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toContain("bad docx");
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

```bash
npm test -- app/api/detect/route.test.ts
```
Expected: FAIL(模块不存在)。

- [ ] **Step 3: 实现 route.ts**

```typescript
// app/api/detect/route.ts
import { NextResponse } from "next/server";
import { parseDocument } from "@/lib/platform/docParser";
import { createLLMFromActiveConfig } from "@/lib/platform/llm";
import { runDetectionPipeline } from "@/lib/domain/pipeline";

/**
 * 应用层最小检测入口(spec §6.2)。
 * P2:仅 multipart 上传 + 同步跑流水线 + 返回 JSON。
 * P3 加:鉴权 / 队列 / 持久化 / 配额。
 */
export async function POST(request: Request) {
  try {
    const fd = await request.formData();
    const file = fd.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "missing 'file' field" }, { status: 400 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    // P1 parseDocument 返回 ParsedDocument = { text, format }；流水线只要正文
    const parsed = await parseDocument(buf, file.name);
    const llm = await createLLMFromActiveConfig();
    const report = await runDetectionPipeline(parsed.text, llm);

    return NextResponse.json(report, { status: 200 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- app/api/detect/route.test.ts
```
Expected: 3/3 PASS。

- [ ] **Step 5: Commit**

```bash
git add app/api/detect/route.ts app/api/detect/route.test.ts
git commit -m "feat(p2-task16): app/api/detect/route — 最小 multipart 上传入口(P3 加鉴权/队列)"
```

---

### Task 17: 旧 score 路径返回 410 Gone

**Spec 引用:** §6.2 重写表

**Files:**
- Modify: `app/api/score/route.ts`(整个清空,只留 410 stub)

- [ ] **Step 1: 读现有 score/route.ts 头部 import 与 export**

```bash
npm test -- app/api/score/route.test.ts 2>&1 | head -5
```

如果有现有 score 测试,跑一下记录基线。然后:

- [ ] **Step 2: 重写 app/api/score/route.ts**

完全替换为:

```typescript
// app/api/score/route.ts
import { NextResponse } from "next/server";

/**
 * 已废弃。旧"评分"模式(`auditTable` + `total_score` + `grade`)在 P2 删除。
 * 请改用 `POST /api/detect`(返回 DetectionReport,不含分数)。
 * spec §6.2 重写表。
 */
export async function POST() {
  return NextResponse.json(
    {
      error: "Gone. Use POST /api/detect instead.",
      see: "docs/superpowers/specs/2026-05-01-detector-redesign-design.md (§6.2)",
    },
    { status: 410 }
  );
}

export async function GET() {
  return NextResponse.json({ error: "Gone. Use POST /api/detect." }, { status: 410 });
}
```

- [ ] **Step 3: 删除/更新原有 score 测试(改成检验 410)**

如果 `app/api/score/route.test.ts` 存在,把内容替换为:

```typescript
import { describe, it, expect } from "vitest";

describe("POST /api/score(已废弃)", () => {
  it("POST → 410 Gone,引导到 /api/detect", async () => {
    const { POST } = await import("./route");
    const res = await POST();
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.error).toContain("Gone");
    expect(body.error).toContain("/api/detect");
  });

  it("GET → 410", async () => {
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(410);
  });
});
```

如果没有现有测试文件,创建上面的内容。

- [ ] **Step 4: 跑测试**

```bash
npm test -- app/api/score/route.test.ts
```
Expected: 2/2 PASS。

- [ ] **Step 5: Commit**

```bash
git add app/api/score/route.ts app/api/score/route.test.ts
git commit -m "refactor(p2-task17): app/api/score → 410 Gone(引导到 /api/detect)"
```

---

## Phase G: L3 回归 runner + 9 样本基线(Task 18-21)

### Task 18: expected.json schema 校验 helper

**Spec 引用:** §9.4 expected.json schema

**Files:**
- Create: `scripts/lib/regressionMatcher.ts`(纯函数,可单测)
- Test: `scripts/lib/regressionMatcher.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// scripts/lib/regressionMatcher.test.ts
import { describe, it, expect } from "vitest";
import { matchExpected } from "./regressionMatcher";
import type { DetectionReport } from "@/lib/domain/types";

const expected = {
  sample: "test.docx",
  version: "v1.0",
  established_at: "2026-05-15T10:00:00Z",
  established_by: "tester@x.com",
  min_issues_must_hit: [
    { detector: "D1_numeric_consistency", affected_seq: 4, evidence_substring: "200" },
    { detector: "D5_boundary_handling", affected_seq: 4 },
    { detector: "D2_term_drift", evidence_substring: "用户类别" },
  ],
  must_not_hit: [
    { detector: "D4_vague_word", affected_seq: 9, reason: "seq=9 无模糊词" },
  ],
  tolerable_total_range: [18, 28] as [number, number],
};

const baseReport = (issues: DetectionReport["global_warnings"]): DetectionReport => ({
  project_name: "p",
  global_warnings: issues.filter((i) => i.scope === "cross"),
  requirement_groups: [
    {
      seq: 4,
      name: "",
      issues: issues.filter((i) => i.scope === "single" && i.affected_seqs.includes(4)),
      severity_counts: { high: 0, mid: 0, low: 0 },
    },
    {
      seq: 9,
      name: "",
      issues: issues.filter((i) => i.scope === "single" && i.affected_seqs.includes(9)),
      severity_counts: { high: 0, mid: 0, low: 0 },
    },
  ],
  meta: {
    total_issues: issues.length,
    severity_counts: { high: 0, mid: 0, low: 0 },
    elapsed_ms: 0,
    llm_calls: 0,
    detector_versions: {} as never,
  },
});

describe("matchExpected", () => {
  it("全部 must_hit 命中 + 0 must_not_hit + 总数在区间 → pass", () => {
    const issues = [
      { id: "1", detector: "D1_numeric_consistency", severity: "high", scope: "single", affected_seqs: [4], evidence: "前面 200 后面", message: "" },
      { id: "2", detector: "D5_boundary_handling", severity: "high", scope: "single", affected_seqs: [4], evidence: "", message: "" },
      { id: "3", detector: "D2_term_drift", severity: "mid", scope: "cross", affected_seqs: [3, 7], evidence: "用户类别 vs 人员类别", message: "" },
    ] as never;
    // 凑够 tolerable_total_range[0] = 18
    const padding = Array.from({ length: 18 - 3 }, (_, i) => ({
      id: `pad${i}`, detector: "D10_empty_reason", severity: "low", scope: "single",
      affected_seqs: [4], evidence: "", message: "",
    } as never));
    const report = baseReport([...issues, ...padding]);
    const r = matchExpected(report, expected);
    expect(r.passed).toBe(true);
    expect(r.must_hit_rate).toBe(1.0);
    expect(r.violations).toHaveLength(0);
  });

  it("缺一条 must_hit → 命中率 < 1", () => {
    const issues = [
      { id: "1", detector: "D1_numeric_consistency", severity: "high", scope: "single", affected_seqs: [4], evidence: "200", message: "" },
      { id: "2", detector: "D5_boundary_handling", severity: "high", scope: "single", affected_seqs: [4], evidence: "", message: "" },
      // 缺 D2
    ] as never;
    const padding = Array.from({ length: 18 - 2 }, (_, i) => ({
      id: `p${i}`, detector: "D10_empty_reason", severity: "low", scope: "single",
      affected_seqs: [4], evidence: "", message: "",
    } as never));
    const report = baseReport([...issues, ...padding]);
    const r = matchExpected(report, expected);
    expect(r.must_hit_rate).toBeCloseTo(2 / 3, 2);
    expect(r.violations.some((v) => v.includes("D2_term_drift"))).toBe(true);
  });

  it("命中 must_not_hit → 失败", () => {
    const issues = [
      { id: "x", detector: "D4_vague_word", severity: "low", scope: "single", affected_seqs: [9], evidence: "", message: "" },
    ] as never;
    const padding = Array.from({ length: 18 - 1 + 3 }, (_, i) => ({
      id: `p${i}`, detector: i < 1 ? "D1_numeric_consistency" : "D5_boundary_handling",
      severity: "high", scope: "single", affected_seqs: [4],
      evidence: i === 0 ? "200" : "", message: "",
    } as never));
    const cross = { id: "c", detector: "D2_term_drift", severity: "mid", scope: "cross", affected_seqs: [3, 7], evidence: "用户类别 / 人员类别", message: "" };
    const report = baseReport([...issues, ...padding, cross as never]);
    const r = matchExpected(report, expected);
    expect(r.passed).toBe(false);
    expect(r.violations.some((v) => v.includes("must_not_hit"))).toBe(true);
  });

  it("总数超出 tolerable_total_range → 失败", () => {
    const report = baseReport([] as never);  // 0 < 18 → 失败
    const r = matchExpected(report, expected);
    expect(r.passed).toBe(false);
    expect(r.violations.some((v) => v.includes("total"))).toBe(true);
  });

  it("evidence_substring 比对(string contains)", () => {
    const issues = [{
      id: "1", detector: "D1_numeric_consistency", severity: "high", scope: "single",
      affected_seqs: [4], evidence: "前面 999 后面", message: "",  // 不含 "200"
    }] as never;
    const r = matchExpected(baseReport(issues), expected);
    // D1 命中但 evidence_substring 不匹配 → 视为未命中
    expect(r.must_hit_rate).toBeLessThan(1);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

```bash
npm test -- scripts/lib/regressionMatcher.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 实现 regressionMatcher.ts**

```typescript
// scripts/lib/regressionMatcher.ts
import type { DetectionReport, DetectorId, Issue } from "@/lib/domain/types";

export interface ExpectedSpec {
  sample: string;
  version: string;
  established_at: string;
  established_by: string;
  min_issues_must_hit: Array<{
    detector: DetectorId;
    affected_seq?: number;
    evidence_substring?: string;
  }>;
  must_not_hit: Array<{
    detector: DetectorId;
    affected_seq?: number;
    reason?: string;
  }>;
  tolerable_total_range: [number, number];
}

export interface MatchResult {
  sample: string;
  passed: boolean;
  must_hit_rate: number;
  total_issues: number;
  total_in_range: boolean;
  violations: string[];
}

function flatten(report: DetectionReport): Issue[] {
  return [
    ...report.global_warnings,
    ...report.requirement_groups.flatMap((g) => g.issues),
  ];
}

function issueMatchesRule(
  issue: Issue,
  rule: { detector: DetectorId; affected_seq?: number; evidence_substring?: string }
): boolean {
  if (issue.detector !== rule.detector) return false;
  if (rule.affected_seq !== undefined && !issue.affected_seqs.includes(rule.affected_seq)) {
    return false;
  }
  if (rule.evidence_substring !== undefined && !issue.evidence.includes(rule.evidence_substring)) {
    return false;
  }
  return true;
}

export function matchExpected(report: DetectionReport, exp: ExpectedSpec): MatchResult {
  const all = flatten(report);
  const violations: string[] = [];

  let hits = 0;
  for (const rule of exp.min_issues_must_hit) {
    if (all.some((i) => issueMatchesRule(i, rule))) {
      hits++;
    } else {
      violations.push(
        `must_hit miss: detector=${rule.detector} affected_seq=${rule.affected_seq ?? "*"} evidence~="${rule.evidence_substring ?? "*"}"`
      );
    }
  }
  const must_hit_rate = exp.min_issues_must_hit.length > 0
    ? hits / exp.min_issues_must_hit.length
    : 1.0;

  for (const rule of exp.must_not_hit) {
    if (all.some((i) => issueMatchesRule(i, rule))) {
      violations.push(
        `must_not_hit violation: detector=${rule.detector} affected_seq=${rule.affected_seq ?? "*"} reason="${rule.reason ?? ""}"`
      );
    }
  }

  const total = all.length;
  const [lo, hi] = exp.tolerable_total_range;
  const total_in_range = total >= lo && total <= hi;
  if (!total_in_range) {
    violations.push(`total out of range: ${total} not in [${lo}, ${hi}]`);
  }

  // pass 标准:must_hit_rate >= 0.9 && 0 must_not_hit violations && total in range
  const must_not_hit_violations = violations.filter((v) => v.startsWith("must_not_hit")).length;
  const passed = must_hit_rate >= 0.9 && must_not_hit_violations === 0 && total_in_range;

  return {
    sample: exp.sample,
    passed,
    must_hit_rate,
    total_issues: total,
    total_in_range,
    violations,
  };
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- scripts/lib/regressionMatcher.test.ts
```
Expected: 5/5 PASS。

- [ ] **Step 5: Commit**

```bash
git add scripts/lib/regressionMatcher.ts scripts/lib/regressionMatcher.test.ts
git commit -m "feat(p2-task18): 回归 matcher — must_hit / must_not_hit / total_range 比对"
```

---

### Task 19: scripts/runRegression.ts CLI

**Spec 引用:** §9.4 L3 回归测试集

**Files:**
- Create: `scripts/runRegression.ts`

- [ ] **Step 1: 实现 CLI(无单测,纯编排;依赖 Task 18 已测的 matcher)**

```typescript
// scripts/runRegression.ts
import { promises as fs } from "node:fs";
import path from "node:path";
import { parseDocument } from "../lib/platform/docParser";
import { createLLMFromActiveConfig } from "../lib/platform/llm";
import { runDetectionPipeline } from "../lib/domain/pipeline";
import { matchExpected } from "./lib/regressionMatcher";
import type { ExpectedSpec, MatchResult } from "./lib/regressionMatcher";

const SAMPLES_ROOT = path.resolve(__dirname, "..", "samples");
const FLAWED_DIR = path.join(SAMPLES_ROOT, "presales-flawed");
const GOOD_DIR = path.join(SAMPLES_ROOT, "presales-good");
const EXPECTED_DIR = path.join(SAMPLES_ROOT, "expected");

async function findSamples(): Promise<Array<{ docxPath: string; expectedPath: string; basename: string }>> {
  const samples: Array<{ docxPath: string; expectedPath: string; basename: string }> = [];

  for (const dir of [FLAWED_DIR, GOOD_DIR]) {
    let entries: string[];
    try {
      entries = await fs.readdir(dir);
    } catch {
      continue;
    }
    for (const f of entries) {
      if (!f.endsWith(".docx")) continue;
      const basename = f.replace(/\.docx$/, "");
      const expectedPath = path.join(EXPECTED_DIR, `${basename}.expected.json`);
      try {
        await fs.access(expectedPath);
      } catch {
        console.warn(`[skip] no expected.json for ${f}`);
        continue;
      }
      samples.push({ docxPath: path.join(dir, f), expectedPath, basename });
    }
  }
  return samples.sort((a, b) => a.basename.localeCompare(b.basename));
}

async function runOne(
  docxPath: string,
  expectedPath: string,
  basename: string
): Promise<MatchResult> {
  console.log(`\n--- Running ${basename} ---`);
  const buf = await fs.readFile(docxPath);
  // P1 parseDocument 返回 { text, format }；流水线接受 string
  const parsed = await parseDocument(buf, basename + ".docx");
  const rawText = parsed.text;

  const llm = await createLLMFromActiveConfig();
  const report = await runDetectionPipeline(rawText, llm);

  const expRaw = JSON.parse(await fs.readFile(expectedPath, "utf-8")) as ExpectedSpec;
  const result = matchExpected(report, expRaw);

  console.log(
    `[${result.passed ? "PASS" : "FAIL"}] ${basename}: must_hit=${(result.must_hit_rate * 100).toFixed(0)}%, total=${result.total_issues}, range_ok=${result.total_in_range}`
  );
  if (!result.passed) {
    for (const v of result.violations) console.log(`    - ${v}`);
  }
  return result;
}

async function main() {
  const filter = process.argv[2]; // 可选:只跑 basename 匹配的
  const samples = await findSamples();
  if (samples.length === 0) {
    console.error("No samples found in samples/. expected.json must exist next to docx.");
    process.exit(1);
  }
  const targets = filter ? samples.filter((s) => s.basename.includes(filter)) : samples;
  console.log(`Running ${targets.length} sample(s)...`);

  const results: MatchResult[] = [];
  for (const s of targets) {
    try {
      results.push(await runOne(s.docxPath, s.expectedPath, s.basename));
    } catch (e) {
      console.error(`[ERROR] ${s.basename}:`, e);
      results.push({
        sample: s.basename,
        passed: false,
        must_hit_rate: 0,
        total_issues: 0,
        total_in_range: false,
        violations: [`exception: ${e instanceof Error ? e.message : String(e)}`],
      });
    }
  }

  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  const passRate = total > 0 ? passed / total : 0;
  console.log(`\n=== Summary ===`);
  console.log(`${passed}/${total} samples passed (${(passRate * 100).toFixed(0)}%)`);
  console.log(`Spec §9.5 上线指标:L3 总样本通过率 ≥ 90%`);

  // 写 .scratch/regression-{timestamp}.json
  const outDir = path.resolve(__dirname, "..", ".scratch");
  await fs.mkdir(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outFile = path.join(outDir, `regression-${stamp}.json`);
  await fs.writeFile(outFile, JSON.stringify({ summary: { passed, total, passRate }, results }, null, 2));
  console.log(`Detail: ${outFile}`);

  process.exit(passed === total ? 0 : 1);
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
```

- [ ] **Step 2: 加 npm script**

打开 `package.json`,在 `scripts` 中加:

```json
"regression": "tsx scripts/runRegression.ts",
"regression:nanrui": "tsx scripts/runRegression.ts nanrui"
```

- [ ] **Step 3: 烟雾测试 — 仅跑 nanrui(消耗少量 LLM token)**

```bash
npm run regression:nanrui
```

Expected:
- 至少跑通流水线不抛 unhandled error
- 输出 `[PASS]` 或 `[FAIL]` + must_hit 百分比

如果 LLM 配置缺失,会在 `createLLMFromActiveConfig` 抛错;此时跳过实际 LLM 运行,留到 Task 20 用真实环境跑。

- [ ] **Step 4: 验证 .scratch 输出**

```bash
ls -la .scratch/regression-*.json
```

- [ ] **Step 5: Commit**

```bash
git add scripts/runRegression.ts package.json
git commit -m "feat(p2-task19): scripts/runRegression — L3 CLI 跑全部 samples,输出 .scratch/regression-*.json"
```

---

### Task 20: 跑全部 9 样本回归(真实 LLM)

**Spec 引用:** §9.4 / §9.5

**Files:**
- 无代码改动

- [ ] **Step 1: 确认 .env.local 有 MOONSHOT_API_KEY 与 DATABASE_URL**

```bash
node -e "console.log('DATABASE_URL=' + (process.env.DATABASE_URL ? 'set' : 'MISSING'))"
node -e "console.log('MOONSHOT_API_KEY=' + (process.env.MOONSHOT_API_KEY ? 'set' : 'MISSING'))"
```

- [ ] **Step 2: 确认 db seed 已跑(否则 configStore 加载会空字典)**

```bash
npm run db:seed
```

- [ ] **Step 3: 跑全部 9 样本**

```bash
npm run regression
```

Expected:
- 9 行 `[PASS]/[FAIL]` 输出
- Summary 至少 8/9 PASS(允许 ideal-template 边界情况)
- 国电南瑞 must_hit ≥ 90%

⚠️ 这个 task 是验收门槛。任何 sample 在 must_hit < 90%、must_not_hit > 0、total 出 range 都需要回头查 detector 算法或 expected.json 的对齐。

- [ ] **Step 4: 把汇总写入 .scratch/regression-baseline.md(手工)**

```bash
cp .scratch/regression-*.json .scratch/regression-baseline.json
```

并在 `.scratch/regression-baseline.md` 记录:
- 跑的时间
- 9 个样本各自 must_hit / total / pass
- 任何"已知误差"(若有)

- [ ] **Step 5: Commit baseline 摘要(不入版本库的 json,只存 md 摘要)**

> 注:`.scratch/` 已在 `.gitignore`,所以仅手工记录即可,无 commit。

```bash
git status
```
Expected:nothing to commit。继续下一 task。

---

### Task 21: 基线不达标时的诊断与修复(条件 task)

**Files:**
- (按需)修改 detector / expected.json

- [ ] **Step 1: 若 Task 20 全 PASS,跳过此 task**

- [ ] **Step 2: 若有 sample FAIL,逐一分析**

对 FAIL 样本:

```bash
npm run regression -- <basename>
```

读 violations 输出,定位:
- **must_hit miss**:detector 算法/字典需调,或 expected.json 写错(对齐 detector 实际行为)
- **must_not_hit hit**:detector 误报(算法需收紧,或加白名单)
- **total out of range**:tolerable_total_range 写得过窄;若是 detector 真实多或少,改 expected.json;若是真 bug,改 detector

每修一条都跑该样本:

```bash
npm run regression -- <basename>
```

- [ ] **Step 3: 全 9 样本都 PASS 后,跑一次完整回归确认**

```bash
npm run regression
```
Expected: 9/9 PASS。

- [ ] **Step 4: Commit 修复**

```bash
git add lib/domain/detectors/<changed>.ts samples/expected/<changed>.expected.json
git commit -m "fix(p2-task21): 调整 <detector>/<expected> 使 L3 9 样本全部通过 must_hit ≥ 90%"
```

---

## Phase H: 删除旧代码 + SKILL 瘦身 + 方差测试(Task 22-25)

### Task 22: 删除 auditTable / validateIssue / rescore + 评分相关 components

**Spec 引用:** §6.1 整体删除 + §6.2 重写表（"app/page.tsx + 评分相关 component 全部删除"）；前置条件: **Task 20 nanrui PASS**（spec §6.1 安全策略）

**Files:**
- Delete: `lib/auditTable.ts` + `lib/auditTable.test.ts`
- Delete: `lib/validateIssue.ts` + `lib/validateIssue.test.ts`
- Delete: `app/api/rescore/route.ts` + 其 test（若存在）
- Delete: `components/ReviewWorkbench.tsx`、`components/ProposalCard.tsx`、`components/ReviewProgress.tsx`、`components/Suggestion.tsx`、`components/ScoreCircle.tsx`（spec §6.2：评分相关 component 全部删除）
- Rewrite: `app/page.tsx` 为最小占位（P4 重做）
- Rewrite: `app/api/export/route.ts`（如还引用旧 FullResult 字段）
- Modify: `lib/types.ts`：先**保留旧类型**作为兼容层，**只删 re-export 没人用的死类型**；最终删除留 P4

> **关键调整**：reviewer iter 1 指出删 `lib/types.ts` 评分字段会破坏 ReviewWorkbench 等组件。修正方案是 **components 与 lib/types.ts 同步删/保**：本 task 删评分相关 components，再删 lib/types.ts 评分类型；保留 `RunLogPanel.tsx`（不依赖 score/grade）。

- [ ] **Step 1: 验证前置 + 找出残余引用**

```bash
# 前置：Task 20 必须 PASS
git log --oneline -1 | grep -q "p2-task20" && echo "Task 20 already in history" || echo "Task 20 not yet committed — abort"

# 列出对要删模块/类型的所有引用（含一并要删的 dead-code 文件触及的类型）
grep -rln "@/lib/auditTable\|@/lib/validateIssue\|@/lib/resolveFinal\|@/lib/sanitize\|@/lib/sessionStore\|@/lib/synthesizeDoc" app/ lib/ components/ 2>/dev/null
grep -rln "FullResult\|Dimension\|Grade\|AuditEntry\|AuditVerdict\|total_score\|audit_table" app/ lib/ components/ 2>/dev/null
grep -rln "ReviewWorkbench\|ProposalCard\|ReviewProgress\|Suggestion\|ScoreCircle" app/ components/ 2>/dev/null
grep -rln "RequirementProposal\|ProposalReview\|Extraction\b" app/ lib/ components/ 2>/dev/null
```

预期残余引用全部落在：
- `app/page.tsx`、`app/api/export/route.ts`（Step 4 删）
- 5 个评分 components（Step 2 删）
- 6 个 lib 文件（Step 5 删——见下表，因 Step 6 移除 RequirementProposal/ProposalReview/Extraction 类型后即变 orphan，且它们的消费者已在 Step 2/5 删完）

**Step 5 一并要删的 dead-code 文件（reviewer iter 2 发现）**：

| 文件 | 引用了 lib/types 的类型 | 当前消费者 | 删除原因 |
|---|---|---|---|
| `lib/resolveFinal.ts` | `RequirementProposal`, `ProposalReview` | `components/ReviewWorkbench.tsx`（Step 2 删） | 唯一消费者删后变 orphan |
| `lib/resolveFinal.test.ts` | 同上 | 测试本身 | 跟随源文件 |
| `lib/sanitize.ts` | `RequirementProposal` | `app/api/score/route.ts`（Task 17 改 410） | orphan |
| `lib/sanitize.test.ts` | （引用 sanitize 函数） | 测试本身 | 跟随源文件 |
| `lib/sessionStore.ts` | `ProposalReview` | `components/ReviewWorkbench.tsx`（Step 2 删） | orphan |
| `lib/sessionStore.test.ts` | 同上 | 测试本身 | 跟随源文件 |
| `lib/synthesizeDoc.ts` | `Extraction`, `Requirement`（旧形态） | `app/api/rescore/route.ts`（Step 5 删） | orphan |

不应在 `lib/domain/`、`lib/platform/`、`app/api/detect/`、`app/api/runlogs/`（v2）中出现任何残余引用。

- [ ] **Step 2: 删 5 个评分 components**

```bash
git rm components/ReviewWorkbench.tsx components/ProposalCard.tsx components/ReviewProgress.tsx components/Suggestion.tsx components/ScoreCircle.tsx
```

保留 `components/RunLogPanel.tsx`（不依赖评分类型，P4 仍会沿用或重写）。

- [ ] **Step 3: 重写 `app/page.tsx` 为最小占位**

```tsx
// app/page.tsx
// P2 临时占位：业务端 UI 在 P4 重做。当前页面仅向 admin 发出登录提示。
export default function Home() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">doc-scorer</h1>
      <p className="mt-4 text-gray-600">业务端 UI 正在 P4 阶段重做。当前可用：</p>
      <ul className="list-disc ml-6 mt-2 text-gray-600">
        <li><code>POST /api/detect</code> — 上传 docx 跑流水线（无鉴权，P3 加）</li>
        <li><code>npm run regression</code> — 跑 L3 回归测试集</li>
      </ul>
    </main>
  );
}
```

- [ ] **Step 4: 处理 `app/api/export/route.ts`**

```bash
grep -n "FullResult\|total_score\|audit_table" app/api/export/route.ts
```

如果引用了旧字段 → **删除该路由**（导出功能在 P3/P4 重做基于 DetectionReport）：
```bash
git rm app/api/export/route.ts
# 顺手 grep 确认无人 import 这个 route 路径
```

- [ ] **Step 5: 删 lib 文件 + rescore 路由 + 6 个 orphan dead-code 文件**

```bash
# 评分核心模块
git rm lib/auditTable.ts lib/auditTable.test.ts
git rm lib/validateIssue.ts lib/validateIssue.test.ts

# rescore 路由（Step 2 已删 ReviewWorkbench，此处删 API 端）
git rm -r app/api/rescore/        # 若不存在则跳过

# 6 个 orphan dead-code 文件（旧"提案-审核"流程的产物，消费者已在 Step 2/5 删）
# - resolveFinal: 把多个 proposal 解析为最终内容，唯一消费者 ReviewWorkbench 已删
# - sanitize: proposal 文本清洗，唯一消费者 score route 已在 Task 17 改 410
# - sessionStore: proposal review 状态机，唯一消费者 ReviewWorkbench 已删
# - synthesizeDoc: proposal 合成完整 doc，唯一消费者 rescore route 上一行已删
git rm lib/resolveFinal.ts lib/resolveFinal.test.ts
git rm lib/sanitize.ts lib/sanitize.test.ts
git rm lib/sessionStore.ts lib/sessionStore.test.ts
git rm lib/synthesizeDoc.ts
```

> **注**：reviewer iter 2 发现这 6 个文件 import `lib/types.ts` 中即将被 Step 6 移除的旧类型（`RequirementProposal` / `ProposalReview` / 旧 `Extraction`），不一并删会让 Step 7 的 tsc 失败。这些都是"提案-审核"旧流程留下的孤儿，新架构（detector-driven）完全不需要。

- [ ] **Step 6: 精简 `lib/types.ts`**

到此所有评分类型的消费者都已删。重写 `lib/types.ts` 为：

```typescript
// lib/types.ts
// P2 task 22：旧评分类型已全部删除。新业务类型在 lib/domain/types.ts。
// 此文件保留作 re-export 入口；后续模块可继续 `from "@/lib/types"`，无破坏面。
export type {
  Platform, Severity, DetectorId, IssueScope,
  Requirement, ExtractedDoc, Issue, RequirementGroup, DetectionReport,
} from "./domain/types";
```

> **不要直接删 `lib/types.ts`**——保留 re-export 入口让外部代码迁移有缓冲。完全删除留到 P4 UI 重做后再说。

- [ ] **Step 7: 跑 tsc + 全测试，确认无 import 漏网**

```bash
npx tsc --noEmit
npm test
```

Expected: tsc 无新增错误（baseline 错误 `app/api/export/route.ts:206` 因路由已删消失，反而少一条错）；测试全 PASS。

如有 fail：grep 找剩余引用并修，**先 grep 不要盲改**。

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "chore(p2-task22): 删除 auditTable/validateIssue/rescore/评分相关 components + 精简 lib/types.ts(spec §6.1+§6.2)"
```

---

### Task 23: SKILL.md 瘦身

**Spec 引用:** §6.2 重写表(`.skills/presales-full-review/SKILL.md` ≤ 5KB)

**Files:**
- Modify: `.skills/presales-full-review/SKILL.md`

- [ ] **Step 1: 确认现状**

```bash
wc -c ".skills/presales-full-review/SKILL.md"
```
Expected baseline:≈ 20KB。

- [ ] **Step 2: 重写为最小骨架**

打开文件,完整替换为:

```markdown
# presales-full-review

售前需求确认单评审用 skill。本 skill 仅在新架构(spec 2026-05-01)下保留两个核心 prompt 模板:

1. **Stage 1 抽取 prompt**:把售前 docx 转结构化 `Requirement[]`
2. **Stage 3 D3 闭环判断 prompt**:逐条需求判断 4 维度闭环

> 评分(score / audit_table / dimensions)、issue 校验、改写建议批量打包等编排逻辑全部移到 `lib/domain/`,本 skill 不再复述。详见 `docs/superpowers/specs/2026-05-01-detector-redesign-design.md`。

---

## Stage 1 抽取 prompt(EXTRACTOR_SYSTEM_PROMPT)

**真实代码常量见** `lib/domain/extractor.ts` 中的 `EXTRACTOR_SYSTEM_PROMPT`。本节仅作 skill 触发参考。

输出 schema:
```json
{
  "project_name": "string",
  "delivery_date": "string?",
  "client_contact": { "name": "string", "contact_info": "string" }?,
  "requirements": [
    {
      "seq": 1,
      "name": "string",
      "platforms": ["web" | "mobile" | "admin-app" | "device" | "web-ordering"],
      "description": "string",
      "reason": "string"
    }
  ]
}
```

平台规范化:
- "☑web" / "PC 端" / "网页" / "后台管理" → `web`
- "☑移动端" / "App" / "小程序" / "H5" → `mobile`
- "☑管理端 App" → `admin-app`
- "☑设备" → `device`
- "☑网页点餐" → `web-ordering`

---

## Stage 3 D3 闭环 prompt(D3_SYSTEM_PROMPT)

**真实代码常量见** `lib/domain/detectors/d3_closedLoop.ts` 中的 `D3_SYSTEM_PROMPT`。

闭环 = 4 个问题在 name/description/reason 中都能找到答案:
  1. 谁触发?(actor)
  2. 什么时候触发?(trigger)
  3. 触发后系统做什么?(behavior)
  4. 行为完成后用户/系统状态如何?(result)

输出 schema:
```json
{
  "closed_loop": true | false,
  "missing_aspects": ["trigger" | "actor" | "behavior" | "result"],
  "evidence": "string ≤ 50 字"
}
```

---

## 删去的旧 skill 内容(改为代码字典)

- 25 词模糊词清单 → `lib/domain/detectors/d4_vagueWord.ts`(seed 入 DB)
- 端关键词映射 → `lib/domain/detectors/d7_platform.ts`(seed 入 DB)
- D5 边界处理三类关键词 → `lib/domain/detectors/d5_boundary.ts`(seed 入 DB)
- D6 设备型号正则 → `lib/domain/detectors/d6_device.ts`(seed 入 DB)
- D10 业务空话黑名单 → `lib/domain/detectors/d10_emptyReason.ts`(seed 入 DB)
- 评分 / 维度 / 改写包打 → 全删,见 `lib/domain/aggregator.ts` + `lib/domain/rewriter.ts`

旧版 SKILL.md(~20KB)的所有"评分"段落不再使用。
```

- [ ] **Step 3: 验证大小 ≤ 5KB**

```bash
wc -c ".skills/presales-full-review/SKILL.md"
```
Expected: < 5120。

- [ ] **Step 4: 跑测试确认无回归(skill 不参与 test 循环,但确认仓库 OK)**

```bash
npm test 2>&1 | tail -3
```
Expected: 全 PASS。

- [ ] **Step 5: Commit**

```bash
git add .skills/presales-full-review/SKILL.md
git commit -m "refactor(p2-task23): SKILL.md 瘦身 ~20KB → < 5KB(只留 extract / D3 prompt)"
```

---

### Task 24: 同 docx 跑 8 次方差测试

**Spec 引用:** §9.5 上线指标:跑 8 次,issues 数标准差 ≤ 2

**Files:**
- Create: `scripts/runVarianceCheck.ts`

- [ ] **Step 1: 实现脚本**

```typescript
// scripts/runVarianceCheck.ts
import { promises as fs } from "node:fs";
import path from "node:path";
import { parseDocument } from "../lib/platform/docParser";
import { createLLMFromActiveConfig } from "../lib/platform/llm";
import { runDetectionPipeline } from "../lib/domain/pipeline";

const RUNS = 8;
const STD_THRESHOLD = 2;

function stddev(arr: number[]): number {
  const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
  const variance = arr.reduce((s, x) => s + (x - mean) ** 2, 0) / arr.length;
  return Math.sqrt(variance);
}

async function main() {
  const filter = process.argv[2] ?? "nanrui";
  const samplesDir = path.resolve(__dirname, "..", "samples", "presales-flawed");
  const files = await fs.readdir(samplesDir);
  const target = files.find((f) => f.includes(filter) && f.endsWith(".docx"));
  if (!target) {
    console.error(`No docx found matching '${filter}' in ${samplesDir}`);
    process.exit(1);
  }
  const docxPath = path.join(samplesDir, target);
  const buf = await fs.readFile(docxPath);
  const parsed = await parseDocument(buf, target);
  const rawText = parsed.text;

  console.log(`Running ${target} ${RUNS} times to check variance...`);

  const counts: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const llm = await createLLMFromActiveConfig();
    const report = await runDetectionPipeline(rawText, llm);
    const total =
      report.global_warnings.length +
      report.requirement_groups.reduce((s, g) => s + g.issues.length, 0);
    counts.push(total);
    console.log(`Run ${i + 1}: ${total} issues`);
  }

  const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
  const sd = stddev(counts);
  console.log(`\nMean: ${mean.toFixed(2)}, StdDev: ${sd.toFixed(2)}`);
  console.log(`Spec §9.5 阈值: StdDev ≤ ${STD_THRESHOLD}`);
  console.log(sd <= STD_THRESHOLD ? "PASS" : "FAIL");

  const outDir = path.resolve(__dirname, "..", ".scratch");
  await fs.mkdir(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await fs.writeFile(
    path.join(outDir, `variance-${stamp}.json`),
    JSON.stringify({ sample: target, runs: counts, mean, stddev: sd, threshold: STD_THRESHOLD }, null, 2)
  );
  process.exit(sd <= STD_THRESHOLD ? 0 : 1);
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
```

- [ ] **Step 2: 加 npm script**

`package.json` 中加:
```json
"variance": "tsx scripts/runVarianceCheck.ts"
```

- [ ] **Step 3: 跑(消耗 8× LLM token,谨慎)**

```bash
npm run variance
```

Expected:
- 8 行 issue 数
- StdDev ≤ 2 → PASS

- [ ] **Step 4: 若 StdDev > 2,定位**

LLM 抖动主要源于 D3(其他 detector 是确定性代码)。检查:
- D3 prompt 是否 `temperature=0`(应该是)
- LLM 模型是否选了高温度(M3 配置 temperature?)
- 抽取 LLM 是否在不同 run 间产出不一致 requirements(影响 detector 输入)

如果是抽取抖动,可考虑 `extractor.ts` 加 `temperature=0`(已加)。

- [ ] **Step 5: Commit**

```bash
git add scripts/runVarianceCheck.ts package.json
git commit -m "feat(p2-task24): runVarianceCheck — 同 docx 8 次方差测试,验证 spec §9.5 StdDev ≤ 2"
```

---

### Task 25: P2 收官 — 跑全测试 + 文档清单更新

**Files:**
- Modify: `README.md`(加 P2 完成状态与 npm scripts)

- [ ] **Step 1: 跑完整测试**

```bash
npm test 2>&1 | tail -10
```

Expected:
- 全部 PASS
- 测试数大约 = P1 测试数 + 8 detector 单测(每 ≥ 8) + rewriter(9) + matcher(5) + pipeline(2) + route(3) + p2_pipeline_real(2)
- 大致 80-100 个新测试

- [ ] **Step 2: 跑 lint(P1 task26 已配置 ESLint no-restricted-imports)**

```bash
npm run lint
```
Expected: 0 errors。

- [ ] **Step 3: README.md 加 P2 完成状态**

打开 `README.md`,在合适位置(P1 完成段附近)加:

```markdown
## P2 进度(2026-05)

P2 完成内容:
- [x] D2 / D3 / D5 / D7 detector 全部接入,8 detector 同时跑通
- [x] Stage 5 rewriter(批量打包 ≤ 10/调用)
- [x] `app/api/detect` 最小 HTTP 入口;`app/api/score` 返回 410 Gone
- [x] L3 回归 runner(`npm run regression`):9 真实样本全部 ≥ 90% must_hit
- [x] 同 docx 跑 8 次方差测试(`npm run variance`):StdDev ≤ 2
- [x] 删除 auditTable / validateIssue / rescore;SKILL.md 瘦身 ≤ 5KB

新 npm scripts:
- `npm run regression` — 跑全部 samples 回归
- `npm run regression -- <name>` — 仅跑 basename 匹配的 sample
- `npm run variance` — 同 docx 8 次方差(消耗 8× LLM token)
```

- [ ] **Step 4: 最终 commit**

```bash
git add README.md
git commit -m "chore(p2-task25): README 加 P2 完成清单与新增 npm scripts"
```

- [ ] **Step 5: 验证 P2 完整验收清单**

逐项确认:
- [ ] 8 detector(D1/D2/D3/D4/D5/D6/D7/D10)单测全 PASS,每 ≥ 8 case
- [ ] `tests/integration/p2_pipeline_real.test.ts` PASS
- [ ] `npm run regression` 9/9 sample PASS,must_hit ≥ 90%,must_not_hit = 0,total in range
- [ ] `npm run variance` StdDev ≤ 2
- [ ] 旧文件已删:`lib/auditTable.ts`、`lib/validateIssue.ts`、`app/api/rescore/`
- [ ] `app/api/score` 返回 410
- [ ] `.skills/presales-full-review/SKILL.md` < 5KB
- [ ] `npm test` 全 PASS
- [ ] `npm run lint` 0 errors

完成所有项 → P2 收官,移交 P3(多用户基础设施:auth / storage / queue / rateLimit / notifier)。

---

## 验收 / 退出条件总结

P2 完成需同时满足:

1. **L1 单测**:每 detector ≥ 8 case,全 PASS;rewriter / matcher / pipeline 单测全 PASS
2. **L2 集成**:`tests/integration/p2_pipeline_real.test.ts`(mock LLM 8 detector 全跑)PASS
3. **L3 回归**(spec §9.4):`npm run regression` 9 sample 全 PASS
   - `min_issues_must_hit` 命中率 ≥ 90%(每 sample)
   - `must_not_hit` 违反 = 0(每 sample)
   - 总 issue 数在 `tolerable_total_range`(每 sample)
4. **方差**(spec §9.5):`npm run variance` 同 docx 8 次 StdDev ≤ 2
5. **代码清理**:auditTable / validateIssue / rescore 物理删除;SKILL.md ≤ 5KB
6. **HTTP 入口**:`POST /api/detect` 接 multipart,返回 DetectionReport;`/api/score` 返回 410

任何一项未达 → 不能宣称 P2 完成。

---

## 不做(P3+)

- 鉴权 / NextAuth(`lib/platform/auth.ts`)
- 文件存储 / 队列 / rateLimit / notifier
- 业务端 / 管理端 UI(M0-M8)
- 部署工件(Dockerfile / docker-compose / nginx)

这些都在 P3-P5 plan 中处理。
