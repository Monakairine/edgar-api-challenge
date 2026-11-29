import { SecNotFoundError } from '../../src/sec/sec-errors';
import { FixtureSecClient } from './fixture-sec-client';

describe('FixtureSecClient', () => {
  let client: FixtureSecClient;

  beforeEach(() => {
    client = new FixtureSecClient();
  });

  it("returns Apple's saved submissions for CIK 320193", async () => {
    const submissions = (await client.getSubmissions('320193')) as {
      cik: string;
      name: string;
    };

    expect(submissions).toMatchObject({
      cik: '0000320193',
      name: 'Apple Inc.',
    });
  });

  it('returns an older page by file name', async () => {
    const page = (await client.getSubmissionsPage(
      'CIK0000320193-submissions-001.json',
    )) as { accessionNumber: string[] };

    expect(page.accessionNumber).toHaveLength(1278);
  });

  it('throws SecNotFoundError for an unknown CIK', async () => {
    await expect(client.getSubmissions('999999')).rejects.toBeInstanceOf(
      SecNotFoundError,
    );
  });

  it("throws SecNotFoundError for CIK 1288776, which has a saved file but isn't one of the six", async () => {
    await expect(client.getSubmissions('1288776')).rejects.toBeInstanceOf(
      SecNotFoundError,
    );
  });

  it('throws SecNotFoundError for the page CIK0001288776-submissions-001.json', async () => {
    await expect(
      client.getSubmissionsPage('CIK0001288776-submissions-001.json'),
    ).rejects.toBeInstanceOf(SecNotFoundError);
  });

  it('throws SecNotFoundError for a file it was told is missing', async () => {
    const withoutPage = new FixtureSecClient([
      'CIK0000320193-submissions-001.json',
    ]);

    await expect(
      withoutPage.getSubmissionsPage('CIK0000320193-submissions-001.json'),
    ).rejects.toBeInstanceOf(SecNotFoundError);
  });

  it('records every file it is asked for', async () => {
    await client.getSubmissions('320193');
    await client.getSubmissionsPage('CIK0000320193-submissions-001.json');

    expect(client.requestedFiles).toEqual([
      'CIK0000320193.json',
      'CIK0000320193-submissions-001.json',
    ]);
  });
});
