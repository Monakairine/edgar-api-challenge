import { Module } from '@nestjs/common';
import { StoreModule } from '../store/store.module';
import { FilingsController } from './filings.controller';
import { FilingsService } from './filings.service';

@Module({
  imports: [StoreModule],
  controllers: [FilingsController],
  providers: [FilingsService],
})
export class FilingsModule {}
