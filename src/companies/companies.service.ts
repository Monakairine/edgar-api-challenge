import { Injectable } from '@nestjs/common';
import { NotFoundProblem } from '../common/problem-details/problem-error';
import { FilingStore } from '../store/filing-store';
import type { Company } from '../store/snapshot';
import { normalizeTicker } from './ticker';

@Injectable()
export class CompaniesService {
  constructor(private readonly store: FilingStore) {}

  findByTicker(ticker: string): Company {
    const normalized = normalizeTicker(ticker);
    const company = this.store.current().companiesByTicker.get(normalized);
    if (company === undefined) {
      throw new NotFoundProblem(
        'TICKER_NOT_FOUND',
        `No supported company has the ticker ${normalized}.`,
      );
    }
    return company;
  }
}
