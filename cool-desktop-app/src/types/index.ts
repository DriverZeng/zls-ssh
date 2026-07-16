// 面板类型
export type PanelType =
  | 'terminal'
  | 'sftp'
  | 'fileExplorer'
  | 'sessionManager'
  | 'performanceMonitor'
  | 'batchExecution'
  | 'aiAssistant';

// 侧边栏视图类型
export type SidebarView =
  | 'fileExplorer'
  | 'sessionManager'
  | 'search'
  | 'monitor'
  | 'extensions';

// 布局配置
export interface LayoutConfig {
  leftSidebarVisible: boolean;
  rightSidebarVisible: boolean;
  bottomPanelVisible: boolean;
  leftSidebarWidth: number;
  rightSidebarWidth: number;
  bottomPanelHeight: number;
  activeSidebarView: SidebarView | null;
}
