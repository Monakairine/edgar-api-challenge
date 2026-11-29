import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type Environment, parseConfig } from './config';

function variablesReadByParseConfig(): string[] {
  const read = new Set<string>();
  // The Proxy records every variable parseConfig asks for, so this test
  // follows the code instead of a hand-kept list.
  const env = new Proxy<Environment>(
    {},
    {
      get: (_target, name) => {
        if (typeof name === 'string') {
          read.add(name);
        }
        return undefined;
      },
    },
  );

  try {
    parseConfig(env);
  } catch {
    // Every variable is missing, so parsing fails after reading them all.
  }
  return [...read].sort();
}

function variablesIn(envFile: string): string[] {
  return envFile
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.split('=')[0] ?? '')
    .sort();
}

it('.env.example lists every variable parseConfig reads', () => {
  const example = readFileSync(
    resolve(__dirname, '../../.env.example'),
    'utf8',
  );
  expect(variablesIn(example)).toEqual(variablesReadByParseConfig());
});
