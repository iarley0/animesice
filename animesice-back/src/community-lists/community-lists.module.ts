import { Module } from '@nestjs/common';
import { CommunityListsController } from './community-lists.controller';
import { CommunityListsService } from './community-lists.service';

@Module({
  controllers: [CommunityListsController],
  providers: [CommunityListsService],
  exports: [CommunityListsService],
})
export class CommunityListsModule {}
