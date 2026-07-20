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

  // History suggestion state
  const historyRef = useRef<string[]>([]);
  // Stable refs so the SSH output listener can call these
  const clearGhostRef = useRef<() => void>(() => {});
  const showGhostRef = useRef<() => void>(() => {});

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

    // History-based ghost-text suggestion (zsh-autosuggestions style).
    // We read current line content directly from xterm's buffer so Tab
    // completion, arrow-key edits, etc. are all reflected correctly.

    const clearGhost = () => {
      // Save cursor, jump to end of line, erase to EOL, restore cursor
      term.write('\x1b7\x1b[999C\x1b[K\x1b8');
    };

    // Read what the user has typed on the current line from xterm's own buffer.
    // This stays in sync even after Tab completion or in-line editing.
    const getCurrentLine = (): string => {
      const buf = term.buffer.active;
      const row = buf.cursorY + buf.viewportY;
      const line = buf.getLine(row);
      if (!line) return '';
      // Get all cells up to the cursor column
      let text = '';
      for (let i = 0; i < buf.cursorX; i++) {
        const cell = line.getCell(i);
        if (cell) text += cell.getChars();
      }
      // Strip leading prompt characters: everything up to and including the
      // last occurrence of "# " or "$ " (common shell prompt endings)
      const hashIdx = text.lastIndexOf('# ');
      const dollarIdx = text.lastIndexOf('$ ');
      const promptEnd = Math.max(hashIdx, dollarIdx);
      return promptEnd >= 0 ? text.slice(promptEnd + 2) : text;
    };

    const showGhost = () => {
      const typed = getCurrentLine();
      if (!typed) return;
      const match = [...historyRef.current].reverse().find(
        (h) => h.startsWith(typed) && h.length > typed.length
      );
      if (!match) return;
      const ghost = match.slice(typed.length);
      term.write(`\x1b7\x1b[2m${ghost}\x1b[0m\x1b8`);
    };

    // Expose to SSH output listener so ghost is cleared on every server response
    clearGhostRef.current = clearGhost;
    showGhostRef.current = showGhost;

    term.onData((data) => {
      const code = data.charCodeAt(0);

      // Enter - save current line to history, clear ghost
      if (data === '\r') {
        clearGhost();
        const cmd = getCurrentLine().trim();
        if (cmd) {
          const hist = historyRef.current;
          if (hist.length === 0 || hist[hist.length - 1] !== cmd) {
            hist.push(cmd);
            if (hist.length > 500) hist.shift();
          }
        }
        onDataRef.current?.(data);
        return;
      }

      // Arrow Right or End key - accept ghost suggestion
      if (data === '\x1b[C' || data === '\x1b[F') {
        const typed = getCurrentLine();
        const match = [...historyRef.current].reverse().find(
          (h) => h.startsWith(typed) && h.length > typed.length
        );
        if (match) {
          const completion = match.slice(typed.length);
          clearGhost();
          term.write(completion);
          onDataRef.current?.(completion);
          return;
        }
        onDataRef.current?.(data);
        return;
      }

      // Ctrl+C or Ctrl+U - clear ghost
      if (data === '\x03' || data === '\x15') {
        clearGhost();
        onDataRef.current?.(data);
        return;
      }

      // Any escape sequence or control char - clear ghost, pass through
      if (code === 0x1b || code < 0x20) {
        clearGhost();
        onDataRef.current?.(data);
        return;
      }

      // Printable character - send first, then refresh ghost after render
      clearGhost();
      onDataRef.current?.(data);
      setTimeout(showGhost, 20);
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
        const data = new Uint8Array(event.payload);
        const text = new TextDecoder().decode(data);
        console.log('Received SSH output:', text.substring(0, 100));
        // Clear ghost before writing server output (Tab completion etc.),
        // then redraw ghost after xterm has rendered the new content.
        clearGhostRef.current();
        xtermRef.current.write(data, () => {
          showGhostRef.current();
        });
      }
    });

    // Only tell the backend to flush buffered output once the listener is
    // actually registered — otherwise the initial shell prompt (emitted right
    // after the shell opens) races ahead of this listener and is lost.
    unlisten.then(async () => {
      // Signal ready to flush buffered output
      await terminalReady(sessionId).catch((err) =>
        console.error('Failed to mark terminal ready:', err)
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
