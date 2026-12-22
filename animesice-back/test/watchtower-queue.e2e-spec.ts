import { JobsService } from '@/watchtower/jobs.service';
import { JOB_TYPE } from '@/watchtower/watchtower.types';
import { getPrismaService } from './setup/e2e.setup';

describe('Watchtower queue concurrency (e2e)', () => {
  it('respects the repair backlog cap while holding the PostgreSQL lock', async () => {
    const prisma = getPrismaService();
    const jobs = new JobsService(prisma);
    const dedupeKey = crypto.randomUUID();
    const repair = { type: JOB_TYPE.REPAIR_EPISODE, dedupeKey, payload: {} };
    const pending = await prisma.watchtowerJob.count({
      where: { type: repair.type, status: { in: ['PENDING', 'RUNNING'] } },
    });
    try {
      await expect(jobs.enqueueMany([repair], pending)).resolves.toEqual([]);
      await expect(jobs.enqueueMany([repair], pending + 1)).resolves.toEqual([
        dedupeKey,
      ]);
    } finally {
      await prisma.watchtowerJob.deleteMany({ where: { dedupeKey } });
    }
  });

  it.each([
    {
      scrapeAge: 10,
      controlAge: 15,
      controlStatus: 'RUNNING',
      scrapeStatus: 'PENDING',
    },
    {
      scrapeAge: 15,
      controlAge: 10,
      controlStatus: 'PENDING',
      scrapeStatus: 'RUNNING',
    },
  ])(
    'recovers stale jobs using individual leases ($scrapeAge/$controlAge minutes)',
    async ({ scrapeAge, controlAge, controlStatus, scrapeStatus }) => {
      const prisma = getPrismaService();
      const jobs = new JobsService(prisma);
      const dedupeKey = crypto.randomUUID();
      const lockedAt = new Date(Date.now() - 12 * 60_000);
      const types = [JOB_TYPE.CHECK_RELEASES, JOB_TYPE.EXTRACT_EPISODE];
      try {
        await prisma.watchtowerJob.createMany({
          data: types.map((type) => ({
            type,
            dedupeKey,
            payload: {},
            status: 'RUNNING',
            lockedAt,
          })),
        });
        await jobs.reapStale(scrapeAge * 60_000, controlAge * 60_000);
        const rows = await prisma.watchtowerJob.findMany({
          where: { dedupeKey },
          select: { type: true, status: true },
        });
        expect(rows).toEqual(
          expect.arrayContaining([
            { type: JOB_TYPE.CHECK_RELEASES, status: controlStatus },
            { type: JOB_TYPE.EXTRACT_EPISODE, status: scrapeStatus },
          ]),
        );
      } finally {
        await prisma.watchtowerJob.deleteMany({ where: { dedupeKey } });
      }
    },
  );
  it('serializes concurrent catalog claims across transactions', async () => {
    const prisma = getPrismaService();
    const jobs = new JobsService(prisma);
    const suffix = crypto.randomUUID();
    const keys = [
      `catalog-concurrency:${suffix}:1`,
      `catalog-concurrency:${suffix}:2`,
    ];

    expect(
      await prisma.watchtowerJob.count({
        where: { type: JOB_TYPE.SCAN_CATALOG, status: 'RUNNING' },
      }),
    ).toBe(0);

    try {
      await Promise.all(
        keys.map((dedupeKey) =>
          jobs.enqueue({
            type: JOB_TYPE.SCAN_CATALOG,
            dedupeKey,
            payload: {},
            priority: 1,
          }),
        ),
      );

      const batches = await Promise.all([
        jobs.claimBatch(1),
        jobs.claimBatch(1),
      ]);
      const claimedScans = batches
        .flat()
        .filter((job) => job.type === JOB_TYPE.SCAN_CATALOG);
      const runningScans = await prisma.watchtowerJob.count({
        where: { type: JOB_TYPE.SCAN_CATALOG, status: 'RUNNING' },
      });

      expect(claimedScans).toHaveLength(1);
      expect(runningScans).toBe(1);
    } finally {
      await prisma.watchtowerJob.deleteMany({
        where: { type: JOB_TYPE.SCAN_CATALOG, dedupeKey: { in: keys } },
      });
    }
  });
});
