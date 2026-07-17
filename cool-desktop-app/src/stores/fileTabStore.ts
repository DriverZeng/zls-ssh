import { create } from 'zustand';

export interface FileTab {
  id: string;
  sessionId: string;
  filePath: string;
  fileName: string;
}

interface FileTabState {
  fileTabs: FileTab[];
  activeFileTabId: string | null;
  addFileTab: (sessionId: string, filePath: string, fileName: string) => void;
  removeFileTab: (id: string) => void;
  setActiveFileTab: (id: string | null) => void;
}

export const useFileTabStore = create<FileTabState>((set) => ({
  fileTabs: [],
  activeFileTabId: null,

  addFileTab: (sessionId: string, filePath: string, fileName: string) =>
    set((state) => {
      // Check if file is already open
      const existing = state.fileTabs.find(
        (tab) => tab.sessionId === sessionId && tab.filePath === filePath
      );

      if (existing) {
        return { activeFileTabId: existing.id };
      }

      const newTab: FileTab = {
        id: `${sessionId}-${filePath}-${Date.now()}`,
        sessionId,
        filePath,
        fileName,
      };

      return {
        fileTabs: [...state.fileTabs, newTab],
        activeFileTabId: newTab.id,
      };
    }),

  removeFileTab: (id: string) =>
    set((state) => {
      const newTabs = state.fileTabs.filter((tab) => tab.id !== id);
      let newActiveId = state.activeFileTabId;

      if (state.activeFileTabId === id) {
        newActiveId = newTabs.length > 0 ? newTabs[newTabs.length - 1].id : null;
      }

      return {
        fileTabs: newTabs,
        activeFileTabId: newActiveId,
      };
    }),

  setActiveFileTab: (id: string | null) =>
    set({ activeFileTabId: id }),
}));
