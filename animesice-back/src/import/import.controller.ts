import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { ImportRequestDto, ImportUploadDto } from './import.dto';
import { ImportService } from './import.service';

@ApiTags('import')
@ApiBearerAuth('JWT-auth')
@Controller('import')
@UseGuards(JwtAuthGuard)
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Importar lista MAL/AniList por payload inline ou username público',
  })
  @ApiResponse({ status: 200, description: 'Resumo da importação' })
  importList(@Req() req: AuthenticatedRequest, @Body() dto: ImportRequestDto) {
    return this.importService.importFromRequest(req.user.id, dto);
  }

  @Post('upload')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  @ApiOperation({
    summary: 'Importar arquivo MAL XML ou AniList JSON',
  })
  @ApiResponse({ status: 200, description: 'Resumo da importação' })
  importUpload(
    @Req() req: AuthenticatedRequest,
    @Body() dto: ImportUploadDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Envie um arquivo XML ou JSON válido.');
    }
    return this.importService.importFromFile(
      req.user.id,
      dto.source,
      dto.destination,
      dto.listSlug,
      file.buffer,
    );
  }
}
