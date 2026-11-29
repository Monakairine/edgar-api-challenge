import type { FilingSortKey } from '../store/filing-order';
import {
  FILTER_NAMES,
  type FilingFilters,
  sameFilters,
} from './filing-filters';

const CURSOR_VERSION = 1;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

// Where a walk through one company's list stands: after the filing with this
// sort key. The cursor holds the key, not an offset, so filings added at the
// top or removed don't shift the next page.
export interface CursorPosition {
  cik: string;
  filters: FilingFilters;
  after: FilingSortKey;
}

export class InvalidCursorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidCursorError';
  }
}

export function encodeCursor({ cik, filters, after }: CursorPosition): string {
  const payload = {
    version: CURSOR_VERSION,
    cik,
    filters,
    after: {
      filingDate: after.filingDate,
      acceptanceDateTime: after.acceptanceDateTime,
      accessionNumber: after.accessionNumber,
    },
  };
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

// Returns the sort key to continue after, once the cursor is known to belong
// to this company's list with these filters.
export function decodeCursor(
  cursor: string,
  expected: Omit<CursorPosition, 'after'>,
): FilingSortKey {
  const position = readPosition(parsePayload(cursor));
  if (position.cik !== expected.cik) {
    throw new InvalidCursorError(
      "The cursor belongs to another company's list.",
    );
  }
  if (!sameFilters(position.filters, expected.filters)) {
    throw new InvalidCursorError(filtersMessage(position.filters));
  }
  return position.after;
}

function parsePayload(cursor: string): unknown {
  if (!BASE64URL.test(cursor)) {
    throw malformed();
  }
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw malformed();
  }
}

function readPosition(payload: unknown): CursorPosition {
  if (!isRecord(payload) || typeof payload.version !== 'number') {
    throw malformed();
  }
  if (payload.version !== CURSOR_VERSION) {
    throw new InvalidCursorError(
      'The cursor has an unknown version. Request the first page again.',
    );
  }
  const { cik, filters, after } = payload;
  if (typeof cik !== 'string' || !isFilters(filters) || !isSortKey(after)) {
    throw malformed();
  }
  return { cik, filters, after };
}

function isFilters(value: unknown): value is FilingFilters {
  return (
    isRecord(value) &&
    Object.entries(value).every(
      ([name, filter]) =>
        (FILTER_NAMES as readonly string[]).includes(name) &&
        typeof filter === 'string',
    )
  );
}

function isSortKey(value: unknown): value is FilingSortKey {
  return (
    isRecord(value) &&
    typeof value.filingDate === 'string' &&
    typeof value.acceptanceDateTime === 'string' &&
    typeof value.accessionNumber === 'string'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function malformed(): InvalidCursorError {
  return new InvalidCursorError(
    "The cursor is malformed. Send the previous page's nextCursor as it is.",
  );
}

function filtersMessage(filters: FilingFilters): string {
  const set = FILTER_NAMES.filter((name) => filters[name] !== undefined).map(
    (name) => `${name}=${filters[name]}`,
  );
  return set.length === 0
    ? 'The cursor belongs to a list without filters. Send it without filters.'
    : `The cursor belongs to a list with ${set.join('&')}. Send it with the same filters.`;
}
