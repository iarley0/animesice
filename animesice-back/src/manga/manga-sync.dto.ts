import { IsBoolean, IsInt, Max, Min } from 'class-validator';
import { Transform } from 'class-transformer';

function preserveRawValue({
  obj,
  key,
}: {
  obj: unknown;
  key: string;
}): unknown {
  if (typeof obj !== 'object' || obj === null || !(key in obj))
    return undefined;
  return (obj as Record<string, unknown>)[key];
}

export class MangaSyncSettingsDto {
  @Transform(preserveRawValue)
  @IsBoolean()
  enabled!: boolean;
  @Transform(preserveRawValue)
  @IsInt()
  @Min(15)
  @Max(1440)
  intervalMinutes!: number;
}

export class MangaSyncRunDto {}
