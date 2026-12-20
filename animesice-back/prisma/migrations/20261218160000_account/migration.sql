ALTER TYPE "NotificationType" ADD VALUE 'REQUEST_FULFILLED';
ALTER TYPE "NotificationType" ADD VALUE 'MENTION';
ALTER TYPE "NotificationType" ADD VALUE 'LIST_INVITE';
ALTER TABLE "RefreshToken" ADD COLUMN "userAgent" TEXT, ADD COLUMN ip TEXT,
 ADD COLUMN "sessionStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "RefreshToken" t SET "sessionStartedAt"=s.started
 FROM (SELECT "userId",family,min("createdAt") started FROM "RefreshToken" GROUP BY 1,2) s
 WHERE t."userId"=s."userId" AND t.family=s.family;
UPDATE "RefreshToken" SET family=id WHERE family='';
