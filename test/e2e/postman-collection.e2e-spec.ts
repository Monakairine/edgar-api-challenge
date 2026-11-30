import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './create-test-app';

interface PostmanItem {
  name: string;
  event?: { listen: string; script: { exec: string[] } }[];
  request: { method: string; url: { raw: string } };
}

interface PostmanCollection {
  item: { name: string; item: PostmanItem[] }[];
}

interface Expectation {
  status: number | undefined;
  code: string | undefined;
  savesCursor: boolean;
}

const collection = JSON.parse(
  readFileSync(
    resolve(__dirname, '../../postman/filings-api.postman_collection.json'),
    'utf8',
  ),
) as PostmanCollection;

// The scripts run in Postman, not here. This reads what each script expects,
// the status and the problem code, and the one script that saves the cursor.
function expectationOf(item: PostmanItem): Expectation {
  const script =
    item.event
      ?.find((event) => event.listen === 'test')
      ?.script.exec.join('\n') ?? '';
  const status = /to\.have\.status\((\d{3})\)/.exec(script)?.[1];
  return {
    status: status === undefined ? undefined : Number(status),
    code: /\.code\)\.to\.eql\('([A-Z_]+)'\)/.exec(script)?.[1],
    savesCursor: script.includes("collectionVariables.set('nextCursor'"),
  };
}

describe('Postman collection', () => {
  let app: INestApplication<App>;
  const variables = new Map<string, string>();

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  // In the collection's order, because later requests use the cursor that
  // "First page" saves, as they do in Postman.
  for (const folder of collection.item) {
    for (const item of folder.item) {
      it(`${folder.name} › ${item.name}`, async () => {
        const expected = expectationOf(item);
        const path = item.request.url.raw
          .replace('{{baseUrl}}', '')
          .replace(
            /\{\{(\w+)\}\}/g,
            (_, key: string) => variables.get(key) ?? '',
          );
        const method = item.request.method.toLowerCase() as 'get' | 'post';

        const response = await request(app.getHttpServer())[method](path);
        const body = response.body as {
          code?: string;
          page?: { nextCursor: string | null };
        };

        expect(expected.status).toBeDefined();
        expect(response.status).toBe(expected.status);
        expect(body.code).toBe(expected.code);
        expect(response.get('X-Request-Id')).toBeDefined();
        if (expected.savesCursor) {
          variables.set('nextCursor', body.page?.nextCursor ?? '');
        }
      });
    }
  }
});
