/**
 * lib/platform/wordToPdf.ts
 *
 * 用 Microsoft Word COM (Windows only) 把 .docx 转成 PDF.
 * 还原度 99%+ — 跟 Word 打印效果一致, 钉钉/WPS 同源 (都是 Office 引擎).
 *
 * 仅在 Windows 服务器上可用. Linux 部署需走 LibreOffice 替代方案 (待加).
 *
 * 依赖路径:
 *   1. 写 docx Buffer 到临时文件
 *   2. PowerShell 调 Word.Application COM, Documents.Open, ExportAsFixedFormat (PDF)
 *   3. 读 PDF Buffer 返回
 *   4. finally 清理两个临时文件
 *
 * 参考: lib/platform/docParser.ts 里 extractDocViaWord 的同款 pattern.
 *
 * 性能: 单次转换 2-4 秒 (Word 启动 + 渲染). 上层可加 LRU 缓存.
 *
 * 失败模式:
 *   - Word 未安装 / COM 启动失败 → throw, 上层 fallback 到 docx-preview
 *   - 30s timeout → throw
 *   - 文件锁 / 权限问题 → throw
 */

import { execFile } from "child_process";
import { promisify } from "util";
import { writeFile, unlink, readFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";

const execFileAsync = promisify(execFile);

/** Word.WdExportFormat.wdExportFormatPDF */
const WD_EXPORT_FORMAT_PDF = 17;

/**
 * docx Buffer → PDF Buffer.
 * 错误情况下 throw, 上层应该 catch 并降级到其他渲染方案.
 */
export async function docxToPdfViaWord(docxBuf: Buffer): Promise<Buffer> {
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docxPath = join(tmpdir(), `dsv_${stamp}.docx`);
  const pdfPath = join(tmpdir(), `dsv_${stamp}.pdf`);

  await writeFile(docxPath, docxBuf);
  try {
    const escDocx = docxPath.replace(/\\/g, "\\\\");
    const escPdf = pdfPath.replace(/\\/g, "\\\\");
    const ps = `
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  $doc = $word.Documents.Open('${escDocx}', $false, $true)
  $doc.ExportAsFixedFormat('${escPdf}', ${WD_EXPORT_FORMAT_PDF}, $false, 0, 0, 0, 0, 0, $true, $true, 0, $true, $true, $false)
  $doc.Close($false)
  $word.Quit()
} catch {
  try { $word.Quit() } catch {}
  throw $_
}
`.trim();

    await execFileAsync(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-Command", ps],
      { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 },
    );

    const pdfBuf = await readFile(pdfPath);
    if (pdfBuf.length === 0) {
      throw new Error("Word ExportAsFixedFormat 输出 PDF 为空");
    }
    return pdfBuf;
  } finally {
    // best-effort 清理两个临时文件 (失败也不阻断)
    await Promise.all([
      unlink(docxPath).catch(() => {}),
      unlink(pdfPath).catch(() => {}),
    ]);
  }
}
