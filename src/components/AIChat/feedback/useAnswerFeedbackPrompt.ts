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

/**
 * Shows inline answer feedback after the user stops interacting for a while.
 * Typing, sending, or scrolling resets the idle timer; scrolled-up or closed chat
 * pauses and hides the prompt without dismissing it; dismissed or rated messages
 * are not re-prompted.
 *
 * @param messages - Rendered chat messages.
 * @param isInProgress - When true, keeps the prompt hidden while the assistant streams.
 * @param isNearBottom - When false, pauses the idle timer until the latest messages are visible again.
 * @param isChatVisible - When false, hides the prompt and pauses; becoming true restarts idle.
 * @returns Prompt target message, phase, and rate/dismiss handlers.
 */
export const useAnswerFeedbackPrompt = (
  messages: MessageProps[],
  isInProgress: boolean,
  isNearBottom = true,
  isChatVisible = true,
): AnswerFeedbackPrompt => {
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
    const becameVisible = isChatVisible && !wasChatVisibleRef.current;
    wasChatVisibleRef.current = isChatVisible;

    if (!isChatVisible) {
      clearPrompt();
      return;
    }

    if (becameVisible) {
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
    if (
      !isChatVisible ||
      isInProgress ||
      !isNearBottom ||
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
