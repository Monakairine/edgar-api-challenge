import type { FilingRow } from '../sec/submissions-mapper';

export type FilingSortKey = Pick<
  FilingRow,
  'filingDate' | 'acceptanceDateTime' | 'accessionNumber'
>;

// Newest first, the order SEC lists filings in. Many filings share a filing
// date, and some also share an acceptance time, so the accession number breaks
// the last ties (K30, K31). All three are fixed-width strings: a date, a UTC
// timestamp in one format, and an accession number. So comparing the strings
// compares their values.
export function compareFilings(a: FilingSortKey, b: FilingSortKey): number {
  return (
    descending(a.filingDate, b.filingDate) ||
    descending(a.acceptanceDateTime, b.acceptanceDateTime) ||
    descending(a.accessionNumber, b.accessionNumber)
  );
}

function descending(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? 1 : -1;
}
