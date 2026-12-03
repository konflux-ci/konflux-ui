import { AIClientError } from '@redhat-cloud-services/ai-client-common';

export const KONFLUX_AI_ERROR_PERMISSION = 'You do not have permission to use Konflux AI.';

export const KONFLUX_AI_ERROR_NOT_FOUND = 'The requested conversation was not found.';

export const KONFLUX_AI_ERROR_MESSAGE_TOO_LONG =
  'Your message is too long. Please shorten it and try again.';

export const KONFLUX_AI_ERROR_QUOTA =
  'Konflux AI is temporarily unavailable due to quota limits. Please try again later.';

export const KONFLUX_AI_ERROR_UNAVAILABLE =
  'Konflux AI is temporarily unavailable. Please try again later.';

const STATUS_ERROR_MESSAGES: Readonly<Record<number, string>> = {
  401: KONFLUX_AI_ERROR_PERMISSION,
  403: KONFLUX_AI_ERROR_PERMISSION,
  404: KONFLUX_AI_ERROR_NOT_FOUND,
  413: KONFLUX_AI_ERROR_MESSAGE_TOO_LONG,
  429: KONFLUX_AI_ERROR_QUOTA,
  503: KONFLUX_AI_ERROR_UNAVAILABLE,
};

/**
 * Translates a failure from a Lightspeed / AI state SDK operation into safe user-facing text.
 *
 * `AIClientError` (including its `LightspeedClientError` subclass) is classified by HTTP status.
 * Unrecognized statuses and any other thrown value map to the unavailable message, so raw
 * error details such as internal URLs never reach the UI. Callers keep their own logging.
 *
 * @param error - Value caught from an SDK operation.
 * @returns A user-facing message suitable for display in the chat UI.
 */
export const getChatErrorMessage = (error: unknown): string =>
  (error instanceof AIClientError ? STATUS_ERROR_MESSAGES[error.status] : undefined) ??
  KONFLUX_AI_ERROR_UNAVAILABLE;
