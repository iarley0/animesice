import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  loadAllowlist,
  resolveEnabledWork,
  type AllowlistEntry,
} from './allowlist';

function validEntry(overrides: Partial<AllowlistEntry> = {}): AllowlistEntry {
  return {
    id: 'obra-teste',
    adapter: 'local-dir',
    sourceWorkUrl: 'https://example.test/obra',
    license: 'CC-BY-4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    legalBasis: 'CC-BY-4.0',
    credits: 'Equipe de teste',
    language: 'pt-BR',
    enabled: true,
    ...overrides,
  };
}

describe('allowlist do prep', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'manga-prep-allowlist-'));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  async function writeAllowlist(content: unknown): Promise<string> {
    const path = join(root, 'allowlist.json');
    await writeFile(
      path,
      typeof content === 'string' ? content : JSON.stringify(content),
    );
    return path;
  }

  it('carrega arquivo válido e arquivo vazio (zero obras é válido)', async () => {
    await expect(
      loadAllowlist(await writeAllowlist([validEntry()])),
    ).resolves.toHaveLength(1);
    await expect(loadAllowlist(await writeAllowlist([]))).resolves.toEqual([]);
  });

  it('rejeita JSON inválido e raiz que não é array', async () => {
    await expect(
      loadAllowlist(await writeAllowlist('{quebrado')),
    ).rejects.toThrow(/ilegível/);
    await expect(
      loadAllowlist(await writeAllowlist({ id: 'x' })),
    ).rejects.toThrow(/raiz deve ser um array/);
  });

  it('rejeita qualquer campo obrigatório vazio ou inválido', async () => {
    const cases: Array<Partial<AllowlistEntry>> = [
      { credits: '   ' },
      { license: '' },
      { legalBasis: 'todos-os-direitos' as AllowlistEntry['legalBasis'] },
      { sourceWorkUrl: 'não-é-url' },
      { licenseUrl: '/relativo' },
      { language: 'not valid!' },
      { id: 'Slug Inválido' },
    ];
    for (const overrides of cases) {
      const path = await writeAllowlist([validEntry(overrides)]);
      await expect(loadAllowlist(path)).rejects.toThrow(/Allowlist inválida/);
    }
  });

  it('rejeita enabled não-booleano e ids duplicados', async () => {
    const notBoolean = await writeAllowlist([
      { ...validEntry(), enabled: 'yes' },
    ]);
    await expect(loadAllowlist(notBoolean)).rejects.toThrow(/booleano/);
    const duplicated = await writeAllowlist([validEntry(), validEntry()]);
    await expect(loadAllowlist(duplicated)).rejects.toThrow(/duplicado/);
  });

  it('aceita bases legais PD, CC-* e written-authorization', async () => {
    for (const legalBasis of [
      'PD',
      'CC-BY-4.0',
      'CC-BY-SA-4.0',
      'written-authorization',
    ] as const) {
      const entries = await loadAllowlist(
        await writeAllowlist([validEntry({ legalBasis })]),
      );
      expect(entries[0]?.legalBasis).toBe(legalBasis);
    }
  });

  it('resolveEnabledWork recusa id desconhecido e entrada desabilitada', () => {
    const entries = [
      validEntry(),
      validEntry({ id: 'outra-obra', enabled: false }),
    ];
    expect(resolveEnabledWork(entries, 'obra-teste').id).toBe('obra-teste');
    expect(() => resolveEnabledWork(entries, 'inexistente')).toThrow(
      /não está na allowlist/,
    );
    expect(() => resolveEnabledWork(entries, 'outra-obra')).toThrow(
      /desabilitada/,
    );
    expect(() => resolveEnabledWork([], 'qualquer')).toThrow(
      /não está na allowlist/,
    );
  });

  it('aceita mangaSlug válido e rejeita mangaSlug inválido', async () => {
    const entries = await loadAllowlist(
      await writeAllowlist([validEntry({ mangaSlug: 'obra-teste' })]),
    );
    expect(entries[0]?.mangaSlug).toBe('obra-teste');
    const path = await writeAllowlist([
      validEntry({ mangaSlug: 'Slug Inválido' }),
    ]);
    await expect(loadAllowlist(path)).rejects.toThrow(/mangaSlug/);
    const notString = await writeAllowlist([
      { ...validEntry(), mangaSlug: 123 },
    ]);
    await expect(loadAllowlist(notString)).rejects.toThrow(/mangaSlug/);
  });

  it('aceita duas entradas com ids distintos e mesmo sourceWorkUrl (par obra+idioma)', async () => {
    const entries = await loadAllowlist(
      await writeAllowlist([
        validEntry(),
        validEntry({
          id: 'obra-teste-en',
          mangaSlug: 'obra-teste',
          language: 'en',
        }),
      ]),
    );
    expect(entries).toHaveLength(2);
    expect(entries[1]?.sourceWorkUrl).toBe(entries[0]?.sourceWorkUrl);
  });

  it('resolveEnabledWork recusa entrada montada em memória com campo vazio', () => {
    const broken = [validEntry({ credits: '' })];
    expect(() => resolveEnabledWork(broken, 'obra-teste')).toThrow(
      /vazio ou ausente/,
    );
  });
});
