import { PrismaClient } from "@/lib/generated/prisma";

declare global {
  // eslint-disable-next-line no-var
  var __prismaClient: PrismaClient | undefined;
}

/**
 * Prisma client singleton。开发模式下避免 hot reload 多实例。
 * 业务层不应直接 import 这个文件——通过 platform 提供的具体仓储函数访问。
 */
export const db: PrismaClient =
  global.__prismaClient ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.__prismaClient = db;
}
