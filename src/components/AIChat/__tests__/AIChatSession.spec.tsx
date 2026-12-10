import { randomUUID } from 'node:crypto';
import * as React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { LightspeedClientError } from '@redhat-cloud-services/lightspeed-client';
import { AIChatGate } from '~/components/AIChat/AIChatGate';
import { useAIChatSession, type AIChatSession } from '~/components/AIChat/AIChatSessionContext';
import { KONFLUX_AI_ERROR_QUOTA } from '~/components/AIChat/chat-errors';

const mockInit = jest.fn();
const mockSend = jest.fn();
const mockClient = {
  init: mockInit,
  sendMessage: mockSend,
  createNewConversation: jest.fn().mockResolvedValue({ id: 'thread' }),
};

jest.mock('~/lightspeed/lightspeedClient', () => ({
  getLightspeedClient: () => mockClient,
}));
jest.mock('~/monitoring/logger', () => ({ logger: { error: jest.fn() } }));
const mockAvailability = jest.fn();
jest.mock('~/lightspeed/useIsLightspeedAvailable', () => ({
  useIsLightspeedAvailable: () => mockAvailability(),
}));
jest.mock('~/feature-flags/hooks', () => ({
  IfFeature: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));
jest.mock('~/components/AIChat/AIChatDock', () => ({
  __esModule: true,
  default: () => null,
}));

describe('shared AI chat session', () => {
  it('shares send, busy and error state across callers without the dock and preserves routed state when disabled', async () => {
    // jsdom lacks the Web Crypto method used by the real SDK for subscriptions.
    Object.defineProperty(window.crypto, 'randomUUID', { configurable: true, value: randomUUID });
    mockAvailability.mockReturnValue({ isLightspeedAvailable: true });
    let finishInit: (value: { conversations: [] }) => void;
    mockInit.mockReturnValue(
      new Promise((resolve) => {
        finishInit = resolve;
      }),
    );
    let rejectSend: (error: Error) => void;
    let streamChunk: (chunk: { answer: string }) => void;
    mockSend.mockImplementation((_id, _message, options) => {
      streamChunk = options.handleChunk;
      return new Promise((_resolve, reject) => {
        rejectSend = reject;
      });
    });

    const onRender = jest.fn();
    const sessions: AIChatSession[] = [];
    const Consumer = ({ name }: { name: string }) => {
      const session = useAIChatSession();
      if (session) sessions.push(session);
      onRender(name);
      return (
        <>
          <button
            disabled={!session || session.isSendDisabled}
            onClick={() => void session?.sendMessage(name)}
          >
            {name}
          </button>
          <span>{session?.sendError}</span>
        </>
      );
    };
    const tree = (
      <AIChatGate>
        <input aria-label="route state" defaultValue="route" />
        <Consumer name="First" />
        <Consumer name="Second" />
      </AIChatGate>
    );
    const { rerender } = render(tree);
    const first = screen.getByRole('button', { name: 'First' });
    const second = screen.getByRole('button', { name: 'Second' });
    await waitFor(() => expect(mockInit).toHaveBeenCalledTimes(1));
    expect(first).toBeDisabled();
    expect(second).toBeDisabled();
    act(() => finishInit({ conversations: [] }));
    await waitFor(() => expect(first).toBeEnabled());
    await waitFor(() => expect(sessions.length).toBeGreaterThan(0));
    const session = sessions[sessions.length - 1];
    expect(session).not.toHaveProperty('activeConversationId');
    expect(session).not.toHaveProperty('isMessageInProgress');
    expect(session).not.toHaveProperty('markConversationDeleted');
    act(() => {
      first.click();
      second.click();
    });
    await waitFor(() => expect(mockSend).toHaveBeenCalledTimes(1));
    expect(first).toBeDisabled();
    expect(second).toBeDisabled();
    onRender.mockClear();
    act(() => streamChunk({ answer: 'partial reply' }));
    expect(onRender).not.toHaveBeenCalled();

    act(() => rejectSend(new LightspeedClientError(429, 'quota', 'quota')));
    expect(await screen.findAllByText(KONFLUX_AI_ERROR_QUOTA)).toHaveLength(2);
    expect(first).toBeEnabled();
    expect(second).toBeEnabled();
    const input = screen.getByRole('textbox');
    mockAvailability.mockReturnValue({ isLightspeedAvailable: false });
    rerender(<AIChatGate>{tree.props.children}</AIChatGate>);
    expect(first).toBeDisabled();
    expect(screen.getByRole('textbox')).toBe(input);
  });
});
