import { DynamicModule, Module } from '@nestjs/common';
import { AppConfig } from './config/config';
import { AppConfigModule } from './config/config.module';
import { StoreModule } from './store/store.module';

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [AppConfigModule.forRoot(config), StoreModule],
    };
  }
}
