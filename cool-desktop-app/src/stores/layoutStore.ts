import { create } from 'zustand';
import { LayoutConfig, SidebarView } from '../types';

interface LayoutState extends LayoutConfig {
  toggleLeftSidebar: () => void;
  toggleRightSidebar: () => void;
  toggleBottomPanel: () => void;
  setLeftSidebarWidth: (width: number) => void;
  setRightSidebarWidth: (width: number) => void;
  setBottomPanelHeight: (height: number) => void;
  setActiveSidebarView: (view: SidebarView | null) => void;
}

export const useLayoutStore = create<LayoutState>((set) => ({
  // 初始状态
  leftSidebarVisible: true,
  rightSidebarVisible: true,
  bottomPanelVisible: false,
  leftSidebarWidth: 400,
  rightSidebarWidth: 350,
  bottomPanelHeight: 200,
  activeSidebarView: 'fileExplorer',

  // 操作方法
  toggleLeftSidebar: () =>
    set((state) => ({ leftSidebarVisible: !state.leftSidebarVisible })),

  toggleRightSidebar: () =>
    set((state) => ({ rightSidebarVisible: !state.rightSidebarVisible })),

  toggleBottomPanel: () =>
    set((state) => ({ bottomPanelVisible: !state.bottomPanelVisible })),

  setLeftSidebarWidth: (width: number) =>
    set({ leftSidebarWidth: width }),

  setRightSidebarWidth: (width: number) =>
    set({ rightSidebarWidth: width }),

  setBottomPanelHeight: (height: number) =>
    set({ bottomPanelHeight: height }),

  setActiveSidebarView: (view: SidebarView | null) =>
    set({ activeSidebarView: view }),
}));
