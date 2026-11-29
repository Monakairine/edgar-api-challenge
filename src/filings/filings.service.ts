import { Injectable } from '@nestjs/common';
import { findCompany } from '../companies/find-company';
import { invalidQuery } from '../common/query-validation';
import { FilingStore } from '../store/filing-store';
import type { Filing } from '../store/snapshot';
import { InvalidCursorError } from './cursor';
import {
  applyFilters,
  type FilingFilters,
  normalizeForm,
} from './filing-filters';
import type { FilingListQuery } from './filing-list-query';
import { type Page, paginate } from './paginate';

const DEFAULT_LIMIT = 20;

export interface FilingPage extends Page<Filing> {
  limit: number;
}

@Injectable()
export class FilingsService {
  constructor(private readonly store: FilingStore) {}

  list(ticker: string, query: FilingListQuery): FilingPage {
    const snapshot = this.store.current();
    const { cik } = findCompany(snapshot, ticker);
    const filters = filtersOf(query);
    const filings = applyFilters(snapshot.filingsByCik.get(cik) ?? [], filters);
    const limit =
      query.limit === undefined ? DEFAULT_LIMIT : Number(query.limit);
    try {
      const page = paginate(filings, {
        cik,
        filters,
        limit,
        cursor: query.cursor,
      });
      return { ...page, limit };
    } catch (error) {
      if (error instanceof InvalidCursorError) {
        throw invalidQuery([{ parameter: 'cursor', message: error.message }]);
      }
      throw error;
    }
  }
}

function filtersOf(query: FilingListQuery): FilingFilters {
  return query.form === undefined ? {} : { form: normalizeForm(query.form) };
}
