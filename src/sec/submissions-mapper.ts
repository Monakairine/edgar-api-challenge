import { SecResponseError } from './sec-errors';

export interface FilingRow {
  accessionNumber: string;
  form: string;
  filingDate: string;
  reportDate: string | null;
  acceptanceDateTime: string;
  primaryDocument: string | null;
}

export interface CompanySubmissions {
  cik: string;
  name: string;
  tickers: string[];
  recentFilings: FilingRow[];
  pageFileNames: string[];
}

const COLUMNS = [
  'accessionNumber',
  'form',
  'filingDate',
  'reportDate',
  'acceptanceDateTime',
  'primaryDocument',
] as const;
type Column = (typeof COLUMNS)[number];

const PAGE_FILE_NAME = /^CIK\d{10}-submissions-\d{3}\.json$/;
const PADDED_CIK = /^\d{1,10}$/;

export function parseSubmissions(
  json: unknown,
  fileName: string,
): CompanySubmissions {
  const read = new JsonReader(fileName);
  const root = read.object(json, 'the file');
  const filings = read.object(root.filings, 'filings');
  return {
    cik: unpaddedCik(read.string(root.cik, 'cik'), read),
    name: read.string(root.name, 'name'),
    tickers: read.strings(root.tickers, 'tickers'),
    recentFilings: pivotColumns(
      read.object(filings.recent, 'filings.recent'),
      'filings.recent.',
      read,
    ),
    pageFileNames: read
      .array(filings.files, 'filings.files')
      .map((file, index) =>
        pageFileName(file, `filings.files[${index}]`, read),
      ),
  };
}

// An older page holds the columns at the top level, with no company around them
// (K12).
export function parseSubmissionsPage(
  json: unknown,
  fileName: string,
): FilingRow[] {
  const read = new JsonReader(fileName);
  return pivotColumns(read.object(json, 'the file'), '', read);
}

// SEC sends one array per field, where index i of every array is the same
// filing (K11). Pivoting keeps each filing's fields together.
function pivotColumns(
  columns: Record<string, unknown>,
  prefix: string,
  read: JsonReader,
): FilingRow[] {
  const values = readColumns(columns, prefix, read);
  const count = values.accessionNumber.length;
  const uneven = COLUMNS.find((name) => values[name].length !== count);
  if (uneven) {
    read.fail(
      `${prefix}${uneven} has ${values[uneven].length} values, but ${prefix}accessionNumber has ${count}`,
    );
  }
  return values.accessionNumber.map((_, index) => rowAt(values, index));
}

function readColumns(
  columns: Record<string, unknown>,
  prefix: string,
  read: JsonReader,
): Record<Column, string[]> {
  const column = (name: Column): string[] =>
    read.strings(columns[name], `${prefix}${name}`);
  return {
    accessionNumber: column('accessionNumber'),
    form: column('form'),
    filingDate: column('filingDate'),
    reportDate: column('reportDate'),
    acceptanceDateTime: column('acceptanceDateTime'),
    primaryDocument: column('primaryDocument'),
  };
}

function rowAt(values: Record<Column, string[]>, index: number): FilingRow {
  // pivotColumns checked that every column has a value at this index.
  const value = (name: Column): string => values[name][index] ?? '';
  return {
    accessionNumber: value('accessionNumber'),
    form: value('form'),
    filingDate: value('filingDate'),
    // SEC writes a missing value as "" (K20, K25).
    reportDate: value('reportDate') || null,
    acceptanceDateTime: value('acceptanceDateTime'),
    primaryDocument: value('primaryDocument') || null,
  };
}

function unpaddedCik(cik: string, read: JsonReader): string {
  if (!PADDED_CIK.test(cik)) {
    read.fail(`cik "${cik}" isn't a CIK`);
  }
  return cik.replace(/^0+(?=\d)/, '');
}

// The SEC client builds URLs from these names, so only the documented pattern
// is accepted.
function pageFileName(file: unknown, field: string, read: JsonReader): string {
  const name = read.string(read.object(file, field).name, `${field}.name`);
  if (!PAGE_FILE_NAME.test(name)) {
    read.fail(`${field}.name "${name}" isn't a submissions page file name`);
  }
  return name;
}

class JsonReader {
  constructor(private readonly fileName: string) {}

  fail(message: string): never {
    throw new SecResponseError(`${this.fileName}: ${message}`);
  }

  object(value: unknown, field: string): Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      this.fail(`${field} must be an object`);
    }
    return value as Record<string, unknown>;
  }

  array(value: unknown, field: string): unknown[] {
    if (!Array.isArray(value)) {
      this.fail(`${field} must be an array`);
    }
    return value;
  }

  string(value: unknown, field: string): string {
    if (typeof value !== 'string') {
      this.fail(`${field} must be a string`);
    }
    return value;
  }

  strings(value: unknown, field: string): string[] {
    return this.array(value, field).map((item, index) =>
      this.string(item, `${field}[${index}]`),
    );
  }
}
