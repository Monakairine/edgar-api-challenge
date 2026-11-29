import type { FilingSortKey } from '../store/filing-order';
import { paginate, type PageRequest } from './paginate';

// Filings 1 to n, newest first: filing n is the newest. Each is filed on its
// own day, so the order is the reverse of the numbers.
function filing(n: number): FilingSortKey {
  const day = String(n).padStart(2, '0');
  return {
    filingDate: `2026-01-${day}`,
    acceptanceDateTime: `2026-01-${day}T12:00:00.000Z`,
    accessionNumber: `0000000000-26-0000${day}`,
  };
}

function filings(...numbers: number[]): FilingSortKey[] {
  return numbers.map(filing);
}

function numbers(page: readonly FilingSortKey[]): number[] {
  return page.map((item) => Number(item.filingDate.slice(-2)));
}

const request: PageRequest = { cik: '320193', filters: {}, limit: 2 };

describe('paginate', () => {
  it("returns the filings after the cursor's key", () => {
    const list = filings(5, 4, 3, 2, 1);

    const first = paginate(list, request);
    const second = paginate(list, {
      ...request,
      cursor: first.nextCursor ?? undefined,
    });

    expect(numbers(first.items)).toEqual([5, 4]);
    expect(numbers(second.items)).toEqual([3, 2]);
    expect(second.nextCursor).not.toBeNull();
  });

  it('returns nextCursor null on the last page', () => {
    const list = filings(3, 2, 1);
    const first = paginate(list, request);

    const last = paginate(list, {
      ...request,
      cursor: first.nextCursor ?? undefined,
    });

    expect(numbers(last.items)).toEqual([1]);
    expect(last.nextCursor).toBeNull();
  });

  it('returns nextCursor null when the last page has exactly limit filings', () => {
    const list = filings(4, 3, 2, 1);
    const first = paginate(list, request);

    const last = paginate(list, {
      ...request,
      cursor: first.nextCursor ?? undefined,
    });

    expect(numbers(last.items)).toEqual([2, 1]);
    expect(last.nextCursor).toBeNull();
  });

  it('does not repeat filings when new ones are added at the top', () => {
    const first = paginate(filings(5, 4, 3, 2, 1), request);

    const second = paginate(filings(7, 6, 5, 4, 3, 2, 1), {
      ...request,
      cursor: first.nextCursor ?? undefined,
    });

    expect(numbers(second.items)).toEqual([3, 2]);
  });

  it("still works when the cursor's filing is removed", () => {
    const first = paginate(filings(5, 4, 3, 2, 1), request);

    const second = paginate(filings(5, 3, 2, 1), {
      ...request,
      cursor: first.nextCursor ?? undefined,
    });

    expect(numbers(second.items)).toEqual([3, 2]);
  });

  it('lets limit change between pages', () => {
    const list = filings(5, 4, 3, 2, 1);
    const first = paginate(list, request);

    const second = paginate(list, {
      ...request,
      limit: 3,
      cursor: first.nextCursor ?? undefined,
    });

    expect(numbers(second.items)).toEqual([3, 2, 1]);
    expect(second.nextCursor).toBeNull();
  });

  it('orders filings on the same day by acceptance time, then accession number', () => {
    const sameDay = (time: string, accession: string): FilingSortKey => ({
      filingDate: '2026-01-01',
      acceptanceDateTime: `2026-01-01T${time}.000Z`,
      accessionNumber: accession,
    });
    const list = [
      sameDay('16:00:00', '0000000000-26-000001'),
      sameDay('09:00:00', '0000000000-26-000003'),
      sameDay('09:00:00', '0000000000-26-000002'),
    ];

    const first = paginate(list, { ...request, limit: 1 });
    const second = paginate(list, {
      ...request,
      limit: 1,
      cursor: first.nextCursor ?? undefined,
    });
    const third = paginate(list, {
      ...request,
      limit: 1,
      cursor: second.nextCursor ?? undefined,
    });

    expect([first, second, third].map((page) => page.items[0])).toEqual(list);
  });

  it('returns an empty page with nextCursor null for an empty list', () => {
    expect(paginate([], request)).toEqual({ items: [], nextCursor: null });
  });
});
