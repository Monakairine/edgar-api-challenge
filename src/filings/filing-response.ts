import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import type { Filing } from '../store/snapshot';

// acceptanceDateTime only orders the filings, so the API doesn't return it (#5).
@ApiSchema({ name: 'Filing' })
export class FilingResponse {
  @ApiProperty({
    example: '0000320193-26-000026',
    pattern: '^\\d{10}-\\d{2}-\\d{6}$',
  })
  accessionNumber!: string;

  @ApiProperty({ example: '10-K', description: "SEC's form type." })
  form!: string;

  @ApiProperty({ format: 'date', example: '2026-11-03' })
  filingDate!: string;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    example: '2026-09-26',
    description: 'null when SEC gives no report date.',
  })
  reportDate!: string | null;

  @ApiProperty({
    type: String,
    format: 'uri',
    nullable: true,
    example:
      'https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm',
    description:
      'null when SEC gives no primary document. A filing listed under two supported companies uses the lower CIK, so the URL is the same everywhere.',
  })
  primaryDocumentUrl!: string | null;
}

export class PageInfo {
  @ApiProperty({
    type: 'integer',
    example: 20,
    description: 'The page size used.',
  })
  limit!: number;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Send it as cursor, with the same filters, for the next page. null on the last page.',
  })
  nextCursor!: string | null;
}

export class FilingListResponse {
  @ApiProperty({ type: [FilingResponse] })
  data!: FilingResponse[];

  @ApiProperty({ type: PageInfo })
  page!: PageInfo;
}

export class FilingCompany {
  @ApiProperty({ example: '886982' })
  cik!: string;

  @ApiProperty({ example: 'GOLDMAN SACHS GROUP INC' })
  name!: string;
}

export class FilingWithCompanies extends FilingResponse {
  @ApiProperty({
    type: [FilingCompany],
    description:
      'The supported companies that list the filing, sorted by CIK as numbers. The first one is the CIK in primaryDocumentUrl.',
  })
  companies!: FilingCompany[];
}

export class FilingLookupResponse {
  @ApiProperty({ type: FilingWithCompanies })
  data!: FilingWithCompanies;
}

export function toFilingResponse(filing: Filing): FilingResponse {
  return {
    accessionNumber: filing.accessionNumber,
    form: filing.form,
    filingDate: filing.filingDate,
    reportDate: filing.reportDate,
    primaryDocumentUrl: filing.primaryDocumentUrl,
  };
}
