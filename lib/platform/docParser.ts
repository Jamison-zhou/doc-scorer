import { execFile } from "child_process";
import { promisify } from "util";
import { writeFile, unlink } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";

const execFileAsync = promisify(execFile);

async function extractDocViaWord(buffer: Buffer): Promise<string> {
  const tmpPath = join(tmpdir(), `doc_${Date.now()}.doc`);
  await writeFile(tmpPath, buffer);
  try {
    const ps = `
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  $doc = $word.Documents.Open('${tmpPath.replace(/\\/g, "\\\\")}')
  $text = $doc.Range().Text
  $doc.Close($false)
  $word.Quit()
  $text
} catch {
  $word.Quit()
  throw $_
}
`.trim();
    const { stdout } = await execFileAsync(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-Command", ps],
      { timeout: 30000, maxBuffer: 10 * 1024 * 1024 }
    );
    const text = stdout.replace(/\r\n/g, "\n").trim();
    if (!text) throw new Error("Word COM 返回空内容");
    return text;
  } finally {
    await unlink(tmpPath).catch(() => {});
  }
}

export async function extractText(
  buffer: Buffer,
  filename: string
): Promise<string> {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";

  if (ext === "txt" || ext === "md") {
    return buffer.toString("utf-8");
  }

  if (ext === "pdf") {
    const pdfParse = (await import("pdf-parse")).default;
    const result = await pdfParse(buffer);
    return result.text;
  }

  if (ext === "doc") {
    try {
      return await extractDocViaWord(buffer);
    } catch {
      throw new Error(
        ".doc 文件解析失败（需要本机安装 Microsoft Word）。\n请用 Word 另存为 .docx 后重新上传，或切换到「粘贴文本」模式"
      );
    }
  }

  if (ext === "docx") {
    try {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer });
      if (result.value.trim()) return result.value;
    } catch {
      // mammoth 失败，尝试手动解压 XML
    }

    // 备用：直接从 ZIP 中提取 word/document.xml 文本
    try {
      const JSZip = (await import("jszip")).default;
      const zip = await JSZip.loadAsync(buffer);
      const xmlFile = zip.file("word/document.xml");
      if (!xmlFile) throw new Error("无法读取文档内容");
      const xml = await xmlFile.async("string");
      const text = xml
        .replace(/<\/w:p>/g, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      if (text) return text;
    } catch {
      // 备用也失败
    }

    throw new Error(
      "文件解析失败：该 .docx 文件可能已损坏或实为旧版 .doc 格式。\n请用 Word 重新打开并「另存为 .docx」后再上传，或使用「粘贴文本」模式"
    );
  }

  throw new Error(
    `不支持的文件格式：.${ext}，请上传 PDF、Word(.docx) 或 TXT 文件`
  );
}

// === P1 task 11 + P5 Phase A 多模态:统一入口 + 格式标记 + 图片抽取 ===

export interface DocImage {
  id: string;            // "图片1" / "图片2" ...,跟 textWithImageMarkers 里的 [图片N] 占位一一对应
  contentType: string;   // "image/png" / "image/jpeg" / "image/gif" / "image/webp"
  dataBase64: string;    // 不带 data: prefix 的纯 base64
  bytes: number;         // 解码后字节数,用于上限控制
}

export interface ParsedDocument {
  /** 纯文本 (移除了图片占位,跟旧 pipeline 兼容) */
  text: string;
  format: "docx" | "doc" | "pdf" | "txt" | "md";
  /**
   * P5 Phase A 多模态: 带 `[图片N]` 占位的文本 (仅 docx 时生成)。
   * 用于 D0 综述: 让 LLM 知道图片在文档哪个位置出现。
   * 非 docx 文件 = undefined (不影响下游兼容)
   */
  textWithImageMarkers?: string;
  /**
   * P5 Phase A 多模态: 抽出的图片列表 (按出现顺序)。
   * 仅 docx 时填,其他格式为 undefined。
   */
  images?: DocImage[];
}

const SUPPORTED_FORMATS: ReadonlyArray<ParsedDocument["format"]> = ["docx", "doc", "pdf", "txt", "md"];

/** 单图最大字节,超过跳过 (避免 LLM token 爆炸 + 兼容多数模型 4MB 上限) */
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
/** 整 doc 图片总数上限 (LLM context 容量保护) */
const MAX_IMAGES_PER_DOC = 20;

export async function parseDocument(buf: Buffer, filename: string): Promise<ParsedDocument> {
  if (buf.length === 0) {
    throw new Error("Empty buffer");
  }
  const ext = (filename.toLowerCase().split(".").pop() ?? "") as ParsedDocument["format"];
  if (!SUPPORTED_FORMATS.includes(ext)) {
    throw new Error(`Unsupported format: ${ext}`);
  }

  // docx 走多模态路径,其他格式仍走纯文本
  if (ext === "docx") {
    try {
      const multi = await parseDocxWithImages(buf);
      return {
        text: multi.text,
        textWithImageMarkers: multi.textWithMarkers,
        images: multi.images,
        format: "docx",
      };
    } catch {
      // 多模态解析失败 → 降级到原 extractText (mammoth)
      const text = await extractText(buf, filename);
      return { text, format: ext };
    }
  }

  const text = await extractText(buf, filename);
  return { text, format: ext };
}

/**
 * 从 docx (zip) 抽 文本(含 [图片N] 占位) + 图片列表。
 *   - 走 word/document.xml 单次扫描,顺序保持 = 视觉顺序
 *   - <w:t> → 文本累积; <a:blip r:embed="rId..."> → 插入 [图片N] 占位 + 记录 rId
 *   - <w:p> → 段落断开 (插入 \n)
 *   - 通过 word/_rels/document.xml.rels 把 rId 解析为 word/media/* 文件
 */
async function parseDocxWithImages(buf: Buffer): Promise<{
  text: string;
  textWithMarkers: string;
  images: DocImage[];
}> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buf);

  const docXml = await zip.file("word/document.xml")?.async("string");
  if (!docXml) throw new Error("docx 缺 word/document.xml");

  // rId → 资源相对路径 (如 "media/image1.png")
  const relsXml = await zip.file("word/_rels/document.xml.rels")?.async("string");
  const ridToTarget = new Map<string, string>();
  if (relsXml) {
    const re = /<Relationship\s+Id="(rId\d+)"\s+Type="[^"]*image[^"]*"\s+Target="([^"]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(relsXml)) !== null) {
      ridToTarget.set(m[1]!, m[2]!);
    }
  }

  // 单次扫描: 提取 <w:t>文本</w:t> | <a:blip> | <w:sym> 复选框符号 | <w:checkBox> 旧表单 |
  // <w14:checkbox> 现代 SDT | 段落 / tab / br
  // 顺序处理,生成带 [图片N] + ☑/□ 占位的文本
  const segments: string[] = [];
  const imageOrder: string[] = []; // rId 列表 (按出现顺序)
  const tokenRe = /<w:t[^>]*>([^<]*)<\/w:t>|<a:blip[^>]+r:embed="(rId\d+)"|<w:sym\s+([^/>]*)\/?>|<w:checkBox\b[^>]*>([\s\S]*?)<\/w:checkBox>|<w14:checkbox\b[^>]*>([\s\S]*?)<\/w14:checkbox>|<w:p\b|<w:tab\/>|<w:br\b/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(docXml)) !== null) {
    if (m[1] !== undefined) {
      // <w:t> 普通文本
      segments.push(decodeXmlEntities(m[1]));
    } else if (m[2]) {
      // <a:blip r:embed="rId..."> 图片
      const rid = m[2];
      if (ridToTarget.has(rid) && imageOrder.length < MAX_IMAGES_PER_DOC) {
        const idx = imageOrder.length + 1;
        imageOrder.push(rid);
        segments.push(`\n[图片${idx}]\n`);
      }
    } else if (m[3] !== undefined) {
      // <w:sym w:font="..." w:char="..."/> 字体符号 (Wingdings 等的复选框)
      const cb = parseSymCheckbox(m[3]);
      if (cb) segments.push(cb);
    } else if (m[4] !== undefined) {
      // <w:checkBox> 旧版 FORMCHECKBOX
      // 内部含 <w:checked/> 表已勾选 (无 attribute 时也可能表已勾选,看 default)
      const inner = m[4];
      const isChecked = /<w:checked\b[^/]*\/?>/i.test(inner);
      segments.push(isChecked ? "☑" : "□");
    } else if (m[5] !== undefined) {
      // <w14:checkbox> 现代 SDT 复选框
      // 内部 <w14:checked w14:val="1"/> 表已勾选,val="0" 未勾选
      const inner = m[5];
      const checkedMatch = inner.match(/<w14:checked\b[^>]*w14:val="([01])"/i);
      const isChecked = checkedMatch ? checkedMatch[1] === "1" : false;
      segments.push(isChecked ? "☑" : "□");
    } else if (m[0]?.startsWith("<w:p")) {
      segments.push("\n");
    } else if (m[0] === "<w:tab/>") {
      segments.push("\t");
    } else if (m[0]?.startsWith("<w:br")) {
      segments.push("\n");
    }
  }

  const textWithMarkers = segments
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const text = textWithMarkers.replace(/\n?\[图片\d+\]\n?/g, " ").replace(/\s+\n/g, "\n").trim();

  // 解析 rId → 实际 image bytes
  const images: DocImage[] = [];
  for (let i = 0; i < imageOrder.length; i++) {
    const rid = imageOrder[i]!;
    const target = ridToTarget.get(rid);
    if (!target) continue;
    const path = target.startsWith("/") ? target.slice(1) : `word/${target}`;
    const file = zip.file(path);
    if (!file) continue;
    const imgBuf = await file.async("nodebuffer");
    if (imgBuf.length > MAX_IMAGE_BYTES) continue; // 超大图跳过
    images.push({
      id: `图片${i + 1}`,
      contentType: guessImageContentType(target),
      dataBase64: imgBuf.toString("base64"),
      bytes: imgBuf.length,
    });
  }

  return { text, textWithMarkers, images };
}

/**
 * 解析 <w:sym w:font="..." w:char="..."/> 中的复选框符号 → "☑" / "□" / null。
 *
 * 历史 bug 修复:
 *   - 2026-05-07: 修正 Wingdings 2 0xA0-0xA5 区从"已勾"改为"未勾"(空方框)
 *   - 2026-05-09: 补 Wingdings 2 0x50-0x55 区
 *     苏州久保田 docx 实测勾选样式: <w:sym w:font="Wingdings 2" w:char="0052"/>
 *     之前只覆盖 0xC0-0xCE 区, 这种 docx 的 ☑ 全被吞成空, 导致 LLM 误报"全空".
 *     新增 0x50-0x55 整区映射 (0x50 空框 / 0x51-0x55 各种 X 与检查标记).
 *
 * Word 复选框最常见的字体编码:
 *   - Wingdings 2:
 *     · 0xA0-0xA5  = □ (空方框各样式)
 *     · 0x50       = □ (Light Shaded Square)
 *     · 0x51-0x55  = ☑ (Heavy Ballot X / Heavy Check Mark / Ballot Box with X|Check)
 *     · 0xC2/0xC4  = ☑ (X / 检查标记)
 *   - Wingdings:   0xFE/0xFC = ☑ | 0xA8/0xA3 = □
 *   - 直接 Unicode: 0x2611/0x2612 = ☑ | 0x2610 = □
 * 其他符号返 null (不污染文本流)。
 */
function parseSymCheckbox(symAttrs: string): string | null {
  const fontMatch = symAttrs.match(/w:font="([^"]*)"/i);
  const charMatch = symAttrs.match(/w:char="([0-9A-Fa-f]+)"/i);
  if (!charMatch) return null;
  const code = parseInt(charMatch[1]!, 16);
  const font = (fontMatch?.[1] ?? "").toLowerCase();
  // Unicode 标准复选框 (任何字体都成立)
  if (code === 0x2611 || code === 0x2612) return "☑";
  if (code === 0x2610) return "□";
  // Wingdings 2 — 修正后的映射 (使用 else if 避免被 Wingdings 1 分支误命中)
  if (font.includes("wingdings 2")) {
    // 已勾: 0xC0-0xCE 区 (X / 检查标记) + 0x51-0x55 区 (Ballot Box with X|Check)
    if (code === 0xC2 || code === 0xC4) return "☑";
    if (code >= 0x51 && code <= 0x55) return "☑";
    // 未勾: 0xA0-0xA5 区 (空方框各样式) + 0x50 (Light Shaded Square)
    if (code === 0xA1 || code === 0xA2 || code === 0xA3 || code === 0xA4 || code === 0xA5) return "□";
    if (code === 0x50) return "□";
  } else if (font.includes("wingdings")) {
    // Wingdings (1)
    if (code === 0xFE || code === 0xFC) return "☑";
    if (code === 0xA8 || code === 0xA3) return "□";
  }
  return null;
}

function guessImageContentType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "png": return "image/png";
    case "jpg":
    case "jpeg": return "image/jpeg";
    case "gif": return "image/gif";
    case "webp": return "image/webp";
    case "bmp": return "image/bmp";
    case "svg": return "image/svg+xml";
    default: return "application/octet-stream";
  }
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}
