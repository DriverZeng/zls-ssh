import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { SshConfig, AuthMethod } from '../../utils/ssh';

interface SessionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (config: SshConfig, saveName?: string) => void;
  initialConfig?: SshConfig;
  sessionName?: string;
  folders?: { id: string; name: string }[];
  selectedFolder?: string;
  onFolderChange?: (folderId: string) => void;
}

// Shared input styling so every field looks identical without repeating the
// object literal at each call site.
const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  fontSize: '14px',
  backgroundColor: 'var(--bg-primary)',
  border: '1px solid var(--border-color)',
  borderRadius: '6px',
  color: 'var(--text-primary)',
  outline: 'none',
  transition: 'border-color 0.2s',
  boxSizing: 'border-box',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  marginBottom: '8px',
  fontSize: '13px',
  fontWeight: 500,
  color: 'var(--text-primary)',
};

const focusBorder = (e: React.FocusEvent<HTMLInputElement>) => {
  e.currentTarget.style.borderColor = 'var(--accent-color)';
};
const blurBorder = (e: React.FocusEvent<HTMLInputElement>) => {
  e.currentTarget.style.borderColor = 'var(--border-color)';
};

// Custom dropdown — the native <select> renders an OS-styled popup that looks
// out of place in the dark theme and can overlap the trigger. This is a
// controlled, absolutely-positioned menu styled like the rest of the form.
const Dropdown: React.FC<{
  value: string;
  options: { id: string; label: string }[];
  onChange: (id: string) => void;
}> = ({ value, options, onChange }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.id === value);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{
          ...inputStyle,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          cursor: 'pointer',
          textAlign: 'left',
          borderColor: open ? 'var(--accent-color)' : 'var(--border-color)',
        }}
      >
        <span>📁 {selected?.label ?? 'Select...'}</span>
        <span
          style={{
            fontSize: '10px',
            color: 'var(--text-secondary)',
            transform: open ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.15s',
          }}
        >
          ▼
        </span>
      </button>
      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            backgroundColor: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '6px',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
            zIndex: 10,
            maxHeight: '200px',
            overflowY: 'auto',
            padding: '4px',
          }}
        >
          {options.map((opt) => (
            <div
              key={opt.id}
              onClick={() => {
                onChange(opt.id);
                setOpen(false);
              }}
              style={{
                padding: '8px 10px',
                fontSize: '14px',
                borderRadius: '4px',
                cursor: 'pointer',
                color: 'var(--text-primary)',
                backgroundColor:
                  opt.id === value ? 'var(--bg-tertiary)' : 'transparent',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor =
                  opt.id === value ? 'var(--bg-tertiary)' : 'transparent';
              }}
            >
              📁 {opt.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const SessionDialog: React.FC<SessionDialogProps> = ({
  isOpen,
  onClose,
  onSave,
  initialConfig,
  sessionName,
  folders = [],
  selectedFolder = 'default',
  onFolderChange,
}) => {
  const [config, setConfig] = useState<SshConfig>(
    initialConfig || {
      host: '',
      port: 22,
      username: '',
      auth: {
        type: 'Password',
        password: '',
      } as AuthMethod,
    }
  );
  const [name, setName] = useState(sessionName || '');
  const [authType, setAuthType] = useState<'password' | 'publickey'>(
    initialConfig?.auth.type === 'PublicKey' ? 'publickey' : 'password'
  );
  const [saveSession, setSaveSession] = useState(false);

  // Jump host (bastion) — an optional SSH hop the connection tunnels through.
  const [useJumpHost, setUseJumpHost] = useState(!!initialConfig?.jump);
  const [jump, setJump] = useState<SshConfig>(
    initialConfig?.jump || {
      host: '',
      port: 22,
      username: '',
      auth: { type: 'Password', password: '' } as AuthMethod,
    }
  );
  const [jumpAuthType, setJumpAuthType] = useState<'password' | 'publickey'>(
    initialConfig?.jump?.auth.type === 'PublicKey' ? 'publickey' : 'password'
  );

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalConfig: SshConfig = { ...config, jump: useJumpHost ? jump : null };
    onSave(finalConfig, saveSession ? name : undefined);
    onClose();
  };

  return createPortal(
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        backdropFilter: 'blur(4px)',
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderRadius: '12px',
          width: '500px',
          maxWidth: '90vw',
          maxHeight: '90vh',
          overflow: 'auto',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.5)',
          border: '1px solid var(--border-color)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: '18px',
              fontWeight: 600,
              color: 'var(--text-primary)',
            }}
          >
            {initialConfig ? 'Edit SSH Session' : 'New SSH Connection'}
          </h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '24px',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              padding: '0',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '6px',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            ✕
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ padding: '24px' }}>
          {/* Session Name (if saving) */}
          {saveSession && (
            <>
              <div style={{ marginBottom: '20px' }}>
                <label style={labelStyle}>Session Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="My Server"
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  style={inputStyle}
                  onFocus={focusBorder}
                  onBlur={blurBorder}
                />
              </div>

              {/* Folder Selection */}
              {folders.length > 0 && (
                <div style={{ marginBottom: '20px' }}>
                  <label style={labelStyle}>Save to Folder</label>
                  <Dropdown
                    value={selectedFolder}
                    options={folders.map((f) => ({ id: f.id, label: f.name }))}
                    onChange={(id) => onFolderChange?.(id)}
                  />
                </div>
              )}
            </>
          )}

          {/* Host */}
          <div style={{ marginBottom: '20px' }}>
            <label style={labelStyle}>Host *</label>
            <input
              type="text"
              required
              value={config.host}
              onChange={(e) => setConfig({ ...config, host: e.target.value })}
              placeholder="192.168.1.100 or example.com"
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              style={inputStyle}
              onFocus={focusBorder}
              onBlur={blurBorder}
            />
          </div>

          {/* Port and Username */}
          <div style={{ display: 'flex', gap: '16px', marginBottom: '20px' }}>
            <div style={{ flex: '0 0 120px' }}>
              <label style={labelStyle}>Port</label>
              <input
                type="number"
                value={config.port}
                onChange={(e) =>
                  setConfig({ ...config, port: parseInt(e.target.value) || 22 })
                }
                style={inputStyle}
                onFocus={focusBorder}
                onBlur={blurBorder}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>Username *</label>
              <input
                type="text"
                required
                value={config.username}
                onChange={(e) => setConfig({ ...config, username: e.target.value })}
                placeholder="root"
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                style={inputStyle}
                onFocus={focusBorder}
                onBlur={blurBorder}
              />
            </div>
          </div>

          {/* Auth Type */}
          <div style={{ marginBottom: '20px' }}>
            <label style={{ ...labelStyle, marginBottom: '12px' }}>
              Authentication Method
            </label>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                onClick={() => {
                  setAuthType('password');
                  setConfig({
                    ...config,
                    auth: { type: 'Password', password: '' } as AuthMethod,
                  });
                }}
                style={{
                  flex: 1,
                  padding: '10px',
                  fontSize: '14px',
                  backgroundColor:
                    authType === 'password' ? 'var(--accent-color)' : 'var(--bg-tertiary)',
                  color: authType === 'password' ? 'white' : 'var(--text-secondary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  fontWeight: authType === 'password' ? 600 : 400,
                }}
              >
                Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthType('publickey');
                  setConfig({
                    ...config,
                    auth: {
                      type: 'PublicKey',
                      private_key_path: '',
                      passphrase: undefined,
                    } as AuthMethod,
                  });
                }}
                style={{
                  flex: 1,
                  padding: '10px',
                  fontSize: '14px',
                  backgroundColor:
                    authType === 'publickey' ? 'var(--accent-color)' : 'var(--bg-tertiary)',
                  color: authType === 'publickey' ? 'white' : 'var(--text-secondary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  fontWeight: authType === 'publickey' ? 600 : 400,
                }}
              >
                Public Key
              </button>
            </div>
          </div>

          {/* Password */}
          {authType === 'password' && config.auth.type === 'Password' && (
            <div style={{ marginBottom: '20px' }}>
              <label style={labelStyle}>Password *</label>
              <input
                type="password"
                required
                value={config.auth.password}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    auth: { ...config.auth, password: e.target.value } as AuthMethod,
                  })
                }
                placeholder="Enter password"
                autoCapitalize="off"
                autoCorrect="off"
                autoComplete="off"
                style={inputStyle}
                onFocus={focusBorder}
                onBlur={blurBorder}
              />
            </div>
          )}

          {/* Private Key */}
          {authType === 'publickey' && config.auth.type === 'PublicKey' && (
            <>
              <div style={{ marginBottom: '20px' }}>
                <label style={labelStyle}>Private Key Path *</label>
                <input
                  type="text"
                  required
                  value={config.auth.private_key_path}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      auth: { ...config.auth, private_key_path: e.target.value } as AuthMethod,
                    })
                  }
                  placeholder="~/.ssh/id_rsa"
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  style={inputStyle}
                  onFocus={focusBorder}
                  onBlur={blurBorder}
                />
              </div>
              <div style={{ marginBottom: '20px' }}>
                <label style={labelStyle}>Passphrase (optional)</label>
                <input
                  type="password"
                  value={config.auth.passphrase || ''}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      auth: {
                        ...config.auth,
                        passphrase: e.target.value || undefined,
                      } as AuthMethod,
                    })
                  }
                  placeholder="Enter passphrase if required"
                  style={inputStyle}
                  onFocus={focusBorder}
                  onBlur={blurBorder}
                />
              </div>
            </>
          )}

          {/* Jump Host (bastion) */}
          <div
            style={{
              marginBottom: '20px',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '16px',
              backgroundColor: 'var(--bg-primary)',
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: 500,
                color: 'var(--text-primary)',
                marginBottom: useJumpHost ? '16px' : 0,
              }}
            >
              <input
                type="checkbox"
                checked={useJumpHost}
                onChange={(e) => setUseJumpHost(e.target.checked)}
                style={{ marginRight: '8px', width: '16px', height: '16px', cursor: 'pointer' }}
              />
              🔀 通过跳板机连接 (Jump Host)
            </label>
            {useJumpHost && (
              <>
                <p
                  style={{
                    margin: '0 0 16px',
                    fontSize: '12px',
                    color: 'var(--text-secondary)',
                    lineHeight: 1.5,
                  }}
                >
                  先连接到有公网 IP 的跳板机，再经隧道连接上面填写的目标内网主机。
                </p>
                <div style={{ marginBottom: '16px' }}>
                  <label style={labelStyle}>跳板机 Host *</label>
                  <input
                    type="text"
                    required={useJumpHost}
                    value={jump.host}
                    onChange={(e) => setJump({ ...jump, host: e.target.value })}
                    placeholder="公网 IP 或域名"
                    autoCapitalize="off"
                    autoCorrect="off"
                    autoComplete="off"
                    style={inputStyle}
                    onFocus={focusBorder}
                    onBlur={blurBorder}
                  />
                </div>
                <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }}>
                  <div style={{ flex: '0 0 120px' }}>
                    <label style={labelStyle}>Port</label>
                    <input
                      type="number"
                      value={jump.port}
                      onChange={(e) =>
                        setJump({ ...jump, port: parseInt(e.target.value) || 22 })
                      }
                      style={inputStyle}
                      onFocus={focusBorder}
                      onBlur={blurBorder}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={labelStyle}>Username *</label>
                    <input
                      type="text"
                      required={useJumpHost}
                      value={jump.username}
                      onChange={(e) => setJump({ ...jump, username: e.target.value })}
                      placeholder="root"
                      autoCapitalize="off"
                      autoCorrect="off"
                      autoComplete="off"
                      style={inputStyle}
                      onFocus={focusBorder}
                      onBlur={blurBorder}
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setJumpAuthType('password');
                      setJump({ ...jump, auth: { type: 'Password', password: '' } as AuthMethod });
                    }}
                    style={{
                      flex: 1,
                      padding: '8px',
                      fontSize: '13px',
                      backgroundColor:
                        jumpAuthType === 'password' ? 'var(--accent-color)' : 'var(--bg-tertiary)',
                      color: jumpAuthType === 'password' ? 'white' : 'var(--text-secondary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontWeight: jumpAuthType === 'password' ? 600 : 400,
                    }}
                  >
                    Password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setJumpAuthType('publickey');
                      setJump({
                        ...jump,
                        auth: {
                          type: 'PublicKey',
                          private_key_path: '',
                          passphrase: undefined,
                        } as AuthMethod,
                      });
                    }}
                    style={{
                      flex: 1,
                      padding: '8px',
                      fontSize: '13px',
                      backgroundColor:
                        jumpAuthType === 'publickey' ? 'var(--accent-color)' : 'var(--bg-tertiary)',
                      color: jumpAuthType === 'publickey' ? 'white' : 'var(--text-secondary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontWeight: jumpAuthType === 'publickey' ? 600 : 400,
                    }}
                  >
                    Public Key
                  </button>
                </div>
                {jumpAuthType === 'password' && jump.auth.type === 'Password' && (
                  <div>
                    <label style={labelStyle}>跳板机 Password *</label>
                    <input
                      type="password"
                      required={useJumpHost}
                      value={jump.auth.password}
                      onChange={(e) =>
                        setJump({
                          ...jump,
                          auth: { ...jump.auth, password: e.target.value } as AuthMethod,
                        })
                      }
                      placeholder="Enter password"
                      autoCapitalize="off"
                      autoCorrect="off"
                      autoComplete="off"
                      style={inputStyle}
                      onFocus={focusBorder}
                      onBlur={blurBorder}
                    />
                  </div>
                )}
                {jumpAuthType === 'publickey' && jump.auth.type === 'PublicKey' && (
                  <>
                    <div style={{ marginBottom: '16px' }}>
                      <label style={labelStyle}>跳板机 Private Key Path *</label>
                      <input
                        type="text"
                        required={useJumpHost}
                        value={jump.auth.private_key_path}
                        onChange={(e) =>
                          setJump({
                            ...jump,
                            auth: {
                              ...jump.auth,
                              private_key_path: e.target.value,
                            } as AuthMethod,
                          })
                        }
                        placeholder="~/.ssh/id_rsa"
                        autoCapitalize="off"
                        autoCorrect="off"
                        autoComplete="off"
                        style={inputStyle}
                        onFocus={focusBorder}
                        onBlur={blurBorder}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Passphrase (optional)</label>
                      <input
                        type="password"
                        value={jump.auth.passphrase || ''}
                        onChange={(e) =>
                          setJump({
                            ...jump,
                            auth: {
                              ...jump.auth,
                              passphrase: e.target.value || undefined,
                            } as AuthMethod,
                          })
                        }
                        placeholder="Enter passphrase if required"
                        style={inputStyle}
                        onFocus={focusBorder}
                        onBlur={blurBorder}
                      />
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          {/* Save Session Checkbox */}
          <div style={{ marginBottom: '24px' }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer',
                fontSize: '14px',
                color: 'var(--text-primary)',
              }}
            >
              <input
                type="checkbox"
                checked={saveSession}
                onChange={(e) => setSaveSession(e.target.checked)}
                style={{
                  marginRight: '8px',
                  width: '16px',
                  height: '16px',
                  cursor: 'pointer',
                }}
              />
              Save this session for future use
            </label>
          </div>

          {/* Buttons */}
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '10px 24px',
                fontSize: '14px',
                fontWeight: 500,
                backgroundColor: 'var(--bg-tertiary)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--bg-primary)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)';
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={{
                padding: '10px 32px',
                fontSize: '14px',
                fontWeight: 600,
                background: 'var(--accent-color)',
                color: 'white',
                border: '1px solid var(--accent-color)',
                borderRadius: '6px',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'var(--accent-hover)';
                e.currentTarget.style.borderColor = 'var(--accent-hover)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'var(--accent-color)';
                e.currentTarget.style.borderColor = 'var(--accent-color)';
              }}
            >
              {saveSession ? 'Save & Connect' : 'Connect'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default SessionDialog;
