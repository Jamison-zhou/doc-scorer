/**
 * /admin/maintenance — 维护操作 (P5)
 *
 * 4 类操作:
 *   1. GC 老文件 (软删 30 天前 UploadedFile)
 *   2. 清旧 LLMCallTrace (硬删 30 天前)
 *   3. 清旧 LoginAttempt (硬删 30 天前)
 *   4. GC 孤儿 Solution (无 case 关联)
 */

import { auth } from "@/lib/platform/auth";
import { hasPermission } from "@/lib/platform/permissions";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { MaintenancePanel } from "@/components/admin/MaintenancePanel";

export const dynamic = "force-dynamic";

export default async function AdminMaintenancePage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:maintenance")) redirect("/");
  return <MaintenancePanel />;
}
