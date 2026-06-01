import {
  formatConversionDate,
  getConversionElapsedSeconds,
} from "../conversionListModel";
import type { ConversionDetailRecord, ConversionGenerateRequest } from "./conversionDetailTypes";

export function getConversionShortId(id: string): string {
  return id.slice(0, 12);
}

export function getConversionProjectTitle(conversion: ConversionDetailRecord): string {
  return conversion.run?.project_name ?? "(未识别项目)";
}

export function getConversionFileName(conversion: ConversionDetailRecord): string {
  return conversion.run?.file?.filename ?? "(文件已删除)";
}

export function getConversionRunHref(conversion: ConversionDetailRecord): string | null {
  return conversion.run?.id ? `/admin/runlogs/${conversion.run.id}` : null;
}

export function getConversionCreatedLabel(conversion: ConversionDetailRecord): string {
  return `创建 ${formatConversionDate(conversion.created_at)}`;
}

export function getConversionElapsedLabel(conversion: ConversionDetailRecord): string | null {
  const elapsed = getConversionElapsedSeconds(conversion.created_at, conversion.completed_at);
  return elapsed == null ? null : `耗时 ${elapsed}s`;
}

export function getConversionErrorMessage(conversion: ConversionDetailRecord): string {
  return conversion.error_message ?? "未知错误";
}

export function getConversionGeneratedAt(conversion: ConversionDetailRecord): string | null {
  return conversion.completed_at?.toISOString() ?? null;
}

export function buildConversionGenerateRequest(runId: string): ConversionGenerateRequest {
  return {
    url: "/api/admin/conversions",
    method: "POST",
    body: { runId },
  };
}
