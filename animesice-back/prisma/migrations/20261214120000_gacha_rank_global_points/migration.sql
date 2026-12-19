-- Pontos do gacha: contador Global Points + ajuste manual do rank.
-- Apenas adiciona as colunas (default 0). O snapshot do placar e o reset de
-- rankedValue são feitos pelo script único scripts/reset-gacha-rank.ts,
-- executado manualmente após este deploy — assim o reset não roda sozinho
-- no boot (migrate deploy) e é idempotente via marcador em SiteSetting.
ALTER TABLE "User" ADD COLUMN "global_points" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "rank_points_adjustment" INTEGER NOT NULL DEFAULT 0;
