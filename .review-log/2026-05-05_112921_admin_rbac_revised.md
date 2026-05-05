# admin 端再优化方案 — 修订版(RBAC 模型,弃 tab)

**会话时间**: 2026-05-05 11:29 (Asia/Shanghai)
**触发**: 用户反对上一版的"5 tab"设计,提出"按角色分派模块权限,管理员自己配权限"
**这一版**: 基于 RBAC(Role-Based Access Control) 重构,模块独立 + 权限矩阵 + 管理员可视化分派

---

## 第 1 部分: 为啥用户反对 5 tab 是对的

回顾我上一版方案的问题:

| 上一版"5 tab" | 用户的反对(隐含) | RBAC 方案 |
|---|---|---|
| 把所有内容塞进概览页 5 个 tab | 概览页变臃肿,每个 tab 实际是独立模块 | 每个模块独立路由 |
| 默认 view 按角色硬编码 | 角色和视图死耦合,新增角色要改代码 | 角色-权限-模块解耦,新增角色只是 DB 配置 |
| 5 个 tab 就 5 种内容 | 现实里同一个 PM 可能跨角色(总监 + 大区 PM 兼) | 一个用户可有多个权限叠加 |
| 权限隐式(role=director 才看得到 director tab) | 管理员没法调整 — 想给某个新人临时开"模块管理"权限做不到 | 权限可视化分派,admin 自己拖拽配置 |

**用户的洞察更工程化**:
- 不要把 UI 跟权限混淆
- 模块就是模块,谁能看由权限决定
- 权限不是写死的,是 admin 自己配的(企业内部需求,人员变动频繁)

---

## 第 2 部分: RBAC 模型设计

### 2.1 三层结构

```
User
  └── role (enum: 一个用户一个 primary role)
       └── RolePermission[] (一个 role 多个 permission)
            └── permission (字符串 key, 标识"能看 / 能改 哪个模块")
```

### 2.2 权限粒度: "模块入口" + "操作"

每个权限是一个字符串 key,语义清晰:

```
模块入口权限 (module:*) — 决定 sidebar 出不出现 + page route 能不能进
  module:overview            业务总览 (R1 默认)
  module:region              大区运营 (R2 默认)
  module:standards           标准模块管理 (R3 默认)
  module:onboarding          新人导览 (R4 默认)
  module:ops                 系统运维 (R5 默认)
  module:cases               项目案例库
  module:runlogs             运行日志
  module:samples             样本与回归
  module:roster              员工花名册
  module:users               用户管理
  module:llm                 AI 配置
  module:snapshots           配置快照
  module:usage               用量统计
  module:maintenance         数据维护

操作权限 (action:*) — 决定能改 / 能删 / 能导出
  action:user_create         创建用户
  action:user_delete         停用用户
  action:user_reset_password 重置他人密码
  action:llm_edit            编辑 LLM 配置
  action:llm_test            测试 LLM 连接
  action:case_export         导出案例 CSV
  action:runlog_export       导出运行日志 CSV
  action:maintenance_purge   执行 GC / 数据清理
  action:permission_manage   管理权限矩阵 (递归 — admin 自己用)
```

### 2.3 5 个内置角色 + 默认权限矩阵

不死写死 — 提供合理默认值,管理员可调:

| Role | 默认权限 (模块) | 默认权限 (操作) |
|---|---|---|
| **admin (R5 系统管理员)** | 全部 module:* | 全部 action:* (含 permission_manage) |
| **director (R1 总监)** | overview / region / standards / cases / usage | (只读,无 action) |
| **region_pm (R2 大区 PM)** | overview / region / cases / runlogs | case_export / runlog_export |
| **standards_pm (R3 标准化)** | overview / standards / cases / samples | (只读 cases) |
| **product_new (R4 新人)** | onboarding / cases (只读) | (无) |
| **product (旧 generic role)** | overview / cases / runlogs / standards | case_export |
| **presales (业务用户)** | (无 admin 入口) | (业务端权限另说) |

### 2.4 schema 改动

```prisma
enum Role {
  presales
  product           // 兼容旧值,默认归到 generic product
  product_new       // R4
  region_pm         // R2
  standards_pm      // R3
  director          // R1
  admin             // R5
}

model User {
  // ... 现有字段
  role     Role
  region   String?  // 关联 EmployeeRoster.department 顶级 (R2 必填,其他可选)
}

model RolePermission {
  id         String   @id @default(cuid())
  role       Role
  permission String   // "module:overview" / "action:llm_edit" 等
  granted_at DateTime @default(now())
  granted_by String   // user.id

  @@unique([role, permission])
  @@index([role])
}
```

**为什么不做 UserPermission(单用户细粒度)**:
YAGNI — 50 人公司,role 级粒度够。要给某人特殊权限,改他的 role 即可。
等真有需求再加 UserPermission overlay。

---

## 第 3 部分: 实施分阶段

### Phase 1 — RBAC 基础设施(Sprint 1, S+M 工作量)

#### 1.1 schema 扩展(M)
- migration: 加 `Role` enum 新值 + `User.region` + `RolePermission` 表
- seed: 写入 5 个角色的默认权限矩阵

#### 1.2 后端权限校验(M)
- `lib/platform/auth.ts` 加 `requirePermission(key: string)` helper:
  - 返回 `{ ok: true, session }` 或 `{ ok: false, response: 403 }`
  - 内部查 session.user.role → RolePermission(缓存到 jwt.permissions 数组)
- 替换所有 admin route 的 `requireAdmin()` → `requirePermission("module:xxx")` 或 `requirePermission("action:xxx")`
- middleware.ts 路由拦截升级:不只是 `/admin/*` 必须 admin,而是按路径 → 权限映射

#### 1.3 前端 sidebar / 页面入口动态(S)
- 把 session.user.permissions 传到 client
- AdminSidebar 按 permissions 动态显隐每个 menu item
- 每个 admin page.tsx SSR 时校验 permission,不通过重定向 /admin

**接受标准**:
- 改完后,默认权限矩阵 = 当前 admin 全开,行为不变
- 给某个 user 改 role=director,他登录只看到 overview/region/standards/cases/usage 5 项
- admin 改 role=region_pm,只看到 region/cases/runlogs 3 项

---

### Phase 2 — 权限管理 UI(Sprint 1 末)

#### 2.1 /admin/permissions 页(M)
admin 专用,展示权限矩阵:

```
┌─────────────────┬───────┬──────────┬──────────┬─────────────┬──────────┬──────┐
│  权限 / 角色    │ admin │ director │ region_pm│standards_pm │product_new│presales│
├─────────────────┼───────┼──────────┼──────────┼─────────────┼──────────┼──────┤
│ module:overview │  ✓    │  ✓       │  ✓       │  ✓          │          │      │
│ module:region   │  ✓    │  ✓       │  ✓       │             │          │      │
│ module:standards│  ✓    │  ✓       │          │  ✓          │          │      │
│ module:cases    │  ✓    │  ✓       │  ✓       │  ✓          │  ✓       │      │
│ ...             │       │          │          │             │          │      │
│ action:llm_edit │  ✓    │          │          │             │          │      │
│ ...             │       │          │          │             │          │      │
└─────────────────┴───────┴──────────┴──────────┴─────────────┴──────────┴──────┘
[保存] [恢复默认]
```

- 复选框矩阵,admin 点格子勾选/取消
- 必须保留 admin 自己 action:permission_manage,否则锁死 (UI 强制)
- 提交时 diff,只 INSERT/DELETE 变化的行
- 全部记到 `RolePermissionAuditLog` 表(审计)

**工作量**: M (1 页 + 1 个 PATCH route)

---

### Phase 3 — 在 RBAC 之上做多角色 dashboard(Sprint 2)

新建 5 个独立模块页:

#### 3.1 `/admin/overview` — 业务总览(总监 + 大区 PM 都看)
- 顶部加时间切换器(本周/本月/本季/本年/自定义)
- 加大区过滤器(可空,空 = 全公司)
- KPI: 总检测 / 活跃用户 / 采纳率 / 模块覆盖率
- 团队最常错 TOP 10
- 团队进步曲线(本月 vs 上月)

#### 3.2 `/admin/region` — 大区运营(R2 主用)
- 必选大区下拉(R2 默认锁到自己 user.region)
- 该大区上周 / 上月 KPI
- 大区下售前个人排名
- 大区横向对比 bar

#### 3.3 `/admin/standards` — 标准模块洞察(R3 主用)
- 升级现有 /admin/standard-modules
- 加: 模块覆盖率 / 引用 TOP 10 / 待审 PatternCandidate 数 / 模块反向溯源

#### 3.4 `/admin/onboarding` — 新人导览(R4 主用)
- 4 课静态内容 + 动态拉数据
- 推荐 5 高分 case / 团队最常错 TOP 5 + 改写示例
- 完成进度 (User.onboarded_at)

#### 3.5 `/admin/ops` — 系统运维(R5 主用)
- 把当前概览页的 P50/P95/失败率/系统状态卡迁过来
- 加: 慢查询 / 错误聚合(未来集成 Sentry)

#### 3.6 `/admin` 改成"路由分发器"
- 不再是固定概览
- 根据 user.role / permissions 跳到该用户的"主入口":
  - admin → /admin/ops
  - director → /admin/overview
  - region_pm → /admin/region
  - standards_pm → /admin/standards
  - product_new → /admin/onboarding
  - product (legacy) → /admin/overview

**工作量**: L (5 个新模块 + 1 个分发逻辑)

---

### Phase 4 — 多维过滤通用组件(贯穿)

#### 4.1 `<RegionFilter>`(S)
顶栏 / 模块顶部,值同步到 URL ?region=xxx
- region_pm 自动锁到 user.region(不可改)
- 其他角色可选

#### 4.2 `<TimeRangePicker>`(S)
顶栏 / 模块顶部,值同步到 URL ?range=...
- 预设: 本周 / 本月 / 本季 / 本年 / 自定义
- 默认按 page 偏好(overview 默认本月,region 默认本周)

#### 4.3 各模块 SSR query 集成
所有 KPI / 聚合查询接收 `region` + `range` 参数

**工作量**: M

---

## 第 4 部分: 跟用户原话对齐

> "按不同角色分派不同模块查看权限不就好了吗?然后各模块的权限可以由系统管理员自己分派"

**对齐点**:
- ✅ "按角色分派模块" → RolePermission 表 + module:* 权限粒度
- ✅ "各模块的权限" → 权限按模块切片,不混在一起
- ✅ "系统管理员自己分派" → /admin/permissions 页矩阵编辑器
- ✅ 不做 tab → 每个模块独立路由
- ✅ 默认按 role 跳到主入口

---

## 第 5 部分: 跟之前所有 critique 的整合

整合后**真正核心 P0 = 4 件事**(不再是 5 件):

| | 内容 | 跨端 | 工作量 |
|---|---|---|---|
| **核心 1: RBAC 基础** | role 扩展 + RolePermission 表 + requirePermission helper + sidebar 动态 + 权限管理 UI | admin | Sprint 1 (~M+L) |
| **核心 2: 多维过滤** | RegionFilter + TimeRangePicker + 现有模块集成 | admin | Sprint 1 末 (M) |
| **核心 3: 5 模块独立页** | overview / region / standards / onboarding / ops + 路由分发 | admin | Sprint 2 (L) |
| **核心 4: 采纳率 + 个人化反馈** | 已确定的 #A + #C(业务端 + 跨端 KPI) | 全栈 | Sprint 2-3 (M+M) |

之前提的 #B 拆分 PM 仪表板 → 被 RBAC 自然解决(不同角色看不同入口)。
之前提的 #M1 5-tab → 替换成 #3.1-3.5 5 模块页(独立路由)。
之前提的 #M11 角色细分 → 已经在核心 1 里了。

---

## 第 6 部分: 醒来 3 选项

### ① 认可整体方向 → 启动 Sprint 1

我直接做:
1. schema migration: Role enum 扩 + User.region + RolePermission + 默认权限 seed
2. requirePermission helper + middleware 路由权限拦截
3. AdminSidebar 按 permission 动态显隐
4. /admin/permissions 矩阵编辑页

完成后,**当前所有现有功能行为不变**(admin 默认全开),但 framework 就位,后面随时可加新角色。

### ② 先做最小 RBAC + 大区过滤(不做角色 dashboard 5 模块)

只做 Phase 1 + Phase 4(权限 framework + 多维过滤),不做 Phase 3 的 5 模块页。
现有概览页继续用,但加上"大区+时间"过滤器。

更稳健的选择 — 1 个 Sprint 能交付。

### ③ 先做权限管理 UI 单点(锚点验证)

只做 /admin/permissions 矩阵编辑页 + 5 内置角色 + 默认值,但不切换现有 admin 的实际权限校验。
这是"演示版" — 让你先看看权限管理 UI 啥样,再决定真的 rollout。

---

## 第 7 部分: 几个潜在坑(诚实告知)

1. **现有 admin 路由全是 `requireAdmin()`** — 改成 `requirePermission(key)` 涉及 26 个 route 文件,每个要确定该用哪个 permission key。映射要小心(如 `/api/admin/llm/*` 应该是 `module:llm` + `action:llm_edit`,不能简单一刀切)。

2. **JWT 里塞 permissions 数组** — 用户权限变了之后,要等他重新登录才生效。要么 JWT 不缓存(每请求查 DB,慢)、要么短 TTL + 登录时刷新(权宜)、要么用 session.lookup(NextAuth 不直接支持)。**推荐**: JWT TTL 设 1 小时,权限改动后用户最多等 1 小时生效;实在着急可让用户重新登录。

3. **/admin/permissions 自杀风险** — admin 把自己的 action:permission_manage 取消勾选 = 锁死。UI 必须 prevent 这个(类似 UserTable 的 SELF_GUARD)。

4. **legacy User.role="product"** — 已经存在的 product 用户,默认归到哪个新角色? 推荐: 全部保留 "product",权限默认等于 director(给 PM 看的最多权限),后续 admin 在 /admin/users 给某些手动改成 region_pm / standards_pm 等细分角色。

---

## 第 8 部分: 写在最后

你这个反对**抓住了核心**:
- UI 不应该硬编码角色
- 权限应该可配置
- 模块独立 > 内嵌 tab

按这个方向重做,这工具的 admin 端就有了**生长能力** — 未来加新角色 / 新权限 / 新模块,只是 DB 配置 + 加一个路由,不需要改 UI 框架。

醒来选 ①/②/③ 我就开干。
