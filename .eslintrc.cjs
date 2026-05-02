module.exports = {
  root: true,
  parser: "@typescript-eslint/parser",
  parserOptions: { ecmaVersion: 2022, sourceType: "module" },
  plugins: ["@typescript-eslint"],
  extends: ["next/core-web-vitals"],
  overrides: [
    {
      // 业务层：禁止 import 平台层之外的 IO/网络/HTTP
      files: ["lib/domain/**/*.{ts,tsx}"],
      excludedFiles: ["lib/domain/**/*.test.ts"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [
              { name: "openai", message: "业务层禁止直接调 OpenAI；走 lib/platform/llm" },
              { name: "fs", message: "业务层禁止文件 IO；走 lib/platform/storage 或 lib/platform/runLog" },
              { name: "fs/promises", message: "同上" },
              { name: "path", message: "业务层不应处理文件路径；走平台层" },
              { name: "next/server", message: "HTTP 协议是 app 层的事，业务层不应感知" },
              { name: "@prisma/client", message: "业务层禁止直接用 Prisma；走 lib/platform/db 提供的具体仓储函数" },
              { name: "next-auth", message: "业务层禁止 NextAuth；HTTP/认证是 app 层的事" },
              { name: "bcryptjs", message: "业务层禁止哈希算法；走 lib/platform/auth-lockout 等抽象" },
            ],
            patterns: [
              { group: ["@/lib/parseDoc"], message: "已迁移至 @/lib/platform/docParser" },
              { group: ["@auth/*"], message: "业务层禁止 NextAuth adapter；走 lib/platform 抽象" },
            ],
          },
        ],
      },
    },
    {
      // 平台层：禁止 import 业务层（避免反向依赖）
      // 例外：detectionWorker / queueBootstrap 是业务编排器（platform 层的 worker
      //      orchestrator），按 P3 spec §2.4 设计就要 import 业务 pipeline,
      //      不算违反分层原则——视作"应用层启动逻辑放 platform 目录的妥协"。
      //      P5 重构时可拆 lib/runtime/ 单独一层。
      files: ["lib/platform/**/*.{ts,tsx}"],
      excludedFiles: [
        "lib/platform/**/*.test.ts",
        "lib/platform/detectionWorker.ts",
        "lib/platform/queueBootstrap.ts",
      ],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              { group: ["@/lib/domain/**", "../domain/**", "../../domain/**"],
                message: "平台层禁止依赖业务层（反向依赖）" },
            ],
          },
        ],
      },
    },
  ],
};
