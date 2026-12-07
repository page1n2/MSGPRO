-- CreateTable
CREATE TABLE "zalo_bot_settings" (
    "id" TEXT NOT NULL,
    "botEnabled" BOOLEAN NOT NULL DEFAULT false,
    "quietHoursEnabled" BOOLEAN NOT NULL DEFAULT true,
    "quietStart" TEXT NOT NULL DEFAULT '22:00',
    "quietEnd" TEXT NOT NULL DEFAULT '07:00',
    "maxSendsPerHour" INTEGER NOT NULL DEFAULT 12,
    "failureStopThreshold" INTEGER NOT NULL DEFAULT 3,
    "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
    "pausedReason" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "zalo_bot_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "zalo_session" (
    "id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'disconnected',
    "displayName" TEXT,
    "encryptedState" TEXT,
    "lastError" TEXT,
    "connectedAt" TIMESTAMP(3),
    "lastCheckedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "zalo_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "zalo_groups" (
    "id" TEXT NOT NULL,
    "zaloGroupId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'unknown',
    "memberCount" INTEGER,
    "allowed" BOOLEAN NOT NULL DEFAULT false,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "confirmedGroup" BOOLEAN NOT NULL DEFAULT false,
    "present" BOOLEAN NOT NULL DEFAULT true,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "zalo_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "zalo_reminders" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "sendTime" TEXT NOT NULL,
    "repeatType" TEXT NOT NULL,
    "weekdays" TEXT NOT NULL DEFAULT '',
    "monthlyLastDay" BOOLEAN NOT NULL DEFAULT false,
    "windowStart" TEXT,
    "windowEnd" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "nextRunAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "zalo_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "zalo_send_logs" (
    "id" TEXT NOT NULL,
    "reminderId" TEXT,
    "groupId" TEXT,
    "slotKey" TEXT,
    "reminderName" TEXT NOT NULL,
    "groupName" TEXT NOT NULL,
    "groupZaloId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "zalo_send_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "zalo_groups_zaloGroupId_key" ON "zalo_groups"("zaloGroupId");

-- CreateIndex
CREATE INDEX "zalo_reminders_enabled_nextRunAt_idx" ON "zalo_reminders"("enabled", "nextRunAt");

-- CreateIndex
CREATE INDEX "zalo_send_logs_createdAt_idx" ON "zalo_send_logs"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "zalo_send_slot" ON "zalo_send_logs"("reminderId", "slotKey");

-- AddForeignKey
ALTER TABLE "zalo_reminders" ADD CONSTRAINT "zalo_reminders_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "zalo_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "zalo_send_logs" ADD CONSTRAINT "zalo_send_logs_reminderId_fkey" FOREIGN KEY ("reminderId") REFERENCES "zalo_reminders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "zalo_send_logs" ADD CONSTRAINT "zalo_send_logs_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "zalo_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

