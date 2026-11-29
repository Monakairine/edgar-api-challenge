import { DynamicModule, Module } from '@nestjs/common';
import { CompaniesModule } from './companies/companies.module';
import { AppConfig } from './config/config';
import { AppConfigModule } from './config/config.module';
import { FilingsModule } from './filings/filings.module';
import { StoreModule } from './store/store.module';

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        AppConfigModule.forRoot(config),
        StoreModule,
        CompaniesModule,
        FilingsModule,
      ],
    };
  }
}
