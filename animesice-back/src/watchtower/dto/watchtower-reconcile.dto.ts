import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  Validate,
  ValidateIf,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import {
  ExternalIdentityRelation,
  ExternalMetadataProvider,
  ReconciliationReviewStatus,
} from '@prisma/client';

export const PG_INT4_MAX = 2_147_483_647;
const EXTERNAL_ID_PATTERN = /^[1-9]\d{0,9}$/;

function rawInput({ obj, key }: { obj: Record<string, unknown>; key: string }) {
  return obj[key];
}

function uppercaseIfString({
  obj,
  key,
}: {
  obj: Record<string, unknown>;
  key: string;
}): unknown {
  const value = obj[key];
  return typeof value === 'string' ? value.trim().toUpperCase() : value;
}

function trimIfString({
  obj,
  key,
}: {
  obj: Record<string, unknown>;
  key: string;
}): unknown {
  const value = obj[key];
  return typeof value === 'string' ? value.trim() : value;
}

function parseStrictQueryInt({
  obj,
  key,
}: {
  obj: Record<string, unknown>;
  key: string;
}): unknown {
  const value = obj[key];
  if (value === undefined) return undefined;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) return Number(trimmed);
  }
  return value;
}

@ValidatorConstraint({ name: 'isPositiveExternalId', async: false })
class IsPositiveExternalIdConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    if (!EXTERNAL_ID_PATTERN.test(value)) return false;
    const numeric = Number(value);
    return (
      Number.isSafeInteger(numeric) && numeric >= 1 && numeric <= PG_INT4_MAX
    );
  }

  defaultMessage(): string {
    return `externalId deve ser string numérica positiva entre 1 e ${PG_INT4_MAX}.`;
  }
}

export class ToggleSourceDto {
  @ApiProperty({
    description: 'Desativa (true) ou reativa (false) a fonte de extração.',
  })
  @Transform(rawInput)
  @IsBoolean({ message: 'disabled deve ser booleano (true ou false).' })
  disabled!: boolean;
}

export class RepairSweepDto {
  @ApiPropertyOptional({
    maxLength: 200,
    description: 'Slug opcional de anime para restringir a varredura.',
  })
  @ValidateIf((dto: RepairSweepDto) => dto.slug !== undefined)
  @Transform(trimIfString)
  @IsString({ message: 'slug deve ser texto não vazio.' })
  @MinLength(1)
  @MaxLength(200)
  slug?: string;
}

export class ScanAllDto {
  @ApiPropertyOptional({
    description: 'Força re-scan completo ignorando cooldown.',
  })
  @ValidateIf((dto: ScanAllDto) => dto.force !== undefined)
  @Transform(rawInput)
  @IsBoolean({ message: 'force deve ser booleano (true ou false).' })
  force?: boolean;
}

export class SyncSchedulesDto {
  @ApiPropertyOptional({ description: 'Último anime da página anterior.' })
  @ValidateIf((dto: SyncSchedulesDto) => dto.afterId !== undefined)
  @Transform(trimIfString)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  afterId?: string;
}

export class BackfillAnilistDto {
  @ApiPropertyOptional({
    description:
      'Executa em modo dry-run (shadow): calcula decisões e loga sem gravar no banco.',
  })
  @ValidateIf((dto: BackfillAnilistDto) => dto.dryRun !== undefined)
  @Transform(rawInput)
  @IsBoolean({ message: 'dryRun deve ser booleano (true ou false).' })
  dryRun?: boolean;
}

export class ListReconciliationsQueryDto {
  @ApiPropertyOptional({ enum: ReconciliationReviewStatus })
  @ValidateIf((dto: ListReconciliationsQueryDto) => dto.status !== undefined)
  @Transform(uppercaseIfString)
  @IsEnum(ReconciliationReviewStatus, {
    message: 'status deve ser PENDING, APPROVED ou REJECTED.',
  })
  status?: ReconciliationReviewStatus;

  @ApiPropertyOptional({ enum: ExternalMetadataProvider })
  @ValidateIf((dto: ListReconciliationsQueryDto) => dto.provider !== undefined)
  @Transform(uppercaseIfString)
  @IsEnum(ExternalMetadataProvider, {
    message: 'provider deve ser ANILIST, MAL ou TMDB.',
  })
  provider?: ExternalMetadataProvider;

  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 100000 })
  @ValidateIf((dto: ListReconciliationsQueryDto) => dto.page !== undefined)
  @Transform(parseStrictQueryInt)
  @IsInt({ message: 'page deve ser inteiro positivo.' })
  @Min(1)
  @Max(100_000)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @ValidateIf((dto: ListReconciliationsQueryDto) => dto.limit !== undefined)
  @Transform(parseStrictQueryInt)
  @IsInt({ message: 'limit deve ser inteiro entre 1 e 100.' })
  @Min(1)
  @Max(100)
  limit?: number;
}

export class ApproveReconciliationDto {
  @ApiProperty({
    description: 'ID externo numérico positivo do provedor (ex: "16498")',
  })
  @Transform(trimIfString)
  @IsString({ message: 'externalId deve ser string numérica positiva.' })
  @Validate(IsPositiveExternalIdConstraint)
  externalId!: string;

  @ApiPropertyOptional({
    enum: ExternalIdentityRelation,
    default: ExternalIdentityRelation.EXACT,
  })
  @ValidateIf((dto: ApproveReconciliationDto) => dto.relation !== undefined)
  @Transform(uppercaseIfString)
  @IsEnum(ExternalIdentityRelation, {
    message: 'relation deve ser EXACT ou PART_OF.',
  })
  relation?: ExternalIdentityRelation;

  @ApiPropertyOptional({
    nullable: true,
    minimum: 1,
    maximum: 1000,
    description: 'Número da temporada (obrigatório quando relation=PART_OF).',
  })
  @Transform(rawInput)
  @ValidateIf(
    (dto: ApproveReconciliationDto) =>
      dto.relation === ExternalIdentityRelation.PART_OF ||
      (dto.season !== null && dto.season !== undefined),
  )
  @IsInt({ message: 'season deve ser inteiro positivo.' })
  @Min(1)
  @Max(1000)
  season?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    minimum: 1,
    maximum: PG_INT4_MAX,
    description: 'ID opcional do MyAnimeList a vincular junto na aprovação.',
  })
  @IsOptional()
  @Transform(rawInput)
  @ValidateIf(
    (dto: ApproveReconciliationDto) =>
      dto.malId !== null && dto.malId !== undefined,
  )
  @IsInt({ message: 'malId deve ser inteiro positivo.' })
  @Min(1)
  @Max(PG_INT4_MAX)
  malId?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: 300,
    description: 'Título em inglês (en) opcional para registrar como alias.',
  })
  @IsOptional()
  @Transform(trimIfString)
  @ValidateIf(
    (dto: ApproveReconciliationDto) =>
      dto.englishTitle !== null && dto.englishTitle !== undefined,
  )
  @IsString({ message: 'englishTitle deve ser texto não vazio.' })
  @MinLength(1)
  @MaxLength(300)
  englishTitle?: string | null;
}

export class RejectReconciliationDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((dto: RejectReconciliationDto) => dto.reason !== undefined)
  @Transform(trimIfString)
  @IsString({ message: 'reason deve ser texto.' })
  @MaxLength(500)
  reason?: string;
}

export class ResolveLocalReconciliationDto {
  @ApiProperty({ maxLength: 120 })
  @Transform(trimIfString)
  @IsString({ message: 'candidateAnimeId deve ser texto.' })
  @MinLength(1)
  @MaxLength(120)
  candidateAnimeId!: string;
}

export class LinkExternalIdDto {
  @ApiProperty({ enum: ExternalMetadataProvider })
  @Transform(uppercaseIfString)
  @IsEnum(ExternalMetadataProvider, {
    message: 'provider deve ser ANILIST, MAL ou TMDB.',
  })
  provider!: ExternalMetadataProvider;

  @ApiProperty({
    description: 'ID externo numérico positivo do provedor (ex: "25777")',
  })
  @Transform(trimIfString)
  @IsString({ message: 'externalId deve ser string numérica positiva.' })
  @Validate(IsPositiveExternalIdConstraint)
  externalId!: string;

  @ApiPropertyOptional({
    enum: ExternalIdentityRelation,
    default: ExternalIdentityRelation.EXACT,
  })
  @ValidateIf((dto: LinkExternalIdDto) => dto.relation !== undefined)
  @Transform(uppercaseIfString)
  @IsEnum(ExternalIdentityRelation, {
    message: 'relation deve ser EXACT ou PART_OF.',
  })
  relation?: ExternalIdentityRelation;

  @ApiPropertyOptional({
    nullable: true,
    minimum: 1,
    maximum: 1000,
    description: 'Número da temporada (obrigatório quando relation=PART_OF).',
  })
  @Transform(rawInput)
  @ValidateIf(
    (dto: LinkExternalIdDto) =>
      dto.relation === ExternalIdentityRelation.PART_OF ||
      (dto.season !== null && dto.season !== undefined),
  )
  @IsInt({ message: 'season deve ser inteiro positivo.' })
  @Min(1)
  @Max(1000)
  season?: number | null;
}
