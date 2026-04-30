# Moonshot Prompt Caching PoC 结果

**日期**: 2026-05-01
**目的**: 验证 doc-scorer A3 重设计 spec §3.6 的核心假设——Moonshot 是否兼容
OpenAI/Anthropic 风格的 `cache_control: { type: "ephemeral" }` 字段。
结论决定后续 Task 5/6（score / rescore route）是否要在 system message 上挂
`cache_control` 来降低重复推理时的 prompt token 成本。

---

## 测试方式

环境：

- 模型：`moonshot-v1-128k`
- baseURL：`https://api.moonshot.cn/v1`
- SDK：`openai` （OpenAI Node SDK，与 Moonshot 通过 OpenAI 兼容协议对接）
- Node：v24.14.1（`--env-file=.env.local` 加载 API Key）

PoC 脚本核心逻辑（完整脚本见 `scripts/poc-moonshot-cache.mjs`）：

```js
import OpenAI from "openai";
import { readFileSync } from "fs";

const client = new OpenAI({
  apiKey: process.env.AI_API_KEY,
  baseURL: process.env.AI_BASE_URL,
});

const systemPrompt = readFileSync(".skills/presales-full-review/SKILL.md", "utf-8")
  .replace(/^---\n[\s\S]*?\n---\n/, "")
  .trim();

async function probe(label) {
  const start = Date.now();
  const resp = await client.chat.completions.create({
    model: "moonshot-v1-128k",
    messages: [
      { role: "system", content: systemPrompt, cache_control: { type: "ephemeral" } },
      { role: "user", content: "ping" },
    ],
    max_tokens: 50,
    temperature: 0,
  });
  console.log(`[${label}]`, JSON.stringify(resp.usage), `${Date.now() - start}ms`);
}

await probe("first");                    // 应建立 cache
await new Promise((r) => setTimeout(r, 1000));
await probe("second");                   // 应命中 cache
```

System prompt 体量：**7998 字符（约 4114 tokens 实测）**——足够大，prompt cache
若启用，效益应清晰可见。

---

## 实际输出

```
[setup] system prompt length = 7998 chars (~3199 tokens approx)
[setup] model = moonshot-v1-128k, baseURL = https://api.moonshot.cn/v1

=== Probe 1（首次，应建立 cache）===
[first] usage = {"prompt_tokens":4114,"completion_tokens":26,"total_tokens":4140}  latency=1594ms
[first] finish_reason = stop
[first] reply preview = "```json\n{\n  \"error\": \"NO_DOCUMENT\", ... }\n```"

=== Probe 2（应命中 cache）===
[second] usage = {"prompt_tokens":4114,"completion_tokens":26,"total_tokens":4140}  latency=966ms
[second] finish_reason = stop
[second] reply preview = "```json\n{\n  \"error\": \"NO_DOCUMENT\", ... }\n```"
```

### 关键观察

| 指标 | Probe 1（首次） | Probe 2（应命中） | 节省率 |
|---|---|---|---|
| `prompt_tokens` | 4114 | 4114 | **0%** |
| `completion_tokens` | 26 | 26 | — |
| `total_tokens` | 4140 | 4140 | **0%** |
| `cached_tokens` 等 cache 字段 | 不存在 | 不存在 | — |
| latency | 1594ms | 966ms | 39%（见下） |

### 字段层面的诊断

Moonshot 返回的 `usage` 对象**只有** `prompt_tokens` / `completion_tokens` /
`total_tokens` 三个标准 OpenAI 字段。**完全没有** OpenAI/Anthropic prompt cache
扩展字段（`cached_tokens` / `cache_creation_input_tokens` /
`cache_read_input_tokens` / `prompt_cache_hit_tokens` / `prompt_cache_miss_tokens`
等）。

API **不报 400**——`cache_control: { type: "ephemeral" }` 字段被服务端**静默忽略**，
不计费、不报错、也不命中任何缓存。

### 关于第二次延迟下降

第二次调用 latency 从 1594ms 降到 966ms（-39%），表面看像是命中 cache。但 token
计数完全相同，说明这**不是** prompt cache 命中，而是：

- TCP / TLS 连接复用（OpenAI SDK 内部 keep-alive）
- Moonshot 服务端可能有自己的内部 KV 缓存（与计费解耦，对客户端不可见）

无论原因为何——**它对 token 计费没有任何影响**，节省的只是网络/服务端开销。从计费
和成本角度看，Moonshot 对客户端而言**没有可控的 prompt caching 能力**。

---

## 结论

**✗ 不支持** OpenAI/Anthropic 风格的 `cache_control` 字段。

简短分析：

1. Moonshot OpenAI 兼容层只覆盖核心字段，扩展的 `cache_control` 被静默丢弃
   （既不报错也不生效）。
2. `usage` 中没有任何 cached_tokens 类字段，意味着即使 Moonshot 服务端做了内部
   缓存，**客户端无法在请求侧主动开启、也无法在响应侧观测**。
3. 两次完全相同的请求，prompt_tokens 100% 重复计费——按 Moonshot 当前的 OpenAI
   兼容协议，**没有降低 prompt token 成本的标准手段**。

> 备注：Moonshot 官方文档另有 `context-caching` 接口（专有 REST API，需要先
> 显式 PUT 创建 cache 对象，然后在 chat.completions 调用里通过自定义 header
> 引用 cache id）。这套机制不走 OpenAI SDK 的标准字段、对调用方代码侵入较大，
> 且现阶段 spec §3.6 只验证 OpenAI 兼容路径，不属于本次 PoC 范围。

---

## 对 A3 重设计的影响

**结论：Task 5/6 跳过 cache_control 步骤，按 spec §3.2「不带 cache」一栏运营。**

- ✗ 不要在 `app/api/score/route.ts` / `app/api/rescore/route.ts` 的 system
  message 上挂 `cache_control: { type: "ephemeral" }`——加了等于死代码，反而误导
  读者以为有 prompt cache。
- ✓ 节省路径仍然成立：spec §3.2 表中「无 cache」一栏相对当前 3-call 架构仍能省
  30-60% prompt tokens（因为本次重设计的核心是合并调用 + 收紧 SKILL.md，与
  prompt cache 是正交的两件事）。
- ⚠ 后续若团队考虑接入 Moonshot 的专有 `context-caching` REST API（非本 task
  范围），需要单独立一个 task：① 评估 cache 创建开销 vs 命中收益；② 评估对现有
  OpenAI SDK 调用代码的侵入度；③ 评估 cache TTL 与 SKILL.md 迭代频率的匹配度。
  目前不建议仅为节省 prompt tokens 而引入这套机制——doc-scorer 量级太小，cache
  管理本身的工程成本可能高于节省的 token 成本。
