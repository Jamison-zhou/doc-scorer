# 6 份外部调研综合 + 再设计提案

**会话时间**: 2026-05-05 13:32 (Asia/Shanghai)
**输入**: 6 个独立 Sonnet Agent 的行业调研 (R1-R6),每个 2500-3000 字,基于真实业界案例
**方法**: 跨调研交叉对照 → 找业界共识 → 找业界踩过的坑 → 给本产品的可执行建议

---

## Part 1 — 6 份调研的"共识层"(都说对的)

把 6 份独立 agent 的结论交叉对照,**至少 3 份重复出现的判断 = 业界共识**:

### 共识 1: **建议 ≠ 数据,要分级 + 限量**
- **R1**: Grammarly 因建议数量无上限导致 "suggestion fatigue"
- **R3**: 超过 20 条建议 → 用户直接 dismiss all;首屏只露 Top 5 Critical
- **R4**: 仪表盘指标超过 5-7 个 → 用户忽略或焦虑
- **R5**: 5-7 KPI 上限是行业铁律,30+ 维度 = 装饰

→ **本产品行动**: 业务端报告页严格分级,首屏 Top 5;admin 仪表盘 ≤5 KPI;砍掉所有"装饰指标"。

### 共识 2: **采纳率追踪是教育导向产品的核心,但严格 hash 必翻车**
- **R1**: Grammarly Business 团队级 acceptance rate 是业界少有真闭环;但用户手动改写无法捕获,真实采纳率被低估
- **R3**: GitHub 用 "issue 在 merge 前是否消失"做硬指标;严格 hash 翻车;推荐**模糊语义匹配 70% 阈值 + 问题特征检测**
- **R4**: 进步感寄生在内容里 — Khanmigo "你自己想通了"比系统奖励更有效

→ **本产品行动**: #C 采纳率追踪算法用 fuzzy 70% + finding category 特征,不要内容 hash。展示用"上次 N 个问题,本次解决 M 个"陈述句,不要徽章。

### 共识 3: **教官风 = 对事不对人 + 客观第三方语言**
- **R1**: 飞书/钉钉证明中国市场接受教官风的前提是 AI 表现"专业权威"
- **R3**: 教官风公式 = `[问题定性] → [具体改写]`,陈述事实 + 给出动作,不批判不鼓励
- **R4**: SonarQube/Hemingway 用客观等级 (A/B/C/D 或颜色) 作"第三方",接受度最高;红线是个人数据公开

→ **本产品行动**: 改写建议 microcopy 改成"[维度]: 缺 [具体项],依据: [评分标准]"两段式;不用"哦/呢/～";级别变化 (C→B) 比分数微变 (58→62) 更有成就感。

### 共识 4: **角色拆模块要慎重,filter + tab 优先**
- **R2**: 50 人 4 角色 = Pattern C 动态 sidebar + API 鉴权,不要矩阵 UI
- **R5**: HashiCorp 删 80% Dashboard 后决策更快
- **R6**: 拆模块需"数据集/操作流/权限"三者至少 2 项不同,否则 filter 够;< 50 DAU 都用 filter

→ **本产品行动**: **大区运营、新人导览已删 ✓**。剩余 5 角色独立页 (overview/region/standards/onboarding/ops) 应该塌缩成 1 个总览页 + filter。

### 共识 5: **小团队反对个人排行榜,匿名也无效**
- **R1**: Grammarly 后台只看聚合,不看个人明细
- **R4**: SonarQube PR @点名翻车;< 50 人团队匿名能反推身份
- **R5**: Meta Claudeonomics 排行榜被关;NYU/Columbia 研究 — 协作文化下排行榜降绩效

→ **本产品行动**: **删 admin/usage 用户排名表 / 大区横向对比 / 个人维度排名**。比模块可以,比人慎用。改用"行业基准"替代"团队内对比"。

### 共识 6: **权限矩阵 UI 是过度设计**
- **R2**: Stripe / Vercel / GitHub 都不暴露 checkbox 矩阵,用"角色包"。Salesforce 矩阵从 3 个 profile 膨胀到 47+200,无人能搞清。Workday 早期"疲劳点击"导致大量误授全权限。
- **R6**: 50 人内部工具,硬编码 3-4 角色清单 ROI 比矩阵 UI 高 100 倍

→ **本产品行动**: **回退权限矩阵 UI**。/admin/permissions 矩阵编辑器删,改成"4 角色权限对照表 (只读)"+ 在 /admin/users 给每个用户选角色就行。代码里 `DEFAULT_PERMISSIONS` 就是真相源。

### 共识 7: **知识库/案例库的失败原因是没 Owner + 没清理触发**
- **R1**: Highspot/Seismic 通过"使用频率元数据"决定模块维护优先级
- **R5**: Confluence 12 个月未访问自动归档;同主题 2 版本 → 信任崩塌;GitLab DRI 机制
- **R6**: Notion 6 个月后变"迁移遗留物的仓库"

→ **本产品行动**: 项目案例库加 `last_accessed_at` + Owner 字段;6 个月未访问的案例自动标"归档候选";标准模块加"使用次数"统计页。

---

## Part 2 — 6 份调研指出的"反 pattern"(本产品已经踩或将踩的坑)

### Pattern 已踩 ❌ (需要回退)

| 坑 | 调研出处 | 现状 | 应做 |
|---|---|---|---|
| 权限矩阵 UI 暴露 checkbox 给 admin | R2 / R6 共识 | /admin/permissions 矩阵编辑器在用 | **删矩阵编辑器,改"角色对照只读表"** |
| 5 角色独立模块 | R6 / R2 / R5 | overview/standards/ops 还在,region/onboarding 已删 ✓ | 进一步合并 overview + ops + standards 入"管理后台"主页 |
| 用户排名表 | R4 / R5 | /admin/usage Top 50 表 | **删个人排名,改"团队聚合 + 行业基准"** |
| 大区横向对比 | R5 / R4 | region 页已删 ✓ | 已 OK |
| 平铺 30+ 指标 | R5 / R4 | usage 页/概览页有大量 KPI | **塌缩到 5 KPI 上限** |
| 概览强制跳子页 (路由分发器) | R2 | 已删 ✓ | 已 OK |

### Pattern 即将踩 ⚠️ (设计中或待做)

| 坑 | 调研出处 | 风险 |
|---|---|---|
| 团队周报邮件 (Sprint 4 backlog) | R5: 内部周报打开率 < 25%,周五发周一才看 | **改 Slack/钉钉 3 行摘要 + 链接,而不是邮件** |
| Weekly Insights 类邮件 (#A 个人反馈方向) | R4: Grammarly 是行业最佳,但前提"每封都有专属洞察";否则用户屏蔽 | **频率 ≤ 月度,内容必须含"建议改进方向"** |
| 个人 PatternPanel 公开化 | R4: 个人数据进协作流是红线 | **保持只在 /me 个人页,绝不挂到 admin** |
| 内容 hash 算采纳率 (#C) | R3: 严格 hash 翻车 | 已用 fuzzy 70% ✓ |
| 用 issue.id 做 join key (#7 版本对比) | R3: pipeline 重生成 ID 跨版本不稳定 | 已改用 detector + scope + affected_seqs + message[0..80] hash ✓ |

---

## Part 3 — 业界没做但本产品该做的"真实空白"

R1 直接指出: "**业界没有产品真正实现"建议 → 采纳 → 行为改变 → 再评估"的教练闭环,这是真实的市场空白**"。

本产品如果做得对,可以是:
1. **采纳率追踪 + 个人 TOP 错误 + 改进建议**三件套形成闭环 (#A + #C 已做,需要打磨)
2. **教官风的中文 microcopy**: 业界 R3/R4 调研都没有真正中文化的范例 — 我们可以做出来

---

## Part 4 — 重新设计提案 (基于业界证据)

### 4.1 立即回退的过度设计 (本周做)

#### A. 删 /admin/permissions 矩阵编辑器
**证据**: R2 (Stripe/Vercel/Workday 都不暴露 checkbox)、R6 (50 人 ROI 100 倍差)
**做法**:
- 删 `/admin/permissions` 页 + `/api/admin/permissions` 路由 + `PermissionMatrix.tsx`
- `DEFAULT_PERMISSIONS` 字典作为真相源,代码 PR 改而非 UI 改
- 在 `/admin/users` 每个用户行加"角色"下拉 (4 选项: admin/director/pm/presales),够了
- 加一个**只读**的"权限对照表"页(供 admin 参考各角色能看啥),但不能编辑

**收益**: 删 ~500 行代码 + 1 个表 (RolePermission, RolePermissionAuditLog) + 1 个 API,认知负担降 80%。

#### B. 5 角色独立模块塌缩到 1 个 + filter
**证据**: R5 (HashiCorp 删 80% dashboard)、R6 (DAU < 50 都用 filter)
**做法**:
- /admin/overview 升级成"管理后台主页",把 ops 的"系统状态卡"移到这页底部
- 删 /admin/ops (合并入 overview 底部)
- 删 /admin/standards (并入现有 /admin/standard-modules,加洞察 tab)
- /admin (根) = overview (现在 admin 概览仍然存在,合并这两个)

**结果**: admin 区从 5 个角色化模块 → 1 个 overview + 现有功能模块 (case/runlog/users/llm/...)

#### C. 删 admin/usage 个人排名表
**证据**: R4/R5 (个人排行榜抵触)
**做法**:
- 保留"按检测阶段统计 token" (运维口径)
- 删"按用户排名 TOP 50" 整张表
- 改成 4 张行业基准卡 (本月检测 / 平均 issue / 模块覆盖 / 趋势方向)

### 4.2 优化教官风落地 (本月做)

#### D. AI 评审 microcopy 全面教官化
**证据**: R3/R4 microcopy 公式
**做法**:
- 改 `lib/domain/aggregator.ts` 的 issue.message 模板:
  - 旧: "建议补充 XXX"
  - 新: "[需求背景] 缺少受众规模和业务优先级"
- 改 `IssueItem` 的标签:
  - 旧: "高/中/低"
  - 新: "扣 X 分 / 依据: 标准 §3.2"
- 删 issue.message 里所有"建议可以考虑..."等软化词
- 删 holistic_report 综述里的鼓励语 ("总体来说还不错"等)

#### E. 报告页首屏 Top 5 Critical
**证据**: R3 共识
**做法**:
- ReportView 默认折叠 mid/low severity issues
- 首屏只展示 high severity Top 5 + "另有 N 条建议"折叠按钮
- 用户主动展开才看其他

#### F. 进步感: 级别跃迁 > 分数变化
**证据**: R3/R4 共识
**做法**:
- AdoptionBadge (#C) 加视觉语言:
  - 采纳率 ≥80% → "你这次明显改进了" (绿)
  - 50-80% → "改了一半,继续" (橙)
  - <50% → "上次的建议还没改" (红警告)
- /me 的 PatternPanel:把"hit_count 数字"换成"严重度等级 (A/B/C/D)"

### 4.3 知识库防墓地化 (下个月做)

#### G. ProjectCase 加 Owner + last_accessed_at
**证据**: R5 共识
**做法**:
- schema 加 `ProjectCase.owner_id` (默认 = creator) + `last_accessed_at`
- 6 个月未访问自动标"archived" 状态
- /admin/cases 默认筛选过滤 archived,可手动展开

#### H. 标准模块加"使用次数"统计 + Owner
**做法**:
- StandardModule 加 `usage_count` (引用次数) + `owner_id`
- /admin/standard-modules 顶部加排序,把"低使用 + 旧" 模块标红推动 R3 review

### 4.4 已做对的 (业界证据支持)

| 已做 | 业界证据 |
|---|---|
| #1 复制套用 plain + html 双 mime | R3 (一键 apply 摩擦最小) |
| #7 版本对比 已解决/仍在/新引入 三类 | R3 (PaperPal 同款 issue lifecycle) |
| #19 D0+D1 并行 | R5 (信号过滤先于展示) |
| #25 GC 二次确认 | R2 (高危操作必要) |
| #16 advisory lock 配额 | 通用 |
| #14 中键打开 | 通用 |
| #9 全局搜索 ⌘K | R2 (GitHub 同款) |

---

## Part 5 — 业界视角的"一句话结论"

> **本产品当前的核心问题不是缺功能,而是过度设计**。
> 
> 6 份独立调研的共识: 50 人内部工具应该**硬编码角色 + 单仪表盘 + 严格分级建议 + 个人数据私有 + 知识库 Owner 制**。
> 
> 当前已有的功能 (复制套用 / 版本对比 / 全局搜索 / RBAC 基础) 是对的;过度的设计 (权限矩阵 UI / 5 个独立模块 / 用户排名表) 是要回退的。
> 
> 业界真实空白是"建议 → 采纳 → 行为改变 → 再评估"教练闭环,本产品的 #A 个人反馈 + #C 采纳率追踪正在做这件事 — 这是值得继续投入的差异化方向。

---

## Part 6 — 推荐 Sprint (2-3 周)

### Sprint 1 (本周): 砍过度设计
- [ ] 删 /admin/permissions 矩阵 UI,改硬编码角色 + 只读对照表
- [ ] /admin/usage 删用户排名表
- [ ] /admin/overview 合并 ops 入底部
- [ ] 删 /admin/standards (并入 /admin/standard-modules tab)

### Sprint 2 (下周): 教官风落地
- [ ] microcopy 全面改造 (issue / holistic / panel 全用"[维度]: 描述,扣 X 分,依据 §x.x"格式)
- [ ] 删所有"哦/呢/～"软化词
- [ ] ReportView Top 5 Critical 首屏
- [ ] AdoptionBadge 三色 + 文案教官化

### Sprint 3 (再下周): 知识库防墓地
- [ ] ProjectCase 加 owner + last_accessed_at + 自动归档
- [ ] StandardModule 加 usage_count + 低使用排序
- [ ] (可选) 周报 → Slack 摘要 (替代邮件)

---

## 一句话给醒来的你

外部 6 个独立调研员一致认为: **你直觉对了** — 我之前做的 RBAC 矩阵 UI / 5 模块 / 大区运营 / 个人排名,都属于业界已知反 pattern。该砍。

剩下应该继续做的是: **教官 microcopy 中文化** (业界空白) + **采纳率追踪 + 个人改进建议** (Grammarly 都没做透)。

3 个 Sprint 做完,本产品能从"工具堆"变成"真正贴合 50 人内部教官导向"的产品。
