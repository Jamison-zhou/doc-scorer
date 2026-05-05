-- AlterTable: 加 api_protocol 列 (默认 openai 兼容)
ALTER TABLE "LLMConfig" ADD COLUMN "api_protocol" TEXT NOT NULL DEFAULT 'openai';

-- AddIndex: (provider, model) 联合唯一 — 同一服务商下模型名不重复
CREATE UNIQUE INDEX "LLMConfig_provider_model_key" ON "LLMConfig"("provider", "model");
