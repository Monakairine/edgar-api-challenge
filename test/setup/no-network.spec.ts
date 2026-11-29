describe('the no-network guard', () => {
  it('fetch rejects with a plain Error in tests', async () => {
    // `.invalid` never resolves, so this request can't reach a real host even
    // if the guard is missing; it would then fail with a TypeError instead.
    const request = fetch('https://example.invalid/');

    await expect(request).rejects.toThrow('Tests must not call the network');
    await expect(request).rejects.not.toBeInstanceOf(TypeError);
  });
});
