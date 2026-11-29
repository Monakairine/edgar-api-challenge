import type { FilingRow } from '../sec/submissions-mapper';
import { documentUrl, linkCik } from './document-url';
import { compareFilings } from './filing-order';

export interface CompanyHistory {
  cik: string;
  name: string;
  tickers: readonly string[];
  filings: readonly FilingRow[];
}

export interface Company {
  readonly cik: string;
  readonly name: string;
  readonly tickers: readonly string[];
}

export interface Filing extends Readonly<FilingRow> {
  readonly primaryDocumentUrl: string | null;
}

export interface ListedFiling {
  readonly filing: Filing;
  // Sorted by CIK as numbers, so the first company is the one in the URL.
  readonly companies: readonly Company[];
}

// The read-only data every request reads. A refresh builds a new snapshot
// instead of changing this one.
export interface Snapshot {
  readonly companiesByTicker: ReadonlyMap<string, Company>;
  readonly filingsByCik: ReadonlyMap<string, readonly Filing[]>;
  readonly filingsByAccession: ReadonlyMap<string, ListedFiling>;
}

interface CompanyFilings {
  company: Company;
  filings: readonly FilingRow[];
}

interface Listing {
  row: FilingRow;
  companies: Company[];
}

export function buildSnapshot(histories: readonly CompanyHistory[]): Snapshot {
  const companyFilings = histories.map((history) => ({
    company: toCompany(history),
    filings: history.filings,
  }));
  const filingsByAccession = toListedFilings(listByAccession(companyFilings));
  return {
    companiesByTicker: indexTickers(
      companyFilings.map(({ company }) => company),
    ),
    filingsByCik: new Map(
      histories.map((history) => [
        history.cik,
        sortedFilingsOf(history, filingsByAccession),
      ]),
    ),
    filingsByAccession,
  };
}

function toCompany(history: CompanyHistory): Company {
  return { cik: history.cik, name: history.name, tickers: history.tickers };
}

// A filing can be listed under two of the companies (K34). Its copies agree on
// every field the API returns, so the first copy is kept.
function listByAccession(
  companyFilings: readonly CompanyFilings[],
): Map<string, Listing> {
  const listings = new Map<string, Listing>();
  for (const { company, filings } of companyFilings) {
    for (const row of filings) {
      const listing = listings.get(row.accessionNumber);
      if (listing) {
        listing.companies.push(company);
      } else {
        listings.set(row.accessionNumber, { row, companies: [company] });
      }
    }
  }
  return listings;
}

function toListedFilings(
  listings: Map<string, Listing>,
): Map<string, ListedFiling> {
  const listed = new Map<string, ListedFiling>();
  for (const [accessionNumber, { row, companies }] of listings) {
    const sorted = [...companies].sort((a, b) => Number(a.cik) - Number(b.cik));
    const cik = linkCik(sorted.map((company) => company.cik));
    listed.set(accessionNumber, {
      filing: {
        ...row,
        primaryDocumentUrl: documentUrl(
          cik,
          row.accessionNumber,
          row.primaryDocument,
        ),
      },
      companies: sorted,
    });
  }
  return listed;
}

// Each company's list holds the same Filing objects as the accession index, so
// a shared filing has one URL everywhere.
function sortedFilingsOf(
  history: CompanyHistory,
  filingsByAccession: ReadonlyMap<string, ListedFiling>,
): Filing[] {
  return history.filings
    .flatMap((row) => filingsByAccession.get(row.accessionNumber)?.filing ?? [])
    .sort(compareFilings);
}

// SEC maps each ticker to one company. If two companies ever listed the same
// ticker, a lookup would have to guess, so building the snapshot fails instead.
function indexTickers(companies: readonly Company[]): Map<string, Company> {
  const byTicker = new Map<string, Company>();
  for (const company of companies) {
    for (const ticker of company.tickers) {
      const other = byTicker.get(ticker);
      if (other) {
        throw new Error(
          `The ticker ${ticker} is listed under CIK ${other.cik} and CIK ${company.cik}.`,
        );
      }
      byTicker.set(ticker, company);
    }
  }
  return byTicker;
}
