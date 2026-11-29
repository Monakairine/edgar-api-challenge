import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { APP_OPTIONS, configureApp } from './app.setup';
import { ConfigError, type Environment, parseConfig } from './config/config';
import { createLogger, errorFields } from './logger';

const logger = new Logger('Bootstrap');

export async function bootstrap(env: Environment): Promise<void> {
  const appLogger = createLogger();
  // Before parsing, so a configuration error is logged as JSON too.
  Logger.overrideLogger(appLogger);
  try {
    const config = parseConfig(env);
    // Without abortOnError: false, Nest calls process.abort() when startup
    // fails, and the process ends with exit code 134 instead of 1.
    const app = await NestFactory.create(AppModule.forRoot(config), {
      ...APP_OPTIONS,
      logger: appLogger,
      abortOnError: false,
    });
    configureApp(app);
    await app.listen(config.port);
  } catch (error) {
    logStartupFailure(error);
    process.exitCode = 1;
  }
}

function logStartupFailure(error: unknown): void {
  if (error instanceof ConfigError) {
    logger.error(error.message);
  } else {
    logger.error('The app failed to start', { error: errorFields(error) });
  }
}
