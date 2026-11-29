import type { SecClient } from '../../src/sec/sec-client';
import { SecNotFoundError } from '../../src/sec/sec-errors';
import {
  isSnapshotFile,
  mainFileName,
  readSnapshotJson,
  snapshotFileNames,
} from './saved-sec-data';

// A SecClient that answers from the saved snapshot. It records every file it's
// asked for, so tests can check how many requests a load makes. The files in
// missingFiles answer as if SEC didn't have them.
export class FixtureSecClient implements SecClient {
  readonly requestedFiles: string[] = [];
  private readonly available: Set<string>;

  constructor(missingFiles: readonly string[] = []) {
    this.available = new Set(
      snapshotFileNames().filter(
        (fileName) => !missingFiles.includes(fileName),
      ),
    );
  }

  getSubmissions(cik: string): Promise<unknown> {
    return this.read(mainFileName(cik));
  }

  getSubmissionsPage(fileName: string): Promise<unknown> {
    return this.read(fileName);
  }

  private read(fileName: string): Promise<unknown> {
    this.requestedFiles.push(fileName);
    if (!isSnapshotFile(fileName) || !this.available.has(fileName)) {
      return Promise.reject(
        new SecNotFoundError(`No saved SEC response for ${fileName}.`),
      );
    }
    return Promise.resolve(readSnapshotJson(fileName));
  }
}
