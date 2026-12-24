import { WatchtowerScheduler } from '@/watchtower/watchtower.scheduler';

function makeMocks() {
  return {
    prisma: {
      $queryRaw: jest.fn(async () => []),
      anime: {
        findMany: jest.fn(async () => []),
      },
    },
    jobs: {
      claimBatch: jest.fn(async () => []),
      isPaused: jest.fn(async () => false),
      reapStale: jest.fn(async () => 0),
      enqueue: jest.fn(async () => undefined),
      cleanupOldJobs: jest.fn(async () => ({
        deletedDone: 0,
        deletedDead: 0,
      })),
    },
    worker: {
      process: jest.fn(async () => undefined),
    },
    repair: {
      sweep: jest.fn(async () => 0),
      backfillSources: jest.fn(async () => 0),
    },
    health: {
      reviveOne: jest.fn(async () => null),
    },
    catalog: {
      scanAll: jest.fn(async () => ({ scanned: 0, enqueued: 0 })),
    },
    coverRepair: {
      sweep: jest.fn(async () => 0),
    },
    mangaSync: { execute: jest.fn(async () => ({})) },
  };
}

describe('WatchtowerScheduler', () => {
  let m: ReturnType<typeof makeMocks>;
  let scheduler: WatchtowerScheduler;
  const origEnabled = process.env.WATCHTOWER_ENABLED;
  const origRepair = process.env.WT_REPAIR_ENABLED;
  const origDiscover = process.env.WT_SEASON_DISCOVERY_ENABLED;
  const origBackfill = process.env.WT_BACKFILL_ENABLED;
  const origScheduleSync = process.env.WT_SCHEDULE_SYNC_ENABLED;
  const origNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    m = makeMocks();
    process.env.NODE_ENV = 'development';
    scheduler = new WatchtowerScheduler(
      m.prisma as any,
      m.jobs as any,
      m.worker as any,
      m.repair as any,
      m.health as any,
      m.catalog as any,
      m.coverRepair as any,
      m.mangaSync as any,
    );
    jest.clearAllMocks();
  });

  afterEach(() => {
    if (origEnabled === undefined) delete process.env.WATCHTOWER_ENABLED;
    else process.env.WATCHTOWER_ENABLED = origEnabled;

    if (origRepair === undefined) delete process.env.WT_REPAIR_ENABLED;
    else process.env.WT_REPAIR_ENABLED = origRepair;

    if (origDiscover === undefined)
      delete process.env.WT_SEASON_DISCOVERY_ENABLED;
    else process.env.WT_SEASON_DISCOVERY_ENABLED = origDiscover;

    if (origBackfill === undefined) delete process.env.WT_BACKFILL_ENABLED;
    else process.env.WT_BACKFILL_ENABLED = origBackfill;

    if (origScheduleSync === undefined)
      delete process.env.WT_SCHEDULE_SYNC_ENABLED;
    else process.env.WT_SCHEDULE_SYNC_ENABLED = origScheduleSync;
    if (origNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = origNodeEnv;
  });

  it('tick não processa quando WATCHTOWER_ENABLED != true', async () => {
    process.env.WATCHTOWER_ENABLED = 'false';
    await scheduler.tick();
    expect(m.jobs.claimBatch).not.toHaveBeenCalled();
  });

  it('sincroniza manga no boot e respeita flags', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    process.env.WT_MANGA_ENABLED = 'false';
    scheduler.onModuleInit();
    await Promise.resolve();
    expect(m.mangaSync.execute).not.toHaveBeenCalled();
    delete process.env.WT_MANGA_ENABLED;
    await scheduler.syncManga('tick');
    expect(m.mangaSync.execute).toHaveBeenCalledWith('tick');
  });

  it.each([
    ['production', undefined, undefined, true],
    ['production', 'false', undefined, true],
    ['production', 'true', 'false', false],
    ['test', 'true', undefined, false],
    ['test', undefined, undefined, false],
    ['development', 'true', undefined, true],
    ['development', undefined, undefined, false],
    ['development', 'false', undefined, false],
  ])(
    'política do seed manga: NODE_ENV=%s WATCHTOWER_ENABLED=%s WT_MANGA_ENABLED=%s',
    async (nodeEnv, watchtower, mangaFlag, expected) => {
      process.env.NODE_ENV = nodeEnv;
      if (watchtower === undefined) delete process.env.WATCHTOWER_ENABLED;
      else process.env.WATCHTOWER_ENABLED = watchtower;
      if (mangaFlag === undefined) delete process.env.WT_MANGA_ENABLED;
      else process.env.WT_MANGA_ENABLED = mangaFlag;
      await scheduler.mangaTick();
      expect(m.mangaSync.execute).toHaveBeenCalledTimes(expected ? 1 : 0);
    },
  );

  it('absorve falhas na sincronização manga', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    let release!: () => void;
    m.mangaSync.execute.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({});
        }),
    );
    const first = scheduler.syncManga('boot');
    release();
    await first;
    m.mangaSync.execute.mockRejectedValueOnce(new Error('failed'));
    await expect(scheduler.syncManga('tick')).resolves.toBeUndefined();
  });

  it('repara capas periodicamente quando Watchtower está habilitado', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';

    await scheduler.repairMissingCovers();

    expect(m.coverRepair.sweep).toHaveBeenCalledTimes(1);
  });

  it('não roda reparo de capas quando Watchtower está desabilitado', async () => {
    process.env.WATCHTOWER_ENABLED = 'false';

    await scheduler.repairMissingCovers();

    expect(m.coverRepair.sweep).not.toHaveBeenCalled();
  });

  it('absorve falha do reparo de capas para manter o scheduler ativo', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    m.coverRepair.sweep.mockRejectedValue(new Error('API indisponível'));

    await expect(scheduler.repairMissingCovers()).resolves.toBeUndefined();
  });

  it('aquece episódios ao iniciar sem depender do cron das 03h', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    process.env.WT_REPAIR_ENABLED = 'true';
    await (scheduler as any).enqueueStartupJobs();
    expect(m.repair.sweep).toHaveBeenCalledTimes(1);
  });

  it('respeita WT_REPAIR_ENABLED=false também na inicialização', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    process.env.WT_REPAIR_ENABLED = 'false';
    await (scheduler as any).enqueueStartupJobs();
    expect(m.repair.sweep).not.toHaveBeenCalled();
  });

  it('tick processa batch quando enabled', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    const fakeJobs = [
      { id: 'j1', type: 'EXTRACT_EPISODE', payload: {}, status: 'RUNNING' },
      { id: 'j2', type: 'CHECK_RELEASES', payload: {}, status: 'RUNNING' },
      { id: 'j3', type: 'SCAN_CATALOG', payload: {}, status: 'RUNNING' },
      { id: 'j4', type: 'EXTRACT_EPISODE', payload: {}, status: 'RUNNING' },
    ];
    m.jobs.claimBatch.mockResolvedValueOnce(fakeJobs as any);
    await scheduler.tick();
    const concurrency = Number(process.env.MAX_CONCURRENT_SCRAPES ?? 2);
    const batchSize = Number(process.env.WT_TICK_BATCH ?? 20);
    const size = Math.min(
      Number.isInteger(concurrency) && concurrency > 0 ? concurrency : 2,
      batchSize,
    );
    expect(m.jobs.claimBatch).toHaveBeenCalledWith(size, expect.anything());
    expect(m.worker.process).toHaveBeenCalledTimes(4);
    expect(m.worker.process).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'CHECK_RELEASES' }),
      expect.any(AbortSignal),
    );
    expect(m.worker.process).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'SCAN_CATALOG' }),
      expect.any(AbortSignal),
    );
  });

  it('cleanupJobs delega para jobs.cleanupOldJobs quando habilitado', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    await scheduler.cleanupJobs();
    expect(m.jobs.cleanupOldJobs).toHaveBeenCalledTimes(1);
  });

  it('tick só faz claim de MANUAL_URGENT (priority <= 20) quando fila está pausada', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    m.jobs.isPaused.mockResolvedValueOnce(true);
    await scheduler.tick();
    expect(m.jobs.claimBatch).toHaveBeenCalledWith(
      expect.any(Number),
      expect.anything(),
      { maxPriority: 20 },
    );
  });

  it('tick libera slot individualmente sem esperar job lento', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    let releaseSlow: () => void = () => {};
    m.worker.process.mockImplementation((async (job: any) => {
      if (job.id === 'slow') {
        await new Promise<void>((r) => {
          releaseSlow = r;
        });
      }
    }) as any);
    m.jobs.claimBatch.mockResolvedValueOnce([
      { id: 'slow', type: 'EXTRACT_EPISODE', payload: {}, status: 'RUNNING' },
      { id: 'fast', type: 'EXTRACT_EPISODE', payload: {}, status: 'RUNNING' },
    ] as any);

    await scheduler.tick();
    await new Promise((r) => setImmediate(r));
    expect((scheduler as any).activeSlots.size).toBe(1);

    releaseSlow();
    await new Promise((r) => setImmediate(r));
    expect((scheduler as any).activeSlots.size).toBe(0);
  });

  it('tick não espera jobs de descoberta lentos', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    let releaseControl: () => void = () => {};
    const controlGate = new Promise<void>((r) => {
      releaseControl = r;
    });
    m.worker.process.mockImplementation((async (job: any) => {
      if (job.type === 'CHECK_RELEASES' || job.type === 'SCAN_CATALOG')
        await controlGate;
    }) as any);
    m.jobs.claimBatch.mockResolvedValueOnce([
      { id: 'j1', type: 'EXTRACT_EPISODE', payload: {}, status: 'RUNNING' },
      { id: 'j2', type: 'CHECK_RELEASES', payload: {}, status: 'RUNNING' },
      { id: 'j3', type: 'SCAN_CATALOG', payload: {}, status: 'RUNNING' },
    ] as any);

    // Scrapes continuam sem esperar scans e controles de descoberta.
    await scheduler.tick();
    expect(m.worker.process).toHaveBeenCalledTimes(3);

    releaseControl();
    await controlGate;
  });

  it('tick não overlap quando running=true', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    (scheduler as any).running = true;
    await scheduler.tick();
    expect(m.jobs.claimBatch).not.toHaveBeenCalled();
  });

  it('scheduleReleases enfileira CHECK_RELEASES quando enabled', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    await scheduler.scheduleReleases();
    expect(m.jobs.reapStale).toHaveBeenCalledTimes(1);
    expect(m.jobs.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'CHECK_RELEASES',
        dedupeKey: 'check-releases',
      }),
    );
  });

  it('scheduleReleases não faz nada quando disabled', async () => {
    process.env.WATCHTOWER_ENABLED = 'false';
    await scheduler.scheduleReleases();
    expect(m.jobs.enqueue).not.toHaveBeenCalled();
  });

  it('dailyTasks roda repair + discover + revive quando habilitado', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    process.env.WT_REPAIR_ENABLED = 'true';
    process.env.WT_SEASON_DISCOVERY_ENABLED = 'true';
    await scheduler.dailyTasks();
    expect(m.health.reviveOne).toHaveBeenCalledTimes(1);
    expect(m.repair.sweep).toHaveBeenCalledTimes(1);
    expect(m.jobs.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'DISCOVER_SEASON' }),
    );
  });

  it('dailyTasks pula repair quando WT_REPAIR_ENABLED=false', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    process.env.WT_REPAIR_ENABLED = 'false';
    await scheduler.dailyTasks();
    expect(m.repair.sweep).not.toHaveBeenCalled();
  });

  it('dailyTasks pula discover quando WT_SEASON_DISCOVERY_ENABLED=false', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    process.env.WT_SEASON_DISCOVERY_ENABLED = 'false';
    await scheduler.dailyTasks();
    expect(m.jobs.enqueue).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'DISCOVER_SEASON' }),
    );
  });

  it('dailyTasks enfileira backfill + sync de horários só com flags opt-in=true', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    process.env.WT_BACKFILL_ENABLED = 'true';
    process.env.WT_SCHEDULE_SYNC_ENABLED = 'true';
    await scheduler.dailyTasks();
    expect(m.jobs.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'BACKFILL_ANILIST' }),
    );
    expect(m.jobs.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'SYNC_SCHEDULES' }),
    );
  });

  it('dailyTasks NÃO enfileira backfill/sync sem flags (opt-in — nunca roda sozinho)', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    await scheduler.dailyTasks();
    expect(m.jobs.enqueue).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'BACKFILL_ANILIST' }),
    );
    expect(m.jobs.enqueue).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'SYNC_SCHEDULES' }),
    );
  });

  it('dailyTasks pula backfill quando WT_BACKFILL_ENABLED=false', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    process.env.WT_BACKFILL_ENABLED = 'false';
    await scheduler.dailyTasks();
    expect(m.jobs.enqueue).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'BACKFILL_ANILIST' }),
    );
  });

  it('dailyTasks pula sync de horários quando WT_SCHEDULE_SYNC_ENABLED=false', async () => {
    process.env.WATCHTOWER_ENABLED = 'true';
    process.env.WT_SCHEDULE_SYNC_ENABLED = 'false';
    await scheduler.dailyTasks();
    expect(m.jobs.enqueue).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'SYNC_SCHEDULES' }),
    );
  });
});
