import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { Request } from 'express';

const READ_ACTIONS = [
  'LIST_USERS',
  'VIEW_USER',
  'LIST_EMAILS',
  'VIEW_AUDIT_LOGS',
  'VIEW_EPISODE',
];

export interface AuditLogInput {
  adminId: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  ipAddress: string;
  userAgent?: string;
  status?: 'SUCCESS' | 'FAILED';
  errorMessage?: string;
  dataAccessed?: number;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(input: AuditLogInput): Promise<void> {
    try {
      await this.prisma.adminAuditLog.create({
        data: {
          adminId: input.adminId,
          action: input.action,
          resourceType: input.resourceType,
          resourceId: input.resourceId,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          status: input.status || 'SUCCESS',
          errorMessage: input.errorMessage,
          dataAccessed: input.dataAccessed,
        },
      });
    } catch (error) {
      console.error('Failed to log audit:', error);
      // Não lance erro - auditoria não deve quebrar a aplicação
    }
  }

  async logRequest(
    adminId: string,
    action: string,
    resourceType: string,
    req: Request,
    resourceId?: string,
    dataAccessed?: number,
  ): Promise<void> {
    const ipAddress = this.getClientIp(req);
    const userAgent = req.get('user-agent');

    await this.log({
      adminId,
      action,
      resourceType,
      resourceId,
      ipAddress,
      userAgent,
      dataAccessed,
    });
  }

  async logError(
    adminId: string,
    action: string,
    resourceType: string,
    req: Request,
    error: Error,
    resourceId?: string,
  ): Promise<void> {
    const ipAddress = this.getClientIp(req);
    const userAgent = req.get('user-agent');

    await this.log({
      adminId,
      action,
      resourceType,
      resourceId,
      ipAddress,
      userAgent,
      status: 'FAILED',
      errorMessage: error.message.slice(0, 500),
    });
  }

  private getClientIp(req: Request): string {
    // Alinha com o limitador: confia apenas no req.ip resolvido pelo Express
    // segundo `trust proxy`, evitando spoofing direto via X-Forwarded-For.
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  }

  async getAdminActivity(adminId: string, limit: number = 50) {
    return this.prisma.adminAuditLog.findMany({
      where: { adminId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async getSensitiveDataAccess(
    resourceType: string = 'User',
    days: number = 7,
    options?: { limit?: number; cursor?: string },
  ) {
    const since = new Date();
    since.setDate(since.getDate() - days);
    const take = Math.min(Math.max(options?.limit ?? 500, 1), 500);

    return this.prisma.adminAuditLog.findMany({
      where: {
        resourceType,
        createdAt: { gte: since },
        action: {
          in: READ_ACTIONS,
        },
      },
      include: {
        admin: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(options?.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
      take,
    });
  }

  async getMutationLogs(
    days: number = 7,
    options?: { limit?: number; cursor?: string },
  ) {
    const since = new Date();
    since.setDate(since.getDate() - days);
    const take = Math.min(Math.max(options?.limit ?? 500, 1), 500);

    return this.prisma.adminAuditLog.findMany({
      where: {
        createdAt: { gte: since },
        action: {
          notIn: READ_ACTIONS,
        },
      },
      include: {
        admin: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(options?.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
      take,
    });
  }
}
