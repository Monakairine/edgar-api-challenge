import { applyFilters, matchesForm, normalizeForm } from './filing-filters';

describe('matchesForm', () => {
  it('matches 10-K exactly', () => {
    expect(matchesForm({ form: '10-K' }, '10-K')).toBe(true);
  });

  it('does not match 10-K/A for 10-K', () => {
    expect(matchesForm({ form: '10-K/A' }, '10-K')).toBe(false);
    expect(matchesForm({ form: '10-K405' }, '10-K')).toBe(false);
  });
});

describe('normalizeForm', () => {
  it('trims and uppercases " 10-k "', () => {
    expect(normalizeForm(' 10-k ')).toBe('10-K');
  });

  it('keeps the space inside DEF 14A', () => {
    expect(normalizeForm('def 14a')).toBe('DEF 14A');
  });
});

describe('applyFilters', () => {
  const filings = [{ form: '10-K' }, { form: '10-K/A' }, { form: '10-K' }];

  it('keeps every filing without a form filter', () => {
    expect(applyFilters(filings, {})).toBe(filings);
  });

  it('keeps only the filings of the form', () => {
    expect(applyFilters(filings, { form: '10-K/A' })).toEqual([
      { form: '10-K/A' },
    ]);
  });
});
