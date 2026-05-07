/** @type {import('next').NextConfig} */
const nextConfig = {
  // standalone 模式: docker 镜像只需拷 .next/standalone + .next/static + public/
  // 不需整个 node_modules,镜像体积大幅缩小。
  // 审查报告: .review-log/20260507_audit_deployment_readiness.md 🔴 #2
  output: "standalone",

  experimental: {
    // Next.js 14 启用 instrumentation.ts 自动加载
    // (Next 15+ 默认开启,届时可移除)
    instrumentationHook: true,

    // Server-only packages 不进 webpack bundle,Node 直接 require
    // 解决 edge runtime 误编译时 prisma/pg/mammoth 等 Node 库报 module not found
    serverComponentsExternalPackages: [
      "@prisma/client",
      "@prisma/adapter-pg",
      "pg",
      "bcryptjs",
      "mammoth",
    ],
  },

  /**
   * Webpack fallback for edge runtime
   * ----------------------------------
   * Phase A 遗留 ① 真修:Next.js 14 的 instrumentation.ts 在 nodejs + edge 两个
   * runtime 都被编译。即使 instrumentation.ts 内部已用 NEXT_RUNTIME 守卫 +
   * dynamic import,webpack 静态分析仍会跟进整个 import 链(queueBootstrap →
   * detectionWorker → docParser → child_process)。
   *
   * 给 edge runtime 把 Node 内建 fallback 为 false:
   * - 编译期:不报 module not found
   * - 运行期:NEXT_RUNTIME 守卫确保这些代码不在 edge runtime 真执行
   *
   * Next 15 引入 instrumentation-node.ts 约定后可移除此 fallback。
   */
  webpack: (config, { nextRuntime }) => {
    if (nextRuntime === "edge") {
      // 列全 Node 内建模块 — edge runtime 不支持的全部 fallback false
      // (避免再次"漏一个补一个"循环)
      const NODE_BUILTINS = [
        "assert", "async_hooks", "buffer", "child_process", "cluster",
        "crypto", "dgram", "dns", "events", "fs", "fs/promises",
        "http", "http2", "https", "net", "os", "path", "perf_hooks",
        "process", "querystring", "readline", "stream", "string_decoder",
        "timers", "tls", "url", "util", "vm", "worker_threads", "zlib",
      ];
      config.resolve.fallback = {
        ...config.resolve.fallback,
        ...Object.fromEntries(NODE_BUILTINS.map((m) => [m, false])),
      };
    }
    return config;
  },
};

export default nextConfig;
