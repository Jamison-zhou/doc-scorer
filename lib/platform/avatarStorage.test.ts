import { describe, expect, it, vi, beforeEach } from "vitest";
import { AVATAR_SIZE, detectImageMagicBytes, normalizeAvatarBuffer } from "./avatarStorage";

const toBuffer = vi.fn(async () => Buffer.alloc(100));
const jpeg = vi.fn(() => ({ toBuffer }));
const png = vi.fn(() => ({ toBuffer }));
const webp = vi.fn(() => ({ toBuffer }));
const resize = vi.fn(() => ({ jpeg, png, webp }));
const rotate = vi.fn(() => ({ resize }));

vi.mock("sharp", () => ({
  default: vi.fn(() => ({ rotate })),
}));

describe("avatarStorage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("detectImageMagicBytes recognizes minimal PNG header", () => {
    const buf = Buffer.alloc(12);
    buf[0] = 0x89;
    buf[1] = 0x50;
    buf[2] = 0x4e;
    buf[3] = 0x47;
    expect(detectImageMagicBytes(buf)).toBe("png");
  });

  it("normalizeAvatarBuffer crops to AVATAR_SIZE square", async () => {
    const input = Buffer.alloc(64);
    const out = await normalizeAvatarBuffer(input, "png");
    expect(out).toHaveLength(100);
    expect(resize).toHaveBeenCalledWith(AVATAR_SIZE, AVATAR_SIZE, {
      fit: "cover",
      position: "centre",
    });
    expect(png).toHaveBeenCalled();
  });
});
