import { Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { WatchtowerModule } from '@/watchtower/watchtower.module';
import { ImportController } from './import.controller';
import { ImportService } from './import.service';

@Module({
  imports: [PrismaModule, WatchtowerModule],
  controllers: [ImportController],
  providers: [ImportService],
  exports: [ImportService],
})
export class ImportModule {}
