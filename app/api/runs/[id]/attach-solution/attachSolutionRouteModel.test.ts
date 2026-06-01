import { describe, expect, it } from "vitest";
import {
  buildProjectCaseCreateData,
  buildSolutionCreateData,
  buildUploadedSolutionFileData,
  deriveSolutionTitle,
  DOCX_MIME,
  formatAttachSolutionFileId,
  getAttachSolutionRunBlocker,
  isSupportedSolutionDocx,
  readMaxAttachSolutionUploadBytes,
} from "./attachSolutionRouteModel";

describe("attachSolutionRouteModel", () => {
  it("normalizes upload limits and generated ids", () => {
    expect(readMaxAttachSolutionUploadBytes(undefined)).toBe(10 * 1024 * 1024);
    expect(readMaxAttachSolutionUploadBytes("4096")).toBe(4096);
    expect(readMaxAttachSolutionUploadBytes("bad")).toBe(10 * 1024 * 1024);
    expect(formatAttachSolutionFileId("11111111-2222-3333-4444-555555555555")).toBe(
      "11111111222233334444555555555555",
    );
  });

  it("accepts solution docx files by mime or extension", () => {
    expect(isSupportedSolutionDocx({ type: DOCX_MIME, name: "solution.bin" })).toBe(true);
    expect(isSupportedSolutionDocx({ type: "application/octet-stream", name: "方案.DOCX" })).toBe(true);
    expect(isSupportedSolutionDocx({ type: "text/plain", name: "notes.txt" })).toBe(false);
  });

  it("returns blockers for non-owner, unfinished, and already-attached runs", () => {
    expect(
      getAttachSolutionRunBlocker({
        run: { user_id: "owner", status: "completed", cases: [] },
        userId: "intruder",
        isAdmin: false,
      })?.body.error,
    ).toBe("FORBIDDEN");

    expect(
      getAttachSolutionRunBlocker({
        run: { user_id: "owner", status: "queued", cases: [] },
        userId: "owner",
        isAdmin: false,
      })?.body.error,
    ).toBe("RUN_NOT_COMPLETED");

    expect(
      getAttachSolutionRunBlocker({
        run: { user_id: "owner", status: "completed", cases: [{ id: "case-1", solution_id: "sol-1" }] },
        userId: "owner",
        isAdmin: false,
      })?.body.error,
    ).toBe("SOLUTION_ALREADY_ATTACHED");

    expect(
      getAttachSolutionRunBlocker({
        run: { user_id: "owner", status: "completed", cases: [] },
        userId: "admin",
        isAdmin: true,
      }),
    ).toBeNull();
  });

  it("derives display titles and DB payloads", () => {
    expect(deriveSolutionTitle("方案-A.docx")).toBe("方案-A");
    expect(deriveSolutionTitle("方案-B.DOC")).toBe("方案-B");

    expect(
      buildUploadedSolutionFileData({
        fileId: "file-1",
        userId: "user-1",
        fileName: "solution.docx",
        fileSize: 1234,
        fileType: "",
        storagePath: "user-1/file-1.docx",
      }),
    ).toEqual({
      id: "file-1",
      user_id: "user-1",
      filename: "solution.docx",
      size: 1234,
      mime_type: DOCX_MIME,
      storage_path: "user-1/file-1.docx",
    });

    expect(buildSolutionCreateData("user-1", "file-1", "方案.docx")).toEqual({
      user_id: "user-1",
      file_id: "file-1",
      title: "方案",
      source: "paired",
    });

    expect(buildProjectCaseCreateData("run-1", "sol-1", "需求.docx")).toEqual({
      requirement_run_id: "run-1",
      solution_id: "sol-1",
      title: "需求",
      source: "auto",
      outcome: "draft",
    });
  });
});
