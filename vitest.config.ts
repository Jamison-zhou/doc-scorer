import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    // P4 Task 1: 默认 node (与 P3 保持兼容,multipart Request#formData() 在
    // jsdom 全局下会拒绝 jsdom 的 File class — vitest 4 已移除 environmentMatchGlobs)。
    // 后续 .test.tsx 组件测试需要 DOM,在文件顶部加 `// @vitest-environment jsdom`。
    environment: "node",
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
