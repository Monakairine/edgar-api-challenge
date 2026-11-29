import { Logger } from '@nestjs/common';
import { FixtureSecClient } from '../../test/fakes/fixture-sec-client';
import { snapshotFileNames } from '../../test/fakes/saved-sec-data';
import {
  CompanyLoadError,
  InMemoryFilingStore,
} from './in-memory-filing-store';

const NETFLIX_PAGE = 'CIK0001065280-submissions-001.json';

describe('InMemoryFilingStore', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("requests each company's main file and all 48 older pages", async () => {
    const secClient = new FixtureSecClient();

    await new InMemoryFilingStore(secClient).load();

    expect(secClient.requestedFiles).toHaveLength(54);
    expect([...secClient.requestedFiles].sort()).toEqual(snapshotFileNames());
  });

  it('fails when one page is missing', async () => {
    const secClient = new FixtureSecClient([NETFLIX_PAGE]);
    const store = new InMemoryFilingStore(secClient);

    const loading = store.load();

    await expect(loading).rejects.toBeInstanceOf(CompanyLoadError);
    await expect(loading).rejects.toThrow(
      `Couldn't load ${NETFLIX_PAGE} for CIK 1065280: No saved SEC response for ${NETFLIX_PAGE}.`,
    );
    expect(secClient.requestedFiles.at(-1)).toBe(NETFLIX_PAGE);
    expect(() => store.current()).toThrow('The filings have not been loaded.');
  });

  it("current() returns the same snapshot until it's replaced", async () => {
    const store = new InMemoryFilingStore(new FixtureSecClient());
    await store.load();
    const first = store.current();

    expect(store.current()).toBe(first);

    await store.load();

    expect(store.current()).not.toBe(first);
  });
});
