# doc-scorer · The Atelier

> 售前需求确认单 AI 审稿工具 ——「教官读你的稿,不替你写完它。」

面向 B2B 售前团队的内部 SaaS：售前同事上传需求确认单 docx，系统跑 LLM 评审，输出**评分 + 问题清单 + 改进建议**，并记录修订链跟踪每一版变化。

---

## 核心特性

| 模块 | 简述 |
|---|---|
| **D0 全文综述** | LLM 章节驱动 / 字段驱动 / 智能推断三层审查（隐私铁律：客户原文不复述）|
| **修订验证模式** | 修订版上传不全审，仅验证上版老问题是否解决；大变更可触发"重新评审" |
| **A/B/C/D 评分系统** | 公式主导（WDD + 完整度）+ LLM ±5 微调；scoreBreakdown 完整溯源 |
| **隐私脱敏中间件** | 上送 LLM 前 mask 手机/座机/邮箱/身份证号（textSanitizer）|
| **RBAC 权限系统** | admin / pm / director / presales 四档；模块级 + 操作级权限分级 |
| **案例库 + 标准模块** | 自动归档 PM 复盘 + 候选模式审批，沉淀售前知识资产 |
| **修订链 N 版追溯** | prev_run_id 串联，walkChain 校验 user_id 防跨用户泄露 |

详见 [docs/PRODUCT.md](docs/PRODUCT.md)、[docs/ROADMAP.md](docs/ROADMAP.md)。

---

## 技术栈

- **前端 / SSR**：Next.js 14.2 App Router · React 18 · TypeScript 5
- **后端 / DB**：Prisma 7 (PrismaPg adapter) · PostgreSQL 15
- **认证**：NextAuth v5 (Credentials provider · bcrypt 12 rounds · JWT session)
- **LLM**：OpenAI 兼容协议（Xiaomi MiMo / Moonshot Kimi）+ Anthropic 协议
- **文档解析**：mammoth (docx) · pdf-parse (pdf)
- **测试**：vitest 4（默认 144 文件 / 940 用例 / 0 fail；6 个真 DB 套件默认跳过）
- **部署**：Docker + nginx + 单机 docker-compose

---

## 快速启动（开发模式）

### 1. 安装依赖

```bash
npm install
```

### 2. 启动 Postgres（Docker）

```bash
npm run db:up         # 启动 Postgres 容器（默认配置见 docker-compose.dev.yml）
```

### 3. 配置环境变量

```bash
cp .env.local.example .env.local
# 编辑 .env.local，重点填：
#   LLM_PROVIDER, XIAOMI_API_KEY (或 MOONSHOT_API_KEY)
#   LLM_KEY_ENCRYPTION_KEY  → openssl rand -base64 32
#   NEXTAUTH_SECRET         → openssl rand -base64 32
#   SEED_ADMIN_PASSWORD     → 首次 seed 管理员账号的密码
```

完整变量清单见 [.env.local.example](.env.local.example)。

### 4. 应用 schema + 初始化

```bash
npm run db:migrate    # 应用 prisma migrations
npm run db:seed       # 创建 admin 账号 + 初始化数据
```

### 5. 启动开发服务器

```bash
npm run dev
# 访问 http://localhost:3000/login
# 用 SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD 登录
```

业务端：`/`（首页上传）· `/history`（历史）· `/detect/[id]`（报告）
管理端：`/admin`（admin / pm / director 角色可见）

---

## 测试

```bash
npm test                                                      # 快速默认套件（mock LLM，真 DB 套件默认跳过）
npm run test:db                                              # 真 DB 集成套件
npm run test:e2e                                             # 真 DB + 真 LLM E2E（消耗 token）

# 真实 LLM 回归（消耗 token，慎跑）
node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs scripts/runRegression.ts

# 同 docx 8 次方差测试
node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs scripts/runVarianceCheck.ts
```

测试覆盖：
- 评分系统：29 单测（边界 + 真实场景）
- D0 prompt：18 单测（schema 解析 + sanitize + stage match）
- RBAC：permissions.test.ts（hasPermission 5 分支 + admin 兜底）
- 集成测试：tests/integration/* (auth flow / admin API / RBAC 路径映射 / supertest cookie jar 端到端)

测试矩阵和真 DB 前置条件见 [docs/testing.md](docs/testing.md)。

---

## 部署

阶段 1 推荐路径：阿里云/腾讯云 ECS + 单机 docker-compose（D 路径：IP+非标端口先上线，备案后切 A 路径正式域名）。

完整方案与 checklist：

- [docs/deployment/2026-05-07-deployment-proposal.md](docs/deployment/2026-05-07-deployment-proposal.md) — 商业方案（给领导审批）
- [docs/deployment/PRODUCTION_CHECKLIST.md](docs/deployment/PRODUCTION_CHECKLIST.md) — 技术 checklist（给运维落地）

部署产物已就绪：[Dockerfile](Dockerfile) · [docker-compose.yml](docker-compose.yml) · [nginx/](nginx/) · [scripts/entrypoint.sh](scripts/entrypoint.sh) · [scripts/backup.sh](scripts/backup.sh) · [/api/health](app/api/health/route.ts)。

---

## 项目结构

```
app/
├── (auth)/                    登录 / 注册（共享玻璃壳布局）
├── about/                     关于页（公开）
├── admin/                     管理后台（layout + 14 个模块页）
├── api/                       业务端 + 管理端 API routes
├── change-password/           强制改密
├── detect/[id]/               检测报告页
├── history/                   历史列表
├── me/                        账号设置
└── page.tsx                   业务端首页（上传 + 历史卡片）

components/
├── admin/                     管理后台 UI 组件
├── business/                  业务端 UI 组件（TopNav 等）
└── ui/                        共享原子组件（icons / AnimatedSparkle 等）

lib/
├── domain/                    领域逻辑（pure，无副作用）
│   ├── detectors/             D0 综述 + 旧 D2-D10 detector
│   ├── scoring.ts             评分公式 (WDD + 分段映射 + LLM ±5)
│   ├── verificationPipeline.ts  修订验证 walkChain
│   └── ...
├── platform/                  平台层（IO / DB / LLM / queue / auth）
│   ├── auth*.ts               NextAuth + RBAC + 锁定
│   ├── detectionWorker.ts     检测 job 处理
│   ├── queue*.ts              异步队列 + bootstrap
│   ├── permissions.ts         RBAC 权限矩阵
│   └── ...
└── generated/prisma/          Prisma client (gitignored)

prisma/
├── schema.prisma              21 张表
├── migrations/                ~30 条 migration
└── seed.ts                    初始化 admin + 默认 LLMConfig

docs/
├── PRODUCT.md                 产品说明
├── ROADMAP.md                 演进路线
├── deployment/                部署方案 + checklist
└── superpowers/specs/         设计 spec（按日期归档）

tests/integration/             supertest cookie jar 端到端
.review-log/                   定期代码审查报告（HEAD 标注）
```

---

## 文档与设计参考

- 产品定位：[docs/PRODUCT.md](docs/PRODUCT.md)
- 演进路线：[docs/ROADMAP.md](docs/ROADMAP.md)
- 设计 spec：[docs/superpowers/specs/](docs/superpowers/specs/)
- 代码审查：[.review-log/](.review-log/)（含 5 维度审查报告）
- Git 提交规范：[docs/git-workflow.md](docs/git-workflow.md)

---

## 开发者

周剑辉⚡CodeNinja · © 2026
