const ARCHIVES_URL = 'https://www.sec.gov/Archives/edgar/data/';

// Archive paths take the unpadded CIK; a padded one only works through a 301
// redirect (K23). The folder is the accession number without dashes (K22).
export function documentUrl(
  cik: string,
  accessionNumber: string,
  primaryDocument: string | null,
): string | null {
  if (primaryDocument === null) {
    return null;
  }
  const folder = accessionNumber.replaceAll('-', '');
  // XML forms keep a rendering folder, such as xslF345X06/, which shows the
  // form as HTML. So each segment is encoded on its own, and the / stays (K24).
  const path = primaryDocument.split('/').map(encodeURIComponent).join('/');
  return `${ARCHIVES_URL}${cik}/${folder}/${path}`;
}

// A filing listed under two supported companies has a valid URL under each.
// Taking the lowest CIK, compared as numbers, gives the filing the same URL in
// every endpoint (#13).
export function linkCik(ciks: readonly string[]): string {
  const [lowest] = [...ciks].sort((a, b) => Number(a) - Number(b));
  if (lowest === undefined) {
    throw new Error('A filing needs at least one CIK.');
  }
  return lowest;
}
