# P1: 基础设施 + 业务层算法骨架 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 落地 doc-scorer 重构 spec 的第一个里程碑——平台层基础设施（DB / configStore / docParser / logger / LLM client）+ 业务层算法骨架（types / extractor / 4 个简单 detector / aggregator / 编排器），跑通 mock LLM 的端到端流水线，并验证国电南瑞样本能产出 D1/D4/D6/D10 的部分 issues。

**Architecture:** 严格分层（app / lib/domain / lib/platform）。本 plan 只做平台层 + 业务层骨架，**不做** auth/storage/queue/UI（P3-P5）和复杂 detector D2/D3/D5/D7（P2）。Prisma + PostgreSQL 单源真实数据；字典 seed → DB → configStore → detector 注入；LLM 通过统一抽象接口（v1 仅 Moonshot 实现）；4 个简单 detector 全部纯函数 + dict 参数注入。

**Tech Stack:** TypeScript 5.4 / Next.js 14.2 / Vitest 4.1 / Prisma 5+ / PostgreSQL 15 / Moonshot LLM API / mammoth (docx) / pdf-parse

**Spec：** `docs/superpowers/specs/2026-05-01-detector-redesign-design.md`

---

## File Structure

### 新建（按层组织）

```
.scratch/                                    # 调试产物，已 gitignore
samples/                                     # 已就绪（用户准备好），README 已存在

docs/
  PRODUCT.md                                 # 从根迁入
  ROADMAP.md                                 # 新建（v1/v2/v3 路线）

prisma/
  schema.prisma                              # 完整 schema（spec §4.2）
  migrations/{ts}_init/migration.sql         # 首次 migration
  seed.ts                                    # admin + 默认字典 + 默认 LLM 配置

docker-compose.dev.yml                       # 仅 Postgres，本地开发用

lib/
  platform/
    config.ts                                # env 校验 + typed config
    config.test.ts
    db.ts                                    # Prisma client singleton
    logger.ts                                # 结构化日志，含 traceId
    logger.test.ts
    docParser.ts                             # 从 lib/parseDoc.ts 迁入（git mv）
    docParser.test.ts                        # 新建
    llm.ts                                   # LLM 接口 + Moonshot 实现 + 重试
    llm.test.ts
    configStore.ts                           # 字典 + LLM 配置缓存层
    configStore.test.ts
  domain/
    types.ts                                 # Platform / Requirement / Issue / DetectionReport
    detectors/
      types.ts                               # 6 个 per-detector dict 类型
      d1_numericConsistency.ts               # D1 算法
      d1_numericConsistency.test.ts
      d4_vagueWord.ts                        # D4 算法 + 默认字典常量
      d4_vagueWord.test.ts
      d6_device.ts                           # D6 算法 + 默认字典常量
      d6_device.test.ts
      d10_emptyReason.ts                     # D10 算法 + 默认字典常量
      d10_emptyReason.test.ts
      index.ts                               # 编排：从 configStore 加载字典、调 4 个 detector
      index.test.ts
    extractor.ts                             # LLM 调用 ① 编排
    extractor.test.ts
    aggregator.ts                            # issues → DetectionReport
    aggregator.test.ts

tests/
  integration/
    p1_pipeline.test.ts                      # mock LLM 端到端

scripts/
  runP1AcceptanceCheck.ts                    # 跑 nanrui-2026-04.docx 验收脚本

.eslintrc.cjs                                # 业务层 import 限制（最末 task 加）
```

### 修改

```
.gitignore                                   # 加 .scratch/、*.log、tsconfig.tsbuildinfo、uploads/
.env.local.example                           # 加 DATABASE_URL、MOONSHOT_API_KEY 等
package.json                                 # 加 prisma、@prisma/client、bcryptjs 等依赖；加 db:* / seed scripts
vitest.config.ts                             # include 加 "tests/**/*.test.ts"
README.md                                    # 启动步骤更新（含 docker-compose）

lib/auditTable.ts                            # 仅加 @deprecated JSDoc
lib/validateIssue.ts                         # 仅加 @deprecated JSDoc
```

### 删除（根目录治理）

```
error.log
run1.json / run1-audit.json / run2.json / run2-audit.json
rescore-body.json / rescore-body-audit.json
test-doc.txt                                 # 已被 samples/presales-flawed/ 覆盖
```

### 不动（P2-P5 处理）

```
app/api/score/route.ts                       # P2 重命名重写
app/api/rescore/route.ts                     # P2 删除
app/api/runlogs/route.ts                     # P3 重组
app/page.tsx                                 # P4 重做
.skills/presales-full-review/SKILL.md        # P2 瘦身
```

---

## Phase A: 项目脚手架与清理（Task 1-4）

### Task 1: 根目录治理与临时文件清理

**Files:**
- Create: `.scratch/.gitkeep`
- Modify: `.gitignore`
- Delete: 根目录 8 个临时文件

- [ ] **Step 1: 检查仓库状态**

```bash
cd D:/project/doc-scorer
git status --short
```
Expected: 看到 `??` 标记的 `error.log`、`run*.json`、`rescore-body*.json`、`test-doc.txt` 共 8 个文件。

- [ ] **Step 2: 新建 .scratch/ 占位**

```bash
mkdir -p .scratch
touch .scratch/.gitkeep
```

- [ ] **Step 3: 更新 .gitignore**

把以下行追加到 `.gitignore` 末尾（保留现有内容）：

```gitignore

# P1 增加：调试产物
.scratch/*
!.scratch/.gitkeep
*.log
error.log

# P1 增加：TS 增量缓存
tsconfig.tsbuildinfo

# P1 增加：上传文件（P3 引入但提前预留）
uploads/

# P1 增加：环境
.env.local
```

- [ ] **Step 4: 删除根目录临时文件**

```bash
rm -f error.log run1.json run1-audit.json run2.json run2-audit.json rescore-body.json rescore-body-audit.json test-doc.txt
git status --short
```
Expected: 输出只剩 `M .gitignore` 和 `?? .scratch/.gitkeep`，临时文件均消失。

- [ ] **Step 5: Commit**

```bash
git add .gitignore .scratch/.gitkeep
git add -A  # 把 deletion 也 stage
git commit -m "chore(p1-task1): 根目录治理——新建 .scratch/、清理 8 个临时调试产物"
```

---

### Task 2: 文档迁入（PRODUCT.md / ROADMAP.md）

**Files:**
- Move: `PRODUCT.md` → `docs/PRODUCT.md`
- Create: `docs/ROADMAP.md`

- [ ] **Step 1: git mv PRODUCT.md**

```bash
git mv PRODUCT.md docs/PRODUCT.md
```

- [ ] **Step 2: 创建 docs/ROADMAP.md**

写入内容：

```markdown
# 产品演进路线

## v1（本次重构，详见 [detector-redesign spec](./superpowers/specs/2026-05-01-detector-redesign-design.md)）

- 业务端：50 人公司内部使用，邮箱密码登录，缺陷检测器
- 管理端：M0-M8 九大模块（用户、日志、字典、LLM、样本、健康度、快照、用量、维护）
- 部署：Docker + Nginx + PostgreSQL，自托管

## v2（计划）

- **产品端 `/pm`**：在线审查 issue，对接云效 MCP 直接写入项目需求
- 保留路径：`app/pm/*`, `app/api/pm/*`
- 保留目录：`lib/platform/integrations/`（云效 MCP 客户端）、`lib/domain/publishing/`（issue → 工作项映射）
- 保留类型扩展点：`Issue.status`, `DetectionReport.publishing_status`

## v3（远期，可能性）

- 多组织（true multi-tenant，引入 `org_id`）
- SSO（钉钉/企微）
- 移动端 App
- 开放 API
```

- [ ] **Step 3: 验证文件结构**

```bash
ls docs/
```
Expected: 看到 `PRODUCT.md`、`ROADMAP.md`、`superpowers/`。

- [ ] **Step 4: Commit**

```bash
git add docs/PRODUCT.md docs/ROADMAP.md
git status
git commit -m "chore(p1-task2): 迁入 PRODUCT.md 至 docs/，新建 ROADMAP.md 写明 v1/v2/v3"
```

---

### Task 3: 标记旧文件 @deprecated

**Files:**
- Modify: `lib/auditTable.ts`（顶部加 JSDoc）
- Modify: `lib/validateIssue.ts`（顶部加 JSDoc）

- [ ] **Step 1: 读 auditTable.ts 头部**

```bash
head -10 lib/auditTable.ts
```
Expected: 看到现有内容头部。

- [ ] **Step 2: 在 lib/auditTable.ts 顶部加 deprecation JSDoc**

把以下注释插入到文件**最顶部**（在所有 import 之前）：

```typescript
/**
 * @deprecated 2026-05-01 detector 重设计已废弃此模块。
 * 评分逻辑（scoreFromAudit / synthesizeVerdict / validateAuditCompleteness）将在 P2 删除。
 * 当前文件保留是因为 app/api/score/route.ts 还引用，P2 重写 score → detect 时一并清理。
 * 不要新增使用此模块的代码。
 *
 * Spec: docs/superpowers/specs/2026-05-01-detector-redesign-design.md §6.1
 */
```

- [ ] **Step 3: 在 lib/validateIssue.ts 顶部加 deprecation JSDoc**

把以下注释插入到文件**最顶部**：

```typescript
/**
 * @deprecated 2026-05-01 detector 重设计已废弃此模块。
 * 字典常量（EMPTY_DATA_KEYWORDS / FAILURE_KEYWORDS / CONCURRENCY_KEYWORDS / DEVICE_MODEL_PATTERNS）
 * 在 P1/P2 detector 实现中以默认 seed 形式重新出现，最终单源真实数据移到 DB Dictionary 表。
 * validateIssues 函数本身（"减分剔除"逻辑）整体废弃，新架构由代码 detector 主动产出 issue。
 * 当前文件保留是因为 score/rescore 路由还引用，P2 一并清理。
 *
 * Spec: docs/superpowers/specs/2026-05-01-detector-redesign-design.md §6.1
 */
```

- [ ] **Step 4: 验证 tsc 仍通过**

```bash
npx tsc --noEmit
```
Expected: 仅原有 baseline error（`app/api/export/route.ts:206`），无新增错误。

- [ ] **Step 5: Commit**

```bash
git add lib/auditTable.ts lib/validateIssue.ts
git commit -m "chore(p1-task3): 标记 auditTable / validateIssue 为 @deprecated（P2 删除）"
```

---

### Task 4: 安装 P1 新依赖

**Files:**
- Modify: `package.json`（加依赖与 scripts）

- [ ] **Step 1: 安装 Prisma 与运行时**

```bash
npm install prisma @prisma/client
npm install -D @types/bcryptjs
npm install bcryptjs                  # P3 用，但 seed.ts 创 admin 密码要先用
```

Expected: package.json 出现 prisma、@prisma/client、bcryptjs 依赖。

- [ ] **Step 2: 在 package.json scripts 中追加 db / seed / acceptance**

修改 `package.json` `"scripts"` 区块为：

```json
"scripts": {
  "dev": "node scripts/with-node.cjs node_modules/next/dist/bin/next dev",
  "build": "node scripts/with-node.cjs node_modules/next/dist/bin/next build",
  "start": "node scripts/with-node.cjs node_modules/next/dist/bin/next start",
  "dev:direct": "next dev",
  "build:direct": "next build",
  "start:direct": "next start",
  "test": "vitest run",
  "test:watch": "vitest",
  "db:up": "docker compose -f docker-compose.dev.yml up -d",
  "db:down": "docker compose -f docker-compose.dev.yml down",
  "db:migrate": "prisma migrate dev",
  "db:reset": "prisma migrate reset --force",
  "db:seed": "tsx prisma/seed.ts",
  "db:studio": "prisma studio",
  "p1:check": "tsx scripts/runP1AcceptanceCheck.ts"
}
```

并在 `"prisma"` 顶层字段中（package.json 末尾）声明 seed 命令：

```json
"prisma": {
  "seed": "tsx prisma/seed.ts"
}
```

同时安装 `tsx`：

```bash
npm install -D tsx
```

- [ ] **Step 3: 验证 npm scripts 列出**

```bash
npm run
```
Expected: 输出包含 `db:up`、`db:migrate`、`db:seed`、`p1:check`。

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore(p1-task4): 安装 prisma / @prisma/client / bcryptjs / tsx，新增 db:* 与 p1:check scripts"
```

---

## Phase B: 平台层 — DB 与配置（Task 5-9）

### Task 5: docker-compose 与本地 Postgres

**Files:**
- Create: `docker-compose.dev.yml`
- Modify: `.env.local.example`

- [ ] **Step 1: 创建 docker-compose.dev.yml**

```yaml
services:
  postgres:
    image: postgres:15-alpine
    container_name: doc-scorer-postgres-dev
    environment:
      POSTGRES_USER: docscorer
      POSTGRES_PASSWORD: docscorer_dev
      POSTGRES_DB: docscorer
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U docscorer -d docscorer"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
```

- [ ] **Step 2: 更新 .env.local.example**

把现有 `.env.local.example` 替换为：

```bash
# Moonshot LLM API（首次部署用，后续 admin 在 M3 改）
MOONSHOT_API_KEY=sk-your-key-here
MOONSHOT_BASE_URL=https://api.moonshot.cn/v1
MOONSHOT_DEFAULT_MODEL=moonshot-v1-32k

# 数据库（与 docker-compose.dev.yml 一致）
DATABASE_URL=postgresql://docscorer:docscorer_dev@localhost:5432/docscorer?schema=public

# 首次 seed 创建的 admin 账号
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_PASSWORD=ChangeMeOnFirstLogin
SEED_ADMIN_NAME=超级管理员

# 加密 LLM API key 的对称密钥（256-bit base64）
# 生成命令：openssl rand -base64 32
LLM_KEY_ENCRYPTION_KEY=replace-with-32-byte-base64-key

# 部署模式（development | production）
NODE_ENV=development
```

- [ ] **Step 3: 启动本地 Postgres 验证**

```bash
npm run db:up
docker compose -f docker-compose.dev.yml ps
```
Expected: `doc-scorer-postgres-dev` 状态为 `running` 且 health=`healthy`（5-10s 后）。

- [ ] **Step 4: 把当前用户的 .env.local 也加上 DATABASE_URL（手工，不入版本库）**

把 `.env.local`（如已存在）追加：
```bash
DATABASE_URL=postgresql://docscorer:docscorer_dev@localhost:5432/docscorer?schema=public
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_PASSWORD=ChangeMeOnFirstLogin
SEED_ADMIN_NAME=超级管理员
LLM_KEY_ENCRYPTION_KEY=$(openssl rand -base64 32)  # 实际执行替换为真实值
```

- [ ] **Step 5: Commit**

```bash
git add docker-compose.dev.yml .env.local.example
git commit -m "chore(p1-task5): 本地开发用 docker-compose Postgres，更新 .env.local.example"
```

---

### Task 6: Prisma schema 落地

**Files:**
- Create: `prisma/schema.prisma`

- [ ] **Step 1: 初始化 Prisma**

```bash
npx prisma init --datasource-provider postgresql
```
Expected: 创建 `prisma/schema.prisma`（默认骨架）。

- [ ] **Step 2: 用完整 schema 替换 prisma/schema.prisma**

完整内容（直接对应 spec §4.2）：

```prisma
// This is your Prisma schema file,
// learn more about it in the docs: https://pris.ly/d/prisma-schema

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  presales
  product
  admin
}

enum DetectionStatus {
  queued
  running
  completed
  failed
}

model User {
  id              String    @id @default(cuid())
  email           String    @unique
  name            String
  role            Role
  password_hash   String
  is_active       Boolean   @default(true)
  daily_quota     Int       @default(100)
  created_at      DateTime  @default(now())
  last_login_at   DateTime?
  org_id          String?

  uploaded_files UploadedFile[]
  detection_runs DetectionRun[]
  feedbacks      IssueFeedback[]
}

model Session {
  id         String   @id
  user_id    String
  expires_at DateTime
}

model UploadedFile {
  id           String    @id @default(cuid())
  user_id      String
  filename     String
  size         Int
  mime_type    String
  storage_path String
  uploaded_at  DateTime  @default(now())
  deleted_at   DateTime?

  user           User           @relation(fields: [user_id], references: [id])
  detection_runs DetectionRun[]
}

model DetectionRun {
  id                  String          @id @default(cuid())
  user_id             String
  file_id             String
  status              DetectionStatus @default(queued)
  started_at          DateTime?
  completed_at        DateTime?
  total_issues        Int?
  high_count          Int?
  mid_count           Int?
  low_count           Int?
  llm_calls           Int?
  total_tokens_input  Int?
  total_tokens_output Int?
  detection_report    Json?
  error_message       String?

  user      User            @relation(fields: [user_id], references: [id])
  file      UploadedFile    @relation(fields: [file_id], references: [id])
  llm_traces LLMCallTrace[]
  feedbacks  IssueFeedback[]

  @@index([user_id, completed_at])
}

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
  error         String?
  called_at     DateTime @default(now())

  run DetectionRun @relation(fields: [run_id], references: [id])
}

model Dictionary {
  id          String   @id @default(cuid())
  detector_id String
  name        String
  content     Json
  version     Int      @default(1)
  updated_by  String
  updated_at  DateTime @updatedAt

  history DictionaryHistory[]

  @@unique([detector_id, name])
}

model DictionaryHistory {
  id            String   @id @default(cuid())
  dictionary_id String
  version       Int
  content       Json
  diff          Json
  changed_by    String
  changed_at    DateTime @default(now())

  dictionary Dictionary @relation(fields: [dictionary_id], references: [id])
}

model LLMConfig {
  id                String   @id @default(cuid())
  name              String   @unique
  provider          String
  base_url          String?
  api_key_encrypted String
  model             String
  temperature       Float    @default(0)
  timeout_ms        Int      @default(30000)
  retries           Int      @default(2)
  is_active         Boolean  @default(false)
  // is_active 唯一性：应用层 (M3 路由) 用 transaction 保证全表至多一行 is_active=true
  updated_by        String
  updated_at        DateTime @updatedAt
}

model Snapshot {
  id                String   @id @default(cuid())
  name              String   @unique
  dictionaries      Json
  llm_config        Json
  detector_versions Json
  note              String?
  is_auto           Boolean  @default(false)
  created_by        String
  created_at        DateTime @default(now())
}

model Sample {
  id              String   @id @default(cuid())
  name            String   @unique
  category        String
  storage_path    String
  expected_issues Json
  uploaded_by     String
  uploaded_at     DateTime @default(now())
}

model IssueFeedback {
  id                String   @id @default(cuid())
  run_id            String
  issue_id          String
  user_id           String
  is_false_positive Boolean
  note              String?
  created_at        DateTime @default(now())

  run  DetectionRun @relation(fields: [run_id], references: [id])
  user User         @relation(fields: [user_id], references: [id])

  @@unique([run_id, issue_id, user_id])
}
```

- [ ] **Step 3: 创建首次 migration**

```bash
npm run db:migrate -- --name init
```
Expected: 创建 `prisma/migrations/{timestamp}_init/migration.sql`，并应用到本地 DB。

- [ ] **Step 4: 验证表已创建**

```bash
npx prisma studio
```
打开 http://localhost:5555，看到所有 11 张表（User / Session / UploadedFile / DetectionRun / LLMCallTrace / Dictionary / DictionaryHistory / LLMConfig / Snapshot / Sample / IssueFeedback）。验证完关闭。

- [ ] **Step 5: Commit**

```bash
git add prisma/schema.prisma prisma/migrations/
git commit -m "feat(p1-task6): Prisma schema 与首次 migration（11 张表 / 2 enums）"
```

---

### Task 7: lib/platform/config.ts — env 校验

**Files:**
- Create: `lib/platform/config.ts`
- Test: `lib/platform/config.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/platform/config.test.ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { loadConfig, ConfigError } from "./config";

describe("platform/config", () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it("成功加载完整配置", () => {
    process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/db";
    process.env.MOONSHOT_API_KEY = "sk-xxx";
    process.env.LLM_KEY_ENCRYPTION_KEY = "a".repeat(44); // 32 bytes base64 ≈ 44 字符
    process.env.SEED_ADMIN_EMAIL = "a@b.com";
    process.env.SEED_ADMIN_PASSWORD = "ChangeMe";
    process.env.SEED_ADMIN_NAME = "Admin";

    const cfg = loadConfig();
    expect(cfg.database.url).toMatch(/^postgresql:/);
    expect(cfg.moonshot.apiKey).toBe("sk-xxx");
    expect(cfg.llmEncryption.key).toHaveLength(44);
    expect(cfg.seedAdmin.email).toBe("a@b.com");
  });

  it("缺少 DATABASE_URL 时抛 ConfigError", () => {
    delete process.env.DATABASE_URL;
    process.env.MOONSHOT_API_KEY = "sk-xxx";
    expect(() => loadConfig()).toThrow(ConfigError);
    expect(() => loadConfig()).toThrow(/DATABASE_URL/);
  });

  it("LLM_KEY_ENCRYPTION_KEY 长度不足时抛 ConfigError", () => {
    process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/db";
    process.env.MOONSHOT_API_KEY = "sk-xxx";
    process.env.LLM_KEY_ENCRYPTION_KEY = "tooshort";
    process.env.SEED_ADMIN_EMAIL = "a@b.com";
    process.env.SEED_ADMIN_PASSWORD = "ChangeMe";
    process.env.SEED_ADMIN_NAME = "Admin";
    expect(() => loadConfig()).toThrow(/LLM_KEY_ENCRYPTION_KEY/);
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
npm test -- lib/platform/config.test.ts
```
Expected: FAIL with "Cannot find module './config'"。

- [ ] **Step 3: 实现 config.ts**

```typescript
// lib/platform/config.ts

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export interface AppConfig {
  database: { url: string };
  moonshot: { apiKey: string; baseUrl: string; defaultModel: string };
  llmEncryption: { key: string };
  seedAdmin: { email: string; password: string; name: string };
  nodeEnv: "development" | "production" | "test";
}

function require_(name: string): string {
  const v = process.env[name];
  if (!v || v.trim() === "") {
    throw new ConfigError(`Missing required env: ${name}`);
  }
  return v;
}

function optional(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

export function loadConfig(): AppConfig {
  const llmKey = require_("LLM_KEY_ENCRYPTION_KEY");
  if (llmKey.length < 40) {
    throw new ConfigError(
      `LLM_KEY_ENCRYPTION_KEY must be ≥40 chars (32-byte base64). Got ${llmKey.length}.`
    );
  }

  return {
    database: { url: require_("DATABASE_URL") },
    moonshot: {
      apiKey: require_("MOONSHOT_API_KEY"),
      baseUrl: optional("MOONSHOT_BASE_URL", "https://api.moonshot.cn/v1"),
      defaultModel: optional("MOONSHOT_DEFAULT_MODEL", "moonshot-v1-32k"),
    },
    llmEncryption: { key: llmKey },
    seedAdmin: {
      email: require_("SEED_ADMIN_EMAIL"),
      password: require_("SEED_ADMIN_PASSWORD"),
      name: require_("SEED_ADMIN_NAME"),
    },
    nodeEnv: (process.env.NODE_ENV ?? "development") as AppConfig["nodeEnv"],
  };
}

// 模块级单例：首次访问自动加载并缓存。测试可通过重置 process.env + 再调 loadConfig() 绕过
let cached: AppConfig | null = null;
export function getConfig(): AppConfig {
  if (!cached) cached = loadConfig();
  return cached;
}
export function resetConfigCache_FORTESTONLY(): void {
  cached = null;
}
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
npm test -- lib/platform/config.test.ts
```
Expected: 3 个测试全 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/platform/config.ts lib/platform/config.test.ts
git commit -m "feat(p1-task7): platform/config — env 校验与 typed config 单例"
```

---

### Task 8: lib/platform/db.ts — Prisma client singleton

**Files:**
- Create: `lib/platform/db.ts`

- [ ] **Step 1: 实现（无单测，纯单例 wrapper）**

```typescript
// lib/platform/db.ts
import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __prismaClient: PrismaClient | undefined;
}

/**
 * Prisma client singleton。开发模式下避免 hot reload 多实例。
 * 业务层不应直接 import 这个文件——通过 platform 提供的具体仓储函数访问。
 */
export const db: PrismaClient =
  global.__prismaClient ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.__prismaClient = db;
}
```

- [ ] **Step 2: 烟雾测试 — 直接调一次 db**

```bash
npx tsx -e "import('./lib/platform/db').then(({db}) => db.user.count().then(c => { console.log('user count:', c); process.exit(0); }))"
```
Expected: 输出 `user count: 0`（DB 已初始化但表里没数据）。

- [ ] **Step 3: 验证 tsc**

```bash
npx tsc --noEmit
```
Expected: 仅原有 baseline error。

- [ ] **Step 4: Commit**

```bash
git add lib/platform/db.ts
git commit -m "feat(p1-task8): platform/db — Prisma client singleton（dev 模式 hot-reload 安全）"
```

---

### Task 9: lib/platform/logger.ts

**Files:**
- Create: `lib/platform/logger.ts`
- Test: `lib/platform/logger.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/platform/logger.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createLogger } from "./logger";

describe("platform/logger", () => {
  let stdoutWrites: string[];
  let stderrWrites: string[];

  beforeEach(() => {
    stdoutWrites = [];
    stderrWrites = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk: any) => {
      stdoutWrites.push(String(chunk));
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((chunk: any) => {
      stderrWrites.push(String(chunk));
      return true;
    });
  });

  it("info 写 stdout，含 traceId 与 fields", () => {
    const log = createLogger({ traceId: "trace-1", module: "test" });
    log.info("hello", { foo: 1 });

    expect(stdoutWrites).toHaveLength(1);
    const line = JSON.parse(stdoutWrites[0]);
    expect(line.level).toBe("info");
    expect(line.traceId).toBe("trace-1");
    expect(line.module).toBe("test");
    expect(line.msg).toBe("hello");
    expect(line.foo).toBe(1);
    expect(line.ts).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("error 写 stderr，含 error stack", () => {
    const log = createLogger({ traceId: "t2" });
    const err = new Error("boom");
    log.error("failed", err);

    expect(stderrWrites).toHaveLength(1);
    const line = JSON.parse(stderrWrites[0]);
    expect(line.level).toBe("error");
    expect(line.errMsg).toBe("boom");
    expect(line.errStack).toContain("Error: boom");
  });

  it("child 继承父 traceId", () => {
    const log = createLogger({ traceId: "parent" });
    const child = log.child({ stage: "extract" });
    child.info("step");
    const line = JSON.parse(stdoutWrites[0]);
    expect(line.traceId).toBe("parent");
    expect(line.stage).toBe("extract");
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
npm test -- lib/platform/logger.test.ts
```
Expected: FAIL with "Cannot find module './logger'"。

- [ ] **Step 3: 实现 logger.ts**

```typescript
// lib/platform/logger.ts

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogContext {
  traceId?: string;
  module?: string;
  [key: string]: unknown;
}

export interface Logger {
  debug(msg: string, fields?: Record<string, unknown>): void;
  info(msg: string, fields?: Record<string, unknown>): void;
  warn(msg: string, fields?: Record<string, unknown>): void;
  error(msg: string, errOrFields?: Error | Record<string, unknown>): void;
  child(extraContext: Record<string, unknown>): Logger;
}

function emit(level: LogLevel, ctx: LogContext, msg: string, extra: Record<string, unknown>): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg,
    ...ctx,
    ...extra,
  };
  const line = JSON.stringify(entry) + "\n";
  if (level === "error" || level === "warn") process.stderr.write(line);
  else process.stdout.write(line);
}

export function createLogger(initialContext: LogContext = {}): Logger {
  const ctx = { ...initialContext };

  const log: Logger = {
    debug(msg, fields = {}) { emit("debug", ctx, msg, fields); },
    info(msg, fields = {})  { emit("info",  ctx, msg, fields); },
    warn(msg, fields = {})  { emit("warn",  ctx, msg, fields); },
    error(msg, errOrFields = {}) {
      if (errOrFields instanceof Error) {
        emit("error", ctx, msg, { errMsg: errOrFields.message, errStack: errOrFields.stack });
      } else {
        emit("error", ctx, msg, errOrFields);
      }
    },
    child(extra) {
      return createLogger({ ...ctx, ...extra });
    },
  };
  return log;
}

/** 进程级默认 logger（用于不带 traceId 的早期初始化日志）。 */
export const rootLogger = createLogger({ module: "root" });
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
npm test -- lib/platform/logger.test.ts
```
Expected: 3 个测试全 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/platform/logger.ts lib/platform/logger.test.ts
git commit -m "feat(p1-task9): platform/logger — 结构化 JSON 日志 + traceId 传递"
```

---

## Phase C: 平台层 — 文档解析（Task 10-11）

### Task 10: git mv lib/parseDoc.ts → lib/platform/docParser.ts

**Files:**
- Move: `lib/parseDoc.ts` → `lib/platform/docParser.ts`

- [ ] **Step 1: 找出所有引用 lib/parseDoc 的文件**

```bash
grep -rn "from.*['\"].*parseDoc['\"]\|from.*['\"]@/lib/parseDoc['\"]" app/ lib/ scripts/ tests/ 2>/dev/null
```
记下输出（用于 Step 3 更新 import）。

- [ ] **Step 2: git mv**

```bash
git mv lib/parseDoc.ts lib/platform/docParser.ts
```

- [ ] **Step 3: 更新所有 import**

对 Step 1 输出的每个文件，把 import 路径从 `@/lib/parseDoc` 改为 `@/lib/platform/docParser`。
（典型涉及 `app/api/score/route.ts`、`app/api/rescore/route.ts` 等）

```bash
grep -rln "['\"]@/lib/parseDoc['\"]" app/ lib/ scripts/ tests/ 2>/dev/null | while read f; do
  sed -i 's|@/lib/parseDoc|@/lib/platform/docParser|g' "$f"
done
```

- [ ] **Step 4: 验证 tsc 与原有测试**

```bash
npx tsc --noEmit
npm test
```
Expected: tsc 仅 baseline error；所有现有测试仍通过。

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "refactor(p1-task10): git mv lib/parseDoc.ts → lib/platform/docParser.ts，更新所有 import"
```

---

### Task 11: docParser 单测（覆盖 docx/pdf/txt 三种格式）

**Files:**
- Create: `lib/platform/docParser.test.ts`

- [ ] **Step 1: 写测试（用 samples/ 里现成的 docx）**

```typescript
// lib/platform/docParser.test.ts
import { describe, it, expect } from "vitest";
import { parseDocument } from "./docParser";
import { readFileSync } from "fs";
import { join } from "path";

describe("platform/docParser", () => {
  const samplesDir = join(process.cwd(), "samples");

  it("解析 nanrui-2026-04.docx 返回非空文本与元信息", async () => {
    const buf = readFileSync(join(samplesDir, "presales-flawed/nanrui-2026-04.docx"));
    const result = await parseDocument(buf, "nanrui-2026-04.docx");
    expect(result.text.length).toBeGreaterThan(1000);
    expect(result.format).toBe("docx");
    expect(result.text).toContain("项目"); // 售前文档高频词
  });

  it("解析 ideal-template-2026.docx 返回非空文本", async () => {
    const buf = readFileSync(join(samplesDir, "presales-good/ideal-template-2026.docx"));
    const result = await parseDocument(buf, "ideal-template-2026.docx");
    expect(result.text.length).toBeGreaterThan(100);
  });

  it("空 buffer 抛错", async () => {
    await expect(parseDocument(Buffer.alloc(0), "empty.docx")).rejects.toThrow();
  });

  it("不支持的扩展名抛错", async () => {
    await expect(parseDocument(Buffer.from("hello"), "test.xyz")).rejects.toThrow(/format/i);
  });
});
```

- [ ] **Step 2: 检查现有 docParser.ts 当前的导出**

```bash
grep -n "^export" lib/platform/docParser.ts
```

现有文件（迁移前是 `lib/parseDoc.ts`）只导出一个 `extractText(buf: Buffer, filename: string): Promise<string>` 函数——所有 docx/pdf/doc/txt 解析逻辑都内联在 `extractText` 里。**不要尝试拆分内部逻辑**，直接在文件末尾追加一个薄 wrapper：

```typescript
// === P1 task 11 新增：统一入口 + 格式标记 ===

export interface ParsedDocument {
  text: string;
  format: "docx" | "doc" | "pdf" | "txt" | "md";
}

const SUPPORTED_FORMATS: ReadonlyArray<ParsedDocument["format"]> = ["docx", "doc", "pdf", "txt", "md"];

export async function parseDocument(buf: Buffer, filename: string): Promise<ParsedDocument> {
  if (buf.length === 0) {
    throw new Error("Empty buffer");
  }
  const ext = (filename.toLowerCase().split(".").pop() ?? "") as ParsedDocument["format"];
  if (!SUPPORTED_FORMATS.includes(ext)) {
    throw new Error(`Unsupported format: ${ext}`);
  }
  // 复用现有 extractText（内部已按扩展名分派 docx/pdf/doc/txt）
  const text = await extractText(buf, filename);
  return { text, format: ext };
}
```

> **设计说明**：reviewer 反馈现有 `extractText` 内部并没有拆分成 `parseDocx`/`parsePdf` 等子函数，所以**不要假装它们存在**。`parseDocument` 只是把 `extractText` 包一层加上 `format` 字段。

- [ ] **Step 3: 运行测试，确认全过**

```bash
npm test -- lib/platform/docParser.test.ts
```
Expected: 4/4 PASS。

如失败：检查现有 `extractText` 函数签名是否真的是 `(buf: Buffer, filename: string) => Promise<string>`，必要时调整 wrapper 调用。

- [ ] **Step 4: 验证未破坏既有引用**

```bash
npx tsc --noEmit
npm test
```
Expected: tsc 仅 baseline error；既有测试仍全部通过（特别是 score/rescore 路由仍能编译）。

- [ ] **Step 5: Commit**

```bash
git add lib/platform/docParser.ts lib/platform/docParser.test.ts
git commit -m "test(p1-task11): docParser 单测覆盖 docx/empty/unsupported，增加 parseDocument 统一入口（如需）"
```

---

## Phase D: 平台层 — LLM Client（Task 12-14）

### Task 12: lib/platform/llm.ts — 接口定义

**Files:**
- Create: `lib/platform/llm.ts`（仅类型与 mock 实现，留 Moonshot 给下一 task）

- [ ] **Step 1: 写测试（针对 MockLLMClient）**

```typescript
// lib/platform/llm.test.ts
import { describe, it, expect } from "vitest";
import { MockLLMClient, isLLMResultJson } from "./llm";

describe("platform/llm — MockLLMClient", () => {
  it("按预设响应返回文本", async () => {
    const client = new MockLLMClient([
      { match: () => true, respond: () => ({ text: "ok" }) },
    ]);
    const r = await client.call({ system: "", user: "anything" });
    expect(r.text).toBe("ok");
    expect(r.cached).toBe(false);
  });

  it("按预设响应返回 JSON 当 schema 提供", async () => {
    const client = new MockLLMClient([
      {
        match: (opts) => opts.user.includes("extract"),
        respond: () => ({ text: '{"x":1}', json: { x: 1 } }),
      },
    ]);
    const r = await client.call<{ x: number }>({
      system: "extractor",
      user: "extract this",
      jsonSchema: { type: "object" },
    });
    expect(r.json).toEqual({ x: 1 });
    expect(isLLMResultJson(r)).toBe(true);
  });

  it("无匹配响应抛错", async () => {
    const client = new MockLLMClient([]);
    await expect(client.call({ system: "", user: "x" })).rejects.toThrow(/no mock match/i);
  });

  it("trace 字段透传到 result", async () => {
    const client = new MockLLMClient([
      { match: () => true, respond: () => ({ text: "ok" }) },
    ]);
    const r = await client.call({
      system: "",
      user: "x",
      traceContext: { stage: "extract", runId: "r1" },
    });
    expect(r.trace?.stage).toBe("extract");
    expect(r.trace?.runId).toBe("r1");
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
npm test -- lib/platform/llm.test.ts
```
Expected: FAIL with module not found。

- [ ] **Step 3: 实现 lib/platform/llm.ts（接口 + Mock；Moonshot 留下 task）**

```typescript
// lib/platform/llm.ts

export interface LLMTraceContext {
  stage: string;
  seq?: number;
  runId?: string;
}

export interface LLMCallOptions {
  system: string;
  user: string;
  jsonSchema?: object;
  maxTokens?: number;
  temperature?: number;
  timeout?: number;
  retries?: number;
  cacheKey?: string;
  traceContext?: LLMTraceContext;
}

export interface LLMCallResult<T = unknown> {
  text: string;
  json?: T;
  usage: { input: number; output: number };
  elapsed_ms: number;
  cached: boolean;
  trace?: LLMTraceContext;
}

export interface LLMClient {
  call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>>;
}

export function isLLMResultJson<T>(r: LLMCallResult<T>): r is LLMCallResult<T> & { json: T } {
  return r.json !== undefined;
}

// ===== Mock 实现 =====

export interface MockResponse {
  match: (opts: LLMCallOptions) => boolean;
  respond: (opts: LLMCallOptions) => { text: string; json?: unknown };
}

export class MockLLMClient implements LLMClient {
  private callCount = 0;

  constructor(private responses: MockResponse[]) {}

  async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
    this.callCount++;
    const matched = this.responses.find((r) => r.match(opts));
    if (!matched) {
      throw new Error(
        `MockLLMClient: no mock match for stage=${opts.traceContext?.stage} user=${opts.user.slice(0, 50)}`
      );
    }
    const { text, json } = matched.respond(opts);
    return {
      text,
      json: json as T | undefined,
      usage: { input: opts.user.length / 4, output: text.length / 4 }, // 粗估
      elapsed_ms: 0,
      cached: false,
      trace: opts.traceContext,
    };
  }

  getCallCount(): number {
    return this.callCount;
  }
}
```

- [ ] **Step 4: 跑测试，确认全过**

```bash
npm test -- lib/platform/llm.test.ts
```
Expected: 4/4 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/platform/llm.ts lib/platform/llm.test.ts
git commit -m "feat(p1-task12): platform/llm — LLMClient 接口 + MockLLMClient（Moonshot 实现下一 task）"
```

---

### Task 13: Moonshot 实现 + 重试 + 超时 + JSON schema

**Files:**
- Modify: `lib/platform/llm.ts`（追加 MoonshotLLMClient）
- Modify: `lib/platform/llm.test.ts`（追加 Moonshot 单测，mock fetch）

- [ ] **Step 1: 写测试（mock fetch）**

在 `lib/platform/llm.test.ts` 末尾追加：

```typescript
// ===== Moonshot 实现测试 =====
import { MoonshotLLMClient } from "./llm";

describe("platform/llm — MoonshotLLMClient", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("成功调用返回 text 与 token 用量", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: "hello world" } }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      }),
    });
    global.fetch = fetchMock as any;

    const client = new MoonshotLLMClient({
      apiKey: "sk-test",
      baseUrl: "https://api.moonshot.cn/v1",
      defaultModel: "moonshot-v1-8k",
    });
    const r = await client.call({ system: "sys", user: "hi" });
    expect(r.text).toBe("hello world");
    expect(r.usage).toEqual({ input: 10, output: 5 });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("jsonSchema 提供时自动 parse JSON", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: '{"a":1,"b":"x"}' } }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      }),
    }) as any;

    const client = new MoonshotLLMClient({
      apiKey: "sk-test",
      baseUrl: "https://api.moonshot.cn/v1",
      defaultModel: "moonshot-v1-8k",
    });
    const r = await client.call<{ a: number; b: string }>({
      system: "",
      user: "x",
      jsonSchema: { type: "object" },
    });
    expect(r.json).toEqual({ a: 1, b: "x" });
  });

  it("429 自动重试，第 3 次成功", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429, text: async () => "rate limit" })
      .mockResolvedValueOnce({ ok: false, status: 429, text: async () => "rate limit" })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: "ok" } }],
          usage: { prompt_tokens: 1, completion_tokens: 1 },
        }),
      });
    global.fetch = fetchMock as any;

    const client = new MoonshotLLMClient({
      apiKey: "sk-test",
      baseUrl: "https://api.moonshot.cn/v1",
      defaultModel: "moonshot-v1-8k",
    });
    const r = await client.call({ system: "", user: "x", retries: 2 });
    expect(r.text).toBe("ok");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("超过重试次数仍失败抛错", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "boom",
    }) as any;

    const client = new MoonshotLLMClient({
      apiKey: "sk-test",
      baseUrl: "https://api.moonshot.cn/v1",
      defaultModel: "moonshot-v1-8k",
    });
    await expect(client.call({ system: "", user: "x", retries: 1 })).rejects.toThrow(/500/);
  });

  it("400 不重试", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => "bad request",
    });
    global.fetch = fetchMock as any;

    const client = new MoonshotLLMClient({
      apiKey: "sk-test",
      baseUrl: "https://api.moonshot.cn/v1",
      defaultModel: "moonshot-v1-8k",
    });
    await expect(client.call({ system: "", user: "x", retries: 3 })).rejects.toThrow(/400/);
    expect(fetchMock).toHaveBeenCalledOnce(); // 不重试
  });
});
```

并在文件顶部 import 中加入 `vi`：
```typescript
import { describe, it, expect, vi, beforeEach } from "vitest";
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
npm test -- lib/platform/llm.test.ts
```
Expected: 5 个 Moonshot 测试 FAIL（MoonshotLLMClient 未导出）。

- [ ] **Step 3: 实现 MoonshotLLMClient（追加到 lib/platform/llm.ts 末尾）**

```typescript
// ===== Moonshot 实现 =====

export interface MoonshotConfig {
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
  defaultTemperature?: number;
  defaultTimeoutMs?: number;
}

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

/**
 * 不可重试错误的标识 class。
 * 4xx (除 408/429) 一定是请求本身有问题，重试无意义；catch 时识别后直接 re-throw。
 * 这个 class 是为了区分"我们自己 throw 的 HTTP 状态错误"与"fetch 网络层错误"。
 */
class NonRetryableHTTPError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NonRetryableHTTPError";
  }
}

export class MoonshotLLMClient implements LLMClient {
  constructor(private cfg: MoonshotConfig) {}

  async call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>> {
    const start = Date.now();
    const retries = opts.retries ?? 2;
    const timeoutMs = opts.timeout ?? this.cfg.defaultTimeoutMs ?? 30_000;

    let lastErr: Error | null = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), timeoutMs);
      try {
        const res = await fetch(`${this.cfg.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.cfg.apiKey}`,
          },
          body: JSON.stringify({
            model: this.cfg.defaultModel,
            messages: [
              { role: "system", content: opts.system },
              { role: "user", content: opts.user },
            ],
            temperature: opts.temperature ?? this.cfg.defaultTemperature ?? 0,
            max_tokens: opts.maxTokens,
            response_format: opts.jsonSchema ? { type: "json_object" } : undefined,
          }),
          signal: ac.signal,
        });
        clearTimeout(timer);

        if (!res.ok) {
          const body = await res.text();
          if (RETRYABLE_STATUS.has(res.status)) {
            // 可重试：记录 lastErr，让外层 for-loop 决定是否继续
            lastErr = new Error(`Moonshot ${res.status}: ${body}`);
            if (attempt < retries) {
              await new Promise((r) => setTimeout(r, 100 * 4 ** attempt));
              continue;
            }
            // 已达到 retries 上限，跳出循环 throw lastErr
            break;
          }
          // 不可重试（400/401/403 等）：抛 NonRetryableHTTPError 让 catch 识别后 re-throw
          throw new NonRetryableHTTPError(`Moonshot ${res.status}: ${body}`);
        }

        const data = (await res.json()) as {
          choices: Array<{ message: { content: string } }>;
          usage: { prompt_tokens: number; completion_tokens: number };
        };
        const text = data.choices[0]?.message?.content ?? "";
        let json: T | undefined;
        if (opts.jsonSchema) {
          try {
            json = JSON.parse(text) as T;
          } catch (e) {
            // JSON 解析失败 → non-retryable（重试也是同样输出）
            throw new NonRetryableHTTPError(
              `LLM returned non-JSON despite jsonSchema: ${text.slice(0, 200)}`
            );
          }
        }
        return {
          text,
          json,
          usage: { input: data.usage.prompt_tokens, output: data.usage.completion_tokens },
          elapsed_ms: Date.now() - start,
          cached: false,
          trace: opts.traceContext,
        };
      } catch (e) {
        clearTimeout(timer);
        // 不可重试错误：直接 re-throw 终止循环
        if (e instanceof NonRetryableHTTPError) {
          throw e;
        }
        const err = e as Error;
        if (err.name === "AbortError") {
          lastErr = new Error(`Moonshot timeout after ${timeoutMs}ms`);
        } else {
          lastErr = err;
        }
        // 网络错误（fetch 抛错 / abort）：重试
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 100 * 4 ** attempt));
          continue;
        }
        // 已达上限，跳出循环
        break;
      }
    }
    throw lastErr ?? new Error("Moonshot: unknown failure");
  }
}
```

> **关键设计**：用 `NonRetryableHTTPError` class 显式区分"我们自己 throw 的 HTTP 错误"与"fetch 抛的网络错误"。catch 块通过 `instanceof` 识别前者并立即 re-throw，避免误重试。可重试分支用 `break` 跳出循环统一在末尾 throw `lastErr`，避免 catch 块逻辑分散。

- [ ] **Step 4: 运行所有 LLM 测试**

```bash
npm test -- lib/platform/llm.test.ts
```
Expected: 4 + 5 = 9 个测试全 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/platform/llm.ts lib/platform/llm.test.ts
git commit -m "feat(p1-task13): MoonshotLLMClient — 重试（429/5xx 退避）/ 超时 / JSON schema 解析"
```

---

### Task 14: createLLMFromActiveConfig（从 DB 读 active 配置）

**Files:**
- Modify: `lib/platform/llm.ts`（追加 factory function）

- [ ] **Step 1: 写测试**

在 `lib/platform/llm.test.ts` 末尾追加：

```typescript
import { decryptApiKey, encryptApiKey } from "./llm";

describe("platform/llm — encryptApiKey / decryptApiKey", () => {
  it("encrypt then decrypt 还原原文", () => {
    const key = "a".repeat(44); // 32 字节 base64
    const enc = encryptApiKey("sk-secret-12345", key);
    const dec = decryptApiKey(enc, key);
    expect(dec).toBe("sk-secret-12345");
    expect(enc).not.toContain("sk-secret"); // 密文不含明文
  });

  it("不同 key 解密失败", () => {
    const key1 = "a".repeat(44);
    const key2 = "b".repeat(44);
    const enc = encryptApiKey("sk-x", key1);
    expect(() => decryptApiKey(enc, key2)).toThrow();
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm test -- lib/platform/llm.test.ts
```
Expected: 2 新测试 FAIL。

- [ ] **Step 3: 在 lib/platform/llm.ts 末尾追加加密 + factory**

```typescript
// ===== API Key AES 加密 =====
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

export function encryptApiKey(plaintext: string, base64Key: string): string {
  const key = Buffer.from(base64Key, "base64");
  if (key.length !== 32) throw new Error(`Encryption key must be 32 bytes (got ${key.length})`);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]).toString("base64");
}

export function decryptApiKey(encoded: string, base64Key: string): string {
  const key = Buffer.from(base64Key, "base64");
  if (key.length !== 32) throw new Error(`Encryption key must be 32 bytes`);
  const buf = Buffer.from(encoded, "base64");
  const iv = buf.subarray(0, 12);
  const authTag = buf.subarray(12, 28);
  const ciphertext = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString("utf8");
}

// ===== Factory：从 DB 读 active LLMConfig 构造 client =====

import { db } from "./db";
import { getConfig } from "./config";

export async function createLLMFromActiveConfig(): Promise<LLMClient> {
  const cfg = getConfig();
  const active = await db.lLMConfig.findFirst({ where: { is_active: true } });
  if (!active) {
    throw new Error("No active LLMConfig in DB. Run `npm run db:seed` first.");
  }
  const apiKey = decryptApiKey(active.api_key_encrypted, cfg.llmEncryption.key);
  if (active.provider === "moonshot") {
    return new MoonshotLLMClient({
      apiKey,
      baseUrl: active.base_url ?? cfg.moonshot.baseUrl,
      defaultModel: active.model,
      defaultTemperature: active.temperature,
      defaultTimeoutMs: active.timeout_ms,
    });
  }
  throw new Error(`Unsupported provider: ${active.provider} (P1 only Moonshot; P2+ extend)`);
}
```

- [ ] **Step 4: 跑测试，确认全过**

```bash
npm test -- lib/platform/llm.test.ts
```
Expected: 11/11 PASS（4 mock + 5 moonshot + 2 encrypt）。

- [ ] **Step 5: Commit**

```bash
git add lib/platform/llm.ts lib/platform/llm.test.ts
git commit -m "feat(p1-task14): API key AES-GCM 加解密 + createLLMFromActiveConfig 工厂方法"
```

---

## Phase E: 平台层 — configStore（Task 15-16）

### Task 15: lib/platform/configStore.ts — 接口与字典加载

**Files:**
- Create: `lib/platform/configStore.ts`
- Test: `lib/platform/configStore.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/platform/configStore.test.ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { db } from "./db";
import { configStore } from "./configStore";

describe("platform/configStore", () => {
  beforeEach(async () => {
    // 清空字典表
    await db.dictionary.deleteMany({});
    configStore._reset_FORTESTONLY();
  });

  afterEach(async () => {
    await db.dictionary.deleteMany({});
  });

  it("loadDict 返回 DB 中的字典内容", async () => {
    await db.dictionary.create({
      data: {
        detector_id: "D4_vague_word",
        name: "words",
        content: ["一些", "适当", "尽快"],
        version: 1,
        updated_by: "test",
      },
    });

    const dict = await configStore.loadDict("D4_vague_word", "words");
    expect(dict).toEqual(["一些", "适当", "尽快"]);
  });

  it("第二次 loadDict 命中缓存（不查 DB）", async () => {
    await db.dictionary.create({
      data: {
        detector_id: "D4_vague_word",
        name: "words",
        content: ["a"],
        version: 1,
        updated_by: "test",
      },
    });

    await configStore.loadDict("D4_vague_word", "words"); // miss → load
    // 改 DB 但不 invalidate
    await db.dictionary.update({
      where: { detector_id_name: { detector_id: "D4_vague_word", name: "words" } },
      data: { content: ["b"] },
    });

    const cached = await configStore.loadDict("D4_vague_word", "words");
    expect(cached).toEqual(["a"]); // 仍是缓存值
  });

  it("invalidate 后再读取得最新值", async () => {
    await db.dictionary.create({
      data: {
        detector_id: "D4_vague_word",
        name: "words",
        content: ["a"],
        version: 1,
        updated_by: "test",
      },
    });
    await configStore.loadDict("D4_vague_word", "words");

    await db.dictionary.update({
      where: { detector_id_name: { detector_id: "D4_vague_word", name: "words" } },
      data: { content: ["b"] },
    });
    configStore.invalidate("D4_vague_word", "words");

    const dict = await configStore.loadDict("D4_vague_word", "words");
    expect(dict).toEqual(["b"]);
  });

  it("invalidateAll 清掉所有缓存", async () => {
    await db.dictionary.create({
      data: {
        detector_id: "D2_term_drift",
        name: "synonym_pairs",
        content: [{ a: "x", b: "y", mode: "equivalent" }],
        version: 1,
        updated_by: "test",
      },
    });
    await configStore.loadDict("D2_term_drift", "synonym_pairs");

    await db.dictionary.update({
      where: { detector_id_name: { detector_id: "D2_term_drift", name: "synonym_pairs" } },
      data: { content: [{ a: "p", b: "q", mode: "equivalent" }] },
    });
    configStore.invalidateAll();

    const dict = await configStore.loadDict<Array<{ a: string; b: string; mode: string }>>(
      "D2_term_drift",
      "synonym_pairs"
    );
    expect(dict[0].a).toBe("p");
  });

  it("字典不存在抛错", async () => {
    await expect(configStore.loadDict("D4_vague_word", "nonexistent")).rejects.toThrow(/not found/i);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm run db:up                                 # 确保 Postgres 在跑
npm test -- lib/platform/configStore.test.ts
```
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现 configStore.ts**

```typescript
// lib/platform/configStore.ts
import { db } from "./db";

type CacheKey = string; // `${detectorId}::${name}`

interface CacheEntry {
  value: unknown;
  loadedAt: number;
}

const TTL_MS = 60_000;

class ConfigStore {
  private cache = new Map<CacheKey, CacheEntry>();

  private key(detectorId: string, name: string): CacheKey {
    return `${detectorId}::${name}`;
  }

  async loadDict<T = unknown>(detectorId: string, name: string): Promise<T> {
    const k = this.key(detectorId, name);
    const cached = this.cache.get(k);
    if (cached && Date.now() - cached.loadedAt < TTL_MS) {
      return cached.value as T;
    }
    const row = await db.dictionary.findUnique({
      where: { detector_id_name: { detector_id: detectorId, name } },
    });
    if (!row) {
      throw new Error(`Dictionary not found: ${detectorId}/${name}`);
    }
    const value = row.content as T;
    this.cache.set(k, { value, loadedAt: Date.now() });
    return value;
  }

  invalidate(detectorId: string, name: string): void {
    this.cache.delete(this.key(detectorId, name));
  }

  invalidateAll(): void {
    this.cache.clear();
  }

  /** test-only */
  _reset_FORTESTONLY(): void {
    this.cache.clear();
  }
}

export const configStore = new ConfigStore();
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/platform/configStore.test.ts
```
Expected: 5/5 PASS。

如失败请确认 schema 已 migrate 且 Postgres 可达。

- [ ] **Step 5: Commit**

```bash
git add lib/platform/configStore.ts lib/platform/configStore.test.ts
git commit -m "feat(p1-task15): platform/configStore — 字典加载 + 60s TTL 缓存 + invalidate"
```

---

### Task 16: prisma/seed.ts — admin + 默认字典 + 默认 LLM 配置

**Files:**
- Create: `prisma/seed.ts`

- [ ] **Step 1: 写 seed 脚本**

```typescript
// prisma/seed.ts
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { encryptApiKey } from "../lib/platform/llm";
import { loadConfig } from "../lib/platform/config";

const db = new PrismaClient();

async function seedAdmin() {
  const cfg = loadConfig();
  const existing = await db.user.findUnique({ where: { email: cfg.seedAdmin.email } });
  if (existing) {
    console.log(`✓ admin 已存在: ${cfg.seedAdmin.email}`);
    return;
  }
  const hash = await bcrypt.hash(cfg.seedAdmin.password, 10);
  await db.user.create({
    data: {
      email: cfg.seedAdmin.email,
      name: cfg.seedAdmin.name,
      role: Role.admin,
      password_hash: hash,
      is_active: true,
      daily_quota: 9999, // admin 不限
    },
  });
  console.log(`✓ 创建首个 admin: ${cfg.seedAdmin.email}（请首次登录后修改密码）`);
}

async function seedDictionaries() {
  const seedBy = "system-seed";

  const dicts: Array<{ detector_id: string; name: string; content: unknown }> = [
    // === D2 术语漂移 ===
    {
      detector_id: "D2_term_drift",
      name: "synonym_pairs",
      content: [
        { a: "用户", b: "人员", mode: "equivalent" },
        { a: "用户", b: "员工", mode: "equivalent" },
        { a: "用户", b: "客户", mode: "equivalent" },
        { a: "订单", b: "工单", mode: "equivalent" },
        { a: "订单", b: "单据", mode: "equivalent" },
        { a: "管理", b: "维护", mode: "equivalent" },
        { a: "状态", b: "状况", mode: "equivalent" },
        { a: "管理员", b: "管理者", mode: "ignore_drift" },
      ],
    },
    {
      detector_id: "D2_term_drift",
      name: "noise_blacklist",
      content: [
        "使用", "进行", "需要", "可以", "包括", "或者", "以及", "通过",
        "应该", "必须", "不能", "已经", "支持", "提供", "实现", "完成",
        "处理", "操作", "系统", "功能", "模块", "页面", "数据", "信息",
        "内容", "结果", "状态", "时间", "用户", "管理", "如果", "那么",
        "当前", "其他", "这个", "那个", "这些", "那些", "全部", "部分",
      ],
    },

    // === D4 模糊词 ===
    {
      detector_id: "D4_vague_word",
      name: "words",
      content: [
        "一些", "适当", "尽快", "相关", "若干", "合理", "一定数量",
        "根据情况", "不同情况", "视情况", "等等", "及其他", "优化",
        "完善", "加强", "改善", "适度", "灵活", "必要时", "大致",
        "部分", "通常", "一般", "默认情况下",
      ],
    },

    // === D5 边界处理 ===
    {
      detector_id: "D5_boundary_handling",
      name: "empty_data_keywords",
      content: ["为空", "空值", "无数据", "未填", "缺失", "默认值", "占位", "提示文案"],
    },
    {
      detector_id: "D5_boundary_handling",
      name: "failure_keywords",
      content: ["失败", "异常", "超时", "错误码", "重试", "回滚", "降级"],
    },
    {
      detector_id: "D5_boundary_handling",
      name: "concurrency_keywords",
      content: ["并发", "重复提交", "重复操作", "幂等", "锁", "排队"],
    },
    {
      detector_id: "D5_boundary_handling",
      name: "read_verbs",
      content: ["查询", "显示", "导出", "列表", "统计", "查看", "搜索", "筛选"],
    },
    {
      detector_id: "D5_boundary_handling",
      name: "write_verbs",
      content: ["保存", "提交", "删除", "调用", "上传", "新增", "修改", "更新", "发送"],
    },
    {
      detector_id: "D5_boundary_handling",
      name: "multiuser_indicators",
      content: ["多用户", "并发", "审批流", "协同"],
    },

    // === D6 设备型号 ===
    {
      detector_id: "D6_device_spec",
      name: "device_keywords",
      content: [
        "摄像头", "打印机", "秤", "电子秤", "读卡器", "PDA", "扫码枪",
        "扫描仪", "感应器", "传感器", "门禁", "闸机", "终端机", "POS",
        "显示屏", "广告机", "对讲机", "巡检仪", "标签机",
      ],
    },
    {
      detector_id: "D6_device_spec",
      name: "model_patterns",
      content: ["[A-Z]{2,}\\-?\\d{3,}", "v?\\d+\\.\\d+(\\.\\d+)?"],
    },

    // === D7 端一致性 ===
    {
      detector_id: "D7_platform_consistency",
      name: "keyword_to_platform",
      content: [
        { keyword: "后台", expected_platform: "web" },
        { keyword: "管理后台", expected_platform: "web" },
        { keyword: "PC 端", expected_platform: "web" },
        { keyword: "网页", expected_platform: "web" },
        { keyword: "App", expected_platform: "mobile" },
        { keyword: "手机", expected_platform: "mobile" },
        { keyword: "移动端", expected_platform: "mobile" },
        { keyword: "小程序", expected_platform: "mobile" },
        { keyword: "H5", expected_platform: "mobile" },
        { keyword: "管理端 App", expected_platform: "admin-app" },
        { keyword: "店长端", expected_platform: "admin-app" },
        { keyword: "网页点餐", expected_platform: "web-ordering" },
        { keyword: "设备", expected_platform: "device" },
        { keyword: "硬件", expected_platform: "device" },
      ],
    },

    // === D10 业务空话 ===
    {
      detector_id: "D10_empty_reason",
      name: "blacklist_phrases",
      content: [
        "客户要求", "客户需求", "业主需求", "领导要求", "老板要求",
        "提升体验", "提升效率", "优化体验", "改善体验",
        "方便用户", "方便管理", "完善功能", "加强管理",
        "行业惯例", "通用做法", "业内标准",
      ],
    },
    {
      detector_id: "D10_empty_reason",
      name: "thresholds",
      content: { min_reason_length: 8, min_residual_length: 5 },
    },
  ];

  for (const d of dicts) {
    await db.dictionary.upsert({
      where: { detector_id_name: { detector_id: d.detector_id, name: d.name } },
      create: { ...d, updated_by: seedBy },
      update: { content: d.content as any, updated_by: seedBy },
    });
  }
  console.log(`✓ seed ${dicts.length} 条字典`);
}

async function seedLLMConfig() {
  const cfg = loadConfig();
  const exists = await db.lLMConfig.findFirst({ where: { is_active: true } });
  if (exists) {
    console.log(`✓ LLMConfig 已存在 active 行: ${exists.name}`);
    return;
  }
  await db.lLMConfig.create({
    data: {
      name: "moonshot-default",
      provider: "moonshot",
      base_url: cfg.moonshot.baseUrl,
      api_key_encrypted: encryptApiKey(cfg.moonshot.apiKey, cfg.llmEncryption.key),
      model: cfg.moonshot.defaultModel,
      temperature: 0,
      timeout_ms: 30_000,
      retries: 2,
      is_active: true,
      updated_by: "system-seed",
    },
  });
  console.log(`✓ 创建默认 LLMConfig: moonshot-default`);
}

async function main() {
  console.log("Running prisma seed...");
  await seedAdmin();
  await seedDictionaries();
  await seedLLMConfig();
  console.log("✓ Seed 完成");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
```

- [ ] **Step 2: 跑 seed**

```bash
npm run db:seed
```
Expected: 输出
```
✓ 创建首个 admin: admin@example.com...
✓ seed 14 条字典
✓ 创建默认 LLMConfig: moonshot-default
```

- [ ] **Step 3: 用 prisma studio 验证数据**

```bash
npm run db:studio
```
打开浏览器，验证 `User`（1 条）/ `Dictionary`（14 条）/ `LLMConfig`（1 条 active）。

- [ ] **Step 4: 写一个简单的 e2e 校验（可选；这里跑 configStore 验证）**

```bash
npx tsx -e "
import('./lib/platform/configStore').then(async ({configStore}) => {
  const dict = await configStore.loadDict('D4_vague_word', 'words');
  console.log('D4 字典 loaded, 长度:', (dict as any[]).length);
  process.exit(0);
});
"
```
Expected: `D4 字典 loaded, 长度: 24`。

- [ ] **Step 5: Commit**

```bash
git add prisma/seed.ts
git commit -m "feat(p1-task16): prisma/seed.ts — admin / 14 条默认字典 / 默认 LLMConfig"
```

---

## Phase F: 业务层类型（Task 17-18）

### Task 17: lib/domain/types.ts

**Files:**
- Create: `lib/domain/types.ts`

- [ ] **Step 1: 实现（无单测，纯类型）**

```typescript
// lib/domain/types.ts

export type Platform = "web" | "mobile" | "admin-app" | "device" | "web-ordering";

export type Severity = "high" | "mid" | "low";

export type DetectorId =
  | "D1_numeric_consistency"
  | "D2_term_drift"
  | "D3_closed_loop"
  | "D4_vague_word"
  | "D5_boundary_handling"
  | "D6_device_spec"
  | "D7_platform_consistency"
  | "D10_empty_reason";

export type IssueScope = "single" | "cross";

export interface Requirement {
  seq: number;
  name: string;
  platforms: Platform[];
  description: string;
  reason: string;
}

export interface ExtractedDoc {
  project_name: string;
  delivery_date?: string;
  client_contact?: { name: string; contact_info: string };
  requirements: Requirement[];
}

export interface Issue {
  id: string;
  detector: DetectorId;
  severity: Severity;
  scope: IssueScope;
  affected_seqs: number[];
  evidence: string;
  message: string;
  suggestion?: string;
  status?: "open" | "accepted" | "ignored" | "fixed"; // v2 用
}

export interface RequirementGroup {
  seq: number;
  name: string;
  issues: Issue[];
  severity_counts: { high: number; mid: number; low: number };
}

export interface DetectionReport {
  project_name: string;
  delivery_date?: string;
  client_contact?: { name: string; contact_info: string };
  global_warnings: Issue[];
  requirement_groups: RequirementGroup[];
  meta: {
    total_issues: number;
    severity_counts: { high: number; mid: number; low: number };
    elapsed_ms: number;
    llm_calls: number;
    detector_versions: Partial<Record<DetectorId, string>>;
  };
  publishing_status?: {
    target_system?: "yunxiao";
    pushed_at?: string;
    work_items?: string[];
  };
}
```

- [ ] **Step 2: 验证 tsc**

```bash
npx tsc --noEmit
```
Expected: 仅 baseline error。

- [ ] **Step 3: Commit**

```bash
git add lib/domain/types.ts
git commit -m "feat(p1-task17): domain/types — Platform/Requirement/Issue/DetectionReport 等业务类型"
```

---

### Task 18: lib/domain/detectors/types.ts — per-detector dict 类型

**Files:**
- Create: `lib/domain/detectors/types.ts`

- [ ] **Step 1: 实现**

```typescript
// lib/domain/detectors/types.ts
import type { Platform } from "../types";

// D2 术语漂移
export interface D2TermDriftDict {
  synonym_pairs: Array<{ a: string; b: string; mode: "equivalent" | "ignore_drift" }>;
  noise_blacklist: string[];
}

// D4 模糊词
export interface D4VagueWordDict {
  words: string[];
}

// D5 边界处理
export interface D5BoundaryDict {
  empty_data_keywords: string[];
  failure_keywords: string[];
  concurrency_keywords: string[];
  read_verbs: string[];
  write_verbs: string[];
  multiuser_indicators: string[];
}

// D6 设备型号
export interface D6DeviceDict {
  device_keywords: string[];
  model_patterns: string[]; // 正则字符串数组
}

// D7 端一致性
export interface D7PlatformDict {
  keyword_to_platform: Array<{ keyword: string; expected_platform: Platform }>;
}

// D10 业务背景空话
export interface D10EmptyReasonDict {
  blacklist_phrases: string[];
  thresholds: { min_reason_length: number; min_residual_length: number };
}

// D1 不在此列：其字典是算法内在结构（单位别名、量纲分组），代码常量单源真实数据
// D3 不在此列：LLM detector，prompt 是代码常量
```

- [ ] **Step 2: 验证 tsc**

```bash
npx tsc --noEmit
```
Expected: 仅 baseline error。

- [ ] **Step 3: Commit**

```bash
git add lib/domain/detectors/types.ts
git commit -m "feat(p1-task18): domain/detectors/types — 6 个 per-detector dict 类型（D2/D4/D5/D6/D7/D10）"
```

---

## Phase G: 业务层 — extractor（Task 19）

### Task 19: lib/domain/extractor.ts

**Files:**
- Create: `lib/domain/extractor.ts`
- Test: `lib/domain/extractor.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/domain/extractor.test.ts
import { describe, it, expect } from "vitest";
import { extractDocument, EXTRACTOR_SYSTEM_PROMPT } from "./extractor";
import { MockLLMClient } from "@/lib/platform/llm";

describe("domain/extractor", () => {
  it("调用 LLM 一次，返回结构化 ExtractedDoc", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.system === EXTRACTOR_SYSTEM_PROMPT,
        respond: () => ({
          text: JSON.stringify({
            project_name: "智慧食堂",
            delivery_date: "2026-12-31",
            requirements: [
              {
                seq: 1,
                name: "用户登录",
                platforms: ["web"],
                description: "管理员通过后台登录",
                reason: "权限管控",
              },
            ],
          }),
          json: {
            project_name: "智慧食堂",
            delivery_date: "2026-12-31",
            requirements: [
              {
                seq: 1,
                name: "用户登录",
                platforms: ["web"],
                description: "管理员通过后台登录",
                reason: "权限管控",
              },
            ],
          },
        }),
      },
    ]);

    const result = await extractDocument("原始文本", llm);
    expect(result.project_name).toBe("智慧食堂");
    expect(result.requirements).toHaveLength(1);
    expect(result.requirements[0].name).toBe("用户登录");
    expect(llm.getCallCount()).toBe(1);
  });

  it("LLM 返回非法 platforms 时归一化或剔除", async () => {
    const llm = new MockLLMClient([
      {
        match: () => true,
        respond: () => ({
          text: "{}",
          json: {
            project_name: "X",
            requirements: [
              {
                seq: 1,
                name: "test",
                platforms: ["web", "invalid", "mobile"],
                description: "x",
                reason: "x",
              },
            ],
          },
        }),
      },
    ]);
    const result = await extractDocument("x", llm);
    expect(result.requirements[0].platforms).toEqual(["web", "mobile"]); // invalid 被剔除
  });

  it("LLM 返回空 requirements 时抛错", async () => {
    const llm = new MockLLMClient([
      {
        match: () => true,
        respond: () => ({
          text: "{}",
          json: { project_name: "X", requirements: [] },
        }),
      },
    ]);
    await expect(extractDocument("x", llm)).rejects.toThrow(/no requirements/i);
  });

  it("LLM 调用失败时向上抛错", async () => {
    const llm = new MockLLMClient([]); // 无任何响应 → 抛错
    await expect(extractDocument("x", llm)).rejects.toThrow();
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm test -- lib/domain/extractor.test.ts
```
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现 extractor.ts**

```typescript
// lib/domain/extractor.ts
import type { LLMClient } from "@/lib/platform/llm";
import type { ExtractedDoc, Platform, Requirement } from "./types";

export const EXTRACTOR_SYSTEM_PROMPT = `你是结构化抽取助手。读入售前需求确认单原文，输出严格 JSON。

只抽取以下字段：
- project_name: string
- delivery_date?: string (yyyy-mm-dd 或自由文本)
- client_contact?: { name: string, contact_info: string }
- requirements: array of {
    seq: number,             // 需求序号 1..N
    name: string,             // 需求名（标题）
    platforms: array,         // 取值：web | mobile | admin-app | device | web-ordering
    description: string,      // 需求描述正文
    reason: string            // 新增原因（背景）
  }

平台规范化：
- "☑web" / "后台管理" / "PC 端" / "网页" → "web"
- "☑移动端" / "小程序" / "H5" / "App" → "mobile"
- "☑管理端 App" → "admin-app"
- "☑设备" → "device"
- "☑网页点餐" → "web-ordering"

严禁输出其他字段（steps / trigger / report / biz_manager / engineer / software_versions / deploy_env / hardware / history）。
严禁省略需求条目；如原文有 9 条需求，requirements 数组必须有 9 项。
`;

const VALID_PLATFORMS = new Set<Platform>(["web", "mobile", "admin-app", "device", "web-ordering"]);

export async function extractDocument(rawText: string, llm: LLMClient): Promise<ExtractedDoc> {
  const result = await llm.call<unknown>({
    system: EXTRACTOR_SYSTEM_PROMPT,
    user: rawText,
    jsonSchema: { type: "object" },
    temperature: 0,
    traceContext: { stage: "extract" },
  });

  if (!result.json || typeof result.json !== "object") {
    throw new Error("Extractor: LLM did not return JSON");
  }
  const raw = result.json as Record<string, unknown>;
  if (!Array.isArray(raw.requirements) || raw.requirements.length === 0) {
    throw new Error(`Extractor: no requirements found (got ${(raw.requirements as unknown[])?.length ?? "undefined"})`);
  }

  const requirements: Requirement[] = (raw.requirements as Array<Record<string, unknown>>).map((r, idx) => ({
    seq: typeof r.seq === "number" ? r.seq : idx + 1,
    name: String(r.name ?? ""),
    platforms: Array.isArray(r.platforms)
      ? (r.platforms as unknown[]).filter((p): p is Platform => typeof p === "string" && VALID_PLATFORMS.has(p as Platform))
      : [],
    description: String(r.description ?? ""),
    reason: String(r.reason ?? ""),
  }));

  return {
    project_name: String(raw.project_name ?? "未识别项目"),
    delivery_date: raw.delivery_date ? String(raw.delivery_date) : undefined,
    client_contact: raw.client_contact && typeof raw.client_contact === "object"
      ? {
          name: String((raw.client_contact as Record<string, unknown>).name ?? ""),
          contact_info: String((raw.client_contact as Record<string, unknown>).contact_info ?? ""),
        }
      : undefined,
    requirements,
  };
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/extractor.test.ts
```
Expected: 4/4 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/extractor.ts lib/domain/extractor.test.ts
git commit -m "feat(p1-task19): domain/extractor — LLM 调用 ① 编排 + platforms 归一化"
```

---

## Phase H: 4 个简单 detector（Task 20-23）

### Task 20: D1 数值/量纲一致性 detector

**Files:**
- Create: `lib/domain/detectors/d1_numericConsistency.ts`
- Test: `lib/domain/detectors/d1_numericConsistency.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/domain/detectors/d1_numericConsistency.test.ts
import { describe, it, expect } from "vitest";
import { detectD1NumericConsistency } from "./d1_numericConsistency";
import type { Requirement } from "../types";

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1,
  name: "",
  platforms: ["web"],
  description: "",
  reason: "",
  ...over,
});

describe("D1 数值/量纲一致性", () => {
  it("name 200 人 vs description 200 条 → 报高", () => {
    const req = baseReq({
      name: "支持 200 人同时在线",
      description: "系统支持 200 条订单并行处理",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(1);
    expect(issues[0].severity).toBe("high");
    expect(issues[0].detector).toBe("D1_numeric_consistency");
    expect(issues[0].evidence).toContain("200");
  });

  it("name 与 description 同量纲（200 人 vs 200 名用户）→ 不报", () => {
    const req = baseReq({
      name: "支持 200 人在线",
      description: "200 名用户可登录",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(0);
  });

  it("name 30 天 vs description 1 个月 → 报高（同量纲不同数字）", () => {
    const req = baseReq({
      name: "保留 30 天数据",
      description: "存储 1 个月数据",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });

  it("reason 的数字与 name 不一致 → 报高", () => {
    const req = baseReq({
      name: "支持 200 人在线",
      description: "支持 200 人",
      reason: "为支持千人并发场景",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues.length).toBeGreaterThanOrEqual(1);
  });

  it("中文数字归一化（两百人 → 200 人）", () => {
    const req = baseReq({
      name: "支持两百人在线",
      description: "200 条订单处理",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(1);
  });

  it("全角数字归一化（２００人 → 200 人）", () => {
    const req = baseReq({
      name: "支持２００人",
      description: "200 条订单",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(1);
  });

  it("无任何数字 → 不报", () => {
    const req = baseReq({
      name: "用户登录",
      description: "管理员可登录后台",
      reason: "权限管控",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(0);
  });

  it("仅一个字段有数字 → 不报（D3 处理）", () => {
    const req = baseReq({
      name: "支持 200 人",
      description: "用户可登录",
      reason: "权限管控",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(0);
  });

  it("国电南瑞经典 case：200 个人 vs 200 条", () => {
    const req = baseReq({
      seq: 4,
      name: "支持 200 个人同时在线",
      description: "挂单数量增加到 200 条",
    });
    const issues = detectD1NumericConsistency(req);
    expect(issues).toHaveLength(1);
    expect(issues[0].affected_seqs).toEqual([4]);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm test -- lib/domain/detectors/d1_numericConsistency.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 实现 d1_numericConsistency.ts**

```typescript
// lib/domain/detectors/d1_numericConsistency.ts
import type { Issue, Requirement } from "../types";

// 量纲组（D1 字典是算法内在结构，代码常量单源——见 spec §4.2.1 例外条款）
const DIMENSION_GROUPS: Record<string, string> = {
  // 量（人/物计数）
  人: "量", 个人: "量", 位: "量", 名: "量", 员: "量",
  // 件（事务/订单）
  条: "件", 项: "件", 单: "件", 笔: "件",
  // 容器（设备）
  台: "容器", 套: "容器", 部: "容器",
  // 时间
  秒: "时间", 分钟: "时间", 小时: "时间", 天: "时间", 周: "时间", 月: "时间", 年: "时间",
  // 货币
  元: "货币", 万: "货币", 万元: "货币",
  // 百分比
  "%": "百分比", 百分点: "百分比",
  // 单位本身（无量纲组归一）
  GB: "存储", MB: "存储", KB: "存储",
};

const TIME_UNIT_TO_DAYS: Record<string, number> = {
  秒: 1 / 86400, 分钟: 1 / 1440, 小时: 1 / 24,
  天: 1, 周: 7, 月: 30, 年: 365,
};

const UNIT_PATTERN = /(\d+(?:[.,]\d+)*)\s*(个人|人员|人|条|个|位|名|员|台|套|部|项|次|笔|单|元|万元|万|分钟|秒|小时|天|周|月|年|%|百分点|GB|MB|KB)/g;

const FULL_TO_HALF = /[０-９]/g;
const CHINESE_NUM_RE = /(?:[一二两三四五六七八九十百千万亿]+)/g;

const CHINESE_DIGIT: Record<string, number> = {
  一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};

function chineseNumToInt(s: string): number | null {
  // 支持："二百" "三千" "两百人" "千" "万"
  if (/^[一二两三四五六七八九]$/.test(s)) return CHINESE_DIGIT[s];
  let n = 0;
  let cur = 0;
  for (const ch of s) {
    if (CHINESE_DIGIT[ch] !== undefined) {
      cur = CHINESE_DIGIT[ch];
    } else if (ch === "十") {
      n += (cur || 1) * 10; cur = 0;
    } else if (ch === "百") {
      n += (cur || 1) * 100; cur = 0;
    } else if (ch === "千") {
      n += (cur || 1) * 1000; cur = 0;
    } else if (ch === "万") {
      n = (n + cur) * 10000; cur = 0;
    } else if (ch === "亿") {
      n = (n + cur) * 100000000; cur = 0;
    } else {
      return null;
    }
  }
  return n + cur;
}

function normalizeText(s: string): string {
  return s.replace(FULL_TO_HALF, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
          .replace(CHINESE_NUM_RE, (m) => {
            const v = chineseNumToInt(m);
            return v !== null ? String(v) : m;
          });
}

interface NumberPair {
  value: number;
  unit: string;          // 归一后的单位（如 "人"）
  dimensionGroup: string; // "量" / "件" / "时间" 等
  raw: string;           // 原始片段
}

function unitAlias(u: string): string {
  if (u === "人员" || u === "个人") return "人";
  if (u === "万元") return "万";
  return u;
}

function extractPairs(text: string): NumberPair[] {
  const norm = normalizeText(text);
  const pairs: NumberPair[] = [];
  for (const m of norm.matchAll(UNIT_PATTERN)) {
    const value = parseFloat(m[1].replace(",", ""));
    const u = unitAlias(m[2]);
    pairs.push({
      value,
      unit: u,
      dimensionGroup: DIMENSION_GROUPS[u] ?? `_${u}_`,
      raw: m[0],
    });
  }
  return pairs;
}

function compareTimeValues(a: NumberPair, b: NumberPair): "same" | "diff" {
  const da = a.value * (TIME_UNIT_TO_DAYS[a.unit] ?? 0);
  const db = b.value * (TIME_UNIT_TO_DAYS[b.unit] ?? 0);
  return Math.abs(da - db) < 0.01 ? "same" : "diff";
}

function evidenceSnippet(text: string, sub: string): string {
  const idx = text.indexOf(sub);
  if (idx < 0) return sub;
  const start = Math.max(0, idx - 20);
  const end = Math.min(text.length, idx + sub.length + 20);
  return (start > 0 ? "..." : "") + text.slice(start, end) + (end < text.length ? "..." : "");
}

export function detectD1NumericConsistency(req: Requirement): Issue[] {
  const fields: Array<{ key: "name" | "description" | "reason"; text: string; pairs: NumberPair[] }> = [
    { key: "name",        text: req.name,        pairs: extractPairs(req.name) },
    { key: "description", text: req.description, pairs: extractPairs(req.description) },
    { key: "reason",      text: req.reason,      pairs: extractPairs(req.reason) },
  ];

  const fieldsWithPairs = fields.filter((f) => f.pairs.length > 0);
  if (fieldsWithPairs.length < 2) return []; // 至少 2 个字段有数字才能比对

  const issues: Issue[] = [];
  let slotCounter = 0;

  for (let i = 0; i < fieldsWithPairs.length; i++) {
    for (let j = i + 1; j < fieldsWithPairs.length; j++) {
      const A = fieldsWithPairs[i];
      const B = fieldsWithPairs[j];
      for (const pa of A.pairs) {
        for (const pb of B.pairs) {
          // 同 value + 不同量纲组 → 报
          if (pa.value === pb.value && pa.dimensionGroup !== pb.dimensionGroup) {
            issues.push(makeIssue(req, ++slotCounter, A, B, pa, pb,
              `${A.key} 与 ${B.key} 同数值不同量纲：${pa.raw} 量纲=${pa.dimensionGroup}，${pb.raw} 量纲=${pb.dimensionGroup}`));
          }
          // 同量纲（时间组特殊处理）+ 不同实际值 → 报
          else if (pa.dimensionGroup === pb.dimensionGroup && pa.dimensionGroup === "时间") {
            if (compareTimeValues(pa, pb) === "diff") {
              issues.push(makeIssue(req, ++slotCounter, A, B, pa, pb,
                `${A.key} 与 ${B.key} 时间不一致：${pa.raw} vs ${pb.raw}`));
            }
          }
          else if (pa.dimensionGroup === pb.dimensionGroup &&
                   pa.unit === pb.unit && pa.value !== pb.value) {
            issues.push(makeIssue(req, ++slotCounter, A, B, pa, pb,
              `${A.key} 与 ${B.key} 同单位不同数值：${pa.raw} vs ${pb.raw}`));
          }
        }
      }
    }
  }

  return issues;
}

function makeIssue(
  req: Requirement,
  slot: number,
  A: { key: string; text: string },
  B: { key: string; text: string },
  pa: NumberPair,
  pb: NumberPair,
  message: string
): Issue {
  return {
    id: `D1_numeric_consistency_${req.seq}_${slot}`,
    detector: "D1_numeric_consistency",
    severity: "high",
    scope: "single",
    affected_seqs: [req.seq],
    evidence: `${A.key}: "${evidenceSnippet(A.text, pa.raw)}" / ${B.key}: "${evidenceSnippet(B.text, pb.raw)}"`,
    message,
  };
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/detectors/d1_numericConsistency.test.ts
```
Expected: 9/9 PASS。

如有失败，针对失败的测试用例调整算法（不要修改测试）。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/d1_numericConsistency.ts lib/domain/detectors/d1_numericConsistency.test.ts
git commit -m "feat(p1-task20): D1 detector — 数值/量纲一致性 + 中文/全角数字归一 + 时间换算"
```

---

### Task 21: D4 模糊词 detector

**Files:**
- Create: `lib/domain/detectors/d4_vagueWord.ts`
- Test: `lib/domain/detectors/d4_vagueWord.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/domain/detectors/d4_vagueWord.test.ts
import { describe, it, expect } from "vitest";
import { detectD4VagueWord } from "./d4_vagueWord";
import type { Requirement } from "../types";
import type { D4VagueWordDict } from "./types";

const dict: D4VagueWordDict = {
  words: ["一些", "适当", "尽快", "相关", "若干", "合理", "优化", "完善"],
};

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("D4 模糊词", () => {
  it("description 含'适当' → 报低", () => {
    const req = baseReq({ description: "系统应适当优化响应速度" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues.length).toBeGreaterThanOrEqual(1);
    expect(issues[0].severity).toBe("low");
    expect(issues[0].detector).toBe("D4_vague_word");
  });

  it("name + description + reason 各含一处 → 报 3 条", () => {
    const req = baseReq({
      name: "适当优化",
      description: "尽快完成相关功能",
      reason: "提升体验",
    });
    const issues = detectD4VagueWord(req, dict);
    // "适当" + "尽快" + "相关" = 3
    expect(issues).toHaveLength(3);
  });

  it("白名单：'适当延长 30 秒' → 不报", () => {
    const req = baseReq({ description: "适当延长 30 秒后重试" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("白名单：'尽快' 后无数字 → 报", () => {
    const req = baseReq({ description: "尽快响应用户" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues).toHaveLength(1);
  });

  it("无模糊词 → 不报", () => {
    const req = baseReq({ description: "管理员在 30 秒内审批订单" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("同一字段命中两次同一词 → 报两条（不去重）", () => {
    const req = baseReq({ description: "适当处理，适当响应" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues).toHaveLength(2);
  });

  it("跨需求边界：affected_seqs 仅含本需求", () => {
    const req = baseReq({ seq: 5, description: "适当处理" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues[0].affected_seqs).toEqual([5]);
    expect(issues[0].scope).toBe("single");
  });

  it("evidence 截前后 10 字", () => {
    const req = baseReq({ description: "前面文字AAA适当后面文字BBB" });
    const issues = detectD4VagueWord(req, dict);
    expect(issues[0].evidence).toContain("适当");
    expect(issues[0].evidence.length).toBeLessThanOrEqual(50);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm test -- lib/domain/detectors/d4_vagueWord.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 实现 d4_vagueWord.ts**

```typescript
// lib/domain/detectors/d4_vagueWord.ts
import type { Issue, Requirement } from "../types";
import type { D4VagueWordDict } from "./types";

const NUMBER_AFTER_WINDOW = 5;
const NUMBER_RE = /\d+/;

function evidenceSnippet(text: string, idx: number, len: number): string {
  const start = Math.max(0, idx - 10);
  const end = Math.min(text.length, idx + len + 10);
  return (start > 0 ? "..." : "") + text.slice(start, end) + (end < text.length ? "..." : "");
}

export function detectD4VagueWord(req: Requirement, dict: D4VagueWordDict): Issue[] {
  const issues: Issue[] = [];
  const fields: Array<{ key: string; text: string }> = [
    { key: "name", text: req.name },
    { key: "description", text: req.description },
    { key: "reason", text: req.reason },
  ];

  let slot = 0;
  for (const f of fields) {
    for (const word of dict.words) {
      let from = 0;
      while (true) {
        const idx = f.text.indexOf(word, from);
        if (idx < 0) break;
        // 白名单：模糊词后 NUMBER_AFTER_WINDOW 字内有数字
        const tail = f.text.slice(idx + word.length, idx + word.length + NUMBER_AFTER_WINDOW);
        if (!NUMBER_RE.test(tail)) {
          issues.push({
            id: `D4_vague_word_${req.seq}_${++slot}`,
            detector: "D4_vague_word",
            severity: "low",
            scope: "single",
            affected_seqs: [req.seq],
            evidence: `${f.key}: "${evidenceSnippet(f.text, idx, word.length)}"`,
            message: `使用了模糊词「${word}」`,
          });
        }
        from = idx + word.length;
      }
    }
  }
  return issues;
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/detectors/d4_vagueWord.test.ts
```
Expected: 8/8 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/d4_vagueWord.ts lib/domain/detectors/d4_vagueWord.test.ts
git commit -m "feat(p1-task21): D4 detector — 模糊词扫描 + 数字白名单兜底"
```

---

### Task 22: D6 设备型号 detector

**Files:**
- Create: `lib/domain/detectors/d6_device.ts`
- Test: `lib/domain/detectors/d6_device.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/domain/detectors/d6_device.test.ts
import { describe, it, expect } from "vitest";
import { detectD6Device } from "./d6_device";
import type { Requirement } from "../types";
import type { D6DeviceDict } from "./types";

const dict: D6DeviceDict = {
  device_keywords: ["摄像头", "电子秤", "扫码枪", "PDA"],
  model_patterns: ["[A-Z]{2,}\\-?\\d{3,}", "v?\\d+\\.\\d+(\\.\\d+)?"],
};

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("D6 设备型号", () => {
  it("platforms 含 device 但无型号 → 报中", () => {
    const req = baseReq({ platforms: ["device"], description: "对接设备扫码" });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(1);
    expect(issues[0].severity).toBe("mid");
  });

  it("description 含设备词但无型号 → 报", () => {
    const req = baseReq({ description: "通过摄像头识别人脸" });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(1);
  });

  it("有型号（HK-IPC2000）→ 不报", () => {
    const req = baseReq({ description: "通过摄像头 HK-IPC2000 识别人脸" });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("有固件版本（v1.2.3）→ 不报", () => {
    const req = baseReq({
      platforms: ["device"],
      description: "电子秤固件 v1.2.3",
    });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("不涉及设备 → 不报", () => {
    const req = baseReq({ platforms: ["web"], description: "管理员登录后台" });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("affected_seqs 含本需求", () => {
    const req = baseReq({
      seq: 11,
      platforms: ["device"],
      description: "扫码枪",
    });
    const issues = detectD6Device(req, dict);
    expect(issues[0].affected_seqs).toEqual([11]);
  });

  it("国电南瑞经典 case：视频监控但无型号", () => {
    const req = baseReq({
      seq: 11,
      platforms: ["device"],
      description: "通过摄像头实现视频监控",
      reason: "客户要求",
    });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(1);
  });

  it("PDA 关键词触发但无型号 → 报", () => {
    const req = baseReq({ description: "员工通过 PDA 扫码出库" });
    const issues = detectD6Device(req, dict);
    expect(issues).toHaveLength(1);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm test -- lib/domain/detectors/d6_device.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 实现 d6_device.ts**

```typescript
// lib/domain/detectors/d6_device.ts
import type { Issue, Requirement } from "../types";
import type { D6DeviceDict } from "./types";

export function detectD6Device(req: Requirement, dict: D6DeviceDict): Issue[] {
  const fullText = `${req.name} ${req.description} ${req.reason}`;

  const platformIncludesDevice = req.platforms.includes("device");
  const matchedKeyword = dict.device_keywords.find((k) => fullText.includes(k));

  const involves = platformIncludesDevice || !!matchedKeyword;
  if (!involves) return [];

  const hasModel = dict.model_patterns.some((p) => {
    try {
      return new RegExp(p).test(fullText);
    } catch {
      return false;
    }
  });
  if (hasModel) return [];

  return [{
    id: `D6_device_spec_${req.seq}_1`,
    detector: "D6_device_spec",
    severity: "mid",
    scope: "single",
    affected_seqs: [req.seq],
    evidence: matchedKeyword
      ? `description: "...${fullText.slice(Math.max(0, fullText.indexOf(matchedKeyword) - 10), fullText.indexOf(matchedKeyword) + matchedKeyword.length + 20)}..."`
      : `platforms 含 device`,
    message: `涉及设备${matchedKeyword ? `（${matchedKeyword}）` : ""}但未标注型号或固件版本`,
  }];
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/detectors/d6_device.test.ts
```
Expected: 8/8 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/d6_device.ts lib/domain/detectors/d6_device.test.ts
git commit -m "feat(p1-task22): D6 detector — 设备/固件型号缺失检测"
```

---

### Task 23: D10 业务背景空话 detector

**Files:**
- Create: `lib/domain/detectors/d10_emptyReason.ts`
- Test: `lib/domain/detectors/d10_emptyReason.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/domain/detectors/d10_emptyReason.test.ts
import { describe, it, expect } from "vitest";
import { detectD10EmptyReason } from "./d10_emptyReason";
import type { Requirement } from "../types";
import type { D10EmptyReasonDict } from "./types";

const dict: D10EmptyReasonDict = {
  blacklist_phrases: ["客户要求", "提升体验", "领导要求", "方便用户"],
  thresholds: { min_reason_length: 8, min_residual_length: 5 },
};

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("D10 业务背景空话", () => {
  it("reason 长度 < 8 → 报低", () => {
    const req = baseReq({ reason: "短" });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(1);
    expect(issues[0].severity).toBe("low");
  });

  it("reason 全文等于黑名单短语 → 报", () => {
    const req = baseReq({ reason: "客户要求" });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(1);
  });

  it("reason 含黑名单且去掉后剩余 < 5 → 报", () => {
    const req = baseReq({ reason: "客户要求啊" }); // 黑名单 4 字 + "啊" = 剩余 1 字
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(1);
  });

  it("reason 含黑名单但有其他实质信息 → 不报", () => {
    const req = baseReq({
      reason: "客户要求增加批量导出功能以便每月对账时核查 200+ 订单",
    });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("reason 无空话且长度 ≥ 8 → 不报", () => {
    const req = baseReq({
      reason: "为减少财务核账时的人工对账时间",
    });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(0);
  });

  it("国电南瑞经典 case：reason='客户要求' → 报", () => {
    const req = baseReq({
      seq: 11,
      reason: "客户要求",
    });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(1);
    expect(issues[0].affected_seqs).toEqual([11]);
  });

  it("evidence 含 reason 全文", () => {
    const req = baseReq({ reason: "客户要求" });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues[0].evidence).toContain("客户要求");
  });

  it("空 reason → 报（长度 0 < 8）", () => {
    const req = baseReq({ reason: "" });
    const issues = detectD10EmptyReason(req, dict);
    expect(issues).toHaveLength(1);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm test -- lib/domain/detectors/d10_emptyReason.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 实现 d10_emptyReason.ts**

```typescript
// lib/domain/detectors/d10_emptyReason.ts
import type { Issue, Requirement } from "../types";
import type { D10EmptyReasonDict } from "./types";

const PUNCT_RE = /[，。！？、；：""''（）【】《》,.\!?:;\s]+/g;

export function detectD10EmptyReason(req: Requirement, dict: D10EmptyReasonDict): Issue[] {
  const reason = req.reason.trim();

  // 规则 1：长度不足
  if (reason.length < dict.thresholds.min_reason_length) {
    return [{
      id: `D10_empty_reason_${req.seq}_1`,
      detector: "D10_empty_reason",
      severity: "low",
      scope: "single",
      affected_seqs: [req.seq],
      evidence: `reason: "${reason}"`,
      message: `业务背景过短（< ${dict.thresholds.min_reason_length} 字），缺少实质说明`,
    }];
  }

  // 规则 2：全文等于黑名单短语
  const reasonNoPunct = reason.replace(PUNCT_RE, "");
  if (dict.blacklist_phrases.includes(reasonNoPunct)) {
    return [{
      id: `D10_empty_reason_${req.seq}_2`,
      detector: "D10_empty_reason",
      severity: "low",
      scope: "single",
      affected_seqs: [req.seq],
      evidence: `reason: "${reason}"`,
      message: `业务背景为空话（${reasonNoPunct}），缺少具体业务诉求`,
    }];
  }

  // 规则 3：含黑名单 + 去掉后剩余 < 阈值
  for (const phrase of dict.blacklist_phrases) {
    if (reasonNoPunct.includes(phrase)) {
      const residual = reasonNoPunct.replace(phrase, "");
      if (residual.length < dict.thresholds.min_residual_length) {
        return [{
          id: `D10_empty_reason_${req.seq}_3`,
          detector: "D10_empty_reason",
          severity: "low",
          scope: "single",
          affected_seqs: [req.seq],
          evidence: `reason: "${reason}"`,
          message: `业务背景含空话「${phrase}」且无其他实质信息`,
        }];
      }
    }
  }

  return [];
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/detectors/d10_emptyReason.test.ts
```
Expected: 8/8 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/d10_emptyReason.ts lib/domain/detectors/d10_emptyReason.test.ts
git commit -m "feat(p1-task23): D10 detector — 业务背景空话三规则（长度/全文等于/含且无残余）"
```

---

## Phase I: 编排器与聚合器（Task 24-25）

### Task 24: lib/domain/detectors/index.ts — 编排器（4 detector + 字典注入）

**Files:**
- Create: `lib/domain/detectors/index.ts`
- Test: `lib/domain/detectors/index.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/domain/detectors/index.test.ts
import { describe, it, expect } from "vitest";
import { runCodeDetectors } from "./index";
import type { Requirement } from "../types";
import type { D4VagueWordDict, D6DeviceDict, D10EmptyReasonDict } from "./types";

const stubDicts = {
  d4: { words: ["适当", "尽快"] } as D4VagueWordDict,
  d6: { device_keywords: ["摄像头"], model_patterns: ["[A-Z]{2,}\\-?\\d{3,}"] } as D6DeviceDict,
  d10: { blacklist_phrases: ["客户要求"], thresholds: { min_reason_length: 8, min_residual_length: 5 } } as D10EmptyReasonDict,
};

const baseReq = (over: Partial<Requirement>): Requirement => ({
  seq: 1, name: "", platforms: [], description: "", reason: "",
  ...over,
});

describe("detectors/index — runCodeDetectors", () => {
  it("空 requirements → 空 issues", async () => {
    const issues = await runCodeDetectors([], stubDicts);
    expect(issues).toEqual([]);
  });

  it("4 个 detector 同时跑，issues 合并", async () => {
    const reqs: Requirement[] = [
      baseReq({
        seq: 1,
        name: "支持 200 人",                    // D1 触发: 200 人 vs 200 条
        description: "处理 200 条订单",          // 同时 D4 不触发
        reason: "客户要求",                      // D10 触发
      }),
      baseReq({
        seq: 2,
        platforms: ["device"],
        description: "通过摄像头识别",            // D6 触发
        reason: "为减少财务核账时间",
      }),
      baseReq({
        seq: 3,
        description: "适当优化响应",              // D4 触发
        reason: "为减少财务核账时间",
      }),
    ];
    const issues = await runCodeDetectors(reqs, stubDicts);
    const detectorTypes = new Set(issues.map((i) => i.detector));
    expect(detectorTypes.has("D1_numeric_consistency")).toBe(true);
    expect(detectorTypes.has("D4_vague_word")).toBe(true);
    expect(detectorTypes.has("D6_device_spec")).toBe(true);
    expect(detectorTypes.has("D10_empty_reason")).toBe(true);
  });

  it("issue id 全局唯一", async () => {
    const reqs: Requirement[] = [
      baseReq({ seq: 1, description: "适当", reason: "" }),
      baseReq({ seq: 2, description: "适当", reason: "" }),
    ];
    const issues = await runCodeDetectors(reqs, stubDicts);
    const ids = issues.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm test -- lib/domain/detectors/index.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 实现 index.ts**

```typescript
// lib/domain/detectors/index.ts
import type { Issue, Requirement } from "../types";
import { detectD1NumericConsistency } from "./d1_numericConsistency";
import { detectD4VagueWord } from "./d4_vagueWord";
import { detectD6Device } from "./d6_device";
import { detectD10EmptyReason } from "./d10_emptyReason";
import type { D4VagueWordDict, D6DeviceDict, D10EmptyReasonDict } from "./types";

export interface CodeDetectorDicts {
  d4: D4VagueWordDict;
  d6: D6DeviceDict;
  d10: D10EmptyReasonDict;
  // P2 加：d2, d5, d7
}

/**
 * 跑所有代码侧 detector（P1 含 D1/D4/D6/D10），按 seq 串行（耗时 < 50ms）。
 * D2 / D5 / D7 在 P2 加入。
 * D3（LLM detector）由调用方单独编排，不在此处。
 */
export async function runCodeDetectors(
  requirements: Requirement[],
  dicts: CodeDetectorDicts
): Promise<Issue[]> {
  const all: Issue[] = [];
  for (const req of requirements) {
    all.push(...detectD1NumericConsistency(req));
    all.push(...detectD4VagueWord(req, dicts.d4));
    all.push(...detectD6Device(req, dicts.d6));
    all.push(...detectD10EmptyReason(req, dicts.d10));
  }
  return all;
}

/** 从 configStore 加载所有字典（P1 版本，仅 4 detector）。 */
export async function loadDictsFromConfigStore(): Promise<CodeDetectorDicts> {
  const { configStore } = await import("@/lib/platform/configStore");
  const [d4words, d6devKw, d6patterns, d10phrases, d10thresh] = await Promise.all([
    configStore.loadDict<string[]>("D4_vague_word", "words"),
    configStore.loadDict<string[]>("D6_device_spec", "device_keywords"),
    configStore.loadDict<string[]>("D6_device_spec", "model_patterns"),
    configStore.loadDict<string[]>("D10_empty_reason", "blacklist_phrases"),
    configStore.loadDict<{ min_reason_length: number; min_residual_length: number }>(
      "D10_empty_reason", "thresholds"
    ),
  ]);
  return {
    d4: { words: d4words },
    d6: { device_keywords: d6devKw, model_patterns: d6patterns },
    d10: { blacklist_phrases: d10phrases, thresholds: d10thresh },
  };
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/detectors/index.test.ts
```
Expected: 3/3 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/detectors/index.ts lib/domain/detectors/index.test.ts
git commit -m "feat(p1-task24): detector 编排器 — runCodeDetectors（D1/D4/D6/D10）+ loadDictsFromConfigStore"
```

---

### Task 25: lib/domain/aggregator.ts — issues → DetectionReport

**Files:**
- Create: `lib/domain/aggregator.ts`
- Test: `lib/domain/aggregator.test.ts`

- [ ] **Step 1: 写测试**

```typescript
// lib/domain/aggregator.test.ts
import { describe, it, expect } from "vitest";
import { aggregateReport } from "./aggregator";
import type { ExtractedDoc, Issue } from "./types";

const doc: ExtractedDoc = {
  project_name: "测试项目",
  delivery_date: "2026-12-31",
  requirements: [
    { seq: 1, name: "需求一", platforms: ["web"], description: "x", reason: "y" },
    { seq: 2, name: "需求二", platforms: ["mobile"], description: "x", reason: "y" },
  ],
};

describe("domain/aggregator", () => {
  it("空 issues → DetectionReport 含空 groups", () => {
    const report = aggregateReport(doc, [], { llm_calls: 1, elapsed_ms: 100 });
    expect(report.project_name).toBe("测试项目");
    expect(report.global_warnings).toEqual([]);
    expect(report.requirement_groups).toHaveLength(2);
    expect(report.meta.total_issues).toBe(0);
  });

  it("issues 按 seq 分组", () => {
    const issues: Issue[] = [
      { id: "i1", detector: "D4_vague_word", severity: "low", scope: "single", affected_seqs: [1], evidence: "", message: "" },
      { id: "i2", detector: "D1_numeric_consistency", severity: "high", scope: "single", affected_seqs: [2], evidence: "", message: "" },
      { id: "i3", detector: "D10_empty_reason", severity: "low", scope: "single", affected_seqs: [2], evidence: "", message: "" },
    ];
    const report = aggregateReport(doc, issues, { llm_calls: 1, elapsed_ms: 100 });
    const seq1Group = report.requirement_groups.find((g) => g.seq === 1)!;
    const seq2Group = report.requirement_groups.find((g) => g.seq === 2)!;
    expect(seq1Group.issues).toHaveLength(1);
    expect(seq2Group.issues).toHaveLength(2);
  });

  it("scope=cross 的 issues 进 global_warnings", () => {
    const issues: Issue[] = [
      { id: "i1", detector: "D2_term_drift", severity: "mid", scope: "cross", affected_seqs: [1, 2], evidence: "", message: "" },
      { id: "i2", detector: "D4_vague_word", severity: "low", scope: "single", affected_seqs: [1], evidence: "", message: "" },
    ];
    const report = aggregateReport(doc, issues, { llm_calls: 1, elapsed_ms: 100 });
    expect(report.global_warnings).toHaveLength(1);
    expect(report.global_warnings[0].id).toBe("i1");
    // cross issue 不重复进 requirement_groups
    expect(report.requirement_groups[0].issues).toHaveLength(1);
    expect(report.requirement_groups[0].issues[0].id).toBe("i2");
  });

  it("每组 issues 按 severity 排序：高 > 中 > 低", () => {
    const issues: Issue[] = [
      { id: "low", detector: "D4_vague_word", severity: "low", scope: "single", affected_seqs: [1], evidence: "", message: "" },
      { id: "high", detector: "D1_numeric_consistency", severity: "high", scope: "single", affected_seqs: [1], evidence: "", message: "" },
      { id: "mid", detector: "D6_device_spec", severity: "mid", scope: "single", affected_seqs: [1], evidence: "", message: "" },
    ];
    const report = aggregateReport(doc, issues, { llm_calls: 1, elapsed_ms: 100 });
    const seq1 = report.requirement_groups.find((g) => g.seq === 1)!;
    expect(seq1.issues.map((i) => i.id)).toEqual(["high", "mid", "low"]);
  });

  it("severity_counts 正确", () => {
    const issues: Issue[] = [
      { id: "1", detector: "D1_numeric_consistency", severity: "high", scope: "single", affected_seqs: [1], evidence: "", message: "" },
      { id: "2", detector: "D1_numeric_consistency", severity: "high", scope: "single", affected_seqs: [1], evidence: "", message: "" },
      { id: "3", detector: "D6_device_spec", severity: "mid", scope: "single", affected_seqs: [1], evidence: "", message: "" },
      { id: "4", detector: "D4_vague_word", severity: "low", scope: "single", affected_seqs: [2], evidence: "", message: "" },
    ];
    const report = aggregateReport(doc, issues, { llm_calls: 1, elapsed_ms: 100 });
    expect(report.meta.severity_counts).toEqual({ high: 2, mid: 1, low: 1 });
    expect(report.meta.total_issues).toBe(4);
    expect(report.requirement_groups[0].severity_counts).toEqual({ high: 2, mid: 1, low: 0 });
  });

  it("meta.detector_versions 含已运行 detector 的版本号", () => {
    const issues: Issue[] = [];
    const report = aggregateReport(doc, issues, { llm_calls: 1, elapsed_ms: 100 });
    expect(report.meta.elapsed_ms).toBe(100);
    expect(report.meta.llm_calls).toBe(1);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

```bash
npm test -- lib/domain/aggregator.test.ts
```
Expected: FAIL。

- [ ] **Step 3: 实现 aggregator.ts**

```typescript
// lib/domain/aggregator.ts
import type { DetectionReport, ExtractedDoc, Issue, RequirementGroup, Severity } from "./types";

const SEVERITY_ORDER: Record<Severity, number> = { high: 0, mid: 1, low: 2 };

export interface AggregatorMeta {
  llm_calls: number;
  elapsed_ms: number;
}

export function aggregateReport(
  doc: ExtractedDoc,
  issues: Issue[],
  meta: AggregatorMeta
): DetectionReport {
  // 拆分 cross / single
  const globalWarnings = issues.filter((i) => i.scope === "cross");
  const singleIssues = issues.filter((i) => i.scope === "single");

  // 按 seq 分组
  const groupsBySeq = new Map<number, Issue[]>();
  for (const i of singleIssues) {
    for (const seq of i.affected_seqs) {
      if (!groupsBySeq.has(seq)) groupsBySeq.set(seq, []);
      groupsBySeq.get(seq)!.push(i);
    }
  }

  const requirement_groups: RequirementGroup[] = doc.requirements.map((req) => {
    const groupIssues = (groupsBySeq.get(req.seq) ?? [])
      .slice()
      .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
    const counts = { high: 0, mid: 0, low: 0 };
    for (const i of groupIssues) counts[i.severity]++;
    return {
      seq: req.seq,
      name: req.name,
      issues: groupIssues,
      severity_counts: counts,
    };
  });

  // 全局 severity_counts（含 cross + single 全部）
  const totalCounts = { high: 0, mid: 0, low: 0 };
  for (const i of issues) totalCounts[i.severity]++;

  return {
    project_name: doc.project_name,
    delivery_date: doc.delivery_date,
    client_contact: doc.client_contact,
    global_warnings: globalWarnings.slice().sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]),
    requirement_groups,
    meta: {
      total_issues: issues.length,
      severity_counts: totalCounts,
      elapsed_ms: meta.elapsed_ms,
      llm_calls: meta.llm_calls,
      detector_versions: {
        D1_numeric_consistency: "v1.0",
        D4_vague_word: "v1.0",
        D6_device_spec: "v1.0",
        D10_empty_reason: "v1.0",
        // P2 加 D2/D3/D5/D7
      },
    },
  };
}
```

- [ ] **Step 4: 跑测试**

```bash
npm test -- lib/domain/aggregator.test.ts
```
Expected: 6/6 PASS。

- [ ] **Step 5: Commit**

```bash
git add lib/domain/aggregator.ts lib/domain/aggregator.test.ts
git commit -m "feat(p1-task25): domain/aggregator — issues → DetectionReport（分组/排序/计数）"
```

---

## Phase J: ESLint 强制分层（Task 26）

### Task 26: ESLint no-restricted-imports 规则

**Files:**
- Create: `.eslintrc.cjs`
- Modify: `package.json`（加 lint script + eslint deps）

- [ ] **Step 1: 安装 eslint**

```bash
npm install -D eslint@8 eslint-config-next@14 @typescript-eslint/parser @typescript-eslint/eslint-plugin
```

- [ ] **Step 2: 创建 .eslintrc.cjs**

```javascript
// .eslintrc.cjs
module.exports = {
  root: true,
  parser: "@typescript-eslint/parser",
  parserOptions: { ecmaVersion: 2022, sourceType: "module" },
  plugins: ["@typescript-eslint"],
  extends: ["next/core-web-vitals"],
  overrides: [
    {
      // 业务层：禁止 import 平台层之外的 IO/网络/HTTP
      files: ["lib/domain/**/*.{ts,tsx}"],
      excludedFiles: ["lib/domain/**/*.test.ts"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [
              { name: "openai", message: "业务层禁止直接调 OpenAI；走 lib/platform/llm" },
              { name: "fs", message: "业务层禁止文件 IO；走 lib/platform/storage 或 lib/platform/runLog" },
              { name: "fs/promises", message: "同上" },
              { name: "path", message: "业务层不应处理文件路径；走平台层" },
              { name: "next/server", message: "HTTP 协议是 app 层的事，业务层不应感知" },
              { name: "@prisma/client", message: "业务层禁止直接用 Prisma；走 lib/platform/db 提供的具体仓储函数" },
            ],
            patterns: [
              { group: ["@/lib/parseDoc"], message: "已迁移至 @/lib/platform/docParser" },
            ],
          },
        ],
      },
    },
    {
      // 平台层：禁止 import 业务层（避免反向依赖）
      files: ["lib/platform/**/*.{ts,tsx}"],
      excludedFiles: ["lib/platform/**/*.test.ts"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              { group: ["@/lib/domain/**", "../domain/**", "../../domain/**"],
                message: "平台层禁止依赖业务层（反向依赖）" },
            ],
          },
        ],
      },
    },
  ],
};
```

- [ ] **Step 3: 加 lint script 到 package.json**

```json
"scripts": {
  ...
  "lint": "next lint",
  "lint:strict": "next lint --max-warnings 0"
}
```

- [ ] **Step 4: 跑 lint，确认现有代码通过**

```bash
npm run lint
```
Expected: 通过（最多 warnings，无 errors）。

如有 error 因 import 路径限制：检查是否有业务层文件违规 import。修正违规 import（应该是没有的，因为 P1 我们一直按规约写）。

- [ ] **Step 5: Commit**

```bash
git add .eslintrc.cjs package.json package-lock.json
git commit -m "feat(p1-task26): ESLint no-restricted-imports — 强制分层（业务层禁止 IO/网络/Prisma）"
```

---

## Phase K: P1 端到端集成测试（Task 27-28）

### Task 27: tests/integration/p1_pipeline.test.ts — mock LLM 端到端

**Files:**
- Create: `tests/integration/p1_pipeline.test.ts`
- Modify: `vitest.config.ts`（include 加 tests/）

- [ ] **Step 1: 修改 vitest.config.ts**

```typescript
// vitest.config.ts
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts", "components/**/*.test.ts", "tests/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
```

- [ ] **Step 2: 写集成测试**

```typescript
// tests/integration/p1_pipeline.test.ts
import { describe, it, expect } from "vitest";
import { extractDocument } from "@/lib/domain/extractor";
import { runCodeDetectors } from "@/lib/domain/detectors";
import { aggregateReport } from "@/lib/domain/aggregator";
import { MockLLMClient } from "@/lib/platform/llm";
import type { ExtractedDoc, Requirement } from "@/lib/domain/types";

const FIXTURE_REQS: Requirement[] = [
  {
    seq: 1,
    name: "用户登录",
    platforms: ["web"],
    description: "管理员通过后台登录系统",
    reason: "客户要求", // D10 触发
  },
  {
    seq: 2,
    name: "支持 200 个人在线",     // D1 触发: 200 人 vs 200 条
    platforms: ["web"],
    description: "处理 200 条订单并发",
    reason: "为减少财务核账的工作量",
  },
  {
    seq: 3,
    name: "视频监控",
    platforms: ["device"],         // D6 触发
    description: "通过摄像头实现监控",
    reason: "为满足食堂出入口的安防与人员流动管控需求", // ≥ 8 字，避免误触 D10
  },
  {
    seq: 4,
    name: "需求统计",
    platforms: ["web"],
    description: "适当优化数据统计响应",  // D4 触发
    reason: "便于运营查看趋势报表",
  },
];

const mockExtracted: ExtractedDoc = {
  project_name: "测试项目",
  delivery_date: "2026-12-31",
  requirements: FIXTURE_REQS,
};

describe("P1 端到端流水线（mock LLM）", () => {
  it("rawText → DetectionReport，包含 D1/D4/D6/D10 issues", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "extract",
        respond: () => ({ text: JSON.stringify(mockExtracted), json: mockExtracted }),
      },
    ]);

    const start = Date.now();
    const doc = await extractDocument("一些原始文本", llm);
    const issues = await runCodeDetectors(doc.requirements, {
      d4: { words: ["适当", "尽快", "相关"] },
      d6: {
        device_keywords: ["摄像头", "电子秤", "扫码枪"],
        model_patterns: ["[A-Z]{2,}\\-?\\d{3,}", "v?\\d+\\.\\d+"],
      },
      d10: {
        blacklist_phrases: ["客户要求", "提升体验"],
        thresholds: { min_reason_length: 8, min_residual_length: 5 },
      },
    });
    const report = aggregateReport(doc, issues, {
      llm_calls: 1,
      elapsed_ms: Date.now() - start,
    });

    // 4 个 detector 至少各报 1 条
    const detectorTypes = new Set(issues.map((i) => i.detector));
    expect(detectorTypes.has("D1_numeric_consistency")).toBe(true);
    expect(detectorTypes.has("D4_vague_word")).toBe(true);
    expect(detectorTypes.has("D6_device_spec")).toBe(true);
    expect(detectorTypes.has("D10_empty_reason")).toBe(true);

    // 聚合结构正确
    expect(report.requirement_groups).toHaveLength(4);
    expect(report.global_warnings).toEqual([]); // P1 无 cross detector
    expect(report.meta.total_issues).toBeGreaterThanOrEqual(4);
    expect(report.meta.llm_calls).toBe(1);

    // seq=2 应至少有 1 条 high（D1）
    const seq2 = report.requirement_groups.find((g) => g.seq === 2)!;
    expect(seq2.severity_counts.high).toBeGreaterThanOrEqual(1);
  });

  it("流水线确定性：相同输入跑两次结果完全一致（issues 数 + ids）", async () => {
    const llm = new MockLLMClient([
      {
        match: (o) => o.traceContext?.stage === "extract",
        respond: () => ({ text: JSON.stringify(mockExtracted), json: mockExtracted }),
      },
    ]);

    const dicts = {
      d4: { words: ["适当"] },
      d6: { device_keywords: ["摄像头"], model_patterns: ["[A-Z]{2,}\\-?\\d{3,}"] },
      d10: { blacklist_phrases: ["客户要求"], thresholds: { min_reason_length: 8, min_residual_length: 5 } },
    };

    const doc1 = await extractDocument("text", llm);
    const issues1 = await runCodeDetectors(doc1.requirements, dicts);

    const doc2 = await extractDocument("text", llm);
    const issues2 = await runCodeDetectors(doc2.requirements, dicts);

    expect(issues1.length).toBe(issues2.length);
    expect(issues1.map((i) => i.id).sort()).toEqual(issues2.map((i) => i.id).sort());
  });
});
```

- [ ] **Step 3: 跑集成测试**

```bash
npm test -- tests/integration/p1_pipeline.test.ts
```
Expected: 2/2 PASS。

- [ ] **Step 4: 跑全部测试，确认无回归**

```bash
npm test
```
Expected: 全部测试 PASS（包括 P1 新加的所有 + 旧的 auditTable / validateIssue / sessionStore 等）。

- [ ] **Step 5: Commit**

```bash
git add tests/integration/p1_pipeline.test.ts vitest.config.ts
git commit -m "test(p1-task27): P1 端到端集成测试（mock LLM）+ 确定性验证"
```

---

### Task 28: scripts/runP1AcceptanceCheck.ts — 真实 LLM 跑国电南瑞验证

**Files:**
- Create: `scripts/runP1AcceptanceCheck.ts`

- [ ] **Step 1: 写脚本**

```typescript
// scripts/runP1AcceptanceCheck.ts
/**
 * P1 验收脚本：用真实 LLM（Moonshot）跑 samples/presales-flawed/nanrui-2026-04.docx，
 * 验证 D1/D4/D6/D10 至少各产出 1 条 issue。
 *
 * 用法: npm run p1:check
 */
import { readFileSync } from "fs";
import { join } from "path";
import { parseDocument } from "../lib/platform/docParser";
import { extractDocument } from "../lib/domain/extractor";
import { runCodeDetectors, loadDictsFromConfigStore } from "../lib/domain/detectors";
import { aggregateReport } from "../lib/domain/aggregator";
import { createLLMFromActiveConfig } from "../lib/platform/llm";

async function main() {
  const samplePath = join(process.cwd(), "samples/presales-flawed/nanrui-2026-04.docx");
  console.log(`\n=== P1 Acceptance Check ===`);
  console.log(`样本: ${samplePath}\n`);

  const buf = readFileSync(samplePath);
  const parsed = await parseDocument(buf, "nanrui-2026-04.docx");
  console.log(`✓ docx 解析成功，文本长度: ${parsed.text.length}`);

  const llm = await createLLMFromActiveConfig();
  console.log(`✓ LLM 客户端就绪（从 DB active LLMConfig 加载）`);

  const start = Date.now();
  const doc = await extractDocument(parsed.text, llm);
  console.log(`✓ 抽取成功，需求数: ${doc.requirements.length}`);

  const dicts = await loadDictsFromConfigStore();
  console.log(`✓ 字典加载完成（D4/D6/D10）`);

  const issues = await runCodeDetectors(doc.requirements, dicts);
  console.log(`✓ 4 detector 跑完，issues 总数: ${issues.length}`);

  const report = aggregateReport(doc, issues, { llm_calls: 1, elapsed_ms: Date.now() - start });
  console.log(`\n=== Detection Report ===`);
  console.log(`项目: ${report.project_name}`);
  console.log(`需求数: ${report.requirement_groups.length}`);
  console.log(`总 issues: ${report.meta.total_issues}`);
  console.log(`严重度分布: 高=${report.meta.severity_counts.high} 中=${report.meta.severity_counts.mid} 低=${report.meta.severity_counts.low}`);
  console.log(`耗时: ${report.meta.elapsed_ms}ms`);
  console.log();

  // 验收
  const detectorTypes = new Set(issues.map((i) => i.detector));
  const expected = ["D1_numeric_consistency", "D4_vague_word", "D6_device_spec", "D10_empty_reason"] as const;
  const missing = expected.filter((d) => !detectorTypes.has(d));

  if (missing.length > 0) {
    console.error(`❌ 验收失败：以下 detector 未产出任何 issue：${missing.join(", ")}`);
    process.exit(1);
  }
  console.log(`✓ 验收通过：D1 / D4 / D6 / D10 至少各报 1 条 issue`);

  // 详细列举
  console.log(`\n=== Detected Issues (前 10 条) ===`);
  for (const i of issues.slice(0, 10)) {
    console.log(`[${i.severity.toUpperCase()}] ${i.detector} seq=${i.affected_seqs.join(",")}: ${i.message}`);
  }
}

main().catch((e) => {
  console.error("Error:", e);
  process.exit(1);
});
```

- [ ] **Step 2: 跑脚本**

```bash
npm run p1:check
```
Expected:
- 输出"✓ 验收通过：D1 / D4 / D6 / D10 至少各报 1 条 issue"
- 列出最少 4 条 issues（可能 10+）
- 未抛错

如失败：
- 如果是 LLM 抽取问题（"no requirements"）→ 检查 .env.local 中 MOONSHOT_API_KEY
- 如果某个 detector 漏报 → 检查 expected.json 该 detector 是否真的应该命中本样本
- 如果数据库连接失败 → 确认 `npm run db:up` 已启动

- [ ] **Step 3: Commit**

```bash
git add scripts/runP1AcceptanceCheck.ts
git commit -m "test(p1-task28): scripts/runP1AcceptanceCheck — 真实 LLM 跑 nanrui 样本验收 D1/D4/D6/D10"
```

---

## Phase L: 收尾与 README（Task 29-30）

### Task 29: 更新 README.md 启动步骤

**Files:**
- Modify: `README.md`

- [ ] **Step 1: 替换 README.md 内容**

```markdown
# 售前需求确认单缺陷检测器

> v1 重构进行中。Spec：[detector-redesign](docs/superpowers/specs/2026-05-01-detector-redesign-design.md)。Roadmap：[ROADMAP.md](docs/ROADMAP.md)。

## 快速启动（开发模式）

### 1. 安装依赖

```bash
npm install
```

### 2. 启动本地 PostgreSQL

```bash
npm run db:up
```

容器名 `doc-scorer-postgres-dev` 在 5432 端口。

### 3. 配置环境变量

```bash
cp .env.local.example .env.local
# 编辑 .env.local：
#   - MOONSHOT_API_KEY: 从 https://platform.moonshot.cn 申请
#   - DATABASE_URL: 本地默认值即可
#   - LLM_KEY_ENCRYPTION_KEY: 用 `openssl rand -base64 32` 生成
```

### 4. 数据库迁移与 seed

```bash
npm run db:migrate     # 应用 schema
npm run db:seed        # 创建首个 admin + 14 条默认字典 + 默认 LLM 配置
```

### 5. 跑测试

```bash
npm test                          # 全部单测 + 集成测试
npm run p1:check                  # P1 端到端验收（用真实 LLM 跑国电南瑞样本）
```

### 6. 启动开发服务器（v1 P1 阶段还无 UI，启动只为编译验证）

```bash
npm run dev
# http://localhost:3000
```

## 当前实施进度

- [x] **P1**: 基础设施 + 业务层算法骨架（DB / LLM / 4 简单 detector / 端到端流水线）
- [ ] **P2**: 复杂 detector（D2/D3/D5/D7）+ rewriter + L3 回归 runner
- [ ] **P3**: 多用户支撑（auth / storage / queue）+ 业务端 API
- [ ] **P4**: 业务端 UI + 管理端 M0-M5
- [ ] **P5**: 管理端 M6-M8 + 部署上线

## 评分维度（已废弃）

> v1 重构后**砍掉评分**：不再有 0-100 分、不再有 S/A/B/C 等级。
> 输出形态改为"问题清单"——按需求分组 + 全局警告区 + 严重度（高/中/低）排序。
```

- [ ] **Step 2: 验证 markdown 渲染（可选）**

```bash
cat README.md | head -30
```

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs(p1-task29): 更新 README 启动步骤（DB / seed / p1:check）"
```

---

### Task 30: P1 收尾 — 跑全套测试 + tag

**Files:** 无（仅 git 操作）

- [ ] **Step 1: 跑全部测试**

```bash
npm test
```
Expected: 全部 PASS。
（确认 P1 新加的所有测试通过 + 旧测试无回归）

- [ ] **Step 2: 跑 tsc**

```bash
npx tsc --noEmit
```
Expected: 仅原 baseline error（`app/api/export/route.ts:206`）。

- [ ] **Step 3: 跑 lint**

```bash
npm run lint
```
Expected: 0 errors，可有 warnings。

- [ ] **Step 4: 跑 P1 验收**

```bash
npm run p1:check
```
Expected: "✓ 验收通过：D1 / D4 / D6 / D10 至少各报 1 条 issue"。

- [ ] **Step 5: 打 tag + 写 P1 完成 commit**

```bash
git log --oneline -30 | head -30                # 看一下 P1 期间的所有 commit
git tag -a p1-complete -m "P1: 基础设施 + 业务层算法骨架（D1/D4/D6/D10 + 端到端流水线）"
git log --oneline -1
```

可选：合并到 master / 推到远程：
```bash
# git push --tags origin master
```

---

## P1 验收标准

完成 P1 必须满足：

- ✅ 所有 30 个 task 的单测全部通过（80+ 测试）
- ✅ P1 端到端集成测试通过（`tests/integration/p1_pipeline.test.ts`）
- ✅ `npm run p1:check` 在真实 Moonshot LLM 下输出"验收通过"
- ✅ `npx tsc --noEmit` 无新增错误
- ✅ `npm run lint` 无 error
- ✅ Prisma schema migration 成功，DB 含 admin / 14 字典 / 1 active LLMConfig
- ✅ `lib/auditTable.ts` 与 `lib/validateIssue.ts` 已标 @deprecated（不删，P2 删）
- ✅ 根目录无临时调试文件（error.log / run*.json / rescore-body*.json）
- ✅ ESLint 规则强制业务层不 import IO/网络/Prisma

完成后向 P2 移交清单：

- 📦 类型契约稳定（`lib/domain/types.ts` + `lib/domain/detectors/types.ts`）
- 📦 编排器接口（`runCodeDetectors`、`loadDictsFromConfigStore`）已就位，P2 添加 D2/D5/D7 detector + 字典 seed 即可
- 📦 LLM 客户端（`createLLMFromActiveConfig`）已就位，P2 D3 LLM detector 直接用
- 📦 aggregator 已就位，P2 加 D2 cross issue 时自动归入 global_warnings

---

## 故障排查

### npm run db:up 启动失败
- 检查 5432 端口是否被占用：`netstat -ano | findstr :5432`
- 检查 Docker Desktop 是否运行
- 重置：`npm run db:down && docker volume rm doc-scorer_postgres_data && npm run db:up`

### Prisma migrate 失败
- 确认 `.env.local` 的 `DATABASE_URL` 与 docker-compose 一致
- 完全重置：`npm run db:reset`（会清空数据，要重跑 seed）

### npm run p1:check 报"No active LLMConfig"
- 跑过 `npm run db:seed` 吗？
- 如果跑过但失败，查 seed.ts 输出，可能是 `MOONSHOT_API_KEY` 或 `LLM_KEY_ENCRYPTION_KEY` 缺失

### Moonshot 401 / 429
- 401：检查 .env.local 的 MOONSHOT_API_KEY 是否有效
- 429：等几秒重试；P1 内置 2 次退避重试，仍失败说明 API quota 用完

### 国电南瑞样本验收失败（某 detector 漏报）
- 看脚本输出的 issues 列表，确认 LLM 抽取的需求数（≥ 9）
- 检查 expected.json 中该 detector 在本样本应命中的 seq 是否真的在抽取结果里
- 如果是 D6 漏报：检查样本中"摄像头"等设备词是否被抽取保留（mammoth 解析后是否丢失）
