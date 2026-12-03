import {
  LightspeedClient,
  TEMP_CONVERSATION_ID,
} from '@redhat-cloud-services/lightspeed-client';
import { wireConversationDetails } from '~/lightspeed/__data__/mock-conversation-details';
import {
  beginConversationSelectionObservation,
  clearConversationSelectionObservation,
  installConversationSelectionObserver,
  isTemporaryConversationId,
  normalizeConversationDetails,
  STATE_TEMP_CONVERSATION_ID,
  takeConversationSelectionOutcome,
} from '~/lightspeed/conversation-history';

const jsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('conversation-history', () => {
  afterEach(() => {
    clearConversationSelectionObservation();
  });

  it('normalizes list entries and skips unusable or temporary ids', () => {
    expect(
      normalizeConversationDetails([
        wireConversationDetails({
          id: 'keep',
          createdAt: null,
          lastMessageAt: '2026-01-02T00:00:00Z',
          topicSummary: '  Pipeline failure  ',
        }),
        wireConversationDetails({
          id: '',
          createdAt: '2026-01-01T00:00:00Z',
          lastMessageAt: '2026-01-01T00:00:00Z',
        }),
        wireConversationDetails({
          id: 'missing-last',
          createdAt: '2026-01-01T00:00:00Z',
          lastMessageAt: null,
        }),
        wireConversationDetails({
          id: TEMP_CONVERSATION_ID,
          createdAt: '2026-01-01T00:00:00Z',
          lastMessageAt: '2026-01-01T00:00:00Z',
        }),
        wireConversationDetails({
          id: STATE_TEMP_CONVERSATION_ID,
          createdAt: '2026-01-01T00:00:00Z',
          lastMessageAt: '2026-01-01T00:00:00Z',
        }),
      ]),
    ).toEqual([
      {
        id: 'keep',
        createdAt: '2026-01-02T00:00:00Z',
        lastMessageAt: '2026-01-02T00:00:00Z',
        topicSummary: 'Pipeline failure',
      },
    ]);
  });

  it('recognizes both temporary conversation placeholders', () => {
    expect(isTemporaryConversationId(TEMP_CONVERSATION_ID)).toBe(true);
    expect(isTemporaryConversationId(STATE_TEMP_CONVERSATION_ID)).toBe(true);
    expect(isTemporaryConversationId('persisted')).toBe(false);
  });

  it('observes detail-read success and failure for the active selection only', async () => {
    const getConversation = jest
      .fn()
      .mockResolvedValueOnce({ ['conversation_id']: 'a', ['chat_history']: [] })
      .mockRejectedValueOnce(Object.assign(new Error('gone'), { status: 404 }));

    const client = installConversationSelectionObserver({
      getConversation,
    } as never);

    beginConversationSelectionObservation('a');
    await client.getConversation('a');
    expect(takeConversationSelectionOutcome('a')).toEqual({ kind: 'success', empty: true });

    beginConversationSelectionObservation('b');
    await expect(client.getConversation('b')).rejects.toThrow('gone');
    expect(takeConversationSelectionOutcome('b')).toEqual({
      kind: 'failure',
      error: expect.objectContaining({ status: 404 }),
    });
  });

  it('records a 404 detail failure before getConversationHistory maps it to []', async () => {
    const fetchFunction = jest.fn(() => Promise.resolve(jsonResponse(404, { detail: 'missing' })));
    const client = installConversationSelectionObserver(
      new LightspeedClient({
        baseUrl: 'https://lightspeed.test',
        fetchFunction,
      }),
    );

    beginConversationSelectionObservation('missing');
    await expect(client.getConversationHistory('missing')).resolves.toEqual([]);
    expect(fetchFunction).toHaveBeenCalledTimes(1);
    expect(takeConversationSelectionOutcome('missing')).toEqual({
      kind: 'failure',
      error: expect.objectContaining({ status: 404 }),
    });
  });

  it('records a successful empty detail read through the real client', async () => {
    const fetchFunction = jest.fn(() =>
      Promise.resolve(
        jsonResponse(200, {
          ['conversation_id']: 'empty',
          ['chat_history']: [],
        }),
      ),
    );
    const client = installConversationSelectionObserver(
      new LightspeedClient({
        baseUrl: 'https://lightspeed.test',
        fetchFunction,
      }),
    );

    beginConversationSelectionObservation('empty');
    await expect(client.getConversationHistory('empty')).resolves.toEqual([]);
    expect(takeConversationSelectionOutcome('empty')).toEqual({
      kind: 'success',
      empty: true,
    });
  });
});
