import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { readSnapshotBytes, snapshotFileNames } from './saved-sec-data';

const repoRoot = resolve(__dirname, '../..');

function checksumsInManifest(): Map<string, string> {
  const manifest = readFileSync(
    join(repoRoot, 'test/fixtures/sec/snapshot.sha256'),
    'utf8',
  );
  const entries = manifest
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const [hash = '', fileName = ''] = line.split(/\s+/);
      return [fileName, hash] as const;
    });
  return new Map(entries);
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : [path];
  });
}

it('the saved snapshot matches its SHA-256 checksums', () => {
  const expected = checksumsInManifest();
  const actual = new Map(
    snapshotFileNames().map((fileName) => [
      fileName,
      createHash('sha256').update(readSnapshotBytes(fileName)).digest('hex'),
    ]),
  );

  expect(actual.size).toBe(54);
  expect(actual).toEqual(expected);
});

it('only saved-sec-data.ts mentions investigation/sec among src/ and test/', () => {
  const snapshotPath = 'investigation/sec';
  const readers = ['src', 'test']
    .flatMap((dir) => sourceFiles(join(repoRoot, dir)))
    // This file names the folder in its own test name, so it's left out.
    .filter((path) => path.endsWith('.ts') && path !== __filename)
    .filter((path) => readFileSync(path, 'utf8').includes(snapshotPath))
    .map((path) => relative(repoRoot, path));

  expect(readers).toEqual(['test/fakes/saved-sec-data.ts']);
});
