import {
  applyFilters,
  isCalendarDate,
  matchesForm,
  normalizeForm,
} from './filing-filters';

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

describe('isCalendarDate', () => {
  it('accepts 2026-01-31 and the leap day 2024-02-29', () => {
    expect(isCalendarDate('2026-01-31')).toBe(true);
    expect(isCalendarDate('2024-02-29')).toBe(true);
  });

  it('rejects 2026-02-30', () => {
    expect(isCalendarDate('2026-02-30')).toBe(false);
  });

  it('rejects 2026-2-3', () => {
    expect(isCalendarDate('2026-2-3')).toBe(false);
  });

  it('rejects 2026-02-29, 1900-02-29, 2026-13-01 and 2026-04-31', () => {
    for (const date of [
      '2026-02-29',
      '1900-02-29',
      '2026-13-01',
      '2026-04-31',
    ]) {
      expect(isCalendarDate(date)).toBe(false);
    }
  });
});

describe('applyFilters', () => {
  const filings = [
    { form: '10-K', filingDate: '2026-03-01' },
    { form: '10-K/A', filingDate: '2026-02-01' },
    { form: '10-K', filingDate: '2026-01-01' },
  ];

  it('keeps every filing without filters', () => {
    expect(applyFilters(filings, {})).toBe(filings);
  });

  it('keeps only the filings of the form', () => {
    expect(applyFilters(filings, { form: '10-K/A' })).toEqual([filings[1]]);
  });

  it('includes both ends of the range', () => {
    expect(
      applyFilters(filings, {
        filingDateFrom: '2026-02-01',
        filingDateTo: '2026-03-01',
      }),
    ).toEqual([filings[0], filings[1]]);
  });

  it('applies the form and the dates together', () => {
    expect(
      applyFilters(filings, { form: '10-K', filingDateTo: '2026-02-01' }),
    ).toEqual([filings[2]]);
  });
});
