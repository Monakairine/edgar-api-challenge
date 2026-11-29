import { Injectable } from '@nestjs/common';
import { FilingStore } from '../store/filing-store';
import type { Company } from '../store/snapshot';
import { findCompany } from './find-company';

@Injectable()
export class CompaniesService {
  constructor(private readonly store: FilingStore) {}

  findByTicker(ticker: string): Company {
    return findCompany(this.store.current(), ticker);
  }
}
