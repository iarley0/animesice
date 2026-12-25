import { Module } from '@nestjs/common';
import { RoomModule } from '@/room/room.module';
import { AnimeClubsController } from './anime-clubs.controller';
import { AnimeClubsScheduler } from './anime-clubs.scheduler';
import { AnimeClubsService } from './anime-clubs.service';

@Module({
  imports: [RoomModule],
  controllers: [AnimeClubsController],
  providers: [AnimeClubsService, AnimeClubsScheduler],
})
export class AnimeClubsModule {}
