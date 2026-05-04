-- AlterTable
ALTER TABLE "ProjectCase" ADD COLUMN     "breakdown_generated_at" TIMESTAMP(3),
ADD COLUMN     "breakdown_generated_by" TEXT,
ADD COLUMN     "requirements_breakdown" JSONB;
