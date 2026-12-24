import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RoomService } from '@/room/room.service';
import { RoomGateway } from '@/room/room.gateway';

@Injectable()
export class RoomScheduler {
  private readonly logger = new Logger(RoomScheduler.name);

  constructor(
    private readonly roomService: RoomService,
    @Optional() private readonly roomGateway?: RoomGateway,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async promoteScheduledRooms() {
    if (!this.roomService.promoteDueScheduledRooms) return;
    const transitioned = await this.roomService.promoteDueScheduledRooms();
    for (const event of transitioned) {
      this.roomGateway?.emitRoomStatusChanged(event);
    }
    if (transitioned.length > 0) {
      this.logger.log(
        `Iniciadas ${transitioned.length} salas agendadas automaticamente.`,
      );
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupExpiredRooms() {
    const count = await this.roomService.cleanupExpiredRooms();
    if (count > 0) {
      this.logger.log(`Removidas ${count} salas expiradas.`);
    }
  }
}
