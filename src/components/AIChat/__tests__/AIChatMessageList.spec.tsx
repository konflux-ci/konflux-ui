import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AIChatMessageList } from '~/components/AIChat/components/AIChatMessageList';
import {
  KONFLUX_AI_ERROR_TITLE,
  KONFLUX_AI_WELCOME_DESCRIPTION,
  KONFLUX_AI_WELCOME_TITLE,
} from '~/components/AIChat/const';
import { CHAT_FEEDBACK_PROMPT } from '~/components/AIChat/feedback/downvote-reason';

const mockUseMessages = jest.fn();
const mockUseInProgress = jest.fn();
const mockUseChatMessageRehypePlugins = jest.fn();
const mockSetConversationRating = jest.fn();

jest.mock('@redhat-cloud-services/ai-react-state', () => ({
  useMessages: () => mockUseMessages(),
  useInProgress: () => mockUseInProgress(),
}));

jest.mock('~/components/AIChat/chatMessagePlugins', () => ({
  useChatMessageRehypePlugins: () => mockUseChatMessageRehypePlugins(),
}));

jest.mock('~/components/AIChat/feedback/useConversationFeedback', () => ({
  useConversationFeedback: () => ({
    rating: null,
    setConversationRating: mockSetConversationRating,
  }),
}));

jest.mock('@patternfly/chatbot/dist/dynamic/ChatbotAlert', () => ({
  __esModule: true,
  default: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div data-test="chatbot-alert">
      <span>{title}</span>
      <div>{children}</div>
    </div>
  ),
}));

jest.mock('@patternfly/chatbot/dist/dynamic/ChatbotContent', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

jest.mock('@patternfly/chatbot/dist/dynamic/ChatbotWelcomePrompt', () => ({
  __esModule: true,
  default: ({ title, description }: { title: string; description: string }) => (
    <div data-test="chatbot-welcome">
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  ),
}));

jest.mock('@patternfly/chatbot/dist/dynamic/Message', () => ({
  __esModule: true,
  default: ({
    content,
    name,
    actions,
    userFeedbackForm,
    extraContent,
  }: {
    content: string;
    name: string;
    actions?: {
      positive?: { onClick?: () => void; isClicked?: boolean };
      negative?: { onClick?: () => void; isClicked?: boolean };
    };
    userFeedbackForm?: {
      title?: string;
      onSubmit: (selected?: string, additional?: string) => void;
      onClose: () => void;
    };
    extraContent?: { endContent?: React.ReactNode };
  }) => (
    <div data-test="chatbot-message">
      <span>{name}</span>
      <span>{content}</span>
      {actions?.positive ? (
        <button type="button" aria-label="Good response" onClick={actions.positive.onClick}>
          Up
        </button>
      ) : null}
      {actions?.negative ? (
        <button type="button" aria-label="Bad response" onClick={actions.negative.onClick}>
          Down
        </button>
      ) : null}
      {userFeedbackForm ? (
        <div role="dialog" aria-label={userFeedbackForm.title ?? 'feedback form'}>
          <button
            type="button"
            onClick={() => userFeedbackForm.onSubmit(undefined, 'Wrong links')}
          >
            Submit feedback
          </button>
          <button type="button" onClick={userFeedbackForm.onClose}>
            Close feedback
          </button>
        </div>
      ) : null}
      {extraContent?.endContent}
    </div>
  ),
}));
jest.mock('@patternfly/chatbot/dist/dynamic/MessageBox', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

describe('AIChatMessageList', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseMessages.mockReturnValue([]);
    mockUseInProgress.mockReturnValue(false);
    mockUseChatMessageRehypePlugins.mockReturnValue([[jest.fn()]]);
  });

  it('shows the welcome prompt when there are no messages and init is complete', () => {
    render(<AIChatMessageList isInitializing={false} />);

    expect(screen.getByTestId('chatbot-welcome')).toBeInTheDocument();
    expect(screen.getByText(KONFLUX_AI_WELCOME_TITLE)).toBeInTheDocument();
    expect(screen.getByText(KONFLUX_AI_WELCOME_DESCRIPTION)).toBeInTheDocument();
  });

  it('shows the supplied chat error in an inline alert', () => {
    render(<AIChatMessageList isInitializing={false} chatError="Send failed" />);

    expect(screen.getByTestId('chatbot-alert')).toBeInTheDocument();
    expect(screen.getByText(KONFLUX_AI_ERROR_TITLE)).toBeInTheDocument();
    expect(screen.getByText('Send failed')).toBeInTheDocument();
  });

  it('renders conversation messages and whole-chat feedback once', () => {
    mockUseMessages.mockReturnValue([
      {
        id: '1',
        role: 'user',
        answer: 'What is Konflux?',
        date: new Date('2026-01-01T00:00:00Z'),
      },
      {
        id: '2',
        role: 'bot',
        answer: 'Konflux is a CI/CD platform.',
        date: new Date('2026-01-01T00:00:01Z'),
      },
      {
        id: '3',
        role: 'user',
        answer: 'Thanks',
        date: new Date('2026-01-01T00:00:02Z'),
      },
      {
        id: '4',
        role: 'bot',
        answer: 'You are welcome.',
        date: new Date('2026-01-01T00:00:03Z'),
      },
    ]);

    render(<AIChatMessageList isInitializing={false} />);

    expect(screen.queryByTestId('chatbot-welcome')).not.toBeInTheDocument();
    expect(screen.getByText('What is Konflux?')).toBeInTheDocument();
    expect(screen.getByText('Konflux is a CI/CD platform.')).toBeInTheDocument();
    expect(screen.getByText(CHAT_FEEDBACK_PROMPT)).toBeInTheDocument();
    expect(screen.getByTestId('ai-chat-conversation-feedback')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Good response' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Bad response' })).toHaveLength(1);
  });

  it('opens the downvote reason form and then shows thanks after submit', async () => {
    const user = userEvent.setup();
    mockUseMessages.mockReturnValue([
      {
        id: '2',
        role: 'bot',
        answer: 'Konflux is a CI/CD platform.',
        date: new Date('2026-01-01T00:00:01Z'),
      },
    ]);

    render(<AIChatMessageList isInitializing={false} />);

    await user.click(screen.getByRole('button', { name: 'Bad response' }));
    expect(
      screen.getByRole('dialog', { name: /why didn't you like this chat/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Submit feedback' }));

    expect(mockSetConversationRating).toHaveBeenCalledWith(1, { reason: 'Wrong links' });
    expect(screen.getByTestId('feedback-thanks')).toHaveTextContent('Thanks for your feedback');
  });

  it('shows thanks immediately after thumbs up', async () => {
    const user = userEvent.setup();
    mockUseMessages.mockReturnValue([
      {
        id: '2',
        role: 'bot',
        answer: 'Konflux is a CI/CD platform.',
        date: new Date('2026-01-01T00:00:01Z'),
      },
    ]);

    render(<AIChatMessageList isInitializing={false} />);

    await user.click(screen.getByRole('button', { name: 'Good response' }));

    expect(mockSetConversationRating).toHaveBeenCalledWith(5);
    expect(screen.getByTestId('feedback-thanks')).toHaveTextContent('Thanks for your feedback');
  });

  it('does not show conversation feedback while a reply is in progress', () => {
    mockUseInProgress.mockReturnValue(true);
    mockUseMessages.mockReturnValue([
      {
        id: '2',
        role: 'bot',
        answer: 'Partial',
        date: new Date('2026-01-01T00:00:01Z'),
      },
    ]);

    render(<AIChatMessageList isInitializing={false} />);

    expect(screen.queryByTestId('ai-chat-conversation-feedback')).not.toBeInTheDocument();
  });

  it('does not show the welcome prompt while initializing with no messages', () => {
    render(<AIChatMessageList isInitializing />);

    expect(screen.queryByTestId('chatbot-welcome')).not.toBeInTheDocument();
  });
});
