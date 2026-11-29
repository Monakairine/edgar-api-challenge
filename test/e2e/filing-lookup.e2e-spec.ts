import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './create-test-app';

describe('GET /v1/filings/{accessionNumber}', () => {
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

  it('returns 0000769993-05-000151 with Goldman Sachs, then Netflix, in companies', async () => {
    const response = await get('/v1/filings/0000769993-05-000151')
      .expect(200)
      .expect('Content-Type', /^application\/json/);

    expect(response.body).toEqual({
      data: {
        accessionNumber: '0000769993-05-000151',
        form: 'SC 13G',
        filingDate: '2005-02-08',
        reportDate: null,
        primaryDocumentUrl:
          'https://www.sec.gov/Archives/edgar/data/886982/000076999305000151/netflixinc.txt',
        companies: [
          { cik: '886982', name: 'GOLDMAN SACHS GROUP INC' },
          { cik: '1065280', name: 'NETFLIX INC' },
        ],
      },
    });
  });

  it("returns the same primaryDocumentUrl as Netflix's list", async () => {
    const lookup = await get('/v1/filings/0000769993-05-000151').expect(200);
    const list = await get(
      '/v1/companies/NFLX/filings?form=SC%2013G&filingDateFrom=2005-02-08&filingDateTo=2005-02-08',
    ).expect(200);

    const fromList = (list.body as { data: { primaryDocumentUrl: string }[] })
      .data[0]?.primaryDocumentUrl;
    expect(fromList).toBeDefined();
    expect(
      (lookup.body as { data: { primaryDocumentUrl: string } }).data
        .primaryDocumentUrl,
    ).toBe(fromList);
  });

  it("returns Apple's 10-K 0000320193-26-000026 with one company", async () => {
    const response = await get('/v1/filings/0000320193-26-000026').expect(200);

    expect(response.body).toEqual({
      data: {
        accessionNumber: '0000320193-26-000026',
        form: '10-K',
        filingDate: '2026-11-03',
        reportDate: '2026-09-26',
        primaryDocumentUrl:
          'https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm',
        companies: [{ cik: '320193', name: 'Apple Inc.' }],
      },
    });
  });

  it('returns a 400 INVALID_ACCESSION_NUMBER problem for 000076999305000151', async () => {
    const response = await get('/v1/filings/000076999305000151')
      .expect(400)
      .expect('Content-Type', /^application\/problem\+json/);

    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      detail:
        'An accession number has the format ##########-##-######, such as 0000320193-26-000026.',
      instance: '/v1/filings/000076999305000151',
      code: 'INVALID_ACCESSION_NUMBER',
      requestId: response.get('X-Request-Id'),
    });
  });

  it('returns a 400 INVALID_ACCESSION_NUMBER problem for other shapes', async () => {
    for (const accessionNumber of [
      '0000769993-05-00015',
      '0000769993_05_000151',
      'abcdefghij-kl-mnopqr',
      '%200000769993-05-000151',
    ]) {
      const response = await get(`/v1/filings/${accessionNumber}`).expect(400);

      expect(response.body).toMatchObject({ code: 'INVALID_ACCESSION_NUMBER' });
    }
  });

  it('returns a 400 INVALID_QUERY problem for ?x=1', async () => {
    const response = await get('/v1/filings/0000320193-26-000026?x=1').expect(
      400,
    );

    expect(response.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [
        { parameter: 'x', message: "x isn't a parameter of this endpoint." },
      ],
    });
  });

  it("returns a 404 FILING_NOT_FOUND problem for 0001288776-15-000008, Google Inc.'s 2014 10-K", async () => {
    const response = await get('/v1/filings/0001288776-15-000008').expect(404);

    expect(response.body).toMatchObject({
      code: 'FILING_NOT_FOUND',
      detail: 'No supported company lists the filing 0001288776-15-000008.',
      instance: '/v1/filings/0001288776-15-000008',
    });
  });
});
