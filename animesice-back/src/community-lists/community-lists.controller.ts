import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '@/auth/optional-jwt-auth.guard';
import type { AuthenticatedRequest } from '@/common/interfaces/request.interface';
import { CommunityListsService } from './community-lists.service';
import {
  AddCommunityListItemDto,
  CreateCommunityListDto,
  ReorderCommunityListItemsDto,
  UpdateCommunityListDto,
  UpdateCommunityListItemDto,
  AddCommunityListCollaboratorDto,
} from './dto/community-list.dto';

@ApiTags('community-lists')
@Controller('community-lists')
export class CommunityListsController {
  constructor(private readonly service: CommunityListsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar listas públicas da comunidade' })
  list(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sort') sort?: string,
    @Query('q') q?: string,
    @Query('tag') tag?: string,
    @Query('type') type?: string,
    @Query('author') author?: string,
  ) {
    return this.service.listPublic({ page, limit, sort, q, tag, type, author });
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Listar minhas listas' })
  mine(
    @Req() req: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.myLists(
      req.user.id,
      parseInt(page ?? '1', 10) || 1,
      parseInt(limit ?? '20', 10) || 20,
    );
  }

  @Get('user/:userName')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Listar listas públicas de um usuário' })
  byUser(
    @Param('userName') userName: string,
    @Req() req: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listByUser(
      userName,
      req.user?.id,
      parseInt(page ?? '1', 10) || 1,
      parseInt(limit ?? '20', 10) || 20,
    );
  }

  @Get(':slug')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Obter lista por slug' })
  getBySlug(
    @Param('slug') slug: string,
    @Req() req: AuthenticatedRequest,
    @Query('sort') sort?: string,
  ) {
    return this.service.getBySlug(
      slug,
      req.user?.id,
      sort,
      req.user?.id ?? req.ip,
    );
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Criar lista' })
  create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateCommunityListDto,
  ) {
    return this.service.create(req.user.id, dto);
  }

  @Patch(':slug')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Atualizar lista' })
  update(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: UpdateCommunityListDto,
  ) {
    return this.service.update(req.user.id, slug, dto);
  }

  @Delete(':slug')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Excluir lista' })
  remove(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    return this.service.remove(req.user.id, slug);
  }

  @Post(':slug/items')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Adicionar item na lista' })
  addItem(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: AddCommunityListItemDto,
  ) {
    return this.service.addItem(req.user.id, slug, dto);
  }

  @Patch(':slug/items/:itemId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Atualizar item da lista' })
  updateItem(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateCommunityListItemDto,
  ) {
    return this.service.updateItem(req.user.id, slug, itemId, dto);
  }

  @Delete(':slug/items/:itemId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Remover item da lista' })
  removeItem(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Param('itemId') itemId: string,
  ) {
    return this.service.removeItem(req.user.id, slug, itemId);
  }

  @Post(':slug/reorder')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Reordenar itens da lista' })
  reorder(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: ReorderCommunityListItemsDto,
  ) {
    return this.service.reorderItems(req.user.id, slug, dto.itemIds);
  }

  @Post(':slug/collaborators')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Adicionar colaborador à lista' })
  addCollaborator(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() dto: AddCommunityListCollaboratorDto,
  ) {
    return this.service.addCollaborator(req.user.id, slug, dto.userName);
  }

  @Delete(':slug/collaborators/:userId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Remover colaborador da lista' })
  removeCollaborator(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Param('userId') userId: string,
  ) {
    return this.service.removeCollaborator(req.user.id, slug, userId);
  }

  @Post(':slug/like')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Curtir/descurtir lista' })
  toggleLike(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    return this.service.toggleLike(req.user.id, slug);
  }

  @Post(':slug/save')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Salvar/remover lista' })
  toggleSave(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    return this.service.toggleSave(req.user.id, slug);
  }

  @Put(':slug/like')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Curtir lista (idempotente)' })
  likeList(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    return this.service.likeList(req.user.id, slug);
  }

  @Delete(':slug/like')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Descurtir lista (idempotente)' })
  unlikeList(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    return this.service.unlikeList(req.user.id, slug);
  }

  @Put(':slug/save')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Salvar lista (idempotente)' })
  saveList(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    return this.service.saveList(req.user.id, slug);
  }

  @Delete(':slug/save')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Remover lista dos salvos (idempotente)' })
  unsaveList(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    return this.service.unsaveList(req.user.id, slug);
  }
}
