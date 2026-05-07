/**
 * /admin/snapshots — 配置版本快照 (P5)
 * 冻结当前 active LLMConfig + detector_versions,出问题可以追溯当时的配置。
 */

import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { hasPermission } from "@/lib/platform/permissions";
import { redirect } from "next/navigation";
import type { Session } from "next-auth";
import { SnapshotsPanel } from "@/components/admin/SnapshotsPanel";

export const dynamic = "force-dynamic";

export default async function AdminSnapshotsPage() {
  const session = (await auth()) as Session | null;
  if (!session?.user) redirect("/login");
  if (!hasPermission(session, "module:snapshots")) redirect("/");

  const items = await db.snapshot.findMany({
    orderBy: { created_at: "desc" },
    take: 100,
    select: {
      id: true,
      name: true,
      note: true,
      is_auto: true,
      created_by: true,
      created_at: true,
      detector_versions: true,
    },
  });

  return (
    <SnapshotsPanel
      initial={items.map((s) => ({
        id: s.id,
        name: s.name,
        note: s.note,
        is_auto: s.is_auto,
        created_by: s.created_by,
        created_at: s.created_at.toISOString(),
        detector_versions: s.detector_versions as Record<string, string>,
      }))}
    />
  );
}
