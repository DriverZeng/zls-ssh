import React, { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { listen } from '@tauri-apps/api/event';
import { terminalReady } from '../../utils/ssh';
import '@xterm/xterm/css/xterm.css';

interface TerminalComponentProps {
  sessionId: string;
  isActive: boolean;
  onData?: (data: string) => void;
  onResize?: (cols: number, rows: number) => void;
}

export const TerminalComponent: React.FC<TerminalComponentProps> = ({
  sessionId,
  isActive,
  onData,
  onResize,
}) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  // Hold the latest callbacks in refs so the terminal is created only once.
  // (Passing them as effect deps recreated the terminal on every parent
  // re-render, wiping the screen and looking like a disconnect.)
  const onDataRef = useRef(onData);
  const onResizeRef = useRef(onResize);
  const isActiveRef = useRef(isActive);
  onDataRef.current = onData;
  onResizeRef.current = onResize;
  isActiveRef.current = isActive;

  useEffect(() => {
    if (!terminalRef.current || xtermRef.current) return;

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: '#1e1e1e',
        foreground: '#cccccc',
        cursor: '#cccccc',
        cursorAccent: '#1e1e1e',
        selectionBackground: '#264f78',
        selectionForeground: '#cccccc',
      },
      scrollback: 10000,
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();

    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);

    term.open(terminalRef.current);
    fitAddon.fit();

    xtermRef.current = term;
    fitAddonRef.current = fitAddon;

    // Auto focus the terminal
    term.focus();

    term.onData((data) => {
      onDataRef.current?.(data);
    });

    term.onResize(({ cols, rows }) => {
      onResizeRef.current?.(cols, rows);
    });

    const handleResize = () => {
      // Skip when hidden/detached (0×0) — fitting then would corrupt cols/rows.
      const el = terminalRef.current;
      if (!el || el.offsetWidth === 0 || el.offsetHeight === 0) return;
      fitAddon.fit();
      // Only propagate resize to SSH backend for the active (visible) terminal.
      // Hidden terminals fit for local rendering correctness but shouldn't send
      // resize commands to the remote PTY.
      if (isActiveRef.current) {
        onResizeRef.current?.(term.cols, term.rows);
      }
    };

    window.addEventListener('resize', handleResize);

    // Ctrl + wheel adjusts the font size (like Xshell / VS Code terminal).
    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const current = term.options.fontSize ?? 14;
      const next = e.deltaY < 0 ? current + 1 : current - 1;
      const clamped = Math.max(6, Math.min(40, next));
      if (clamped !== current) {
        term.options.fontSize = clamped;
        fitAddon.fit();
        onResizeRef.current?.(term.cols, term.rows);
      }
    };

    const el = terminalRef.current;
    el.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      window.removeEventListener('resize', handleResize);
      el.removeEventListener('wheel', handleWheel);
      term.dispose();
      xtermRef.current = null;
    };
  }, []);

  // Setup SSH output listener separately
  useEffect(() => {
    if (!xtermRef.current) return;

    const eventName = `ssh-output-${sessionId}`;
    console.log('Setting up listener for event:', eventName);

    const unlisten = listen<number[]>(eventName, (event) => {
      if (xtermRef.current && event.payload) {
        // Convert number array to Uint8Array
        const data = new Uint8Array(event.payload);
        const text = new TextDecoder().decode(data);
        console.log('Received SSH output:', text.substring(0, 100));
        xtermRef.current.write(data);
      }
    });

    // Only tell the backend to flush buffered output once the listener is
    // actually registered — otherwise the initial shell prompt (emitted right
    // after the shell opens) races ahead of this listener and is lost.
    unlisten.then(() => {
      terminalReady(sessionId).catch((err) =>
        console.error('Failed to signal terminal ready:', err)
      );
    });

    return () => {
      unlisten.then(fn => fn());
    };
  }, [sessionId]);

  // Focus terminal when it becomes active and trigger fit to fix Windows display issues
  useEffect(() => {
    if (isActive && xtermRef.current && fitAddonRef.current && terminalRef.current) {
      setTimeout(() => {
        const term = xtermRef.current;
        const fitAddon = fitAddonRef.current;
        const element = terminalRef.current;
        if (term && fitAddon && element) {
          // Skip fit when container has no dimensions (0×0) to prevent cols/rows corruption
          if (element.offsetWidth === 0 || element.offsetHeight === 0) {
            return;
          }
          // Force fit to recalculate dimensions - fixes display corruption on Windows
          fitAddon.fit();
          term.focus();
        }
      }, 50);
    }
  }, [isActive]);

  // Auto focus and refit when terminal becomes visible
  useEffect(() => {
    if (!terminalRef.current || !xtermRef.current || !fitAddonRef.current) return;

    const element = terminalRef.current;
    const term = xtermRef.current;
    const fitAddon = fitAddonRef.current;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            // Terminal is visible - refit to fix display corruption on Windows.
            // Focus only when this terminal is the active tab.
            setTimeout(() => {
              // Skip refit when the container has no dimensions
              if (element.offsetWidth === 0 || element.offsetHeight === 0) return;
              fitAddon.fit();
              if (isActiveRef.current) {
                term.focus();
              }
            }, 50);
          }
        });
      },
      { threshold: 0.1 }
    );

    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, [isActive]);

  return (
    <div
      ref={terminalRef}
      onClick={() => {
        if (xtermRef.current) {
          xtermRef.current.focus();
        }
      }}
      style={{
        width: '100%',
        height: '100%',
        padding: '8px',
        cursor: 'text',
      }}
    />
  );
};

export default TerminalComponent;
