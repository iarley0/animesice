import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AnimeClubsService } from './anime-clubs.service';

@Injectable()
export class AnimeClubsScheduler {
  private readonly logger = new Logger(AnimeClubsScheduler.name);
  constructor(private readonly clubs: AnimeClubsService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async createDueRooms() {
    const count = await this.clubs.createDueRooms();
    if (count)
      this.logger.log(`Criadas ${count} reuniões recorrentes de Clubes.`);
  }
}
