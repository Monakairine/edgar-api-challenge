import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BadRequestProblem, NotFoundProblem } from './problem-error';
import { toProblem } from './to-problem';

const context = { instance: '/v1/companies/FB', requestId: 'request-1' };

describe('toProblem', () => {
  it('maps a NotFoundProblem to a 404 problem with its code', () => {
    const problem = toProblem(
      new NotFoundProblem(
        'TICKER_NOT_FOUND',
        'No supported company has the ticker "FB".',
      ),
      context,
    );

    expect(problem).toEqual({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      detail: 'No supported company has the ticker "FB".',
      instance: '/v1/companies/FB',
      code: 'TICKER_NOT_FOUND',
      requestId: 'request-1',
    });
  });

  it('adds errors[] and INVALID_QUERY for a validation error', () => {
    const errors = [
      { parameter: 'limit', message: 'must be a whole number from 1 to 100' },
    ];

    const problem = toProblem(
      new BadRequestProblem('INVALID_QUERY', 'The query is invalid.', errors),
      context,
    );

    expect(problem).toMatchObject({
      status: 400,
      title: 'Bad Request',
      code: 'INVALID_QUERY',
      errors,
    });
  });

  it('maps an unknown error to a 500 INTERNAL_ERROR without its message', () => {
    const problem = toProblem(new Error('internal detail'), context);

    expect(problem).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
    expect(JSON.stringify(problem)).not.toContain('internal detail');
  });

  it("maps Nest's NotFoundException for an unknown route to ROUTE_NOT_FOUND", () => {
    const problem = toProblem(
      new NotFoundException('Cannot GET /v1/unknown'),
      context,
    );

    expect(problem).toMatchObject({ status: 404, code: 'ROUTE_NOT_FOUND' });
  });

  it('maps a BadRequestException caused by a URIError to INVALID_PATH', () => {
    const exception = new BadRequestException("Failed to decode param '%E0'", {
      cause: new URIError('URI malformed'),
    });

    expect(toProblem(exception, context)).toMatchObject({
      status: 400,
      code: 'INVALID_PATH',
    });
  });

  it('leaves out errors when there are none', () => {
    const problem = toProblem(
      new NotFoundProblem('FILING_NOT_FOUND', 'Not listed.'),
      context,
    );

    expect(problem).not.toHaveProperty('errors');
  });
});
