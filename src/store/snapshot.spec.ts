import { savedCompanyHistory } from '../../test/fakes/saved-filings';
import { SUPPORTED_COMPANY_CIKS } from '../config/supported-companies';
import { type CompanyHistory, buildSnapshot, type Snapshot } from './snapshot';

const SHARED_13G = '0000769993-05-000151';

describe('buildSnapshot', () => {
  let snapshot: Snapshot;

  beforeAll(() => {
    snapshot = buildSnapshot(SUPPORTED_COMPANY_CIKS.map(savedCompanyHistory));
  });

  it('holds 113,738 filings for the six companies', () => {
    const listed = [...snapshot.filingsByCik.values()].reduce(
      (total, filings) => total + filings.length,
      0,
    );

    expect(listed).toBe(113_738);
    // 4 filings are listed under two companies, so the index has 4 fewer.
    expect(snapshot.filingsByAccession.size).toBe(113_734);
  });

  it('indexes the 14 tickers of the six companies', () => {
    expect(snapshot.companiesByTicker.size).toBe(14);
    expect(snapshot.companiesByTicker.get('GOOG')).toMatchObject({
      cik: '1652044',
      name: 'Alphabet Inc.',
    });
  });

  it("sorts each company's filings with compareFilings, whatever order they arrive in", () => {
    // SEC's order is compareFilings's order (filing-order.spec.ts), so reversed
    // input only comes back in SEC's order if the snapshot sorts it.
    const apple = savedCompanyHistory('320193');
    const fromReversed = buildSnapshot([
      { ...apple, filings: [...apple.filings].reverse() },
    ]);

    expect(
      fromReversed.filingsByCik
        .get('320193')
        ?.map((filing) => filing.accessionNumber),
    ).toEqual(apple.filings.map((filing) => filing.accessionNumber));
  });

  it('lists 0000769993-05-000151 under Goldman Sachs and Netflix', () => {
    const names = snapshot.filingsByAccession
      .get(SHARED_13G)
      ?.companies.map((company) => company.name);

    expect(names).toEqual(['GOLDMAN SACHS GROUP INC', 'NETFLIX INC']);
  });

  it('sorts the companies of a shared filing by CIK as numbers: 886982, then 1065280', () => {
    const ciks = snapshot.filingsByAccession
      .get(SHARED_13G)
      ?.companies.map((company) => company.cik);

    expect(ciks).toEqual(['886982', '1065280']);
  });

  it("gives the 4 shared filings Goldman Sachs's CIK in their document URL", () => {
    const shared = [...snapshot.filingsByAccession.values()].filter(
      (listed) => listed.companies.length > 1,
    );

    expect(shared).toHaveLength(4);
    for (const { filing } of shared) {
      expect(filing.primaryDocumentUrl).toContain('/edgar/data/886982/');
    }
  });

  it("uses the same filing, and URL, in Netflix's list as in the index", () => {
    const fromNetflix = snapshot.filingsByCik
      .get('1065280')
      ?.find((filing) => filing.accessionNumber === SHARED_13G);

    expect(fromNetflix).toBe(
      snapshot.filingsByAccession.get(SHARED_13G)?.filing,
    );
  });

  it('fails when two companies list the same ticker', () => {
    const company = (cik: string): CompanyHistory => ({
      cik,
      name: `Company ${cik}`,
      tickers: ['SAME'],
      filings: [],
    });

    expect(() => buildSnapshot([company('1'), company('2')])).toThrow(
      'The ticker SAME is listed under CIK 1 and CIK 2.',
    );
  });
});
