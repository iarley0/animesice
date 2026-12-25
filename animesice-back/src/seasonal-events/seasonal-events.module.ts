import { Module } from '@nestjs/common';
import { SeasonalEventsController } from './seasonal-events.controller';
import { SeasonalEventsService } from './seasonal-events.service';

@Module({
  controllers: [SeasonalEventsController],
  providers: [SeasonalEventsService],
})
export class SeasonalEventsModule {}
