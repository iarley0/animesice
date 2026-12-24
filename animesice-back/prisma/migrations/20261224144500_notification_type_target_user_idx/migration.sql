-- Non-destructive index to accelerate episode notification deduplication lookup.
-- Preserves all existing notifications and rows.
CREATE INDEX IF NOT EXISTS "Notification_type_targetId_userId_idx"
  ON "Notification"("type", "targetId", "userId");
