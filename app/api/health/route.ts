import { NextResponse } from "next/server";
import { db } from "@/lib/platform/db";
import {
  buildHealthBody,
  getHealthStatus,
  type DbHealthStatus,
  type QueueSnapshot,
} from "./healthRouteModel";

async function pingDb(): Promise<DbHealthStatus> {
  try {
    await db.$queryRaw`SELECT 1`;
    return "ok";
  } catch {
    return "error";
  }
}

function getQueueSnapshot(): QueueSnapshot | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getDetectionQueue } = require("@/lib/platform/queue") as typeof import("@/lib/platform/queue");
    const q = getDetectionQueue();
    return {
      size: q.size(),
      active: q.activeCount(),
      pending: q.pendingCount(),
    };
  } catch {
    return null;
  }
}

export async function GET() {
  const dbStatus = await pingDb();
  const queue = getQueueSnapshot();

  return NextResponse.json(
    buildHealthBody(dbStatus, queue, process.env),
    { status: getHealthStatus(dbStatus) },
  );
}

export async function HEAD() {
  const dbStatus = await pingDb();
  return new Response(null, { status: getHealthStatus(dbStatus) });
}
