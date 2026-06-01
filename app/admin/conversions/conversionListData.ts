import { db } from "@/lib/platform/db";
import {
  CONVERSION_LIST_PAGE_SIZE,
  getConversionSkip,
  getTotalConversionPages,
} from "./conversionListModel";
import type { ConversionListItem, ConversionListResult } from "./conversionListTypes";

export async function loadConversionList(page: number): Promise<ConversionListResult> {
  const [items, total] = await Promise.all([
    db.requirementConversion.findMany({
      orderBy: { created_at: "desc" },
      skip: getConversionSkip(page),
      take: CONVERSION_LIST_PAGE_SIZE,
      select: {
        id: true,
        run_id: true,
        status: true,
        created_at: true,
        completed_at: true,
        error_message: true,
        user: { select: { id: true, name: true, email: true } },
        run: {
          select: {
            project_name: true,
            file: { select: { filename: true } },
          },
        },
      },
    }),
    db.requirementConversion.count(),
  ]);

  return {
    items: items as ConversionListItem[],
    total,
    totalPages: getTotalConversionPages(total),
  };
}
