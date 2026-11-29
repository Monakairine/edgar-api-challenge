import { Controller, Get, Param, Query } from '@nestjs/common';
import { FilingListQuery } from './filing-list-query';
import { type FilingResponse, toFilingResponse } from './filing-response';
import { FilingsService } from './filings.service';

export interface FilingListResponse {
  data: FilingResponse[];
  page: { limit: number; nextCursor: string | null };
}

@Controller('companies/:ticker/filings')
export class FilingsController {
  constructor(private readonly filings: FilingsService) {}

  @Get()
  list(
    @Param('ticker') ticker: string,
    @Query() query: FilingListQuery,
  ): FilingListResponse {
    const { items, limit, nextCursor } = this.filings.list(ticker, query);
    return {
      data: items.map(toFilingResponse),
      page: { limit, nextCursor },
    };
  }
}
