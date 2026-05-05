# R2 RBAC + 多角色仪表板调研

> 调研日期: 2026-05-05 | 场景: 50 人内部 SaaS，4 固定角色 (admin / director / pm / presales)

---

## 业界 RBAC 设计对照

### Linear
三层结构：Workspace-level（Admin / Member / Guest）+ Team-level（Team Owner / Member）+ 私有 Team 可见性屏蔽。
**关键设计决策**：不提供自定义角色（Free/Pro），Enterprise 才开放。全局模型保持极简，把复杂度下推到 Team 边界内。2025 年新增 Team Owner 可管理本 Team 的标签、模板、成员，进一步分权而不扩大全局 admin 集合。

### Stripe
7 个固定角色：Administrator、IAM Admin、Developer、Analyst、Support Specialist、Refund Analyst、View Only。每个角色对应一组预设权限，**不提供逐项 checkbox**。IAM Admin 是专用"权限管理员"角色，可邀请/删除成员、分配角色，但无法触碰支付/账单配置——职责隔离（SoD）做到角色粒度。Administrator 无法删除默认银行账户或变更账户 owner，这是硬编码的"防自杀"保护。

### GitHub Enterprise
5 层仓库角色（Read / Triage / Write / Maintain / Admin）+ 组织角色（Owner / Member / Billing Manager / Security Manager）+ Enterprise-level Owner。Custom Organization Roles（Enterprise Cloud 功能）允许将部分管理权限单独授予自定义角色，而不必给完整 Owner 权限。**UI 呈现**：Settings 页面按功能分区（Members、Repositories、Security、Billing），每个分区独立管理，不是一张大矩阵表。

### Vercel
Team 层面的角色（Owner / Member + Extended Permissions），Enterprise 支持 Access Groups（把多个项目打包，对特定成员组授予同一访问级别）。设计亮点：**按"项目集合"而非逐项目授权**，从而把 N×M 矩阵压缩为更可管理的 Group 维度。

### 共性规律
- 所有产品都从 3-5 个固定角色出发，Enterprise 才引入自定义。
- 无一产品对普通客户暴露原始 permission checkbox 矩阵；全部以"角色包"形式呈现。
- 职责分离（SoD）是固定设计，不可配置（如 Stripe 的 IAM Admin 不能改钱）。

---

## 仪表板分发的 4 种 pattern + 各自适配场景

| Pattern | 代表产品 | 原理 | 适合场景 |
|---------|---------|------|---------|
| A: 单页 Tab 切换 | Linear Insights, Notion | 同一页面内分 tab，用户主动选择视角 | 角色间视图高度相似，切换频繁；≤5 个 tab |
| B: 角色路由 (登录后自动跳转) | Stripe Connect, PagerDuty | 后端判断角色 → 重定向到对应首页 | 角色差异极大，互相无需感知对方视图 |
| C: 动态 Sidebar（按权限隐藏菜单项） | GitHub Org Settings, Vercel | 同一 shell，sidebar 按角色过滤菜单 | 大多数功能共用，少数模块仅某角色可见；最常见方案 |
| D: 独立 Portal | Salesforce Sales/Service/Marketing Cloud | 完全隔离的入口和体验 | 5000 人企业、不同业务线；维护成本极高 |

**50 人内部工具推荐：C（动态 Sidebar）为主，局部 B 辅助**

- presales 登录 → 自动落到"我的案例"页（Pattern B 的小剂量应用）。
- admin / pm / director 进入同一 shell，sidebar 按角色动态渲染。
- 不做 tab 切换（视图差异太大，tab 会变成 4 个 tab = 4 个页面，等同于 C）。
- 绝对不做 D（维护成本是 4×，50 人团队无法支撑）。

---

## 权限矩阵 UI 的真实案例 (good vs bad)

### Good: 角色包 + 逐条对比表（只读）
Stripe 和 Vercel 的做法：Admin 界面展示的是**角色选择器**（下拉或 radio），旁边附一张"角色能力对比表"供参考，但操作永远是"选角色"，不是"打 checkbox"。用户认知负担低。

### Good: 结构化分区而非全局矩阵
GitHub Enterprise 把权限拆成独立分区（Members/Repos/Security）分别管理。每个分区 UI 简单，不需要用户理解整个 N×M 关系。

### Bad: Salesforce Profile + Permission Set 叠加
Salesforce 有 360+ 个系统权限，profile 和 permission set 可以叠加。导致：
- IT 管理员要维护一张数百列的 Excel 才能搞清某用户实际权限
- "all or nothing" 权限经常被选中，因为精细配置太耗时
- 离职员工的 permission set 积累多年，没人敢删（怕影响其他人）

### Bad: SAP 角色继承链
SAP SuccessFactors Role-Based Permissions（RBP）支持深层继承。现实问题：某 HR 角色继承了 5 层后，实际权限集无人能口算，IT 出 incident 时只能逐层追溯，平均解决时间数小时。

### "防自杀"设计
- **Stripe**：Administrator 角色不可由自己降权，需另一个 Administrator 操作。
- **Google Workspace**：移除最后一个 Super Admin 时，UI 强制提示"先指定新的 Primary Admin"。
- **通用模式**：后端校验"操作后是否还剩至少一个 admin"；前端灰显"当前登录用户自身的角色下拉"；二次确认弹窗写明影响范围。

### 变更审计
Stripe、GitHub Enterprise 均有 Audit Log，记录"谁在什么时间改了谁的角色"。变更预览（"此操作将移除 X 的 Y 权限"）在 Vercel 的 Access Group 变更中出现，属于高危操作前的必要确认。

---

## 关键反 pattern（业界翻车案例）

1. **Permission Explosion（Salesforce）**：从 3 个 profile 开始，3 年后膨胀到 47 个 profile + 200 个 permission set 组合。没有一个人清楚全局状态。解法：定期 RBAC audit，强制角色数量上限。

2. **角色继承权限泄漏（通用）**：Support Manager 角色继承 Support + Admin，攻击者拿到 support 账号即获得 admin 权限。Kubernetes RBAC 有记录在案的类似特权升级漏洞。解法：继承链深度不超过 2 层；不用继承，改用"权限集合并"。

3. **UI-only RBAC（内部工具常见）**：前端隐藏菜单，但 API 未做鉴权。用户直接调接口绕过。教训：RBAC 必须在 API 层生效，UI 隐藏只是 UX 辅助。

4. **过度动态化（内部工具反向翻车）**：某中型企业把内部审批系统做成动态权限引擎（可配置任意 action/resource/condition），结果 IT 管理员不会用，业务每次调整权限要提 IT ticket 等 3 天。最终回退到 4 个硬编码角色。

5. **checkbox 矩阵认知失败**：测试证明，超过 20 行的 checkbox 矩阵用户会随机勾选（"疲劳点击"），或直接全选。Workday 早期管理界面因此有大量"不小心开了全权限"事件。

---

## 对 50 人内部场景的最简方案（10 项建议）

1. **硬编码 4 角色**，不做自定义角色引擎。角色定义写在代码 enum，变更走 PR。
2. **仪表板用 Pattern C**（动态 Sidebar），presales 登录额外做 B 式首页重定向。
3. **不暴露 checkbox 矩阵给 admin**；改用"角色权限预览表（只读）+ 角色选择器（可写）"。
4. **每个模块入口的读/写权限分开控制**，但以角色包形式呈现，不逐项配置。
5. **防自杀保护**：后端强制"至少保留一个 admin"；前端灰显自身角色操作。
6. **变更需二次确认弹窗**，明确说明"此操作影响用户 X 的 Y 访问"。
7. **写 Audit Log**，至少记录 who/when/what，无需复杂 SIEM，写数据库 table 即可。
8. **API 层必须鉴权**，UI 隐藏只是体验辅助，不作为安全边界。
9. **不做角色继承**；如需"pm 有 presales 的所有权限"，用显式权限合并，不用 extends。
10. **暂不需要 ABAC**；等到出现"同一角色在不同条件下需要不同权限"时再引入（如跨部门数据隔离），目前场景不满足。

---

## 一句话结论: RBAC 该多复杂?

> 50 人、4 固定角色的内部工具：**硬编码角色 + 动态 Sidebar + API 层鉴权**，复杂度到此为止——任何更动态的权限引擎都是为将来的假设需求买单，而你会在今天为它付出维护成本。

---

*参考来源*
- Vercel RBAC Docs: https://vercel.com/docs/rbac
- Vercel Extended Permissions: https://vercel.com/docs/rbac/access-roles/extended-permissions
- Stripe User Roles: https://docs.stripe.com/get-started/account/teams/roles
- GitHub Org Roles: https://docs.github.com/en/organizations/managing-peoples-access-to-your-organization-with-roles/roles-in-an-organization
- Linear Members & Roles: https://linear.app/docs/members-roles
- WorkOS: Multi-tenant permissions (Slack/Notion/Linear): https://workos.com/blog/multi-tenant-permissions-slack-notion-linear
- Frontegg Access Control Matrix: https://frontegg.com/blog/access-control-matrix
- Salesforce Security Challenges: https://entro.security/blog/salesforce-access-security-risks-and-solutions/
- Aptive: Ineffective RBAC: https://www.aptive.co.uk/blog/what-is-ineffective-role-based-access-control/
- createbytes.com: Multi-Role UX 2026: https://createbytes.com/insights/designing-ux-for-multi-role-platforms
