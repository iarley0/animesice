import { NotificationModule } from '@/notification/notification.module';
import { SeasonsModule } from '@/seasons/seasons.module';
import { Module } from '@nestjs/common';
import { CommunityService } from '@/community/community.service';
import { CommunityController } from '@/community/community.controller';

@Module({
  imports: [NotificationModule, SeasonsModule],
  controllers: [CommunityController],
  providers: [CommunityService],
  exports: [CommunityService],
})
export class CommunityModule {}
