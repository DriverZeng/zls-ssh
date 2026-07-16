import React, { useState } from 'react';
import { TerminalComponent } from './TerminalComponent';
import { terminalWrite, terminalResize, sshDisconnect } from '../../utils/ssh';
import { useSessionStore } from '../../stores/sessionStore';

interface TerminalPanelProps {
  sessionId: string;
}

export const TerminalPanel: React.FC<TerminalPanelProps> = ({ sessionId }) => {
  const [error, setError] = useState<string | null>(null);
  const { removeSession } = useSessionStore();

  const handleData = async (data: string) => {
    try {
      const encoder = new TextEncoder();
      const bytes = encoder.encode(data);
      await terminalWrite(sessionId, Array.from(bytes));
    } catch (err) {
      setError(`Failed to write to terminal: ${err}`);
    }
  };

  const handleResize = async (cols: number, rows: number) => {
    try {
      await terminalResize(sessionId, cols, rows);
    } catch (err) {
      console.error('Failed to resize terminal:', err);
    }
  };

  const handleClose = async () => {
    try {
      await sshDisconnect(sessionId);
      removeSession(sessionId);
    } catch (err) {
      setError(`Failed to close session: ${err}`);
    }
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg-secondary)',
      }}
    >
      <div
        style={{
          height: '32px',
          backgroundColor: 'var(--bg-tertiary)',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 12px',
        }}
      >
        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
          Session: {sessionId.substring(0, 8)}...
        </span>
        <button
          onClick={handleClose}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            fontSize: '16px',
          }}
        >
          ✕
        </button>
      </div>

      {error && (
        <div
          style={{
            padding: '8px',
            backgroundColor: '#ff4444',
            color: 'white',
            fontSize: '12px',
          }}
        >
          {error}
        </div>
      )}

      <div style={{ flex: 1, overflow: 'hidden' }}>
        <TerminalComponent
          sessionId={sessionId}
          onData={handleData}
          onResize={handleResize}
        />
      </div>
    </div>
  );
};

export default TerminalPanel;
