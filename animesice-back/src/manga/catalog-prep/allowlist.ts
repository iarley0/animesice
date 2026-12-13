import { readFile } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

// Allowlist fail-closed do prep: sem entrada habilitada, nada é construído.
// O arquivo versionado (scripts/manga-prep/allowlist.json) nasce como array
// VAZIO de propósito — zero obras habilitadas. Uma entrada de exemplo
// desabilitada foi rejeitada: habilitar por engano um placeholder com
// licença fictícia é pior que nenhum exemplo; o schema fica nos testes e
// neste loader, e a documentação mostra o formato. Qualquer campo obrigatório
// vazio/inválido invalida o arquivo inteiro (nada roda com allowlist parcial).

export type LegalBasis = 'PD' | 'written-authorization' | `CC-${string}`;

export interface AllowlistEntry {
  id: string;
  adapter: string;
  sourceWorkUrl: string;
  license: string;
  licenseUrl: string;
  legalBasis: LegalBasis;
  credits: string;
  language: string;
  enabled: boolean;
  // Slug de catálogo quando difere do `id`: permite uma entrada por par
  // obra+idioma (ids distintos, como o loader exige) publicando no mesmo
  // slug de obra. Ausente = o próprio `id`.
  mangaSlug?: string;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LANG_RE = /^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/;
const LEGAL_BASIS_RE =
  /^(PD|written-authorization|CC-[A-Za-z0-9][A-Za-z0-9.-]*)$/;

const REQUIRED_FIELDS = [
  'id',
  'adapter',
  'sourceWorkUrl',
  'license',
  'licenseUrl',
  'legalBasis',
  'credits',
  'language',
] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function assertValidAllowlistEntry(
  raw: unknown,
  idHint?: string,
): AllowlistEntry {
  const label = idHint ?? 'entrada da allowlist';
  if (!isPlainObject(raw)) {
    throw new Error(`Allowlist inválida: ${label} não é um objeto`);
  }
  for (const field of REQUIRED_FIELDS) {
    const value = raw[field];
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`Allowlist inválida: ${label}.${field} vazio ou ausente`);
    }
  }
  const entry: AllowlistEntry = {
    id: raw.id as string,
    adapter: raw.adapter as string,
    sourceWorkUrl: raw.sourceWorkUrl as string,
    license: raw.license as string,
    licenseUrl: raw.licenseUrl as string,
    legalBasis: raw.legalBasis as LegalBasis,
    credits: raw.credits as string,
    language: raw.language as string,
    enabled: raw.enabled as boolean,
    ...(raw.mangaSlug !== undefined
      ? { mangaSlug: raw.mangaSlug as string }
      : {}),
  };
  if (!SLUG_RE.test(entry.id) || entry.id.length > 120) {
    throw new Error(
      `Allowlist inválida: id "${entry.id}" não é um slug válido`,
    );
  }
  if (
    entry.mangaSlug !== undefined &&
    (typeof entry.mangaSlug !== 'string' ||
      !SLUG_RE.test(entry.mangaSlug) ||
      entry.mangaSlug.length > 120)
  ) {
    throw new Error(
      `Allowlist inválida: ${entry.id}.mangaSlug "${String(entry.mangaSlug)}" não é um slug válido`,
    );
  }
  if (!isHttpUrl(entry.sourceWorkUrl) || isAbsolute(entry.sourceWorkUrl)) {
    throw new Error(
      `Allowlist inválida: ${entry.id}.sourceWorkUrl não é URL http(s)`,
    );
  }
  if (!isHttpUrl(entry.licenseUrl)) {
    throw new Error(
      `Allowlist inválida: ${entry.id}.licenseUrl não é URL http(s)`,
    );
  }
  if (!LEGAL_BASIS_RE.test(entry.legalBasis)) {
    throw new Error(
      `Allowlist inválida: ${entry.id}.legalBasis deve ser PD, CC-* ou written-authorization`,
    );
  }
  if (!LANG_RE.test(entry.language) || entry.language.length > 35) {
    throw new Error(`Allowlist inválida: ${entry.id}.language inválido`);
  }
  if (typeof raw.enabled !== 'boolean') {
    throw new Error(
      `Allowlist inválida: ${entry.id}.enabled deve ser booleano`,
    );
  }
  return entry;
}

export async function loadAllowlist(path: string): Promise<AllowlistEntry[]> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(path, 'utf8')) as unknown;
  } catch {
    throw new Error(`Allowlist ilegível ou JSON inválido: ${path}`);
  }
  if (!Array.isArray(parsed)) {
    throw new Error('Allowlist inválida: raiz deve ser um array de obras');
  }
  const entries = parsed.map((raw, index) =>
    assertValidAllowlistEntry(raw, `entrada ${index}`),
  );
  const seen = new Set<string>();
  for (const entry of entries) {
    if (seen.has(entry.id)) {
      throw new Error(`Allowlist inválida: id duplicado "${entry.id}"`);
    }
    seen.add(entry.id);
  }
  return entries;
}

/**
 * Slug de catálogo da obra: `mangaSlug` quando a entrada o declara ou o
 * próprio `id` da allowlist.
 */
export function catalogSlug(entry: AllowlistEntry): string {
  return entry.mangaSlug ?? entry.id;
}

/**
 * Resolve a obra pedida ou lança: id desconhecido, entrada desabilitada ou
 * campos vazios são recusa — o chamador (CLI) sai com código != 0 e nenhum
 * manifesto é escrito.
 */
export function resolveEnabledWork(
  entries: AllowlistEntry[],
  workId: string,
): AllowlistEntry {
  const found = entries.find((entry) => entry.id === workId);
  if (!found) {
    throw new Error(
      `Obra "${workId}" não está na allowlist de prep (recusa fail-closed)`,
    );
  }
  const entry = assertValidAllowlistEntry(found, found.id);
  if (!entry.enabled) {
    throw new Error(
      `Obra "${workId}" está desabilitada na allowlist de prep (recusa fail-closed)`,
    );
  }
  return entry;
}
