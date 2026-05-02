import { describe, it, expect, vi, beforeEach } from "vitest";
import { createLogger } from "./logger";

describe("platform/logger", () => {
  let stdoutWrites: string[];
  let stderrWrites: string[];

  beforeEach(() => {
    stdoutWrites = [];
    stderrWrites = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk: any) => {
      stdoutWrites.push(String(chunk));
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((chunk: any) => {
      stderrWrites.push(String(chunk));
      return true;
    });
  });

  it("info 写 stdout，含 traceId 与 fields", () => {
    const log = createLogger({ traceId: "trace-1", module: "test" });
    log.info("hello", { foo: 1 });

    expect(stdoutWrites).toHaveLength(1);
    const line = JSON.parse(stdoutWrites[0]);
    expect(line.level).toBe("info");
    expect(line.traceId).toBe("trace-1");
    expect(line.module).toBe("test");
    expect(line.msg).toBe("hello");
    expect(line.foo).toBe(1);
    expect(line.ts).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("error 写 stderr，含 error stack", () => {
    const log = createLogger({ traceId: "t2" });
    const err = new Error("boom");
    log.error("failed", err);

    expect(stderrWrites).toHaveLength(1);
    const line = JSON.parse(stderrWrites[0]);
    expect(line.level).toBe("error");
    expect(line.errMsg).toBe("boom");
    expect(line.errStack).toContain("Error: boom");
  });

  it("child 继承父 traceId", () => {
    const log = createLogger({ traceId: "parent" });
    const child = log.child({ stage: "extract" });
    child.info("step");
    const line = JSON.parse(stdoutWrites[0]);
    expect(line.traceId).toBe("parent");
    expect(line.stage).toBe("extract");
  });
});
