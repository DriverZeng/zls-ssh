import React, { useState } from 'react';
import { Icon } from '../common/Icon';
import { Button } from '../common/Button';
import { useSessionStore } from '../../stores/sessionStore';
import { sshConnect, type SshConfig } from '../../utils/ssh';

export const SessionManager: React.FC = () => {
  const { sessions, addSession, setActiveSession } = useSessionStore();
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    host: '',
    port: 22,
    username: '',
    password: '',
  });
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);

    const config: SshConfig = {
      host: formData.host,
      port: formData.port,
      username: formData.username,
      auth: {
        type: 'Password',
        password: formData.password,
      },
    };

    try {
      const sessionId = await sshConnect(config);
      addSession({
        session_id: sessionId,
        host: formData.host,
        port: formData.port,
        username: formData.username,
        connected: true,
      });
      setActiveSession(sessionId);
      setShowForm(false);
      setFormData({ host: '', port: 22, username: '', password: '' });
    } catch (err) {
      setError(`Connection failed: ${err}`);
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div
      style={{
        width: '100%',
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
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>
          Sessions
        </h3>
        <Button
          variant="primary"
          onClick={() => setShowForm(!showForm)}
          className="text-sm"
        >
          <Icon name="VscAdd" size={14} />
        </Button>
      </div>

      {showForm && (
        <div
          style={{
            padding: '12px',
            borderBottom: '1px solid var(--border-color)',
            backgroundColor: 'var(--bg-tertiary)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <input
              type="text"
              placeholder="Host"
              value={formData.host}
              onChange={(e) => setFormData({ ...formData, host: e.target.value })}
              style={{
                padding: '6px 8px',
                backgroundColor: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: '4px',
                fontSize: '12px',
              }}
            />
            <input
              type="number"
              placeholder="Port"
              value={formData.port}
              onChange={(e) =>
                setFormData({ ...formData, port: parseInt(e.target.value) || 22 })
              }
              style={{
                padding: '6px 8px',
                backgroundColor: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: '4px',
                fontSize: '12px',
              }}
            />
            <input
              type="text"
              placeholder="Username"
              value={formData.username}
              onChange={(e) =>
                setFormData({ ...formData, username: e.target.value })
              }
              style={{
                padding: '6px 8px',
                backgroundColor: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: '4px',
                fontSize: '12px',
              }}
            />
            <input
              type="password"
              placeholder="Password"
              value={formData.password}
              onChange={(e) =>
                setFormData({ ...formData, password: e.target.value })
              }
              style={{
                padding: '6px 8px',
                backgroundColor: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: '4px',
                fontSize: '12px',
              }}
            />
            {error && (
              <div
                style={{
                  padding: '6px 8px',
                  backgroundColor: '#ff4444',
                  color: 'white',
                  borderRadius: '4px',
                  fontSize: '11px',
                }}
              >
                {error}
              </div>
            )}
            <Button
              variant="primary"
              onClick={handleConnect}
              disabled={connecting || !formData.host || !formData.username}
              className="text-sm"
            >
              {connecting ? 'Connecting...' : 'Connect'}
            </Button>
          </div>
        </div>
      )}

      <div style={{ flex: 1, overflow: 'auto', padding: '8px' }}>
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {sessions.map((session) => (
              <div
                key={session.session_id}
                onClick={() => setActiveSession(session.session_id)}
                style={{
                  padding: '8px',
                  backgroundColor: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '12px',
                }}
              >
                <div style={{ fontWeight: 500 }}>
                  {session.username}@{session.host}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '11px' }}>
                  Port: {session.port} | {session.connected ? '🟢' : '🔴'}{' '}
                  {session.connected ? 'Connected' : 'Disconnected'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SessionManager;
