import { readFileSync } from "fs";
import { join } from "path";

const SKILL_PATH = join(
  process.cwd(),
  ".skills",
  "presales-full-review",
  "SKILL.md"
);

let cached: { body: string; mtime: number } | null = null;

/**
 * 读取 .skills/presales-full-review/SKILL.md，剥离 YAML frontmatter，返回正文作为 system prompt。
 * 开发模式下每次调用都重新读盘（方便编辑 skill 后立即生效）；生产模式下进程内缓存。
 */
export function getSystemPrompt(): string {
  const isDev = process.env.NODE_ENV !== "production";
  if (!isDev && cached) return cached.body;

  const raw = readFileSync(SKILL_PATH, "utf-8");
  // 剥离 frontmatter (--- ... ---) 块
  const body = raw.replace(/^---\n[\s\S]*?\n---\n/, "").trim();

  cached = { body, mtime: Date.now() };
  return body;
}

export function buildUserMessage(docText: string): string {
  // 输入裁剪由 route.ts 按模型上下文窗口统一处理
  return `请对以下售前需求确认单进行严格评审。务必：

① 抽取 extraction（仅 SKILL 列出的字段，禁止多输出）；
② 对每一条需求，依次走 13 项清单（A 完整性 + B 精确性 + C 完备性 + D 可执行性 + E 涉及端 + **F 内部一致性**），每个失败项独立成一条 issue，不允许合并；
③ **F 类必查**：name / description / reason 三者的关键名词、单位、量纲、数值是否一致？例如 name "200 个人" vs description "200 条" 必须当 ambiguity 报；
④ 完成后，主动做 Step 4 的 5 大类（G-K）交叉扫描，每发现一处不一致就加一条 type:"global" issue；
⑤ 按 4 维度计分；
⑥ 输出前自检 7 条（**特别关注：如果 issues 数 < 需求数 × 2，几乎肯定漏报，重新检查**）；
⑦ 始终只输出合法 JSON，不附加任何文字。

文档原文如下：

---
${docText.trim()}
---`;
}
