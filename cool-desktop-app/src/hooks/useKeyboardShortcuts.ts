import { useEffect } from 'react';

export interface KeyBinding {
  key: string;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  action: () => void;
  description: string;
}

export const useKeyboardShortcuts = (bindings: KeyBinding[]) => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      for (const binding of bindings) {
        const ctrlMatch = binding.ctrlKey === undefined || binding.ctrlKey === event.ctrlKey;
        const shiftMatch = binding.shiftKey === undefined || binding.shiftKey === event.shiftKey;
        const metaMatch = binding.metaKey === undefined || binding.metaKey === event.metaKey;
        const altMatch = binding.altKey === undefined || binding.altKey === event.altKey;
        const keyMatch = binding.key.toLowerCase() === event.key.toLowerCase();

        if (ctrlMatch && shiftMatch && metaMatch && altMatch && keyMatch) {
          event.preventDefault();
          binding.action();
          break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [bindings]);
};

export const DEFAULT_KEY_BINDINGS = {
  TOGGLE_LEFT_SIDEBAR: { key: 'b', ctrlKey: true, description: 'Toggle left sidebar' },
  TOGGLE_RIGHT_SIDEBAR: { key: 'i', ctrlKey: true, description: 'Toggle right sidebar' },
  TOGGLE_BOTTOM_PANEL: { key: 'j', ctrlKey: true, description: 'Toggle bottom panel' },
  NEW_SESSION: { key: 'n', ctrlKey: true, shiftKey: true, description: 'New SSH session' },
  TOGGLE_THEME: { key: 't', ctrlKey: true, description: 'Toggle theme' },
  FOCUS_AI: { key: 'a', ctrlKey: true, shiftKey: true, description: 'Focus AI assistant' },
  SHOW_SHORTCUTS: { key: '?', shiftKey: true, description: 'Show keyboard shortcuts' },
  SPLIT_RIGHT: { key: '\\', ctrlKey: true, description: 'Split pane right' },
  SPLIT_DOWN: { key: '\\', ctrlKey: true, shiftKey: true, description: 'Split pane down' },
};
