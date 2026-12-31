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

export const MAL_LOAD_PAGE_SIZE = 300;
export const MAX_MAL_PAGES = 10;
export const MAX_RECONCILER_CANDIDATES_PER_ITEM = 50;

export interface ImportResult {
  source: 'mal' | 'anilist';
  destination: 'favorites' | 'community-list';
  listSlug?: string;
  total: number;
  imported: number;
  alreadyExisting: number;
  notFound: number;
  invalid: number;
  truncated?: boolean;
  items: {
    imported: ImportSummaryItem[];
    alreadyExisting: ImportSummaryItem[];
    notFound: ImportNotFoundItem[];
    invalid: InvalidImportEntry[];
  };
}

function normalizeImportTitle(input: string): string {
  return normalizeAliasTitle(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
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

    let parsed: {
      entries: ParsedImportEntry[];
      invalid: InvalidImportEntry[];
      truncated?: boolean;
    };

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
      parsed.truncated,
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
    let parsed: {
      entries: ParsedImportEntry[];
      invalid: InvalidImportEntry[];
      truncated?: boolean;
    };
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
    const json = await this.fetchBoundedJson(
      'https://graphql.anilist.co',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { userName: username } }),
      },
      'AniList',
    );
    return parseAnilistJson(json);
  }

  private async fetchBoundedJson(
    url: string,
    init: RequestInit | undefined,
    provider: string,
    maxBytes = 8 * 1024 * 1024,
    timeoutMs = 15_000,
  ): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        throw new BadRequestException(
          `Falha ao consultar lista pública ${provider} (${res.status}).`,
        );
      }
      const declared = Number(res.headers?.get?.('content-length') ?? 0);
      if (declared > maxBytes) {
        await res.body?.cancel().catch(() => undefined);
        throw new BadRequestException(
          `Resposta da lista pública ${provider} excedeu o limite permitido.`,
        );
      }
      if (!res.body) {
        const json: unknown = await res.json();
        if (Buffer.byteLength(JSON.stringify(json) ?? '', 'utf8') > maxBytes) {
          throw new BadRequestException(
            `Resposta da lista pública ${provider} excedeu o limite permitido.`,
          );
        }
        return json;
      }
      const reader = (res.body as ReadableStream<Uint8Array>).getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel().catch(() => undefined);
            throw new BadRequestException(
              `Resposta da lista pública ${provider} excedeu o limite permitido.`,
            );
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      return JSON.parse(
        Buffer.concat(chunks, total).toString('utf8'),
      ) as unknown;
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException(
        `Falha ao consultar lista pública ${provider} (timeout ou erro de rede).`,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchMalPublicList(username: string): Promise<{
    entries: ParsedImportEntry[];
    invalid: InvalidImportEntry[];
    truncated: boolean;
  }> {
    const clientId = process.env.MAL_CLIENT_ID?.trim();
    const allEntries: ParsedImportEntry[] = [];
    const allInvalid: InvalidImportEntry[] = [];
    let truncated = false;

    if (clientId) {
      let nextUrl: string | null =
        `https://api.myanimelist.net/v2/users/${encodeURIComponent(username)}/animelist?fields=list_status,num_episodes,media_type&limit=1000`;
      for (let page = 0; page < MAX_MAL_PAGES && nextUrl; page++) {
        const json = await this.fetchBoundedJson(
          nextUrl,
          { headers: { 'X-MAL-CLIENT-ID': clientId } },
          'MAL',
        );
        const parsed = parseMalPublicJson(json);
        allEntries.push(...parsed.entries);
        allInvalid.push(...parsed.invalid);

        const pagingNext =
          typeof json === 'object' &&
          json !== null &&
          'paging' in json &&
          typeof (json as { paging?: { next?: unknown } }).paging?.next ===
            'string'
            ? (json as { paging: { next: string } }).paging.next
            : null;
        if (pagingNext) {
          try {
            const parsedUrl = new URL(pagingNext);
            nextUrl =
              parsedUrl.protocol === 'https:' &&
              parsedUrl.hostname === 'api.myanimelist.net'
                ? pagingNext
                : null;
          } catch {
            nextUrl = null;
          }
        } else {
          nextUrl = null;
        }
        if (nextUrl && page === MAX_MAL_PAGES - 1) {
          truncated = true;
        }
      }
      return { entries: allEntries, invalid: allInvalid, truncated };
    }

    for (let page = 0; page < MAX_MAL_PAGES; page++) {
      const offset = page * MAL_LOAD_PAGE_SIZE;
      const url = `https://myanimelist.net/animelist/${encodeURIComponent(username)}/load.json?status=7&offset=${offset}`;
      const json = await this.fetchBoundedJson(url, undefined, 'MAL');
      const rawCount = Array.isArray(json) ? json.length : 0;
      const parsed = parseMalPublicJson(json);
      allEntries.push(...parsed.entries);
      allInvalid.push(...parsed.invalid);

      if (rawCount < MAL_LOAD_PAGE_SIZE) {
        break;
      }
      if (page === MAX_MAL_PAGES - 1) {
        truncated = true;
      }
    }

    return { entries: allEntries, invalid: allInvalid, truncated };
  }

  private async executeImport(
    userId: string,
    source: 'mal' | 'anilist',
    destination: 'favorites' | 'community-list',
    listSlug: string | undefined,
    entries: ParsedImportEntry[],
    invalid: InvalidImportEntry[],
    truncated?: boolean,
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
    const duplicateMatchedItems: ImportSummaryItem[] = [];
    const notFoundItems: ImportNotFoundItem[] = [];

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (!entry) continue;
      const match = matchedByIndex.get(i);
      if (!match) {
        notFoundItems.push({
          title: entry.title,
          externalId: entry.externalId,
        });
        continue;
      }
      const item: ImportSummaryItem = {
        animeId: match.id,
        slug: match.slug,
        title: match.title,
        externalId: entry.externalId,
      };
      if (seenAnimeIds.has(match.id)) {
        duplicateMatchedItems.push(item);
        continue;
      }
      seenAnimeIds.add(match.id);
      matchedItems.push(item);
    }

    const importedItems: ImportSummaryItem[] = [];
    const alreadyExistingItems: ImportSummaryItem[] = [
      ...duplicateMatchedItems,
    ];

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
          const created = await this.prisma.favorite.createMany({
            data: toCreate.map((item) => ({
              userId,
              animeId: item.animeId,
            })),
            skipDuplicates: true,
          });
          if (created.count === toCreate.length) {
            importedItems.push(...toCreate);
          } else if (created.count === 0) {
            alreadyExistingItems.push(...toCreate);
          } else {
            // Sob corrida concorrente com skipDuplicates o banco só devolve o
            // total inserido; preserva o total exato em vez de consultar e
            // descartar uma lista parcial.
            const insertedCount = Math.min(created.count, toCreate.length);
            importedItems.push(...toCreate.slice(0, insertedCount));
            alreadyExistingItems.push(...toCreate.slice(insertedCount));
          }
        }
      } else {
        await this.prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "CommunityList" WHERE id = ${targetListId!} FOR UPDATE`;
          const existing = await tx.communityListItem.findMany({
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
            const last = await tx.communityListItem.findFirst({
              where: { listId: targetListId! },
              orderBy: { order: 'desc' },
              select: { order: true },
            });
            const startOrder = (last?.order ?? -1) + 1;
            const created = await tx.communityListItem.createMany({
              data: toCreate.map((item, idx) => ({
                listId: targetListId!,
                animeId: item.animeId,
                addedById: userId,
                order: startOrder + idx,
              })),
              skipDuplicates: true,
            });
            const insertedCount = Math.min(created.count, toCreate.length);
            importedItems.push(...toCreate.slice(0, insertedCount));
            if (insertedCount < toCreate.length) {
              alreadyExistingItems.push(...toCreate.slice(insertedCount));
            }
          }
        });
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
      ...(truncated ? { truncated: true } : {}),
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
      if (!entry) continue;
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
      const catalogCandidates: CatalogCandidate[] =
        await this.prisma.anime.findMany({
          where: { published: true },
          select: exactSelect,
          take: 2000,
        });

      const candidateById = new Map<string, CatalogCandidate>();
      const candidateTokens = new Map<string, Set<string>>();
      for (const c of catalogCandidates) {
        candidateById.set(c.id, c);
        const tokens = new Set(
          [c.title, c.japaneseTitle ?? '', ...c.alternativeTitles]
            .flatMap((t) => normalizeAliasTitle(t).split(/\s+/))
            .filter((tok) => tok.length >= 2),
        );
        candidateTokens.set(c.id, tokens);
      }

      const items: ReconcilerItemInput[] = unresolved.map(
        ({ index, entry }) => {
          const entryTokens = [entry.title, ...entry.aliases]
            .flatMap((t) => normalizeAliasTitle(t).split(/\s+/))
            .filter((tok) => tok.length >= 2);
          const ranked = catalogCandidates
            .map((c) => {
              const tokens = candidateTokens.get(c.id);
              let score = 0;
              if (tokens) {
                for (const tok of entryTokens) {
                  if (tokens.has(tok)) score++;
                }
              }
              return { c, score };
            })
            .filter((r) => r.score > 0 || catalogCandidates.length <= 10)
            .sort((a, b) => b.score - a.score)
            .slice(0, MAX_RECONCILER_CANDIDATES_PER_ITEM)
            .map(({ c }) => ({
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
            }));

          return {
            animeId: String(index),
            title: entry.title,
            aliases: entry.aliases,
            year: entry.year,
            format: entry.format,
            episodeCount: entry.episodeCount,
            candidates: ranked,
          };
        },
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
      } catch {
        // Fallback para correspondência normalizada por título se o binário falhar.
      }
    }

    const stillUnresolved = unresolved.filter(
      ({ index }) => !matched.has(index),
    );
    if (stillUnresolved.length === 0) return matched;

    const titleRows: CatalogCandidate[] = await this.prisma.anime.findMany({
      where: { published: true },
      select: exactSelect,
      orderBy: { id: 'asc' },
    });

    const byNormTitle = new Map<string, CatalogCandidate>();
    for (const row of titleRows) {
      const variants = [
        row.title,
        ...(row.japaneseTitle ? [row.japaneseTitle] : []),
        ...row.alternativeTitles,
      ];
      for (const variant of variants) {
        const norm = normalizeImportTitle(variant);
        if (norm && !byNormTitle.has(norm)) {
          byNormTitle.set(norm, row);
        }
      }
    }
    for (const { index, entry } of stillUnresolved) {
      const candidates = [entry.title, ...entry.aliases];
      for (const candidate of candidates) {
        const hit = byNormTitle.get(normalizeImportTitle(candidate));
        if (hit) {
          matched.set(index, hit);
          break;
        }
      }
    }

    return matched;
  }
}
