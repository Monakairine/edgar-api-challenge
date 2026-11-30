import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { NoQuery } from '../common/no-query';
import { ApiProblems } from '../common/problem-details/api-problems';
import { FilingLookupResponse, toFilingResponse } from './filing-response';
import { FilingsService } from './filings.service';

@ApiTags('filings')
@Controller('filings')
export class FilingLookupController {
  constructor(private readonly filings: FilingsService) {}

  @Get(':accessionNumber')
  @ApiOperation({
    summary: 'Get a filing by accession number',
    description:
      'Returns the filing and the supported companies that list it. Only the format ##########-##-###### is accepted. The endpoint takes no query parameters.',
  })
  @ApiParam({
    name: 'accessionNumber',
    example: '0000769993-05-000151',
    schema: { type: 'string', pattern: '^\\d{10}-\\d{2}-\\d{6}$' },
  })
  @ApiOkResponse({ type: FilingLookupResponse })
  @ApiProblems(
    'INVALID_ACCESSION_NUMBER',
    'INVALID_QUERY',
    'INVALID_PATH',
    'FILING_NOT_FOUND',
  )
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
