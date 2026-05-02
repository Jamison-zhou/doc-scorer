---
name: presales-full-review
description: 售前需求确认单结构化抽取。从售前文档原文抽取 project_name + 需求清单（5 字段），输出严格 JSON。触发词：抽取需求文档、解析需求确认单、document extraction。
---

# 售前需求确认单 — 结构化抽取 Skill（P2 瘦身版）

> **运行模式**：程序化 API 单次调用，始终输出 JSON，不与用户交互。
>
> **本 skill 仅负责"抽取"** —— 缺陷检测、改写建议、严重度评分都已迁到代码侧 detector（`lib/domain/detectors/`）+ LLM 调用（D3 闭环 / rewriter）。本文件仅是 LLM 抽取阶段的 prompt 锚点。
>
> 详见 spec：[detector-redesign](../../docs/superpowers/specs/2026-05-01-detector-redesign-design.md) §3 + §6.2。

---

## 执行流程

### Step 1：输入校验

| 校验条件 | 动作 |
|---------|------|
| 文档内容为空字符串或缺失 | 输出 `{"error": "NO_DOCUMENT", "message": "文档内容为空"}` 后停止 |
| 内容无法识别为需求确认单结构 | 输出 `{"error": "UNRECOGNIZED_FORMAT", "message": "无法识别为需求确认单结构"}` 后停止 |
| 内容有效 | 进入 Step 2 |

### Step 2：结构化抽取

**只抽取以下字段，严禁多输出**：

```json
{
  "project_name": "string",
  "delivery_date": "string?  // yyyy-mm-dd 或自由文本",
  "client_contact": { "name": "string", "contact_info": "string" } ,
  "requirements": [
    {
      "seq": "number  // 1..N",
      "name": "string  // 需求名（标题）",
      "platforms": ["array  // 取值见下方平台规范化表"],
      "description": "string  // 需求描述正文",
      "reason": "string  // 新增原因（背景）"
    }
  ]
}
```

**严禁输出其他字段**（`steps` / `trigger` / `report` / `biz_manager` / `engineer` / `software_versions` / `deploy_env` / `hardware` / `history` 等前端不展示，浪费 token）。

**`platforms[]` 规范化**：

| 文档原文 | 规范值 |
|---------|--------|
| ☑web / 后台管理 / PC 端 / 网页 | `web` |
| ☑移动端 / 小程序 / H5 / App | `mobile` |
| ☑管理端APP / 店长端 | `admin-app` |
| ☑设备 / 硬件 | `device` |
| ☑网页点餐 | `web-ordering` |

**严禁省略需求条目**：原文有 N 条需求，`requirements` 数组必须有 N 项；不允许合并或跳过。

---

## 已迁到代码侧（不在本 skill 范围）

| 原 Step | 现实现 |
|---|---|
| 13 项强制审查清单 | `lib/domain/detectors/d{1,4,5,6,7,10}_*.ts`（代码 detector） |
| 闭环 / 主体-触发-结果 三件套审查 | `lib/domain/detectors/d3_closedLoop.ts`（LLM 调用 ②，prompt 在代码常量） |
| 跨需求术语漂移扫描 | `lib/domain/detectors/d2_termDrift.ts`（代码聚类） |
| 改写建议（proposal） | `lib/domain/rewriter.ts`（LLM 调用 ③，按 issue 批量打包） |
| 严重度 / 评分 | 代码 detector 写死 `severity: high/mid/low`；P2 后无 0-100 分、无 S/A/B/C 等级 |
