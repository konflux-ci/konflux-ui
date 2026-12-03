import { randomUUID } from 'node:crypto';
import * as React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { AIStateContext } from '@redhat-cloud-services/ai-react-state';
import { LightspeedClient, TEMP_CONVERSATION_ID } from '@redhat-cloud-services/lightspeed-client';
import type { AIChatSession } from '~/components/AIChat/AIChatSessionContext';
import AIChatSessionRuntime from '~/components/AIChat/AIChatSessionRuntime';
import { useConversationNavigation } from '~/components/AIChat/history/useConversationNavigation';
import { getLightspeedClient } from '~/lightspeed/lightspeedClient';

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

const setup = async () => {
  const fetchFunction = jest
    .fn<Promise<Response>, Parameters<typeof fetch>>()
    .mockResolvedValueOnce(json(200, { conversations: [] }));
  const client = new LightspeedClient({ baseUrl: 'https://lightspeed.test', fetchFunction });
  jest.mocked(getLightspeedClient).mockReturnValue(client);
  let session: AIChatSession | null = null;
  const onSessionChange = (next: AIChatSession | null) => {
    session = next;
  };
  const { result } = renderHook(
    () => ({
      navigation: useConversationNavigation(),
      manager: React.useContext(AIStateContext).getState(),
    }),
    {
      wrapper: ({ children }) => (
        <AIChatSessionRuntime onSessionChange={onSessionChange}>{children}</AIChatSessionRuntime>
      ),
    },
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
  await act(async () => {
    finish();
    await pending;
  });
});
