import { STATUS_CODES } from 'node:http';
import { applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
import { PROBLEM_STATUS, type ProblemCode } from './problem-codes';
import { ProblemSchema } from './problem.schema';

// Documents an endpoint's problem responses, one per status, each limited to
// the codes the endpoint can send. Every endpoint can send INTERNAL_ERROR.
export function ApiProblems(
  ...codes: ProblemCode[]
): ReturnType<typeof applyDecorators> {
  const codesByStatus = new Map<number, ProblemCode[]>();
  for (const code of [...codes, 'INTERNAL_ERROR'] as const) {
    const status = PROBLEM_STATUS[code];
    codesByStatus.set(status, [...(codesByStatus.get(status) ?? []), code]);
  }
  return applyDecorators(
    ApiExtraModels(ProblemSchema),
    ...[...codesByStatus].map(([status, statusCodes]) =>
      ApiResponse({
        status,
        description: `${STATUS_CODES[status] ?? 'Error'}: ${statusCodes.join(', ')}`,
        content: {
          'application/problem+json': {
            schema: {
              allOf: [
                { $ref: getSchemaPath(ProblemSchema) },
                {
                  type: 'object',
                  properties: { code: { type: 'string', enum: statusCodes } },
                },
              ],
            },
          },
        },
      }),
    ),
  );
}
