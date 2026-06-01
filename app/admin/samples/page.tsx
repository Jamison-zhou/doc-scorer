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
import { SamplesPanel } from "@/components/admin/SamplesPanel";
import type { Session } from "next-auth";
import { buildSamplesPageData } from "./samplesPageModel";

export const revalidate = 60;

export default async function SamplesPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:samples")) redirect("/");

  const samples = await db.sample.findMany({
    orderBy: { uploaded_at: "desc" },
    take: 100,
  });

  const { rows, categories } = buildSamplesPageData(samples);

  return <SamplesPanel rows={rows} categories={categories} />;
}
