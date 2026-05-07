# ============================================================
# Dockerfile — doc-scorer (multi-stage, node:20-alpine)
# ============================================================
# 三阶段构建:
#   1. deps    — 安装 npm 依赖（含 devDeps，用于 prisma generate）
#   2. builder — Prisma generate + Next.js build（输出 standalone）
#   3. runner  — 最小化运行镜像，只拷必要产物
#
# 审查报告: .review-log/20260507_audit_deployment_readiness.md 🔴 #1 #3 #4 #5
# ============================================================

# ── 阶段 1: deps ──────────────────────────────────────────────
FROM node:20-alpine AS deps

# 安装构建可能需要的原生依赖（如 bcryptjs 纯 JS 不需要，但保留以防 pg / mammoth）
RUN apk add --no-cache libc6-compat

WORKDIR /app

# 先拷 package 文件，利用 layer 缓存——只有依赖变化时才重新 npm ci
COPY package.json package-lock.json ./

RUN npm ci --prefer-offline

# ── 阶段 2: builder ───────────────────────────────────────────
FROM node:20-alpine AS builder

RUN apk add --no-cache libc6-compat

WORKDIR /app

# 从 deps 阶段拿依赖
COPY --from=deps /app/node_modules ./node_modules

# 拷全量源码
COPY . .

# 生成 Prisma Client（lib/generated/prisma/，gitignored 所以容器内必须手动 generate）
# 审查报告 🔴 #5
RUN npx prisma generate

# 构建 Next.js（利用 output: standalone 产出 .next/standalone）
# 审查报告 🔴 #2
RUN npm run build:direct

# ── 阶段 3: runner ────────────────────────────────────────────
FROM node:20-alpine AS runner

RUN apk add --no-cache \
    libc6-compat \
    curl          # docker healthcheck 用

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
# 用户文档存储目录（须与 docker-compose volumes 对应）
ENV UPLOAD_DIR=/app/uploads

# 非 root 用户运行，减少安全攻击面
RUN addgroup --system --gid 1001 nodejs \
 && adduser  --system --uid 1001 nextjs

# standalone 产物（含内嵌 server.js 和精简 node_modules）
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./

# 静态资源（_next/static）
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# public 目录（favicon / icon 等）
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Prisma schema + migration 文件（migrate deploy 需要）
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma

# Prisma Client 二进制（standalone 的内嵌 node_modules 只含轻量依赖，
# prisma engine 二进制需从 builder 的 .prisma 目录单独拷）
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma

# 生成好的 Prisma Client TS/JS 代码（lib/generated/prisma）
COPY --from=builder --chown=nextjs:nodejs /app/lib/generated/prisma ./lib/generated/prisma

# tsx（seed 脚本需要）和 prisma CLI（migrate deploy 需要）
# standalone 的内嵌 node_modules 不含完整 prisma CLI，从 builder 拷
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/prisma ./node_modules/prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/tsx ./node_modules/tsx
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.bin/prisma ./node_modules/.bin/prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.bin/tsx ./node_modules/.bin/tsx

# seed 脚本本体（entrypoint.sh 可选执行）
COPY --from=builder --chown=nextjs:nodejs /app/prisma/seed.ts ./prisma/seed.ts

# 容器启动入口（审查报告 🔴 #4）
COPY --chown=nextjs:nodejs scripts/entrypoint.sh ./entrypoint.sh
RUN chmod +x ./entrypoint.sh

# 用户上传目录（审查报告 🔴 #3）——实际数据通过 compose volume 挂到宿主机
RUN mkdir -p /app/uploads && chown nextjs:nodejs /app/uploads

USER nextjs

EXPOSE 3000

# docker healthcheck（审查报告 🟡 #9）
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:3000/api/health || exit 1

CMD ["./entrypoint.sh"]
