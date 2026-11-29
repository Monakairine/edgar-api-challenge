import { performance } from 'node:perf_hooks';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { SUPPORTED_COMPANY_CIKS } from '../config/supported-companies';
import { mainFileName, SecClient } from '../sec/sec-client';
import {
  type FilingRow,
  parseSubmissions,
  parseSubmissionsPage,
} from '../sec/submissions-mapper';
import { FilingStore } from './filing-store';
import { buildSnapshot, type CompanyHistory, type Snapshot } from './snapshot';

const logger = new Logger('FilingStore');

export class CompanyLoadError extends Error {
  constructor(
    readonly cik: string,
    readonly fileName: string,
    cause: unknown,
  ) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    super(`Couldn't load ${fileName} for CIK ${cik}: ${reason}`, { cause });
    this.name = 'CompanyLoadError';
  }
}

@Injectable()
export class InMemoryFilingStore implements FilingStore, OnModuleInit {
  private snapshot: Snapshot | undefined;

  constructor(private readonly secClient: SecClient) {}

  // Nest awaits this before the server listens, so no request finds the store
  // empty.
  async onModuleInit(): Promise<void> {
    await this.load();
  }

  current(): Snapshot {
    if (this.snapshot === undefined) {
      throw new Error('The filings have not been loaded.');
    }
    return this.snapshot;
  }

  // The new snapshot replaces the current one only once every file has loaded,
  // so the store never holds part of a company.
  async load(): Promise<void> {
    const start = performance.now();
    const histories = await loadHistories(this.secClient);
    this.snapshot = buildSnapshot(histories);
    logger.log('Loaded the filings', {
      companies: histories.length,
      filings: histories.reduce((total, h) => total + h.filings.length, 0),
      durationMs: Math.round(performance.now() - start),
    });
  }
}

// One file at a time. The rate limiter paces the requests anyway, and the load
// stops at the first file that fails instead of leaving requests queued.
async function loadHistories(secClient: SecClient): Promise<CompanyHistory[]> {
  const histories: CompanyHistory[] = [];
  for (const cik of SUPPORTED_COMPANY_CIKS) {
    histories.push(await loadHistory(secClient, cik));
  }
  return histories;
}

async function loadHistory(
  secClient: SecClient,
  cik: string,
): Promise<CompanyHistory> {
  const submissions = await loadFile(
    cik,
    mainFileName(cik),
    () => secClient.getSubmissions(cik),
    parseSubmissions,
  );
  const pages: FilingRow[][] = [];
  for (const fileName of submissions.pageFileNames) {
    pages.push(
      await loadFile(
        cik,
        fileName,
        () => secClient.getSubmissionsPage(fileName),
        parseSubmissionsPage,
      ),
    );
  }
  return {
    cik: submissions.cik,
    name: submissions.name,
    tickers: submissions.tickers,
    filings: [...submissions.recentFilings, ...pages.flat()],
  };
}

async function loadFile<T>(
  cik: string,
  fileName: string,
  request: () => Promise<unknown>,
  parse: (json: unknown, fileName: string) => T,
): Promise<T> {
  try {
    return parse(await request(), fileName);
  } catch (error) {
    throw new CompanyLoadError(cik, fileName, error);
  }
}
