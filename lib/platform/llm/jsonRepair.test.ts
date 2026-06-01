import { describe, it, expect } from "vitest";
import { tryRepairJson } from "./jsonRepair";

describe("tryRepairJson", () => {
  it("repairs embedded unescaped ASCII quotes inside a JSON string", () => {
    const broken = `{ "project_name": "南瑞集团", "requirements": [ { "seq": 1, "name": "通知中心-新增"操作日志"" } ] }`;
    const fixed = tryRepairJson(broken);

    expect(fixed).not.toBeNull();
    const parsed = JSON.parse(fixed!) as { requirements: Array<{ seq: number; name: string }> };
    expect(parsed.requirements[0]!.seq).toBe(1);
    expect(parsed.requirements[0]!.name).toBe('通知中心-新增"操作日志"');
  });

  it("strips a Markdown JSON fence", () => {
    const fixed = tryRepairJson('```json\n{"a":1,"b":"x"}\n```');

    expect(fixed).not.toBeNull();
    expect(JSON.parse(fixed!)).toEqual({ a: 1, b: "x" });
  });

  it("preserves already-valid JSON", () => {
    const fixed = tryRepairJson('{"a":1,"b":"with \\"escaped\\" quote"}');

    expect(fixed).not.toBeNull();
    expect(JSON.parse(fixed!)).toEqual({ a: 1, b: 'with "escaped" quote' });
  });

  it("returns null when there is no JSON start", () => {
    expect(tryRepairJson("Sorry I can't do that")).toBeNull();
  });
});
