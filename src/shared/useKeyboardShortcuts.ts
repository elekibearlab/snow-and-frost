import { useEffect, useRef } from 'react';

/** A key and what it does. Keys are KeyboardEvent.code values */
export type Shortcuts = Record<string, () => void>;

/**
 * Adds keyboard shortcuts for the whole screen.
 * This lets us control it while recording a video, without moving the mouse to the panel.
 *
 * @param shortcuts Actions by KeyboardEvent.code. Each render uses the latest ones
 */
export function useKeyboardShortcuts(shortcuts: Shortcuts) {
  const ref = useRef(shortcuts);
  ref.current = shortcuts;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat && event.code !== 'ArrowRight') {
        return;
      }
      const action = ref.current[event.code];
      if (
        !action ||
        (event.target instanceof HTMLElement &&
          event.target.closest('input, select, textarea, [contenteditable]'))
      ) {
        return;
      }
      if (
        event.code !== 'KeyM' &&
        event.target instanceof HTMLElement &&
        event.target.closest('button')
      ) {
        return;
      }
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
