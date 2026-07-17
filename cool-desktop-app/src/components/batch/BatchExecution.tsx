import React, { useState } from 'react';
import { Icon } from '../common/Icon';
import { Button } from '../common/Button';
import { useSessionStore } from '../../stores/sessionStore';
import { terminalWrite } from '../../utils/ssh';

export const BatchExecution: React.FC = () => {
  const tabs = useSessionStore((state) => state.tabs);
  const sessions = tabs.map((tab) => tab.info);
  const [command, setCommand] = useState('');
  const [selectedSessions, setSelectedSessions] = useState<Set<string>>(new Set());
  const [executing, setExecuting] = useState(false);
  const [results, setResults] = useState<Map<string, string>>(new Map());

  const toggleSession = (sessionId: string) => {
    const newSelected = new Set(selectedSessions);
    if (newSelected.has(sessionId)) {
      newSelected.delete(sessionId);
    } else {
      newSelected.add(sessionId);
    }
    setSelectedSessions(newSelected);
  };

  const executeCommand = async () => {
    if (!command.trim() || selectedSessions.size === 0) return;

    setExecuting(true);
    setResults(new Map());

    const encoder = new TextEncoder();
    const commandBytes = encoder.encode(command + '\n');

    for (const sessionId of selectedSessions) {
      try {
        await terminalWrite(sessionId, Array.from(commandBytes));
        setResults((prev) => new Map(prev).set(sessionId, 'Sent'));
      } catch (err) {
        setResults((prev) => new Map(prev).set(sessionId, `Error: ${err}`));
      }
    }

    setExecuting(false);
  };

  return (
    <div
      style={{
        height: '100%',
        backgroundColor: 'var(--bg-secondary)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          padding: '12px',
          borderBottom: '1px solid var(--border-color)',
        }}
      >
        <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 600 }}>
          Batch Execution
        </h3>

        <div style={{ marginBottom: '12px' }}>
          <label style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
            Command
          </label>
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="Enter command to execute..."
            style={{
              width: '100%',
              padding: '8px',
              backgroundColor: 'var(--bg-primary)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: '4px',
              fontSize: '12px',
            }}
          />
        </div>

        <Button
          variant="primary"
          onClick={executeCommand}
          disabled={executing || !command.trim() || selectedSessions.size === 0}
          className="w-full text-sm"
        >
          <Icon name="VscPlay" size={14} />
          <span style={{ marginLeft: '4px' }}>
            Execute on {selectedSessions.size} session(s)
          </span>
        </Button>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '12px' }}>
        <h4 style={{ margin: '0 0 8px 0', fontSize: '12px', fontWeight: 600 }}>
          Select Sessions
        </h4>
        {sessions.length === 0 ? (
          <div
            style={{
              padding: '16px',
              textAlign: 'center',
              color: 'var(--text-secondary)',
              fontSize: '12px',
            }}
          >
            No active sessions
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {sessions.map((session) => (
              <div
                key={session.session_id}
                onClick={() => toggleSession(session.session_id)}
                style={{
                  padding: '8px',
                  backgroundColor: selectedSessions.has(session.session_id)
                    ? 'var(--accent-color)'
                    : 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    checked={selectedSessions.has(session.session_id)}
                    onChange={() => {}}
                    style={{ cursor: 'pointer' }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 500 }}>
                      {session.username}@{session.host}
                    </div>
                    {results.has(session.session_id) && (
                      <div style={{ fontSize: '11px', marginTop: '4px', opacity: 0.8 }}>
                        {results.get(session.session_id)}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default BatchExecution;
