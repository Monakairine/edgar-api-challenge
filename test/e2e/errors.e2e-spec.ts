import {
  Controller,
  Get,
  type INestApplication,
  Module,
  Param,
} from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './create-test-app';

@Controller('test-only')
class TestOnlyController {
  @Get('unexpected')
  unexpected(): never {
    throw new Error('internal detail that must not leak');
  }

  @Get('echo/:value')
  echo(@Param('value') value: string): string {
    return value;
  }
}

@Module({ controllers: [TestOnlyController] })
class TestOnlyModule {}

describe('error responses', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp({ extraModules: [TestOnlyModule] });
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /v1/unknown returns a 404 ROUTE_NOT_FOUND problem whose requestId equals X-Request-Id', async () => {
    const response = await request(app.getHttpServer())
      .get('/v1/unknown?x=1')
      .expect(404)
      .expect('Content-Type', /^application\/problem\+json/);

    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      detail: 'No endpoint matches this method and path.',
      instance: '/v1/unknown',
      code: 'ROUTE_NOT_FOUND',
      requestId: response.get('X-Request-Id'),
    });
  });

  it('an unexpected exception returns a 500 INTERNAL_ERROR problem', async () => {
    const response = await request(app.getHttpServer())
      .get('/v1/test-only/unexpected')
      .expect(500);

    expect(response.body).toMatchObject({
      status: 500,
      title: 'Internal Server Error',
      code: 'INTERNAL_ERROR',
      detail: 'An unexpected error occurred.',
    });
    expect(response.text).not.toContain('internal detail');
  });

  it('ignores a malformed JSON body, because the app parses no bodies', async () => {
    const response = await request(app.getHttpServer())
      .get('/v1/unknown')
      .set('Content-Type', 'application/json')
      .send('{not json')
      .expect(404);

    expect(response.body).toMatchObject({ code: 'ROUTE_NOT_FOUND' });
  });

  it('a malformed % escape in the path returns a 400 INVALID_PATH problem', async () => {
    const response = await request(app.getHttpServer())
      .get('/v1/test-only/echo/%E0%A4%A')
      .expect(400)
      .expect('Content-Type', /^application\/problem\+json/);

    expect(response.body).toMatchObject({
      code: 'INVALID_PATH',
      requestId: response.get('X-Request-Id'),
    });
  });
});
