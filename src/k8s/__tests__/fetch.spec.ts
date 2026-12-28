import { TimeoutError } from '../error';
import { commonFetch, commonFetchJSON } from '../fetch';

describe('fetch deadlines and cancellation', () => {
  const originalFetch = global.fetch;

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  it('aborts a request and throws TimeoutError when the timeout elapses', async () => {
    let observedSignal: AbortSignal | undefined;
    global.fetch = jest.fn((_url, init) => {
      observedSignal = init?.signal;
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    }) as typeof fetch;

    const result = commonFetch('/apis/test', {}, 50);
    const rejection = expect(result).rejects.toBeInstanceOf(TimeoutError);
    await jest.advanceTimersByTimeAsync(50);
    await rejection;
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

  it.each(['headers', 'body'])('aborts a request whose %s never finish', async (phase) => {
    let requestSignal: AbortSignal;
    global.fetch = jest.fn((_url, init) => {
      requestSignal = init.signal;
      return phase === 'headers'
        ? new Promise<Response>(() => undefined)
        : Promise.resolve({
            ok: true,
            text: () => new Promise<string>(() => undefined),
          } as Response);
    });
    const result = commonFetchJSON('/test', {}, 100);
    const rejection = expect(result).rejects.toBeInstanceOf(TimeoutError);
    await jest.advanceTimersByTimeAsync(100);
    await rejection;
    expect(requestSignal.aborted).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('cancels a response-body read and releases the deadline timer', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: () => new Promise<string>(() => undefined),
    });
    const controller = new AbortController();
    const result = commonFetchJSON('/test', { signal: controller.signal });
    const rejection = expect(result).rejects.toMatchObject({ name: 'AbortError' });
    await jest.advanceTimersByTimeAsync(1);
    controller.abort();
    await rejection;
    expect(jest.getTimerCount()).toBe(0);
  });
});
