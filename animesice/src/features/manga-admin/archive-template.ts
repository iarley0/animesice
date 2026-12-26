export const MAX_IMPORT_PAGE_COUNT = 500;
export const MAX_IMPORT_SLUG_LENGTH = 120;
export const ARCHIVE_FETCH_TIMEOUT_MS = 15_000;
const SCANDATA_FETCH_TIMEOUT_MS = 5_000;

const ARCHIVE_PATH_PREFIXES = new Set([
  "details",
  "download",
  "metadata",
  "embed",
  "stream",
]);
const ARCHIVE_ID_PATTERN = /^(?!.*\.\.)[a-zA-Z0-9][a-zA-Z0-9._-]{0,199}$/;
const VALID_SERVER_HOST_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

export type ArchiveMetadata = {
  d1?: string;
  d2?: string;
  dir?: string;
  server?: string;
  metadata?: {
    imagecount?: string | number;
  };
  files?: Array<{ name?: string }>;
};

export type ArchiveBookReaderPlan = {
  id: string;
  template: string;
  suggestedSlug: string;
  jp2Name: string;
  jp2Count: number;
  scandataPath: string | null;
  metadataImageCount: number | null;
};

export type ArchiveFetch = (
  input: string,
  init?: { signal?: AbortSignal },
) => Promise<Response>;

export type ArchiveTemplateResult = {
  id: string;
  template: string;
  suggestedSlug: string;
  pageCount: number | null;
  jp2Name: string;
  jp2Count: number;
  message: string;
};

class ArchiveTimeoutError extends Error {
  constructor() {
    super("Tempo esgotado ao consultar o archive.org. Tente novamente.");
    this.name = "ArchiveTimeoutError";
  }
}

function isArchiveHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === "archive.org" || lower.endsWith(".archive.org");
}

function normalizeCandidateId(candidate: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(candidate);
  } catch {
    return null;
  }
  const trimmed = decoded.trim();
  if (!ARCHIVE_ID_PATTERN.test(trimmed)) return null;
  return trimmed;
}

function extractArchiveIdFromUrl(url: URL): string | null {
  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    !isArchiveHost(url.hostname)
  ) {
    return null;
  }
  const segments = url.pathname.split("/").filter(Boolean);
  if (
    segments.length < 2 ||
    !ARCHIVE_PATH_PREFIXES.has(segments[0].toLowerCase())
  ) {
    return null;
  }
  return normalizeCandidateId(segments[1]);
}

export function parseArchiveId(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;

  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    try {
      return extractArchiveIdFromUrl(new URL(raw));
    } catch {
      return null;
    }
  }

  const withoutTrailingSlashes = raw.replace(/\/+$/, "");
  if (!withoutTrailingSlashes) return null;

  if (
    withoutTrailingSlashes.includes("/") ||
    withoutTrailingSlashes.includes("?") ||
    withoutTrailingSlashes.includes("#")
  ) {
    try {
      return extractArchiveIdFromUrl(
        new URL(`https://${withoutTrailingSlashes}`),
      );
    } catch {
      return null;
    }
  }

  if (isArchiveHost(withoutTrailingSlashes)) return null;
  return normalizeCandidateId(withoutTrailingSlashes);
}

export function encodePath(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

export function buildSlugFromArchiveId(id: string): string {
  return id
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_IMPORT_SLUG_LENGTH)
    .replace(/-+$/, "");
}

function parsePositiveInt(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 1 ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
  }
  return null;
}

export function extractScandataLeafCount(xml: string): number | null {
  const match = xml.match(/<leafCount>\s*(\d+)\s*<\/leafCount>/i);
  if (!match) return null;
  return parsePositiveInt(match[1]);
}

function normalizeFilePath(name: string): string {
  return name.trim().replace(/^\/+/, "");
}

function splitJp2Name(jp2Name: string): {
  dirPrefix: string;
  folder: string;
  prefix: string;
} | null {
  const lastSlash = jp2Name.lastIndexOf("/");
  const dirPrefix = lastSlash >= 0 ? jp2Name.slice(0, lastSlash + 1) : "";
  const baseName = lastSlash >= 0 ? jp2Name.slice(lastSlash + 1) : jp2Name;
  if (!baseName.toLowerCase().endsWith("_jp2.zip")) return null;
  const folder = baseName.replace(/\.zip$/i, "");
  const prefix = folder.replace(/_jp2$/i, "");
  if (!folder || !prefix) return null;
  return { dirPrefix, folder, prefix };
}

function findMatchingScandata(
  fileNames: string[],
  dirPrefix: string,
  prefix: string,
  jp2Count: number,
): string | null {
  const expectedSibling = `${dirPrefix}${prefix}_scandata.xml`.toLowerCase();
  const sibling = fileNames.find(
    (name) => name.toLowerCase() === expectedSibling,
  );
  if (sibling) return sibling;

  const sameDirPlain = `${dirPrefix}scandata.xml`.toLowerCase();
  const plainInDir = fileNames.find(
    (name) => name.toLowerCase() === sameDirPlain,
  );
  if (plainInDir) return plainInDir;

  if (jp2Count === 1) {
    const rootPlain = fileNames.find(
      (name) => name.toLowerCase() === "scandata.xml",
    );
    if (rootPlain) return rootPlain;

    const anyScandata = fileNames.find((name) =>
      name.toLowerCase().endsWith("_scandata.xml"),
    );
    if (anyScandata) return anyScandata;
  }

  return null;
}

export function resolveArchiveBookReader(
  id: string,
  meta: ArchiveMetadata,
): ArchiveBookReaderPlan {
  if (!meta || typeof meta !== "object" || Object.keys(meta).length === 0) {
    throw new Error("Item não encontrado no archive.org.");
  }

  const server = [meta.d2, meta.d1, meta.server]
    .find((candidate) => typeof candidate === "string" && candidate.trim().length > 0)
    ?.trim();
  const rawDir = typeof meta.dir === "string" ? meta.dir.trim() : "";
  const normalizedDir = rawDir.replace(/\/+$/, "");

  const fileNames = (Array.isArray(meta.files) ? meta.files : [])
    .map((file) => (typeof file?.name === "string" ? normalizeFilePath(file.name) : ""))
    .filter(
      (name) =>
        name.length > 0 && !name.toLowerCase().startsWith("__macosx/"),
    );

  const jp2Candidates = fileNames
    .map((name) => ({ name, parts: splitJp2Name(name) }))
    .filter(
      (
        entry,
      ): entry is {
        name: string;
        parts: { dirPrefix: string; folder: string; prefix: string };
      } => entry.parts !== null,
    );

  const primaryJp2 = jp2Candidates[0];
  if (!server || !rawDir || !primaryJp2) {
    throw new Error(
      "Item sem JP2 do BookReader (servidor/dir/zip não encontrados).",
    );
  }
  if (!VALID_SERVER_HOST_PATTERN.test(server)) {
    throw new Error("Servidor inválido retornado pelo archive.org.");
  }

  const { name: jp2Name, parts } = primaryJp2;
  const zipParam = `${normalizedDir}/${jp2Name}`;
  const encodedFile = `${encodeURIComponent(parts.folder)}/${encodeURIComponent(parts.prefix)}_{{page}}.jp2`;
  const template = `https://${server}/BookReader/BookReaderImages.php?zip=${encodePath(zipParam)}&file=${encodedFile}&id=${encodeURIComponent(id)}&scale=1&rotate=0`;

  const jp2Count = jp2Candidates.length;
  const scandataPath = findMatchingScandata(
    fileNames,
    parts.dirPrefix,
    parts.prefix,
    jp2Count,
  );
  const metadataImageCount =
    jp2Count === 1 ? parsePositiveInt(meta.metadata?.imagecount) : null;

  return {
    id,
    template,
    suggestedSlug: buildSlugFromArchiveId(id),
    jp2Name,
    jp2Count,
    scandataPath,
    metadataImageCount,
  };
}

export function formatArchiveTemplateMessage(
  pageCount: number | null,
  jp2Name: string,
  jp2Count: number,
): string {
  let base: string;
  if (pageCount !== null && pageCount > MAX_IMPORT_PAGE_COUNT) {
    base = `Template gerado do archive.org (${pageCount} páginas; o limite por receita é ${MAX_IMPORT_PAGE_COUNT} — ajuste antes de salvar).`;
  } else if (pageCount !== null) {
    base = `Template gerado do archive.org (${pageCount} páginas). Confira antes de salvar.`;
  } else {
    base =
      "Template gerado do archive.org; confirme a quantidade de páginas antes de salvar.";
  }

  if (jp2Count > 1) {
    return `${base} Vários arquivos JP2 encontrados; usando "${jp2Name}".`;
  }
  return base;
}

async function fetchWithTimeout(
  fetchImpl: ArchiveFetch,
  url: string,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<Response> {
  if (externalSignal?.aborted) {
    throw externalSignal.reason instanceof Error
      ? externalSignal.reason
      : new DOMException("Aborted", "AbortError");
  }

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  externalSignal?.addEventListener("abort", onExternalAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetchImpl(url, { signal: controller.signal });
  } catch (error) {
    if (timedOut && !externalSignal?.aborted) {
      throw new ArchiveTimeoutError();
    }
    throw error;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

export async function fetchArchiveTemplate(
  input: string,
  options: {
    fetchImpl?: ArchiveFetch;
    signal?: AbortSignal;
    timeoutMs?: number;
  } = {},
): Promise<ArchiveTemplateResult> {
  const id = parseArchiveId(input);
  if (!id) {
    throw new Error("Informe um link ou ID válido do archive.org.");
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? ARCHIVE_FETCH_TIMEOUT_MS;
  const signal = options.signal;

  const metaRes = await fetchWithTimeout(
    fetchImpl,
    `https://archive.org/metadata/${encodeURIComponent(id)}`,
    timeoutMs,
    signal,
  );
  if (!metaRes.ok) {
    throw new Error("Não foi possível ler os metadados do archive.org.");
  }

  const meta = (await metaRes.json()) as ArchiveMetadata;
  const plan = resolveArchiveBookReader(id, meta);

  let pageCount: number | null = plan.metadataImageCount;
  if (pageCount === null && plan.scandataPath) {
    try {
      const scanRes = await fetchWithTimeout(
        fetchImpl,
        `https://archive.org/download/${encodeURIComponent(id)}/${encodePath(plan.scandataPath)}`,
        Math.min(timeoutMs, SCANDATA_FETCH_TIMEOUT_MS),
        signal,
      );
      if (scanRes.ok) {
        pageCount = extractScandataLeafCount(await scanRes.text());
      }
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }

  return {
    id: plan.id,
    template: plan.template,
    suggestedSlug: plan.suggestedSlug,
    pageCount,
    jp2Name: plan.jp2Name,
    jp2Count: plan.jp2Count,
    message: formatArchiveTemplateMessage(pageCount, plan.jp2Name, plan.jp2Count),
  };
}
