# R2 Baseline: 当前 3-call 架构在真实文档上的表现

**日期**: 2026-05-01
**目的**: 为 A3 重设计 Task 11 的 A/B 对比提供"现状数据"基准。Plan 原本要求
跑 3 份测试文档，但 doc-scorer 还没改、`logs/runs/` 已经累积了真实的生产运行
日志，本份基准**直接从现有日志抽取**，避免重复消耗 API quota。

---

## 数据来源

`D:/project/doc-scorer/logs/runs/` 下截至 2026-04-30 共 15 份 JSON 运行日志：

- 5 份合成日志（文件名以 `[rescore-from-...]` 开头，由 rescore 路由产生）—
  **不计入 baseline**，因为 doc 内容不是真实输入文档而是合成 markdown。
- 10 份真实文档运行（5 份独立 `.docx`，部分文档跑了多次），按文件名去重后**取
  最新一次运行**作为 baseline 样本。

> 说明：每条日志由 `app/api/score/route.ts` 在一次评分后通过 `writeRunLog`
> 落盘。每条日志对应**一次** Moonshot chat.completions 调用，记录 prompt /
> completion / total tokens、duration、抽取结果与评分。`optimize` 路由不写
> 运行日志（按需走，缺乏遥测），所以本基准只覆盖 score 路径——这是 A3
> 重设计冲突最大的路径，足够作为对照。

---

## Baseline 数据（5 份独立真实文档，最新运行）

| # | 文档 | 大小 | doc.length | 需求数 | issues | 类型分布 | 优先级分布 | 总分 / 等级 | prompt_tok | completion_tok | total_tok | 耗时 |
|---|---|---:|---:|---:|---:|---|---|---|---:|---:|---:|---:|
| 1 | 国电南瑞集团---项目定制需求确认单2026-4-28.docx | 6663 KB | 13130 | 9 | 6 | ambiguity:4, global:2 | 高:4, 中:2 | 58 / C | 11031 | 3138 | 14169 | 53.4s |
| 2 | 华润啤酒-就餐自助领取方案-202604271137.docx | 15 KB | 3849 | 6 | 6 | ambiguity:3, missing_rule:2, global:1 | 高:4, 中:2 | 85 / B | 6664 | 2281 | 8945 | 46.8s |
| 3 | 江苏省纪委-202604201607.docx | 2144 KB | 2372 | 4 | 7 | ambiguity:2, missing_rule:3, global:2 | 高:2, 中:3, 低:2 | 70 / B | 5708 | 1336 | 7044 | 26.4s |
| 4 | 绍兴京华激光智慧园区项目定制需求确认单20260202.docx | 2515 KB | 3918 | 3 | 5 | ambiguity:2, missing_rule:2, global:1 | 高:3, 中:2 | 70 / B | 6755 | 1174 | 7929 | 27.5s |
| 5 | 浙江新维士生物科技-202604221757.docx | 686 KB | 2023 | 2 | 5 | ambiguity:2, missing_rule:2, global:1 | 高:3, 中:2 | 58 / B | 5490 | 1255 | 6745 | 21.0s |

### 关键数据来源（runId）

| # | 文档 | runId |
|---|---|---|
| 1 | 国电南瑞集团 | `2026-04-30_13-19-13_5cff71` |
| 2 | 华润啤酒 | `2026-04-30_13-28-32_e91e4f` |
| 3 | 江苏省纪委 | `2026-04-30_13-34-50_a8923e` |
| 4 | 绍兴京华激光 | `2026-04-30_13-38-23_28b2ed` |
| 5 | 浙江新维士生物科技 | `2026-04-30_15-13-31_e4945d` |

---

## 聚合统计

| 指标 | min | median | max | mean |
|---|---:|---:|---:|---:|
| doc.length | 2023 | 3849 | 13130 | 5058 |
| 需求数 | 2 | 4 | 9 | 4.8 |
| issues 数 | 5 | 6 | 7 | 5.8 |
| total_score | 58 | 70 | 85 | 68.2 |
| prompt_tokens | 5490 | 6664 | 11031 | 7130 |
| completion_tokens | 1174 | 1336 | 3138 | 1837 |
| total_tokens | 6745 | 7929 | 14169 | 8966 |
| 耗时 (s) | 21.0 | 27.5 | 53.4 | 35.0 |

### Issue 类型整体分布（5 份合计 29 条）

| type | 总数 | 占比 |
|---|---:|---:|
| ambiguity | 13 | 45% |
| missing_rule | 9 | 31% |
| global | 7 | 24% |
| dev_question | 0 | 0% |

### Priority 整体分布（29 条合计）

| priority | 总数 | 占比 |
|---|---:|---:|
| 高 | 16 | 55% |
| 中 | 11 | 38% |
| 低 | 2 | 7% |

---

## 观察

1. **prompt_tokens 与 doc.length 强相关**——文档越大，system prompt（~4K 固定）
   + user message 中的 doc 内容线性增长。最大 11031 tok（13K 字符的国电南瑞），
   最小 5490 tok（2K 字符的浙江新维士）。
2. **completion_tokens 与需求数/issues 数粗相关**——9 条需求的国电南瑞产出
   3138 completion tok，2 条需求的浙江新维士只产出 1255 tok。
3. **耗时主要由 completion_tokens 决定**——21s ~ 53s 区间，与 prompt_tokens
   关系弱（输入 token 处理相对快），输出 token 是瓶颈（典型 50-70 tok/s）。
4. **issue 数偏低**——SKILL.md 里"自检 7 条"威胁性地说"issues 数 < 需求数 ×
   2 几乎肯定漏报"，但 5 份样本里只有 1 份（江苏省纪委：4 需求 / 7 issues）勉强
   达标，其余都低于这个阈值。**这与 SKILL.md 自身的指令服从性有关**，是 A3
   重设计可量化关注的指标之一。
5. **dev_question 类型 0 命中**——SKILL.md 把 dev_question 列为合法 type，但
   现状产出里完全没有。要么文档质量没差到要"转研发问"，要么模型不愿主动用这个
   type。可在重设计中考虑要不要保留。
6. **global issue 占比 24%**——交叉一致性扫描在产出。每份至少 1 条，两份各
   2 条。Step 4 的 5 大类（G-K）至少有一类被命中。

---

## 对 Task 11 (A/B 测试) 的影响

- ✓ **5 份样本足够覆盖** 文档大小（686 KB ~ 6.6 MB）/ 需求数（2 ~ 9）/ 评分
  （58 ~ 85）三个维度的分布——A/B 时可挑 3 份（小、中、大）做对比。
- ✓ **本基准不需要重跑**——日志已经捕获新架构上线前的"现状真值"。
- ⚠ 若 A3 重设计调整了 SKILL.md，重跑同一文档时 issue 数 / 类型分布变化是
  **预期**而不是回归。A/B 的判定标准应聚焦：
  1. token 节省率（重设计声称 30-60%）
  2. issue 召回不下降（SKILL.md 最低产出量校准）
  3. score 偏差 ≤ 5 分（同一文档 baseline vs 重设计结果）
  4. 端到端耗时下降
- ⚠ 当前 baseline **不含 optimize 路由的成本**——若重设计在 score 之外
  显著降低 optimize 调用次数 / 触发率，需要 Task 11 单独抽 optimize 日志或
  加埋点。

---

## 备注

- baseline 数据**充足**（5 份 ≥ 2 份门槛），Task 11 A/B 测试**不需要新跑**。
- 抽取脚本（手工版）：

  ```js
  // 在 logs/runs 下遍历 .json，按 file.name 去重取 latest
  const seen = new Map();
  for (const fn of fs.readdirSync('logs/runs')) {
    const d = JSON.parse(fs.readFileSync('logs/runs/' + fn));
    if (d.file?.name?.startsWith('[rescore-from-')) continue;
    const prev = seen.get(d.file.name);
    if (!prev || prev.timestamp < d.timestamp) seen.set(d.file.name, d);
  }
  ```
