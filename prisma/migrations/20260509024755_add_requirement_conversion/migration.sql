-- CreateTable
CREATE TABLE "RequirementConversion" (
    "id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "output" JSONB,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "error_message" TEXT,
    "llm_calls" INTEGER NOT NULL DEFAULT 0,
    "tokens_input" INTEGER NOT NULL DEFAULT 0,
    "tokens_output" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "RequirementConversion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RequirementConversion_run_id_key" ON "RequirementConversion"("run_id");

-- CreateIndex
CREATE INDEX "RequirementConversion_user_id_created_at_idx" ON "RequirementConversion"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "RequirementConversion_created_at_idx" ON "RequirementConversion"("created_at" DESC);

-- AddForeignKey
ALTER TABLE "RequirementConversion" ADD CONSTRAINT "RequirementConversion_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "DetectionRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequirementConversion" ADD CONSTRAINT "RequirementConversion_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
