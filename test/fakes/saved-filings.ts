import {
  type FilingRow,
  parseSubmissions,
  parseSubmissionsPage,
} from '../../src/sec/submissions-mapper';
import { mainFileName, readSnapshotJson } from './saved-sec-data';

// A company's full saved history in SEC's own order: `recent`, then each older
// page in the order `filings.files` lists them.
export function savedFilingHistory(cik: string): FilingRow[] {
  const mainFile = mainFileName(cik);
  const submissions = parseSubmissions(readSnapshotJson(mainFile), mainFile);
  const olderFilings = submissions.pageFileNames.flatMap((fileName) =>
    parseSubmissionsPage(readSnapshotJson(fileName), fileName),
  );
  return [...submissions.recentFilings, ...olderFilings];
}
