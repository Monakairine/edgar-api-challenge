import { ConsoleLogger, type LogLevel } from '@nestjs/common';

// One JSON object per line. flattenParams puts the fields passed to a log call
// at the top level, and drops any field that clashes with Nest's own, such as
// `message`: that's why errors are logged nested, as `error: { … }`.
export function createLogger(logLevels?: LogLevel[]): ConsoleLogger {
  return new ConsoleLogger({
    json: true,
    structuredParams: true,
    flattenParams: true,
    ...(logLevels ? { logLevels } : {}),
  });
}

export interface ErrorFields {
  name: string;
  message: string;
  stack?: string;
}

export function errorFields(error: unknown): ErrorFields {
  if (error instanceof Error) {
    return { name: error.name, message: error.message, stack: error.stack };
  }
  return { name: 'NonError', message: String(error) };
}
