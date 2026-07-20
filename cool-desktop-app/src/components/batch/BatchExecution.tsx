import React, { useState, useEffect } from 'react';
import { Icon } from '../common/Icon';
import { useSessionStore } from '../../stores/sessionStore';
import { batchExec, type CommandResult } from '../../utils/ssh';

const HISTORY_KEY = 'batch-command-history';
const PRESET_KEY = 'batch-command-presets';
const HISTORY_LIMIT = 20;

const loadList = (key: string): string[] => {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

const saveList = (key: string, list: string[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // ignore quota / serialization errors
  }
};

// Per-session run state shown in the aggregation panel.
type RunState =
  | { status: 'running' }
  | { status: 'done'; result: CommandResult }
  | { status: 'error'; message: string };

export const BatchExecution: React.FC = () => {
  // 获取所有 panes 中的所有 tabs
  const panes = useSessionStore((state) => state.panes);
  const allTabs = React.useMemo(() => {
    return Array.from(panes.values()).flatMap((pane) => pane.tabs);
  }, [panes]);

  const [command, setCommand] = useState('');
  const [selectedSessions, setSelectedSessions] = useState<Set<string>>(new Set());
  const [executing, setExecuting] = useState(false);
  const [results, setResults] = useState<Map<string, RunState>>(new Map());
  const [history, setHistory] = useState<string[]>(() => loadList(HISTORY_KEY));
  const [presets, setPresets] = useState<string[]>(() => loadList(PRESET_KEY));

  // Drop selections whose session tab has closed.
  useEffect(() => {
    setSelectedSessions((prev) => {
      const live = new Set(allTabs.map((t) => t.sessionId));
      const next = new Set([...prev].filter((id) => live.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [allTabs]);

  const allSelected = allTabs.length > 0 && selectedSessions.size === allTabs.length;

  const toggleSession = (sessionId: string) => {
    setSelectedSessions((prev) => {
      const next = new Set(prev);
      if (next.has(sessionId)) next.delete(sessionId);
      else next.add(sessionId);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedSessions(allSelected ? new Set() : new Set(allTabs.map((t) => t.sessionId)));
  };

  const pushHistory = (cmd: string) => {
    setHistory((prev) => {
      const next = [cmd, ...prev.filter((c) => c !== cmd)].slice(0, HISTORY_LIMIT);
      saveList(HISTORY_KEY, next);
      return next;
    });
  };

  const savePreset = () => {
    const cmd = command.trim();
    if (!cmd || presets.includes(cmd)) return;
    setPresets((prev) => {
      const next = [...prev, cmd];
      saveList(PRESET_KEY, next);
      return next;
    });
  };

  const removePreset = (cmd: string) => {
    setPresets((prev) => {
      const next = prev.filter((c) => c !== cmd);
      saveList(PRESET_KEY, next);
      return next;
    });
  };

  const executeCommand = async () => {
    const cmd = command.trim();
    if (!cmd || selectedSessions.size === 0 || executing) return;

    setExecuting(true);
    pushHistory(cmd);

    const ids = [...selectedSessions];
    setResults(new Map(ids.map((id) => [id, { status: 'running' } as RunState])));

    // Run all sessions in parallel; each updates its own card as it settles.
    await Promise.all(
      ids.map(async (id) => {
        try {
          const result = await batchExec(id, cmd);
          setResults((prev) => new Map(prev).set(id, { status: 'done', result }));
        } catch (err) {
          setResults((prev) =>
            new Map(prev).set(id, { status: 'error', message: String(err) })
          );
        }
      })
    );

    setExecuting(false);
  };

  return (
    <div style={{ height: '100%', backgroundColor: 'var(--bg-secondary)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '12px', borderBottom: '1px solid var(--border-color)' }}>
        <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 600 }}>Batch Execution</h3>

        <div style={{ marginBottom: '8px' }}>
          <label style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
            Command
          </label>
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') executeCommand();
            }}
            placeholder="Enter command to execute..."
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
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

        {(history.length > 0 || presets.length > 0) && (
          <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
            {history.length > 0 && (
              <SelectMenu
                label="History"
                options={history}
                onPick={setCommand}
              />
            )}
            {presets.length > 0 && (
              <SelectMenu
                label="Presets"
                options={presets}
                onPick={setCommand}
              />
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={executeCommand}
            disabled={executing || !command.trim() || selectedSessions.size === 0}
            style={execButtonStyle(executing || !command.trim() || selectedSessions.size === 0)}
          >
            <Icon name="VscPlay" size={14} />
            <span>{executing ? 'Running…' : `Execute on ${selectedSessions.size}`}</span>
          </button>
          <button
            onClick={savePreset}
            disabled={!command.trim() || presets.includes(command.trim())}
            title="Save as preset"
            style={saveButtonStyle(!command.trim() || presets.includes(command.trim()))}
          >
            <Icon name="VscSave" size={14} />
          </button>
        </div>

        {presets.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '8px' }}>
            {presets.map((c) => (
              <span key={c} style={presetChipStyle}>
                <span onClick={() => setCommand(c)} style={{ cursor: 'pointer' }}>{c}</span>
                <span onClick={() => removePreset(c)} style={{ cursor: 'pointer', display: 'inline-flex' }}>
                  <Icon name="VscClose" size={11} />
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <h4 style={{ margin: 0, fontSize: '12px', fontWeight: 600 }}>Select Sessions</h4>
          {allTabs.length > 0 && (
            <label style={{ fontSize: '11px', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <input type="checkbox" checked={allSelected} onChange={toggleAll} style={{ cursor: 'pointer' }} />
              Select all
            </label>
          )}
        </div>

        {allTabs.length === 0 ? (
          <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '12px' }}>
            No active sessions
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {allTabs.map((tab) => {
              const selected = selectedSessions.has(tab.sessionId);
              const run = results.get(tab.sessionId);
              return (
                <div
                  key={tab.sessionId}
                  style={{
                    border: '1px solid var(--border-color)',
                    borderRadius: '4px',
                    fontSize: '12px',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    onClick={() => toggleSession(tab.sessionId)}
                    style={{
                      padding: '8px',
                      backgroundColor: selected ? 'var(--accent-color)' : 'var(--bg-tertiary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <input type="checkbox" checked={selected} onChange={() => {}} style={{ cursor: 'pointer' }} />
                    <span style={{ fontWeight: 500, flex: 1 }}>{tab.displayName}</span>
                    {run && <StatusBadge run={run} />}
                  </div>
                  {run && <ResultBody run={run} />}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

const execButtonStyle = (disabled: boolean): React.CSSProperties => ({
  flex: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
  padding: '8px 12px',
  fontSize: '12px',
  fontWeight: 600,
  color: '#fff',
  backgroundColor: disabled ? 'var(--bg-tertiary)' : 'var(--accent-color)',
  border: 'none',
  borderRadius: '6px',
  cursor: disabled ? 'default' : 'pointer',
  opacity: disabled ? 0.5 : 1,
  transition: 'background-color 0.15s, opacity 0.15s',
});

const saveButtonStyle = (disabled: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '8px 10px',
  color: 'var(--text-primary)',
  backgroundColor: 'var(--bg-tertiary)',
  border: '1px solid var(--border-color)',
  borderRadius: '6px',
  cursor: disabled ? 'default' : 'pointer',
  opacity: disabled ? 0.5 : 1,
  transition: 'opacity 0.15s',
});

// A styled dropdown that picks a command into the input without the native
// <select> chrome. Closes on outside click or selection.
const SelectMenu: React.FC<{ label: string; options: string[]; onPick: (v: string) => void }> = ({
  label,
  options,
  onPick,
}) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [open]);

  return (
    <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
      <button
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '4px',
          padding: '6px 8px',
          fontSize: '11px',
          color: 'var(--text-secondary)',
          backgroundColor: 'var(--bg-primary)',
          border: '1px solid var(--border-color)',
          borderRadius: '6px',
          cursor: 'pointer',
        }}
      >
        <span>{label}</span>
        <Icon name="VscChevronDown" size={12} />
      </button>
      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 20,
            maxHeight: '220px',
            overflow: 'auto',
            backgroundColor: 'var(--bg-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '6px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
          }}
        >
          {options.map((c) => (
            <div
              key={c}
              onClick={(e) => {
                e.stopPropagation();
                onPick(c);
                setOpen(false);
              }}
              style={{
                padding: '6px 8px',
                fontSize: '11px',
                fontFamily: 'monospace',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              title={c}
            >
              {c}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const presetChipStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  padding: '2px 6px',
  backgroundColor: 'var(--bg-tertiary)',
  border: '1px solid var(--border-color)',
  borderRadius: '10px',
  fontSize: '11px',
};

const StatusBadge: React.FC<{ run: RunState }> = ({ run }) => {
  if (run.status === 'running') return <span style={{ fontSize: '11px', opacity: 0.7 }}>…</span>;
  if (run.status === 'error') return <span style={{ fontSize: '11px', color: '#f87171' }}>error</span>;
  const ok = run.result.exit_code === 0;
  return (
    <span style={{ fontSize: '11px', color: ok ? '#4ade80' : '#f87171', fontWeight: 600 }}>
      exit {run.result.exit_code}
    </span>
  );
};

const preStyle: React.CSSProperties = {
  margin: 0,
  padding: '8px',
  fontSize: '11px',
  fontFamily: 'monospace',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-all',
  maxHeight: '240px',
  overflow: 'auto',
  backgroundColor: 'var(--bg-primary)',
};

const ResultBody: React.FC<{ run: RunState }> = ({ run }) => {
  if (run.status === 'running') {
    return <div style={{ padding: '8px', fontSize: '11px', color: 'var(--text-secondary)' }}>Running…</div>;
  }
  if (run.status === 'error') {
    return <pre style={{ ...preStyle, color: '#f87171' }}>{run.message}</pre>;
  }
  const { stdout, stderr } = run.result;
  return (
    <div>
      {stdout && <pre style={preStyle}>{stdout}</pre>}
      {stderr && <pre style={{ ...preStyle, color: '#f87171', borderTop: '1px solid var(--border-color)' }}>{stderr}</pre>}
      {!stdout && !stderr && (
        <div style={{ padding: '8px', fontSize: '11px', color: 'var(--text-secondary)' }}>(no output)</div>
      )}
    </div>
  );
};

export default BatchExecution;
