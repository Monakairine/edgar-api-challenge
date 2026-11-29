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

  // The test setup blocks the network, so the first SEC request fails, as it
  // would if SEC were unreachable. The server never listens.
  it('sets exit code 1 and names the company and the file when the startup load fails', async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    await bootstrap({ SEC_USER_AGENT: 'Test Client test@example.com' });

    expect(process.exitCode).toBe(1);
    expect(logError).toHaveBeenCalledWith('The app failed to start', {
      error: expect.objectContaining({
        name: 'CompanyLoadError',
        message: expect.stringContaining(
          "Couldn't load CIK0000320193.json for CIK 320193",
        ) as string,
      }) as object,
    });
  });
});
