import type { LLMClient } from "@/lib/platform/llm";
import type { ExtractedDoc, Platform, Requirement } from "./types";

export const EXTRACTOR_SYSTEM_PROMPT = `你是结构化抽取助手。读入售前需求确认单原文，输出严格 JSON。

只抽取以下字段：
- project_name: string
- delivery_date?: string (yyyy-mm-dd 或自由文本)
- client_contact?: { name: string, contact_info: string }
- requirements: array of {
    seq: number,             // 需求序号 1..N
    name: string,             // 需求名（标题）
    platforms: array,         // 取值：web | mobile | admin-app | device | web-ordering
    description: string,      // 需求描述正文
    reason: string            // 新增原因（背景）
  }

【极重要】复选框解析规则 (优先级最高,会直接影响下游误报):
售前需求确认单的"涉及哪些端"是一组复选框,可能有 5~6 个候选端。**只把已勾选的端写进 platforms[],未勾选的必须排除**。

已勾选符号 (这些符号后面跟的端 → 收): ☑ ✓ ✔ ☒ ■ ●(实心)
未勾选符号 (这些符号后面跟的端 → 必须跳过): □ ☐ ▢ ○(空心)

完整例子:
原文「新增的功能涉及哪些端: ☑web ☑api □管理端APP □设备 □网页点餐」
→ platforms: ["web"]
   理由: web 前是 ☑ 收;api 不是合法 platform 值跳过;后 3 项前是 □ 必须排除

原文「新增的功能涉及哪些端: ☑web ☐移动端 ☑管理端App ☐设备 ☐网页点餐」
→ platforms: ["web", "admin-app"]

如果整行只列了 5 个端但**没有任何符号**(纯文本),才把整行所有合法端收进 platforms。
如果某行**全是 □** (一个 ☑ 都没),返回 platforms: [] 空数组。

平台规范化 (必须严格 ☑ + 关键词联用):
- "☑web" / "☑后台管理" / "☑PC 端" / "☑网页" → "web"
- "☑移动端" / "☑小程序" / "☑H5" / "☑App" → "mobile"
- "☑管理端 App" / "☑管理端App" → "admin-app"
- "☑设备" → "device"
- "☑网页点餐" → "web-ordering"

严禁输出其他字段(steps / trigger / report / biz_manager / engineer / software_versions / deploy_env / hardware / history)。
严禁省略需求条目;如原文有 9 条需求,requirements 数组必须有 9 项。
`;

const VALID_PLATFORMS = new Set<Platform>(["web", "mobile", "admin-app", "device", "web-ordering"]);

export async function extractDocument(rawText: string, llm: LLMClient): Promise<ExtractedDoc> {
  const result = await llm.call<unknown>({
    system: EXTRACTOR_SYSTEM_PROMPT,
    user: rawText,
    jsonSchema: { type: "object" },
    temperature: 0,
    // 显式给 60s timeout,避免 DB 里 active LLMConfig 设了过小的 default
    // (如 mimo-v2.5-pro 这种大模型 + 长文档 30s 不够)。
    // 跟 d0_holisticReview 的 60_000 对齐。
    timeout: 60_000,
    traceContext: { stage: "extract" },
  });

  if (!result.json || typeof result.json !== "object") {
    throw new Error("Extractor: LLM did not return JSON");
  }
  const raw = result.json as Record<string, unknown>;
  if (!Array.isArray(raw.requirements) || raw.requirements.length === 0) {
    throw new Error(`Extractor: no requirements found (got ${(raw.requirements as unknown[])?.length ?? "undefined"})`);
  }

  const requirements: Requirement[] = (raw.requirements as Array<Record<string, unknown>>).map((r, idx) => ({
    seq: typeof r.seq === "number" ? r.seq : idx + 1,
    name: String(r.name ?? ""),
    platforms: Array.isArray(r.platforms)
      ? (r.platforms as unknown[]).filter((p): p is Platform => typeof p === "string" && VALID_PLATFORMS.has(p as Platform))
      : [],
    description: String(r.description ?? ""),
    reason: String(r.reason ?? ""),
  }));

  return {
    project_name: String(raw.project_name ?? "未识别项目"),
    delivery_date: raw.delivery_date ? String(raw.delivery_date) : undefined,
    client_contact: raw.client_contact && typeof raw.client_contact === "object"
      ? {
          name: String((raw.client_contact as Record<string, unknown>).name ?? ""),
          contact_info: String((raw.client_contact as Record<string, unknown>).contact_info ?? ""),
        }
      : undefined,
    requirements,
  };
}
