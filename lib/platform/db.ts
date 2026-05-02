import { PrismaClient } from "@/lib/generated/prisma";
import { PrismaPg } from "@prisma/adapter-pg";

declare global {
  // eslint-disable-next-line no-var
  var __prismaClient: PrismaClient | undefined;
}

/**
 * Prisma 7 driver adapter 改造（P3 Task 4 前置）
 * --------------------------------------------
 * Prisma 7 runtime 强制要求使用 driver adapter——不能再用 `new PrismaClient()`
 * 直接连库。`@prisma/adapter-pg` 内部封装了 node-postgres (`pg`) 连接池，
 * 由 PrismaClient 通过 adapter 委派 SQL 执行，引擎本体不再持有连接。
 *
 * 参考：https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7
 *
 * Hot reload 单例
 * --------------
 * Next.js dev 模式 hot reload 会反复 import 本模块，每次 new PrismaClient
 * 会泄漏连接、触达 PG 连接上限。把实例缓存到 globalThis 上即可——这是
 * Prisma 官方推荐写法，仅在 dev 启用。
 *
 * 业务约束
 * --------
 * 业务层不应直接 import 这个文件——通过 platform 提供的具体仓储函数访问。
 */
function createPrismaClient(): PrismaClient {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
  });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });
}

export const db: PrismaClient = global.__prismaClient ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  global.__prismaClient = db;
}
