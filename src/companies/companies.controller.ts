import { Controller, Get, Param, Query } from '@nestjs/common';
import { NoQuery } from '../common/no-query';
import { CompaniesService } from './companies.service';

export interface CompanyResponse {
  data: {
    cik: string;
    name: string;
    tickers: readonly string[];
  };
}

@Controller('companies')
export class CompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  @Get(':ticker')
  findByTicker(
    @Param('ticker') ticker: string,
    @Query() _query: NoQuery,
  ): CompanyResponse {
    const { cik, name, tickers } = this.companies.findByTicker(ticker);
    return { data: { cik, name, tickers } };
  }
}
