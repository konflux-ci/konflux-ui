import { randomUUID } from 'node:crypto';
import { Events } from '@redhat-cloud-services/ai-client-state';
import { LightspeedClient, TEMP_CONVERSATION_ID } from '@redhat-cloud-services/lightspeed-client';
import { createKonfluxStateManager } from '~/components/AIChat/state-manager';
import { wireConversationDetails } from '~/lightspeed/__data__/mock-conversation-details';

beforeAll(() => {
  Object.defineProperty(window.crypto, 'randomUUID', {
    configurable: true,
    value: randomUUID,
  });
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const conversationHistory = {
  ['chat_history']: [
    {
      ['started_at']: '2026-01-01T00:00:00Z',
      messages: [
        { type: 'user', content: 'Question' },
        { type: 'assistant', content: 'Answer' },
      ],
    },
  ],
};

const setup = async () => {
  const conversations = {
    conversations: [
      wireConversationDetails({
        id: 'selected',
        topicSummary: 'Selected',
        createdAt: '2026-01-01T00:00:00Z',
        lastMessageAt: '2026-01-01T00:00:00Z',
      }),
      wireConversationDetails({
        id: 'other',
        topicSummary: 'Other',
        createdAt: '2026-01-02T00:00:00Z',
        lastMessageAt: '2026-01-02T00:00:00Z',
      }),
    ],
  };
  const fetchFunction = jest
    .fn<Promise<Response>, Parameters<typeof fetch>>()
    .mockResolvedValueOnce(json(200, conversations))
    .mockResolvedValueOnce(json(200, conversationHistory));
  const client = new LightspeedClient({
    baseUrl: 'https://lightspeed.test',
    fetchFunction,
  });
  const manager = createKonfluxStateManager(client);
  await manager.init();
  await manager.setActiveConversationId('selected');

  return { client, fetchFunction, manager };
};

describe('Konflux AI state manager', () => {
  it('deletes the active conversation and checks out a draft without another request', async () => {
    const { fetchFunction, manager } = await setup();
    fetchFunction.mockClear().mockResolvedValueOnce(json(200, { deleted: true }));

    let activeConversationEvents = 0;
    let conversationEvents = 0;
    const unsubscribeActive = manager.subscribe(Events.ACTIVE_CONVERSATION, () => {
      activeConversationEvents += 1;
    });
    const unsubscribeConversations = manager.subscribe(Events.CONVERSATIONS, () => {
      conversationEvents += 1;
    });

    await expect(manager.deleteConversation('selected')).resolves.toBeUndefined();

    expect(fetchFunction).toHaveBeenCalledTimes(1);
    expect(fetchFunction).toHaveBeenCalledWith(
      expect.stringContaining('/v1/conversations/selected'),
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(manager.getActiveConversationId()).toBe(TEMP_CONVERSATION_ID);
    expect(manager.getState().conversations).not.toHaveProperty('selected');
    expect(activeConversationEvents).toBeGreaterThan(0);
    expect(conversationEvents).toBeGreaterThan(0);

    unsubscribeActive();
    unsubscribeConversations();
  });

  it('deletes another conversation without changing the active conversation', async () => {
    const { fetchFunction, manager } = await setup();
    fetchFunction.mockClear().mockResolvedValueOnce(json(200, { deleted: true }));

    await expect(manager.deleteConversation('other')).resolves.toBeUndefined();

    expect(manager.getActiveConversationId()).toBe('selected');
    expect(manager.isTemporaryConversation()).toBe(false);
    expect(manager.getState().conversations).not.toHaveProperty('other');
  });

  it('keeps the conversation when deletion fails', async () => {
    const { fetchFunction, manager } = await setup();
    fetchFunction.mockClear().mockResolvedValueOnce(json(500, {}));

    await expect(manager.deleteConversation('selected')).rejects.toThrow();
    expect(manager.getActiveConversationId()).toBe('selected');
    expect(manager.isTemporaryConversation()).toBe(false);
    expect(manager.getState().conversations).toHaveProperty('selected');
  });
});
