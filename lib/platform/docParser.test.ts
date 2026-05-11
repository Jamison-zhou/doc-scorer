import { describe, it, expect } from "vitest";
import { parseDocument } from "./docParser";
import { readFileSync } from "fs";
import { join } from "path";
import JSZip from "jszip";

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

// ===== P5 Phase A 多模态 / 复选框解析 =====

/**
 * 1x1 透明 PNG (base64) — 拿来测图片抽取链路。
 */
const PNG_1x1_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/**
 * 构造一个最小的 docx zip:
 *   - word/document.xml: 含各种 sym 复选框 + 普通文本 + 图片 blip 引用
 *   - word/_rels/document.xml.rels: 把 rId1 指向 media/image1.png
 *   - word/media/image1.png: 1x1 透明 PNG
 */
async function makeMinimalDocx(documentXml: string, opts: { withImage?: boolean } = {}): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("word/document.xml", documentXml);
  if (opts.withImage) {
    zip.file(
      "word/_rels/document.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>
</Relationships>`,
    );
    zip.file("word/media/image1.png", Buffer.from(PNG_1x1_BASE64, "base64"));
  }
  const out = await zip.generateAsync({ type: "nodebuffer" });
  return out;
}

describe("platform/docParser — 复选框 + 图片抽取 (P5 Phase A 多模态)", () => {
  it("Wingdings 2 — 0xA3/0xA2 = □ (空方框) | 0xC4 = ☑ (X 标记)", async () => {
    // 历史 bug: 原映射认为 0xA3 = ☑ (已勾),实测南瑞电力 docx 用 0xA3 表示未勾,
    // 与 mammoth 解析、用户原文截图均一致。修复后 0xA0-0xA5 区都映射为 □。
    const xml = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml">
  <w:body>
    <w:p>
      <w:r><w:t>未勾A:</w:t></w:r>
      <w:r><w:sym w:font="Wingdings 2" w:char="00A3"/></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>未勾B:</w:t></w:r>
      <w:r><w:sym w:font="Wingdings 2" w:char="00A2"/></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>已勾:</w:t></w:r>
      <w:r><w:sym w:font="Wingdings 2" w:char="00C4"/></w:r>
    </w:p>
  </w:body>
</w:document>`;
    const buf = await makeMinimalDocx(xml);
    const result = await parseDocument(buf, "test.docx");
    expect(result.format).toBe("docx");
    // 0xA3 + 0xA2 都应该解析为未勾 □
    expect(result.text).toMatch(/未勾A:\s*□/);
    expect(result.text).toMatch(/未勾B:\s*□/);
    // 0xC4 应该解析为已勾 ☑
    expect(result.text).toMatch(/已勾:\s*☑/);
  });

  it("Wingdings 2 — 0x52 = ☑ (Heavy Check Mark) | 0x50 = □ (空方框)", async () => {
    // 2026-05-09 苏州久保田 docx 实测: 勾选样式用 <w:sym w:font="Wingdings 2" w:char="0052"/>
    // 之前只覆盖 0xC0-0xCE 区, 这种 docx 的 ☑ 被吞成空 → LLM 误报"全空"
    const xml = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:r><w:t>已勾选项 (0x52):</w:t></w:r>
      <w:r><w:sym w:font="Wingdings 2" w:char="0052"/></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>已勾选项 (0x54):</w:t></w:r>
      <w:r><w:sym w:font="Wingdings 2" w:char="0054"/></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>未勾选项 (0x50):</w:t></w:r>
      <w:r><w:sym w:font="Wingdings 2" w:char="0050"/></w:r>
    </w:p>
  </w:body>
</w:document>`;
    const buf = await makeMinimalDocx(xml);
    const result = await parseDocument(buf, "test.docx");
    expect(result.text).toMatch(/已勾选项 \(0x52\):\s*☑/);
    expect(result.text).toMatch(/已勾选项 \(0x54\):\s*☑/);
    expect(result.text).toMatch(/未勾选项 \(0x50\):\s*□/);
  });

  it("Wingdings 0xFE → ☑", async () => {
    const xml = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:r><w:t>选项A:</w:t></w:r>
      <w:r><w:sym w:font="Wingdings" w:char="00FE"/></w:r>
    </w:p>
  </w:body>
</w:document>`;
    const buf = await makeMinimalDocx(xml);
    const result = await parseDocument(buf, "test.docx");
    expect(result.text).toContain("☑");
  });

  it("Unicode 0x2611 → ☑ (任意字体都成立)", async () => {
    const xml = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:r><w:t>U:</w:t></w:r>
      <w:r><w:sym w:char="2611"/></w:r>
    </w:p>
  </w:body>
</w:document>`;
    const buf = await makeMinimalDocx(xml);
    const result = await parseDocument(buf, "test.docx");
    expect(result.text).toContain("☑");
  });

  it("旧版 <w:checkBox><w:checked/></w:checkBox> → ☑", async () => {
    const xml = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:r><w:t>旧版:</w:t></w:r>
      <w:checkBox><w:checked/></w:checkBox>
    </w:p>
  </w:body>
</w:document>`;
    const buf = await makeMinimalDocx(xml);
    const result = await parseDocument(buf, "test.docx");
    expect(result.text).toContain("☑");
  });

  it("现代 <w14:checkbox> val='1' → ☑;val='0' → □", async () => {
    const xml = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml">
  <w:body>
    <w:p>
      <w:r><w:t>勾选:</w:t></w:r>
      <w14:checkbox><w14:checked w14:val="1"/></w14:checkbox>
    </w:p>
    <w:p>
      <w:r><w:t>未勾:</w:t></w:r>
      <w14:checkbox><w14:checked w14:val="0"/></w14:checkbox>
    </w:p>
  </w:body>
</w:document>`;
    const buf = await makeMinimalDocx(xml);
    const result = await parseDocument(buf, "test.docx");
    expect(result.text).toContain("☑");
    expect(result.text).toContain("□");
  });

  it("图片占位 + 抽取: text 不含 [图片N], textWithImageMarkers 含 [图片1], images 长度 1", async () => {
    const xml = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
            xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <w:body>
    <w:p>
      <w:r><w:t>这是图前的文字</w:t></w:r>
    </w:p>
    <w:p>
      <w:r>
        <w:drawing>
          <a:blip r:embed="rId1"/>
        </w:drawing>
      </w:r>
    </w:p>
    <w:p>
      <w:r><w:t>这是图后的文字</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`;
    const buf = await makeMinimalDocx(xml, { withImage: true });
    const result = await parseDocument(buf, "test.docx");
    expect(result.format).toBe("docx");
    expect(result.text).toContain("这是图前的文字");
    expect(result.text).toContain("这是图后的文字");
    expect(result.text).not.toContain("[图片1]"); // text 已剥占位
    expect(result.textWithImageMarkers).toBeDefined();
    expect(result.textWithImageMarkers).toContain("[图片1]");
    expect(result.images).toBeDefined();
    expect(result.images!).toHaveLength(1);
    expect(result.images![0]!.id).toBe("图片1");
    expect(result.images![0]!.contentType).toBe("image/png");
    expect(result.images![0]!.dataBase64.length).toBeGreaterThan(0);
    expect(result.images![0]!.bytes).toBeGreaterThan(0);
  });

  it("综合: 文本 + 多种复选框 + 图片", async () => {
    const xml = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
            xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <w:body>
    <w:p>
      <w:r><w:t>项目名称: 智慧园区</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>已选项:</w:t></w:r>
      <w:r><w:sym w:font="Wingdings 2" w:char="00C4"/></w:r>
      <w:r><w:t>web</w:t></w:r>
      <w:r><w:sym w:font="Wingdings 2" w:char="00A2"/></w:r>
      <w:r><w:t>mobile</w:t></w:r>
    </w:p>
    <w:p>
      <w:r>
        <w:drawing>
          <a:blip r:embed="rId1"/>
        </w:drawing>
      </w:r>
    </w:p>
  </w:body>
</w:document>`;
    const buf = await makeMinimalDocx(xml, { withImage: true });
    const result = await parseDocument(buf, "test.docx");
    expect(result.text).toContain("智慧园区");
    expect(result.text).toContain("☑");
    expect(result.text).toContain("□");
    expect(result.images!).toHaveLength(1);
  });
});
