import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { NoQuery } from '../common/no-query';
import { ApiProblems } from '../common/problem-details/api-problems';
import { CompaniesService } from './companies.service';
import { CompanyResponse } from './company-response';

@ApiTags('companies')
@Controller('companies')
export class CompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  @Get(':ticker')
  @ApiOperation({
    summary: 'Look up a company by ticker',
    description:
      'The ticker is trimmed and uppercased, then matched exactly against the tickers SEC lists for the six companies. Every ticker of a company works. The endpoint takes no query parameters.',
  })
  @ApiParam({ name: 'ticker', example: 'AAPL' })
  @ApiOkResponse({ type: CompanyResponse })
  @ApiProblems('INVALID_QUERY', 'INVALID_PATH', 'TICKER_NOT_FOUND')
  findByTicker(
    @Param('ticker') ticker: string,
    @Query() _query: NoQuery,
  ): CompanyResponse {
    const { cik, name, tickers } = this.companies.findByTicker(ticker);
    return { data: { cik, name, tickers } };
  }
}
