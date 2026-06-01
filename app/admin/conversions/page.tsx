/**
 * /admin/conversions —— 需求转换 列表页 (Server Component)
 *
 * 入口: AdminSidebar "知识库" 分组下 (跟 cases / standards 同列)
 * 数据: db.requirementConversion 全表分页, 按 created_at desc
 */

import { notFound } from "next/navigation";
import type { Session } from "next-auth";
import { auth } from "@/lib/platform/auth";
import { hasPermission } from "@/lib/platform/permissions";
import { ConversionListEmptyState } from "./ConversionListEmptyState";
import { ConversionListTable } from "./ConversionListTable";
import { ConversionPagination } from "./ConversionPagination";
import { loadConversionList } from "./conversionListData";
import { parseConversionPage } from "./conversionListModel";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ page?: string }>;
}

export default async function ConversionsListPage({ searchParams }: PageProps) {
  const session = (await auth()) as Session | null;
  if (!hasPermission(session, "module:conversions")) notFound();

  const sp = await searchParams;
  const page = parseConversionPage(sp.page);
  const { items, total, totalPages } = await loadConversionList(page);

  return (
    <div className="page">
      <header className="page-head" style={{ marginBottom: 24 }}>
        <div>
          <div className="at-eyebrow" style={{ marginBottom: 8 }}>
            <span className="at-eyebrow-rule" />
            <span>CONVERSIONS · 需求转换</span>
          </div>
          <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: 28 }}>
            需求转换 <em className="italic">历史</em>
          </h1>
          <p
            className="muted"
            style={{ fontSize: 12.5, marginTop: 6, maxWidth: 640, lineHeight: 1.6 }}
          >
            从 0 问题的检测记录里, 用 AI v3.0 提示词生成 &quot;B 级需求清单 + 研发分工建议&quot;,
            一键复制富文本粘到云效。共 {total} 条转换记录。
          </p>
        </div>
      </header>

      {items.length === 0 ? <ConversionListEmptyState /> : <ConversionListTable items={items} />}

      <ConversionPagination page={page} totalPages={totalPages} />
    </div>
  );
}
