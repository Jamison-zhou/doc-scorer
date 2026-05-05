-- AddIndex: 用量页 / 概览页按时间范围聚合 LLMCallTrace,加 called_at 索引
CREATE INDEX "LLMCallTrace_called_at_idx" ON "LLMCallTrace"("called_at");
