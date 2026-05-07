/**
 * /admin/samples —— P-7 样本与回归 (Server Component, 自洽设计)
 *
 * 接 Sample 表 (name/category/expected_issues/storage_path/uploaded_by/uploaded_at)。
 * 完整 RegressionRun + 周期性回归 + 对比结果由 plan Task 24-26 (P5) 实施。
 * 本轮:列表浏览 + 添加占位 + "跑回归" disabled。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { redirect } from "next/navigation";
import { SamplesPanel, type SampleRow } from "@/components/admin/SamplesPanel";
import type { Session } from "next-auth";

export const revalidate = 60;

function expectedCount(v: unknown): number {
  if (Array.isArray(v)) return v.length;
  if (v && typeof v === "object") {
    const obj = v as Record<string, unknown>;
    if (Array.isArray(obj.issues)) return obj.issues.length;
    return Object.keys(obj).length;
  }
  return 0;
}

export default async function SamplesPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:samples")) redirect("/");

  const samples = await db.sample.findMany({
    orderBy: { uploaded_at: "desc" },
    take: 100,
  });

  const rows: SampleRow[] = samples.map((s) => ({
    id: s.id,
    name: s.name,
    category: s.category,
    storage_path: s.storage_path,
    expected_issues_count: expectedCount(s.expected_issues),
    uploaded_by: s.uploaded_by,
    uploaded_at: s.uploaded_at.toISOString(),
  }));

  // 按 category 聚合
  const byCategory = new Map<string, number>();
  rows.forEach((r) => byCategory.set(r.category, (byCategory.get(r.category) ?? 0) + 1));
  const categories = Array.from(byCategory, ([name, count]) => ({ name, count }));

  return <SamplesPanel rows={rows} categories={categories} />;
}
