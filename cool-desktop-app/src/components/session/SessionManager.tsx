import React, { useState, useEffect } from 'react';
import { Icon } from '../common/Icon';
import { Button } from '../common/Button';
import { useSessionStore } from '../../stores/sessionStore';
import { sshConnect, type SshConfig } from '../../utils/ssh';

interface SavedConfig {
  name: string;
  host: string;
  port: number;
  username: string;
  authType: 'password' | 'publickey';
  privateKeyPath?: string;
}

export const SessionManager: React.FC = () => {
  const { sessions, addSession, setActiveSession } = useSessionStore();
  const [showForm, setShowForm] = useState(false);
  const [authType, setAuthType] = useState<'password' | 'publickey'>('password');
  const [formData, setFormData] = useState({
    name: '',
    host: '',
    port: 22,
    username: '',
    password: '',
    privateKeyPath: '',
    passphrase: '',
  });
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedConfigs, setSavedConfigs] = useState<SavedConfig[]>([]);

  // Load saved configs from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('ssh_configs');
    if (saved) {
      try {
        setSavedConfigs(JSON.parse(saved));
      } catch (e) {
        console.error('Failed to load saved configs:', e);
      }
    }
  }, []);

  const saveConfig = () => {
    const config: SavedConfig = {
      name: formData.name || `${formData.username}@${formData.host}`,
      host: formData.host,
      port: formData.port,
      username: formData.username,
      authType,
      privateKeyPath: formData.privateKeyPath,
    };

    const newConfigs = [...savedConfigs, config];
    setSavedConfigs(newConfigs);
    localStorage.setItem('ssh_configs', JSON.stringify(newConfigs));
  };

  const loadConfig = (config: SavedConfig) => {
    setFormData({
      name: config.name,
      host: config.host,
      port: config.port,
      username: config.username,
      password: '',
      privateKeyPath: config.privateKeyPath || '',
      passphrase: '',
    });
    setAuthType(config.authType);
    setShowForm(true);
  };

  const deleteConfig = (index: number) => {
    const newConfigs = savedConfigs.filter((_, i) => i !== index);
    setSavedConfigs(newConfigs);
    localStorage.setItem('ssh_configs', JSON.stringify(newConfigs));
  };

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);

    const config: SshConfig = {
      host: formData.host,
      port: formData.port,
      username: formData.username,
      auth:
        authType === 'password'
          ? {
              type: 'Password',
              password: formData.password,
            }
          : {
              type: 'PublicKey',
              private_key_path: formData.privateKeyPath,
              passphrase: formData.passphrase || undefined,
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
    } catch (err) {
      setError(`Connection failed: ${err}`);
    } finally {
      setConnecting(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    padding: '8px 12px',
    background: 'rgba(88, 166, 255, 0.05)',
    border: '1px solid rgba(88, 166, 255, 0.2)',
    color: 'var(--text-primary)',
    borderRadius: '6px',
    fontSize: '13px',
    outline: 'none',
    transition: 'all 0.2s',
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: 'linear-gradient(180deg, rgba(88, 166, 255, 0.02) 0%, rgba(168, 85, 247, 0.02) 100%)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '16px',
          background: 'rgba(88, 166, 255, 0.05)',
          backdropFilter: 'blur(10px)',
          borderBottom: '1px solid rgba(88, 166, 255, 0.15)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <h3 style={{
          margin: 0,
          fontSize: '15px',
          fontWeight: 700,
          background: 'linear-gradient(135deg, #58a6ff 0%, #a855f7 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
        }}>
          SSH Sessions
        </h3>
        <Button
          variant="primary"
          onClick={() => setShowForm(!showForm)}
        >
          <Icon name="VscAdd" size={16} />
        </Button>
      </div>

      {/* Connection Form */}
      {showForm && (
        <div
          style={{
            padding: '16px',
            background: 'rgba(88, 166, 255, 0.03)',
            borderBottom: '1px solid rgba(88, 166, 255, 0.15)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <input
              type="text"
              placeholder="Connection Name (optional)"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              style={inputStyle}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = '#58a6ff';
                e.currentTarget.style.boxShadow = '0 0 0 2px rgba(88, 166, 255, 0.1)';
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = 'rgba(88, 166, 255, 0.2)';
                e.currentTarget.style.boxShadow = 'none';
              }}
            />

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
              <input
                type="text"
                placeholder="Host *"
                value={formData.host}
                onChange={(e) => setFormData({ ...formData, host: e.target.value })}
                style={inputStyle}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = '#58a6ff';
                  e.currentTarget.style.boxShadow = '0 0 0 2px rgba(88, 166, 255, 0.1)';
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(88, 166, 255, 0.2)';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              />
              <input
                type="number"
                placeholder="Port"
                value={formData.port}
                onChange={(e) =>
                  setFormData({ ...formData, port: parseInt(e.target.value) || 22 })
                }
                style={inputStyle}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = '#58a6ff';
                  e.currentTarget.style.boxShadow = '0 0 0 2px rgba(88, 166, 255, 0.1)';
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(88, 166, 255, 0.2)';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              />
            </div>

            <input
              type="text"
              placeholder="Username *"
              value={formData.username}
              onChange={(e) =>
                setFormData({ ...formData, username: e.target.value })
              }
              style={inputStyle}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = '#58a6ff';
                e.currentTarget.style.boxShadow = '0 0 0 2px rgba(88, 166, 255, 0.1)';
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = 'rgba(88, 166, 255, 0.2)';
                e.currentTarget.style.boxShadow = 'none';
              }}
            />

            {/* Auth Type Selector */}
            <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
              <button
                onClick={() => setAuthType('password')}
                style={{
                  flex: 1,
                  padding: '8px',
                  background: authType === 'password'
                    ? 'linear-gradient(135deg, rgba(88, 166, 255, 0.3), rgba(168, 85, 247, 0.3))'
                    : 'rgba(88, 166, 255, 0.05)',
                  border: `1px solid ${authType === 'password' ? '#58a6ff' : 'rgba(88, 166, 255, 0.2)'}`,
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                  cursor: 'pointer',
                  fontWeight: authType === 'password' ? 600 : 400,
                  transition: 'all 0.2s',
                }}
              >
                🔑 Password
              </button>
              <button
                onClick={() => setAuthType('publickey')}
                style={{
                  flex: 1,
                  padding: '8px',
                  background: authType === 'publickey'
                    ? 'linear-gradient(135deg, rgba(88, 166, 255, 0.3), rgba(168, 85, 247, 0.3))'
                    : 'rgba(88, 166, 255, 0.05)',
                  border: `1px solid ${authType === 'publickey' ? '#58a6ff' : 'rgba(88, 166, 255, 0.2)'}`,
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                  cursor: 'pointer',
                  fontWeight: authType === 'publickey' ? 600 : 400,
                  transition: 'all 0.2s',
                }}
              >
                🔐 Public Key
              </button>
            </div>

            {/* Auth Fields */}
            {authType === 'password' ? (
              <input
                type="password"
                placeholder="Password *"
                value={formData.password}
                onChange={(e) =>
                  setFormData({ ...formData, password: e.target.value })
                }
                style={inputStyle}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = '#58a6ff';
                  e.currentTarget.style.boxShadow = '0 0 0 2px rgba(88, 166, 255, 0.1)';
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = 'rgba(88, 166, 255, 0.2)';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              />
            ) : (
              <>
                <input
                  type="text"
                  placeholder="Private Key Path (e.g., ~/.ssh/id_rsa) *"
                  value={formData.privateKeyPath}
                  onChange={(e) =>
                    setFormData({ ...formData, privateKeyPath: e.target.value })
                  }
                  style={inputStyle}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#58a6ff';
                    e.currentTarget.style.boxShadow = '0 0 0 2px rgba(88, 166, 255, 0.1)';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = 'rgba(88, 166, 255, 0.2)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                />
                <input
                  type="password"
                  placeholder="Passphrase (if encrypted)"
                  value={formData.passphrase}
                  onChange={(e) =>
                    setFormData({ ...formData, passphrase: e.target.value })
                  }
                  style={inputStyle}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#58a6ff';
                    e.currentTarget.style.boxShadow = '0 0 0 2px rgba(88, 166, 255, 0.1)';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = 'rgba(88, 166, 255, 0.2)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                />
              </>
            )}

            {error && (
              <div
                style={{
                  padding: '10px 12px',
                  background: 'rgba(255, 68, 68, 0.1)',
                  border: '1px solid rgba(255, 68, 68, 0.3)',
                  color: '#ff6b6b',
                  borderRadius: '6px',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <Icon name="VscError" size={14} />
                {error}
              </div>
            )}

            <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
              <div style={{ flex: 1 }}>
                <Button
                  variant="primary"
                  onClick={handleConnect}
                  disabled={
                    connecting ||
                    !formData.host ||
                    !formData.username ||
                    (authType === 'password' ? !formData.password : !formData.privateKeyPath)
                  }
                >
                  {connecting ? (
                    <>
                      <Icon name="VscLoading" size={14} className="animate-spin" />
                      Connecting...
                    </>
                  ) : (
                    <>
                      <Icon name="VscDebugStart" size={14} />
                      Connect
                    </>
                  )}
                </Button>
              </div>
              <Button
                variant="secondary"
                onClick={saveConfig}
                disabled={!formData.host || !formData.username}
              >
                <Icon name="VscSave" size={14} />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Saved Configs */}
      {savedConfigs.length > 0 && (
        <div style={{ padding: '12px', borderBottom: '1px solid rgba(88, 166, 255, 0.1)' }}>
          <div style={{
            fontSize: '11px',
            fontWeight: 600,
            color: 'var(--text-secondary)',
            marginBottom: '8px',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
          }}>
            Saved Connections
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {savedConfigs.map((config, index) => (
              <div
                key={index}
                style={{
                  padding: '10px 12px',
                  background: 'rgba(88, 166, 255, 0.05)',
                  border: '1px solid rgba(88, 166, 255, 0.15)',
                  borderRadius: '6px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  transition: 'all 0.2s',
                  cursor: 'pointer',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(88, 166, 255, 0.1)';
                  e.currentTarget.style.borderColor = '#58a6ff';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'rgba(88, 166, 255, 0.05)';
                  e.currentTarget.style.borderColor = 'rgba(88, 166, 255, 0.15)';
                }}
              >
                <div onClick={() => loadConfig(config)} style={{ flex: 1 }}>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {config.name}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    {config.authType === 'password' ? '🔑' : '🔐'} {config.username}@{config.host}:{config.port}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteConfig(index);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#ff6b6b',
                    cursor: 'pointer',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <Icon name="VscTrash" size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Sessions */}
      <div style={{ flex: 1, overflow: 'auto', padding: '12px' }}>
        <div style={{
          fontSize: '11px',
          fontWeight: 600,
          color: 'var(--text-secondary)',
          marginBottom: '8px',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}>
          Active Sessions
        </div>
        {sessions.length === 0 ? (
          <div
            style={{
              padding: '20px',
              textAlign: 'center',
              color: 'var(--text-secondary)',
              fontSize: '12px',
            }}
          >
            <div style={{ opacity: 0.3, marginBottom: '8px' }}>
              <Icon name="VscTerminal" size={32} />
            </div>
            <div>No active sessions</div>
            <div style={{ fontSize: '11px', marginTop: '4px' }}>Click + to create a new connection</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {sessions.map((session) => (
              <div
                key={session.session_id}
                onClick={() => setActiveSession(session.session_id)}
                style={{
                  padding: '12px',
                  background: 'linear-gradient(135deg, rgba(88, 166, 255, 0.1), rgba(168, 85, 247, 0.1))',
                  border: '1px solid rgba(88, 166, 255, 0.2)',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  transition: 'all 0.2s',
                  position: 'relative',
                  overflow: 'hidden',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateX(4px)';
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(88, 166, 255, 0.2)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateX(0)';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: '4px' }}>
                  {session.username}@{session.host}
                </div>
                <div style={{
                  color: 'var(--text-secondary)',
                  fontSize: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}>
                  <span>Port {session.port}</span>
                  <span style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    color: session.connected ? '#00ff9f' : '#ff6b6b',
                  }}>
                    <span style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      background: session.connected ? '#00ff9f' : '#ff6b6b',
                      boxShadow: session.connected
                        ? '0 0 8px #00ff9f'
                        : '0 0 8px #ff6b6b',
                    }} />
                    {session.connected ? 'Connected' : 'Disconnected'}
                  </span>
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
