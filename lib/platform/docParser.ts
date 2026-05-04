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

  // 单次扫描: 提取 <w:t>文本</w:t> | <a:blip r:embed=".."/> | 段落分隔 <w:p
  // 顺序处理,生成带 [图片N] 占位的文本
  const segments: string[] = [];
  const imageOrder: string[] = []; // rId 列表 (按出现顺序)
  const tokenRe = /<w:t[^>]*>([^<]*)<\/w:t>|<a:blip[^>]+r:embed="(rId\d+)"|<w:p\b|<w:tab\/>|<w:br\b/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(docXml)) !== null) {
    if (m[1] !== undefined) {
      segments.push(decodeXmlEntities(m[1]));
    } else if (m[2]) {
      const rid = m[2];
      if (ridToTarget.has(rid) && imageOrder.length < MAX_IMAGES_PER_DOC) {
        const idx = imageOrder.length + 1;
        imageOrder.push(rid);
        segments.push(`\n[图片${idx}]\n`);
      }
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
