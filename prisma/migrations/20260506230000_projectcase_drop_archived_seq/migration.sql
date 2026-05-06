-- Forward-only migration: 对齐 DB 实际状态到 schema.prisma 当前定义
--
-- 历史包袱:
--   20260506100000_projectcase_multi_per_run 在 ProjectCase 表加了 archived_requirement_seq
--   (NOT NULL DEFAULT 0) + 唯一索引 (requirement_run_id, archived_requirement_seq)。
--   后续重构改用 requirement_seq + requirement_theme，archived_requirement_seq 成僵尸列。
--   DB 实际状态已手动应用了 requirement_seq / requirement_theme 两列，但 migration history
--   仍停留在旧定义，导致 `prisma migrate dev` 检测到 drift。
--   本 migration 通过 `prisma migrate resolve --applied` 注册，把 migration history
--   推进到与 schema.prisma 一致的状态，同时清理 DB 中的僵尸列。
--
-- DB 实际状态（本 migration 应用前）:
--   - archived_requirement_seq: NOT NULL DEFAULT 0（存在 3 条孤儿数据 = 1，均无 run/solution/owner 关联，outcome=draft）
--   - requirement_seq: nullable，已在使用
--   - requirement_theme: nullable，已在使用
--   - 索引 ProjectCase_requirement_run_id_archived_requirement_seq_key: 已不存在（早已手动清理）
--   - 索引 ProjectCase_run_seq_unique: partial unique (requirement_run_id, requirement_seq) WHERE NOT NULL

-- Step 1: 删旧唯一索引（基于 archived_requirement_seq）
-- 已确认该索引在 DB 中不存在，IF EXISTS 兜底
DROP INDEX IF EXISTS "ProjectCase_requirement_run_id_archived_requirement_seq_key";

-- Step 2: 删僵尸列 archived_requirement_seq
-- 已确认 3 条非 0 数据均为孤儿记录（requirement_run_id/solution_id/owner_id 全 NULL，outcome=draft），
-- 代码中无任何对该列的引用（grep 确认），可安全删除。
ALTER TABLE "ProjectCase" DROP COLUMN IF EXISTS "archived_requirement_seq";

-- Step 3: 确保 requirement_seq / requirement_theme 列存在（已存在则跳过）
ALTER TABLE "ProjectCase" ADD COLUMN IF NOT EXISTS "requirement_seq" INTEGER;
ALTER TABLE "ProjectCase" ADD COLUMN IF NOT EXISTS "requirement_theme" TEXT;

-- Step 4: 确保唯一索引存在（schema.prisma @@unique([requirement_run_id, requirement_seq])）
-- DB 中存在 ProjectCase_run_seq_unique (partial index with WHERE NOT NULL)，
-- 此处用 prisma 标准命名创建等价的标准 unique index（兜底，防止部分环境漏建）。
-- 注：partial index 在 prisma 语义下不等同于 @@unique，需要标准索引以消除 drift。
CREATE UNIQUE INDEX IF NOT EXISTS "ProjectCase_requirement_run_id_requirement_seq_key"
  ON "ProjectCase" ("requirement_run_id", "requirement_seq");
