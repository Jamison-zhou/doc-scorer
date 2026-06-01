/**
 * POST /api/me/onboard — 标记当前用户已完成首次引导
 *
 * 用户在业务端首页第一次登录时, OnboardingGuide 浮窗弹出 4 步教学,
 * 用户点"我已了解"后调此 API, 落 User.onboarded_at = NOW() 不再触发引导。
 *
 * 仅当 onboarded_at 为 null 时写入 (idempotent + 防止覆盖)。
 */

import { NextResponse } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import * as model from "./meOnboardRouteModel";

export async function POST() {
  const session = await auth();
  const userId = model.getOnboardUserId(session);
  if (!userId) {
    return NextResponse.json(model.buildOnboardUnauthorizedBody(), {
      status: model.getOnboardUnauthorizedStatus(),
    });
  }

  await db.user.updateMany(model.buildOnboardUpdateManyArgs(userId, new Date()));

  return NextResponse.json(model.buildOnboardSuccessBody());
}
