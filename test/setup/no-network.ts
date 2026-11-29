const message =
  'Tests must not call the network. Use FixtureSecClient or a fake fetch.';

// A plain Error, not the TypeError that fetch uses for network failures:
// the SEC client retries those, which would hide this message.
globalThis.fetch = () => Promise.reject(new Error(message));
