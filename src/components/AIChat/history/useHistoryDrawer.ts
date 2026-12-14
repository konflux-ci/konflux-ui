import * as React from 'react';

/** Keeps focus and asynchronous close requests scoped to the current drawer opening. */
export const useHistoryDrawer = (enabled: boolean) => {
  const [open, setOpen] = React.useState(false);
  const toggleRef = React.useRef<HTMLButtonElement>(null);
  const generation = React.useRef(0);

  const setIsDrawerOpen = (next: boolean) => {
    generation.current++;
    setOpen(enabled && next);
  };

  React.useEffect(() => {
    if (!enabled) {
      generation.current++;
      setOpen(false);
    }
  }, [enabled]);

  const closeOnSuccess = async (command: Promise<{ ok: boolean }>) => {
    const opening = generation.current;
    if ((await command).ok && opening === generation.current) {
      // ChatbotHeaderMenu focuses the hamburger when the drawer closes.
      setIsDrawerOpen(false);
    }
  };

  return { isDrawerOpen: enabled && open, setIsDrawerOpen, toggleRef, closeOnSuccess };
};
