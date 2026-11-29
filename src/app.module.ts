import { DynamicModule, Module } from '@nestjs/common';
import { AppConfig } from './config/config';
import { AppConfigModule } from './config/config.module';

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [AppConfigModule.forRoot(config)],
    };
  }
}
