import { AIClientError } from '@redhat-cloud-services/ai-client-common';
import { LightspeedClientError } from '@redhat-cloud-services/lightspeed-client';
import {
  getChatErrorMessage,
  KONFLUX_AI_ERROR_MESSAGE_TOO_LONG,
  KONFLUX_AI_ERROR_NOT_FOUND,
  KONFLUX_AI_ERROR_PERMISSION,
  KONFLUX_AI_ERROR_QUOTA,
  KONFLUX_AI_ERROR_UNAVAILABLE,
} from '~/components/AIChat/chat-errors';

const STATUS_CASES: Array<[number, string]> = [
  [401, KONFLUX_AI_ERROR_PERMISSION],
  [403, KONFLUX_AI_ERROR_PERMISSION],
  [404, KONFLUX_AI_ERROR_NOT_FOUND],
  [413, KONFLUX_AI_ERROR_MESSAGE_TOO_LONG],
  [429, KONFLUX_AI_ERROR_QUOTA],
  [503, KONFLUX_AI_ERROR_UNAVAILABLE],
];

describe('getChatErrorMessage', () => {
  it.each(STATUS_CASES)(
    'maps AIClientError HTTP %s to a user-facing message',
    (status, expected) => {
      expect(getChatErrorMessage(new AIClientError(status, 'Error', 'request failed'))).toBe(
        expected,
      );
    },
  );

  it.each(STATUS_CASES)(
    'maps LightspeedClientError HTTP %s to the same message as AIClientError',
    (status, expected) => {
      expect(
        getChatErrorMessage(new LightspeedClientError(status, 'Error', 'request failed')),
      ).toBe(expected);
    },
  );

  it.each([0, 418, 500])('maps unknown SDK status %s to the unavailable message', (status) => {
    expect(getChatErrorMessage(new AIClientError(status, 'Error', 'request failed'))).toBe(
      KONFLUX_AI_ERROR_UNAVAILABLE,
    );
  });

  it.each<[string, unknown]>([
    ['an ordinary Error', new Error('fetch failed https://internal.example/api')],
    ['a string', 'https://internal.example/api'],
    ['undefined', undefined],
    ['a status-shaped object', { status: 403, message: 'https://internal.example/api' }],
  ])('maps %s to the unavailable message without exposing raw details', (_label, error) => {
    const message = getChatErrorMessage(error);

    expect(message).toBe(KONFLUX_AI_ERROR_UNAVAILABLE);
    expect(message).not.toContain('internal.example');
  });
});
