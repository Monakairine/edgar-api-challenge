import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './create-test-app';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('request id', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('sets a UUID X-Request-Id on a 404', async () => {
    const response = await request(app.getHttpServer())
      .get('/v1/unknown')
      .expect(404);

    expect(response.get('X-Request-Id')).toMatch(UUID);
  });

  it('ignores the X-Request-Id sent by the client', async () => {
    const response = await request(app.getHttpServer())
      .get('/v1/unknown')
      .set('X-Request-Id', 'chosen-by-the-client');

    expect(response.get('X-Request-Id')).toMatch(UUID);
  });

  it('gives each request a different id', async () => {
    const server = app.getHttpServer();
    const [first, second] = await Promise.all([
      request(server).get('/v1/unknown'),
      request(server).get('/v1/unknown'),
    ]);

    expect(first.get('X-Request-Id')).not.toBe(second.get('X-Request-Id'));
  });
});
