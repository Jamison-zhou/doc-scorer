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
            ],
            patterns: [
              { group: ["@/lib/parseDoc"], message: "已迁移至 @/lib/platform/docParser" },
            ],
          },
        ],
      },
    },
    {
      // 平台层：禁止 import 业务层（避免反向依赖）
      files: ["lib/platform/**/*.{ts,tsx}"],
      excludedFiles: ["lib/platform/**/*.test.ts"],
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
