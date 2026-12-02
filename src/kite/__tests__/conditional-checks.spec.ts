import { commonFetch } from '~/k8s';
import { checkIfKiteServiceIsEnabled } from '../conditional-checks';
import { KITE_FETCH_TIMEOUT_MS, PLUGIN_KITE } from '../const';

jest.mock('~/k8s', () => ({
  commonFetch: jest.fn(),
}));

const mockCommonFetch = commonFetch as jest.MockedFunction<typeof commonFetch>;

describe('checkIfKiteServiceIsEnabled', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns true when the kite health endpoint responds ok', async () => {
    mockCommonFetch.mockResolvedValue({ ok: true } as Response);

    await expect(checkIfKiteServiceIsEnabled()).resolves.toBe(true);
    expect(mockCommonFetch).toHaveBeenCalledWith(
      '/api/v1/health/',
      expect.objectContaining({
        pathPrefix: PLUGIN_KITE,
        signal: expect.any(AbortSignal),
      }),
      KITE_FETCH_TIMEOUT_MS,
    );
  });

  it('returns false when the kite health endpoint is unreachable', async () => {
    mockCommonFetch.mockRejectedValue(new Error('Bad Gateway'));

    await expect(checkIfKiteServiceIsEnabled()).resolves.toBe(false);
  });
});
