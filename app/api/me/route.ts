import { NextResponse } from "next/server";
import { requireUser } from "@/lib/platform/auth";
import { checkUserDailyQuota } from "@/lib/platform/rateLimit";
import { db } from "@/lib/platform/db";
import { buildMeNotFoundBody, buildMeResponse, buildMeUnauthorizedBody } from "./meRouteModel";

export async function GET(): Promise<Response> {
  const a = await requireUser();
  if (!a.ok) return a.response;

  const userId = a.session.user.id;
  if (!userId) {
    return NextResponse.json(buildMeUnauthorizedBody(), { status: 401 });
  }

  const [user, quota, rawPatterns] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true },
    }),
    checkUserDailyQuota(userId),
    db.userPattern.findMany({
      where: { user_id: userId },
      orderBy: { hit_count: "desc" },
      take: 5,
      select: {
        category: true,
        hit_count: true,
        last_30d_count: true,
        prev_30d_count: true,
      },
    }),
  ]);

  if (!user) {
    return NextResponse.json(buildMeNotFoundBody(), { status: 404 });
  }

  return NextResponse.json(buildMeResponse(user, quota, rawPatterns));
}
