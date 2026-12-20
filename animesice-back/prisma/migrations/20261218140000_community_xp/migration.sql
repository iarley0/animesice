CREATE TABLE "CommunityXpRule" (
  action TEXT PRIMARY KEY, label TEXT NOT NULL, points INTEGER NOT NULL, cap INTEGER NOT NULL
);
INSERT INTO "CommunityXpRule" VALUES
 ('Rating','Avaliar um anime',5,10),
 ('UserAnimeList','Marcar um anime como concluído',20,3),
 ('Comment','Comentar com pelo menos 40 caracteres',4,5),
 ('CommunityList','Publicar uma lista',10,2),
 ('AnimeRequestVote','Votar em um pedido de outra pessoa',2,5);
CREATE TABLE "CommunityXpEvent" (
 "userId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 action TEXT NOT NULL, source TEXT NOT NULL, points INTEGER NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("userId",action,source)
);
CREATE INDEX "CommunityXpEvent_createdAt_idx" ON "CommunityXpEvent"("createdAt");
CREATE INDEX "CommunityXpEvent_userId_action_createdAt_idx" ON "CommunityXpEvent"("userId",action,"createdAt");

-- Award only committed writes. A user/action lock serializes the daily quota across replicas.
CREATE FUNCTION community_xp() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  uid TEXT;
  origin TEXT;
  rule "CommunityXpRule";
  stamp TIMESTAMP := now() AT TIME ZONE 'UTC';
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'Rating' THEN uid := NEW."userId"; origin := NEW."animeId";
    WHEN 'UserAnimeList' THEN
      IF NEW.status <> 'COMPLETED' THEN RETURN NEW; END IF;
      uid := NEW."userId"; origin := NEW."animeId";
    WHEN 'Comment' THEN
      IF NEW.status <> 'VISIBLE' OR length(trim(NEW.content)) < 40 THEN RETURN NEW; END IF;
      uid := NEW."userId"; origin := md5(regexp_replace(lower(NEW.content),'[[:space:]]','','g'));
    WHEN 'CommunityList' THEN
      IF NOT NEW."isPublic" THEN RETURN NEW; END IF;
      uid := NEW."ownerId"; origin := lower(trim(NEW.title));
    WHEN 'AnimeRequestVote' THEN
      IF EXISTS (SELECT 1 FROM "AnimeRequest" WHERE id=NEW."requestId" AND "userId"=NEW."userId") THEN RETURN NEW; END IF;
      uid := NEW."userId"; origin := NEW."requestId";
  END CASE;
  SELECT * INTO STRICT rule FROM "CommunityXpRule" WHERE action=TG_TABLE_NAME;
  PERFORM pg_advisory_xact_lock(hashtext(uid),hashtext(TG_TABLE_NAME));
  IF (SELECT count(*) FROM "CommunityXpEvent" WHERE "userId"=uid AND action=TG_TABLE_NAME AND "createdAt">=date_trunc('day',stamp)) < rule.cap THEN
    INSERT INTO "CommunityXpEvent" VALUES (uid,TG_TABLE_NAME,origin,rule.points,stamp) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER xp AFTER INSERT ON "Rating" FOR EACH ROW EXECUTE FUNCTION community_xp();
CREATE TRIGGER xp AFTER INSERT OR UPDATE OF status ON "UserAnimeList" FOR EACH ROW EXECUTE FUNCTION community_xp();
CREATE TRIGGER xp AFTER INSERT ON "Comment" FOR EACH ROW EXECUTE FUNCTION community_xp();
CREATE TRIGGER xp AFTER INSERT OR UPDATE OF "isPublic" ON "CommunityList" FOR EACH ROW EXECUTE FUNCTION community_xp();
CREATE TRIGGER xp AFTER INSERT ON "AnimeRequestVote" FOR EACH ROW EXECUTE FUNCTION community_xp();
