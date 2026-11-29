import {
  type CursorPosition,
  decodeCursor,
  encodeCursor,
  InvalidCursorError,
} from './cursor';

const position: CursorPosition = {
  cik: '320193',
  filters: { form: '10-K' },
  after: {
    filingDate: '2025-10-31',
    acceptanceDateTime: '2025-10-31T06:01:26.000Z',
    accessionNumber: '0000320193-25-000079',
  },
};

function rawCursor(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

describe('cursor', () => {
  it('round-trips a cursor', () => {
    const cursor = encodeCursor(position);

    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(
      decodeCursor(cursor, { cik: '320193', filters: { form: '10-K' } }),
    ).toEqual(position.after);
  });

  it('rejects a malformed cursor', () => {
    const malformed = [
      '',
      'not a cursor',
      Buffer.from('not json').toString('base64url'),
      rawCursor(['an array']),
      rawCursor({ cik: '320193' }),
      // A sort key with a number, and a filter the API doesn't have.
      rawCursor({ ...position, version: 1, after: { filingDate: 1 } }),
      rawCursor({ ...position, version: 1, filters: { forms: '10-K' } }),
    ];

    for (const cursor of malformed) {
      expect(() =>
        decodeCursor(cursor, { cik: '320193', filters: { form: '10-K' } }),
      ).toThrow(
        new InvalidCursorError(
          "The cursor is malformed. Send the previous page's nextCursor as it is.",
        ),
      );
    }
  });

  it('rejects an unknown version', () => {
    const cursor = rawCursor({ ...position, version: 2 });

    expect(() =>
      decodeCursor(cursor, { cik: '320193', filters: { form: '10-K' } }),
    ).toThrow(
      'The cursor has an unknown version. Request the first page again.',
    );
  });

  it('rejects a cursor made for another company', () => {
    expect(() =>
      decodeCursor(encodeCursor(position), {
        cik: '1065280',
        filters: { form: '10-K' },
      }),
    ).toThrow("The cursor belongs to another company's list.");
  });

  it('rejects a cursor made for other filters', () => {
    const cursor = encodeCursor(position);
    const expected =
      'The cursor belongs to a list with form=10-K. Send it with the same filters.';

    // A missing filter, an added one, and a different value.
    expect(() => decodeCursor(cursor, { cik: '320193', filters: {} })).toThrow(
      expected,
    );
    expect(() =>
      decodeCursor(cursor, {
        cik: '320193',
        filters: { form: '10-K', filingDateFrom: '2020-01-01' },
      }),
    ).toThrow(expected);
    expect(() =>
      decodeCursor(cursor, { cik: '320193', filters: { form: '10-Q' } }),
    ).toThrow(expected);
  });

  it('names the absence of filters when the cursor was made without any', () => {
    const cursor = encodeCursor({ ...position, filters: {} });

    expect(() =>
      decodeCursor(cursor, { cik: '320193', filters: { form: '10-K' } }),
    ).toThrow(
      'The cursor belongs to a list without filters. Send it without filters.',
    );
  });
});
