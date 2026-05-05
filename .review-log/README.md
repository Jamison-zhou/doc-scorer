# 自主代码审查日志

本目录记录用户授权下的自主审查流程。每次会话产生一组带时间戳的文件，便于回溯。

## 流程

1. **codex-code-review**（本地规范 + 逐文件逻辑 + 可选 Codex 深度）
   - 输出：`<时间戳>_codex-review_findings.md`（问题清单 + 严重度）
   - 若发现 bug：`<时间戳>_codex-review_fixes.md`（修复记录 + 文件 diff 说明）
2. **brainstorming**（功能/架构/UX 改进探索）
   - 输出：`<时间戳>_brainstorming_ideas.md`（按优先级排序的改进项）
3. **本次会话总结**：`<时间戳>_summary.md`

## 文件命名

`YYYY-MM-DD_HHMMSS_<阶段>_<类型>.md`
