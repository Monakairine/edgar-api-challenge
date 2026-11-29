// An abstract class, not an interface, so Nest can use it as the injection
// token. It holds no logic, so a fake can implement it.
export abstract class SecClient {
  abstract getSubmissions(cik: string): Promise<unknown>;
  abstract getSubmissionsPage(fileName: string): Promise<unknown>;
}

// data.sec.gov answers 404 unless the CIK in the file name has exactly 10
// digits (K1).
export function mainFileName(cik: string): string {
  return `CIK${cik.padStart(10, '0')}.json`;
}
