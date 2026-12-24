import { NotificationModule } from '@/notification/notification.module';
import { SeasonsModule } from '@/seasons/seasons.module';
import { Module } from '@nestjs/common';
import { CommunityListsController } from './community-lists.controller';
import { CommunityListsService } from './community-lists.service';

@Module({
  imports: [NotificationModule, SeasonsModule],
  controllers: [CommunityListsController],
  providers: [CommunityListsService],
  exports: [CommunityListsService],
})
export class CommunityListsModule {}
