import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './create-test-app';

describe('GET /v1/companies/{ticker}', () => {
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

  it('GET /v1/companies/AAPL returns Apple inside data', async () => {
    const response = await get('/v1/companies/AAPL')
      .expect(200)
      .expect('Content-Type', /^application\/json/);

    expect(response.body).toEqual({
      data: { cik: '320193', name: 'Apple Inc.', tickers: ['AAPL'] },
    });
  });

  it('GET /v1/companies/aapl returns Apple', async () => {
    const response = await get('/v1/companies/aapl').expect(200);

    expect(response.body).toMatchObject({ data: { cik: '320193' } });
  });

  it('GET /v1/companies/%20aapl%20 trims the ticker and returns Apple', async () => {
    const response = await get('/v1/companies/%20aapl%20').expect(200);

    expect(response.body).toMatchObject({ data: { cik: '320193' } });
  });

  it('GOOG, GOOGL, GOOGM and GOOGN all return Alphabet', async () => {
    for (const ticker of ['GOOG', 'GOOGL', 'GOOGM', 'GOOGN']) {
      const response = await get(`/v1/companies/${ticker}`).expect(200);

      expect(response.body).toEqual({
        data: {
          cik: '1652044',
          name: 'Alphabet Inc.',
          tickers: ['GOOGL', 'GOOG', 'GOOGM', 'GOOGN'],
        },
      });
    }
  });

  it('GS-PA returns Goldman Sachs', async () => {
    const response = await get('/v1/companies/GS-PA').expect(200);

    expect(response.body).toMatchObject({
      data: { cik: '886982', name: 'GOLDMAN SACHS GROUP INC' },
    });
  });

  it('NFLX returns the name exactly as SEC sends it, "NETFLIX INC"', async () => {
    const response = await get('/v1/companies/NFLX').expect(200);

    expect(response.body).toMatchObject({ data: { name: 'NETFLIX INC' } });
  });

  it('FB returns a 404 TICKER_NOT_FOUND problem', async () => {
    const response = await get('/v1/companies/FB')
      .expect(404)
      .expect('Content-Type', /^application\/problem\+json/);

    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      detail: 'No supported company has the ticker FB.',
      instance: '/v1/companies/FB',
      code: 'TICKER_NOT_FOUND',
      requestId: response.get('X-Request-Id'),
    });
  });

  it('MSFT returns a 404 TICKER_NOT_FOUND problem', async () => {
    const response = await get('/v1/companies/MSFT').expect(404);

    expect(response.body).toMatchObject({ code: 'TICKER_NOT_FOUND' });
  });

  it('sets X-Request-Id on a 200', async () => {
    const response = await get('/v1/companies/AAPL').expect(200);

    expect(response.get('X-Request-Id')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('POST /v1/companies/AAPL returns a 404 ROUTE_NOT_FOUND problem', async () => {
    const response = await request(app.getHttpServer())
      .post('/v1/companies/AAPL')
      .expect(404);

    expect(response.body).toMatchObject({ code: 'ROUTE_NOT_FOUND' });
  });

  it('GET /v1/companies/AAPL?x=1 returns 400 INVALID_QUERY naming x', async () => {
    const response = await get('/v1/companies/AAPL?x=1')
      .expect(400)
      .expect('Content-Type', /^application\/problem\+json/);

    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      detail: 'One or more query parameters are invalid.',
      instance: '/v1/companies/AAPL',
      code: 'INVALID_QUERY',
      requestId: response.get('X-Request-Id'),
      errors: [
        { parameter: 'x', message: "x isn't a parameter of this endpoint." },
      ],
    });
  });

  it('two unknown parameters return two entries in errors[]', async () => {
    const response = await get('/v1/companies/AAPL?x=1&form=').expect(400);

    expect(response.body).toMatchObject({
      code: 'INVALID_QUERY',
      errors: [
        { parameter: 'x', message: "x isn't a parameter of this endpoint." },
        {
          parameter: 'form',
          message: "form isn't a parameter of this endpoint.",
        },
      ],
    });
  });

  it('GET /v1/companies/%E0%A4%A returns a 400 INVALID_PATH problem', async () => {
    const response = await get('/v1/companies/%E0%A4%A').expect(400);

    expect(response.body).toMatchObject({
      code: 'INVALID_PATH',
      instance: '/v1/companies/%E0%A4%A',
    });
  });
});
