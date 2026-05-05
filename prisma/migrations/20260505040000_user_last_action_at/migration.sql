-- AlterTable: add last_action_at column to User
ALTER TABLE "User" ADD COLUMN "last_action_at" TIMESTAMP(3);
