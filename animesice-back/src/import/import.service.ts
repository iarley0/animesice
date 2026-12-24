import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ExternalMetadataProvider } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { normalizeAliasTitle } from '@/common/anime-title';
import {
  AnimeReconcilerClient,
  RECONCILER_PROTOCOL_VERSION,
  ReconcilerItemInput,
} from '@/watchtower/anime-reconciler.client';
import { ImportRequestDto } from './import.dto';
import {
  InvalidImportEntry,
  ParsedImportEntry,
  parseAnilistJson,
  parseMalPublicJson,
  parseMalXml,
} from './import.parsers';

export interface ImportSummaryItem {
  animeId: string;
  slug: string;
  title: string;
  externalId: string | null;
}

export interface ImportNotFoundItem {
  title: string;
  externalId: string | null;
}

export interface ImportResult {
  source: 'mal' | 'anilist';
  destination: 'favorites' | 'community-list';
  listSlug?: string;
  total: number;
  imported: number;
  alreadyExisting: number;
  notFound: number;
  invalid: number;
  items: {
    imported: ImportSummaryItem[];
    alreadyExisting: ImportSummaryItem[];
    notFound: ImportNotFoundItem[];
    invalid: InvalidImportEntry[];
  };
}

interface CatalogCandidate {
  id: string;
  slug: string;
  title: string;
  malId: number | null;
  anilistId: number | null;
  year: number | null;
  format: string | null;
  episodeCount: number | null;
  studios: string[];
  alternativeTitles: string[];
  japaneseTitle: string | null;
  externalIds: Array<{
    provider: ExternalMetadataProvider;
    externalId: string;
  }>;
}

@Injectable()
export class ImportService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly reconciler?: AnimeReconcilerClient,
  ) {}

  private isReconcilerEnabled(): boolean {
    if (!this.reconciler) return false;
    return (
      process.env.WT_RECONCILER_ENABLED === 'true' ||
      process.env.WT_RECONCILE_ENABLED === 'true'
    );
  }

  async importFromRequest(
    userId: string,
    dto: ImportRequestDto,
  ): Promise<ImportResult> {
    if (dto.destination === 'community-list' && !dto.listSlug) {
      throw new BadRequestException(
        'Informe listSlug quando destination for community-list.',
      );
    }

    let parsed: { entries: ParsedImportEntry[]; invalid: InvalidImportEntry[] };

    if (dto.source === 'mal') {
      if (dto.xml) {
        parsed = parseMalXml(dto.xml);
      } else if (dto.username) {
        parsed = await this.fetchMalPublicList(dto.username);
      } else {
        throw new BadRequestException(
          'Informe xml ou username para importar do MyAnimeList.',
        );
      }
    } else {
      if (dto.payload) {
        parsed = parseAnilistJson(dto.payload);
      } else if (dto.username) {
        parsed = await this.fetchAnilistPublicList(dto.username);
      } else {
        throw new BadRequestException(
          'Informe payload ou username para importar do AniList.',
        );
      }
    }

    return this.executeImport(
      userId,
      dto.source,
      dto.destination,
      dto.listSlug,
      parsed.entries,
      parsed.invalid,
    );
  }

  async importFromFile(
    userId: string,
    source: 'mal' | 'anilist',
    destination: 'favorites' | 'community-list',
    listSlug: string | undefined,
    fileBuffer: Buffer,
  ): Promise<ImportResult> {
    if (destination === 'community-list' && !listSlug) {
      throw new BadRequestException(
        'Informe listSlug quando destination for community-list.',
      );
    }

    const content = fileBuffer.toString('utf8');
    let parsed: { entries: ParsedImportEntry[]; invalid: InvalidImportEntry[] };
    if (source === 'mal') {
      parsed = parseMalXml(content);
    } else {
      try {
        const json: unknown = JSON.parse(content);
        parsed = parseAnilistJson(json);
      } catch {
        throw new BadRequestException('Arquivo JSON do AniList inválido.');
      }
    }

    return this.executeImport(
      userId,
      source,
      destination,
      listSlug,
      parsed.entries,
      parsed.invalid,
    );
  }

  private async fetchAnilistPublicList(
    username: string,
  ): Promise<{ entries: ParsedImportEntry[]; invalid: InvalidImportEntry[] }> {
    const query = `
      query ($userName: String) {
        MediaListCollection(userName: $userName, type: ANIME) {
          lists {
            entries {
              status
              media {
                id
                idMal
                format
                seasonYear
                episodes
                title { romaji english native }
              }
            }
          }
        }
      }
    `;
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { userName: username } }),
    });
    if (!res.ok) {
      throw new BadRequestException(
        `Falha ao consultar lista pública AniList (${res.status}).`,
      );
    }
    const json: unknown = await res.json();
    return parseAnilistJson(json);
  }

  private async fetchMalPublicList(
    username: string,
  ): Promise<{ entries: ParsedImportEntry[]; invalid: InvalidImportEntry[] }> {
    const clientId = process.env.MAL_CLIENT_ID?.trim();
    const url = clientId
      ? `https://api.myanimelist.net/v2/users/${encodeURIComponent(username)}/animelist?fields=list_status,num_episodes,media_type&limit=1000`
      : `https://myanimelist.net/animelist/${encodeURIComponent(username)}/load.json?status=7&offset=0`;

    const res = await fetch(url, {
      headers: clientId ? { 'X-MAL-CLIENT-ID': clientId } : undefined,
    });
    if (!res.ok) {
      throw new BadRequestException(
        `Falha ao consultar lista pública MAL (${res.status}).`,
      );
    }
    const json: unknown = await res.json();
    return parseMalPublicJson(json);
  }

  private async executeImport(
    userId: string,
    source: 'mal' | 'anilist',
    destination: 'favorites' | 'community-list',
    listSlug: string | undefined,
    entries: ParsedImportEntry[],
    invalid: InvalidImportEntry[],
  ): Promise<ImportResult> {
    let targetListId: string | null = null;
    if (destination === 'community-list') {
      const list = await this.prisma.communityList.findUnique({
        where: { slug: listSlug! },
        include: { collaborators: { select: { userId: true } } },
      });
      if (!list) throw new NotFoundException('Lista não encontrada.');
      const canEdit =
        list.ownerId === userId ||
        (list.isCollaborative &&
          list.collaborators.some((c) => c.userId === userId));
      if (!canEdit) {
        throw new ForbiddenException(
          'Sem permissão para importar para esta lista.',
        );
      }
      targetListId = list.id;
    }

    const matchedByIndex = await this.reconcileEntries(entries);
    const matchedItems: ImportSummaryItem[] = [];
    const seenAnimeIds = new Set<string>();
    const notFoundItems: ImportNotFoundItem[] = [];

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const match = matchedByIndex.get(i);
      if (!match) {
        notFoundItems.push({
          title: entry.title,
          externalId: entry.externalId,
        });
        continue;
      }
      if (seenAnimeIds.has(match.id)) continue;
      seenAnimeIds.add(match.id);
      matchedItems.push({
        animeId: match.id,
        slug: match.slug,
        title: match.title,
        externalId: entry.externalId,
      });
    }

    const importedItems: ImportSummaryItem[] = [];
    const alreadyExistingItems: ImportSummaryItem[] = [];

    if (matchedItems.length > 0) {
      const animeIds = matchedItems.map((m) => m.animeId);
      if (destination === 'favorites') {
        const existing = await this.prisma.favorite.findMany({
          where: { userId, animeId: { in: animeIds } },
          select: { animeId: true },
        });
        const existingSet = new Set(existing.map((e) => e.animeId));
        const toCreate: ImportSummaryItem[] = [];
        for (const item of matchedItems) {
          if (existingSet.has(item.animeId)) {
            alreadyExistingItems.push(item);
          } else {
            toCreate.push(item);
          }
        }
        if (toCreate.length > 0) {
          await this.prisma.favorite.createMany({
            data: toCreate.map((item) => ({
              userId,
              animeId: item.animeId,
            })),
            skipDuplicates: true,
          });
          importedItems.push(...toCreate);
        }
      } else {
        const existing = await this.prisma.communityListItem.findMany({
          where: { listId: targetListId!, animeId: { in: animeIds } },
          select: { animeId: true },
        });
        const existingSet = new Set(existing.map((e) => e.animeId));
        const toCreate: ImportSummaryItem[] = [];
        for (const item of matchedItems) {
          if (existingSet.has(item.animeId)) {
            alreadyExistingItems.push(item);
          } else {
            toCreate.push(item);
          }
        }
        if (toCreate.length > 0) {
          const last = await this.prisma.communityListItem.findFirst({
            where: { listId: targetListId! },
            orderBy: { order: 'desc' },
            select: { order: true },
          });
          const startOrder = (last?.order ?? -1) + 1;
          await this.prisma.communityListItem.createMany({
            data: toCreate.map((item, idx) => ({
              listId: targetListId!,
              animeId: item.animeId,
              addedById: userId,
              order: startOrder + idx,
            })),
            skipDuplicates: true,
          });
          importedItems.push(...toCreate);
        }
      }
    }

    return {
      source,
      destination,
      ...(listSlug ? { listSlug } : {}),
      total: entries.length + invalid.length,
      imported: importedItems.length,
      alreadyExisting: alreadyExistingItems.length,
      notFound: notFoundItems.length,
      invalid: invalid.length,
      items: {
        imported: importedItems,
        alreadyExisting: alreadyExistingItems,
        notFound: notFoundItems,
        invalid,
      },
    };
  }

  private async reconcileEntries(
    entries: ParsedImportEntry[],
  ): Promise<Map<number, CatalogCandidate>> {
    const matched = new Map<number, CatalogCandidate>();
    if (entries.length === 0) return matched;

    const malIds = entries
      .map((e) => e.malId)
      .filter((id): id is number => id !== null);
    const anilistIds = entries
      .map((e) => e.anilistId)
      .filter((id): id is number => id !== null);

    const exactSelect = {
      id: true,
      slug: true,
      title: true,
      malId: true,
      anilistId: true,
      year: true,
      format: true,
      episodeCount: true,
      studios: true,
      alternativeTitles: true,
      japaneseTitle: true,
      externalIds: { select: { provider: true, externalId: true } },
    } as const;

    const exactRows: CatalogCandidate[] =
      malIds.length > 0 || anilistIds.length > 0
        ? await this.prisma.anime.findMany({
            where: {
              published: true,
              OR: [
                ...(malIds.length > 0 ? [{ malId: { in: malIds } }] : []),
                ...(anilistIds.length > 0
                  ? [{ anilistId: { in: anilistIds } }]
                  : []),
                ...(malIds.length > 0
                  ? [
                      {
                        externalIds: {
                          some: {
                            provider: ExternalMetadataProvider.MAL,
                            externalId: { in: malIds.map(String) },
                          },
                        },
                      },
                    ]
                  : []),
                ...(anilistIds.length > 0
                  ? [
                      {
                        externalIds: {
                          some: {
                            provider: ExternalMetadataProvider.ANILIST,
                            externalId: { in: anilistIds.map(String) },
                          },
                        },
                      },
                    ]
                  : []),
              ],
            },
            select: exactSelect,
          })
        : [];

    const byMalId = new Map<number, CatalogCandidate>();
    const byAnilistId = new Map<number, CatalogCandidate>();
    for (const row of exactRows) {
      if (row.malId) byMalId.set(row.malId, row);
      if (row.anilistId) byAnilistId.set(row.anilistId, row);
      for (const ext of row.externalIds) {
        const parsedId = Number.parseInt(ext.externalId, 10);
        if (!Number.isSafeInteger(parsedId) || parsedId <= 0) continue;
        if (ext.provider === ExternalMetadataProvider.MAL) {
          byMalId.set(parsedId, row);
        } else if (ext.provider === ExternalMetadataProvider.ANILIST) {
          byAnilistId.set(parsedId, row);
        }
      }
    }

    const unresolved: Array<{ index: number; entry: ParsedImportEntry }> = [];
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const hit =
        (entry.anilistId ? byAnilistId.get(entry.anilistId) : undefined) ??
        (entry.malId ? byMalId.get(entry.malId) : undefined);
      if (hit) {
        matched.set(i, hit);
      } else {
        unresolved.push({ index: i, entry });
      }
    }

    if (unresolved.length === 0) return matched;

    if (this.isReconcilerEnabled()) {
      const catalogCandidates = (await this.prisma.anime.findMany({
        where: { published: true },
        select: exactSelect,
        take: 2000,
      })) as CatalogCandidate[];

      const candidateById = new Map<string, CatalogCandidate>();
      for (const c of catalogCandidates) candidateById.set(c.id, c);

      const items: ReconcilerItemInput[] = unresolved.map(
        ({ index, entry }) => ({
          animeId: String(index),
          title: entry.title,
          aliases: entry.aliases,
          year: entry.year,
          format: entry.format,
          episodeCount: entry.episodeCount,
          candidates: catalogCandidates.map((c) => ({
            provider: entry.source === 'mal' ? 'MAL' : 'ANILIST',
            externalId: c.id,
            title: c.title,
            aliases: [
              ...(c.japaneseTitle ? [c.japaneseTitle] : []),
              ...c.alternativeTitles,
            ],
            year: c.year,
            studios: c.studios,
            format: c.format,
            episodeCount: c.episodeCount,
          })),
        }),
      );

      try {
        const response = await this.reconciler!.reconcileBatch({
          protocolVersion: RECONCILER_PROTOCOL_VERSION,
          items,
        });
        for (const result of response.results) {
          if (result.decision !== 'AUTO_MATCH' || !result.matched) continue;
          const idx = Number.parseInt(result.animeId, 10);
          const hit = candidateById.get(result.matched.externalId);
          if (Number.isInteger(idx) && hit) {
            matched.set(idx, hit);
          }
        }
        return matched;
      } catch {
        // Fallback para correspondência normalizada por título se o binário falhar.
      }
    }

    const titles = unresolved.map(({ entry }) => entry.title);
    const titleRows = (await this.prisma.anime.findMany({
      where: {
        published: true,
        OR: titles.map((t) => ({
          title: { equals: t, mode: 'insensitive' as const },
        })),
      },
      select: exactSelect,
    })) as CatalogCandidate[];

    const byNormTitle = new Map<string, CatalogCandidate>();
    for (const row of titleRows) {
      byNormTitle.set(normalizeAliasTitle(row.title), row);
    }
    for (const { index, entry } of unresolved) {
      const hit = byNormTitle.get(normalizeAliasTitle(entry.title));
      if (hit) matched.set(index, hit);
    }

    return matched;
  }
}
