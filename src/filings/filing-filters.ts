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

export function applyFilters<T extends Pick<FilingRow, 'form'>>(
  filings: readonly T[],
  { form }: FilingFilters,
): readonly T[] {
  return form === undefined
    ? filings
    : filings.filter((filing) => matchesForm(filing, form));
}
