-- 修订链版本号:首版=1,后续=prev.version_number + 1
-- 把每次报告页加载从 N 次串行查询(walk prev_run_id 链)降到 1 次单字段读。
ALTER TABLE "DetectionRun" ADD COLUMN "version_number" INTEGER NOT NULL DEFAULT 1;

-- 回填:对所有已存在的 run 沿 prev_run_id 链算出深度
WITH RECURSIVE chain(id, depth) AS (
  SELECT id, 1 FROM "DetectionRun" WHERE prev_run_id IS NULL
  UNION ALL
  SELECT r.id, c.depth + 1
  FROM "DetectionRun" r JOIN chain c ON r.prev_run_id = c.id
)
UPDATE "DetectionRun" SET version_number = chain.depth
FROM chain WHERE "DetectionRun".id = chain.id;
