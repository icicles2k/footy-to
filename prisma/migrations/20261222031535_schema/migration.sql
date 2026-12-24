-- CreateEnum
CREATE TYPE "Punishment" AS ENUM ('UNBAN', 'UNMUTE', 'NOTE', 'VERBAL', 'WARN', 'MUTE', 'KICK', 'FILESTRIKE', 'BAN');

-- CreateEnum
CREATE TYPE "Action" AS ENUM ('MUTE', 'KICK', 'BAN');

-- CreateEnum
CREATE TYPE "Source" AS ENUM ('MANUAL', 'AUTOMOD');

-- CreateEnum
CREATE TYPE "Category" AS ENUM ('FILTERED', 'SEVERE');

-- CreateTable
CREATE TABLE "Infraction" (
    "id" VARCHAR(19) NOT NULL,
    "guild_id" TEXT NOT NULL,
    "type" "Punishment" NOT NULL,
    "source" "Source" NOT NULL DEFAULT 'MANUAL',
    "user_id" TEXT NOT NULL,
    "moderator_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "content" TEXT,
    "duration" BIGINT,
    "ends_at" TIMESTAMP(3),
    "end_notified" BOOLEAN NOT NULL DEFAULT false,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),

    CONSTRAINT "Infraction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffInfraction" (
    "id" VARCHAR(19) NOT NULL,
    "guild_id" TEXT NOT NULL,
    "type" "Punishment" NOT NULL,
    "user_id" TEXT NOT NULL,
    "moderator_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "cleared" BOOLEAN NOT NULL DEFAULT false,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffInfraction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ErrorReport" (
    "id" UUID NOT NULL,
    "command" TEXT,
    "user_id" TEXT,
    "guild_id" TEXT,
    "channel_id" TEXT,
    "name" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "stack" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ErrorReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomodWord" (
    "word" TEXT NOT NULL,
    "category" "Category" NOT NULL DEFAULT 'FILTERED',
    "added_by" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomodWord_pkey" PRIMARY KEY ("word")
);

-- CreateTable
CREATE TABLE "ChannelLock" (
    "guild_id" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "locked_by" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChannelLock_pkey" PRIMARY KEY ("channel_id")
);

-- CreateTable
CREATE TABLE "AfkStatus" (
    "guild_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AfkStatus_pkey" PRIMARY KEY ("guild_id","user_id")
);

-- CreateTable
CREATE TABLE "LinkWhitelist" (
    "domain" TEXT NOT NULL,
    "added_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LinkWhitelist_pkey" PRIMARY KEY ("domain")
);

-- CreateTable
CREATE TABLE "PendingLink" (
    "id" VARCHAR(12) NOT NULL,
    "guild_id" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "channel_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PendingWord" (
    "id" VARCHAR(12) NOT NULL,
    "guild_id" TEXT NOT NULL,
    "word" TEXT NOT NULL,
    "category" "Category" NOT NULL DEFAULT 'FILTERED',
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingWord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AltLink" (
    "guild_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "alt_id" TEXT NOT NULL,
    "moderator_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AltLink_pkey" PRIMARY KEY ("guild_id","user_id","alt_id")
);

-- CreateTable
CREATE TABLE "AutomodModule" (
    "guild_id" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "AutomodModule_pkey" PRIMARY KEY ("guild_id","module")
);

-- CreateTable
CREATE TABLE "Escalation" (
    "guild_id" TEXT NOT NULL,
    "warns" INTEGER NOT NULL,
    "action" "Action" NOT NULL,
    "duration" BIGINT,

    CONSTRAINT "Escalation_pkey" PRIMARY KEY ("guild_id","warns")
);

-- CreateIndex
CREATE INDEX "Infraction_guild_id_user_id_idx" ON "Infraction"("guild_id", "user_id");

-- CreateIndex
CREATE INDEX "Infraction_expires_at_idx" ON "Infraction"("expires_at");

-- CreateIndex
CREATE INDEX "Infraction_type_ends_at_end_notified_idx" ON "Infraction"("type", "ends_at", "end_notified");

-- CreateIndex
CREATE INDEX "StaffInfraction_guild_id_user_id_idx" ON "StaffInfraction"("guild_id", "user_id");

-- CreateIndex
CREATE INDEX "ErrorReport_created_at_idx" ON "ErrorReport"("created_at");

-- CreateIndex
CREATE INDEX "ChannelLock_guild_id_idx" ON "ChannelLock"("guild_id");

-- CreateIndex
CREATE INDEX "PendingLink_guild_id_idx" ON "PendingLink"("guild_id");

-- CreateIndex
CREATE INDEX "PendingWord_guild_id_idx" ON "PendingWord"("guild_id");

-- CreateIndex
CREATE INDEX "AltLink_guild_id_alt_id_idx" ON "AltLink"("guild_id", "alt_id");
