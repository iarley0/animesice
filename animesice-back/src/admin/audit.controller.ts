import {
  Controller,
  Get,
  UseGuards,
  Query,
  HttpCode,
  HttpStatus,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { RolesGuard } from '@/auth/roles.guard';
import { Roles } from '@/auth/roles.decorators';
import { AuditService } from '@/common/services/audit.service';
import { Audit } from '@/auth/decorators/audit.decorator';

@ApiTags('admin')
@Controller('admin/audit')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('JWT-auth')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('sensitive-access')
  @UseGuards(RolesGuard)
  @Roles('SUPERADMIN')
  @Audit('VIEW_AUDIT_LOGS', 'AdminAuditLog')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Ver logs de acesso a dados sensíveis (últimos 7 dias)',
  })
  @ApiResponse({
    status: 200,
    description: 'Logs de auditoria retornados',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          action: { type: 'string' },
          resourceType: { type: 'string' },
          admin: {
            type: 'object',
            properties: {
              email: { type: 'string' },
              role: { type: 'string' },
            },
          },
          ipAddress: { type: 'string' },
          createdAt: { type: 'string' },
        },
      },
    },
  })
  async getSensitiveDataAccess(
    @Query('resourceType') resourceType: string = 'User',
    @Query('days') days: string = '7',
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const daysNum = Math.min(parseInt(days) || 7, 90);
    const parsedLimit = limit ? parseInt(limit, 10) : undefined;
    const effectiveLimit =
      parsedLimit && Number.isFinite(parsedLimit)
        ? Math.min(Math.max(parsedLimit, 1), 500)
        : 500;
    const logs =
      parsedLimit || cursor
        ? await this.auditService.getSensitiveDataAccess(
            resourceType,
            daysNum,
            { limit: effectiveLimit, cursor },
          )
        : await this.auditService.getSensitiveDataAccess(resourceType, daysNum);
    if (res && logs.length >= effectiveLimit) {
      const last = logs[logs.length - 1];
      res.setHeader('X-Audit-Truncated', 'true');
      if (last?.id) res.setHeader('X-Next-Cursor', last.id);
    }
    return logs;
  }

  @Get('mutations')
  @UseGuards(RolesGuard)
  @Roles('SUPERADMIN')
  @Audit('VIEW_AUDIT_LOGS', 'AdminAuditLog')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Ver logs de mutações administrativas (CRUD, import, upload)',
  })
  @ApiResponse({
    status: 200,
    description: 'Logs de mutações retornados',
  })
  async getMutationLogs(
    @Query('days') days: string = '7',
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const daysNum = Math.min(parseInt(days) || 7, 90);
    const parsedLimit = limit ? parseInt(limit, 10) : undefined;
    const effectiveLimit =
      parsedLimit && Number.isFinite(parsedLimit)
        ? Math.min(Math.max(parsedLimit, 1), 500)
        : 500;
    const logs =
      parsedLimit || cursor
        ? await this.auditService.getMutationLogs(daysNum, {
            limit: effectiveLimit,
            cursor,
          })
        : await this.auditService.getMutationLogs(daysNum);
    if (res && logs.length >= effectiveLimit) {
      const last = logs[logs.length - 1];
      res.setHeader('X-Audit-Truncated', 'true');
      if (last?.id) res.setHeader('X-Next-Cursor', last.id);
    }
    return logs;
  }
}
