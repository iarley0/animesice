-- Audit security & performance hardening
-- Adds LivePixReceipt idempotency table, GachaBypass.checkoutUrl,
-- User.vipReminderClaimedAt, and supporting indexes.

-- AlterTable: User
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "vipReminderClaimedAt" TIMESTAMPTZ(6);
CREATE INDEX IF NOT EXISTS "User_vipExpiresAt_id_idx" ON "User"("vipExpiresAt", "id");

-- AlterTable: GachaBypass
ALTER TABLE "GachaBypass" ADD COLUMN IF NOT EXISTS "checkoutUrl" TEXT;

-- CreateTable: LivePixReceipt
CREATE TABLE IF NOT EXISTS "LivePixReceipt" (
    "eventKind" TEXT NOT NULL DEFAULT 'payment',
    "resourceId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LivePixReceipt_pkey" PRIMARY KEY ("eventKind", "resourceId")
);
CREATE UNIQUE INDEX IF NOT EXISTS "LivePixReceipt_eventKind_reference_key" ON "LivePixReceipt"("eventKind", "reference");

-- CreateIndex: RefreshToken
CREATE INDEX IF NOT EXISTS "RefreshToken_expiresAt_idx" ON "RefreshToken"("expiresAt");

-- CreateIndex / DropIndex: StreamingToken (token already has UNIQUE constraint)
DROP INDEX IF EXISTS "StreamingToken_token_idx";
CREATE INDEX IF NOT EXISTS "StreamingToken_expiresAt_idx" ON "StreamingToken"("expiresAt");

-- CreateIndex: AdminAuditLog
CREATE INDEX IF NOT EXISTS "AdminAuditLog_createdAt_id_idx" ON "AdminAuditLog"("createdAt", "id");
