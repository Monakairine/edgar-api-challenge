export class SecNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecNotFoundError';
  }
}
