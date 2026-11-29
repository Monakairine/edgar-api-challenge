import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { savedFilingHistory } from '../fakes/saved-filings';
import { createTestApp } from './create-test-app';

interface ListBody {
  data: { accessionNumber: string }[];
  page: { limit: number; nextCursor: string | null };
}

// SEC's own order, which the API's order reproduces (filing-order.spec.ts).
const appleAccessions = savedFilingHistory('320193').map(
  (filing) => filing.accessionNumber,
);

describe('GET /v1/companies/{ticker}/filings', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  function get(path: string): request.Test {
    return request(app.getHttpServer()).get(path);
  }

  async function list(path: string): Promise<ListBody> {
    const response = await get(path).expect(200);
    return response.body as ListBody;
  }

  function accessions(body: ListBody): string[] {
    return body.data.map((filing) => filing.accessionNumber);
  }

  function withCursor(path: string, cursor: string | null): string {
    return `${path}${path.includes('?') ? '&' : '?'}cursor=${cursor ?? ''}`;
  }

  it("returns Apple's 20 newest filings in SEC's order", async () => {
    const body = await list('/v1/companies/AAPL/filings');

    expect(accessions(body)).toEqual(appleAccessions.slice(0, 20));
    expect(body.page.limit).toBe(20);
    expect(body.page.nextCursor).toEqual(expect.any(String));
  });

  it('starts with 0001950047-26-011560, a Form 144 filed on 2026-11-27', async () => {
    const body = await list('/v1/companies/AAPL/filings');

    expect(body.data[0]).toEqual({
      accessionNumber: '0001950047-26-011560',
      form: '144',
      filingDate: '2026-11-27',
      reportDate: null,
      primaryDocumentUrl:
        'https://www.sec.gov/Archives/edgar/data/320193/000195004726011560/xsl144X01/primary_doc.xml',
    });
  });

  it('returns reportDate null for that Form 144', async () => {
    const body = await list('/v1/companies/AAPL/filings?limit=1');

    expect(body.data[0]).toMatchObject({
      accessionNumber: '0001950047-26-011560',
      reportDate: null,
    });
  });

  it("walking Apple's filings with limit=100 returns all 2,286 once, in order", async () => {
    const walked: string[] = [];
    let cursor: string | null = null;
    do {
      const path = '/v1/companies/AAPL/filings?limit=100';
      const body = await list(
        cursor === null ? path : withCursor(path, cursor),
      );
      walked.push(...accessions(body));
      cursor = body.page.nextCursor;
    } while (cursor !== null);

    expect(walked).toHaveLength(2_286);
    expect(walked).toEqual(appleAccessions);
  });

  it('limit=0, limit=101 and limit=2.5 return 400', async () => {
    for (const limit of ['0', '101', '2.5']) {
      const response = await get(
        `/v1/companies/AAPL/filings?limit=${limit}`,
      ).expect(400);

      expect(response.body).toMatchObject({
        code: 'INVALID_QUERY',
        errors: [
          {
            parameter: 'limit',
            message: 'limit must be a whole number from 1 to 100.',
          },
        ],
      });
    }
  });

  it('an empty limit= or cursor= returns 400', async () => {
    const emptyLimit = await get('/v1/companies/AAPL/filings?limit=').expect(
      400,
    );
    const emptyCursor = await get('/v1/companies/AAPL/filings?cursor=').expect(
      400,
    );

    expect(emptyLimit.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [{ parameter: 'limit' }],
    });
    expect(emptyCursor.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [{ parameter: 'cursor', message: 'cursor must not be empty.' }],
    });
  });

  it('a malformed cursor returns 400 naming cursor', async () => {
    const response = await get(
      '/v1/companies/AAPL/filings?cursor=not-a-cursor',
    ).expect(400);

    expect(response.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [
        {
          parameter: 'cursor',
          message:
            "The cursor is malformed. Send the previous page's nextCursor as it is.",
        },
      ],
    });
  });

  it("a cursor from Apple's list returns 400 on Netflix's list", async () => {
    const { page } = await list('/v1/companies/AAPL/filings');

    const response = await get(
      withCursor('/v1/companies/NFLX/filings', page.nextCursor),
    ).expect(400);

    expect(response.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [
        {
          parameter: 'cursor',
          message: "The cursor belongs to another company's list.",
        },
      ],
    });
  });

  it('a first page of 20, then the cursor with limit=100, returns the next 100 filings', async () => {
    const first = await list('/v1/companies/AAPL/filings');

    const second = await list(
      withCursor('/v1/companies/AAPL/filings?limit=100', first.page.nextCursor),
    );

    expect(accessions(second)).toEqual(appleAccessions.slice(20, 120));
    expect(second.page.limit).toBe(100);
  });

  it('the cursor without limit returns 20 filings, after a first page with limit=100', async () => {
    const first = await list('/v1/companies/AAPL/filings?limit=100');

    const second = await list(
      withCursor('/v1/companies/AAPL/filings', first.page.nextCursor),
    );

    expect(accessions(second)).toEqual(appleAccessions.slice(100, 120));
    expect(second.page.limit).toBe(20);
  });

  it('?forms=10-K returns 400 naming forms', async () => {
    const response = await get('/v1/companies/AAPL/filings?forms=10-K').expect(
      400,
    );

    expect(response.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [{ parameter: 'forms' }],
    });
  });

  it('returns a 404 TICKER_NOT_FOUND problem for FB', async () => {
    const response = await get('/v1/companies/FB/filings').expect(404);

    expect(response.body).toMatchObject({
      code: 'TICKER_NOT_FOUND',
      instance: '/v1/companies/FB/filings',
    });
  });

  it("lists filings that others made about the company, such as Goldman Sachs's SC 13G on Netflix", async () => {
    const walked: string[] = [];
    let cursor: string | null = null;
    do {
      const path = '/v1/companies/NFLX/filings?limit=100';
      const body = await list(
        cursor === null ? path : withCursor(path, cursor),
      );
      walked.push(...accessions(body));
      cursor = body.page.nextCursor;
    } while (cursor !== null);

    expect(walked).toContain('0000769993-05-000151');
  });
});
