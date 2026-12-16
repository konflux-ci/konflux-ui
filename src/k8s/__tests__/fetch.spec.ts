import { TimeoutError } from '../error';
import { commonFetch } from '../fetch';

describe('commonFetch', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  it('aborts the request and throws TimeoutError when the timeout elapses', async () => {
    let observedSignal: AbortSignal | undefined;
    global.fetch = jest.fn((_url, init) => {
      observedSignal = init?.signal;
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    }) as typeof fetch;

    await expect(commonFetch('/apis/test', {}, 50)).rejects.toBeInstanceOf(TimeoutError);
    expect(observedSignal?.aborted).toBe(true);
  });

  it('propagates caller abort without converting it to TimeoutError', async () => {
    const caller = new AbortController();
    global.fetch = jest.fn((_url, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    }) as typeof fetch;

    const pending = commonFetch('/apis/test', { signal: caller.signal }, 60_000);
    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    caller.abort();
    await assertion;
  });
});
