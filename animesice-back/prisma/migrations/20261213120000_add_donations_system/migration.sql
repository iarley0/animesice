ALTER TABLE "User" ADD COLUMN "supporterVipUntil" TIMESTAMPTZ(6);
CREATE TABLE "Donation" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "message" TEXT,
  "anonymous" BOOLEAN NOT NULL DEFAULT false,
  "messageHidden" BOOLEAN NOT NULL DEFAULT false,
  "nameHidden" BOOLEAN NOT NULL DEFAULT false,
  "vipDays" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "idempotencyKey" TEXT NOT NULL,
  "reference" TEXT,
  "checkoutUrl" TEXT,
  "expiresAt" TIMESTAMPTZ(6),
  "confirmedAt" TIMESTAMPTZ(6),
  "reversedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Donation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Donation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Donation_reference_key" ON "Donation"("reference");
CREATE UNIQUE INDEX "Donation_userId_idempotencyKey_key" ON "Donation"("userId", "idempotencyKey");
CREATE INDEX "Donation_status_confirmedAt_idx" ON "Donation"("status", "confirmedAt" DESC);
CREATE INDEX "Donation_userId_createdAt_idx" ON "Donation"("userId", "createdAt" DESC);
CREATE TABLE "DonationSnooze" (
  "subjectKey" TEXT NOT NULL,
  "dayKey" TEXT NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  "snoozedUntil" TIMESTAMPTZ(6),
  CONSTRAINT "DonationSnooze_pkey" PRIMARY KEY ("subjectKey", "dayKey")
);
CREATE INDEX "DonationSnooze_snoozedUntil_idx" ON "DonationSnooze"("snoozedUntil");
