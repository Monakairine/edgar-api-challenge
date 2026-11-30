import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ApiProblems } from '../common/problem-details/api-problems';
import { FilingListQuery } from './filing-list-query';
import { FilingListResponse, toFilingResponse } from './filing-response';
import { FilingsService } from './filings.service';

const LIST_DESCRIPTION = [
  "Returns one page of the company's filings, newest first: by filingDate, then SEC's acceptance time, then accessionNumber, all descending. The list includes filings that others made about the company.",
  '',
  'Pagination:',
  '- Each page reads the data the app holds when the request arrives. The app loads it at startup.',
  "- For the next page, send the previous page's nextCursor as cursor, and repeat the first page's filters. limit may change between pages.",
  '- A walk never repeats or skips a filing that exists for the whole walk.',
  '- A filing added during a walk is newer than the cursor, so it appears from the first page of a new walk.',
  '- nextCursor is null on the last page.',
].join('\n');

@ApiTags('filings')
@Controller('companies/:ticker/filings')
export class FilingsController {
  constructor(private readonly filings: FilingsService) {}

  @Get()
  @ApiOperation({
    summary: "List a company's filings, page by page",
    description: LIST_DESCRIPTION,
  })
  @ApiParam({ name: 'ticker', example: 'AAPL' })
  @ApiOkResponse({ type: FilingListResponse })
  @ApiProblems('INVALID_QUERY', 'INVALID_PATH', 'TICKER_NOT_FOUND')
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
