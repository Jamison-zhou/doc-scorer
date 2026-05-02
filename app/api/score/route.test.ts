// app/api/score/route.test.ts
import { describe, it, expect } from "vitest";

describe("POST /api/score(已废弃)", () => {
  it("POST → 410 Gone,引导到 /api/detect", async () => {
    const { POST } = await import("./route");
    const res = await POST();
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.error).toContain("Gone");
    expect(body.error).toContain("/api/detect");
  });

  it("GET → 410", async () => {
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(410);
  });
});
