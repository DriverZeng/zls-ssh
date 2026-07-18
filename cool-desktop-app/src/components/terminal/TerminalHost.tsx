import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TerminalPanel } from './TerminalPanel';
import { SplitLayout } from './SplitLayout';
import { useSessionStore, collectLayoutSessions } from '../../stores/sessionStore';

// Owns every session's terminal as a persistent instance and keeps it in a
// stable DOM container that is *moved* (via appendChild) into its current
// layout slot. Moving a node does not make React unmount the portal, so the
// xterm instance, SSH listener, scrollback, and screen contents all survive
// dragging/splitting/tab-switching. (An earlier version portaled directly into
// slot elements; because the portal container changed, React unmounted and
// recreated the terminal on every layout change, losing the initial prompt and
// thrashing on multi-tab layouts.)
export const TerminalHost: React.FC<{ hidden: boolean }> = ({ hidden }) => {
  const tabs = useSessionStore((s) => s.tabs);
  const activeSessionId = useSessionStore((s) => s.activeSessionId);
  const layout = useSessionStore((s) => s.layout);

  // Stable per-session container: created once, never destroyed while the tab
  // exists. The terminal is portaled into this element permanently.
  const containersRef = useRef<Map<string, HTMLDivElement>>(new Map());
  // Live map of sessionId -> visible slot element in the current layout.
  const slotsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const [, setVersion] = useState(0);
  const holderRef = useRef<HTMLDivElement>(null);

  const registerSlot = useCallback((sessionId: string, el: HTMLDivElement | null) => {
    if (el) slotsRef.current.set(sessionId, el);
    else slotsRef.current.delete(sessionId);
    setVersion((v) => v + 1);
  }, []);

  // Lazily create (and cache) the stable container for a session.
  const getContainer = useCallback((sessionId: string): HTMLDivElement => {
    let el = containersRef.current.get(sessionId);
    if (!el) {
      el = document.createElement('div');
      el.style.width = '100%';
      el.style.height = '100%';
      containersRef.current.set(sessionId, el);
    }
    return el;
  }, []);

  const layoutSessions = collectLayoutSessions(layout);

  // Force one re-render after mount so holder/slot refs exist as move targets.
  useEffect(() => {
    setVersion((v) => v + 1);
  }, []);

  // Move each session's stable container into its slot (if placed in the
  // layout) or the hidden holder (background tab). appendChild relocates the
  // node without React unmounting the portal inside it.
  //
  // useLayoutEffect (not useEffect) so the terminal DOM lands in the new slot
  // *before* the browser paints. With a plain useEffect the freshly-mounted
  // (empty) slot paints one frame first — showing the theme background — and
  // only then gets the terminal appended, producing a visible flash on every
  // tab switch.
  useLayoutEffect(() => {
    tabs.forEach((tab) => {
      const container = getContainer(tab.sessionId);
      const slot = slotsRef.current.get(tab.sessionId);
      const target = slot ?? holderRef.current;
      if (target && container.parentElement !== target) {
        target.appendChild(container);
      }
    });

    // Drop containers for sessions whose tab is gone.
    for (const [sessionId, el] of containersRef.current) {
      if (!tabs.some((t) => t.sessionId === sessionId)) {
        el.remove();
        containersRef.current.delete(sessionId);
      }
    }
  });

  // Nudge terminals to refit after the layout (and thus slot sizes) changes.
  // Use rAF instead of a 60ms timeout: a background terminal sits at 0×0 in the
  // holder, so its xterm canvas keeps its old size. Refitting on the next frame
  // (rather than 60ms later) fills the newly-revealed slot as soon as possible,
  // shrinking the window where the panel background shows through.
  useLayoutEffect(() => {
    const raf = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    return () => cancelAnimationFrame(raf);
  }, [layout, hidden]);

  return (
    <div style={{ width: '100%', height: '100%', display: hidden ? 'none' : 'block' }}>
      {/* Layout defines the visible slots. */}
      {layout && (
        <SplitLayout node={layout} activeSessionId={activeSessionId} registerSlot={registerSlot} />
      )}

      {/* Hidden holder keeps background terminals mounted (SSH alive). */}
      <div ref={holderRef} style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }} />

      {/* One persistent terminal per tab, portaled into its stable container.
          The container never changes, so these never unmount. */}
      {tabs.map((tab) => {
        const inLayout = layoutSessions.includes(tab.sessionId);
        return createPortal(
          <TerminalPanel sessionId={tab.sessionId} isActive={inLayout && !hidden} />,
          getContainer(tab.sessionId),
          tab.sessionId
        );
      })}
    </div>
  );
};

export default TerminalHost;
