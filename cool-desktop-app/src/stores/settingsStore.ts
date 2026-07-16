import { create } from 'zustand';

interface Theme {
  mode: 'light' | 'dark';
  primaryColor: string;
}

interface SettingsState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleThemeMode: () => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  theme: {
    mode: 'dark',
    primaryColor: '#007acc',
  },

  setTheme: (theme: Theme) => set({ theme }),

  toggleThemeMode: () =>
    set((state) => ({
      theme: {
        ...state.theme,
        mode: state.theme.mode === 'dark' ? 'light' : 'dark',
      },
    })),
}));
