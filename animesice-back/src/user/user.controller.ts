import {
  Controller,
  Get,
  Post,
  Delete,
  UseGuards,
  UseInterceptors,
  Req,
  Query,
  Body,
  Param,
  UploadedFile,
  HttpCode,
  HttpStatus,
  BadRequestException,
  ForbiddenException,
  PayloadTooLargeException,
  Header,
  Res,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import {
  ApiTags,
  ApiBearerAuth,
  ApiResponse,
  ApiOperation,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import { IsString, IsOptional, MaxLength, Matches } from 'class-validator';
import { UserService } from '@/user/user.service';
import { ApiGetUserMe } from '@/user/swagger/user.get.me.swagger';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { RolesGuard } from '@/auth/roles.guard';
import { Roles } from '@/auth/roles.decorators';
import { Audit } from '@/auth/decorators/audit.decorator';
import { ApiFindAllUsers } from '@/user/swagger/user.get.findAll.swagger';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  parsePageParam,
} from '@/common/constants';
import {
  ALLOWED_IMAGE_MIMETYPES,
  ALLOWED_VIP_ANIMATED_MIMETYPES,
  AvatarService,
  MAX_AVATAR_BYTES,
  MAX_PROFILE_COVER_BYTES,
  MAX_VIP_ANIMATED_BYTES,
} from '@/upload/avatar.service';
import { backendOrigin } from '@/common/backend-origin';
import { AuthService } from '@/auth/auth.service';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import type { Response } from 'express';

const ALLOWED_MEDIA_MIMETYPES = [
  ...ALLOWED_IMAGE_MIMETYPES,
  ...ALLOWED_VIP_ANIMATED_MIMETYPES,
];

const MEDIA_UPLOAD_MULTER_OPTIONS = {
  limits: { fileSize: MAX_VIP_ANIMATED_BYTES },
  fileFilter: (
    _req: unknown,
    file: { mimetype?: string },
    cb: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    const mime = file.mimetype?.toLowerCase() ?? '';
    if (!ALLOWED_MEDIA_MIMETYPES.includes(mime)) {
      cb(
        new BadRequestException(
          'Tipo de arquivo inválido. Aceitos: JPG, PNG, GIF, WebP.',
        ),
        false,
      );
      return;
    }
    cb(null, true);
  },
};

class UpdateProfileMetaDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  avatar?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/^[a-zA-Z0-9_@/.:-]*$/, {
    message: 'MyAnimeList inválido: use apenas letras, números, _ ou -.',
  })
  myAnimeList?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9_-]{3,20}$/, {
    message:
      'Apelido deve ter entre 3 e 20 caracteres e usar apenas letras minúsculas, números, _ ou -.',
  })
  userName?: string;
}

@ApiTags('user')
@Controller('user')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('JWT-auth')
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly avatars: AvatarService,
    private readonly config: ConfigService,
    private readonly authService: AuthService,
  ) {}

  private get trustProxy(): boolean {
    return this.config.get<string>('TRUST_PROXY') === 'true';
  }

  private get apiPrefix(): string {
    return (this.config.get<string>('API_PREFIX') ?? 'api').replace(
      /^\/|\/$/g,
      '',
    );
  }

  private async prepareMediaUpload(
    userId: string,
    file: Express.Multer.File | undefined,
    maxStaticBytes: number,
    maxAnimatedWidth: number,
    maxAnimatedHeight: number,
  ): Promise<{ buffer: Buffer; mimetype: string }> {
    if (!file) {
      throw new BadRequestException('Arquivo de imagem não enviado.');
    }

    const mime = file.mimetype?.toLowerCase() ?? '';
    const isAnimated = ALLOWED_VIP_ANIMATED_MIMETYPES.includes(mime);
    const isStatic = ALLOWED_IMAGE_MIMETYPES.includes(mime);
    if (!isAnimated && !isStatic) {
      throw new BadRequestException(
        'Tipo de arquivo inválido. Aceitos: JPG, PNG, GIF, WebP.',
      );
    }

    const size = file.size ?? file.buffer?.byteLength ?? 0;

    if (isAnimated) {
      const isVip = await this.avatars.isPaidVip(userId);
      if (!isVip) {
        throw new ForbiddenException(
          'Avatar e capa animados são exclusivos para assinantes VIP.',
        );
      }
      if (size > MAX_VIP_ANIMATED_BYTES) {
        throw new PayloadTooLargeException('Arquivo excede o limite de 2MB.');
      }
      const processed = await this.avatars.processVipAnimatedMedia(
        file.buffer,
        maxAnimatedWidth,
        maxAnimatedHeight,
      );
      return { buffer: processed.buffer, mimetype: processed.contentType };
    }

    if (size > maxStaticBytes) {
      throw new PayloadTooLargeException('Arquivo excede o limite de 1MB.');
    }

    const processed = await this.avatars.processStaticMedia(
      file.buffer,
      maxStaticBytes,
    );
    return { buffer: processed.buffer, mimetype: processed.contentType };
  }

  @Get()
  @ApiFindAllUsers()
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'SUPERADMIN')
  @Audit('LIST_USERS', 'User')
  findAll(@Query('page') page: string, @Query('limit') limit: string) {
    const pageNumber = parsePageParam(page, DEFAULT_PAGE);
    const limitNumber = parsePageParam(limit, DEFAULT_PAGE_SIZE);

    return this.userService.findAll(pageNumber, limitNumber);
  }

  @Get('me')
  @ApiGetUserMe()
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiResponse({
    status: 200,
    description: 'Perfil do usuário obtido com sucesso',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        email: { type: 'string' },
        name: { type: 'string' },
        role: { type: 'string' },
        avatar: { type: 'string' },
        bio: { type: 'string' },
      },
    },
  })
  @ApiResponse({ status: 500, description: 'Erro desconhecido no servidor' })
  // Rota autenticada e dinâmica: nunca cachear — o Set-Cookie de adfree
  // abaixo é por usuário e não pode vazar/desaparecer via cache compartilhado.
  @Header('Cache-Control', 'private, no-store')
  async getProfile(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const profile = await this.userService.findById(req.user.id);
    // Cookie adfree é só supressão de anúncios no front — nunca autorização.
    this.authService.setAdFreeCookie(res, profile);
    return profile;
  }

  @Get(':id/profile')
  @ApiOperation({ summary: 'Perfil público de um usuário' })
  @ApiResponse({ status: 200, description: 'Perfil público retornado' })
  @ApiResponse({ status: 404, description: 'Usuário não encontrado' })
  getPublicProfile(@Param('id') id: string) {
    return this.userService.getPublicProfile(id);
  }

  @Post('me/profile-meta')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Atualizar avatar e bio do usuário' })
  updateProfileMeta(
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateProfileMetaDto,
  ) {
    return this.userService.updateProfileMeta(req.user.id, dto);
  }

  @Post('me/avatar')
  @HttpCode(HttpStatus.OK)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
      required: ['file'],
    },
  })
  @ApiOperation({
    summary:
      'Upload do avatar do usuário (JPG/PNG até 1MB; VIP: GIF/WebP animado até 2MB)',
  })
  @UseInterceptors(FileInterceptor('file', MEDIA_UPLOAD_MULTER_OPTIONS))
  async uploadAvatar(
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const media = await this.prepareMediaUpload(
      req.user.id,
      file,
      MAX_AVATAR_BYTES,
      256,
      256,
    );
    const path = await this.avatars.save(
      req.user.id,
      media.buffer,
      media.mimetype,
    );
    const avatar = `${backendOrigin(req, this.trustProxy, this.config)}/${this.apiPrefix}${path}?v=${Date.now()}`;

    return this.userService.updateProfileMeta(req.user.id, { avatar });
  }

  @Delete('me/avatar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover avatar do usuário (volta ao fallback)' })
  async deleteAvatar(@Req() req: AuthenticatedRequest) {
    return this.userService.clearAvatar(req.user.id);
  }

  @Post('me/profile-cover')
  @HttpCode(HttpStatus.OK)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOperation({
    summary:
      'Upload da capa do perfil (JPG/PNG até 1MB; VIP: GIF/WebP animado até 2MB)',
  })
  @UseInterceptors(FileInterceptor('file', MEDIA_UPLOAD_MULTER_OPTIONS))
  async uploadProfileCover(
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file: Express.Multer.File,
  ) {
    const media = await this.prepareMediaUpload(
      req.user.id,
      file,
      MAX_PROFILE_COVER_BYTES,
      1200,
      400,
    );
    await this.avatars.saveProfileCover(
      req.user.id,
      media.buffer,
      media.mimetype,
    );
    const path = `/profile-covers/${req.user.id}?v=${Date.now()}`;
    const profileCover = `${backendOrigin(req, this.trustProxy, this.config)}/${this.apiPrefix}${path}`;
    return this.userService.setProfileCover(req.user.id, profileCover);
  }

  @Delete('me/profile-cover')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover a capa personalizada do perfil' })
  async deleteProfileCover(@Req() req: AuthenticatedRequest) {
    await this.avatars.deleteProfileCover(req.user.id);
    return this.userService.setProfileCover(req.user.id, null);
  }
}
