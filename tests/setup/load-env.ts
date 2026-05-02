/**
 * Vitest setup file: 加载 .env.local 到 process.env。
 *
 * 为何需要
 * --------
 * 单测都 mock 掉了 db / NextAuth，不依赖真 env。但 P3 Phase D 的集成测试
 * （tests/integration/p3_auth.test.ts 起）需要真 PrismaClient 连真 Postgres，
 * lib/platform/db.ts 在 import 时就会读 process.env.DATABASE_URL。
 *
 * Next.js dev/start 自带 .env.local 加载，vitest 不会，所以这里手动补上。
 *
 * 加载顺序：先 .env.local（若存在），再 .env（仅当 DATABASE_URL 还未设置时
 * 用作 fallback）。Manual 覆盖语义：进程已有的 env 优先于文件，方便 CI 用环境变量
 * 覆盖。
 *
 * 全局生效
 * --------
 * 注册在 vitest.config.ts 的 setupFiles。所有测试文件 import 任何模块前已经跑完。
 * 对 mock 测试无副作用——它们不读这些变量。
 */
import { config as loadDotenv } from "dotenv";
import path from "path";
import fs from "fs";

const root = path.resolve(__dirname, "..", "..");

const localPath = path.join(root, ".env.local");
if (fs.existsSync(localPath)) {
  loadDotenv({ path: localPath });
}

if (!process.env.DATABASE_URL) {
  const fallback = path.join(root, ".env");
  if (fs.existsSync(fallback)) {
    loadDotenv({ path: fallback });
  }
}
