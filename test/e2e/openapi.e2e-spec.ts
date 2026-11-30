import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './create-test-app';

interface Schema {
  allOf?: Schema[];
  properties?: Record<string, Schema>;
  enum?: string[];
  format?: string;
  nullable?: boolean;
}

interface Operation {
  description?: string;
  responses: Record<string, { content?: Record<string, { schema: Schema }> }>;
}

interface OpenApiDocument {
  paths: Record<string, { get: Operation }>;
  components: { schemas: Record<string, Schema> };
}

const COMPANY = '/v1/companies/{ticker}';
const FILINGS = '/v1/companies/{ticker}/filings';
const FILING = '/v1/filings/{accessionNumber}';

describe('OpenAPI document', () => {
  let app: INestApplication<App>;
  let document: OpenApiDocument;
  let documentRequestId: string | undefined;

  beforeAll(async () => {
    app = await createTestApp();
    const response = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200)
      .expect('Content-Type', /^application\/json/);
    document = response.body as OpenApiDocument;
    documentRequestId = response.get('X-Request-Id');
  });

  afterAll(async () => {
    await app.close();
  });

  function codesOf(path: string, status: string): string[] | undefined {
    const schema =
      document.paths[path]?.get.responses[status]?.content?.[
        'application/problem+json'
      ]?.schema;
    return schema?.allOf?.[1]?.properties?.code?.enum;
  }

  it('GET /docs-json lists the three /v1 paths', () => {
    expect(Object.keys(document.paths).sort()).toEqual([
      COMPANY,
      FILINGS,
      FILING,
    ]);
  });

  it('GET /docs serves the UI outside /v1', async () => {
    await request(app.getHttpServer())
      .get('/docs')
      .expect(200)
      .expect('Content-Type', /^text\/html/);
  });

  it('declares format date for filingDate and reportDate', () => {
    const filing = document.components.schemas.Filing?.properties;

    expect(filing?.filingDate?.format).toBe('date');
    expect(filing?.reportDate?.format).toBe('date');
  });

  it('marks reportDate and primaryDocumentUrl as nullable', () => {
    const filing = document.components.schemas.Filing?.properties;

    expect(filing?.reportDate?.nullable).toBe(true);
    expect(filing?.primaryDocumentUrl?.nullable).toBe(true);
    expect(filing?.filingDate?.nullable).toBeUndefined();
  });

  it('documents application/problem+json responses', () => {
    for (const path of [COMPANY, FILINGS, FILING]) {
      for (const status of ['400', '404', '500']) {
        const content = document.paths[path]?.get.responses[status]?.content;

        expect(Object.keys(content ?? {})).toEqual([
          'application/problem+json',
        ]);
      }
    }
  });

  it("lists each endpoint's code values", () => {
    expect(codesOf(COMPANY, '400')).toEqual(['INVALID_QUERY', 'INVALID_PATH']);
    expect(codesOf(COMPANY, '404')).toEqual(['TICKER_NOT_FOUND']);
    expect(codesOf(FILINGS, '400')).toEqual(['INVALID_QUERY', 'INVALID_PATH']);
    expect(codesOf(FILINGS, '404')).toEqual(['TICKER_NOT_FOUND']);
    expect(codesOf(FILING, '400')).toEqual([
      'INVALID_ACCESSION_NUMBER',
      'INVALID_QUERY',
      'INVALID_PATH',
    ]);
    expect(codesOf(FILING, '404')).toEqual(['FILING_NOT_FOUND']);
    for (const path of [COMPANY, FILINGS, FILING]) {
      expect(codesOf(path, '500')).toEqual(['INTERNAL_ERROR']);
    }
  });

  it('describes the pagination behaviour on the list endpoint', () => {
    const description = document.paths[FILINGS]?.get.description ?? '';

    expect(description).toContain('Each page reads the data the app holds');
    expect(description).toContain("repeat the first page's filters");
    expect(description).toContain('never repeats or skips a filing');
    expect(description).toContain('appears from the first page of a new walk');
  });

  it('does not document 502', () => {
    for (const path of [COMPANY, FILINGS, FILING]) {
      expect(Object.keys(document.paths[path]?.get.responses ?? {})).toEqual([
        '200',
        '400',
        '404',
        '500',
      ]);
    }
  });

  it('GET /docs-json carries an X-Request-Id header', () => {
    expect(documentRequestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
