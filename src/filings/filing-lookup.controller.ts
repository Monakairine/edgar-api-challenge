import { Controller, Get, Param, Query } from '@nestjs/common';
import { NoQuery } from '../common/no-query';
import { type FilingResponse, toFilingResponse } from './filing-response';
import { FilingsService } from './filings.service';

export interface FilingLookupResponse {
  // Sorted by CIK as numbers, as in the document URL (#13).
  data: FilingResponse & { companies: { cik: string; name: string }[] };
}

@Controller('filings')
export class FilingLookupController {
  constructor(private readonly filings: FilingsService) {}

  @Get(':accessionNumber')
  findByAccessionNumber(
    @Param('accessionNumber') accessionNumber: string,
    @Query() _query: NoQuery,
  ): FilingLookupResponse {
    const { filing, companies } =
      this.filings.findByAccessionNumber(accessionNumber);
    return {
      data: {
        ...toFilingResponse(filing),
        companies: companies.map(({ cik, name }) => ({ cik, name })),
      },
    };
  }
}
