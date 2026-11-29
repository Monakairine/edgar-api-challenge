import { normalizeTicker } from './ticker';

describe('normalizeTicker', () => {
  it('trims and uppercases " aapl "', () => {
    expect(normalizeTicker(' aapl ')).toBe('AAPL');
  });

  it('keeps the dash in GS-PA', () => {
    expect(normalizeTicker('gs-pa')).toBe('GS-PA');
  });
});
