/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Next.js 14 启用 instrumentation.ts 自动加载
    // (Next 15+ 默认开启,届时可移除)
    instrumentationHook: true,
  },
};

export default nextConfig;
