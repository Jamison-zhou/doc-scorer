import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    // P4 Task 1: .ts 默认 node;.test.tsx (React 组件测试) 用 jsdom
    environmentMatchGlobs: [
      ["**/*.test.tsx", "jsdom"],
      ["**/*.test.ts", "node"],
    ],
    include: [
      "lib/**/*.test.ts",
      "lib/**/*.test.tsx",
      "components/**/*.test.ts",
      "components/**/*.test.tsx",
      "tests/**/*.test.ts",
      "app/**/*.test.ts",
      "app/**/*.test.tsx",
      "scripts/**/*.test.ts",
    ],
    // P3 集成测试要求 .env.local 加载 (db.ts import 时即读 DATABASE_URL),
    // P4 Task 1 增 jest-dom matchers 加载;两者并存。
    setupFiles: ["./tests/setup/load-env.ts", "./tests/setup-dom.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
