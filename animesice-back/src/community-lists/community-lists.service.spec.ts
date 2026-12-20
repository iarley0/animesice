import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { CommunityListsService } from './community-lists.service';

const list = {
  id: '1',
  ownerId: 'owner',
  isPublic: false,
  isCollaborative: true,
  collaborators: [{ userId: 'editor' }],
};
const prisma = {
  communityList: {
    findUnique: jest.fn().mockResolvedValue(list),
    update: jest.fn(),
  },
  communityListCollaborator: {
    findMany: jest.fn().mockResolvedValue(list.collaborators),
  },
  communityListItem: {
    findMany: jest.fn().mockResolvedValue([{ id: 'a' }, { id: 'b' }]),
  },
  user: {
    findUnique: jest.fn().mockResolvedValue(null),
  },
};
const service = new CommunityListsService(
  prisma as unknown as PrismaService,
  { create: jest.fn() } as any,
);
it('hides private lists', async () => {
  await expect(service.getBySlug('test', 'other')).rejects.toThrow(
    NotFoundException,
  );
});
it('reserves visibility for the owner', async () => {
  await expect(
    service.update('editor', 'test', { isPublic: true }),
  ).rejects.toThrow(ForbiddenException);
});
it.each([['a'], ['a', 'a'], ['b', 'foreign']])(
  'rejects invalid order %s',
  async (...ids) => {
    await expect(service.reorderItems('editor', 'test', ids)).rejects.toThrow(
      BadRequestException,
    );
  },
);
it('normalizes collaborator userName before lookup', async () => {
  await expect(
    service.addCollaborator('owner', 'test', '  Alice_Dev  '),
  ).rejects.toThrow(NotFoundException);
  expect(prisma.user.findUnique).toHaveBeenCalledWith({
    where: { userName: 'alice_dev' },
    select: { id: true },
  });
});
