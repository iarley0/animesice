import { JobsService } from '@/watchtower/jobs.service';

function makeMockPrisma() {
  const store = new Map<string, any>(); // key = id

  const prisma = {
    store,
    watchtowerJob: {
      findMany: jest.fn(async (args: any) => {
        const want = args.where?.status ?? 'PENDING';
        return [...store.values()].filter((j) => j.status === want);
      }),
      findUnique: jest.fn(async (args: any) => {
        if (args.where?.id) return store.get(args.where?.id) ?? null;
        if (args.where?.type_dedupeKey) {
          const { type, dedupeKey } = args.where.type_dedupeKey;
          return (
            [...store.values()].find(
              (j) => j.type === type && j.dedupeKey === dedupeKey,
            ) ?? null
          );
        }
        return null;
      }),
      create: jest.fn(async (args: any) => {
        const id = crypto.randomUUID();
        const row = {
          id,
          type: args.data?.type,
          dedupeKey: args.data?.dedupeKey,
          payload: args.data?.payload ?? {},
          status: 'PENDING',
          priority: args.data?.priority ?? 100,
          attempts: 0,
          maxAttempts: args.data?.maxAttempts ?? 5,
          nextRunAt: args.data?.nextRunAt ?? new Date(),
          lastError: null,
          lockedBy: null,
          lockedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        store.set(id, row);
        return row;
      }),
      groupBy: jest.fn(async () => [{ status: 'PENDING', _count: 3 }]),
      count: jest.fn(async () => 0),
      update: jest.fn(async (args: any) => {
        const id = args.where?.id;
        if (!id || !store.has(id)) {
          // fallback: try by status condition (atomic claim)
          const candidates = [...store.values()].filter(
            (j) =>
              args.where?.status === undefined ||
              j.status === args.where.status,
          );
          if (candidates.length > 0) {
            Object.assign(candidates[0], args.data);
            return candidates[0];
          }
          throw new Error('not found');
        }
        Object.assign(store.get(id), args.data);
        return store.get(id);
      }),
      updateMany: jest.fn(async (args: any) => {
        let count = 0;
        for (const [_id, job] of store) {
          const idOk = args.where?.id === undefined || job.id === args.where.id;
          const lockedByOk =
            args.where?.lockedBy === undefined ||
            job.lockedBy === args.where.lockedBy;
          const statusOk =
            args.where?.status === undefined ||
            job.status === args.where.status;
          if (idOk && lockedByOk && statusOk) {
            Object.assign(job, args.data);
            count++;
          }
        }
        return { count };
      }),
    },
    $queryRaw: jest.fn(
      async (strings: TemplateStringsArray, ...values: any[]) => {
        const sql = strings.join(' ');
        if (sql.includes('pg_advisory_xact_lock')) return [];
        if (sql.includes('RETURNING "dedupeKey"')) {
          // enqueueMany: dedupeKeys aceitas vêm no RETURNING; o mock não
          // parseia o VALUES, então os testes checam a query, não o retorno.
          return [];
        }
        if (sql.includes('candidates AS')) {
          // batchSize e lockId são as duas últimas interpolações da query.
          const lockId = values.at(-1);
          const limit = values.at(-2);
          const candidates = [...store.values()]
            .filter((job) => job.status === 'PENDING')
            .slice(0, limit);
          for (const job of candidates) {
            job.status = 'RUNNING';
            job.lockedBy = lockId;
            job.lockedAt = new Date();
          }
          return candidates;
        }
        const cutoff = values.at(-1) as Date;
        const rows: Array<{ status: string }> = [];
        for (const job of store.values()) {
          if (
            job.status !== 'RUNNING' ||
            !job.lockedAt ||
            job.lockedAt >= cutoff
          )
            continue;
          job.attempts++;
          job.status = job.attempts >= job.maxAttempts ? 'DEAD' : 'PENDING';
          job.nextRunAt =
            job.status === 'DEAD'
              ? job.nextRunAt
              : new Date(Date.now() + 30_000 * 2 ** (job.attempts - 1));
          job.lockedBy = null;
          job.lockedAt = null;
          job.lastError = 'stale reap (worker crashed/timeout)';
          rows.push({ status: job.status });
        }
        return rows;
      },
    ),
    $executeRaw: jest.fn(async () => []),
    // Interactive transaction: o callback recebe o mesmo mock. `cb` fica any
    // de propósito — tipar com o prisma cria inferência circular aqui.
    $transaction: jest.fn((cb: any): Promise<any> => cb(prisma)),
  };
  return prisma;
}

/** Valores interpolados na query de INSERT do enqueueMany, como texto. */
function insertSql(mock: ReturnType<typeof makeMockPrisma>): string {
  const call = mock.$queryRaw.mock.calls.find(([strings]) =>
    strings.join(' ').includes('RETURNING "dedupeKey"'),
  );
  if (!call) throw new Error('enqueueMany não executou o INSERT');
  return call
    .slice(1)
    .flatMap((value: unknown) => {
      const nested = (value as { values?: unknown[] } | null)?.values;
      return Array.isArray(nested) ? nested : [value];
    })
    .map((value: unknown) => JSON.stringify(value) ?? String(value))
    .join(' ');
}

describe('JobsService', () => {
  let mock: ReturnType<typeof makeMockPrisma>;
  let svc: JobsService;

  beforeEach(() => {
    mock = makeMockPrisma();
    svc = new JobsService(mock as any);
  });

  it('enqueue insere job PENDING', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:anime1:1',
      payload: { animeId: 'anime1', episodeNumber: 1, slug: 'slug' },
    });
    expect(mock.watchtowerJob.create).toHaveBeenCalledTimes(1);
    const row = [...mock.store.values()][0];
    expect(row).toBeDefined();
    expect(row.status).toBe('PENDING');
    expect(row.priority).toBe(100);
  });

  it('enqueue respeita priority custom', async () => {
    await svc.enqueue({
      type: 'REPAIR_EPISODE',
      dedupeKey: 'repair:anime1:1',
      payload: {},
      priority: 50,
    });
    const row = [...mock.store.values()][0];
    expect(row.priority).toBe(50);
  });

  it('enqueue trata payload nulo como sem slug', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:null-payload',
      payload: null,
    });
    expect([...mock.store.values()][0]).toMatchObject({
      payload: {},
      priority: 100,
    });
  });

  it('enqueue idempotente não duplica', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:dup:1',
      payload: {},
    });
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:dup:1',
      payload: {},
    });
    expect(mock.store.size).toBe(1);
  });

  it('enqueue reseta job DONE para PENDING', async () => {
    await svc.enqueue({
      type: 'CHECK_RELEASES',
      dedupeKey: 'check-releases',
      payload: {},
    });
    const claimed = await svc.claimBatch(1);
    const jobId = claimed[0]!.id;
    const lockedBy = claimed[0]!.lockedBy!;
    await svc.complete(jobId, lockedBy);
    const row = mock.store.get(jobId)!;
    expect(row.status).toBe('DONE');

    await svc.enqueue({
      type: 'CHECK_RELEASES',
      dedupeKey: 'check-releases',
      payload: {},
    });
    expect(row.status).toBe('PENDING');
    expect(row.attempts).toBe(0);
  });

  it('enqueue não reseta job PENDING existente', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:pend:1',
      payload: {},
    });
    const before = [...mock.store.values()][0];
    const originalNextRunAt = before.nextRunAt;

    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:pend:1',
      payload: {},
    });
    expect(mock.store.size).toBe(1);
    expect(before.nextRunAt).toBe(originalNextRunAt);
  });

  it('enqueue preserva prioridade padrão em job legado sem prioridade', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:null-priority',
      payload: {},
    });
    const row = [...mock.store.values()][0]!;
    row.priority = null;

    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:null-priority',
      payload: {},
      priority: 150,
    });

    expect(row.priority).toBe(100);
  });

  it('claimBatch marca jobs como RUNNING', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:c1:1',
      payload: {},
    });
    const claimed = await svc.claimBatch(5);
    expect(claimed).toHaveLength(1);
    expect(claimed[0]!.status).toBe('RUNNING');
    expect(claimed[0]!.lockedBy).toBeDefined();
  });

  it('claimBatch não reserva lanes quando o limite de scrape é zero', async () => {
    expect(await svc.claimBatch(0)).toEqual([]);
    expect(mock.$queryRaw).not.toHaveBeenCalled();
  });

  it('claimBatch reserva controles, urgentes e no máximo 1 scan sem aging', async () => {
    await svc.enqueue({
      type: 'SCAN_CATALOG',
      dedupeKey: 'scan:aged',
      payload: {},
      priority: 75,
    });

    await svc.claimBatch(6);
    const call = mock.$queryRaw.mock.calls.find(([strings]) =>
      strings.join(' ').includes('candidates AS'),
    );
    const sql = call![0].join(' ');
    expect(sql).toContain('control_candidates AS');
    expect(sql).toContain('urgent_candidates AS');
    expect(sql).toContain('catalog_candidates AS');
    expect(sql).toContain('"priority" <= 50');
    expect(sql).toContain('"type" NOT IN (');
    expect(sql).not.toMatch(/EXTRACT\(EPOCH FROM \(NOW\(\) - "nextRunAt"\)\)/);
    expect(sql).toContain(
      'ORDER BY "priority" ASC, "nextRunAt" ASC, "createdAt" ASC',
    );
  });

  it('claimBatch limita scans a no máximo 1 por batch e 0 quando já há 1 rodando', async () => {
    mock.watchtowerJob.count.mockResolvedValueOnce(1);

    await svc.claimBatch(4);

    expect(mock.watchtowerJob.count).toHaveBeenCalledWith({
      where: { type: 'SCAN_CATALOG', status: 'RUNNING' },
    });
    const call = mock.$queryRaw.mock.calls.find(([strings]) =>
      strings.join(' ').includes('catalog_candidates AS'),
    );
    expect(call?.slice(1)).toContain(0);
  });

  it('enqueue não ressuscita job DEAD recente sem force', async () => {
    const id = 'dead-1';
    mock.store.set(id, {
      id,
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:dead:recent',
      payload: {},
      status: 'DEAD',
      priority: 100,
      attempts: 3,
      maxAttempts: 3,
      updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60_000),
    });

    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:dead:recent',
      payload: {},
    });
    expect(mock.store.get(id).status).toBe('DEAD');

    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:dead:recent',
      payload: {},
      force: true,
    });
    expect(mock.store.get(id).status).toBe('PENDING');
  });

  it('enqueue respeita cooldown de SCAN_CATALOG DONE (6h LANCAMENTO, 7d FINALIZADO)', async () => {
    mock.store.set('s-air', {
      id: 's-air',
      type: 'SCAN_CATALOG',
      dedupeKey: 'scan-catalog:air',
      payload: { status: 'LANCAMENTO' },
      status: 'DONE',
      priority: 75,
      updatedAt: new Date(Date.now() - 2 * 60 * 60_000),
    });
    await svc.enqueue({
      type: 'SCAN_CATALOG',
      dedupeKey: 'scan-catalog:air',
      payload: { status: 'LANCAMENTO' },
      priority: 75,
    });
    expect(mock.store.get('s-air').status).toBe('DONE');

    mock.store.get('s-air').updatedAt = new Date(Date.now() - 7 * 60 * 60_000);
    await svc.enqueue({
      type: 'SCAN_CATALOG',
      dedupeKey: 'scan-catalog:air',
      payload: { status: 'LANCAMENTO' },
      priority: 75,
    });
    expect(mock.store.get('s-air').status).toBe('PENDING');
  });

  it('enqueue define maxAttempts=3 para backfill EXTRACT_EPISODE e 5 para EXTRACT_NEW', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:backfill:1',
      payload: {},
      priority: 100,
    });
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:new:1',
      payload: {},
      priority: 45,
    });
    const rows = [...mock.store.values()];
    expect(
      rows.find((r) => r.dedupeKey === 'extract:backfill:1').maxAttempts,
    ).toBe(3);
    expect(rows.find((r) => r.dedupeKey === 'extract:new:1').maxAttempts).toBe(
      5,
    );
  });

  it('enqueue aplica teto de backlog para backfill e libera urgentes (<=50)', async () => {
    const prev = process.env.WT_EXTRACT_MAX_PENDING;
    process.env.WT_EXTRACT_MAX_PENDING = '10';
    try {
      mock.watchtowerJob.count.mockResolvedValue(10);
      await svc.enqueue({
        type: 'EXTRACT_EPISODE',
        dedupeKey: 'extract:capped',
        payload: {},
        priority: 100,
      });
      expect(mock.store.size).toBe(0);

      await svc.enqueue({
        type: 'EXTRACT_EPISODE',
        dedupeKey: 'extract:urgent',
        payload: {},
        priority: 45,
      });
      expect(mock.store.size).toBe(1);
    } finally {
      if (prev === undefined) delete process.env.WT_EXTRACT_MAX_PENDING;
      else process.env.WT_EXTRACT_MAX_PENDING = prev;
    }
  });

  it('enqueue rejeita EXTRACT_EPISODE de fonte desabilitada ou ep > episodeCount+2 em FINALIZADO', async () => {
    const health = { isDisabled: jest.fn(async () => true) };
    const prismaWithAnime = {
      ...mock,
      anime: {
        findUnique: jest.fn(async () => ({
          status: 'FINALIZADO',
          episodeCount: 12,
        })),
      },
    };
    const guarded = new JobsService(prismaWithAnime as any, health as any);

    await guarded.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:disabled-src',
      payload: {
        animeId: 'a1',
        episodeNumber: 1,
        episodeUrl: 'https://meusanimes.blog/e/x-episodio-1/',
      },
    });
    expect(mock.store.size).toBe(0);

    health.isDisabled.mockResolvedValue(false);
    await guarded.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:too-high',
      payload: { animeId: 'a1', episodeNumber: 15 },
    });
    expect(mock.store.size).toBe(0);
  });

  it('cleanupOldJobs remove DONE > 3d e DEAD > 14d', async () => {
    const deleteMany = jest.fn(async () => ({ count: 4 }));
    (mock.watchtowerJob as any).deleteMany = deleteMany;

    const res = await svc.cleanupOldJobs();
    expect(res).toEqual({ deletedDone: 4, deletedDead: 4 });
    expect(deleteMany).toHaveBeenCalledTimes(2);
    expect(deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'DONE' }),
      }),
    );
    expect(deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'DEAD' }),
      }),
    );
  });

  it('complete marca DONE e limpa lock', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:comp:1',
      payload: {},
    });
    const claimed = await svc.claimBatch(1);
    const jobId = claimed[0]!.id;
    const lockedBy = claimed[0]!.lockedBy!;
    await svc.complete(jobId, lockedBy);
    const row = mock.store.get(jobId)!;
    expect(row.status).toBe('DONE');
    expect(row.lockedBy).toBeNull();
  });

  it('fail incrementa attempts e reenfileira com backoff', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:fail:1',
      payload: { slug: 'an', episodeNumber: 1, animeId: 'a' },
      maxAttempts: 5,
    });
    const claimed = await svc.claimBatch(1);
    const jobId = claimed[0]!.id;
    const lockedBy = claimed[0]!.lockedBy!;
    await svc.fail(jobId, lockedBy, 'timeout');
    const row = mock.store.get(jobId)!;
    expect(row.attempts).toBe(1);
    expect(row.status).toBe('PENDING');
    expect(row.lastError).toBe('timeout');
    expect(row.nextRunAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('fail marca DEAD ao esgotar maxAttempts', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:dead:1',
      payload: {},
      maxAttempts: 2,
    });
    const claimed = await svc.claimBatch(1);
    const jobId = claimed[0]!.id;
    const lockedBy = claimed[0]!.lockedBy!;
    await svc.fail(jobId, lockedBy, 'err1');
    const row1 = mock.store.get(jobId)!;
    expect(row1.status).toBe('PENDING');
    // re-claim para obter novo lockedBy após re-enfileiramento
    const claimed2 = await svc.claimBatch(1);
    const lockedBy2 = claimed2[0]!.lockedBy!;
    await svc.fail(jobId, lockedBy2, 'err2');
    const row2 = mock.store.get(jobId)!;
    expect(row2.status).toBe('DEAD');
    expect(row2.attempts).toBe(2);
  });

  it('reapStale reenfileira jobs RUNNING presos (incrementa attempts)', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:stale:1',
      payload: {},
    });
    const claimed = await svc.claimBatch(1);
    const jobId = claimed[0]!.id;
    const row = mock.store.get(jobId)!;
    row.lockedAt = new Date(Date.now() - 20 * 60_000);
    const count = await svc.reapStale(10 * 60_000);
    expect(count).toBeGreaterThanOrEqual(1);
    expect(row.status).toBe('PENDING');
    expect(row.lockedBy).toBeNull();
    expect(row.attempts).toBe(1);
    expect(row.lastError).toBe('stale reap (worker crashed/timeout)');
    expect(row.nextRunAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('reapStale marca DEAD ao esgotar maxAttempts', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:stale:dead',
      payload: {},
      maxAttempts: 1,
    });
    const claimed = await svc.claimBatch(1);
    const jobId = claimed[0]!.id;
    const row = mock.store.get(jobId)!;
    row.lockedAt = new Date(Date.now() - 20 * 60_000);
    const count = await svc.reapStale(10 * 60_000);
    expect(count).toBeGreaterThanOrEqual(1);
    expect(row.status).toBe('DEAD');
    expect(row.attempts).toBe(1);
    expect(row.lastError).toBe('stale reap (worker crashed/timeout)');
  });

  it('stats retorna agregação por status', async () => {
    const stats = await svc.stats();
    expect(stats).toHaveProperty('PENDING');
  });

  it('enqueue engole P2002 (race de dedupe)', async () => {
    mock.watchtowerJob.findUnique.mockResolvedValue(null);
    mock.watchtowerJob.create.mockRejectedValue({ code: 'P2002' });
    await expect(
      svc.enqueue({
        type: 'EXTRACT_EPISODE',
        dedupeKey: 'extract:race:1',
        payload: {},
      }),
    ).resolves.toBeUndefined();
  });

  it('enqueue loga e relança erro não-P2002', async () => {
    mock.watchtowerJob.findUnique.mockResolvedValue(null);
    mock.watchtowerJob.create.mockRejectedValue(new Error('db down'));
    const loggerSpy = jest.spyOn(svc['logger'], 'error').mockImplementation();
    // Relança: enfileirar em silêncio engolia reparos (decisão no registro de
    // 2026-10-17). Quem chama decide o que fazer com a falha.
    await expect(
      svc.enqueue({
        type: 'EXTRACT_EPISODE',
        dedupeKey: 'extract:err:1',
        payload: {},
      }),
    ).rejects.toThrow('db down');
    expect(loggerSpy).toHaveBeenCalled();
  });

  it('enqueue registra falha lançada como string', async () => {
    mock.watchtowerJob.findUnique.mockResolvedValue(null);
    mock.watchtowerJob.create.mockRejectedValue('db down');
    const loggerSpy = jest.spyOn(svc['logger'], 'error').mockImplementation();

    await expect(
      svc.enqueue({
        type: 'EXTRACT_EPISODE',
        dedupeKey: 'extract:string-error',
        payload: {},
      }),
    ).rejects.toBe('db down');

    expect(loggerSpy).toHaveBeenCalledWith(expect.stringContaining('db down'));
  });

  it('complete com count 0 não lança erro', async () => {
    mock.watchtowerJob.updateMany.mockResolvedValue({ count: 0 });
    await expect(svc.complete('nope', 'lock')).resolves.toBeUndefined();
  });

  it('fail com job inexistente retorna silenciosamente', async () => {
    mock.watchtowerJob.findUnique.mockResolvedValue(null);
    await expect(svc.fail('nope', 'lock', 'err')).resolves.toBeUndefined();
  });

  it('fail com lockedBy divergente retorna silenciosamente', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:lockdiv:1',
      payload: {},
    });
    const claimed = await svc.claimBatch(1);
    const jobId = claimed[0]!.id;
    await expect(svc.fail(jobId, 'wrong-lock', 'err')).resolves.toBeUndefined();
  });

  it('fail não altera job quando o lock muda durante a gravação', async () => {
    await svc.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:lost-lock:1',
      payload: {},
    });
    const [job] = await svc.claimBatch(1);
    mock.watchtowerJob.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      svc.fail(job!.id, job!.lockedBy!, 'err'),
    ).resolves.toBeUndefined();

    expect(mock.store.get(job!.id)!.status).toBe('RUNNING');
  });

  it('enqueueMany insere múltiplos jobs', async () => {
    await svc.enqueueMany([
      {
        type: 'EXTRACT_EPISODE',
        dedupeKey: 'extract:batch:1',
        payload: { slug: 'a' },
      },
      {
        type: 'EXTRACT_EPISODE',
        dedupeKey: 'extract:batch:2',
        payload: { slug: 'b' },
      },
    ]);
    expect(insertSql(mock)).toContain('extract:batch:2');
    expect(mock.$transaction).toHaveBeenCalledTimes(1);
  });

  it('enqueueMany corta REPAIR_EPISODE acima do cap de backlog', async () => {
    await svc.enqueueMany(
      [
        {
          type: 'REPAIR_EPISODE',
          dedupeKey: 'repair:cap:1',
          payload: {},
          priority: 130,
        },
        {
          type: 'REPAIR_EPISODE',
          dedupeKey: 'repair:cap:2',
          payload: {},
          priority: 130,
        },
        {
          type: 'EXTRACT_EPISODE',
          dedupeKey: 'extract:cap:keep',
          payload: {},
        },
      ],
      1,
    );

    // Só 1 slot de reparo: a mais urgente entra, o resto espera o próximo
    // sweep. Reparo novo é fura-fila; encher a fila é o que travava a rodada.
    const inserted = insertSql(mock);
    expect(inserted).toContain('repair:cap:1');
    expect(inserted).not.toContain('repair:cap:2');
    // Reparo não pode passar na carona de outros tipos.
    expect(inserted).toContain('extract:cap:keep');
  });

  it('enqueueMany substitui payload nulo por objeto vazio', async () => {
    await svc.enqueueMany([
      {
        type: 'EXTRACT_EPISODE',
        dedupeKey: 'extract:batch:null-payload',
        payload: null,
      },
    ]);

    expect(insertSql(mock)).toContain('extract:batch:null-payload');
  });

  it('enqueueMany com lista vazia não executa', async () => {
    await svc.enqueueMany([]);
    expect(mock.$executeRaw).not.toHaveBeenCalled();
  });

  it('reschedule transforma RUNNING em PENDING com payload novo e limpa lock', async () => {
    await svc.enqueue({
      type: 'SYNC_SCHEDULES',
      dedupeKey: 'sync-schedules',
      payload: {},
    });
    const claimed = await svc.claimBatch(1);
    const job = claimed[0]!;
    expect(job.status).toBe('RUNNING');

    const nextRunAt = new Date(Date.now() + 60_000);
    const ok = await svc.reschedule(
      job.id,
      job.lockedBy!,
      { afterId: 'abc' },
      nextRunAt,
    );
    expect(ok).toBe(true);

    const row = mock.store.get(job.id)!;
    expect(row.status).toBe('PENDING');
    expect(row.payload).toEqual({ afterId: 'abc' });
    expect(row.lockedBy).toBeNull();
    expect(row.lockedAt).toBeNull();
    expect(row.lastError).toBeNull();
  });

  it('reschedule retorna false quando lockedBy não bate (outra instância)', async () => {
    await svc.enqueue({
      type: 'SYNC_SCHEDULES',
      dedupeKey: 'sync-schedules:diverge',
      payload: {},
    });
    const claimed = await svc.claimBatch(1);
    const job = claimed[0]!;
    const ok = await svc.reschedule(
      job.id,
      'wrong-lock',
      { afterId: 'x' },
      new Date(),
    );
    expect(ok).toBe(false);
    expect(mock.store.get(job.id)!.status).toBe('RUNNING');
  });

  it('reschedule retorna false quando status não é mais RUNNING', async () => {
    await svc.enqueue({
      type: 'SYNC_SCHEDULES',
      dedupeKey: 'sync-schedules:done',
      payload: {},
    });
    const claimed = await svc.claimBatch(1);
    const job = claimed[0]!;
    await svc.complete(job.id, job.lockedBy!);
    const ok = await svc.reschedule(
      job.id,
      job.lockedBy!,
      { afterId: 'x' },
      new Date(),
    );
    expect(ok).toBe(false);
  });

  it('enqueue não sobrescreve payload de job RUNNING com cursor ativo', async () => {
    await svc.enqueue({
      type: 'SYNC_SCHEDULES',
      dedupeKey: 'sync-schedules:cursor',
      payload: { afterId: 'old-cursor' },
    });
    const claimed = await svc.claimBatch(1);
    const job = claimed[0]!;
    expect(job.status).toBe('RUNNING');

    // tenta enqueue com payload diferente (ex: startup) — não deve sobrescrever
    await svc.enqueue({
      type: 'SYNC_SCHEDULES',
      dedupeKey: 'sync-schedules:cursor',
      payload: {},
    });

    const row = mock.store.get(job.id)!;
    expect(row.payload).toEqual({ afterId: 'old-cursor' });
    expect(row.status).toBe('RUNNING');
  });

  it('enqueue respeita job PENDING sem cursor (aceita novo payload)', async () => {
    await svc.enqueue({
      type: 'SYNC_SCHEDULES',
      dedupeKey: 'sync-schedules:pend',
      payload: {},
    });
    const row = [...mock.store.values()][0]!;
    expect(row.status).toBe('PENDING');

    await svc.enqueue({
      type: 'SYNC_SCHEDULES',
      dedupeKey: 'sync-schedules:pend',
      payload: { priority: true },
    });
    expect(row.payload).toEqual({ priority: true });
  });

  it('isPaused e setPaused persistem watchtowerPaused em SiteSetting', async () => {
    const siteSetting = {
      findUnique: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({
        value: 'true',
      }),
      upsert: jest.fn().mockResolvedValue({ key: 'watchtowerPaused' }),
    };
    const local = new JobsService({
      ...mock,
      siteSetting,
    } as never);

    await expect(local.isPaused()).resolves.toBe(false);
    await expect(local.isPaused()).resolves.toBe(true);
    await expect(local.setPaused(true)).resolves.toBe(true);
    expect(siteSetting.upsert).toHaveBeenCalledWith({
      where: { key: 'watchtowerPaused' },
      update: { value: 'true' },
      create: { key: 'watchtowerPaused', value: 'true' },
    });
  });

  it('claimBatch com maxPriority filtra jobs por prioridade', async () => {
    const queryRaw = jest.fn().mockResolvedValue([
      {
        id: 'urgent-1',
        priority: 10,
        status: 'RUNNING',
      },
    ]);
    const local = new JobsService({
      ...mock,
      $queryRaw: queryRaw,
    } as never);

    const rows = await local.claimBatch(2, false, { maxPriority: 20 });
    expect(rows).toHaveLength(1);
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it('circuit breaker pausa backfill após 3 falhas consecutivas de "Nenhuma fonte resolveu" mas permite force:true', async () => {
    const failures = [
      { status: 'DEAD', lastError: 'Nenhuma fonte resolveu a/s1/1' },
      { status: 'DEAD', lastError: 'Nenhuma fonte resolveu a/s1/2' },
      { status: 'FAILED', lastError: 'Nenhuma fonte resolveu a/s1/3' },
    ];
    const findMany = jest.fn().mockResolvedValue(failures);
    const local = new JobsService({
      ...mock,
      watchtowerJob: { ...mock.watchtowerJob, findMany },
    } as never);

    await local.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:breaker:4',
      payload: { animeId: 'breaker-anime', episodeNumber: 4 },
      priority: 100,
    });
    expect(mock.watchtowerJob.create).not.toHaveBeenCalled();

    await local.enqueue({
      type: 'EXTRACT_EPISODE',
      dedupeKey: 'extract:breaker:4',
      payload: { animeId: 'breaker-anime', episodeNumber: 4 },
      priority: 10,
      force: true,
    });
    expect(mock.watchtowerJob.create).toHaveBeenCalledTimes(1);
  });
});
