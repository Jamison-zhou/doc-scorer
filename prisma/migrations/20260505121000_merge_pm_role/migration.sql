-- 合并 4 个老 PM 类角色 (region_pm / standards_pm / product_new / product) → 单一 pm 角色

-- 1. 添加新 enum 值 'pm'
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'pm';
