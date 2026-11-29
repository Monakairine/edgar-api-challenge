import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadEnvFile } from './env-file';

describe('loadEnvFile', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'filings-api-env-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('a variable already in the environment wins over .env', () => {
    const path = join(dir, '.env');
    writeFileSync(
      path,
      'SET_IN_ENVIRONMENT=from-file\nONLY_IN_FILE=from-file\n',
    );
    const env: NodeJS.ProcessEnv = { SET_IN_ENVIRONMENT: 'from-environment' };

    loadEnvFile(path, env);

    expect(env).toEqual({
      SET_IN_ENVIRONMENT: 'from-environment',
      ONLY_IN_FILE: 'from-file',
    });
  });

  it('does nothing when the file does not exist', () => {
    const env: NodeJS.ProcessEnv = {};

    loadEnvFile(join(dir, 'missing.env'), env);

    expect(env).toEqual({});
  });
});
