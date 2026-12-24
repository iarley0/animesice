import { Module } from '@nestjs/common';
import { RatingService } from '@/rating/rating.service';
import { RatingController } from '@/rating/rating.controller';
import { SeasonsModule } from '@/seasons/seasons.module';

@Module({
  imports: [SeasonsModule],
  controllers: [RatingController],
  providers: [RatingService],
  exports: [RatingService],
})
export class RatingModule {}
