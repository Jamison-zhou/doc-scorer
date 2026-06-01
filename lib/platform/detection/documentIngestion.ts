import type { ParsedDocument } from "../docParser";
import { parseDocument } from "../docParser";
import type { Storage } from "../storage";
import { sanitizeText, totalRedacted } from "../textSanitizer";

export interface IngestibleUploadedFile {
  filename: string;
  storage_path: string;
}

export interface DocumentIngestionOptions {
  storage: Pick<Storage, "read">;
  file: IngestibleUploadedFile;
  runId: string;
  logger?: { log(message: string): void };
}

export async function ingestDocumentForDetection(
  options: DocumentIngestionOptions,
): Promise<ParsedDocument> {
  const buf = await options.storage.read(options.file.storage_path);
  const parsed = await parseDocument(buf, options.file.filename);

  const sanitized = sanitizeText(parsed.text);
  if (totalRedacted(sanitized) > 0) {
    const c = sanitized.redactedCount;
    // eslint-disable-next-line no-console
    (options.logger ?? console).log(
      `[detectionWorker] text sanitized run=${options.runId}: phone=${c.phone} landline=${c.landline} idCard=${c.idCard} email=${c.email}`,
    );
  }

  const sanitizedParsed: ParsedDocument = {
    ...parsed,
    text: sanitized.text,
  };

  if (parsed.textWithImageMarkers) {
    sanitizedParsed.textWithImageMarkers = sanitizeText(parsed.textWithImageMarkers).text;
  }

  return sanitizedParsed;
}
