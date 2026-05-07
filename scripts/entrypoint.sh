#!/bin/sh
# scripts/entrypoint.sh — 容器启动入口
# ==========================================
# 1. 运行 Prisma migrate deploy（安全幂等，只应用新 migration）
# 2. 可选 seed（RUN_SEED_ON_START=1 时运行，失败不阻断）
# 3. exec node server.js（standalone 产出的入口）
#
# 审查报告: .review-log/20260507_audit_deployment_readiness.md 🔴 #4 #5 / 🟡 #16

set -e

echo "[entrypoint] running prisma migrate deploy..."
npx prisma migrate deploy

if [ "$RUN_SEED_ON_START" = "1" ]; then
  echo "[entrypoint] running seed..."
  npx tsx prisma/seed.ts || echo "[entrypoint] seed 失败，继续启动（首次外已有数据，正常）"
fi

echo "[entrypoint] starting Next.js server..."
exec node server.js
