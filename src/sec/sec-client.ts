// An abstract class, not an interface, so Nest can use it as the injection
// token. It holds no logic, so a fake can implement it.
export abstract class SecClient {
  abstract getSubmissions(cik: string): Promise<unknown>;
  abstract getSubmissionsPage(fileName: string): Promise<unknown>;
}
