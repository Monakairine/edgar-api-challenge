import { Module } from '@nestjs/common';
import { StoreModule } from '../store/store.module';
import { FilingLookupController } from './filing-lookup.controller';
import { FilingsController } from './filings.controller';
import { FilingsService } from './filings.service';

@Module({
  imports: [StoreModule],
  controllers: [FilingsController, FilingLookupController],
  providers: [FilingsService],
})
export class FilingsModule {}
