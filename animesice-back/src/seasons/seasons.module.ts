import { Module } from '@nestjs/common';
import { SeasonsController } from '@/seasons/seasons.controller';
import { SeasonsService } from '@/seasons/seasons.service';

@Module({
  controllers: [SeasonsController],
  providers: [SeasonsService],
  exports: [SeasonsService],
})
export class SeasonsModule {}
