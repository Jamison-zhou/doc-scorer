import { describe, it, expect, beforeEach, vi } from "vitest";
import type { ParsedDocument } from "../docParser";
import { parseDocument } from "../docParser";
import { ingestDocumentForDetection } from "./documentIngestion";

vi.mock("../docParser", () => ({
  parseDocument: vi.fn(),
}));

const mockParseDocument = parseDocument as unknown as ReturnType<typeof vi.fn>;

function makeStorage(buffer = Buffer.from("raw")) {
  return {
    read: vi.fn().mockResolvedValue(buffer),
  };
}

function makeParsedDocument(overrides: Partial<ParsedDocument> = {}): ParsedDocument {
  return {
    text: "plain text",
    format: "docx",
    ...overrides,
  };
}

describe("ingestDocumentForDetection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockParseDocument.mockResolvedValue(makeParsedDocument());
  });

  it("reads from storage and parses by filename", async () => {
    const storage = makeStorage(Buffer.from("doc-bytes"));

    const result = await ingestDocumentForDetection({
      storage,
      file: { filename: "requirements.docx", storage_path: "u1/f1.docx" },
      runId: "run-1",
    });

    expect(storage.read).toHaveBeenCalledWith("u1/f1.docx");
    expect(mockParseDocument).toHaveBeenCalledWith(Buffer.from("doc-bytes"), "requirements.docx");
    expect(result).toEqual(makeParsedDocument());
  });

  it("sanitizes parsed text before returning it and logs redaction counts", async () => {
    mockParseDocument.mockResolvedValue(
      makeParsedDocument({
        text: "phone 13912345678 email alpha@example.com",
      }),
    );
    const logger = { log: vi.fn() };

    const result = await ingestDocumentForDetection({
      storage: makeStorage(),
      file: { filename: "requirements.docx", storage_path: "u1/f1.docx" },
      runId: "run-2",
      logger,
    });

    expect(result.text).toBe("phone 139****5678 email a***@example.com");
    expect(logger.log).toHaveBeenCalledWith(
      "[detectionWorker] text sanitized run=run-2: phone=1 landline=0 idCard=0 email=1",
    );
  });

  it("sanitizes textWithImageMarkers and preserves images", async () => {
    const image = {
      id: "image-1",
      contentType: "image/png",
      dataBase64: "abc",
      bytes: 3,
    };
    mockParseDocument.mockResolvedValue(
      makeParsedDocument({
        text: "plain text",
        textWithImageMarkers: "marker 15099998888 [image1]",
        images: [image],
      }),
    );

    const result = await ingestDocumentForDetection({
      storage: makeStorage(),
      file: { filename: "requirements.docx", storage_path: "u1/f1.docx" },
      runId: "run-3",
    });

    expect(result.text).toBe("plain text");
    expect(result.textWithImageMarkers).toBe("marker 150****8888 [image1]");
    expect(result.images).toEqual([image]);
  });

  it("does not log when the primary text has no redactions", async () => {
    mockParseDocument.mockResolvedValue(
      makeParsedDocument({
        text: "plain text",
        textWithImageMarkers: "marker 15099998888 [image1]",
      }),
    );
    const logger = { log: vi.fn() };

    await ingestDocumentForDetection({
      storage: makeStorage(),
      file: { filename: "requirements.docx", storage_path: "u1/f1.docx" },
      runId: "run-4",
      logger,
    });

    expect(logger.log).not.toHaveBeenCalled();
  });

  it("propagates storage and parser errors", async () => {
    const readError = new Error("read failed");
    const storage = { read: vi.fn().mockRejectedValue(readError) };

    await expect(
      ingestDocumentForDetection({
        storage,
        file: { filename: "requirements.docx", storage_path: "u1/f1.docx" },
        runId: "run-5",
      }),
    ).rejects.toThrow(readError);

    mockParseDocument.mockRejectedValue(new Error("Empty buffer"));
    await expect(
      ingestDocumentForDetection({
        storage: makeStorage(),
        file: { filename: "requirements.docx", storage_path: "u1/f1.docx" },
        runId: "run-6",
      }),
    ).rejects.toThrow(/Empty buffer/);
  });
});
