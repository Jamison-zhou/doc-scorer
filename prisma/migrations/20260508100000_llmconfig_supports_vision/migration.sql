-- AlterTable
-- 新增 supports_vision 字段，默认 false。
-- 含义: 模型是否支持图片输入 (vision/multimodal)。
-- 默认 false = 安全兜底，避免把图片发给不支持 vision 的模型导致 404 (参见: mimo-v2.5-pro)。
-- 支持 vision 的模型 (GPT-4o / Claude 3+ 系列) 由管理员在 /admin/llm 手动勾选。
ALTER TABLE "LLMConfig" ADD COLUMN "supports_vision" BOOLEAN NOT NULL DEFAULT false;
