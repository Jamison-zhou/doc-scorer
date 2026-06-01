import type { Prisma } from "@/lib/generated/prisma";

export interface ConversionDetailRow {
  id: string;
  run_id: string;
  status: string;
  output: unknown;
  error_message: string | null;
  created_at: Date;
  completed_at: Date | null;
  user: { id: string; name: string | null; email: string | null } | null;
  run: {
    id: string;
    project_name: string | null;
    total_issues: number | null;
    file: { filename: string } | null;
  } | null;
}

export function buildConversionDetailQuery(id: string) {
  return {
    where: { id },
    select: {
      id: true,
      run_id: true,
      status: true,
      output: true,
      error_message: true,
      created_at: true,
      completed_at: true,
      user: { select: { id: true, name: true, email: true } },
      run: {
        select: {
          id: true,
          project_name: true,
          total_issues: true,
          file: { select: { filename: true } },
        },
      },
    },
  } satisfies Prisma.RequirementConversionFindUniqueArgs;
}

export function buildConversionDetailNotFoundBody() {
  return { error: "NOT_FOUND", message: "转换记录不存在" };
}

export function mapConversionDetailRow(row: ConversionDetailRow) {
  return {
    id: row.id,
    run_id: row.run_id,
    status: row.status,
    output: row.output,
    error_message: row.error_message,
    created_at: row.created_at.toISOString(),
    completed_at: row.completed_at?.toISOString() ?? null,
    user: row.user,
    project_name: row.run?.project_name ?? null,
    filename: row.run?.file?.filename ?? null,
    total_issues: row.run?.total_issues ?? null,
  };
}

export function buildConversionDetailBody(row: ConversionDetailRow) {
  return mapConversionDetailRow(row);
}

