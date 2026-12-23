import { useEffect } from 'react';

export interface ShortcutHandlers {
  disabled?: boolean;
  onKey?: (key: string, event: KeyboardEvent) => void;
}

export function useKeyboardShortcuts({ disabled = false, onKey }: ShortcutHandlers) {
  useEffect(() => {
    if (disabled || !onKey) return;

    const handler = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable) {
          return;
        }
      }
      onKey(event.key, event);
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [disabled, onKey]);
}
