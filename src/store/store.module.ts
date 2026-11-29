import { Module } from '@nestjs/common';
import { SecModule } from '../sec/sec.module';
import { FilingStore } from './filing-store';
import { InMemoryFilingStore } from './in-memory-filing-store';

@Module({
  imports: [SecModule],
  providers: [{ provide: FilingStore, useClass: InMemoryFilingStore }],
  exports: [FilingStore],
})
export class StoreModule {}
