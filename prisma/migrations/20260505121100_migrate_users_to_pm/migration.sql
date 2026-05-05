-- 把现有 4 个老角色用户全部迁到 pm
UPDATE "User"
   SET role = 'pm'
 WHERE role IN ('region_pm', 'standards_pm', 'product_new', 'product');

-- 清理 4 个老角色的 RolePermission (后面 seed 会重新写 pm 的)
DELETE FROM "RolePermission"
 WHERE role IN ('region_pm', 'standards_pm', 'product_new', 'product');

-- 灌入 pm 角色的默认权限 (region_pm + standards_pm + product_new + product 并集)
-- 模块入口
INSERT INTO "RolePermission" (id, role, permission, granted_at, granted_by)
VALUES
  (gen_random_uuid()::text, 'pm', 'module:overview',  NOW(), 'migration-merge-pm'),
  (gen_random_uuid()::text, 'pm', 'module:region',    NOW(), 'migration-merge-pm'),
  (gen_random_uuid()::text, 'pm', 'module:standards', NOW(), 'migration-merge-pm'),
  (gen_random_uuid()::text, 'pm', 'module:cases',     NOW(), 'migration-merge-pm'),
  (gen_random_uuid()::text, 'pm', 'module:runlogs',   NOW(), 'migration-merge-pm'),
  (gen_random_uuid()::text, 'pm', 'module:samples',   NOW(), 'migration-merge-pm'),
  (gen_random_uuid()::text, 'pm', 'module:usage',     NOW(), 'migration-merge-pm'),
  (gen_random_uuid()::text, 'pm', 'action:case_export',   NOW(), 'migration-merge-pm'),
  (gen_random_uuid()::text, 'pm', 'action:runlog_export', NOW(), 'migration-merge-pm')
ON CONFLICT (role, permission) DO NOTHING;
