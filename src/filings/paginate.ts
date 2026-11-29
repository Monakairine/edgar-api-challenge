import { compareFilings, type FilingSortKey } from '../store/filing-order';
import { decodeCursor, encodeCursor } from './cursor';
import type { FilingFilters } from './filing-filters';

export interface PageRequest {
  cik: string;
  filters: FilingFilters;
  limit: number;
  cursor?: string;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

// `sorted` is the company's list after the filters, in compareFilings order.
export function paginate<T extends FilingSortKey>(
  sorted: readonly T[],
  { cik, filters, limit, cursor }: PageRequest,
): Page<T> {
  const start =
    cursor === undefined
      ? 0
      : indexAfter(sorted, decodeCursor(cursor, { cik, filters }));
  // One filing past the page tells whether another page exists, so the last
  // page gets a null cursor even when it holds exactly `limit` filings.
  const window = sorted.slice(start, start + limit + 1);
  const items = window.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      window.length > limit && last !== undefined
        ? encodeCursor({ cik, filters, after: last })
        : null,
  };
}

// The index of the first filing that sorts after `key`. The key's own filing
// may be gone, so this searches by order instead of looking the filing up.
function indexAfter(
  sorted: readonly FilingSortKey[],
  key: FilingSortKey,
): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const filing = sorted[middle];
    if (filing !== undefined && compareFilings(filing, key) <= 0) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}
