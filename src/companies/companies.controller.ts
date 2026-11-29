import { Controller, Get, Param } from '@nestjs/common';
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
  findByTicker(@Param('ticker') ticker: string): CompanyResponse {
    const { cik, name, tickers } = this.companies.findByTicker(ticker);
    return { data: { cik, name, tickers } };
  }
}
