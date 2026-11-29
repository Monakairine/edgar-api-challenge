import { documentUrl, linkCik } from './document-url';

describe('documentUrl', () => {
  it("builds https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm for Apple's 10-K", () => {
    expect(
      documentUrl('320193', '0000320193-26-000026', 'aapl-20260926.htm'),
    ).toBe(
      'https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/aapl-20260926.htm',
    );
  });

  it('keeps the rendering folder in xslF345X06/form4.xml', () => {
    expect(
      documentUrl('320193', '0001140361-26-045775', 'xslF345X06/form4.xml'),
    ).toBe(
      'https://www.sec.gov/Archives/edgar/data/320193/000114036126045775/xslF345X06/form4.xml',
    );
  });

  it('encodes each path segment on its own', () => {
    expect(
      documentUrl('320193', '0000320193-26-000026', 'a folder/a b#c.htm'),
    ).toBe(
      'https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/a%20folder/a%20b%23c.htm',
    );
  });

  it('returns null without a primary document', () => {
    expect(documentUrl('320193', '0000320193-96-000023', null)).toBeNull();
  });
});

describe('linkCik', () => {
  it('picks 886982 for a filing listed under 1065280 and 886982', () => {
    expect(linkCik(['1065280', '886982'])).toBe('886982');
  });

  it('compares CIKs as numbers, not strings', () => {
    // As strings, "1326801" sorts before "886982".
    expect(linkCik(['1326801', '886982'])).toBe('886982');
  });

  it('returns the only CIK of a filing listed once', () => {
    expect(linkCik(['320193'])).toBe('320193');
  });
});
