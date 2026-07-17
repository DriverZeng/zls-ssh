import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'dark';
export type ThemePreset = 'default' | 'gryffindor' | 'ravenclaw' | 'hufflepuff' | 'slytherin';

interface Theme {
  mode: ThemeMode;
  primaryColor: string;
  preset: ThemePreset;
  fontSize: number;
  fontFamily: string;
}

interface SettingsState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  setThemePreset: (preset: ThemePreset) => void;
  setFontSize: (size: number) => void;
  setFontFamily: (family: string) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: {
        mode: 'dark',
        primaryColor: '#007acc',
        preset: 'default',
        fontSize: 14,
        fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      },

      setTheme: (theme: Theme) => set({ theme }),

      setThemePreset: (preset: ThemePreset) =>
        set((state) => ({
          theme: { ...state.theme, preset },
        })),

      setFontSize: (fontSize: number) =>
        set((state) => ({
          theme: { ...state.theme, fontSize },
        })),

      setFontFamily: (fontFamily: string) =>
        set((state) => ({
          theme: { ...state.theme, fontFamily },
        })),
    }),
    {
      name: 'settings-storage',
    }
  )
);
