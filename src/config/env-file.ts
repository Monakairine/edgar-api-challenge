import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

export function loadEnvFile(
  path = '.env',
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (!existsSync(path)) {
    return;
  }

  const fileVariables = parseEnv(readFileSync(path, 'utf8'));
  for (const [name, value] of Object.entries(fileVariables)) {
    // The shell's environment wins over the file, as with Node's --env-file.
    if (env[name] === undefined) {
      env[name] = value;
    }
  }
}
