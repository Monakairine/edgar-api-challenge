import { ApiProperty, ApiSchema } from '@nestjs/swagger';

@ApiSchema({ name: 'Company' })
export class CompanyData {
  @ApiProperty({ example: '320193', description: 'The CIK, without padding.' })
  cik!: string;

  @ApiProperty({
    example: 'Apple Inc.',
    description: "SEC's name for the company, exactly as SEC sends it.",
  })
  name!: string;

  @ApiProperty({ type: [String], example: ['AAPL'] })
  tickers!: readonly string[];
}

export class CompanyResponse {
  @ApiProperty({ type: CompanyData })
  data!: CompanyData;
}
