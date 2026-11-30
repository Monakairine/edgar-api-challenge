import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

const DESCRIPTION =
  'A read-only REST API over SEC EDGAR filings for six companies: Apple, Meta, Alphabet, Amazon, Netflix and Goldman Sachs. Every error is an RFC 9457 problem (application/problem+json) with a code that names it.';

// The UI is at /docs and the JSON document at /docs-json, outside /v1.
export function setupOpenApi(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Filings API')
    .setDescription(DESCRIPTION)
    .setVersion('1')
    .build();
  // A factory, so the document is built when it's first requested, after
  // configureApp() has set the /v1 prefix.
  SwaggerModule.setup('docs', app, () =>
    SwaggerModule.createDocument(app, config),
  );
}
