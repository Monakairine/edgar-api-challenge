import type { FilingRow } from '../sec/submissions-mapper';

export const FILTER_NAMES = ['form', 'filingDateFrom', 'filingDateTo'] as const;

export type FilterName = (typeof FILTER_NAMES)[number];

// The filters a list was requested with, already normalised. A filter the
// request doesn't set is absent.
export type FilingFilters = Readonly<Partial<Record<FilterName, string>>>;

export function sameFilters(a: FilingFilters, b: FilingFilters): boolean {
  return FILTER_NAMES.every((name) => a[name] === b[name]);
}

// SEC writes form types in uppercase. Normalising the request once, before the
// filter and the cursor see it, lets each page of a walk write it differently.
export function normalizeForm(form: string): string {
  return form.trim().toUpperCase();
}

// Exact: a 10-K/A amendment or an older 10-K405 is another form type (K32).
export function matchesForm(
  filing: Pick<FilingRow, 'form'>,
  form: string,
): boolean {
  return filing.form === form;
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// A real calendar date in SEC's YYYY-MM-DD format: 2026-02-30 and 2026-2-3 fail.
export function isCalendarDate(text: string): boolean {
  const parts = DATE.exec(text)?.slice(1).map(Number);
  if (parts === undefined) {
    return false;
  }
  const [year = 0, month = 0, day = 0] = parts;
  return month >= 1 && month <= 12 && day >= 1 && day <= daysIn(year, month);
}

function daysIn(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

type FilterableFiling = Pick<FilingRow, 'form' | 'filingDate'>;

export function applyFilters<T extends FilterableFiling>(
  filings: readonly T[],
  filters: FilingFilters,
): readonly T[] {
  if (FILTER_NAMES.every((name) => filters[name] === undefined)) {
    return filings;
  }
  return filings.filter((filing) => matchesFilters(filing, filters));
}

// Both ends of the range are included (#5). YYYY-MM-DD dates compare correctly
// as strings.
function matchesFilters(
  filing: FilterableFiling,
  { form, filingDateFrom, filingDateTo }: FilingFilters,
): boolean {
  return (
    (form === undefined || matchesForm(filing, form)) &&
    (filingDateFrom === undefined || filing.filingDate >= filingDateFrom) &&
    (filingDateTo === undefined || filing.filingDate <= filingDateTo)
  );
}
