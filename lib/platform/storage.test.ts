/**
 * lib/platform/storage.test.ts
 *
 * LocalDiskStorage 单测——写真文件到 tmpdir,跑完清理。
 * 覆盖:save / read / delete / exists / 超大 / 用户隔离 / 嵌套目录 / path traversal。
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { LocalDiskStorage, FileTooLargeError } from "./storage";

let TMP_DIR: string;

beforeEach(async () => {
  TMP_DIR = await fs.mkdtemp(path.join(os.tmpdir(), "storage-test-"));
});

afterEach(async () => {
  await fs.rm(TMP_DIR, { recursive: true, force: true });
});

describe("LocalDiskStorage", () => {
  it("save() 写入 {userId}/{fileId}.docx,返回相对路径", async () => {
    const s = new LocalDiskStorage(TMP_DIR);
    const buf = Buffer.from("hello");
    const rel = await s.save("u1", "f1", "a.docx", buf);
    expect(rel).toBe("u1/f1.docx");
    const onDisk = await fs.readFile(path.join(TMP_DIR, rel));
    expect(onDisk.toString()).toBe("hello");
  });

  it("read() 返回相同 buffer", async () => {
    const s = new LocalDiskStorage(TMP_DIR);
    await s.save("u1", "f1", "a.docx", Buffer.from("hi"));
    const buf = await s.read("u1/f1.docx");
    expect(buf.toString()).toBe("hi");
  });

  it("exists() 准确反映 save 后状态", async () => {
    const s = new LocalDiskStorage(TMP_DIR);
    expect(await s.exists("u1/f1.docx")).toBe(false);
    await s.save("u1", "f1", "a.docx", Buffer.from("x"));
    expect(await s.exists("u1/f1.docx")).toBe(true);
  });

  it("delete() 后 exists()=false,且重复 delete 不抛", async () => {
    const s = new LocalDiskStorage(TMP_DIR);
    await s.save("u1", "f1", "a.docx", Buffer.from("x"));
    await s.delete("u1/f1.docx");
    expect(await s.exists("u1/f1.docx")).toBe(false);
    await s.delete("u1/f1.docx"); // idempotent
    await expect(s.read("u1/f1.docx")).rejects.toThrow();
  });

  it("超过 maxBytes 抛 FileTooLargeError", async () => {
    const s = new LocalDiskStorage(TMP_DIR, { maxBytes: 4 });
    await expect(s.save("u1", "f1", "a.docx", Buffer.from("12345"))).rejects.toBeInstanceOf(
      FileTooLargeError,
    );
    // 边界:正好等于上限通过
    await expect(s.save("u1", "f1", "a.docx", Buffer.from("1234"))).resolves.toBe("u1/f1.docx");
  });

  it("用户隔离:userA 与 userB 路径独立(不会互相覆盖/读到)", async () => {
    const s = new LocalDiskStorage(TMP_DIR);
    await s.save("ua", "samefile", "a.docx", Buffer.from("A"));
    await s.save("ub", "samefile", "a.docx", Buffer.from("B"));
    expect((await s.read("ua/samefile.docx")).toString()).toBe("A");
    expect((await s.read("ub/samefile.docx")).toString()).toBe("B");
    // 列举确认两个目录都存在,且互不污染
    const dirs = await fs.readdir(TMP_DIR);
    expect(dirs.sort()).toEqual(["ua", "ub"]);
  });

  it("嵌套目录(userId 对应目录不存在)自动创建,不报错", async () => {
    const s = new LocalDiskStorage(TMP_DIR);
    // beforeEach 创建的 TMP_DIR 是空的,内部不存在 "deep-user" 目录
    const rel = await s.save("deep-user", "fX", "a.docx", Buffer.from("ok"));
    expect(rel).toBe("deep-user/fX.docx");
    expect(await s.exists("deep-user/fX.docx")).toBe(true);
  });

  it("save() 拒绝带路径分隔符 / 非法字符的 fileId", async () => {
    const s = new LocalDiskStorage(TMP_DIR);
    await expect(
      s.save("u1", "../etc/passwd", "a.docx", Buffer.from("x")),
    ).rejects.toThrow(/invalid/i);
    await expect(s.save("u1", "a/b", "a.docx", Buffer.from("x"))).rejects.toThrow(/invalid/i);
  });

  it("resolveAbsolute() 防 path traversal", async () => {
    const s = new LocalDiskStorage(TMP_DIR);
    expect(() => s.resolveAbsolute("../escape")).toThrow(/traversal/i);
  });
});
