CREATE TABLE "SeasonalEventVote" (
    "id" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "optionKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SeasonalEventVote_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SeasonalEventVote_eventKey_category_userId_key" ON "SeasonalEventVote"("eventKey", "category", "userId");
CREATE INDEX "SeasonalEventVote_eventKey_category_optionKey_idx" ON "SeasonalEventVote"("eventKey", "category", "optionKey");
ALTER TABLE "SeasonalEventVote" ADD CONSTRAINT "SeasonalEventVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SeasonalCosmeticUnlock" (
    "id" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "cosmeticKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SeasonalCosmeticUnlock_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SeasonalCosmeticUnlock_eventKey_cosmeticKey_userId_key" ON "SeasonalCosmeticUnlock"("eventKey", "cosmeticKey", "userId");
ALTER TABLE "SeasonalCosmeticUnlock" ADD CONSTRAINT "SeasonalCosmeticUnlock_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AnimeClub" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "animeSlug" TEXT NOT NULL,
    "nextEpisodeNumber" INTEGER NOT NULL DEFAULT 1,
    "nextMeetingAt" TIMESTAMPTZ(6) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnimeClub_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AnimeClub_slug_key" ON "AnimeClub"("slug");
CREATE UNIQUE INDEX "AnimeClub_listId_key" ON "AnimeClub"("listId");
CREATE INDEX "AnimeClub_active_nextMeetingAt_idx" ON "AnimeClub"("active", "nextMeetingAt");
ALTER TABLE "AnimeClub" ADD CONSTRAINT "AnimeClub_listId_fkey" FOREIGN KEY ("listId") REFERENCES "CommunityList"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnimeClub" ADD CONSTRAINT "AnimeClub_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AnimeClubSession" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "episodeNumber" INTEGER NOT NULL,
    "scheduledAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnimeClubSession_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AnimeClubSession_roomId_key" ON "AnimeClubSession"("roomId");
CREATE UNIQUE INDEX "AnimeClubSession_clubId_episodeNumber_key" ON "AnimeClubSession"("clubId", "episodeNumber");
CREATE INDEX "AnimeClubSession_clubId_scheduledAt_idx" ON "AnimeClubSession"("clubId", "scheduledAt");
ALTER TABLE "AnimeClubSession" ADD CONSTRAINT "AnimeClubSession_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "AnimeClub"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnimeClubSession" ADD CONSTRAINT "AnimeClubSession_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AnimeClubDiscussionMessage" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "episodeNumber" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "content" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnimeClubDiscussionMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AnimeClubDiscussionMessage_clubId_episodeNumber_createdAt_idx" ON "AnimeClubDiscussionMessage"("clubId", "episodeNumber", "createdAt");
ALTER TABLE "AnimeClubDiscussionMessage" ADD CONSTRAINT "AnimeClubDiscussionMessage_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "AnimeClub"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnimeClubDiscussionMessage" ADD CONSTRAINT "AnimeClubDiscussionMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "GachaConfig" ("key", "value", "label", "group", "updatedAt")
VALUES ('event-theme', '{"campaign":{"enabled":true,"title":"Guerra Sangrenta","description":"Entre no universo de Bleach.","ctaLabel":"VER AGORA","href":"/buscar?q=bleach","animeSlug":"bleach"},"seasons":{"verao":{"title":"Verão","theme":"torii-night","featuredListSlugs":[],"categories":[{"key":"genero","label":"Qual gênero combina com o verão?","options":[{"key":"aventura","label":"Aventura"},{"key":"comedia","label":"Comédia"},{"key":"esportes","label":"Esportes"},{"key":"fantasia","label":"Fantasia"}]}],"rewardCosmeticKeys":["DESTAQUE_CARTA"]},"outono":{"title":"Outono","theme":"torii-night","featuredListSlugs":[],"categories":[{"key":"genero","label":"Qual clima combina com o outono?","options":[{"key":"drama","label":"Drama"},{"key":"misterio","label":"Mistério"},{"key":"sobrenatural","label":"Sobrenatural"},{"key":"suspense","label":"Suspense"}]}],"rewardCosmeticKeys":["FRAME_AURORA"]},"inverno":{"title":"Inverno","theme":"torii-night","featuredListSlugs":[],"categories":[{"key":"genero","label":"O que assistir no frio?","options":[{"key":"drama","label":"Drama"},{"key":"fantasia","label":"Fantasia"},{"key":"romance","label":"Romance"},{"key":"slice-of-life","label":"Slice of life"}]}],"rewardCosmeticKeys":["BACK_ICE"]},"primavera":{"title":"Primavera","theme":"torii-night","featuredListSlugs":[],"categories":[{"key":"genero","label":"Qual energia combina com a primavera?","options":[{"key":"aventura","label":"Aventura"},{"key":"comedia","label":"Comédia"},{"key":"fantasia","label":"Fantasia"},{"key":"romance","label":"Romance"}]}],"rewardCosmeticKeys":["DESTAQUE_CARTA"]}}}'::jsonb, 'Eventos sazonais', 'eventos', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
