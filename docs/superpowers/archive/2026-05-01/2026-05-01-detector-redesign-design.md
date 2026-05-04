# Detector Redesign — 从「评分系统」到「缺陷检测器 + 多用户云端工具」

**Spec 状态**: v1.0 — 待 reviewer 审查
**作者**: doc-scorer-local
**日期**: 2026-05-01
**前序工作**:
- [2026-04-30 A3 重设计](2026-04-30-doc-scorer-a3-redesign-design.md)
- [2026-05-01 audit_table 重设计](2026-05-01-audit-table-redesign-design.md)（已 merge 至 master `09fa419`）

---

## 0. 摘要（TL;DR）

本重设计**整体推翻**当前 doc-scorer 的"评分 + 等级"产品定位与本地单人使用形态，重建为**面向公司内部 50 人的多用户缺陷检测云服务**。

### 决策一览

| 维度 | 旧 | 新 |
|---|---|---|
| 产品定位 | 售前需求确认单评分系统（0-100 分 + S/A/B/C 等级 + 4 维雷达图） | 售前需求确认单**缺陷检测器**（仅输出问题清单，无分数） |
| 核心承诺 | "S 级转研发 / C 级退回重填" | "同一份文档跑 N 次，issues 清单几乎一致" |
| 检测引擎 | 单次大 LLM 调用（prompt 持续膨胀，漏报严重） | 代码主导（7 个机械 detector）+ LLM 辅助（D3 闭环 + 抽取 + 改写填空） |
| 输出形态 | 评分卡片 + 雷达图 + issues 列表 | 全局警告区 + 按需求分组 + 严重度（高/中/低）排序 |
| 部署形态 | 本地 npm run dev | 云服务器 + Docker + PostgreSQL，公司内 50 人并发 |
| 用户体系 | 无（单机） | 邮箱密码登录、`presales`/`product`/`admin` 三角色 |
| 管理端 | 仅一个 runlog 列表页 | M0-M8 九大模块（用户/日志/字典/LLM/样本/健康度/快照/用量/维护） |
| 复评流程 | rescore "全部采纳重新评分" | **整体砍掉**（无分数即无复评） |

### 不在本次范围

- 产品端（v2，仅预留路径与类型扩展点）
- 多组织/多租户（v2+）
- 钉钉/企业微信/飞书 SSO（评估后砍）
- 多语言、移动端原生 App、API 开放给外部

### 历史背景

8 次跑同一份国电南瑞 docx，分数 12 / 58 / 70 / 76 / 78 / 82 / 12 / 12，跨度 70 分。这不是"调参能修"的问题——单次大 LLM 调用在 9 需求 × 13 项检查清单 ≈ 122 行结构化输出下接近注意力上限，prompt 加约束已趋零收益。需要从产品定义层面重新对齐。

---

## 1. 用户与角色

### 1.1 用户场景（业务端）

| 场景 | 工具响应 |
|---|---|
| 售前 A 写"标题 200 人，描述 200 条订单" | D1 数值/量纲一致性 → 高严重度 issue |
| 售前 A 第 3 条写"用户类别"，第 7 条写"人员类别" | D2 术语漂移 → 中严重度，进**全局警告区** |
| 售前 A 写"系统自动审批"但没说怎么触发、不通过怎么办 | D3 逻辑不闭环（LLM）→ 高严重度 |

### 1.2 角色定义

| 角色 | 数量 | 业务端权限 | 管理端权限 |
|---|---|---|---|
| `presales` | ≤ 50 | 上传文档 + 看自己的检测报告与历史 | ✗ |
| `product` | ≤ 50（与 presales 共享 50 配额） | 同 presales（**权限等同**，仅作标签区分以便统计） | ✗ |
| `admin` | 2-3 | 全部业务端权限 + 看全员报告 | 全部模块 |

**说明**：v1 砍掉"product 看团队"特权（避免引入 Team 模型）。`product` 标签的存留价值是 M5 健康度看板可按角色聚合统计、M0 用户管理可按角色筛选。所有数据模型预留 `org_id` 字段（默认 NULL）给 v2 多组织扩展。

### 1.3 容量目标

| 指标 | 目标 |
|---|---|
| 业务端注册用户 | ≤ 100（含 presales + product + admin） |
| 业务端并发在线 | 50 |
| 业务端并发"正在检测中" | 10（其余排队） |
| 管理端并发 | 3 |
| 单次检测耗时 SLA | P50 ≤ 30s，P95 ≤ 60s |
| 单文件大小上限 | 10 MB |
| 单用户配额 | 默认 100 次/天，可在 M3 按用户单独调整；公司内部不严格限制 |

### 1.4 核心成功标准

替代旧的"评分对不对"：

| 指标 | 目标 |
|---|---|
| 同一份文档跑 8 次，issues 数量波动 | ≤ ±2 条（当前评分波动 70 分） |
| 国电南瑞 docx 检出"200 人 vs 200 条"类问题 | 100% 命中（当前 8 次中 ≤ 5 次命中） |
| 产品自写的 3 条需求 issue 严重度分布 | 全部 ≤ 中（不应有高） |
| 总耗时（含上传、解析、检测、渲染） | ≤ 45s |

---

## 2. 系统架构

### 2.1 三层架构

```
┌─────────────────────────────────────────────────────────────────┐
│  应用层 (app/)                                                  │
│   - HTTP/API 路由、前端页面、协议适配                           │
│   - 业务端：app/(presales)/*, 管理端：app/admin/*              │
│   - 不允许：写业务规则、写 LLM 调用细节、写持久化代码           │
└─────────────────────────────────────────────────────────────────┘
              │ 调用
              ▼
┌─────────────────────────────────────────────────────────────────┐
│  业务层 (lib/domain/)                                           │
│   - 售前需求文档领域规则与编排                                  │
│   - extractor / 8 个 detector / aggregator / rewriter          │
│   - 业务类型：Requirement / Issue / DetectionReport             │
│   - 不允许：直接 import OpenAI SDK、写文件 IO、写日志格式       │
└─────────────────────────────────────────────────────────────────┘
              │ 调用
              ▼
┌─────────────────────────────────────────────────────────────────┐
│  平台层 (lib/platform/)                                         │
│   - 跨业务、可独立演进的基础设施                                │
│   - llm / docParser / db / auth / storage / queue / logger     │
│   - 不允许：知道任何业务概念（Requirement / Issue / 严重度）    │
└─────────────────────────────────────────────────────────────────┘
```

**依赖规则**（强制，由 ESLint `no-restricted-imports` 规则在 CI 检查）：
- `app/` → `lib/domain/` → `lib/platform/`
- 平台层**不**依赖业务层
- 业务层**不**依赖应用层
- 业务层不允许 import：`openai`、`fs`、`path`、`next/server`

### 2.2 检测流水线（业务层端到端）

```
docx/pdf/txt 上传
   ↓
[平台层] storage 持久化文件 + 入队检测任务
   ↓
[Stage 0] platform/docParser → rawText
   ↓
[Stage 1] domain/extractor (LLM 调用 ①)
          → ExtractedDoc { project_name, requirements: Requirement[] }
   ↓
[Stage 2] domain/detectors/index.ts 串行调用 7 个代码 detector
          → codeIssues: Issue[]   (耗时 < 50ms)
   ↓
[Stage 3] domain/detectors/d3_closedLoop.ts
          → 每条需求并行调 LLM ②（Promise.all）
          → llmIssues: Issue[]
   ↓
[Stage 4] domain/aggregator
          → 合并 issues、按 seq 分组、提取 D2 跨需求 issue 至 globalWarnings
          → 每组内按 severity 排序
          → DetectionReport
   ↓
[Stage 5] domain/rewriter (LLM 调用 ③)
          → 按 issue 批量打包，1-3 次 LLM 调用产出 Map<issue.id, suggestion>
          → in-place 写入 aggregator 已构建的 DetectionReport 中
            每个 Issue.suggestion 字段（不重建 report 结构）
   ↓
[Stage 6] platform/db 持久化 DetectionReport 至 detection_runs 表
   ↓
返回 DetectionReport 给前端（或 SSE 推送）
```

### 2.3 LLM 调用预算（对比当前架构）

| 调用 | 旧 | 新 |
|---|---|---|
| 抽取 | 含在 1 次大调用 | 独立 1 次（窄任务） |
| 评分 / audit_table | 1 次大调用（≈8K-15K token） | **删除** |
| 逻辑闭环 D3 | 无 | N 次小调用（N=需求数，可并行） |
| 改写建议 | 含在大调用 | M 次小调用（批量打包成 1-3 次） |
| **总调用次数** | 1 大次 | 1 + N + (1~3) ≈ 5-13 次 |
| **总 token 量** | 高（一次性塞全部） | 低（每次只塞需要的） |
| **波动来源** | 1 次大调用注意力分散 | 每次都是窄任务，注意力问题消失 |

### 2.4 模块清单（按层组织）

#### 业务层 `lib/domain/`

| 模块 | 路径 | 职责 |
|---|---|---|
| 类型 | `lib/domain/types.ts` | `Requirement`/`Issue`/`DetectionReport`/`Severity`/`DetectorId` |
| 抽取器 | `lib/domain/extractor.ts` | LLM 调用 ① 编排 |
| 检测器编排 | `lib/domain/detectors/index.ts` | 跑 8 个 detector，汇总 |
| D1 数值一致性 | `lib/domain/detectors/d1_numericConsistency.ts` | 纯函数 + 单位字典 |
| D2 术语漂移 | `lib/domain/detectors/d2_termDrift.ts` | 纯函数 + 同义词字典 |
| D3 逻辑闭环 | `lib/domain/detectors/d3_closedLoop.ts` | LLM 调用 ② |
| D4 模糊词 | `lib/domain/detectors/d4_vagueWord.ts` | 纯函数 + 25 词闭集 |
| D5 边界处理 | `lib/domain/detectors/d5_boundary.ts` | 纯函数 + 3 套字典 |
| D6 设备型号 | `lib/domain/detectors/d6_device.ts` | 纯函数 + 正则字典 |
| D7 端一致性 | `lib/domain/detectors/d7_platform.ts` | 纯函数 + 端关键词映射 |
| D10 业务空话 | `lib/domain/detectors/d10_emptyReason.ts` | 纯函数 + 黑名单短语 |
| 聚合器 | `lib/domain/aggregator.ts` | issues → DetectionReport |
| 改写填空器 | `lib/domain/rewriter.ts` | LLM 调用 ③ 编排 |
| v2 占位 | `lib/domain/publishing/README.md` | v2 云效写入 |

#### 平台层 `lib/platform/`

| 模块 | 路径 | 职责 |
|---|---|---|
| LLM 客户端 | `lib/platform/llm.ts` | 统一 LLM 接口（封装 Moonshot/DeepSeek/OpenAI），重试/超时/JSON schema/token 统计 |
| 文档解析 | `lib/platform/docParser.ts` | docx/pdf/txt → 文本（迁自 `lib/parseDoc.ts`） |
| 数据库 | `lib/platform/db.ts` | Prisma client |
| 认证 | `lib/platform/auth.ts` | NextAuth.js 配置（Credentials Provider） |
| 存储 | `lib/platform/storage.ts` | 上传文件存储抽象（v1 本地磁盘） |
| 队列 | `lib/platform/queue.ts` | 检测任务内存队列（max 10 并发） |
| 限流 | `lib/platform/rateLimit.ts` | LLM 调用速率限制 + 用户配额 |
| 日志 | `lib/platform/logger.ts` | 统一日志（含 traceId） |
| 配置 | `lib/platform/config.ts` | env 校验 + config 对象 |
| 配置存储 | `lib/platform/configStore.ts` | M2/M3 动态配置（字典 + LLM 配置）的 DB 读写 |
| 通知 | `lib/platform/notifier.ts` | 管理员告警（成本激增、失败堆积） |
| v2 占位 | `lib/platform/integrations/README.md` | v2 云效 MCP 接入 |

#### 应用层 `app/`

| 模块 | 路径 | 职责 |
|---|---|---|
| 业务端布局 | `app/(presales)/layout.tsx` | 登录态布局 |
| 业务端主页 | `app/(presales)/page.tsx` | 上传 + 检测报告 |
| 业务端历史 | `app/(presales)/history/page.tsx` | 我的检测历史 |
| 业务端报告详情 | `app/(presales)/runs/[id]/page.tsx` | 持久链接报告 |
| 检测 API | `app/api/detect/route.ts` | 上传 + 入队 |
| 检测状态 | `app/api/detect/[id]/route.ts` | 轮询查 status |
| 报告下载 | `app/api/detect/[id]/download/route.ts` | 导出 JSON |
| 登录页 | `app/login/page.tsx` | 邮箱密码 |
| Auth API | `app/api/auth/[...nextauth]/route.ts` | NextAuth 路由 |
| 管理端布局 | `app/admin/layout.tsx` | role=admin 守门 |
| M0 用户管理 | `app/admin/users/page.tsx` | 增删改用户 |
| M1 日志 | `app/admin/runlogs/page.tsx` | 全员日志 |
| M1 日志详情 | `app/admin/runlogs/[id]/page.tsx` | LLM trace |
| M2 字典维护 | `app/admin/dictionaries/page.tsx` | 8 个字典 tab |
| M3 LLM 配置 | `app/admin/llm/page.tsx` | API key + 配额 |
| M4 样本库 | `app/admin/samples/page.tsx` | 样本管理 + 回归 runner |
| M5 健康度 | `app/admin/detectors/page.tsx` | detector 命中率/误报率 |
| M6 快照 | `app/admin/snapshots/page.tsx` | 配置版本快照 |
| M7 用量 | `app/admin/usage/page.tsx` | 成本与 token 统计 |
| M8 维护 | `app/admin/maintenance/page.tsx` | 日志清理 + 备份 |
| 管理端 API | `app/api/admin/*` | 各模块 CRUD |
| 全局 middleware | `middleware.ts` | 双层鉴权 |

### 2.5 设计原则

1. **每个 detector 是纯函数**：签名 `(req: Requirement, dict: <DetectorXDict>, ctx?: AllRequirements) => Issue[]`（具体 dict 类型见 §4.1.1），独立可单测，零副作用。**例外**：D1 不接受 dict 参数（其字典是算法内在结构，单源代码常量，详见 §4.2.1 例外条款）。
2. **detector 顺序无关**：聚合阶段才合并
3. **LLM 三次调用都是窄任务**：抽取 / D3（单需求 yes/no）/ 改写（单 issue 填空）
4. **代码与 LLM 边界清晰**：所有"机械可检测"问题归代码，所有"语义题"归 LLM
5. **DetectionReport 完全由代码组装**：LLM 只产出原料，不参与组装结构

---

## 3. 八个检测器详细规则

### 3.0 总览

| ID | 名称 | 实现 | 严重度 | 输入范围 | 假阴性优先级 | 假阳性优先级 |
|---|---|---|---|---|---|---|
| D1 | 数值/量纲一致性 | 代码 | 高 | 单需求 | 高 | 中 |
| D2 | 术语漂移 | 代码 | 中 | 跨需求 | 中 | **高** |
| D3 | 逻辑不闭环 | LLM | 高 | 单需求 | 中 | 中 |
| D4 | 模糊词 | 代码 | 低 | 单需求 | 高 | 低 |
| D5 | 边界处理缺失 | 代码 | 高 | 单需求 | **高** | 中 |
| D6 | 设备型号缺失 | 代码 | 中 | 单需求 | 高 | 低 |
| D7 | 端一致性 | 代码 | 中 | 单需求 | 中 | 中 |
| D10 | 业务背景空话 | 代码 | 低 | 单需求 | 中 | 中 |

> **关于 D8/D9 的说明**：编号 D8（报表字段清单完备性）和 D9（主体/触发/结果三件套）在 brainstorming 阶段评估后被砍：D8 "什么算涉及报表"难定义、误伤风险高；D9 与 D3 闭环检测大幅重叠，纯语义检测假阳性高，能力被 D3 吸收。编号空缺保留以避免后续误读为遗漏，新增 detector 时使用 D11、D12 ... 顺延。

### 3.1 D1 数值/量纲一致性

**问题模式**：同一条需求 name/description/reason 三处提到的数字、单位、量纲不一致（如"标题 200 人，描述 200 条订单"）。

**输入**：单条 `Requirement` 的 `name + description + reason`。

**算法**：
1. **抽取**：对每个字段独立跑"数字+单位"正则：
   ```
   /(\d+(?:[.,]\d+)*)\s*(个人|人|条|个|台|套|项|次|笔|单|元|万|分钟|秒|天|周|月|年|%|百分点|GB|MB)/g
   ```
2. **归一化**：
   - 全角数字 → 半角；中文数字 → 阿拉伯（覆盖一/二/两/三...百/千/万/亿）
   - 单位别名归一（"个人"/"人员" → `unit=人`）
   - 量纲分组：`{量: [人/个/位/名/员], 件: [条/项/单/笔], 容器: [台/套/部]}`
3. **比对**：
   - name 与 description 同数字、不同量纲组 → 报**高**
   - name 与 description 同量纲、不同数字 → 报**高**
   - reason 数字与 name/description 不一致 → 报**高**
4. **白名单**：单位写法差异（"个" vs "条"，但量纲组相同）→ 不报。
5. **输出**：每条不一致一个 issue，evidence 截原文片段（前后 20 字）。

**已知不擅长**：纯文字描述的不一致（"全部人员" vs "部分用户"），归 D3。

### 3.2 D2 术语漂移

**问题模式**：seq=3 写"用户类别"，seq=7 写"人员类别"——指同一概念但用不同词。**跨需求 issue**，进全局警告区。

**输入**：所有 requirements 的 name+description+reason 全文。

**算法**：
1. **抽取候选名词**：
   - 提取 2-6 字中文连续片段（排除数字/英文）
   - 黑名单过滤（~80 个常用动词/介词/连词内置）
   - 频次过滤：全文 ≥ 2 次的才保留
   - 长度优先：4 字 > 3 字 > 2 字
2. **聚类相似词**（满足任一即视为疑似漂移对）：
   - **公共后缀**：最后 2 字相同，前缀长度差 ≤ 2
   - **公共前缀**：最前 2 字相同，后缀长度差 ≤ 2
   - **编辑距离**：长度差 ≤ 1 且 Levenshtein 距离 = 1
   - **同义词字典**（M2 可扩）：用户↔人员↔员工↔客户、订单↔工单↔单据、管理↔维护、状态↔状况
3. **过滤误报**：
   - 两词都只出现在同一条需求 → 不报（D2 是跨需求 detector）
   - 两词分布的需求数 < 2 → 不报
   - 黑名单同义对（如"管理员/管理者"）→ 不报
4. **输出**：每对漂移一个 issue，`scope=cross`，`affected_seqs` 列涉及的需求。

**关键阈值**：公共后缀/前缀必须 ≥ 2 字；候选词全文 ≥ 2 次。这两个阈值是为防止 D2 假阳性爆炸（其假阳性优先级最高）。

### 3.3 D3 逻辑不闭环（唯一 LLM detector）

**问题模式**："系统自动审批通过订单"——但没说怎么触发、不通过怎么办。

**输入**：单条 `Requirement`（无需全文上下文）。

**算法**：调 `platform/llm.ts`，每条需求一次窄调用：

```
SYSTEM:
你是一个需求审查员，专门判断单条需求描述是否"逻辑闭环"。
"闭环"定义：以下 4 个问题在 name/description/reason 中都能找到答案
  1. 谁触发？（操作主体明确）
  2. 什么时候触发？（触发条件/场景明确）
  3. 触发后系统做什么？（行为明确）
  4. 行为完成后用户/系统状态如何？（结果明确）
任一问题没有答案 → 不闭环。

USER:
需求 #{seq}：
名称：{name}
描述：{description}
原因：{reason}

只输出 JSON，schema：
{
  "closed_loop": true | false,
  "missing_aspects": ["trigger" | "actor" | "behavior" | "result"],
  "evidence": "为什么这样判断（≤50字）"
}
```

**输出**：`closed_loop=false` 时报 1 条 issue，`message` 含 missing_aspects 列表。

**温度**：`temperature=0`（确定性优先）。

### 3.4 D4 模糊词

**问题模式**："适当优化"、"尽快响应"、"提供相关报表"。

**字典**（M2 可改）：
```
一些 / 适当 / 尽快 / 相关 / 若干 / 合理 / 一定数量 / 根据情况 /
不同情况 / 视情况 / 等等 / 及其他 / 优化 / 完善 / 加强 / 改善 /
适度 / 灵活 / 必要时 / 大致 / 部分 / 通常 / 一般 / 默认情况下
```

**算法**：朴素子串扫描，每命中一处报一条（不去重）。

**白名单**：模糊词后 ≤ 5 字内有"数字+单位"（如"适当延长 30 秒"）→ 不报。

**严重度**：低。

### 3.5 D5 边界处理缺失

**问题模式**："新增用户"——但没说"用户已存在怎么办、保存失败怎么办、并发新增怎么办"。SKILL.md #7/#8/#9 三项的代码版。

**3 类关键词字典**（M2 可改，从 `lib/validateIssue.ts` 迁入）：
```typescript
const EMPTY_DATA_KEYWORDS = ["为空", "空值", "无数据", "未填", "缺失", "默认值", "占位", "提示文案"];
const FAILURE_KEYWORDS = ["失败", "异常", "超时", "错误码", "重试", "回滚", "降级"];
const CONCURRENCY_KEYWORDS = ["并发", "重复提交", "重复操作", "幂等", "锁", "排队"];
```

**判断每类是否需要**（最小启发式）：
- "数据为空"是否需要：description 含读/查/列/导出类动词（"查询"/"显示"/"导出"/"列表"/"统计"）→ 需要
- "失败处理"是否需要：description 含写/改/调用/上传类动词（"保存"/"提交"/"删除"/"调用"/"上传"）→ 需要
- "并发处理"是否需要：description 含"提交"/"操作"/"创建"/"审批"且涉及多用户场景 → 需要

**报错条件**：该类需要 + 字典关键词在 name/description/reason 中无任一命中 → 报 1 条 issue。

**严重度**：高。每类最多 1 条 issue。

### 3.6 D6 设备型号/固件版本缺失

**触发条件**：`platforms[]` 含 `"device"`，或 description 含设备类关键词（摄像头/打印机/秤/读卡器/PDA/电子秤/扫码枪等 ~30 个内置）。

**检查**：文中无型号正则匹配（`/[A-Z]{2,}\-?\d{3,}/`）和无固件版本（`/v?\d+\.\d+(\.\d+)?/`）→ 报。

**严重度**：中。

### 3.7 D7 端一致性

**端关键词映射**（M2 可改）：
```
"后台"/"管理后台"/"PC 端"/"网页"             → 期望 platforms 含 web
"App"/"手机"/"移动端"/"小程序"/"H5"          → 期望含 mobile
"管理端 App"/"店长端"                         → 期望含 admin-app
"扫码"（如未指明端）                          → 期望含 mobile
"网页点餐"                                    → 期望含 web-ordering
"设备"/"硬件"                                 → 期望含 device
```

**检查**：description 命中映射的关键词，但 `platforms[]` 不含期望值 → 报。

**严重度**：中。

### 3.8 D10 业务背景空话

**黑名单短语字典**（M2 可改）：
```
客户要求 / 客户需求 / 业主需求 / 领导要求 / 老板要求 /
提升体验 / 提升效率 / 优化体验 / 改善体验 /
方便用户 / 方便管理 / 完善功能 / 加强管理 /
行业惯例 / 通用做法 / 业内标准（无具体引用）
```

**判断**：
- reason 长度 < 8 字 → 报
- reason 全文（去标点）等于黑名单中任一项 → 报
- reason 含黑名单短语**且无其他业务信息**（去掉黑名单后剩余 < 5 字）→ 报
- 其他 → 不报

**严重度**：低。

### 3.9 检测器执行顺序

```
extractor (LLM ①)
    ↓ requirements[]
[code detectors，串行，~毫秒级]
  D1 → D2 → D4 → D5 → D6 → D7 → D10
    ↓
[D3 LLM 调用，N 条需求并行]
  Promise.all(reqs.map(d3Detector))
    ↓
aggregator → DetectionReport
    ↓
rewriter (LLM ③，按 issue 批量打包)
```

代码 detector 跑 9 条需求耗时 < 50ms 不需并行。D3 必须并行（否则 9×2s = 18s）。

### 3.10 检测器单测策略

每个 detector 一个 `*.test.ts`，必须包含：
- 正向命中（应该报）≥ 3
- 反向放过（不该报）≥ 3
- 边界（白名单兜底）≥ 1
- 用户给的真实样本（国电南瑞已知 case）≥ 1

总单测：8 detector × 8 测试 ≈ 64 个；加上 aggregator/extractor/rewriter ≈ 80 个。

---

## 4. 数据契约

### 4.1 业务层类型

```typescript
// lib/domain/types.ts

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

export type Platform = "web" | "mobile" | "admin-app" | "device" | "web-ordering";

export interface Requirement {
  seq: number;
  name: string;
  platforms: Platform[];
  description: string;
  reason: string;
}

export interface Issue {
  id: string;                    // 稳定 ID（detector + seq + slot），用于 diff
  detector: DetectorId;
  severity: Severity;            // detector 固定写死
  scope: IssueScope;             // D2=cross，其他=single
  affected_seqs: number[];       // single=[seq]，cross 可多个
  evidence: string;              // 原文证据片段
  message: string;               // 给售前看的问题描述
  suggestion?: string;           // Stage 5 LLM 填的改写建议
  status?: "open" | "accepted" | "ignored" | "fixed";  // v2 用，v1 不赋值
}

export interface RequirementGroup {
  seq: number;
  name: string;
  issues: Issue[];               // 已按 severity 排序
  severity_counts: { high: number; mid: number; low: number };
}

export interface DetectionReport {
  project_name: string;
  delivery_date?: string;
  client_contact?: { name: string; contact_info: string };
  global_warnings: Issue[];      // scope=cross 的 issues
  requirement_groups: RequirementGroup[];
  meta: {
    total_issues: number;
    severity_counts: { high: number; mid: number; low: number };
    elapsed_ms: number;
    llm_calls: number;
    detector_versions: Record<DetectorId, string>;
  };
  publishing_status?: {                // v2 云效写入用
    target_system?: "yunxiao";
    pushed_at?: string;
    work_items?: string[];
  };
}
```

### 4.1.1 各 detector 的字典类型（运行时注入）

```typescript
// lib/domain/detectors/types.ts

// D2 术语漂移：同义词对字典
export interface D2TermDriftDict {
  synonym_pairs: Array<{ a: string; b: string; mode: "equivalent" | "ignore_drift" }>;
  noise_blacklist: string[];     // 不参与聚类的常用词（动词、介词等）
}

// D3 LLM detector 不接受 dict 参数（prompt 硬编码，详见 §4.2.1 例外条款）

// D4 模糊词：闭集字典
export interface D4VagueWordDict {
  words: string[];               // 25 词闭集
}

// D5 边界处理：3 套关键词字典
export interface D5BoundaryDict {
  empty_data_keywords: string[];
  failure_keywords: string[];
  concurrency_keywords: string[];
  read_verbs: string[];          // 触发"需要 empty_data"的动词
  write_verbs: string[];         // 触发"需要 failure"的动词
  multiuser_indicators: string[];// 触发"需要 concurrency"的指示词
}

// D6 设备型号：正则与设备词字典
export interface D6DeviceDict {
  device_keywords: string[];     // 摄像头/打印机/秤等
  model_patterns: string[];      // 正则字符串数组
}

// D7 端一致性：端关键词映射
export interface D7PlatformDict {
  keyword_to_platform: Array<{ keyword: string; expected_platform: Platform }>;
}

// D10 业务背景空话：黑名单短语
export interface D10EmptyReasonDict {
  blacklist_phrases: string[];
  min_reason_length: number;     // 默认 8
  min_residual_length: number;   // 去掉黑名单短语后剩余阈值，默认 5
}

// D1 不在此列：D1 字典是算法内在结构（单位别名、量纲分组），单源代码常量，
// 不通过 configStore 注入，不在 M2 暴露。详见 §4.2.1 例外条款。
```

### 4.2 数据库 schema（Prisma）

```prisma
// prisma/schema.prisma

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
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
  daily_quota     Int       @default(100)  // 检测次数/天，admin 可改
  created_at      DateTime  @default(now())
  last_login_at   DateTime?
  org_id          String?   // v2 预留
  
  uploaded_files UploadedFile[]
  detection_runs DetectionRun[]
  feedbacks      IssueFeedback[]
}

model Session {
  id          String   @id
  user_id     String
  expires_at  DateTime
  // NextAuth 标准字段
}

model UploadedFile {
  id           String    @id @default(cuid())
  user_id      String
  filename     String
  size         Int
  mime_type    String
  storage_path String    // 本地磁盘相对路径
  uploaded_at  DateTime  @default(now())
  deleted_at   DateTime?
  
  user            User           @relation(fields: [user_id], references: [id])
  detection_runs  DetectionRun[]
}

model DetectionRun {
  id                   String           @id @default(cuid())
  user_id              String
  file_id              String
  status               DetectionStatus  @default(queued)
  started_at           DateTime?
  completed_at         DateTime?
  total_issues         Int?
  high_count           Int?
  mid_count            Int?
  low_count            Int?
  llm_calls            Int?
  total_tokens_input   Int?
  total_tokens_output  Int?
  detection_report     Json?            // DetectionReport 完整 JSONB
  error_message        String?
  
  user        User           @relation(fields: [user_id], references: [id])
  file        UploadedFile   @relation(fields: [file_id], references: [id])
  llm_traces  LLMCallTrace[]
  feedbacks   IssueFeedback[]
  
  @@index([user_id, completed_at])
}

model LLMCallTrace {
  id              String   @id @default(cuid())
  run_id          String
  stage           String   // "extract" | "d3" | "rewrite"
  seq             Int?     // D3 时记录哪条需求
  system_prompt   String   @db.Text
  user_prompt     String   @db.Text
  response        String   @db.Text
  tokens_input    Int
  tokens_output   Int
  elapsed_ms      Int
  error           String?
  called_at       DateTime @default(now())
  
  run DetectionRun @relation(fields: [run_id], references: [id])
}

model Dictionary {
  id          String   @id @default(cuid())
  detector_id String   // "D4_vague_word" 等
  name        String
  content     Json     // 字典内容（数组/对象）
  version     Int      @default(1)
  updated_by  String
  updated_at  DateTime @updatedAt
  
  history DictionaryHistory[]
}

model DictionaryHistory {
  id            String   @id @default(cuid())
  dictionary_id String
  version       Int
  content       Json
  diff          Json     // 与上一版的 diff（增/删/改）
  changed_by    String
  changed_at    DateTime @default(now())
  
  dictionary Dictionary @relation(fields: [dictionary_id], references: [id])
}

model LLMConfig {
  id                String   @id @default(cuid())
  name              String   @unique  // "moonshot-default" 等
  provider          String   // "moonshot" | "deepseek" | "openai"
  base_url          String?
  api_key_encrypted String   // AES-256 加密
  model             String
  temperature       Float    @default(0)
  timeout_ms        Int      @default(30000)
  retries           Int      @default(2)
  is_active         Boolean  @default(false)
  // is_active 唯一性约束：应用层（M3 路由）保证全表至多一行 is_active=true
  // 切换 active 时使用事务：将旧 active 改 false 与新行改 true 在同一 transaction
  // 不使用 partial unique index 避免 Prisma 跨 DB 兼容性问题
  updated_by        String
  updated_at        DateTime @updatedAt
}

model Snapshot {
  id            String   @id @default(cuid())
  name          String   @unique
  dictionaries  Json     // 所有字典快照
  llm_config    Json     // LLM 配置快照
  detector_versions Json // detector 版本号
  note          String?
  is_auto       Boolean  @default(false)  // 自动备份 vs 手动
  created_by    String
  created_at    DateTime @default(now())
}

model Sample {
  id              String   @id @default(cuid())
  name            String   @unique
  category        String   // "presales-flawed" | "presales-good" | "synthetic"
  storage_path    String
  expected_issues Json     // *.expected.json 内容
  uploaded_by     String
  uploaded_at     DateTime @default(now())
}

model IssueFeedback {
  id                String   @id @default(cuid())
  run_id            String
  issue_id          String   // Issue.id（非 DB 主键，是业务 ID）
  user_id           String
  is_false_positive Boolean
  note              String?
  created_at        DateTime @default(now())
  
  run  DetectionRun @relation(fields: [run_id], references: [id])
  user User         @relation(fields: [user_id], references: [id])
  
  @@unique([run_id, issue_id, user_id])  // 同一用户对同一 issue 只标一次
}
```

### 4.2.1 字典加载与缓存策略

**通用规则**（适用于 D2 / D4 / D5 / D6 / D7 / D10 共 6 个 detector）：

代码内字典常量（如 `EMPTY_DATA_KEYWORDS` 等）与 DB `Dictionary` 表的关系：

| 阶段 | 行为 |
|---|---|
| **首次部署** | `prisma/seed.ts` 把每个 detector 文件中的默认字典常量写入 DB `Dictionary` 表（每个 detector 一条或多条记录，按字典种类区分），版本号从 v1 起 |
| **detector 运行时** | detector 函数签名加 `dict: <DetectorXDict>` 参数（具体类型见 §4.1.1）；每个 detector **不再直接 import 字典常量**，由编排层 `lib/domain/detectors/index.ts` 在每次检测开始时从 `platform/configStore` 加载到内存，再注入各 detector |
| **缓存策略** | `configStore` 使用进程内内存缓存（Map）；M2 字典更新时**同步**调用 `configStore.invalidate(detectorId)` 主动失效，下次检测立即生效（无延迟）；TTL 60s 仅作为"非 M2 路径"（如直接 SQL 改 DB、外部 admin tool）的兜底，最大延迟 60s |
| **代码内常量的角色** | 仅作为 seed 默认值与代码兜底（DB 不可达时启动会失败而非用代码常量；运行中 DB 短暂不可用时回退至最近一次内存缓存）；**不参与运行时检测逻辑**，避免"代码字典 vs DB 字典"双源不一致 |
| **回滚** | M6 快照回滚时直接覆盖 `Dictionary` 表所有记录并 `configStore.invalidate(*)`，下次检测自动用新字典 |

**例外条款**（重要）：

| Detector | 字典处理方式 | 原因 |
|---|---|---|
| **D1 数值/量纲一致性** | 字典（单位别名表、量纲分组表）作为**代码内常量**单源真实数据，**不进入** Dictionary 表，**不在 M2 暴露** | 这些是 detector 算法的内在结构（如"个/位/名/员"归量纲组"量"），admin 误改会破坏量纲比对逻辑导致整个 detector 失效。修改需走开发者 git PR 流程 |
| **D3 逻辑不闭环（LLM）** | LLM prompt 模板作为**代码内常量**，**不进入** Dictionary 表，**不在 M2 暴露** | §1 已决策"M4 不做 prompt 在线编辑"。prompt 误改会让 D3 检测失效或大量误报，必须经 git PR 与样本回归验证后方可改动 |

**通用约束**：
- detector 签名（D1/D3 除外）形如 `(req: Requirement, dict: <DetectorXDict>, ctx?: AllRequirements) => Issue[]`
- 单测时直接传 fixture 字典，无需 mock DB
- D1 detector 单测：直接调函数，无 dict 参数
- D3 detector 单测：mock LLMClient 接口
- LLMConfig 同样走 configStore 加载（启动时一次性 + M3 保存触发 invalidate + 60s TTL 兜底）

### 4.3 平台层 LLM 接口

```typescript
// lib/platform/llm.ts

export interface LLMCallOptions {
  system: string;
  user: string;
  jsonSchema?: object;
  maxTokens?: number;
  temperature?: number;       // 默认 0
  timeout?: number;           // 默认 30s
  retries?: number;           // 默认 2 次（429/5xx 退避）
  cacheKey?: string;          // 开发期省 token
  traceContext?: { stage: string; seq?: number; runId?: string };
}

export interface LLMCallResult<T = unknown> {
  text: string;
  json?: T;
  usage: { input: number; output: number };
  elapsed_ms: number;
  cached: boolean;
}

export interface LLMClient {
  call<T = unknown>(opts: LLMCallOptions): Promise<LLMCallResult<T>>;
}

export function createLLMFromActiveConfig(): Promise<LLMClient>;  // 从 DB 读 active LLMConfig
```

### 4.4 平台层队列接口

```typescript
// lib/platform/queue.ts

export interface DetectionJob {
  runId: string;
  userId: string;
  fileId: string;
}

export interface Queue {
  enqueue(job: DetectionJob): Promise<void>;
  size(): number;
  activeCount(): number;
}

// v1 实现：内存队列 + Worker pool（max concurrent = 10）
// v2 可换 BullMQ
```

---

## 5. UI 信息结构（不含视觉）

> 范围声明：本节定义页面区域、字段、交互。视觉（配色/卡片/字体/动效）留 frontend-design / impeccable skill 在实施阶段单独走一轮。

### 5.1 页面地图

```
/login                          登录页
/                               业务端 - 主页（上传 + 检测报告）
/runs/[id]                      业务端 - 单次报告详情页（持久链接）
/history                        业务端 - 我的检测历史
/admin                          管理端 - 入口
/admin/users                    M0 用户管理
/admin/runlogs                  M1 全员日志
/admin/runlogs/[id]             M1 详情（含 LLM trace）
/admin/dictionaries             M2 字典维护
/admin/llm                      M3 LLM 配置 + 配额
/admin/samples                  M4 样本库 + 回归测试
/admin/detectors                M5 健康度看板
/admin/snapshots                M6 配置版本快照
/admin/usage                    M7 用量与成本
/admin/maintenance              M8 日志清理与维护
/pm                             v2 产品端（保留路径，v1 不实现）
/api/pm/*                       v2 产品端 API（保留）
```

### 5.2 业务端主页 `/`

四区域结构：

**Region A：上传区**
- 文件拖拽 / 点击上传，支持 .docx / .pdf / .txt
- 显示当前文件名、大小、字数
- 「开始检测」按钮（loading 时显示阶段进度：解析 → 抽取 → 检测 → 改写）

**Region B：顶部摘要条**（检测完成后展示）
- 文件名、检测时间、耗时
- 三色严重度计数：高 X / 中 Y / 低 Z
- 「下载 JSON」「重新上传」按钮

**Region C：全局警告区**（仅当 `globalWarnings.length > 0`）
- 标题"全局问题（X 条）"
- 每条 issue 卡片：严重度 badge / detector ID / `affected_seqs` 列表（可点跳转到 Region D 对应需求） / message / evidence（折叠）/ suggestion（折叠）

**Region D：按需求分组列表**（核心区）
- 每条需求一卡，按 seq 升序
- 卡片头部：`#seq` + 需求名 + 严重度计数 badge + 默认展开规则（有"高"或"中"的展开，全"低"折叠）
- 卡片体（按严重度排序，高在前）：每条 issue 显示严重度 badge / detector ID / message / evidence / suggestion + 复制按钮 + **「这是误报」反馈按钮**（写入 IssueFeedback）

**砍掉**：总分、等级、雷达图、4 维度统计、"全部采纳重新评分"按钮。

**状态机**：`idle → uploading → queued → parsing → extracting → detecting → completed | failed`，每个状态明确文案。前端通过**轮询** `/api/detect/[id]` 查询 status（v1 不引入 SSE）。

### 5.3 业务端报告详情页 `/runs/[id]`

- 渲染同 Region B/C/D（无 Region A 上传区）
- 顶部面包屑：`首页 / 历史 / 国电南瑞-2026-04-28`
- 持久链接，可分享/收藏

### 5.4 业务端历史 `/history`

- 我的检测历史列表（按时间倒序）
- 字段：时间 / 文件名 / 高/中/低 计数 / 状态 / 操作（查看 / 删除）
- 删除：仅删除该用户的 DetectionRun 记录与上传文件，保留 admin 视图

### 5.5 登录页 `/login`

```
┌─────────────────────────────────┐
│   doc-scorer 登录               │
│                                 │
│   邮箱: [          ]             │
│   密码: [          ]             │
│   [ 登录 ]                       │
│                                 │
│   首次登录请联系管理员开通账号   │
└─────────────────────────────────┘
```

- 失败 5 次锁定 15 分钟
- 登录成功重定向到 `/`

### 5.6 管理端布局 `/admin/layout.tsx`

```
┌─────────────────────────────────────────────────────────┐
│  顶部 nav：                                             │
│  首页 | 用户 | 日志 | 字典 | LLM | 样本 |               │
│  健康度 | 快照 | 用量 | 维护 | 退出                     │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  各模块内容区                                           │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

middleware 检查 `session.user.role === "admin"`，否则 403。

### 5.7 M0 用户管理 `/admin/users`

- 列表：邮箱 / 姓名 / 角色 / 最近登录 / 状态 / 配额 / 操作
- 「添加用户」：邮箱 / 姓名 / 角色 / 初始密码（自动生成或手填）
- 「批量导入 CSV」：上传 CSV，按邮箱去重
- 单行操作：改角色 / 改配额 / 启用/停用 / 重置密码 / 强制下线

### 5.8 M1 日志 `/admin/runlogs`

- Region A 筛选条：文件名搜索 / 日期范围 / 用户筛选 / 严重度筛选 / 「导出 CSV」
- Region B 列表：时间 / 用户 / 文件名 / 高/中/低 计数 / 总耗时 / LLM 调用次数 / 总 token / 「查看详情」
- Region C 折叠区全局统计：30 天总检测次数 / 30 天总 token（按 provider）/ 各 detector 命中数排行 / 平均/P95 耗时

### 5.9 M1 日志详情 `/admin/runlogs/[id]`

- DetectionReport 完整内容（同业务端 Region B/C/D）
- **加 LLM trace 区域**：每次 LLM 调用的 system/user prompt、response、token、耗时
- 「重新跑一次同文件」按钮（用于调字典后回归）
- 「diff 上一次同文件结果」按钮（按 issue.id 配对，显示新增/消失/不变）

### 5.10 M2 字典维护 `/admin/dictionaries`

**8 个字典 tab**（详见 §4.2.1 字典加载策略；D1 与 D3 不在 M2 暴露，详见 §4.2.1 例外条款）：

| Tab | 来源 | 操作 |
|---|---|---|
| 模糊词（D4） | `d4_vagueWord.ts` 默认值 | 增/删/改条目 |
| 边界 - 数据为空（D5） | `d5_boundary.ts` | 同上 |
| 边界 - 失败（D5） | 同上 | 同上 |
| 边界 - 并发（D5） | 同上 | 同上 |
| 设备型号正则（D6） | `d6_device.ts` | 同上（输入正则字符串，需校验） |
| 端关键词映射（D7） | `d7_platform.ts` | 二级表：关键词 → 期望平台 |
| 业务空话（D10） | `d10_emptyReason.ts` | 同上 |
| 同义词对（D2） | `d2_termDrift.ts` | 二级表：A 词 ↔ B 词，标"等价"或"忽略漂移" |

**通用操作**：
- 「重置为代码默认值」（恢复 detector 文件初始字典 seed 值）
- 每次保存写入 `Dictionary` + `DictionaryHistory`，并同步触发 `configStore.invalidate(detectorId)`
- 字典变更**不需要重启服务**且**无延迟生效**：M2 保存动作内嵌 invalidate，下次检测立即使用新字典

### 5.11 M3 LLM 配置 `/admin/llm`

- Provider 下拉：Moonshot / DeepSeek / OpenAI（v1 至少支持 Moonshot）
- API Key 输入（密文显示，写入时 AES 加密）
- Base URL（可空）/ Model 名称
- 默认温度（默认 0）/ 默认超时（默认 30s）/ 最大重试（默认 2）
- 「测试连接」（发 ping 请求验证 key）
- 「保存」（写入 LLMConfig 表，标记 `is_active=true`）
- **配额管理子页**：默认每人每天 100 次，可按用户单独调整（写 `User.daily_quota`）
- 「查看最近 10 次调用」跳转 M1

### 5.12 M4 样本库 `/admin/samples`

- 列出 `samples/` 下所有评测文档（按 category 分组）
- 「上传新样本」：上传 + 选 category + 标 expected_issues
- 单个样本详情：展示 `expected_issues`（min_issues_must_hit / must_not_hit / tolerable_total_range）
- **「跑全部样本」按钮** → 用当前字典 + LLM 配置批量跑，对比期望，输出报告：
  ```
  样本                       期望  实际  匹配  漏报  误报  状态
  国电南瑞-2026-04-28.docx   23    21    19    4     2    ⚠ 漏报 4
  test-doc.txt              4     4     4     0     0    ✓
  ```
- 「将当前结果设为期望基线」（校准 expected_issues）
- 「diff 上次回归运行」（看哪些样本变了）

### 5.13 M5 健康度看板 `/admin/detectors`

- 8 个 detector 表格，每行字段：
  - 累计跑过次数 / 累计产出 issues 总数 / 平均每次 issues 数
  - **真实文档命中率（产能指标）** = 该 detector 报出 ≥ 1 个 issue 的检测次数 / 全部用户上传的检测次数（最近 30 天）。反映该 detector 在真实业务流量中的"活跃程度"。
  - **回归样本命中率（质量指标）** = 该 detector 在 L3 回归集（`samples/expected/`）上 must_hit 命中数 / must_hit 总数。反映该 detector 的实际检测准确性。
  - **用户标记的"误报"次数**（来自 IssueFeedback）
  - 当前依赖的字典版本号
- 单 detector 点进去：历史命中分布 / 哪些样本经常命中 / 哪些 issue 反复被标误报
- **按角色聚合**视图：产品提交的文档误报率 vs 售前的对比

### 5.14 M6 配置快照 `/admin/snapshots`

- 列表所有 snapshot：名字 / 创建时间 / 创建人 / 是否自动 / 备注
- 「创建快照」：当前字典 + LLM 配置打包，命名（如 `baseline-v1.0`）
- 单 snapshot 点进去：内容预览（diff 当前配置）
- 「回滚到此快照」按钮（确认弹窗，回滚后字典/LLM 配置全部覆盖）
- **自动 snapshot**：每次字典或 LLM 配置改动**前**自动存一份 `auto-{timestamp}` 兜底

### 5.15 M7 用量与成本 `/admin/usage`

- 按 provider 分组的 token 用量趋势（日/周/月）
- 估算成本（admin 在 M3 配置每个 provider 的单价：input/output 各多少元/M token）
- TOP 10 token 消耗的 runlog（最贵的 10 次）
- 异常告警：单次检测 token > 配置阈值时高亮，触发 `notifier`

### 5.16 M8 维护 `/admin/maintenance`

- `logs/runs/` 占用空间、文件数（如有遗留文件）
- 「清理 X 天前 DetectionRun」按钮（默认 90 天）
- 「清理 X 天前 UploadedFile」（同步从存储删）
- 「导出全量数据 zip」（备份用：DB dump + uploads 打包）
- 「清空 .scratch/」按钮

### 5.17 视觉设计延后说明

下列页面在实施阶段调用 frontend-design / impeccable skill 单独走一轮（含 visual companion）：
- `/` 业务端主页（核心 UX，需要 mockup 对比）
- `/admin/runlogs/[id]` 详情页（信息密度高）
- `/admin/dictionaries` 字典维护（增删改 UI 模式）

不需要 visual companion 的简单页：登录页、M0 用户管理、M3 LLM 配置、M8 维护。

---

## 6. 删除 / 迁移 / 保留 / 新建清单

### 6.1 整体删除

| 路径 | 删除原因 |
|---|---|
| `lib/auditTable.ts` + 单测 | 不再有评分 |
| `lib/validateIssue.ts` 函数体（保留字典另说） | 新架构 LLM 不产 issue，不存在剔除 |
| `app/api/rescore/route.ts` + 单测 | rescore 流程整体砍 |
| `lib/types.ts` 中的：`Dimension`/`Grade`/`AuditEntry`/`AuditVerdict`/`FullResult.total_score`/`.grade`/`.dimensions`/`.audit_table`/`.verdict`/`.audit_meta` | 评分相关类型 |
| 历史 runlog 文件 `logs/runs/*.json` | 保留只读（不删，作为历史档案）；新数据走 DB |
| 根目录 `error.log` / `run1.json` / `run1-audit.json` / `run2.json` / `run2-audit.json` / `rescore-body.json` / `rescore-body-audit.json` | 临时调试产物 |

**安全策略**：旧文件先标 `@deprecated` 不删，等新代码跑通国电南瑞样本通过 `samples/expected/` 比对后，再统一删除。删除单独成 1-2 个 commit 便于回滚。

**删除前置依赖确认**（截至 2026-05-01）：`validateIssue.ts` 和 `auditTable.ts` 的所有 import 调用点仅限 `app/api/score/route.ts` 与 `app/api/rescore/route.ts`。前者将被重写为 `app/api/detect/route.ts`（§6.2），后者整体砍掉。删除时不会留下孤儿 import；ESLint 规则在删除 commit 同时启用，CI 可立即验证。

### 6.2 重写（路径不变或重命名，内部完全重写）

| 路径 | 重写后 |
|---|---|
| `app/api/score/route.ts` | 重命名 → `app/api/detect/route.ts`；老路径返回 410 Gone |
| `app/page.tsx` + 评分相关 component | 全部删除；按 §5 重做 |
| `.skills/presales-full-review/SKILL.md`（~20KB） | 大幅瘦身（≤ 5KB）：仅保留"抽取规则"和"D3 闭环判断 prompt 模板" |

### 6.3 拆分迁移（保留资产，挪位置）

| 当前 | 迁移到 | 形态 |
|---|---|---|
| `lib/validateIssue.ts` 中 `EMPTY_DATA_KEYWORDS` / `FAILURE_KEYWORDS` / `CONCURRENCY_KEYWORDS` | `lib/domain/detectors/d5_boundary.ts` 内联 | 字典常量 |
| `lib/validateIssue.ts` 中 `DEVICE_MODEL_PATTERNS` | `lib/domain/detectors/d6_device.ts` 内联 | 正则常量 |
| SKILL.md 25 个模糊词清单 | `lib/domain/detectors/d4_vagueWord.ts` 内联 | 字典常量 |
| SKILL.md 涉及端映射表 | `lib/domain/detectors/d7_platform.ts` 内联 | 字典常量 |
| `lib/parseDoc.ts` | `lib/platform/docParser.ts` | 内容不变，纯位置迁移 |
| `lib/runLog.ts` | `lib/platform/runLog.ts` | **内容重写**（schema 改 DB），位置迁移 |
| `lib/types.ts` 中非评分类型 | `lib/domain/types.ts` | 仅保留 Requirement / Issue / DetectionReport |

迁移**全部走 git mv**保留文件历史。

### 6.4 保留不动

| 路径 | 原因 |
|---|---|
| `app/api/runlogs/*` | 改造但不重写，挪到 `app/api/admin/runlogs/*` |
| `next.config.mjs` / `tailwind.config.ts` / `postcss.config.mjs` / `vitest.config.ts` / `tsconfig.json` | 工具链 |
| `scripts/` | 已是目录 |

### 6.5 新建

**业务层 detector**（按 §2.4 列出）

**平台层**（12 个文件 + 单测）：详见 §2.4 平台层表

**应用层**：详见 §2.4 应用层表

**数据库工件**：
- `prisma/schema.prisma`
- `prisma/migrations/`
- `prisma/seed.ts`（首个 admin + 默认字典 + 默认 LLM 配置种子）

**部署工件**：
- `Dockerfile`
- `docker-compose.yml`（app + postgres + nginx）
- `nginx.conf`（HTTPS、文件大小限制、反代）
- `docs/DEPLOY.md`（部署手册）

**根目录治理**：
- `.scratch/`（新建空目录 + .gitignore）
- `samples/`（新建，含 README + 子结构）
- `samples/expected/*.expected.json`
- `docs/PRODUCT.md`（从根迁入）
- `docs/ROADMAP.md`（新建，写 v1/v2/v3）

**配置**：
- ESLint 规则文件（强制业务层 import 限制）
- 更新 `.gitignore`
- 更新 `.env.local.example`（含新增的 `DATABASE_URL` / `NEXTAUTH_SECRET` / `LLM_CONFIG_*` 等）

---

## 7. 根目录治理

### 7.1 新目录结构

```
doc-scorer/
├── .scratch/          ← 新建。本地调试产物，全部 .gitignore
├── samples/           ← 新建。评测样本文档
│   ├── README.md
│   ├── presales-flawed/
│   │   ├── 国电南瑞-2026-04-28.docx
│   │   └── test-doc.txt
│   ├── presales-good/
│   │   └── ideal-spec-template.docx
│   └── expected/
│       ├── 国电南瑞-2026-04-28.expected.json
│       └── ...
├── docs/
│   ├── PRODUCT.md     ← 从根迁入
│   ├── DEPLOY.md      ← 新建
│   ├── ROADMAP.md     ← 新建
│   └── superpowers/
├── prisma/            ← 新建
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── lib/
│   ├── domain/        ← 新建（详见 §2.4）
│   └── platform/      ← 新建（详见 §2.4）
├── app/
│   ├── (presales)/    ← 业务端 route group
│   ├── admin/
│   ├── login/
│   └── api/
├── tests/             ← 新建
│   ├── integration/
│   └── fixtures/
├── scripts/
│   └── runRegression.ts  ← 新建
├── Dockerfile         ← 新建
├── docker-compose.yml ← 新建
├── nginx.conf         ← 新建
└── （工具链配置原地）
```

### 7.2 `.gitignore` 追加

```gitignore
# 调试产物
.scratch/
*.log
error.log

# TS 增量缓存
tsconfig.tsbuildinfo

# 上传文件
uploads/

# 环境
.env.local
```

---

## 8. v2 预留接入位

### 8.1 产品端

```
app/pm/                     ← v1 不创建文件，路径保留
app/api/pm/                 ← 同上
lib/domain/publishing/      ← v1 创建空目录 + README.md 占位
                              v2 在此加 issueToWorkItemMapper.ts
lib/platform/integrations/  ← v1 创建空目录 + README.md 占位
                              v2 在此加 yunxiao.ts（云效 MCP 客户端）
```

### 8.2 类型扩展点

```typescript
// lib/domain/types.ts 中预留
export interface Issue {
  // ...
  status?: "open" | "accepted" | "ignored" | "fixed";  // v2 用
}

export interface DetectionReport {
  // ...
  publishing_status?: {                                  // v2 用
    target_system?: "yunxiao";
    pushed_at?: string;
    work_items?: string[];
  };
}
```

### 8.3 ROADMAP 文档

`docs/ROADMAP.md` 明确写：
- v1 范围：业务端 + 管理端（M0-M8）
- v2 范围：产品端 + 云效 MCP 写入
- v2 保留路径：`app/pm/*`, `app/api/pm/*`
- v2 保留目录：`lib/platform/integrations/`, `lib/domain/publishing/`
- 类型扩展点：`Issue.status`, `DetectionReport.publishing_status`

---

## 9. 验收策略与回归测试集

### 9.1 三层验收

| 层 | 范围 | 工具 | 通过条件 |
|---|---|---|---|
| L1 单测 | 每个 detector 独立 | Vitest | 100% pass，覆盖率 ≥ 85% |
| L2 集成测试 | 业务层端到端（mock LLM） | Vitest + mock LLM | 给定输入 → DetectionReport 完全可预测 |
| L3 回归测试 | 真实样本 + 真实 LLM | `scripts/runRegression.ts` + M4 UI | 每个 sample 实际 issues vs `*.expected.json` 匹配率 ≥ 90% |

### 9.2 L1 单测

每个 detector ≥ 8 测试（详见 §3.10）。砍掉所有旧 audit/score 单测（67 → 0）。

### 9.3 L2 集成测试

`tests/integration/detectorPipeline.test.ts`：

```typescript
test("完整流水线 - mock LLM", async () => {
  const mockLLM = createMockLLM({
    extract: () => fixture("requirements-9-items.json"),
    d3: (req) => ({ closed_loop: req.seq !== 4 }),
    rewrite: (issue) => `请补充：${issue.message}`,
  });
  
  const report = await runDetection(rawText, mockLLM);
  
  expect(report.global_warnings.length).toBe(2);
  expect(report.requirement_groups[3].issues).toHaveLength(4);
  expect(report.requirement_groups[3].severity_counts.high).toBe(3);
});
```

### 9.4 L3 回归测试集

#### `*.expected.json` 格式

```json
{
  "sample": "国电南瑞-2026-04-28.docx",
  "version": "v1.0",
  "established_at": "2026-05-15T10:00:00Z",
  "established_by": "你@公司.com",
  "min_issues_must_hit": [
    { "detector": "D1_numeric_consistency", "affected_seq": 4, "evidence_substring": "200" },
    { "detector": "D5_boundary_handling", "affected_seq": 4 },
    { "detector": "D2_term_drift", "evidence_substring": "用户类别" }
  ],
  "must_not_hit": [
    { "detector": "D4_vague_word", "affected_seq": 9, "reason": "seq=9 是产品自写，无模糊词" }
  ],
  "tolerable_total_range": [18, 28]
}
```

#### Runner

`scripts/runRegression.ts` CLI + M4 管理端 UI 双入口。CI 跑 L1+L2，**手动触发** L3（消耗真实 LLM token）。

### 9.5 上线前必须达到的指标

| 指标 | 目标 | 当前 baseline |
|---|---|---|
| 国电南瑞 docx 跑 8 次，issues 数标准差 | ≤ 2 | 评分标准差 ≈ 25 |
| 国电南瑞 must_hit 命中率 | 100% | 60-70% |
| `ideal-spec-template` 误报数 | ≤ 2 | 未知 |
| L3 总样本通过率 | ≥ 90% | 未知 |
| 单次检测 P50 耗时 | ≤ 30s | 30-65s |
| 50 并发上传 + 10 并发检测压测 | 不报错 | 未测 |

### 9.6 样本积累计划

v1 上线前 L3 样本集 ≥ 6 个：
- 已有：国电南瑞 + test-doc（2）
- 手工合成：D2/D3/D5 各专项样本（3-4）
- 手工良好：1 份"标杆良好"样本（1）

后续滚动扩充。

---

## 10. 时间盒估算

| 阶段 | 预估周期 |
|---|---|
| spec 完成 + reviewer 通过 | 1-2 天 |
| writing-plans 拆任务 | 0.5 天 |
| L1 单测 + 业务层实施（domain 全部） | 5-7 天 |
| L2 集成测试 + 平台层（DB/auth/queue/storage） | 4-6 天 |
| 管理端 M0-M8 全套 UI | 5-8 天 |
| 业务端 UI（含 frontend-design skill 视觉迭代） | 3-5 天 |
| 部署（Docker/Nginx/Postgres） | 1-2 天 |
| L3 回归 + 调字典 + 上线前最后跑通 | 2-3 天 |
| **总计** | **约 21-33 天** |

---

## 11. 设计原则总结

1. **YAGNI 严格执行**：砍掉钉钉 SSO、Team 模型、SSE、BullMQ、Redis、多组织
2. **代码主导稳定性**：80% 检测在代码侧，LLM 只做窄任务
3. **分层强约束**：ESLint 规则保证业务层不接触 IO/网络
4. **可观察性优先**：M5 健康度 + LLM trace + 误报反馈，长期判断系统健康
5. **可回滚优先**：M6 快照 + 字典版本历史 + 旧文件 deprecated 渐进删除
6. **预留 v2 不实现 v2**：路径/目录/类型字段占位，但绝不写半成品代码

---

## 12. 开放问题（实施阶段再定）

1. **AES 加密 LLM API key 的 master key 怎么管**：写 .env？K8s secret？v1 用 .env，v2 考虑 KMS
2. **Issue.id 的具体生成规则**：当前提议 `{detector}_{seq}_{slot}`，slot 编号生成算法待 plan 阶段确定
3. **rewriter LLM 调用打包策略**：单次最多打包多少 issue？建议 5-10 个一批，plan 阶段验证
4. **D2 同义词字典初始内容**：v1 起步用最小集（user/人员、订单/工单 等 5-8 对），M2 由 admin 滚动扩充
5. **Postgres 版本**：建议 15+（JSONB 性能 + 操作符完整）
6. **NextAuth 还是 Auth.js v5**：v5 更现代，v1 直接用 v5
7. **是否引入 Drizzle 替代 Prisma**：当前推荐 Prisma（生态成熟），如团队对 Drizzle 更熟悉可换

---

## 附录 A：与历史 spec 的关系

- **2026-04-30 A3 重设计**：那一版试图通过 SKILL.md 5 铁律 + audit_table 强制结构解决漏报。落地后揭示"单次大 LLM 调用物理限制"——证明纯 prompt 改进不可持续。
- **2026-05-01 audit_table 重设计**：把"代码独占评分"落地，但仍依赖 LLM 全量产出 audit_table，导致 12-82 分波动。
- **本 spec**：彻底放弃"评分"产品定义，从根上改为"检测器"。继承 audit_table spec 的**分层解耦思想**，但把 LLM 的职责进一步收窄到 3 个窄任务。

A3 spec 中的 4 维度评分 / total_score / 等级换算 / scoreFromAudit 函数等概念**全部废弃**。
