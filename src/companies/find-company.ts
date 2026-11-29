import { NotFoundProblem } from '../common/problem-details/problem-error';
import type { Company, Snapshot } from '../store/snapshot';
import { normalizeTicker } from './ticker';

// Takes the snapshot from the caller, so a request that reads more data after
// the company reads it all from the same snapshot.
export function findCompany(snapshot: Snapshot, ticker: string): Company {
  const normalized = normalizeTicker(ticker);
  const company = snapshot.companiesByTicker.get(normalized);
  if (company === undefined) {
    throw new NotFoundProblem(
      'TICKER_NOT_FOUND',
      `No supported company has the ticker ${normalized}.`,
    );
  }
  return company;
}
