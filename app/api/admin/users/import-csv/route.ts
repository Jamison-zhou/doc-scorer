import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse, type NextRequest } from "next/server";
import { BCRYPT_ROUNDS } from "@/lib/platform/auth";
import { parseUserCsv, type CsvUserRow } from "@/lib/platform/csvParser";
import { db } from "@/lib/platform/db";
import { requirePermission } from "@/lib/platform/permissions";
import {
  applyImportRowFailure,
  applyImportRowSuccess,
  buildCsvImportError,
  buildCsvUserCreateData,
  buildCsvUserUpdateData,
  createImportResult,
  formatImportTempPassword,
  getCsvFileBlocker,
  getCsvRowLimitBlocker,
} from "./importCsvRouteModel";

export async function POST(req: NextRequest): Promise<Response> {
  const a = await requirePermission("action:user_create");
  if (!a.ok) return a.response;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(buildCsvImportError("INVALID_INPUT", "请使用 multipart/form-data"), { status: 400 });
  }

  const file = form.get("file");
  const fileBlocker = getCsvFileBlocker(file);
  if (fileBlocker) return NextResponse.json(fileBlocker.body, { status: fileBlocker.status });

  const text = await (file as File).text();
  const { rows, errors: parseErrors } = parseUserCsv(text);

  const rowLimitBlocker = getCsvRowLimitBlocker(rows);
  if (rowLimitBlocker) return NextResponse.json(rowLimitBlocker.body, { status: rowLimitBlocker.status });

  const result = createImportResult(parseErrors);

  for (const row of rows) {
    try {
      applyImportRowSuccess(result, await upsertOne(row));
    } catch {
      applyImportRowFailure(result, row);
    }
  }

  return NextResponse.json(result);
}

async function upsertOne(row: CsvUserRow): Promise<boolean> {
  const existing = await db.user.findUnique({ where: { email: row.email }, select: { id: true } });
  if (existing) {
    await db.user.update({
      where: { id: existing.id },
      data: buildCsvUserUpdateData(row),
    });
    return false;
  }

  const passwordHash = await bcrypt.hash(formatImportTempPassword(randomBytes(16)), BCRYPT_ROUNDS);
  await db.user.create({
    data: buildCsvUserCreateData(row, passwordHash),
  });
  return true;
}
