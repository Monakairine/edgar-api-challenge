// An abstract class, not an interface, so Nest can use it as the injection token.
export abstract class AppConfig {
  abstract readonly secUserAgent: string;
  abstract readonly secMaxRequestsPerSecond: number;
  abstract readonly port: number;
}

export type Environment = Readonly<Record<string, string | undefined>>;

export class ConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(
      ['Invalid configuration:', ...problems.map((p) => `- ${p}`)].join('\n'),
    );
    this.name = 'ConfigError';
  }
}

interface WholeNumberRule {
  min: number;
  max: number;
  fallback: number;
}

const EMAIL_SHAPE = /\S+@\S+\.\S+/;

export function parseConfig(env: Environment): AppConfig {
  const problems: string[] = [];
  const config: AppConfig = {
    secUserAgent: readUserAgent(env, problems),
    secMaxRequestsPerSecond: readWholeNumber(
      env,
      'SEC_MAX_REQUESTS_PER_SECOND',
      { min: 1, max: 10, fallback: 5 },
      problems,
    ),
    port: readWholeNumber(
      env,
      'PORT',
      { min: 1, max: 65535, fallback: 3000 },
      problems,
    ),
  };

  if (problems.length > 0) {
    throw new ConfigError(problems);
  }
  return config;
}

function readUserAgent(env: Environment, problems: string[]): string {
  const value = env.SEC_USER_AGENT?.trim() ?? '';
  if (value === '') {
    problems.push(
      'SEC_USER_AGENT is required. Set it to your name and email address, such as "Name email@domain.com".',
    );
  } else if (!EMAIL_SHAPE.test(value)) {
    problems.push(
      'SEC_USER_AGENT must contain an email address, such as "Name email@domain.com".',
    );
  }
  return value;
}

function readWholeNumber(
  env: Environment,
  name: string,
  rule: WholeNumberRule,
  problems: string[],
): number {
  const raw = env[name]?.trim() ?? '';
  if (raw === '') {
    return rule.fallback;
  }

  const value = Number(raw);
  if (!/^\d+$/.test(raw) || value < rule.min || value > rule.max) {
    problems.push(
      `${name} must be a whole number from ${rule.min} to ${rule.max}, but is "${raw}".`,
    );
  }
  return value;
}
