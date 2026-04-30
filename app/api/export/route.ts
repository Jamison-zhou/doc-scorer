import { NextRequest, NextResponse } from "next/server";
import {
  Document,
  Packer,
  Paragraph,
  HeadingLevel,
  TextRun,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
} from "docx";
import type { Extraction, Requirement } from "@/lib/types";

interface ExportBody {
  extraction: Pick<Extraction, "project_name" | "delivery_date" | "client_contact">;
  requirements: Requirement[];
}

const platformLabel: Record<string, string> = {
  web: "Web 后台",
  mobile: "移动端 / H5",
  "admin-app": "管理端 APP",
  device: "设备端",
  "web-ordering": "网页点餐",
};

function buildBasicInfoTable(ex: ExportBody["extraction"]): Table {
  const rows: TableRow[] = [
    ["项目名称", ex.project_name || "—"],
    ["交付日期", ex.delivery_date || "—"],
    ["甲方负责人", ex.client_contact?.name || "—"],
    ["联系方式", ex.client_contact?.contact_info || "—"],
  ].map(
    ([key, value]) =>
      new TableRow({
        children: [
          new TableCell({
            width: { size: 22, type: WidthType.PERCENTAGE },
            children: [new Paragraph({ children: [new TextRun({ text: key, bold: true })] })],
          }),
          new TableCell({
            width: { size: 78, type: WidthType.PERCENTAGE },
            children: [new Paragraph(value)],
          }),
        ],
      })
  );
  return new Table({
    rows,
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: "999999" },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: "999999" },
      left: { style: BorderStyle.SINGLE, size: 4, color: "999999" },
      right: { style: BorderStyle.SINGLE, size: 4, color: "999999" },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
      insideVertical: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
    },
  });
}

function buildRequirementParagraphs(r: Requirement): Paragraph[] {
  const out: Paragraph[] = [];

  // 标题：##序号. 名称
  out.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 360, after: 120 },
      children: [
        new TextRun({ text: `${String(r.seq).padStart(2, "0")}. ${r.name}`, bold: true, size: 28 }),
      ],
    })
  );

  // 涉及端
  if (Array.isArray(r.platforms) && r.platforms.length > 0) {
    out.push(
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({ text: "涉及端：", bold: true, color: "666666" }),
          new TextRun({
            text: r.platforms.map((p) => platformLabel[p] ?? p).join("、"),
            color: "666666",
          }),
        ],
      })
    );
  }

  // 描述
  if (r.description) {
    out.push(
      new Paragraph({
        spacing: { before: 80, after: 80 },
        children: [new TextRun({ text: "功能描述", bold: true })],
      })
    );
    // 把可能的多行 description 拆成多段
    for (const seg of r.description.split(/\n+/).map((s) => s.trim()).filter(Boolean)) {
      out.push(new Paragraph({ children: [new TextRun(seg)] }));
    }
  }

  // 业务背景
  if (r.reason) {
    out.push(
      new Paragraph({
        spacing: { before: 120, after: 80 },
        children: [new TextRun({ text: "业务背景", bold: true })],
      })
    );
    for (const seg of r.reason.split(/\n+/).map((s) => s.trim()).filter(Boolean)) {
      out.push(new Paragraph({ children: [new TextRun(seg)] }));
    }
  }

  return out;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ExportBody;
    const { extraction, requirements } = body;

    if (!extraction || !Array.isArray(requirements)) {
      return NextResponse.json(
        { error: "请求体必须包含 extraction 和 requirements" },
        { status: 400 }
      );
    }

    const today = new Date();
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

    const children: (Paragraph | Table)[] = [
      // 顶部标题
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: `${extraction.project_name || "需求确认单"} · 修订版`,
            bold: true,
            size: 36,
          }),
        ],
      }),
      // 修订说明
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 400 },
        children: [
          new TextRun({
            text: `生成日期 ${dateStr} · 由 doc-scorer 一键优化生成`,
            color: "888888",
            size: 18,
          }),
        ],
      }),
      // 基础信息标题
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 120 },
        children: [new TextRun({ text: "基础信息", bold: true, size: 26 })],
      }),
      buildBasicInfoTable(extraction),
      // 需求清单标题
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 400, after: 120 },
        children: [
          new TextRun({ text: `需求清单（共 ${requirements.length} 条）`, bold: true, size: 26 }),
        ],
      }),
    ];

    for (const r of requirements) {
      children.push(...buildRequirementParagraphs(r));
    }

    const doc = new Document({
      creator: "doc-scorer",
      title: `${extraction.project_name || "需求确认单"} · 修订版`,
      description: "由 doc-scorer 一键优化生成的修订版需求确认单",
      sections: [
        {
          properties: {
            page: {
              margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
            },
          },
          children,
        },
      ],
    });

    const buffer = await Packer.toBuffer(doc);
    const fileName = `${extraction.project_name || "requirements"}-修订版-${dateStr}.docx`;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(fileName)}"`,
        "Content-Length": String(buffer.length),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "导出失败" },
      { status: 500 }
    );
  }
}
