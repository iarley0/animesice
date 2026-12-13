#!/usr/bin/env ts-node
/**
 * prep.ts — CLI offline de preparação de catálogo de manga (Cycle 2).
 *
 * Espelha o padrão dos scripts existentes (ts-node direto, sem Nest/DB):
 *   npm run manga:prep:dry -- --work-id <id> [--input <dir>]
 *   npm run manga:prep:build -- --work-id <id> --input <dir> --out <dir>
 *   npm run manga:prep:validate -- --catalog-dir <dir>
 *
 * Recusa fail-closed: obra fora da allowlist, desabilitada ou com campo
 * vazio sai com código != 0 e nenhum manifesto é escrito. `dry` não baixa
 * nada (nem imagens, nem HTML). `build` neste ciclo só suporta o adaptador
 * `local-dir` (entrada preparada pelo operador); adaptadores de rede
 * (fliptru) são Cycle 3 e são recusados aqui antes de qualquer escrita.
 * Allowlist: --allowlist, $MANGA_PREP_ALLOWLIST ou
 * scripts/manga-prep/allowlist.json (nasce vazia: zero obras habilitadas).
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  loadAllowlist,
  resolveEnabledWork,
  type AllowlistEntry,
} from '../../src/manga/catalog-prep/allowlist';
import { validateCatalogDir } from '../../src/manga/catalog-prep/manifest';
import {
  buildCatalog,
  planPreparedCatalog,
  type DryPlan,
} from '../../src/manga/catalog-prep/prep';

function parseArgs(argv: string[]): Record<string, string> {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i]!;
    if (flag.startsWith('--')) {
      args[flag.slice(2)] = argv[i + 1] ?? '';
      i += 1;
    }
  }
  return args;
}

function defaultAllowlistPath(): string {
  const fromEnv = process.env.MANGA_PREP_ALLOWLIST?.trim();
  if (fromEnv) return resolve(fromEnv);
  const fromCwd = resolve(process.cwd(), 'scripts/manga-prep/allowlist.json');
  if (existsSync(fromCwd)) return fromCwd;
  return resolve(__dirname, 'allowlist.json');
}

async function loadEntry(
  args: Record<string, string>,
): Promise<AllowlistEntry> {
  const workId = args['work-id'];
  if (!workId) {
    throw new Error('Uso: --work-id <id> obrigatório');
  }
  const allowlistPath = args.allowlist
    ? resolve(args.allowlist)
    : defaultAllowlistPath();
  const entries = await loadAllowlist(allowlistPath);
  return resolveEnabledWork(entries, workId);
}

function printPlan(plan: DryPlan): void {
  console.log(`[PREP:dry] obra=${plan.slug} adapter=${plan.adapter}`);
  for (const chapter of plan.chapters) {
    console.log(
      `[PREP:dry] cap.${chapter.number} "${chapter.title}" idioma=${chapter.language} acesso=${chapter.access} arquivos=${chapter.pageFiles} brutoBytes=${chapter.rawBytes}`,
    );
  }
  for (const refusal of plan.refusals) {
    console.log(`[PREP:dry] RECUSA: ${refusal}`);
  }
  if (plan.chapters.length === 0) {
    console.log('[PREP:dry] nenhum capítulo local (dry não baixa nada)');
  }
}

async function runDry(args: Record<string, string>): Promise<number> {
  const entry = await loadEntry(args);
  if (entry.adapter !== 'local-dir') {
    console.log(
      `[PREP:dry] obra=${entry.id} adapter=${entry.adapter} plan=default: descoberta+conversão via adaptador (rede só no Cycle 3)`,
    );
    console.log(
      '[PREP:dry] nada baixado; build de rede não suportado neste ciclo',
    );
    return 0;
  }
  const inputDir = args.input;
  if (!inputDir) {
    console.error(
      '[PREP:dry] RECUSA: --input <dir> obrigatório para adapter local-dir',
    );
    return 1;
  }
  const plan = await planPreparedCatalog(entry, resolve(inputDir));
  printPlan(plan);
  return plan.refusals.length > 0 ? 1 : 0;
}

async function runBuild(args: Record<string, string>): Promise<number> {
  const entry = await loadEntry(args);
  if (entry.adapter !== 'local-dir') {
    console.error(
      `[PREP:build] RECUSA: adapter "${entry.adapter}" não suportado neste ciclo (build suporta apenas local-dir; rede é Cycle 3)`,
    );
    return 1;
  }
  const inputDir = args.input;
  const outDir = args.out;
  if (!inputDir || !outDir) {
    console.error(
      '[PREP:build] RECUSA: --input <dir> e --out <dir> obrigatórios',
    );
    return 1;
  }
  const result = await buildCatalog({
    entry,
    inputDir: resolve(inputDir),
    outDir: resolve(outDir),
  });
  console.log(
    `[PREP:build] catálogo publicado em ${result.outDir} (${result.entries} páginas, ${result.groups.length} grupo(s))`,
  );
  return 0;
}

async function runValidate(args: Record<string, string>): Promise<number> {
  const catalogDir = args['catalog-dir'];
  if (!catalogDir) {
    console.error('[PREP:validate] RECUSA: --catalog-dir obrigatório');
    return 1;
  }
  const result = await validateCatalogDir(resolve(catalogDir));
  for (const group of result.groups) {
    console.log(
      `[PREP:validate] grupo ${group.key}: páginas=${group.pages} bytes=${group.bytes}`,
    );
  }
  for (const error of result.errors) {
    console.error(`[PREP:validate] FALHA: ${error}`);
  }
  console.log(
    result.valid
      ? '[PREP:validate] catálogo VÁLIDO (contrato do seed + validateImage)'
      : `[PREP:validate] catálogo INVÁLIDO (${result.errors.length} erro(s))`,
  );
  return result.valid ? 0 : 1;
}

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  let code: number;
  if (command === 'dry') {
    code = await runDry(args);
  } else if (command === 'build') {
    code = await runBuild(args);
  } else if (command === 'validate') {
    code = await runValidate(args);
  } else {
    console.error(
      'Uso: prep <dry|build|validate> [--work-id <id>] [--input <dir>] [--out <dir>] [--catalog-dir <dir>] [--allowlist <path>]',
    );
    code = 1;
  }
  process.exit(code);
}

main().catch((error: unknown) => {
  console.error(
    `[PREP] ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
});
