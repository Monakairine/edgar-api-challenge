import {
  type FilingRow,
  parseSubmissions,
  parseSubmissionsPage,
} from '../../src/sec/submissions-mapper';
import type { CompanyHistory } from '../../src/store/snapshot';
import { mainFileName, readSnapshotJson } from './saved-sec-data';

// A company's full saved history in SEC's own order: `recent`, then each older
// page in the order `filings.files` lists them.
export function savedCompanyHistory(cik: string): CompanyHistory {
  const mainFile = mainFileName(cik);
  const submissions = parseSubmissions(readSnapshotJson(mainFile), mainFile);
  const olderFilings = submissions.pageFileNames.flatMap((fileName) =>
    parseSubmissionsPage(readSnapshotJson(fileName), fileName),
  );
  return {
    cik: submissions.cik,
    name: submissions.name,
    tickers: submissions.tickers,
    filings: [...submissions.recentFilings, ...olderFilings],
  };
}

export function savedFilingHistory(cik: string): FilingRow[] {
  return [...savedCompanyHistory(cik).filings];
}
