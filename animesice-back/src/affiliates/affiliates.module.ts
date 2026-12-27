import { Module } from '@nestjs/common';
import {
  AdminAffiliatesController,
  AffiliatesController,
} from './affiliates.controller';
import { AffiliatesService } from './affiliates.service';

@Module({
  controllers: [AffiliatesController, AdminAffiliatesController],
  providers: [AffiliatesService],
  exports: [AffiliatesService],
})
export class AffiliatesModule {}
