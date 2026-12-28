-- Additive migration: PostgreSQL URL cache metadata for incremental scraping.
-- Does NOT modify or remove any Watchtower tables or rows.

CREATE TABLE "ScrapeUrlCache" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "etag" TEXT,
    "lastModified" TEXT,
    "contentHash" TEXT,
    "entityStatus" TEXT NOT NULL DEFAULT 'airing',
    "lastCheckedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScrapeUrlCache_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ScrapeUrlCache_url_key" ON "ScrapeUrlCache"("url");
CREATE INDEX "ScrapeUrlCache_domain_expiresAt_idx" ON "ScrapeUrlCache"("domain", "expiresAt");
CREATE INDEX "ScrapeUrlCache_entityStatus_idx" ON "ScrapeUrlCache"("entityStatus");
