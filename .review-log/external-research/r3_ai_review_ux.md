# R3 AI 文档评审 UX 调研

> 调研日期: 2026-05-05 | 调研员: AI UX Research Agent
> 字数: ~2800

---

## 建议呈现的 4 种业界 Pattern + 优劣

### Pattern 1: 右侧 Sidebar 列表 (Grammarly 模式)

**代表产品**: Grammarly Editor、Grammarly for Google Docs、PaperPal Word 插件

**交互机制**:
- 正文中问题处用颜色下划线标注（红=语法错误，蓝=风格建议，黄=清晰度）
- 右侧 sidebar 显示按严重度分组的完整建议列表，可滚动
- 点击 sidebar 条目 → 跳转到正文对应位置 + 展开一键"Accept"按钮
- 一键应用：点 Accept 即替换，无需二次确认

**优点**:
- 全局鸟瞰：用户一眼看到"有 23 个问题"，不会遗漏
- 不打断写作流（不强制弹窗）
- 适合 10-50 条建议量的场景

**缺点**:
- 窄屏体验差（sidebar 占 30% 宽度）
- 高密度建议时列表变得难以扫视
- 用户研究显示：若问题超过 30 条，用户倾向于直接关闭 sidebar

**采纳机制**: Grammarly 在后台用事件追踪（suggestion_id → accepted/dismissed），在 Business 版的 Analytics Dashboard 展示"team suggestion acceptance rate"趋势图，但不披露具体算法。

---

### Pattern 2: Inline Tooltip / 气泡卡片 (Word Copilot / Notion AI 模式)

**代表产品**: Microsoft Copilot in Word（2025-2026 新版）、Notion AI、DeepL Write

**交互机制**:
- AI 建议以 Word 原生 Track Changes 格式呈现：删除内容显示删除线，新增内容显示彩色插入
- 每个建议附带解释性 Comment："Copilot 认为此句主语模糊，建议改为…"
- 用户可在 Comment 气泡中直接回复/追问，形成对话式审阅
- 批量接受：支持"Accept All Copilot Changes"

**优点**:
- 与现有 Word 审阅流程无缝融合，零学习成本
- 逐词级 diff 直观，用户知道"哪个词"被改了
- Comment 线程保留了 AI 的推理理由，降低"盲目接受"风险

**缺点**:
- 大量 Track Changes 时视觉噪声严重
- 不适合非 Word 环境（Web/移动端体验降级）

---

### Pattern 3: PR-style 行内评论 (GitHub Copilot Review 模式)

**代表产品**: GitHub Copilot Code Review、Reviewable、Linear

**交互机制**:
- 每条建议挂载到具体行号/段落，显示"建议原因 + 改写示例"
- 用户可点 Accept（直接 apply patch）或 Dismiss（标注忽略原因）
- 相同类型问题自动归集为一条 batch comment，减少噪声
- 平均每次评审 5.1 条建议；71% 的评审有实质性建议，29% 静默（无问题才是好文档）

**优点**:
- 粒度精准，建议和上下文绑定，不会"找不到是哪里"
- Batch autofix 一次解决一类问题（如统一标点格式）
- 以"是否在合并前解决"作为采纳率的硬指标，比点击追踪更可靠

**缺点**:
- 文档评审迁移 PR 模式有认知门槛（用户不熟悉 diff 语法）
- 不适合非结构化长文（诗歌、叙事文）

---

### Pattern 4: 分段结构化评分 + 展开建议 (PaperPal AI Review 模式)

**代表产品**: PaperPal（学术）、Scribbr、Trinka

**交互机制**:
- 按文档章节（摘要/方法/结论）或维度（逻辑/语法/格式）给出评分
- 顶层展示各维度等级（如"逻辑结构: B+，需要加强论据"）
- 用户点击具体维度 → 展开该维度下的 3-5 条具体建议
- 支持自定义检查项（"只检查方法论"）

**优点**:
- 结构化降低认知负荷，先看总分再看细节
- 教学价值高：用户理解"为什么这里有问题"
- 适合 > 30 条建议的长文档场景

**缺点**:
- 分层交互多，快速修改体验不如 Grammarly
- 评分数字容易让用户产生争议（"凭什么 B+？"）

---

## 采纳率追踪的真实方案

### Grammarly Business: 事件流 + 建议 ID

Grammarly 在客户端为每条建议生成 unique `suggestion_id`，用户 Accept/Dismiss 时触发事件上报。Analytics Dashboard 展示：
- **Suggestions applied rate**: 应用建议数 / 展示建议数（按周/月）
- **Top mistake categories**: 哪类错误被用户接受最多
- **Writing growth over time**: 错误密度趋势（错误数/千字）

**问题**: 用户关闭 Grammarly 后手动改写的情况无法追踪，实际"真实采纳率"被低估。

### GitHub Copilot: 解决率 (Resolution Rate)

更可靠的指标：**"flagged issue 在 merge 前是否被 resolved"**。

实现方式：
1. 给每条评审意见打 `comment_id` + 关联到具体 diff hunk
2. PR merge 前重新扫描，检测同一位置的问题是否消失
3. 如果代码片段已修改（即使改法不同于建议），也算"addressed"

**优势**: 不依赖用户点击"Accept"按钮，追踪实际改动行为。

### 内容 Hash 方案的已知翻车

业界踩过的坑：
- **严格 Hash 匹配**（MD5 全文 hash）：用户改了一个逗号 → 整段 hash 变化 → 系统认为"建议未采纳" → 采纳率虚低
- **纯位置匹配**（第 3 段第 2 句）：用户在前面插入了一段 → 位置漂移 → 建议对不上
- **Grammarly-style 客户端 patch**：建议以结构化 JSON 存储（`{from: "原文", to: "建议文"}` + 位置 anchor），apply 时直接 patch，天然绑定。但用户拒绝后手动改写仍无法捕获。

### 推荐方案: 模糊语义匹配 + 版本 diff

实践上较可靠的方案：
1. 给每条建议打 `issue_id` + 记录原始文本片段（40-60 字上下文窗口）
2. 用户提交新版本 → 用 fuzzy string matching（阈值 70%+）在新文档中定位同一区域
3. 比对该区域是否包含原有问题特征（如：主被动语态、特定词汇）
4. 相似度 > 90% 且问题特征消失 → 算"采纳"；60-90% → 进入人工审核队列

---

## 文档 Diff / 版本对比的最佳实践

### Word Track Changes vs GitHub PR Diff

| 维度 | Word Track Changes | GitHub PR Diff |
|------|------|------|
| 粒度 | 字符级 | 行级（可配置为词级）|
| 上下文 | 展示全文 + 高亮变更 | 仅展示变更前后各 3 行 |
| 理由说明 | Comment 附注 | Comment 线程 |
| 跨版本 issue 追踪 | 不支持 | 支持（关联 issue number）|
| 适合场景 | 协作编辑 | 代码/结构化文档评审 |

### Tiptap AI Suggestion Diff View (新兴 OSS 方案)

Tiptap 的 AI Suggestion 扩展提供了一种"预览再应用"模式：
- 红色 = 删除内容，绿色 = 新增内容（可自定义 CSS 变量）
- 用户在 diff 预览状态下逐条 Accept/Reject，确认后才 patch 文档
- 与"AI Changes"扩展区分：前者是 apply 前预览，后者是 apply 后复盘

**用户使用频率**: 行业数据显示 diff 视图是**低频但高价值**功能——用户在提交重要版本前（如发给客户/答辩前）高频使用，日常编辑中较少主动打开。

### 跨版本 Issue 演化追踪

PaperPal/Trinka 的做法：
- 每次提交新版本时，系统自动对比"上次发现的问题清单"
- 展示三类状态：已解决 (Resolved)、仍存在 (Persisting)、新引入 (New)
- 可按"仍存在"过滤，让用户聚焦未完成的工作

这种"issue lifecycle"视图被学术用户评价为"最有价值的功能之一"，但开发成本高，需要可靠的跨版本 issue identity。

---

## 关键反 Pattern

### 1. 建议海（Suggestion Flood）
**现象**: AI 给出 40+ 条建议，用户直接关闭工具。
**数据**: Grammarly 内部研究（间接来源）显示，当一次展示超过 20 条建议时，Dismiss All 点击率显著上升。
**解法**: 分优先级分批展示；首屏只展示 Top 5 Critical；其余折叠。

### 2. 建议质量崩塌 → 信任破产
**现象**: AI 误判（false positive 率 15-25%），用户开始质疑所有建议的可信度。
**解法**: GitHub 经验——在评审质量无法保证时，宁可"沉默"（29% 的评审不输出任何建议），也不滥发低置信度建议。**宁缺毋滥。**

### 3. "建议没法直接 Apply"的摩擦
**现象**: AI 给出"建议改写第三段"但不给具体改法，用户需要自己动手，体验接近"没有建议"。
**解法**: 每条建议必须提供具体改写文本（可直接 paste 或 one-click apply），解释说明是次要的。

### 4. 过度礼貌 → 用户无法行动
**现象**: AI 反馈用语过于模糊温和（"或许可以考虑……"），用户不知道这是"必须改"还是"随便"。
**解法**: 学生/专业用户的研究一致显示：**用户更希望得到明确的方向指引**，而非一味的鼓励式语言。

### 5. 进度追踪虚假满足感
**现象**: 勋章/连续签到等游戏化机制让用户"感觉在进步"但实际写作能力没变。
**解法**: 基于错误密度趋势（错误数/千字随时间的变化）的进度可视化，比勋章更能反映真实改进。

---

## 对教官风产品的 UX 建议清单

1. **评语用"问题定性 + 具体改法"两段式**: "此处主语缺失（问题定性），建议改为：'XXX 系统将于…'（具体改法）"。避免只有定性没有改法。

2. **严重度强制分级，首屏只显示 Critical**: 10-50 条建议时，首屏仅展示 3-5 条最高优先级，其余用"另有 N 条建议"折叠，用户主动展开。

3. **一键 Apply，但保留 Undo**: 降低应用门槛（不要二次确认），但确保 Ctrl+Z 可撤回。摩擦越低，采纳率越高。

4. **建议语气：直接 + 无攻击性**: 不用"这里写错了"，改用"此句结构不清晰 → 改写建议："。教官风 ≠ 批判，而是精准指令。参考军事手册语体：陈述事实 + 给出动作。

5. **进度反馈用"错误密度曲线"而非徽章**: 展示每千字错误数随版本迭代的下降曲线，配以"本次较上次减少 N 个问题"的文字摘要。无需积分、连击。

6. **跨版本 Issue 演化必须做**: 用户提交 V2 后，明确标出"已解决 5 项 / 仍存在 3 项 / 新引入 2 项"，避免重复审查相同问题。

7. **采纳率追踪用语义模糊匹配，而非严格 Hash**: 避免用户改了一个字就被判定"未采纳"，设置 70% 相似度阈值 + 问题特征检测。

8. **"沉默优于噪声"原则**: 低置信度建议宁可不展示。参考 GitHub Copilot：71% 评审才输出建议，宁缺毋滥，维护系统公信力。

9. **Diff 对比作为"提交前检查"入口**: 不默认显示，但在用户准备"最终提交"时主动推送 diff 视图，契合高价值使用场景。

10. **为拒绝建议提供理由选项**: 用户 Dismiss 时提供快选（"已知晓"/"此处无需改"/"建议有误"），既减少摩擦，又为模型优化提供信号。

---

## 一句话结论

业界最有效的 AI 文档评审 UX 是：**分优先级、能直接 Apply、附 diff 可溯源**——教官风产品的核心是"精准指令 + 无摩擦执行"，而非批判语气，进度感来自可量化的错误密度下降，不需要徽章。

---

## 参考来源

- [Grammarly Business Analytics](https://www.grammarly.com/business/analytics)
- [GitHub Copilot: 60 million code reviews and counting](https://github.blog/ai-and-ml/github-copilot/60-million-copilot-code-reviews-and-counting/)
- [Copilot in Word: Word-Level Track Changes](https://windowsnews.ai/article/microsoft-copilot-in-word-gains-word-level-track-changes-comments-and-enhanced-structure-features.413242)
- [Tiptap AI Suggestion Diff View](https://tiptap.dev/docs/content-ai/capabilities/suggestion/features/diff-view)
- [Paperpal AI Review 2025](https://skywork.ai/blog/paperpal-ai-review-2025-academic-writing-assistant/)
- [Shape of AI - UX Patterns](https://www.shapeof.ai/)
- [Why most gamification fails](https://www.wongdoody.com/insights/why-most-gamification-fails-and-what-product-designers-should-do-instead)
- [AI-driven feedback system for academic writing - ScienceDirect](https://www.sciencedirect.com/science/article/pii/S2666920X25001511)
- [Overusing AI is ruining UX - LogRocket](https://blog.logrocket.com/ux-design/avoiding-ai-overuse-in-ux/)
- [AI Document Comparison Tools 2026 - Docsie](https://www.docsie.io/blog/articles/ai-document-comparison-tool-2026/)
