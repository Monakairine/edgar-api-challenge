import type { Filing } from '../store/snapshot';

// acceptanceDateTime only orders the filings, so the API doesn't return it (#5).
export interface FilingResponse {
  accessionNumber: string;
  form: string;
  filingDate: string;
  reportDate: string | null;
  primaryDocumentUrl: string | null;
}

export function toFilingResponse(filing: Filing): FilingResponse {
  return {
    accessionNumber: filing.accessionNumber,
    form: filing.form,
    filingDate: filing.filingDate,
    reportDate: filing.reportDate,
    primaryDocumentUrl: filing.primaryDocumentUrl,
  };
}
