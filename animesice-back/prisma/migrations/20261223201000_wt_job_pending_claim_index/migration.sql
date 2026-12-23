-- Partial index matching Watchtower JobsService.claimBatch ORDER BY
CREATE INDEX IF NOT EXISTS "idx_wt_job_pending_claim"
  ON "WatchtowerJob" ("priority" ASC, "nextRunAt" ASC, "createdAt" ASC)
  WHERE "status" = 'PENDING';
