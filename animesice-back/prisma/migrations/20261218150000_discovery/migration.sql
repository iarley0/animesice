CREATE TABLE "EpisodeView" (
 id BIGSERIAL PRIMARY KEY,
 "animeId" TEXT NOT NULL REFERENCES "Anime"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "EpisodeView_createdAt_animeId_idx" ON "EpisodeView"("createdAt","animeId");
CREATE FUNCTION record_episode_view() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "EpisodeView" ("animeId") VALUES (NEW."animeId");
 RETURN NEW;
END $$;
CREATE TRIGGER episode_views AFTER UPDATE OF views ON "Episode" FOR EACH ROW WHEN (NEW.views>OLD.views) EXECUTE FUNCTION record_episode_view();
ALTER TABLE "Room" ADD COLUMN "isPublic" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN "scheduledAt" TIMESTAMP(3), ADD COLUMN queue INTEGER[] DEFAULT ARRAY[]::INTEGER[];
CREATE TABLE "RoomVisit" (
 "roomId" TEXT NOT NULL REFERENCES "Room"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 "userId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY("roomId","userId")
);
CREATE INDEX "RoomVisit_userId_updatedAt_idx" ON "RoomVisit"("userId","updatedAt");
