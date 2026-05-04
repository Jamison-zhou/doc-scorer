-- CreateEnum
CREATE TYPE "SolutionSource" AS ENUM ('paired', 'manual');

-- CreateEnum
CREATE TYPE "CaseOutcome" AS ENUM ('draft', 'standard', 'custom', 'failed');

-- CreateEnum
CREATE TYPE "CaseSource" AS ENUM ('auto', 'manual');

-- CreateTable
CREATE TABLE "Solution" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "file_id" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "source" "SolutionSource" NOT NULL DEFAULT 'paired',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Solution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectCase" (
    "id" TEXT NOT NULL,
    "requirement_run_id" TEXT,
    "solution_id" TEXT,
    "manual_requirement" TEXT,
    "client_name" TEXT,
    "industry_tag" TEXT,
    "title" TEXT NOT NULL,
    "outcome" "CaseOutcome" NOT NULL DEFAULT 'draft',
    "outcome_note" TEXT,
    "reviewer_id" TEXT,
    "source" "CaseSource" NOT NULL DEFAULT 'auto',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectCase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Solution_user_id_created_at_idx" ON "Solution"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectCase_requirement_run_id_key" ON "ProjectCase"("requirement_run_id");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectCase_solution_id_key" ON "ProjectCase"("solution_id");

-- CreateIndex
CREATE INDEX "ProjectCase_outcome_idx" ON "ProjectCase"("outcome");

-- CreateIndex
CREATE INDEX "ProjectCase_client_name_idx" ON "ProjectCase"("client_name");

-- CreateIndex
CREATE INDEX "ProjectCase_created_at_idx" ON "ProjectCase"("created_at");

-- AddForeignKey
ALTER TABLE "Solution" ADD CONSTRAINT "Solution_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Solution" ADD CONSTRAINT "Solution_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "UploadedFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectCase" ADD CONSTRAINT "ProjectCase_requirement_run_id_fkey" FOREIGN KEY ("requirement_run_id") REFERENCES "DetectionRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectCase" ADD CONSTRAINT "ProjectCase_solution_id_fkey" FOREIGN KEY ("solution_id") REFERENCES "Solution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectCase" ADD CONSTRAINT "ProjectCase_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
