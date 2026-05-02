import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts", "components/**/*.test.ts", "tests/**/*.test.ts", "app/**/*.test.ts", "scripts/**/*.test.ts"],
    // P3 Phase D 集成测试（tests/integration/p3_auth.test.ts 起）需要真 Postgres，
    // lib/platform/db.ts 在 import 时即读 DATABASE_URL。这里手动补上 .env.local 加载，
    // 弥补 vitest 默认不像 next dev 那样自动读 .env.local 的差距。
    // 对其他纯 mock 单测无副作用。
    setupFiles: ["./tests/setup/load-env.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
