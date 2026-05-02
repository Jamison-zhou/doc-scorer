# Git Workflow 与版本管理约定

> 本约定从 commit `<本 commit hash>` 起生效。适用于 doc-scorer 项目所有 commit、分支、tag、部署操作。

## TL;DR

```
开发 ──→ feature/* 分支 ──→ master(测试绿)──→ tag vX.Y.Z ──→ 部署
                              ↓
                         出 bug ──→ revert + 新 tag 重发
                                    或回退到上个 tag(紧急)
```

- **分支**:`master`(永远可发布)+ `feature/*` / `fix/*` / `hotfix/*`(短期)
- **版本号**:Semver(`vMAJOR.MINOR.PATCH`),从 `v0.3.0` 起新增
- **部署节奏**(P5 上线后):做完一个相对完整的功能就发,允许攒 2-3 个一起发,大约每周 1-3 次
- **Bug 回退**:小 bug `git revert` + 新 tag;严重 bug `git checkout` 上个 tag 立即回滚

---

## § 1. 分支策略

### 分支类型

| 分支 | 命名 | 生命周期 | 用途 |
|---|---|---|---|
| **master** | `master` | 永久 | 永远可发布,所有 commit 经 feature/fix/hotfix 分支汇入 |
| **feature** | `feature/<scope>-<name>`<br>例:`feature/p3-nextauth`、`feature/admin-users` | < 1 周 | 新功能,做完合 master 后删 |
| **fix** | `fix/<name>`<br>例:`fix/d2-false-positive` | < 3 天 | 修 bug,做完合 master 删 |
| **hotfix**(P5 上线后) | `hotfix/<name>`<br>例:`hotfix/login-500` | < 1 天 | 生产急修,从最近 tag 拉、修完合 master + 重打 tag |
| 临时 `claude/*` | `claude/<random>` | < 1 天 | Claude agent worktree,自动管理,完成后删除 |

### 规则

- 任何分支 > 1 周 = 拆得不对,要么 merge 要么砍
- master 不允许直接 commit(本约定引入 commit 与纯 docs 改动除外,见下"例外")
- 分支名全小写 + 短横线分隔
- scope 通常是 phase 编号(p3 / p4)或模块名(admin / d2),便于一眼识别

### 例外:可直接 commit master 的情况

仅限以下场景:
- 纯文档改动(本约定文档自身的更新、ROADMAP.md 更新、typo 修复)
- 此约定首次引入(本 commit)
- 紧急回滚操作(`git revert`)

其他一切改动必须走分支。**有疑问就走分支**。

---

## § 2. 版本号约定(Semver + Tag)

格式 `vMAJOR.MINOR.PATCH`,从 `v0.1.0` 起。

| 改动类型 | bump 哪一位 | 例 |
|---|---|---|
| 重大架构 / 不兼容 API 改动 | MAJOR | `v0.x.x` → `v1.0.0`(P5 正式上线时) |
| 新功能 / 新 detector / 新 API 端点 | MINOR | `v0.3.0` → `v0.4.0` |
| Bug 修复 / 文档 / 重构 / 性能 | PATCH | `v0.4.0` → `v0.4.1` |

### Phase 与 semver 对应

| 项目阶段 | semver tag |
|---|---|
| P3 完(多用户支撑 + API) | `v0.3.0` |
| P4 完(业务端 UI + 管理端 M0-M5) | `v0.4.0` |
| P5 完(部署上线) | **`v1.0.0`** |
| 上线后修 bug | `v1.0.1`、`v1.0.2`... |
| 上线后加新 detector | `v1.1.0`、`v1.2.0`... |
| 重大架构改 | `v2.0.0` |

### 历史 phase tag 保留

- `p1-complete`、`p2-acceptance` 保留作为里程碑标记
- 从 P3 起新增 semver tag(`v0.3.0`),**两套并存**
- P3 完成时同时打两个:`p3-acceptance` 和 `v0.3.0`

### Tag 操作命令

```bash
# 打 annotated tag(推荐,带说明)
git tag -a v0.3.0 -m "P3 多用户支撑 + 业务端 API 完成"

# 推 tag 到远端(默认 git push 不带 tag)
git push origin v0.3.0
# 或一次推所有未推的 tag
git push origin --tags

# 列出所有 tag
git tag -l

# 看某个 tag 的详细信息
git show v0.3.0
```

---

## § 3. 部署 SOP(P5 上线后)

每次发版固定 5 步,**任何步骤失败立即停止,排查后重来**:

```bash
# 1. 测试全绿 + 真实回归通过
npm test
node scripts/with-node.cjs node_modules/tsx/dist/cli.mjs scripts/runRegression.ts
# 期望:vitest 全 PASS;regression 9/9 PASS

# 2. 打 tag(带说明,annotated)
git tag -a v0.4.1 -m "fix: D5 边界处理误报修复 + D7 平台一致性增强"
git push origin v0.4.1

# 3. 部署服务器拉指定 tag(P5 阶段会写部署脚本)
ssh prod "cd /app && git fetch --tags && git checkout v0.4.1 && pm2 restart doc-scorer"

# 4. 烟测
curl https://doc-scorer.your-company.com/api/health
# 期望:返回 200 + { status: "ok" }

# 5. 监控 5-10 分钟,确认无回归
# 看日志、看错误率、看 LLM 调用是否正常
```

### 不要做的事

- ❌ 不要部署 master 的 HEAD(即使测试绿了)— 必须经过 tag
- ❌ 不要跳过测试或 regression(L3 真实回归至关重要,跳过等于赌)
- ❌ 不要在工作日下午 5 点之后部署(出问题没人陪你修)
- ❌ 不要部署后立刻关电脑(必须看 5-10 分钟监控)

---

## § 4. Bug 回退 SOP

### 🟢 场景 A:小 bug,master 已有新提交,不急

```bash
git checkout -b fix/<bug-name>
git revert <bad-commit>          # 生成反向 commit,保留历史
git push origin fix/<bug-name>
# 合并 fix 分支到 master
git checkout master && git merge fix/<bug-name>
git tag -a v0.4.2 -m "fix: revert <bad-commit>(原因:xxx)"
git push origin master v0.4.2
# 部署 v0.4.2(走 § 3 流程)
```

**时长:5-30 分钟**

### 🔴 场景 B:严重 bug,生产立刻回退

```bash
# 1 行命令回退到上个 tag(秒级)
ssh prod "cd /app && git checkout v0.4.0 && pm2 restart"

# 之后冷静下来,代码侧再修(走场景 A 流程)
```

**时长:< 1 分钟回退**

### 🟡 场景 C:bug 在 master 但还没发 tag(没影响生产)

```bash
git checkout -b fix/<bug-name>
git revert <bad-commit>
git checkout master && git merge fix/<bug-name>
# 不需要 tag 操作(还没 release)
```

**时长:5 分钟**

### 通用原则

- 永远用 `git revert`(生成新 commit),不要用 `git reset --hard`(改写历史,危险)
- 紧急回退优先级:**先恢复服务,后修代码** — 别为了"找出 bug 根因"让生产挂着
- 回退后必须事后写 incident 笔记(简短即可:什么时候发生、影响多大、怎么发现、怎么修)

---

## § 5. 多功能并行处理

### A 子场景:几个功能彼此独立(默认 80% 情况)

```
master ───┬─────────┬─────────┬─────────
          │         │         │
       feat-A    feat-B    feat-C
       (login)  (admin)   (export)
```

- 各自一个 feature 分支,谁先做完合谁
- master 自然累积,无冲突
- 无需特殊技巧

### B 子场景:几个功能改同一块代码(偶尔 15%)

**先做完的先 merge,后做完的 rebase 解冲突再 merge:**

```bash
# 在 feat-B 分支上(feat-A 已 merge 到 master)
git fetch origin master
git rebase origin/master      # 把 master 的 feat-A 改动 rebase 到 feat-B 之下
# 解冲突:编辑冲突文件 → git add → git rebase --continue
git push --force-with-lease origin feat-B   # 注意 --force-with-lease 比 --force 安全
# 然后正常 merge feat-B 到 master
```

**或:在 feat-B 分支上 cherry-pick feat-A 的 commit(不推 rebase):**

```bash
git cherry-pick <feat-A-commit-hash>
```

### C 子场景:大功能拆步骤,想发一部分(罕见但要会处理 5%)

#### 🟢 推荐 #1:Cherry-pick 已完成的 commit 到 master

适合"分步功能,每步独立可工作"。例:管理端 6 个页面做完前 3 个想先发。

```bash
# 在 master 上挑已完成 commit
git checkout master
git cherry-pick <commit1> <commit2> <commit3>
git tag -a v0.5.0 -m "feat: 管理端用户列表 + 字典编辑 + LLM 配置(M0-M2)"
# 未完成的 M3-M5 留在 feat 分支继续做
```

#### 🟡 推荐 #2:环境变量 feature flag

适合"代码已合 master,功能未稳定,想灰度内部测试"。

```ts
// lib/featureFlags.ts(新建)
export const FLAGS = {
  newReportUI: process.env.ENABLE_NEW_REPORT_UI === 'true',
  experimentalDetector: process.env.ENABLE_EXP_DETECTOR === 'true',
};

// 业务代码里
import { FLAGS } from '@/lib/featureFlags';
if (FLAGS.newReportUI) {
  // 新版报告 UI
} else {
  // 旧版
}
```

部署矩阵:
| 环境 | 设 flag? | 用户能看到? |
|---|---|---|
| dev / staging | `ENABLE_NEW_REPORT_UI=true` | ✅ 内部测试 |
| 生产 | 不设 | ❌ |

稳定后 cleanup:
1. 删除代码里的 if 分支(保留新版,删旧版)
2. 删除 `lib/featureFlags.ts` 里的 flag 项
3. 删除生产/staging 的 env var
4. 跑一次 grep `ENABLE_NEW_REPORT_UI` 确认无残留引用

#### ❌ 不推荐:专门搭 LaunchDarkly / Unleash 这种 feature flag 系统

50 人内部用 + 单人维护 = overkill。**只有当 flag 数量超过 5 个、需要按用户灰度、需要 A/B 测试时才考虑**。

---

## § 6. 现有约定保留 + 微调

### 保留(不变)

- **Commit message 格式**:`<type>(<scope>): <中文描述>`
  - type:`feat` / `fix` / `chore` / `docs` / `refactor` / `perf` / `test`
  - scope:phase 编号(`p3-task1`)、模块名(`d2`)、或两者结合(`p3-auth`)
  - 例:`fix(d2): 治理术语漂移误报——扬子石化 325→21`
- **Co-Authored-By Claude**:`Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>`
- **历史 tag**:`p1-complete` / `p2-acceptance` 保留
- **中文 commit message**:保留(单人 + 中文用户场景)

### 微调(从本 commit 起生效)

| 项 | 老做法 | 新做法 |
|---|---|---|
| commit 推 master | 任何 commit 直接 commit master | 必须经过 feature/fix/hotfix 分支(纯 docs 例外) |
| 版本号 | 仅有 `pX-acceptance` 里程碑 tag | + 新增 semver tag(`vX.Y.Z`),双轨并行 |
| 部署 | (未上线,不适用) | P5 上线后强制走 § 3 五步 SOP |

---

## 附录:常用命令速查

### 分支操作

```bash
# 从 master 创建 feature 分支
git checkout master && git pull
git checkout -b feature/p3-nextauth

# 提交并推送
git add <files>
git commit -m "feat(p3-task1): 装 next-auth 依赖"
git push -u origin feature/p3-nextauth

# 合并回 master(在 feature 分支测试通过后)
git checkout master && git pull
git merge --ff-only feature/p3-nextauth   # 优先 FF,冲突时用 --no-ff
git push origin master
git branch -d feature/p3-nextauth         # 删本地分支
git push origin --delete feature/p3-nextauth   # 删远端分支(可选)
```

### Tag 操作

```bash
git tag -a v0.3.0 -m "P3 多用户支撑完成"
git push origin v0.3.0
git tag -l                       # 列所有 tag
git show v0.3.0                  # 看某 tag 详情
git checkout v0.3.0              # 切到某 tag(detached HEAD)
git checkout master              # 切回 master
```

### Bug 回退

```bash
# 找到要 revert 的 commit
git log --oneline -10
# revert(生成反向 commit)
git revert <bad-commit-hash>
# 或紧急回退到上个 tag(部署侧操作)
ssh prod "cd /app && git checkout v0.4.0 && pm2 restart"
```

### 查日志

```bash
git log --oneline --graph --all -20    # 看分支图
git log master..feature/xxx             # 看 feature 分支领先 master 的 commit
git log --since="2 weeks ago"           # 看近 2 周 commit
```

---

## 此约定如何更新

- 任何人(目前就是项目作者)发现约定不合用,直接改本文档 + commit
- 重大调整(比如改部署节奏 / 改分支命名)需在 commit message 里说明 "BREAKING-WORKFLOW: xxx" 警示
- 本约定文档自身的修改可直接 commit master(见 § 1 例外)

---

## 参考

- [Semantic Versioning 2.0.0](https://semver.org/lang/zh-CN/)
- [GitHub Flow](https://docs.github.com/en/get-started/quickstart/github-flow) — 本约定的灵感来源
- 项目 ROADMAP:[`docs/ROADMAP.md`](ROADMAP.md)
- 项目 PRODUCT 定义:[`docs/PRODUCT.md`](PRODUCT.md)
