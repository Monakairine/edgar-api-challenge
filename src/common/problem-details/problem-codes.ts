// Each code's HTTP status lives here, so a code can't be sent with the wrong one.
// The codes are part of the API contract: add new ones, never rename them.
export const PROBLEM_STATUS = {
  INVALID_QUERY: 400,
  INVALID_ACCESSION_NUMBER: 400,
  INVALID_PATH: 400,
  TICKER_NOT_FOUND: 404,
  FILING_NOT_FOUND: 404,
  ROUTE_NOT_FOUND: 404,
  INTERNAL_ERROR: 500,
} as const;

export type ProblemCode = keyof typeof PROBLEM_STATUS;
