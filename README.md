# 售前需求确认单缺陷检测器

> v1 重构进行中。Spec：[detector-redesign](docs/superpowers/specs/2026-05-01-detector-redesign-design.md)。Roadmap：[ROADMAP.md](docs/ROADMAP.md)。

## 快速启动（开发模式）

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

```bash
cp .env.local.example .env.local
# 编辑 .env.local：
#   - XIAOMI_API_KEY 或 MOONSHOT_API_KEY（至少一个），LLM_PROVIDER 选 xiaomi/moonshot
#   - LLM_KEY_ENCRYPTION_KEY: 用 `openssl rand -base64 32` 生成
#   - DATABASE_URL: 本地默认值即可（Docker Postgres）
```

### 3. 跑测试

```bash
npm test                                                                # 全部单测 + 集成测试（mock LLM）— 23 test files / 147 tests
node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs scripts/runRegression.ts          # L3 真实 LLM 回归（9 真实 docx 样本，~600K tokens）
node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs scripts/runVarianceCheck.ts       # 同 docx 8 次方差测试（~400K tokens）
```

### 4. 启动 PostgreSQL（Docker，可选 — 仅 P3+ 多用户层需要）

```bash
npm run db:up         # 启动 Postgres 容器
npm run db:migrate    # 应用 schema
npm run db:seed       # 创建 admin + 14 字典 + LLMConfig
```

⚠️ **当前状态**：Docker 未装时 P3 多用户/seed/真 acceptance check 跳过，但 P1+P2 业务层 + L3 回归全跑通（详见进度表）。

### 5. 启动开发服务器（暂无业务端 UI，启动只为编译验证）

```bash
npm run dev
# http://localhost:3000
```

## P3 业务端 API 使用（管理员手工建用户后）

P3 完成多用户支撑 + 业务端 API + 异步队列 + 配额限流，但**没有注册功能**——开发期由管理员手工 seed 第一个用户（管理端 UI 在 P4 实现）。

### 1. 创建第一个用户（开发期手工）

把下面的脚本另存为 `create-user.ts`（项目根目录），改 email/password 后跑：

```bash
node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs create-user.ts
```

```ts
// create-user.ts
import { config as loadDotenv } from "dotenv";
loadDotenv({ path: ".env.local" });

import { db } from "./lib/platform/db";
import { hashPassword } from "./lib/platform/auth";

async function main() {
  const user = await db.user.create({
    data: {
      email: "you@company.com",
      name: "Your Name",
      password_hash: await hashPassword("YourPassword123!"),
      role: "presales", // or "admin"
      is_active: true,
    },
  });
  console.log("Created:", user.id);
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
```

如果要让真业务跑通（pipeline 调 LLM），还得在 DB 里建一行 active LLMConfig（参考 `tests/integration/p3_api.test.ts` 的 beforeAll seed 逻辑：用 `encryptApiKey` 加密 `XIAOMI_API_KEY` 写 `LLMConfig` 表，`is_active=true`）。完整 admin LLMConfig 维护界面在 P4 M3 模块。

### 2. 启动开发服务器

```bash
npm run dev
# http://localhost:3000/login
```

### 3. 登录 + 上传 + 拿报告（curl 演示）

```bash
# 登录(NextAuth credentials provider，cookie 写到 jar.txt)
curl -c jar.txt -X POST http://localhost:3000/api/auth/callback/credentials \
  -d "email=you@company.com&password=YourPassword123!"

# 上传 docx → 拿 runId
curl -b jar.txt -X POST http://localhost:3000/api/detect \
  -F "file=@your-document.docx"
# → { "runId": "...", "status": "queued", "uploadedAt": "..." }

# 轮询(每 2 秒一次)直到 status=completed
curl -b jar.txt http://localhost:3000/api/detect/{runId}

# 下载报告 JSON
curl -b jar.txt http://localhost:3000/api/detect/{runId}/download -o report.json

# 标某 issue 为误报（issue_id 从 report.requirement_groups[i].issues[j].id 取）
curl -b jar.txt -X POST http://localhost:3000/api/detect/{runId}/feedback \
  -H "content-type: application/json" \
  -d '{"issue_id":"D5_boundary_handling_1_failure","is_false_positive":true,"note":"误报"}'
```

### 4. 端到端 e2e 测试（含真 LLM 调用）

`tests/integration/p3_api.test.ts` 跑真 multipart → 真 worker → 真 Xiaomi MiMo → 真 DB 的完整闭环（一次约 15-30s，~5-10K tokens）：

```bash
node scripts/with-node.cjs node_modules/vitest/dist/cli.js run tests/integration/p3_api.test.ts
```

需要 `.env.local` 配齐 `XIAOMI_API_KEY` + `LLM_KEY_ENCRYPTION_KEY` + `DATABASE_URL`，缺任一会 skip。

## 当前实施进度

- [x] **P1 大部分** ✅：基础设施 + 业务层骨架（DB schema / LLM client / 4 简单 detector / 端到端流水线）。`tag p1-complete`。Docker 相关 4 task 待 Docker 装好后补跑。
- [x] **P2 完整** ✅：D7/D5/D2/D3 复杂 detector + rewriter + L3 回归 runner + 8 次方差校验。`tag p2-acceptance`。
  - **L3 回归：9/9 真实 docx 样本 PASS（spec §9.5 ≥90% 达标）**
  - **方差测试：StdDev 0.33 ≪ 阈值 2.0**（旧架构是 ≈25，"消除波动"承诺达成）
- [x] **P3 完整** ✅：多用户支撑（auth / storage / queue / quota）+ 业务端 API（POST /api/detect / GET /{id} / GET /{id}/download / POST /{id}/feedback）+ 异步队列 + 失败锁定 + 真 e2e 闭环。`tag v0.3.0` / `p3-acceptance`。
- [ ] **P4**: 业务端 UI + 管理端 M0-M5
- [ ] **P5**: 管理端 M6-M8 + 部署上线

## 评分维度（已废弃）

> v1 重构后**砍掉评分**：不再有 0-100 分、不再有 S/A/B/C 等级。
> 输出形态改为"问题清单"——按需求分组 + 全局警告区 + 严重度（高/中/低）排序。
> 详见 [ROADMAP.md](docs/ROADMAP.md) 与 spec §0 决策表。

---

## 开发者

周剑辉⚡CodeNinja · © 2026
