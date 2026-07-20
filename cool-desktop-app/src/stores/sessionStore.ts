import { create } from 'zustand';
import type { SessionInfo, SshConfig } from '../utils/ssh';

// ============================================================================
// iTerm2 / Xshell 数据模型：窗格（Pane）+ 标签（Tab）
// ============================================================================
//
// 核心概念：
// 1. Session：一个 SSH 连接（全局资源）
// 2. Tab：标签页，显示一个 Session
// 3. Pane：窗格，包含自己的标签栏和标签列表
// 4. Layout：窗格之间的分屏结构（split tree）
//
// 层级结构：
// Window
//   └── Layout (分屏树)
//       ├── Pane 1 (左窗格)
//       │   ├── TabBar (标签栏)
//       │   │   ├── Tab A
//       │   │   ├── Tab B
//       │   │   └── Tab C (active)
//       │   └── Content (显示 Tab C 的 Session)
//       └── Pane 2 (右窗格)
//           ├── TabBar (标签栏)
//           │   ├── Tab D
//           │   └── Tab E (active)
//           └── Content (显示 Tab E 的 Session)
//
// 关键点：
// - 每个 Pane 有自己独立的标签栏
// - 点击 Pane 1 的标签 A → Pane 1 显示 Session A
// - 点击 Pane 2 的标签 D → Pane 2 显示 Session D
// - 标签栏跟着窗格走
// ============================================================================

// Session：SSH 连接
export interface Session {
  sessionId: string;
  info: SessionInfo;
  config?: SshConfig;
}

// Tab：标签页
export interface SessionTab {
  tabId: string;
  sessionId: string;  // 显示哪个 Session
  displayName: string;
  info: SessionInfo;
  config?: SshConfig;
}

// Pane：窗格（有自己的标签栏）
export interface Pane {
  paneId: string;
  tabs: SessionTab[];        // 这个窗格的标签列表
  activeTabId: string | null; // 当前活跃的标签
}

// Layout：窗格之间的分屏结构
export type LayoutNode =
  | { id: string; type: 'pane'; paneId: string }
  | {
      id: string;
      type: 'split';
      direction: 'row' | 'column';
      children: LayoutNode[];
      sizes: number[]; // 每个子节点的比例，和为 1
    };

let nodeCounter = 0;
const nextId = () => `node_${++nodeCounter}`;

let paneCounter = 0;
const nextPaneId = () => `pane_${++paneCounter}`;

let tabCounter = 0;
const nextTabId = () => `tab_${++tabCounter}`;

// 创建叶子节点（窗格）
const paneNode = (paneId: string): LayoutNode => ({
  id: nextId(),
  type: 'pane',
  paneId,
});

// 收集布局中的所有 paneId
const collectPaneIds = (node: LayoutNode | null): string[] => {
  if (!node) return [];
  if (node.type === 'pane') return [node.paneId];
  return node.children.flatMap(collectPaneIds);
};

// 在布局树中找到包含 paneId 的节点
const findPaneInLayout = (node: LayoutNode, paneId: string): LayoutNode | null => {
  if (node.type === 'pane') {
    return node.paneId === paneId ? node : null;
  }
  for (const child of node.children) {
    const found = findPaneInLayout(child, paneId);
    if (found) return found;
  }
  return null;
};

// 从布局树中移除一个 pane，并折叠单子节点的 split
const removePaneFromLayout = (node: LayoutNode, paneId: string): LayoutNode | null => {
  if (node.type === 'pane') {
    return node.paneId === paneId ? null : node;
  }

  const kept: LayoutNode[] = [];
  const keptSizes: number[] = [];

  node.children.forEach((child, i) => {
    const result = removePaneFromLayout(child, paneId);
    if (result) {
      kept.push(result);
      keptSizes.push(node.sizes[i]);
    }
  });

  if (kept.length === 0) return null;
  if (kept.length === 1) return kept[0]; // 折叠单子节点

  const total = keptSizes.reduce((a, b) => a + b, 0);
  return {
    ...node,
    children: kept,
    sizes: keptSizes.map((s) => s / total),
  };
};

// 在指定 pane 旁边插入新 pane
const splitPaneInLayout = (
  node: LayoutNode,
  targetPaneId: string,
  newPaneId: string,
  direction: 'row' | 'column',
  position: 'before' | 'after'
): LayoutNode => {
  if (node.type === 'pane') {
    if (node.paneId !== targetPaneId) return node;

    const newPaneNode = paneNode(newPaneId);
    const children = position === 'before'
      ? [newPaneNode, node]
      : [node, newPaneNode];

    return {
      id: nextId(),
      type: 'split',
      direction,
      children,
      sizes: [0.5, 0.5],
    };
  }

  return {
    ...node,
    children: node.children.map((c) =>
      splitPaneInLayout(c, targetPaneId, newPaneId, direction, position)
    ),
  };
};

// 调整分隔条大小
const resizeSplit = (node: LayoutNode, splitId: string, index: number, delta: number): LayoutNode => {
  if (node.type === 'pane') return node;

  if (node.id === splitId) {
    const sizes = [...node.sizes];
    const a = sizes[index] + delta;
    const b = sizes[index + 1] - delta;
    const min = 0.08;

    if (a < min || b < min) return node;

    sizes[index] = a;
    sizes[index + 1] = b;
    return { ...node, sizes };
  }

  return {
    ...node,
    children: node.children.map((c) => resizeSplit(c, splitId, index, delta)),
  };
};

// ============================================================================
// Store 定义
// ============================================================================

interface SessionState {
  // 数据
  sessions: Map<string, Session>;  // 全局 Session 注册表
  panes: Map<string, Pane>;        // 所有窗格
  layout: LayoutNode | null;       // 窗格分屏布局
  activePaneId: string | null;     // 当前活跃的窗格

  // 拖放状态
  draggingTabId: string | null;

  // Session 管理
  registerSession: (sessionId: string, info: SessionInfo, config?: SshConfig) => void;
  unregisterSession: (sessionId: string) => void;
  updateSessionInfo: (sessionId: string, info: SessionInfo) => void;

  // Pane 管理
  createPane: () => string; // 返回新 paneId
  removePane: (paneId: string) => void;
  setActivePane: (paneId: string) => void;

  // Tab 管理（在指定 Pane 内）
  addTabToPane: (paneId: string, sessionId: string, displayName: string) => void;
  removeTabFromPane: (paneId: string, tabId: string) => void;
  setActiveTabInPane: (paneId: string, tabId: string) => void;
  moveTabBetweenPanes: (tabId: string, fromPaneId: string, toPaneId: string) => void;

  // 分屏操作
  splitPane: (
    targetPaneId: string,
    direction: 'row' | 'column',
    position: 'before' | 'after',
    newSessionId?: string
  ) => void;

  // 调整大小
  resizePane: (splitId: string, index: number, delta: number) => void;

  // 拖放
  setDraggingTab: (tabId: string | null) => void;

  // 便捷方法
  addTab: (sessionId: string, displayName: string) => void; // 快捷创建新 pane + tab
  getActiveSession: () => string | null;
  clearAll: () => void;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  sessions: new Map(),
  panes: new Map(),
  layout: null,
  activePaneId: null,
  draggingTabId: null,

  // ============================================================================
  // Session 管理
  // ============================================================================

  registerSession: (sessionId, info, config) =>
    set((state) => {
      const sessions = new Map(state.sessions);
      sessions.set(sessionId, { sessionId, info, config });
      return { sessions };
    }),

  unregisterSession: (sessionId) =>
    set((state) => {
      const sessions = new Map(state.sessions);
      sessions.delete(sessionId);
      return { sessions };
    }),

  updateSessionInfo: (sessionId, info) =>
    set((state) => {
      const sessions = new Map(state.sessions);
      const session = sessions.get(sessionId);
      if (session) {
        sessions.set(sessionId, { ...session, info });
      }
      return { sessions };
    }),

  // ============================================================================
  // Pane 管理
  // ============================================================================

  createPane: () => {
    const paneId = nextPaneId();
    set((state) => {
      const panes = new Map(state.panes);
      panes.set(paneId, {
        paneId,
        tabs: [],
        activeTabId: null,
      });

      // 如果是第一个 pane，直接设置为 layout 根节点
      if (!state.layout) {
        return {
          panes,
          layout: paneNode(paneId),
          activePaneId: paneId,
        };
      }

      return { panes };
    });
    return paneId;
  },

  removePane: (paneId) =>
    set((state) => {
      const panes = new Map(state.panes);
      panes.delete(paneId);

      const layout = state.layout ? removePaneFromLayout(state.layout, paneId) : null;

      let activePaneId = state.activePaneId;
      if (activePaneId === paneId) {
        // 选择第一个可用的 pane
        const remainingIds = layout ? collectPaneIds(layout) : [];
        activePaneId = remainingIds[0] || null;
      }

      return { panes, layout, activePaneId };
    }),

  setActivePane: (paneId) => set({ activePaneId: paneId }),

  // ============================================================================
  // Tab 管理
  // ============================================================================

  addTabToPane: (paneId, sessionId, displayName) =>
    set((state) => {
      const session = state.sessions.get(sessionId);
      if (!session) {
        console.error(`Cannot add tab: session ${sessionId} not registered`);
        return state;
      }

      const pane = state.panes.get(paneId);
      if (!pane) {
        console.error(`Cannot add tab: pane ${paneId} not found`);
        return state;
      }

      const tabId = nextTabId();
      const newTab: SessionTab = {
        tabId,
        sessionId,
        displayName,
        info: session.info,
        config: session.config,
      };

      const panes = new Map(state.panes);
      panes.set(paneId, {
        ...pane,
        tabs: [...pane.tabs, newTab],
        activeTabId: tabId,
      });

      return { panes };
    }),

  removeTabFromPane: (paneId, tabId) =>
    set((state) => {
      const pane = state.panes.get(paneId);
      if (!pane) return state;

      const newTabs = pane.tabs.filter((t) => t.tabId !== tabId);

      // 如果移除后没有标签了，删除整个 pane
      if (newTabs.length === 0) {
        get().removePane(paneId);
        return {};
      }

      let newActiveTabId = pane.activeTabId;
      if (newActiveTabId === tabId) {
        newActiveTabId = newTabs[newTabs.length - 1]?.tabId || null;
      }

      const panes = new Map(state.panes);
      panes.set(paneId, {
        ...pane,
        tabs: newTabs,
        activeTabId: newActiveTabId,
      });

      return { panes };
    }),

  setActiveTabInPane: (paneId, tabId) =>
    set((state) => {
      const pane = state.panes.get(paneId);
      if (!pane) return state;

      const panes = new Map(state.panes);
      panes.set(paneId, {
        ...pane,
        activeTabId: tabId,
      });

      return { panes, activePaneId: paneId };
    }),

  moveTabBetweenPanes: (tabId, fromPaneId, toPaneId) =>
    set((state) => {
      const fromPane = state.panes.get(fromPaneId);
      const toPane = state.panes.get(toPaneId);

      if (!fromPane || !toPane) return state;

      const tab = fromPane.tabs.find((t) => t.tabId === tabId);
      if (!tab) return state;

      const panes = new Map(state.panes);

      // 从源 pane 移除
      const newFromTabs = fromPane.tabs.filter((t) => t.tabId !== tabId);
      if (newFromTabs.length === 0) {
        // 如果源 pane 空了，删除它
        get().removePane(fromPaneId);
      } else {
        let newActiveTabId = fromPane.activeTabId;
        if (newActiveTabId === tabId) {
          newActiveTabId = newFromTabs[0]?.tabId || null;
        }
        panes.set(fromPaneId, {
          ...fromPane,
          tabs: newFromTabs,
          activeTabId: newActiveTabId,
        });
      }

      // 添加到目标 pane
      panes.set(toPaneId, {
        ...toPane,
        tabs: [...toPane.tabs, tab],
        activeTabId: tabId,
      });

      return { panes, activePaneId: toPaneId };
    }),

  // ============================================================================
  // 分屏操作
  // ============================================================================

  splitPane: (targetPaneId, direction, position, newSessionId) =>
    set((state) => {
      if (!state.layout) return state;

      // 创建新 pane
      const newPaneId = nextPaneId();
      const panes = new Map(state.panes);
      panes.set(newPaneId, {
        paneId: newPaneId,
        tabs: [],
        activeTabId: null,
      });

      // 更新布局
      const layout = splitPaneInLayout(
        state.layout,
        targetPaneId,
        newPaneId,
        direction,
        position
      );

      // 如果提供了 sessionId，在新 pane 中创建一个 tab
      if (newSessionId) {
        const session = state.sessions.get(newSessionId);
        if (session) {
          const tabId = nextTabId();
          const newTab: SessionTab = {
            tabId,
            sessionId: newSessionId,
            displayName: `${session.info.username}@${session.info.host}`,
            info: session.info,
            config: session.config,
          };

          panes.set(newPaneId, {
            paneId: newPaneId,
            tabs: [newTab],
            activeTabId: tabId,
          });
        }
      }

      return { panes, layout, activePaneId: newPaneId };
    }),

  // ============================================================================
  // 其他
  // ============================================================================

  resizePane: (splitId, index, delta) =>
    set((state) => {
      if (!state.layout) return state;
      return { layout: resizeSplit(state.layout, splitId, index, delta) };
    }),

  setDraggingTab: (tabId) => set({ draggingTabId: tabId }),

  // ============================================================================
  // 便捷方法
  // ============================================================================

  addTab: (sessionId, displayName) => {
    const state = get();

    // 如果没有 layout，创建第一个 pane
    if (!state.layout) {
      const paneId = get().createPane();
      get().addTabToPane(paneId, sessionId, displayName);
      return;
    }

    // 否则，在当前活动 pane 中添加新 tab
    if (state.activePaneId) {
      get().addTabToPane(state.activePaneId, sessionId, displayName);
    } else {
      // 如果没有活动 pane，在第一个 pane 中添加
      const paneIds = collectPaneIds(state.layout);
      if (paneIds.length > 0) {
        get().addTabToPane(paneIds[0], sessionId, displayName);
      }
    }
  },

  getActiveSession: () => {
    const state = get();
    if (!state.activePaneId) return null;

    const pane = state.panes.get(state.activePaneId);
    if (!pane || !pane.activeTabId) return null;

    const tab = pane.tabs.find((t) => t.tabId === pane.activeTabId);
    return tab?.sessionId || null;
  },

  clearAll: () =>
    set({
      sessions: new Map(),
      panes: new Map(),
      layout: null,
      activePaneId: null,
      draggingTabId: null,
    }),
}));

// 导出辅助函数
export { collectPaneIds, findPaneInLayout };
