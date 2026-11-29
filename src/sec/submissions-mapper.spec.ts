import { readSnapshotJson } from '../../test/fakes/saved-sec-data';
import { SecResponseError } from './sec-errors';
import {
  type CompanySubmissions,
  parseSubmissions,
  parseSubmissionsPage,
} from './submissions-mapper';

const APPLE_MAIN = 'CIK0000320193.json';
const APPLE_PAGE = 'CIK0000320193-submissions-001.json';

function apple(): CompanySubmissions {
  return parseSubmissions(readSnapshotJson(APPLE_MAIN), APPLE_MAIN);
}

function onePage(overrides: Record<string, unknown> = {}): unknown {
  return {
    accessionNumber: ['0000000000-26-000001'],
    form: ['8-K'],
    filingDate: ['2026-01-02'],
    reportDate: ['2026-01-01'],
    acceptanceDateTime: ['2026-01-02T21:00:00.000Z'],
    primaryDocument: ['doc.htm'],
    ...overrides,
  };
}

describe('parseSubmissions', () => {
  it("pivots Apple's recent columns into 1,008 rows", () => {
    expect(apple().recentFilings).toHaveLength(1008);
  });

  it("keeps each row's fields together", () => {
    const formFour = apple().recentFilings.find(
      (row) => row.accessionNumber === '0001140361-26-045775',
    );

    expect(formFour).toMatchObject({ form: '4', filingDate: '2026-11-25' });
  });

  it('maps an empty reportDate to null', () => {
    const [newest] = apple().recentFilings;

    expect(newest).toMatchObject({
      accessionNumber: '0001950047-26-011560',
      form: '144',
      reportDate: null,
    });
  });

  it('removes the padding from the CIK "0000320193"', () => {
    expect(apple().cik).toBe('320193');
  });

  it("reads Alphabet's tickers GOOGL, GOOG, GOOGM and GOOGN", () => {
    const alphabet = parseSubmissions(
      readSnapshotJson('CIK0001652044.json'),
      'CIK0001652044.json',
    );

    expect(alphabet.tickers).toEqual(['GOOGL', 'GOOG', 'GOOGM', 'GOOGN']);
  });

  it("lists Apple's older page by file name", () => {
    expect(apple().pageFileNames).toEqual([APPLE_PAGE]);
  });

  it("rejects a page file name that doesn't match the pattern", () => {
    const json = structuredClone(readSnapshotJson(APPLE_MAIN)) as {
      filings: { files: { name: string }[] };
    };
    json.filings.files = [{ name: '../secrets.json' }];

    expect(() => parseSubmissions(json, APPLE_MAIN)).toThrow(
      `${APPLE_MAIN}: filings.files[0].name "../secrets.json" isn't a submissions page file name`,
    );
  });
});

describe('parseSubmissionsPage', () => {
  it("parses Apple's page 001 into 1,278 rows", () => {
    expect(
      parseSubmissionsPage(readSnapshotJson(APPLE_PAGE), APPLE_PAGE),
    ).toHaveLength(1278);
  });

  it('maps an empty primaryDocument to null', () => {
    const rows = parseSubmissionsPage(readSnapshotJson(APPLE_PAGE), APPLE_PAGE);
    const tenK1996 = rows.find(
      (row) => row.accessionNumber === '0000320193-96-000023',
    );

    expect(tenK1996).toMatchObject({ form: '10-K', primaryDocument: null });
  });

  it('fails on columns of different lengths', () => {
    const page = onePage({ form: ['8-K', '4'] });

    expect(() => parseSubmissionsPage(page, 'page.json')).toThrow(
      new SecResponseError(
        'page.json: form has 2 values, but accessionNumber has 1',
      ),
    );
  });

  it('fails with a clear error when a field is missing or has the wrong type', () => {
    expect(() =>
      parseSubmissionsPage(onePage({ form: undefined }), 'page.json'),
    ).toThrow('page.json: form must be an array');
    expect(() =>
      parseSubmissionsPage(onePage({ reportDate: [20260101] }), 'page.json'),
    ).toThrow('page.json: reportDate[0] must be a string');
  });
});
