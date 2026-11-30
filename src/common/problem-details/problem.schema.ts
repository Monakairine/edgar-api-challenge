import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { PROBLEM_STATUS } from './problem-codes';

// Schemas for the OpenAPI document only. The filter builds the real body with
// toProblem().

@ApiSchema({ name: 'ParameterError' })
export class ParameterErrorSchema {
  @ApiProperty({ example: 'limit' })
  parameter!: string;

  @ApiProperty({ example: 'limit must be a whole number from 1 to 100.' })
  message!: string;
}

@ApiSchema({ name: 'Problem', description: 'An RFC 9457 problem.' })
export class ProblemSchema {
  @ApiProperty({ enum: ['about:blank'] })
  type!: 'about:blank';

  @ApiProperty({ example: 'Not Found', description: 'The HTTP status text.' })
  title!: string;

  @ApiProperty({ type: 'integer', example: 404 })
  status!: number;

  @ApiProperty({ example: 'No supported company has the ticker FB.' })
  detail!: string;

  @ApiProperty({
    example: '/v1/companies/FB',
    description: 'The request path, without the query.',
  })
  instance!: string;

  @ApiProperty({
    enum: Object.keys(PROBLEM_STATUS),
    description:
      'Names the error. New codes may be added: treat an unknown one like its HTTP status.',
  })
  code!: string;

  @ApiProperty({
    format: 'uuid',
    description: "Equals the response's X-Request-Id header.",
  })
  requestId!: string;

  @ApiPropertyOptional({
    type: [ParameterErrorSchema],
    description:
      'One entry per invalid query parameter, for INVALID_QUERY only.',
  })
  errors?: ParameterErrorSchema[];
}
