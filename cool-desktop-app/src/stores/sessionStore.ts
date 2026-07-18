import { create } from 'zustand';
import type { SessionInfo } from '../utils/ssh';

interface SessionTab {
  sessionId: string;
  displayName: string;
  info: SessionInfo;
}

// A split-layout tree. A leaf shows one session; a split arranges children
// left-to-right ('row') or top-to-bottom ('column') with proportional sizes.
export type LayoutNode =
  | { id: string; type: 'leaf'; sessionId: string }
  | {
      id: string;
      type: 'split';
      direction: 'row' | 'column';
      children: LayoutNode[];
      sizes: number[]; // fractions summing to 1, one per child
    };

let nodeCounter = 0;
const nextId = () => `n${++nodeCounter}`;

const leaf = (sessionId: string): LayoutNode => ({ id: nextId(), type: 'leaf', sessionId });

// Collect the sessionIds currently placed in the layout.
export const collectLayoutSessions = (node: LayoutNode | null): string[] => {
  if (!node) return [];
  if (node.type === 'leaf') return [node.sessionId];
  return node.children.flatMap(collectLayoutSessions);
};

// Remove a session's leaf from the tree, collapsing splits that end up with a
// single child. Returns the new tree (or null when nothing remains).
const removeLeaf = (node: LayoutNode, sessionId: string): LayoutNode | null => {
  if (node.type === 'leaf') {
    return node.sessionId === sessionId ? null : node;
  }
  const kept: LayoutNode[] = [];
  const keptSizes: number[] = [];
  node.children.forEach((child, i) => {
    const next = removeLeaf(child, sessionId);
    if (next) {
      kept.push(next);
      keptSizes.push(node.sizes[i]);
    }
  });
  if (kept.length === 0) return null;
  if (kept.length === 1) return kept[0]; // collapse single-child split
  const total = keptSizes.reduce((a, b) => a + b, 0);
  return { ...node, children: kept, sizes: keptSizes.map((s) => s / total) };
};

// Replace the leaf holding targetSessionId with a split that also contains
// draggedSessionId, oriented per direction/position.
const splitAt = (
  node: LayoutNode,
  targetSessionId: string,
  draggedSessionId: string,
  direction: 'row' | 'column',
  position: 'before' | 'after'
): LayoutNode => {
  if (node.type === 'leaf') {
    if (node.sessionId !== targetSessionId) return node;
    const dragged = leaf(draggedSessionId);
    const children = position === 'before' ? [dragged, node] : [node, dragged];
    return { id: nextId(), type: 'split', direction, children, sizes: [0.5, 0.5] };
  }
  return { ...node, children: node.children.map((c) => splitAt(c, targetSessionId, draggedSessionId, direction, position)) };
};

// Adjust the two sizes on either side of a divider inside the split with splitId.
const resizeSplit = (node: LayoutNode, splitId: string, index: number, delta: number): LayoutNode => {
  if (node.type === 'leaf') return node;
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
  return { ...node, children: node.children.map((c) => resizeSplit(c, splitId, index, delta)) };
};

interface SessionState {
  tabs: SessionTab[];
  activeSessionId: string | null;
  layout: LayoutNode | null;
  // sessionId of the tab currently being dragged, or null. Tracked here rather
  // than via dataTransfer because macOS WKWebView doesn't expose custom
  // dataTransfer MIME types during dragover, which broke drop-zone detection.
  draggingSessionId: string | null;
  setDraggingSession: (sessionId: string | null) => void;
  addSession: (sessionId: string, displayName: string) => void;
  removeSession: (sessionId: string) => void;
  updateSessionInfo: (sessionId: string, info: SessionInfo) => void;
  setActiveSession: (sessionId: string | null) => void;
  focusSession: (sessionId: string) => void;
  splitWithSession: (
    targetSessionId: string,
    draggedSessionId: string,
    direction: 'row' | 'column',
    position: 'before' | 'after'
  ) => void;
  splitCurrentPane: (direction: 'row' | 'column', position: 'before' | 'after') => void;
  resizePane: (splitId: string, index: number, delta: number) => void;
  clearSessions: () => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  tabs: [],
  activeSessionId: null,
  layout: null,
  draggingSessionId: null,

  setDraggingSession: (sessionId) => set({ draggingSessionId: sessionId }),

  addSession: (sessionId: string, displayName: string) =>
    set((state) => {
      if (state.tabs.some((tab) => tab.sessionId === sessionId)) {
        return { activeSessionId: sessionId, layout: leaf(sessionId) };
      }

      const newTab: SessionTab = {
        sessionId,
        displayName,
        info: { session_id: sessionId, host: '', port: 22, username: '', connected: true },
      };

      return {
        tabs: [...state.tabs, newTab],
        activeSessionId: sessionId,
        // Opening a session shows it full-screen; existing panes stay mounted
        // as background tabs and can be dragged back into a split.
        layout: leaf(sessionId),
      };
    }),

  removeSession: (sessionId: string) =>
    set((state) => {
      const newTabs = state.tabs.filter((tab) => tab.sessionId !== sessionId);
      let layout = state.layout ? removeLeaf(state.layout, sessionId) : null;

      let newActiveId = state.activeSessionId;
      if (state.activeSessionId === sessionId) {
        newActiveId = newTabs.length > 0 ? newTabs[newTabs.length - 1].sessionId : null;
      }
      // If the layout emptied but tabs remain, show the new active session.
      if (!layout && newActiveId) layout = leaf(newActiveId);

      return { tabs: newTabs, activeSessionId: newActiveId, layout };
    }),

  updateSessionInfo: (sessionId: string, info: SessionInfo) =>
    set((state) => ({
      tabs: state.tabs.map((tab) => (tab.sessionId === sessionId ? { ...tab, info } : tab)),
    })),

  setActiveSession: (sessionId: string | null) => set({ activeSessionId: sessionId }),

  focusSession: (sessionId: string) =>
    set((state) => {
      const inLayout = collectLayoutSessions(state.layout).includes(sessionId);
      // Clicking a background tab brings it in as the sole pane; clicking a
      // pane already in the layout just focuses it.
      return { activeSessionId: sessionId, layout: inLayout ? state.layout : leaf(sessionId) };
    }),

  splitWithSession: (targetSessionId, draggedSessionId, direction, position) =>
    set((state) => {
      if (!state.layout || targetSessionId === draggedSessionId) return {};
      // If the dragged session already sits in the layout, pull it out first.
      const base = collectLayoutSessions(state.layout).includes(draggedSessionId)
        ? removeLeaf(state.layout, draggedSessionId)
        : state.layout;
      if (!base) return {};
      // The dragged session may have been the split partner of the target; if
      // the target is gone after removal, just show both is impossible — guard.
      if (!collectLayoutSessions(base).includes(targetSessionId)) {
        return { layout: base, activeSessionId: draggedSessionId };
      }
      return {
        layout: splitAt(base, targetSessionId, draggedSessionId, direction, position),
        activeSessionId: draggedSessionId,
      };
    }),

  resizePane: (splitId, index, delta) =>
    set((state) => (state.layout ? { layout: resizeSplit(state.layout, splitId, index, delta) } : {})),

  splitCurrentPane: (direction, position) =>
    set((state) => {
      if (!state.activeSessionId || !state.layout) return {};

      // Create a new session ID for the duplicate pane (we'll use the same session for now)
      // In a real implementation, you might want to create a new SSH session with the same config
      const currentSessionId = state.activeSessionId;

      // Find if there's an available background tab to bring into the split
      const backgroundTabs = state.tabs.filter(
        (tab) => !collectLayoutSessions(state.layout).includes(tab.sessionId)
      );

      // If there's a background tab, use it; otherwise duplicate the current session
      const newSessionId = backgroundTabs.length > 0
        ? backgroundTabs[0].sessionId
        : currentSessionId; // For now, reuse the same session (will need SSH duplication later)

      const base = state.layout;
      if (!collectLayoutSessions(base).includes(currentSessionId)) return {};

      return {
        layout: splitAt(base, currentSessionId, newSessionId, direction, position),
        activeSessionId: newSessionId,
      };
    }),

  clearSessions: () => set({ tabs: [], activeSessionId: null, layout: null }),
}));
