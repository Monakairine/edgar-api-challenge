import { Logger } from '@nestjs/common';
import { bootstrap } from './bootstrap';

describe('bootstrap', () => {
  afterEach(() => {
    process.exitCode = undefined;
    jest.restoreAllMocks();
  });

  it('sets exit code 1 and logs the error when the config is invalid', async () => {
    const logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    await bootstrap({});

    expect(process.exitCode).toBe(1);
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('SEC_USER_AGENT is required'),
    );
  });
});
