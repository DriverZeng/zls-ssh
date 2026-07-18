import React, { useLayoutEffect, useRef, useState } from 'react';
import type { LayoutNode } from '../../stores/sessionStore';
import { useSessionStore } from '../../stores/sessionStore';

// Where a dragged tab would land relative to the pane under the cursor.
type DropZone = 'left' | 'right' | 'top' | 'bottom' | null;

interface SplitLayoutProps {
  node: LayoutNode;
  activeSessionId: string | null;
  // Reports the DOM element that a session's terminal should be portaled into.
  registerSlot: (sessionId: string, el: HTMLDivElement | null) => void;
  // Only show the active-pane outline when there is more than one pane; a lone
  // full-screen terminal doesn't need a highlight border around it.
  showOutline: boolean;
}

// Decide which edge zone the cursor is in (25% margin on each side).
const zoneFromEvent = (e: React.DragEvent, el: HTMLElement): DropZone => {
  const rect = el.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width;
  const y = (e.clientY - rect.top) / rect.height;
  const edge = 0.25;
  const distLeft = x;
  const distRight = 1 - x;
  const distTop = y;
  const distBottom = 1 - y;
  const min = Math.min(distLeft, distRight, distTop, distBottom);
  // Center region: default to a right-split so dropping anywhere still works
  // (Xshell-style), while the edges still pick a specific direction.
  if (min > edge) return 'right';
  if (min === distLeft) return 'left';
  if (min === distRight) return 'right';
  if (min === distTop) return 'top';
  return 'bottom';
};

const Leaf: React.FC<{
  sessionId: string;
  isActive: boolean;
  showOutline: boolean;
  registerSlot: SplitLayoutProps['registerSlot'];
}> = ({ sessionId, isActive, showOutline, registerSlot }) => {
  const slotRef = useRef<HTMLDivElement>(null);
  const [zone, setZone] = useState<DropZone>(null);
  const splitWithSession = useSessionStore((s) => s.splitWithSession);
  const focusSession = useSessionStore((s) => s.focusSession);
  const draggingSessionId = useSessionStore((s) => s.draggingSessionId);
  const setDraggingSession = useSessionStore((s) => s.setDraggingSession);

  // Register the slot before paint (useLayoutEffect) so TerminalHost's
  // matching layout effect can move the terminal DOM in during the same
  // pre-paint pass — otherwise the empty slot flashes the theme background for
  // one frame before the terminal appears.
  useLayoutEffect(() => {
    registerSlot(sessionId, slotRef.current);
    return () => registerSlot(sessionId, null);
  }, [sessionId, registerSlot]);

  const overlayStyle: React.CSSProperties | null = zone
    ? {
        position: 'absolute',
        background: 'rgba(80, 160, 255, 0.35)',
        border: '2px solid rgba(120, 190, 255, 0.9)',
        pointerEvents: 'none',
        zIndex: 5,
        ...(zone === 'left' && { left: 0, top: 0, width: '50%', height: '100%' }),
        ...(zone === 'right' && { right: 0, top: 0, width: '50%', height: '100%' }),
        ...(zone === 'top' && { left: 0, top: 0, width: '100%', height: '50%' }),
        ...(zone === 'bottom' && { left: 0, bottom: 0, width: '100%', height: '50%' }),
      }
    : null;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        // Match xterm's own background so any transient gap (first paint, resize)
        // shows the terminal colour rather than the animated HUD backdrop behind it.
        background: '#1e1e1e',
        outline: showOutline && isActive ? '1px solid var(--accent-color, #4a9eff)' : 'none',
        outlineOffset: '-1px',
      }}
      onMouseDown={() => focusSession(sessionId)}
      onDragOver={(e) => {
        // A tab drag is in progress if the store has a dragging session that
        // isn't this pane. (dataTransfer types are unreadable during dragover
        // in WKWebView, so we rely on the store instead.)
        if (!draggingSessionId || draggingSessionId === sessionId) return;
        e.preventDefault();
        setZone(zoneFromEvent(e, e.currentTarget));
      }}
      onDragLeave={() => setZone(null)}
      onDrop={(e) => {
        const dragged = draggingSessionId;
        const z = zoneFromEvent(e, e.currentTarget);
        setZone(null);
        setDraggingSession(null);
        if (!dragged || !z || dragged === sessionId) return;
        e.preventDefault();
        const direction = z === 'left' || z === 'right' ? 'row' : 'column';
        const position = z === 'left' || z === 'top' ? 'before' : 'after';
        splitWithSession(sessionId, dragged, direction, position);
      }}
    >
      {/* Portal target: the persistent terminal DOM is injected here. */}
      <div ref={slotRef} style={{ width: '100%', height: '100%' }} />
      {overlayStyle && <div style={overlayStyle} />}
    </div>
  );
};

const Split: React.FC<{
  node: Extract<LayoutNode, { type: 'split' }>;
  activeSessionId: string | null;
  registerSlot: SplitLayoutProps['registerSlot'];
}> = ({ node, activeSessionId, registerSlot }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const resizePane = useSessionStore((s) => s.resizePane);
  const isRow = node.direction === 'row';

  const startDrag = (index: number) => (e: React.MouseEvent) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const total = isRow ? rect.width : rect.height;

    const onMove = (ev: MouseEvent) => {
      const pos = isRow ? ev.clientX - rect.left : ev.clientY - rect.top;
      // Offset of the divider from the container start, as a fraction.
      const before = node.sizes.slice(0, index).reduce((a, b) => a + b, 0);
      const target = pos / total;
      resizePane(node.id, index, target - (before + node.sizes[index]));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      ref={containerRef}
      style={{ display: 'flex', flexDirection: isRow ? 'row' : 'column', width: '100%', height: '100%' }}
    >
      {node.children.map((child, i) => (
        <React.Fragment key={child.id}>
          <div style={{ flexBasis: `${node.sizes[i] * 100}%`, flexGrow: 0, flexShrink: 0, overflow: 'hidden' }}>
            <SplitNode node={child} activeSessionId={activeSessionId} registerSlot={registerSlot} showOutline />
          </div>
          {i < node.children.length - 1 && (
            <div
              onMouseDown={startDrag(i)}
              style={{
                flex: '0 0 auto',
                width: isRow ? '6px' : '100%',
                height: isRow ? '100%' : '6px',
                cursor: isRow ? 'col-resize' : 'row-resize',
                background: 'var(--border-color, #333)',
              }}
            />
          )}
        </React.Fragment>
      ))}
    </div>
  );
};

const SplitNode: React.FC<SplitLayoutProps> = ({ node, activeSessionId, registerSlot, showOutline }) => {
  if (node.type === 'leaf') {
    return <Leaf sessionId={node.sessionId} isActive={node.sessionId === activeSessionId} showOutline={showOutline} registerSlot={registerSlot} />;
  }
  return <Split node={node} activeSessionId={activeSessionId} registerSlot={registerSlot} />;
};

// A lone top-level leaf is full-screen and needs no outline; nodes inside a
// split always pass showOutline through Split.
export const SplitLayout: React.FC<Omit<SplitLayoutProps, 'showOutline'>> = (props) => (
  <SplitNode {...props} showOutline={false} />
);

export default SplitLayout;
