import * as React from 'react';
import { FEEDBACK_THANKS_TITLE } from '~/components/AIChat/feedback/downvote-reason';

type AIChatFeedbackThanksProps = {
  onDismiss: () => void;
};

export const AIChatFeedbackThanks: React.FC<AIChatFeedbackThanksProps> = ({ onDismiss }) => {
  const onDismissRef = React.useRef(onDismiss);
  onDismissRef.current = onDismiss;

  React.useEffect(() => {
    const timeoutId = window.setTimeout(() => onDismissRef.current(), 4000);
    return () => window.clearTimeout(timeoutId);
  }, []);

  return (
    <p
      className="pf-v6-u-font-size-sm pf-v6-u-color-200 pf-v6-u-mt-xs"
      role="status"
      data-test="feedback-thanks"
    >
      {FEEDBACK_THANKS_TITLE}
    </p>
  );
};
