export interface ParsedImportEntry {
  source: 'mal' | 'anilist';
  externalId: string | null;
  malId: number | null;
  anilistId: number | null;
  title: string;
  aliases: string[];
  year: number | null;
  format: string | null;
  episodeCount: number | null;
  rawStatus: string | null;
}

export interface InvalidImportEntry {
  reason: string;
  rawTitle?: string;
  externalId?: string | null;
}

export interface ParseImportResult {
  entries: ParsedImportEntry[];
  invalid: InvalidImportEntry[];
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

function extractXmlTag(block: string, tag: string): string | null {
  const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i');
  const match = re.exec(block);
  if (!match || match[1] === undefined) return null;
  const decoded = decodeXmlEntities(match[1]);
  return decoded.length > 0 ? decoded : null;
}

function toPositiveInt(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

export function parseMalXml(xml: string): ParseImportResult {
  const entries: ParsedImportEntry[] = [];
  const invalid: InvalidImportEntry[] = [];

  if (!xml || typeof xml !== 'string' || !xml.includes('<anime>')) {
    return {
      entries,
      invalid: [{ reason: 'XML MAL inválido ou sem entradas <anime>.' }],
    };
  }

  const blockRe = /<anime>([\s\S]*?)<\/anime>/gi;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(xml)) !== null) {
    const block = match[1] ?? '';
    const malIdRaw = extractXmlTag(block, 'series_animedb_id');
    const title = extractXmlTag(block, 'series_title');
    const episodesRaw = extractXmlTag(block, 'series_episodes');
    const format = extractXmlTag(block, 'series_type');
    const rawStatus = extractXmlTag(block, 'my_status');

    const malId = toPositiveInt(malIdRaw);
    if (!title || (malIdRaw !== null && malId === null)) {
      invalid.push({
        reason: 'Entrada MAL sem título ou ID numérico válido.',
        rawTitle: title ?? undefined,
        externalId: malIdRaw,
      });
      continue;
    }

    entries.push({
      source: 'mal',
      externalId: malId ? String(malId) : null,
      malId,
      anilistId: null,
      title,
      aliases: [],
      year: null,
      format: format ? format.toUpperCase() : null,
      episodeCount: toPositiveInt(episodesRaw),
      rawStatus,
    });
  }

  return { entries, invalid };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractAnilistRawEntries(payload: unknown): unknown[] | null {
  if (Array.isArray(payload)) return payload as unknown[];
  if (!isRecord(payload)) return null;

  const data = isRecord(payload.data) ? payload.data : payload;
  const collection = isRecord(data.MediaListCollection)
    ? data.MediaListCollection
    : data;

  if (Array.isArray(collection.lists)) {
    const out: unknown[] = [];
    for (const list of collection.lists) {
      if (isRecord(list) && Array.isArray(list.entries)) {
        out.push(...(list.entries as unknown[]));
      }
    }
    return out;
  }

  if (Array.isArray(collection.entries)) {
    return collection.entries as unknown[];
  }

  return null;
}

export function parseAnilistJson(payload: unknown): ParseImportResult {
  const entries: ParsedImportEntry[] = [];
  const invalid: InvalidImportEntry[] = [];

  const rawEntries = extractAnilistRawEntries(payload);
  if (!rawEntries) {
    return {
      entries,
      invalid: [{ reason: 'JSON AniList inválido ou sem lista de entradas.' }],
    };
  }

  for (const item of rawEntries) {
    if (!isRecord(item)) {
      invalid.push({ reason: 'Entrada AniList não é um objeto.' });
      continue;
    }
    const media = isRecord(item.media) ? item.media : item;
    const anilistId = toPositiveInt(media.id ?? item.mediaId);
    const malId = toPositiveInt(media.idMal);

    const titleObj = isRecord(media.title) ? media.title : null;
    const romaji =
      titleObj && typeof titleObj.romaji === 'string'
        ? titleObj.romaji.trim()
        : '';
    const english =
      titleObj && typeof titleObj.english === 'string'
        ? titleObj.english.trim()
        : '';
    const native =
      titleObj && typeof titleObj.native === 'string'
        ? titleObj.native.trim()
        : '';
    const flatTitle = typeof media.title === 'string' ? media.title.trim() : '';

    const title = romaji || english || flatTitle || native;
    if (!title || (!anilistId && !malId)) {
      invalid.push({
        reason: 'Entrada AniList sem título ou ID externo válido.',
        rawTitle: title || undefined,
        externalId: anilistId ? String(anilistId) : null,
      });
      continue;
    }

    const aliases = [romaji, english, native, flatTitle].filter(
      (t, idx, arr) => t.length > 0 && t !== title && arr.indexOf(t) === idx,
    );

    entries.push({
      source: 'anilist',
      externalId: anilistId ? String(anilistId) : null,
      malId,
      anilistId,
      title,
      aliases,
      year: toPositiveInt(media.seasonYear),
      format:
        typeof media.format === 'string' ? media.format.toUpperCase() : null,
      episodeCount: toPositiveInt(media.episodes),
      rawStatus: typeof item.status === 'string' ? item.status : null,
    });
  }

  return { entries, invalid };
}

export function parseMalPublicJson(payload: unknown): ParseImportResult {
  const entries: ParsedImportEntry[] = [];
  const invalid: InvalidImportEntry[] = [];
  const list = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.data)
      ? payload.data
      : null;

  if (!list) {
    return {
      entries,
      invalid: [{ reason: 'Resposta pública da lista MAL inválida.' }],
    };
  }

  for (const raw of list) {
    if (!isRecord(raw)) {
      invalid.push({ reason: 'Entrada MAL inválida.' });
      continue;
    }
    const node = isRecord(raw.node) ? raw.node : raw;
    const malId = toPositiveInt(node.id ?? node.anime_id);
    const titleRaw = node.title ?? node.anime_title;
    const title =
      typeof titleRaw === 'string'
        ? titleRaw.trim()
        : typeof titleRaw === 'number'
          ? String(titleRaw)
          : '';

    if (!title || !malId) {
      invalid.push({
        reason: 'Entrada MAL sem anime_id ou título válido.',
        rawTitle: title || undefined,
        externalId: malId ? String(malId) : null,
      });
      continue;
    }

    const rawFormat = node.media_type ?? node.anime_media_type_string;
    const rawListStatus = isRecord(raw.list_status)
      ? raw.list_status.status
      : raw.list_status;
    const rawStatus =
      typeof rawListStatus === 'string'
        ? rawListStatus
        : typeof raw.status === 'number' || typeof raw.status === 'string'
          ? String(raw.status)
          : null;

    entries.push({
      source: 'mal',
      externalId: String(malId),
      malId,
      anilistId: null,
      title,
      aliases: [],
      year: null,
      format:
        typeof rawFormat === 'string' && rawFormat.trim().length > 0
          ? rawFormat.trim().toUpperCase()
          : null,
      episodeCount: toPositiveInt(node.num_episodes ?? node.anime_num_episodes),
      rawStatus,
    });
  }

  return { entries, invalid };
}
