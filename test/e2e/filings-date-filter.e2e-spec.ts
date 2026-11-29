import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { savedFilingHistory } from '../fakes/saved-filings';
import { createTestApp } from './create-test-app';

interface ListBody {
  data: { accessionNumber: string; filingDate: string }[];
  page: { limit: number; nextCursor: string | null };
}

const appleHistory = savedFilingHistory('320193');

describe('GET /v1/companies/{ticker}/filings?filingDateFrom=&filingDateTo=', () => {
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

  it("form=SC%2013G with both dates 2005-02-08 returns Netflix's SC 13G with Goldman Sachs's document URL", async () => {
    const body = await list(
      '/v1/companies/NFLX/filings?form=SC%2013G&filingDateFrom=2005-02-08&filingDateTo=2005-02-08',
    );

    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({
      accessionNumber: '0000769993-05-000151',
      form: 'SC 13G',
      filingDate: '2005-02-08',
      primaryDocumentUrl:
        'https://www.sec.gov/Archives/edgar/data/886982/000076999305000151/netflixinc.txt',
    });
  });

  it("includes both ends: one day returns both of Apple's filings on 2026-11-25", async () => {
    const body = await list(
      '/v1/companies/AAPL/filings?filingDateFrom=2026-11-25&filingDateTo=2026-11-25',
    );

    expect(accessions(body)).toEqual(
      appleHistory
        .filter((filing) => filing.filingDate === '2026-11-25')
        .map((filing) => filing.accessionNumber),
    );
    expect(body.data).toHaveLength(2);
  });

  it('filingDateFrom after filingDateTo returns 400', async () => {
    const response = await get(
      '/v1/companies/AAPL/filings?filingDateFrom=2026-02-01&filingDateTo=2026-01-31',
    ).expect(400);

    expect(response.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [
        {
          parameter: 'filingDateFrom',
          message: 'filingDateFrom must not be after filingDateTo.',
        },
      ],
    });
  });

  it('filingDateFrom alone returns only filings on or after that date', async () => {
    const body = await list(
      '/v1/companies/AAPL/filings?filingDateFrom=2026-11-01&limit=100',
    );

    expect(accessions(body)).toEqual(
      appleHistory
        .filter((filing) => filing.filingDate >= '2026-11-01')
        .map((filing) => filing.accessionNumber),
    );
    expect(body.data).toHaveLength(15);
  });

  it('filingDateTo alone returns only filings on or before that date', async () => {
    const body = await list(
      '/v1/companies/AAPL/filings?filingDateTo=1996-12-31&limit=100',
    );

    expect(accessions(body)).toEqual(
      appleHistory
        .filter((filing) => filing.filingDate <= '1996-12-31')
        .map((filing) => filing.accessionNumber),
    );
    expect(body.data).toHaveLength(45);
  });

  it('an empty filingDateFrom= returns 400', async () => {
    const response = await get(
      '/v1/companies/AAPL/filings?filingDateFrom=',
    ).expect(400);

    expect(response.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [
        {
          parameter: 'filingDateFrom',
          message:
            'filingDateFrom must be a real date in YYYY-MM-DD format, such as 2026-01-31.',
        },
      ],
    });
  });

  it('filingDateTo=2026-02-30 and filingDateTo=2026-2-3 return 400 naming filingDateTo', async () => {
    for (const date of ['2026-02-30', '2026-2-3']) {
      const response = await get(
        `/v1/companies/AAPL/filings?filingDateTo=${date}`,
      ).expect(400);

      expect(response.body).toMatchObject({
        code: 'INVALID_QUERY',
        errors: [{ parameter: 'filingDateTo' }],
      });
    }
  });

  it('Alphabet with filingDateTo=2015-10-01 returns 200 with data [] and nextCursor null', async () => {
    const body = await list(
      '/v1/companies/GOOGL/filings?filingDateTo=2015-10-01',
    );

    expect(body).toEqual({ data: [], page: { limit: 20, nextCursor: null } });
  });

  it('a cursor sent without its date filter returns 400 naming cursor', async () => {
    const first = await list(
      '/v1/companies/AAPL/filings?filingDateFrom=2026-01-01&limit=5',
    );

    const response = await get(
      `/v1/companies/AAPL/filings?limit=5&cursor=${first.page.nextCursor}`,
    ).expect(400);

    expect(response.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [
        {
          parameter: 'cursor',
          message:
            'The cursor belongs to a list with filingDateFrom=2026-01-01. Send it with the same filters.',
        },
      ],
    });
  });
});
