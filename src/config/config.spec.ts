import { ConfigError, parseConfig } from './config';

const validUserAgent = 'Name email@domain.com';

describe('parseConfig', () => {
  it('rejects a missing SEC_USER_AGENT', () => {
    expect(() => parseConfig({})).toThrow('SEC_USER_AGENT is required');
  });

  it('treats a whitespace-only SEC_USER_AGENT as missing', () => {
    expect(() => parseConfig({ SEC_USER_AGENT: '   ' })).toThrow(
      'SEC_USER_AGENT is required',
    );
  });

  it('rejects a SEC_USER_AGENT without an email address', () => {
    expect(() => parseConfig({ SEC_USER_AGENT: 'my-app' })).toThrow(
      'SEC_USER_AGENT must contain an email address',
    );
  });

  it('accepts "Name email@domain.com"', () => {
    expect(parseConfig({ SEC_USER_AGENT: validUserAgent }).secUserAgent).toBe(
      validUserAgent,
    );
  });

  it('defaults SEC_MAX_REQUESTS_PER_SECOND to 5', () => {
    const config = parseConfig({ SEC_USER_AGENT: validUserAgent });
    expect(config.secMaxRequestsPerSecond).toBe(5);
  });

  it.each(['0', '11', '2.5'])(
    'rejects SEC_MAX_REQUESTS_PER_SECOND value %s',
    (value) => {
      expect(() =>
        parseConfig({
          SEC_USER_AGENT: validUserAgent,
          SEC_MAX_REQUESTS_PER_SECOND: value,
        }),
      ).toThrow(
        'SEC_MAX_REQUESTS_PER_SECOND must be a whole number from 1 to 10',
      );
    },
  );

  it('defaults PORT to 3000', () => {
    expect(parseConfig({ SEC_USER_AGENT: validUserAgent }).port).toBe(3000);
  });

  it.each(['0', '65536', 'abc'])('rejects PORT value %s', (value) => {
    expect(() =>
      parseConfig({ SEC_USER_AGENT: validUserAgent, PORT: value }),
    ).toThrow('PORT must be a whole number from 1 to 65535');
  });

  it('lists every invalid variable in one error', () => {
    let error: unknown;
    try {
      parseConfig({ SEC_MAX_REQUESTS_PER_SECOND: '0', PORT: 'abc' });
    } catch (thrown) {
      error = thrown;
    }

    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).problems).toEqual([
      expect.stringContaining('SEC_USER_AGENT'),
      expect.stringContaining('SEC_MAX_REQUESTS_PER_SECOND'),
      expect.stringContaining('PORT'),
    ]);
  });
});
