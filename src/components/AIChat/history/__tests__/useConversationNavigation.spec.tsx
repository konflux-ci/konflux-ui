import { randomUUID } from 'node:crypto';
import * as React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { AIStateContext } from '@redhat-cloud-services/ai-react-state';
import { LightspeedClient, TEMP_CONVERSATION_ID } from '@redhat-cloud-services/lightspeed-client';
import { AIChatSessionContext } from '~/components/AIChat/AIChatSessionContext';
import type { AIChatSession } from '~/components/AIChat/AIChatSessionContext';
import AIChatSessionRuntime from '~/components/AIChat/AIChatSessionRuntime';
import { useDeleteConversationMutation } from '~/components/AIChat/history/useConversationActions';
import { useConversationNavigation } from '~/components/AIChat/history/useConversationNavigation';
import { useDeleteConversation } from '~/components/AIChat/history/useDeleteConversation';
import { wireConversationDetails } from '~/lightspeed/__data__/mock-conversation-details';
import { getLightspeedClient } from '~/lightspeed/lightspeedClient';
import { createTestQueryClient } from '~/unit-test-utils';

jest.mock('~/lightspeed/lightspeedClient');
jest.mock('~/monitoring/logger', () => ({ logger: { error: jest.fn() } }));

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const history = {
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

const setup = async (initialConversations: { id: string }[] = []) => {
  const fetchFunction = jest
    .fn<Promise<Response>, Parameters<typeof fetch>>()
    .mockResolvedValueOnce(
      json(200, {
        conversations: initialConversations.map(({ id }) =>
          wireConversationDetails({ id, topicSummary: id }),
        ),
      }),
    );
  const client = Object.assign(
    new LightspeedClient({ baseUrl: 'https://lightspeed.test', fetchFunction }),
    {
      renameConversation: jest.fn(),
    },
  );
  jest.mocked(getLightspeedClient).mockReturnValue(client);
  const queryClient = createTestQueryClient();
  let session: AIChatSession | null = null;
  const publishSession = (next: AIChatSession | null) => {
    session = next;
  };
  const TestWrapper = ({ children }: { children: React.ReactNode }) => {
    const [currentSession, setSession] = React.useState<AIChatSession | null>(null);
    return (
      <QueryClientProvider client={queryClient}>
        <AIChatSessionContext.Provider value={currentSession}>
          <AIChatSessionRuntime
            onSessionChange={(next) => {
              setSession(next);
              publishSession(next);
            }}
          >
            {children}
          </AIChatSessionRuntime>
        </AIChatSessionContext.Provider>
      </QueryClientProvider>
    );
  };
  const { result } = renderHook(
    () => {
      const deleteConversation = useDeleteConversation();
      return {
        navigation: useConversationNavigation(),
        remove: useDeleteConversationMutation(deleteConversation),
        manager: React.useContext(AIStateContext).getState(),
      };
    },
    { wrapper: TestWrapper },
  );
  await waitFor(() => expect(session?.isInitializing).toBe(false));
  const getSession = () => {
    if (!session) throw new Error('Missing chat session');
    return session;
  };
  return { result, client, fetchFunction, getSession };
};

beforeAll(() => {
  Object.defineProperty(window.crypto, 'randomUUID', { configurable: true, value: randomUUID });
});

it('loads the selected transcript with one detail request', async () => {
  const { result, fetchFunction } = await setup();
  fetchFunction.mockClear().mockResolvedValueOnce(json(200, history));
  await act(async () => {
    await result.current.navigation.selectConversation('selected');
  });
  expect(fetchFunction).toHaveBeenCalledTimes(1);
  expect(result.current.navigation.activeConversationId).toBe('selected');
  expect(
    result.current.manager.getActiveConversationMessages().map((message) => message.answer),
  ).toEqual(['Question', 'Answer']);
});

it('keeps the initial empty chat ready for its first send', async () => {
  const { result, fetchFunction, getSession } = await setup();
  fetchFunction.mockClear();
  await act(async () => {
    expect((await result.current.navigation.startNewChat()).ok).toBe(true);
  });
  expect(fetchFunction).not.toHaveBeenCalled();
  expect(getSession().isSendDisabled).toBe(false);
});

it('does not lock an initial conversation when starting from no active chat', async () => {
  const { result, fetchFunction, getSession } = await setup([{ id: 'initial' }]);
  fetchFunction.mockClear();
  await act(async () => {
    expect((await result.current.navigation.startNewChat()).ok).toBe(true);
  });
  fetchFunction.mockResolvedValueOnce(json(200, history));
  await act(async () => {
    expect((await result.current.navigation.selectConversation('initial')).ok).toBe(true);
  });
  expect(fetchFunction).toHaveBeenCalledTimes(1);
  expect(getSession().isSendDisabled).toBe(false);
});

it('starts a new draft from a persisted empty thread and reuses an empty draft', async () => {
  const { result, fetchFunction } = await setup();
  fetchFunction.mockClear().mockResolvedValueOnce(json(200, { ['chat_history']: [] }));
  await act(async () => {
    await result.current.navigation.selectConversation('empty');
  });
  await act(async () => {
    await result.current.navigation.startNewChat();
  });
  expect(result.current.navigation.activeConversationId).toBe(TEMP_CONVERSATION_ID);
  const draft = result.current.manager.getState().conversations[TEMP_CONVERSATION_ID];
  await act(async () => {
    await result.current.navigation.startNewChat();
  });
  expect(result.current.manager.getState().conversations[TEMP_CONVERSATION_ID]).toBe(draft);
  expect(fetchFunction).toHaveBeenCalledTimes(1);
});

it('blocks a routed send during selection and blocks selection during a routed send in the same turn', async () => {
  const { result, fetchFunction, getSession } = await setup();
  const send = getSession().sendMessage;
  let finishSelection!: (response: Response) => void;
  fetchFunction.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishSelection = resolve;
      }),
  );
  let selection!: Promise<unknown>;
  act(() => {
    selection = result.current.navigation.selectConversation('active');
    void send('too early');
  });
  expect(getSession().isInitializing).toBe(false);
  expect(getSession().isSendDisabled).toBe(true);
  expect(fetchFunction).toHaveBeenCalledTimes(2);
  await act(async () => {
    finishSelection(json(200, history));
    await selection;
  });
  fetchFunction.mockResolvedValueOnce(json(503, {}));
  await act(async () => {
    const pending = send('go');
    expect((await result.current.navigation.selectConversation('other')).ok).toBe(false);
    await pending;
  });
  expect(fetchFunction).toHaveBeenCalledTimes(3);
  expect(result.current.navigation.activeConversationId).toBe('active');
});

it('does not rerender history navigation when the transcript receives a streamed chunk', async () => {
  const { result, client, fetchFunction, getSession } = await setup();
  fetchFunction.mockResolvedValueOnce(json(200, history));
  await act(async () => {
    await result.current.navigation.selectConversation('active');
  });
  let pushChunk!: () => void;
  let finish!: () => void;
  jest.spyOn(client, 'sendMessage').mockImplementation((conversationId, _message, options) => {
    const reply = { answer: 'partial', messageId: 'bot', conversationId, additionalAttributes: {} };
    pushChunk = () => options?.handleChunk?.(reply);
    return new Promise((resolve) => {
      finish = () => resolve({ ...reply, date: new Date() });
    });
  });
  let pending!: Promise<void>;
  act(() => {
    pending = getSession().sendMessage('go');
  });
  const beforeChunk = result.current;
  act(pushChunk);
  expect(result.current.manager.getActiveConversationMessages()).toContainEqual(
    expect.objectContaining({ role: 'bot', answer: 'partial' }),
  );
  expect(result.current).toBe(beforeChunk);
  const deleteRequest = jest.spyOn(client, 'deleteConversation');
  await act(async () => {
    await expect(result.current.remove.mutateAsync('active')).rejects.toThrow();
  });
  expect(deleteRequest).not.toHaveBeenCalled();
  await act(async () => {
    finish();
    await pending;
  });
});

it('deletes the selected chat and checks out a draft in memory', async () => {
  const { result, fetchFunction, client } = await setup();
  fetchFunction.mockResolvedValueOnce(json(200, history));
  await act(async () => {
    await result.current.navigation.selectConversation('selected');
  });
  const draft = jest.spyOn(client, 'createNewConversation');
  fetchFunction.mockClear().mockResolvedValueOnce(json(200, { deleted: true }));
  await act(async () => {
    await result.current.remove.mutateAsync('selected');
  });
  expect(fetchFunction).toHaveBeenCalledTimes(1);
  expect(fetchFunction).toHaveBeenCalledWith(
    expect.stringContaining('/v1/conversations/selected'),
    expect.objectContaining({ method: 'DELETE' }),
  );
  expect(draft).not.toHaveBeenCalled();
  expect(result.current.navigation.activeConversationId).toBe(TEMP_CONVERSATION_ID);
});

it('preserves the current transcript when deleting another chat', async () => {
  const { result, fetchFunction } = await setup();
  const confirmDelete = result.current.remove.mutateAsync;
  fetchFunction.mockResolvedValueOnce(json(200, history));
  await act(async () => {
    await result.current.navigation.selectConversation('current');
  });
  fetchFunction.mockResolvedValueOnce(json(200, { deleted: true }));
  await act(async () => {
    await confirmDelete('other');
  });
  expect(result.current.navigation.activeConversationId).toBe('current');
  expect(result.current.manager.getActiveConversationMessages()).toHaveLength(2);
});

it('deletes another conversation while the active conversation is streaming', async () => {
  const { result, client, fetchFunction, getSession } = await setup();
  fetchFunction.mockResolvedValueOnce(json(200, history));
  await act(async () => {
    await result.current.navigation.selectConversation('current');
  });

  let finishSend!: () => void;
  jest.spyOn(client, 'sendMessage').mockImplementation((conversationId, _message, options) => {
    const reply = {
      answer: 'streaming',
      messageId: 'bot',
      conversationId,
      additionalAttributes: {},
    };
    return new Promise((resolve) => {
      finishSend = () => resolve({ ...reply, date: new Date() });
      options?.handleChunk?.(reply);
    });
  });

  let pendingSend!: Promise<void>;
  act(() => {
    pendingSend = getSession().sendMessage('go');
  });

  fetchFunction.mockClear().mockResolvedValueOnce(json(200, { deleted: true }));
  await act(async () => {
    await result.current.remove.mutateAsync('other');
  });

  expect(fetchFunction).toHaveBeenCalledTimes(1);
  expect(fetchFunction).toHaveBeenCalledWith(
    expect.stringContaining('/v1/conversations/other'),
    expect.objectContaining({ method: 'DELETE' }),
  );
  expect(result.current.navigation.activeConversationId).toBe('current');

  await act(async () => {
    finishSend();
    await pendingSend;
  });
});

it('allows sends while deleting another conversation', async () => {
  const { result, fetchFunction, getSession } = await setup();
  fetchFunction.mockResolvedValueOnce(json(200, history));
  await act(async () => {
    await result.current.navigation.selectConversation('current');
  });

  let respondDelete!: (response: Response) => void;
  fetchFunction.mockClear().mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        respondDelete = resolve;
      }),
  );

  let deletion!: Promise<void>;
  act(() => {
    deletion = result.current.remove.mutateAsync('other');
  });
  await waitFor(() => expect(fetchFunction).toHaveBeenCalledTimes(1));

  await act(async () => {
    await getSession().sendMessage('during delete');
    expect(fetchFunction).toHaveBeenCalledTimes(2);
    respondDelete(json(503, {}));
    await expect(deletion).rejects.toThrow();
  });

  expect(result.current.navigation.activeConversationId).toBe('current');
  expect(getSession().isSendDisabled).toBe(false);
});
