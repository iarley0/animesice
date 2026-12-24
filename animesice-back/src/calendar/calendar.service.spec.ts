import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { CalendarService, convertWeeklySlot } from './calendar.service';

describe('convertWeeklySlot', () => {
  it('shifts late-night America/Sao_Paulo slot into next weekday in Asia/Tokyo', () => {
    // Sunday 22:00 BRT (UTC-3) -> Monday 10:00 JST (UTC+9)
    const converted = convertWeeklySlot(
      0,
      '22:00',
      'America/Sao_Paulo',
      'Asia/Tokyo',
    );
    expect(converted).toEqual({ dayOfWeek: 1, time: '10:00' });
  });

  it('keeps slot unchanged when source and target timezones match', () => {
    expect(
      convertWeeklySlot(3, '18:30', 'America/Sao_Paulo', 'America/Sao_Paulo'),
    ).toEqual({ dayOfWeek: 3, time: '18:30' });
  });
});

describe('CalendarService', () => {
  function makePrisma() {
    return {
      user: {
        findUnique: jest.fn().mockResolvedValue({ timezone: 'UTC' }),
      },
      favorite: {
        findMany: jest.fn().mockResolvedValue([{ animeId: 'a1' }]),
      },
      communityListItem: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([{ animeId: 'a1' }]) // owned
          .mockResolvedValueOnce([{ animeId: 'a2' }]), // saved
      },
      animeSchedule: {
        findMany: jest.fn().mockResolvedValue([
          {
            animeId: 'a1',
            dayOfWeek: 1,
            time: '22:00', // Monday 22:00 BRT -> Tuesday 01:00 UTC
            anime: {
              id: 'a1',
              slug: 'show-1',
              title: 'Show One',
              coverImage: null,
              status: 'LANCAMENTO',
            },
          },
          {
            animeId: 'a2',
            dayOfWeek: 1,
            time: '15:00', // Monday 15:00 BRT -> Monday 18:00 UTC
            anime: {
              id: 'a2',
              slug: 'show-2',
              title: 'Show Two',
              coverImage: null,
              status: 'LANCAMENTO',
            },
          },
        ]),
      },
    };
  }

  it('groups favorites and saved/owned lists by weekday in user timezone', async () => {
    const prisma = makePrisma();
    const svc = new CalendarService(prisma as unknown as PrismaService);

    const res = await svc.getMyCalendar('u1');
    expect(res.timezone).toBe('UTC');
    expect(res.total).toBe(2);
    expect(res.days[1]).toHaveLength(1);
    expect(res.days[1]?.[0]).toMatchObject({
      animeId: 'a2',
      time: '18:00',
      sources: ['saved-list'],
    });
    expect(res.days[2]).toHaveLength(1);
    expect(res.days[2]?.[0]).toMatchObject({
      animeId: 'a1',
      time: '01:00',
      sources: ['favorites', 'owned-list'],
    });
    // Ensure saved lists enforce visibility rules (public, owner, or collaborator)
    expect(prisma.communityListItem.findMany).toHaveBeenNthCalledWith(2, {
      where: {
        list: {
          saves: { some: { userId: 'u1' } },
          OR: [
            { isPublic: true },
            { ownerId: 'u1' },
            { collaborators: { some: { userId: 'u1' } } },
          ],
        },
      },
      select: { animeId: true },
    });
  });

  it('rejects invalid timezone override', async () => {
    const prisma = makePrisma();
    const svc = new CalendarService(prisma as unknown as PrismaService);

    await expect(svc.getMyCalendar('u1', 'Mars/Olympus')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('returns empty days when user has no favorites or lists', async () => {
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      favorite: { findMany: jest.fn().mockResolvedValue([]) },
      communityListItem: { findMany: jest.fn().mockResolvedValue([]) },
      animeSchedule: { findMany: jest.fn() },
    };
    const svc = new CalendarService(prisma as unknown as PrismaService);
    const res = await svc.getMyCalendar('u1');
    expect(res.total).toBe(0);
    expect(prisma.animeSchedule.findMany).not.toHaveBeenCalled();
  });

  it('handles null and invalid times in convertWeeklySlot and sorting', async () => {
    expect(convertWeeklySlot(2, null, 'America/Sao_Paulo', 'UTC')).toEqual({
      dayOfWeek: 2,
      time: null,
    });
    expect(convertWeeklySlot(2, '99:99', 'America/Sao_Paulo', 'UTC')).toEqual({
      dayOfWeek: 2,
      time: '99:99',
    });

    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue({ timezone: 'bad/tz' }) },
      favorite: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { animeId: 'a1' },
            { animeId: 'a2' },
            { animeId: 'a3' },
          ]),
      },
      communityListItem: { findMany: jest.fn().mockResolvedValue([]) },
      animeSchedule: {
        findMany: jest.fn().mockResolvedValue([
          {
            animeId: 'a1',
            dayOfWeek: 0,
            time: null,
            anime: {
              id: 'a1',
              slug: 's1',
              title: 'B',
              coverImage: null,
              status: 'LANCAMENTO',
            },
          },
          {
            animeId: 'a2',
            dayOfWeek: 0,
            time: null,
            anime: {
              id: 'a2',
              slug: 's2',
              title: 'A',
              coverImage: null,
              status: 'LANCAMENTO',
            },
          },
          {
            animeId: 'a3',
            dayOfWeek: 0,
            time: '12:00',
            anime: {
              id: 'a3',
              slug: 's3',
              title: 'C',
              coverImage: null,
              status: 'LANCAMENTO',
            },
          },
        ]),
      },
    };
    const svc = new CalendarService(prisma as unknown as PrismaService);
    const res = await svc.getMyCalendar('u1');
    expect(res.days[0]?.map((i) => i.title)).toEqual(['C', 'A', 'B']);
  });
});
