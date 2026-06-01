/**
 * /admin/conversions/[id] —— 单条转换详情 (Server Component)
 *
 * 复用 BreakdownView 组件 (走 generateRequest mode), 跟 cases 详情页同款 UI。
 */

import { notFound } from "next/navigation";
import type { Session } from "next-auth";
import { auth } from "@/lib/platform/auth";
import { hasPermission } from "@/lib/platform/permissions";
import { ConversionBreakdownSection } from "./ConversionBreakdownSection";
import { ConversionDetailBreadcrumb } from "./ConversionDetailBreadcrumb";
import { ConversionDetailHeader } from "./ConversionDetailHeader";
import { ConversionStatusNotice } from "./ConversionStatusNotice";
import { loadConversionDetail } from "./conversionDetailData";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function ConversionDetailPage({ params }: PageProps) {
  const session = (await auth()) as Session | null;
  if (!hasPermission(session, "module:conversions")) notFound();

  const { id } = await params;
  const conversion = await loadConversionDetail(id);
  if (!conversion) notFound();

  return (
    <div className="page">
      <ConversionDetailBreadcrumb conversion={conversion} />
      <ConversionDetailHeader conversion={conversion} />
      <ConversionStatusNotice conversion={conversion} />
      <ConversionBreakdownSection conversion={conversion} />
    </div>
  );
}
