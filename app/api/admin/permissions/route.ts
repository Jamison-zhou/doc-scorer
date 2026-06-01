// /api/admin/permissions has been removed. Permissions are now hardcoded in DEFAULT_PERMISSIONS.
import { NextResponse } from "next/server";
import {
  buildRemovedPermissionsBody,
  getRemovedPermissionsStatus,
} from "./permissionsRouteModel";

export async function GET() {
  return NextResponse.json(buildRemovedPermissionsBody(), { status: getRemovedPermissionsStatus() });
}

export async function PATCH() {
  return NextResponse.json(buildRemovedPermissionsBody(), { status: getRemovedPermissionsStatus() });
}
