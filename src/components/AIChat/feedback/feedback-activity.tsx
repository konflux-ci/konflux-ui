import * as React from 'react';

type FeedbackActivityContextValue = {
  /** Epoch ms of the last composer / send / answer activity. */
  lastActivityAt: number;
  /** Marks user or system activity so the idle feedback timer resets. */
  bumpActivity: () => void;
};

const FeedbackActivityContext = React.createContext<FeedbackActivityContextValue | null>(null);

/**
 * Shares composer activity timestamps so answer feedback can wait for idle input.
 */
export const FeedbackActivityProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [lastActivityAt, setLastActivityAt] = React.useState(() => Date.now());
  const bumpActivity = React.useCallback(() => {
    setLastActivityAt(Date.now());
  }, []);

  const value = React.useMemo(
    () => ({ lastActivityAt, bumpActivity }),
    [bumpActivity, lastActivityAt],
  );

  return (
    <FeedbackActivityContext.Provider value={value}>{children}</FeedbackActivityContext.Provider>
  );
};

/**
 * @returns Shared feedback activity bumpers, or a no-op fallback outside the provider.
 */
export const useFeedbackActivity = (): FeedbackActivityContextValue => {
  const context = React.useContext(FeedbackActivityContext);
  return (
    context ?? {
      lastActivityAt: 0,
      bumpActivity: () => undefined,
    }
  );
};
