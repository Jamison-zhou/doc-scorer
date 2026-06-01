import { BreakdownView } from "@/components/admin/BreakdownView";
import type { RequirementsBreakdown } from "@/lib/domain/requirementsBreakdown";
import {
  buildConversionGenerateRequest,
  getConversionGeneratedAt,
} from "./conversionDetailModel";
import type { ConversionDetailRecord } from "./conversionDetailTypes";

interface ConversionBreakdownSectionProps {
  conversion: ConversionDetailRecord;
}

export function ConversionBreakdownSection({ conversion }: ConversionBreakdownSectionProps) {
  return (
    <BreakdownView
      generateRequest={buildConversionGenerateRequest(conversion.run_id)}
      initial={(conversion.output as RequirementsBreakdown | null) ?? null}
      generatedAt={getConversionGeneratedAt(conversion)}
      generatedBy={conversion.user?.name ?? null}
    />
  );
}
