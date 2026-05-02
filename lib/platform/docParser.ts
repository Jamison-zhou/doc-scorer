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

// === P1 task 11 新增：统一入口 + 格式标记 ===

export interface ParsedDocument {
  text: string;
  format: "docx" | "doc" | "pdf" | "txt" | "md";
}

const SUPPORTED_FORMATS: ReadonlyArray<ParsedDocument["format"]> = ["docx", "doc", "pdf", "txt", "md"];

export async function parseDocument(buf: Buffer, filename: string): Promise<ParsedDocument> {
  if (buf.length === 0) {
    throw new Error("Empty buffer");
  }
  const ext = (filename.toLowerCase().split(".").pop() ?? "") as ParsedDocument["format"];
  if (!SUPPORTED_FORMATS.includes(ext)) {
    throw new Error(`Unsupported format: ${ext}`);
  }
  // 复用现有 extractText（内部已按扩展名分派 docx/pdf/doc/txt）
  const text = await extractText(buf, filename);
  return { text, format: ext };
}
