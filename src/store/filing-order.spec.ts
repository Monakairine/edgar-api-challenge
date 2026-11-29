import { savedFilingHistory } from '../../test/fakes/saved-filings';
import { SUPPORTED_COMPANY_CIKS } from '../config/supported-companies';
import { compareFilings, type FilingSortKey } from './filing-order';

function key(
  filingDate: string,
  acceptanceDateTime: string,
  accessionNumber: string,
): FilingSortKey {
  return { filingDate, acceptanceDateTime, accessionNumber };
}

function accessionNumbers(filings: FilingSortKey[]): string[] {
  return filings.map((filing) => filing.accessionNumber);
}

// A fixed shuffle, so the test gives the same input on every run.
function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  let seed = 42;
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

describe('compareFilings', () => {
  it('orders by filingDate, then acceptanceDateTime, then accessionNumber, all descending', () => {
    const filings = [
      key('2026-01-01', '2026-01-01T10:00:00.000Z', '0000000000-26-000001'),
      key('2026-01-02', '2026-01-02T09:00:00.000Z', '0000000000-26-000002'),
      key('2026-01-02', '2026-01-02T11:00:00.000Z', '0000000000-26-000003'),
      key('2026-01-02', '2026-01-02T11:00:00.000Z', '0000000000-26-000004'),
    ];

    expect(accessionNumbers([...filings].sort(compareFilings))).toEqual([
      '0000000000-26-000004',
      '0000000000-26-000003',
      '0000000000-26-000002',
      '0000000000-26-000001',
    ]);
  });

  it("reproduces SEC's order for all 113,738 saved filings of the six companies", () => {
    let filings = 0;
    let ties = 0;
    for (const cik of SUPPORTED_COMPANY_CIKS) {
      const history = savedFilingHistory(cik);
      filings += history.length;
      ties += history.filter(
        (filing, index) =>
          index > 0 &&
          filing.filingDate === history[index - 1]?.filingDate &&
          filing.acceptanceDateTime === history[index - 1]?.acceptanceDateTime,
      ).length;

      expect(accessionNumbers([...history].sort(compareFilings))).toEqual(
        accessionNumbers(history),
      );
    }

    expect(filings).toBe(113_738);
    // Pairs that only the accession number orders (Q12).
    expect(ties).toBe(766);
  });

  it('gives the same result for shuffled input', () => {
    const history = savedFilingHistory('320193');

    expect(accessionNumbers(shuffled(history).sort(compareFilings))).toEqual(
      accessionNumbers(history),
    );
  });
});
