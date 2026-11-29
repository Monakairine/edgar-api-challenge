export class SecNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecNotFoundError';
  }
}

export class SecResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecResponseError';
  }
}

// SEC answers 403 when it blocks a client or the User-Agent is undeclared, so
// it doesn't always mean the rate limit was hit (K40).
export class SecForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecForbiddenError';
  }
}

export class SecUnavailableError extends Error {
  constructor(
    readonly url: string,
    readonly attempts: number,
    cause: unknown,
  ) {
    super(`SEC didn't answer ${url} after ${attempts} attempts.`, { cause });
    this.name = 'SecUnavailableError';
  }
}

export class SecRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'SecRequestError';
  }
}
