import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SUPPORTED_COMPANY_CIKS } from '../../src/config/supported-companies';

// The SEC responses saved on 28 Nov 2026: a frozen snapshot that tests depend
// on. This is the only code that reads it. The folder also holds files of other
// filers, including individuals, so only the six companies' files are read.
const SNAPSHOT_DIR = resolve(
  __dirname,
  '../../investigation/sec/api/submissions',
);

const PADDED_CIKS = new Set(
  SUPPORTED_COMPANY_CIKS.map((cik) => cik.padStart(10, '0')),
);

const MAIN_FILE = /^CIK(\d{10})\.json$/;
const PAGE_FILE = /^CIK(\d{10})-submissions-\d{3}\.json$/;

// Jest gives each test file its own modules, so this caches per test file.
// Parsing all 54 files takes under 0.1 s.
const parsed = new Map<string, unknown>();

export function mainFileName(cik: string): string {
  return `CIK${cik.padStart(10, '0')}.json`;
}

export function isSnapshotFile(fileName: string): boolean {
  const paddedCik = (MAIN_FILE.exec(fileName) ?? PAGE_FILE.exec(fileName))?.[1];
  return paddedCik !== undefined && PADDED_CIKS.has(paddedCik);
}

export function snapshotFileNames(): string[] {
  return readdirSync(SNAPSHOT_DIR).filter(isSnapshotFile).sort();
}

export function readSnapshotBytes(fileName: string): Buffer {
  assertSnapshotFile(fileName);
  return readFileSync(join(SNAPSHOT_DIR, fileName));
}

export function readSnapshotJson(fileName: string): unknown {
  assertSnapshotFile(fileName);
  if (!parsed.has(fileName)) {
    parsed.set(
      fileName,
      JSON.parse(readFileSync(join(SNAPSHOT_DIR, fileName), 'utf8')),
    );
  }
  return parsed.get(fileName);
}

function assertSnapshotFile(fileName: string): void {
  if (!isSnapshotFile(fileName)) {
    throw new Error(`${fileName} isn't one of the six companies' saved files.`);
  }
}
