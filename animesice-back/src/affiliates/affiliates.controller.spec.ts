import 'reflect-metadata';
import { GUARDS_METADATA, HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { HttpStatus } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { RolesGuard } from '@/auth/roles.guard';
import { ROLES_KEY } from '@/auth/roles.decorators';
import {
  AdminAffiliatesController,
  AffiliatesController,
} from './affiliates.controller';
import { AffiliatesService } from './affiliates.service';

describe('AffiliatesController & AdminAffiliatesController', () => {
  let publicCtrl: AffiliatesController;
  let adminCtrl: AdminAffiliatesController;

  const mockService = {
    getPublicOffers: jest.fn(),
    trackClick: jest.fn(),
    listAdmin: jest.fn(),
    getAdminStats: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AffiliatesController, AdminAffiliatesController],
      providers: [{ provide: AffiliatesService, useValue: mockService }],
    }).compile();

    publicCtrl = module.get(AffiliatesController);
    adminCtrl = module.get(AdminAffiliatesController);
  });

  it('protects all AdminAffiliatesController routes with JwtAuthGuard, RolesGuard, and ADMIN/SUPERADMIN roles', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      AdminAffiliatesController,
    ) as unknown[];
    const roles = Reflect.getMetadata(
      ROLES_KEY,
      AdminAffiliatesController,
    ) as string[];

    expect(guards).toEqual([JwtAuthGuard, RolesGuard]);
    expect(roles).toEqual(['ADMIN', 'SUPERADMIN']);
  });

  it('returns HTTP 204 for DELETE /admin/affiliates/:id and POST /affiliates/:id/click', () => {
    const deleteCode = Reflect.getMetadata(
      HTTP_CODE_METADATA,
      AdminAffiliatesController.prototype.remove,
    ) as number;
    const clickCode = Reflect.getMetadata(
      HTTP_CODE_METADATA,
      AffiliatesController.prototype.trackClick,
    ) as number;

    expect(deleteCode).toBe(HttpStatus.NO_CONTENT);
    expect(clickCode).toBe(HttpStatus.NO_CONTENT);
  });

  it('delegates public and admin endpoints to AffiliatesService', async () => {
    mockService.getPublicOffers.mockResolvedValue([]);
    mockService.trackClick.mockResolvedValue(undefined);
    mockService.listAdmin.mockResolvedValue({ data: [], meta: {} });
    mockService.getAdminStats.mockResolvedValue({ total: 0 });
    mockService.create.mockResolvedValue({ id: '1' });
    mockService.update.mockResolvedValue({ id: '1' });
    mockService.remove.mockResolvedValue(undefined);

    await publicCtrl.getPublic({ limit: 1 });
    await publicCtrl.trackClick('id-1');
    await adminCtrl.listAdmin({ page: 1, pageSize: 20 });
    await adminCtrl.getStats();
    await adminCtrl.create({} as never);
    await adminCtrl.update('id-1', {});
    await adminCtrl.remove('id-1');

    expect(mockService.getPublicOffers).toHaveBeenCalledWith({ limit: 1 });
    expect(mockService.trackClick).toHaveBeenCalledWith('id-1');
    expect(mockService.listAdmin).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
    });
    expect(mockService.getAdminStats).toHaveBeenCalled();
    expect(mockService.create).toHaveBeenCalled();
    expect(mockService.update).toHaveBeenCalledWith('id-1', {});
    expect(mockService.remove).toHaveBeenCalledWith('id-1');
  });
});
