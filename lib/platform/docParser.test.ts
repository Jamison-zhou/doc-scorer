import { describe, it, expect } from "vitest";
import { parseDocument } from "./docParser";
import { readFileSync } from "fs";
import { join } from "path";

describe("platform/docParser", () => {
  const samplesDir = join(process.cwd(), "samples");

  it("解析 nanrui-2026-04.docx 返回非空文本与元信息", async () => {
    const buf = readFileSync(join(samplesDir, "presales-flawed/nanrui-2026-04.docx"));
    const result = await parseDocument(buf, "nanrui-2026-04.docx");
    expect(result.text.length).toBeGreaterThan(1000);
    expect(result.format).toBe("docx");
    expect(result.text).toContain("项目"); // 售前文档高频词
  });

  it("解析 ideal-template-2026.docx 返回非空文本", async () => {
    const buf = readFileSync(join(samplesDir, "presales-good/ideal-template-2026.docx"));
    const result = await parseDocument(buf, "ideal-template-2026.docx");
    expect(result.text.length).toBeGreaterThan(100);
  });

  it("空 buffer 抛错", async () => {
    await expect(parseDocument(Buffer.alloc(0), "empty.docx")).rejects.toThrow();
  });

  it("不支持的扩展名抛错", async () => {
    await expect(parseDocument(Buffer.from("hello"), "test.xyz")).rejects.toThrow(/format/i);
  });
});
