// app/api/detect/route.ts
import { NextResponse } from "next/server";
import { parseDocument } from "@/lib/platform/docParser";
import { createLLMFromActiveConfig } from "@/lib/platform/llm";
import { runDetectionPipeline } from "@/lib/domain/pipeline";

/**
 * 应用层最小检测入口(spec §6.2)。
 * P2:仅 multipart 上传 + 同步跑流水线 + 返回 JSON。
 * P3 加:鉴权 / 队列 / 持久化 / 配额。
 */
export async function POST(request: Request) {
  try {
    const fd = await request.formData();
    const file = fd.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "missing 'file' field" }, { status: 400 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    // P1 parseDocument 返回 ParsedDocument = { text, format }；流水线只要正文
    const parsed = await parseDocument(buf, file.name);
    const llm = await createLLMFromActiveConfig();
    const report = await runDetectionPipeline(parsed.text, llm);

    return NextResponse.json(report, { status: 200 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
