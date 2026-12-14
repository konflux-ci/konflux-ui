import * as React from 'react';
import type { MessageProps } from '@patternfly/chatbot/dist/dynamic/Message';
import {
  ANSWER_FEEDBACK_IDLE_MS,
  ANSWER_FEEDBACK_THANKS_MS,
  type AnswerFeedbackPhase,
  getLatestFeedbackCandidateId,
} from '~/components/AIChat/feedback/answer-feedback';
import { useFeedbackActivity } from '~/components/AIChat/feedback/feedback-activity';
import { useMessageFeedback } from '~/components/AIChat/feedback/useMessageFeedback';

type AnswerFeedbackPrompt = {
  messageId: string | null;
  phase: AnswerFeedbackPhase;
  pendingRating: number | null;
  submitRating: (rating: number) => void;
  onCloseForm: () => void;
};

type UseAnswerFeedbackPromptOptions = {
  /** When false, the idle timer still runs and can reopen the chat to ask for feedback. */
  isChatVisible?: boolean;
  /** Opens the chat panel when feedback is ready while the panel is closed. */
  onRequestOpenChat?: () => void;
};

/**
 * Shows inline answer feedback after the user stops interacting for a while.
 * Typing, sending, or scrolling resets the idle timer; scrolled-up views pause it.
 * Closing the chat restarts the idle wait and reopens the panel when it is time to ask.
 *
 * @param messages - Rendered chat messages.
 * @param isInProgress - When true, keeps the prompt hidden while the assistant streams.
 * @param isNearBottom - When false, pauses the idle timer until the latest messages are visible again.
 * @param options - Chat visibility and reopen callback.
 * @returns Prompt target message, phase, and rate/dismiss handlers.
 */
export const useAnswerFeedbackPrompt = (
  messages: MessageProps[],
  isInProgress: boolean,
  isNearBottom = true,
  options: UseAnswerFeedbackPromptOptions = {},
): AnswerFeedbackPrompt => {
  const { isChatVisible = true, onRequestOpenChat } = options;
  const { lastActivityAt, bumpActivity } = useFeedbackActivity();
  const { ratings, setMessageRating } = useMessageFeedback('thumbs');
  const [phase, setPhase] = React.useState<AnswerFeedbackPhase>('idle');
  const [promptMessageId, setPromptMessageId] = React.useState<string | null>(null);
  const [pendingRating, setPendingRating] = React.useState<number | null>(null);
  const [dismissedIds, setDismissedIds] = React.useState<ReadonlySet<string>>(() => new Set());
  const candidateId = React.useMemo(() => getLatestFeedbackCandidateId(messages), [messages]);
  const previousCandidateRef = React.useRef<string | null>(null);
  const wasChatVisibleRef = React.useRef(isChatVisible);
  const wasNearBottomRef = React.useRef(isNearBottom);
  const isChatVisibleRef = React.useRef(isChatVisible);
  const onRequestOpenChatRef = React.useRef(onRequestOpenChat);
  isChatVisibleRef.current = isChatVisible;
  onRequestOpenChatRef.current = onRequestOpenChat;

  const clearPrompt = React.useCallback(() => {
    setPhase('idle');
    setPromptMessageId(null);
    setPendingRating(null);
  }, []);

  React.useEffect(() => {
    if (candidateId && candidateId !== previousCandidateRef.current) {
      previousCandidateRef.current = candidateId;
      bumpActivity();
      clearPrompt();
    }
  }, [bumpActivity, candidateId, clearPrompt]);

  React.useEffect(() => {
    const becameHidden = !isChatVisible && wasChatVisibleRef.current;
    wasChatVisibleRef.current = isChatVisible;

    if (becameHidden) {
      // Closing starts a fresh idle wait; the panel reopens when feedback is due.
      clearPrompt();
      bumpActivity();
    }
  }, [bumpActivity, clearPrompt, isChatVisible]);

  React.useEffect(() => {
    const resumedNearBottom = isNearBottom && !wasNearBottomRef.current;
    wasNearBottomRef.current = isNearBottom;

    if (resumedNearBottom && isChatVisible) {
      bumpActivity();
    }
  }, [bumpActivity, isChatVisible, isNearBottom]);

  React.useEffect(() => {
    // Closed chat ignores scroll position; open chat pauses while scrolled up.
    if (
      isInProgress ||
      (isChatVisible && !isNearBottom) ||
      !candidateId ||
      ratings[candidateId] !== undefined ||
      dismissedIds.has(candidateId)
    ) {
      return undefined;
    }

    const remaining = ANSWER_FEEDBACK_IDLE_MS - (Date.now() - lastActivityAt);
    const delay = Math.max(remaining, 0);
    const timer = window.setTimeout(() => {
      setPromptMessageId(candidateId);
      setPendingRating(null);
      setPhase('form');
      if (!isChatVisibleRef.current) {
        onRequestOpenChatRef.current?.();
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [
    candidateId,
    dismissedIds,
    isChatVisible,
    isInProgress,
    isNearBottom,
    lastActivityAt,
    ratings,
  ]);

  React.useEffect(() => {
    if (phase !== 'complete') {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      clearPrompt();
    }, ANSWER_FEEDBACK_THANKS_MS);
    return () => window.clearTimeout(timer);
  }, [clearPrompt, phase]);

  const submitRating = React.useCallback(
    (rating: number) => {
      if (!promptMessageId) {
        return;
      }
      setPendingRating(rating);
      setMessageRating(promptMessageId, rating);
      setPhase('complete');
    },
    [promptMessageId, setMessageRating],
  );

  const onCloseForm = React.useCallback(() => {
    if (promptMessageId) {
      setDismissedIds((prev) => new Set(prev).add(promptMessageId));
    }
    clearPrompt();
  }, [clearPrompt, promptMessageId]);

  return {
    messageId: phase === 'idle' ? null : promptMessageId,
    phase,
    pendingRating,
    submitRating,
    onCloseForm,
  };
};
