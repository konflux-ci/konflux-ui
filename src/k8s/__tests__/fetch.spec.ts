import { TimeoutError } from '../error';
import { commonFetch, commonFetchJSON, commonFetchText } from '../fetch';

const okResponse = (textImpl: () => Promise<string>) => {
  const response = {
    ok: true,
    status: 200,
    statusText: 'OK',
    headers: { get: () => 'application/json' },
    text: textImpl,
    json: async () => JSON.parse(await textImpl()),
  };
  return Promise.resolve(response as unknown as Response);
};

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

  it('keeps the caller signal connected so abort cancels body reads after headers', async () => {
    const caller = new AbortController();
    let bodyListening: (() => void) | undefined;

    global.fetch = jest.fn((_url, init) =>
      okResponse(
        () =>
          new Promise((_resolve, reject) => {
            const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
            if (init?.signal?.aborted) {
              onAbort();
              return;
            }
            init?.signal?.addEventListener('abort', onAbort);
            bodyListening = () => undefined;
          }),
      ),
    ) as typeof fetch;

    const pending = commonFetchJSON('/apis/test', { signal: caller.signal }, 60_000);
    await new Promise<void>((resolve) => {
      const check = () => {
        if (bodyListening) {
          resolve();
          return;
        }
        setTimeout(check, 0);
      };
      check();
    });

    const assertion = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    caller.abort();
    await assertion;
  });

  it('times out stalled response bodies after headers arrive', async () => {
    global.fetch = jest.fn((_url, init) =>
      okResponse(
        () =>
          new Promise((_resolve, reject) => {
            const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
            if (init?.signal?.aborted) {
              onAbort();
              return;
            }
            init?.signal?.addEventListener('abort', onAbort);
          }),
      ),
    ) as typeof fetch;

    await expect(commonFetchText('/apis/test', {}, 50)).rejects.toBeInstanceOf(TimeoutError);
  });
});
