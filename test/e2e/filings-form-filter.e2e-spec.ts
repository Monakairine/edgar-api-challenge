import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { savedFilingHistory } from '../fakes/saved-filings';
import { createTestApp } from './create-test-app';

interface ListBody {
  data: { accessionNumber: string; form: string }[];
  page: { limit: number; nextCursor: string | null };
}

const appleHistory = savedFilingHistory('320193');

function appleAccessionsOf(form: string): string[] {
  return appleHistory
    .filter((filing) => filing.form === form)
    .map((filing) => filing.accessionNumber);
}

describe('GET /v1/companies/{ticker}/filings?form=', () => {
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

  function forms(body: ListBody): string[] {
    return [...new Set(body.data.map((filing) => filing.form))];
  }

  function accessions(body: ListBody): string[] {
    return body.data.map((filing) => filing.accessionNumber);
  }

  it("form=10-K returns only Apple's 10-K filings", async () => {
    const body = await list('/v1/companies/AAPL/filings?form=10-K&limit=100');

    expect(forms(body)).toEqual(['10-K']);
    expect(accessions(body)).toEqual(appleAccessionsOf('10-K'));
  });

  it('form=10-K/A returns only amendments', async () => {
    const body = await list('/v1/companies/AAPL/filings?form=10-K/A');

    expect(forms(body)).toEqual(['10-K/A']);
    expect(accessions(body)).toEqual(appleAccessionsOf('10-K/A'));
  });

  it("form=DEF%2014A returns Apple's proxy statements", async () => {
    const body = await list(
      '/v1/companies/AAPL/filings?form=DEF%2014A&limit=100',
    );

    expect(forms(body)).toEqual(['DEF 14A']);
    expect(body.data).toHaveLength(32);
  });

  it('two form parameters return 400', async () => {
    const response = await get(
      '/v1/companies/AAPL/filings?form=10-K&form=10-Q',
    ).expect(400);

    expect(response.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [
        {
          parameter: 'form',
          message: 'form must be one form type, such as 10-K.',
        },
      ],
    });
  });

  it('form= and form=%20 return 400', async () => {
    for (const form of ['', '%20']) {
      const response = await get(
        `/v1/companies/AAPL/filings?form=${form}`,
      ).expect(400);

      expect(response.body).toMatchObject({
        code: 'INVALID_QUERY',
        errors: [{ parameter: 'form' }],
      });
    }
  });

  it("form=10-K&limit=31 returns all 31 of Apple's 10-K filings with nextCursor null", async () => {
    const body = await list('/v1/companies/AAPL/filings?form=10-K&limit=31');

    expect(body.data).toHaveLength(31);
    expect(body.page.nextCursor).toBeNull();
  });

  it('a cursor sent with the same form returns the next page, with only that form', async () => {
    const first = await list('/v1/companies/AAPL/filings?form=10-K&limit=10');

    // The same filter, written in lowercase.
    const second = await list(
      `/v1/companies/AAPL/filings?form=10-k&limit=10&cursor=${first.page.nextCursor}`,
    );

    expect(accessions(second)).toEqual(appleAccessionsOf('10-K').slice(10, 20));
  });

  it('a cursor sent without its form filter returns 400 naming cursor', async () => {
    const first = await list('/v1/companies/AAPL/filings?form=10-K&limit=10');

    const response = await get(
      `/v1/companies/AAPL/filings?cursor=${first.page.nextCursor}`,
    ).expect(400);

    expect(response.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [
        {
          parameter: 'cursor',
          message:
            'The cursor belongs to a list with form=10-K. Send it with the same filters.',
        },
      ],
    });
  });

  it('a cursor sent with an extra filter returns 400 naming cursor', async () => {
    const first = await list('/v1/companies/AAPL/filings');

    const response = await get(
      `/v1/companies/AAPL/filings?form=10-K&cursor=${first.page.nextCursor}`,
    ).expect(400);

    expect(response.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [
        {
          parameter: 'cursor',
          message:
            'The cursor belongs to a list without filters. Send it without filters.',
        },
      ],
    });
  });
});
