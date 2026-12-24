/*
  Warnings:

  - Added the required column `previous` to the `ChannelLock` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "ChannelLock" ADD COLUMN     "previous" TEXT NOT NULL;
