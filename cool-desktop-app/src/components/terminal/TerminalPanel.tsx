import React, { useState } from 'react';
import { TerminalComponent } from './TerminalComponent';
import { terminalWrite, terminalResize } from '../../utils/ssh';

interface TerminalPanelProps {
  sessionId: string;
  isActive: boolean;
}

export const TerminalPanel: React.FC<TerminalPanelProps> = ({ sessionId, isActive }) => {
  const [error, setError] = useState<string | null>(null);

  const handleData = async (data: string) => {
    try {
      console.log('Terminal input:', data, 'bytes:', data.length);
      const encoder = new TextEncoder();
      const bytes = encoder.encode(data);
      await terminalWrite(sessionId, Array.from(bytes));
      console.log('Sent to backend:', Array.from(bytes));
    } catch (err) {
      console.error('Failed to write to terminal:', err);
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

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        // Match xterm's own background (see TerminalComponent theme). Using the
        // theme's --bg-secondary here made a slab of theme colour flash on every
        // tab switch: while the xterm canvas re-renders in the newly-revealed
        // slot, this opaque layer is what shows through for a frame.
        backgroundColor: '#1e1e1e',
      }}
    >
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
          isActive={isActive}
          onData={handleData}
          onResize={handleResize}
        />
      </div>
    </div>
  );
};

export default TerminalPanel;
