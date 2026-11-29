export const FILTER_NAMES = ['form', 'filingDateFrom', 'filingDateTo'] as const;

export type FilterName = (typeof FILTER_NAMES)[number];

// The filters a list was requested with, already normalised. A filter the
// request doesn't set is absent.
export type FilingFilters = Readonly<Partial<Record<FilterName, string>>>;

export function sameFilters(a: FilingFilters, b: FilingFilters): boolean {
  return FILTER_NAMES.every((name) => a[name] === b[name]);
}
