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

### 4. 数据库迁移与 seed (Docker 装好后)

```bash
npm run db:migrate     # 应用 schema
npm run db:seed        # 创建首个 admin + 14 条默认字典 + 默认 LLM 配置
```

⚠️ **当前状态**：Docker Desktop 未安装，Postgres 服务无法启动。Tasks 6 migrate / 15 configStore / 16 seed / 28 acceptance check 待 Docker 装好后补跑。其他 P1 task 已完成（详见 git log）。

### 5. 跑测试

```bash
npm test                          # 全部单测 + 集成测试（mock LLM，目前 P1 17 个 test files / 136+ tests）
# npm run p1:check               # 待 Docker 装好后启用，需真实 LLM
```

### 6. 启动开发服务器（v1 P1 阶段还无 UI，启动只为编译验证）

```bash
npm run dev
# http://localhost:3000
```

## 当前实施进度

- [x] **P1 大部分**：基础设施 + 业务层算法骨架（DB schema / LLM / 4 简单 detector / 端到端流水线）。Docker 相关 4 个 task（migrate / configStore / seed / acceptance）待 Docker 装好后补跑。
- [ ] **P2**: 复杂 detector（D2/D3/D5/D7）+ rewriter + L3 回归 runner
- [ ] **P3**: 多用户支撑（auth / storage / queue）+ 业务端 API
- [ ] **P4**: 业务端 UI + 管理端 M0-M5
- [ ] **P5**: 管理端 M6-M8 + 部署上线
