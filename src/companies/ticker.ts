// SEC lists tickers in uppercase (K3), so the lookup is case-insensitive. A
// ticker gets no format check: one SEC doesn't list simply matches nothing.
export function normalizeTicker(ticker: string): string {
  return ticker.trim().toUpperCase();
}
