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

## 当前实施进度

- [x] **P1 大部分** ✅：基础设施 + 业务层骨架（DB schema / LLM client / 4 简单 detector / 端到端流水线）。`tag p1-complete`。Docker 相关 4 task 待 Docker 装好后补跑。
- [x] **P2 完整** ✅：D7/D5/D2/D3 复杂 detector + rewriter + L3 回归 runner + 8 次方差校验。`tag p2-acceptance`。
  - **L3 回归：9/9 真实 docx 样本 PASS（spec §9.5 ≥90% 达标）**
  - **方差测试：StdDev 0.33 ≪ 阈值 2.0**（旧架构是 ≈25，"消除波动"承诺达成）
- [ ] **P3**: 多用户支撑（auth / storage / queue）+ 业务端 API
- [ ] **P4**: 业务端 UI + 管理端 M0-M5
- [ ] **P5**: 管理端 M6-M8 + 部署上线

## 评分维度（已废弃）

> v1 重构后**砍掉评分**：不再有 0-100 分、不再有 S/A/B/C 等级。
> 输出形态改为"问题清单"——按需求分组 + 全局警告区 + 严重度（高/中/低）排序。
> 详见 [ROADMAP.md](docs/ROADMAP.md) 与 spec §0 决策表。
