import { db } from "@/lib/platform/db";
import type { ConversionDetailRecord } from "./conversionDetailTypes";

export async function loadConversionDetail(id: string): Promise<ConversionDetailRecord | null> {
  const conversion = await db.requirementConversion.findUnique({
    where: { id },
    select: {
      id: true,
      run_id: true,
      status: true,
      output: true,
      error_message: true,
      created_at: true,
      completed_at: true,
      user: { select: { name: true, email: true } },
      run: {
        select: {
          id: true,
          project_name: true,
          total_issues: true,
          file: { select: { filename: true } },
        },
      },
    },
  });

  return conversion as ConversionDetailRecord | null;
}
