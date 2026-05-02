// app/api/score/route.ts
import { NextResponse } from "next/server";

/**
 * 已废弃。旧"评分"模式(`auditTable` + `total_score` + `grade`)在 P2 删除。
 * 请改用 `POST /api/detect`(返回 DetectionReport,不含分数)。
 * spec §6.2 重写表。
 */
export async function POST() {
  return NextResponse.json(
    {
      error: "Gone. Use POST /api/detect instead.",
      see: "docs/superpowers/specs/2026-05-01-detector-redesign-design.md (§6.2)",
    },
    { status: 410 }
  );
}

export async function GET() {
  return NextResponse.json({ error: "Gone. Use POST /api/detect." }, { status: 410 });
}
