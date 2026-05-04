/*
  Warnings:

  - You are about to drop the `Dictionary` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `DictionaryHistory` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "DictionaryHistory" DROP CONSTRAINT "DictionaryHistory_dictionary_id_fkey";

-- DropTable
DROP TABLE "Dictionary";

-- DropTable
DROP TABLE "DictionaryHistory";
