import { Injectable } from '@nestjs/common';
import { findCompany } from '../companies/find-company';
import {
  BadRequestProblem,
  NotFoundProblem,
} from '../common/problem-details/problem-error';
import { invalidQuery } from '../common/query-validation';
import { FilingStore } from '../store/filing-store';
import type { Filing, ListedFiling } from '../store/snapshot';
import { InvalidCursorError } from './cursor';
import {
  applyFilters,
  type FilingFilters,
  normalizeForm,
} from './filing-filters';
import type { FilingListQuery } from './filing-list-query';
import { type Page, paginate } from './paginate';

const DEFAULT_LIMIT = 20;

// The form SEC's JSON uses (K9). The 18-digit form without dashes isn't
// accepted (#15).
const ACCESSION_NUMBER = /^\d{10}-\d{2}-\d{6}$/;

export interface FilingPage extends Page<Filing> {
  limit: number;
}

@Injectable()
export class FilingsService {
  constructor(private readonly store: FilingStore) {}

  list(ticker: string, query: FilingListQuery): FilingPage {
    // Before the company lookup, so a bad query is a 400 for any ticker, as
    // it is when the validation pipe rejects it.
    const filters = filtersOf(query);
    const snapshot = this.store.current();
    const { cik } = findCompany(snapshot, ticker);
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

  findByAccessionNumber(accessionNumber: string): ListedFiling {
    if (!ACCESSION_NUMBER.test(accessionNumber)) {
      throw new BadRequestProblem(
        'INVALID_ACCESSION_NUMBER',
        'An accession number has the format ##########-##-######, such as 0000320193-26-000026.',
      );
    }
    const listed = this.store.current().filingsByAccession.get(accessionNumber);
    if (listed === undefined) {
      throw new NotFoundProblem(
        'FILING_NOT_FOUND',
        `No supported company lists the filing ${accessionNumber}.`,
      );
    }
    return listed;
  }
}

function filtersOf({
  form,
  filingDateFrom,
  filingDateTo,
}: FilingListQuery): FilingFilters {
  if (
    filingDateFrom !== undefined &&
    filingDateTo !== undefined &&
    filingDateFrom > filingDateTo
  ) {
    throw invalidQuery([
      {
        parameter: 'filingDateFrom',
        message: 'filingDateFrom must not be after filingDateTo.',
      },
    ]);
  }
  return {
    ...(form === undefined ? {} : { form: normalizeForm(form) }),
    ...(filingDateFrom === undefined ? {} : { filingDateFrom }),
    ...(filingDateTo === undefined ? {} : { filingDateTo }),
  };
}
