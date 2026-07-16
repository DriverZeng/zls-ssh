import { useEffect, useState } from 'react';
import { TopBar } from './components/layout/TopBar';
import { SessionManager } from './components/session/SessionManager';
import { TerminalPanel } from './components/terminal/TerminalPanel';
import { FileExplorer } from './components/file/FileExplorer';
import { PerformanceMonitor } from './components/monitor/PerformanceMonitor';
import { BatchExecution } from './components/batch/BatchExecution';
import { AIAssistant } from './components/ai/AIAssistant';
import { useSettingsStore } from './stores/settingsStore';
import { useSessionStore } from './stores/sessionStore';
import { useLayoutStore } from './stores/layoutStore';
import { useKeyboardShortcuts, DEFAULT_KEY_BINDINGS } from './hooks/useKeyboardShortcuts';
import { Icon } from './components/common/Icon';
import './styles/globals.css';

type LeftSidebarView = 'fileExplorer' | 'sessionManager' | 'batchExecution' | 'monitor';

function App() {
  const { theme, toggleThemeMode } = useSettingsStore();
  const { activeSessionId } = useSessionStore();
  const {
    leftSidebarVisible,
    rightSidebarVisible,
    bottomPanelVisible,
    leftSidebarWidth,
    rightSidebarWidth,
    bottomPanelHeight,
    toggleLeftSidebar,
    toggleRightSidebar,
    toggleBottomPanel,
  } = useLayoutStore();
  const [leftView, setLeftView] = useState<LeftSidebarView>('sessionManager');
  const [showShortcuts, setShowShortcuts] = useState(false);

  useEffect(() => {
    document.body.className = theme.mode;
  }, [theme.mode]);

  useKeyboardShortcuts([
    {
      ...DEFAULT_KEY_BINDINGS.TOGGLE_LEFT_SIDEBAR,
      action: toggleLeftSidebar,
    },
    {
      ...DEFAULT_KEY_BINDINGS.TOGGLE_RIGHT_SIDEBAR,
      action: toggleRightSidebar,
    },
    {
      ...DEFAULT_KEY_BINDINGS.TOGGLE_BOTTOM_PANEL,
      action: toggleBottomPanel,
    },
    {
      ...DEFAULT_KEY_BINDINGS.TOGGLE_THEME,
      action: toggleThemeMode,
    },
    {
      ...DEFAULT_KEY_BINDINGS.SHOW_SHORTCUTS,
      action: () => setShowShortcuts(!showShortcuts),
    },
  ]);

  const renderLeftSidebar = () => {
    switch (leftView) {
      case 'fileExplorer':
        return <FileExplorer />;
      case 'sessionManager':
        return <SessionManager />;
      case 'batchExecution':
        return <BatchExecution />;
      case 'monitor':
        return <PerformanceMonitor />;
      default:
        return <SessionManager />;
    }
  };

  return (
    <div style={{
      height: '100vh',
      backgroundColor: 'var(--bg-primary)',
      color: 'var(--text-primary)',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden'
    }}>
      <TopBar />
      <div style={{
        flex: 1,
        display: 'flex',
        overflow: 'hidden'
      }}>
        {/* Left Activity Bar */}
        <div style={{
          width: '48px',
          backgroundColor: 'var(--bg-tertiary)',
          borderRight: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          padding: '8px 0',
        }}>
          <ActivityButton
            icon="VscFiles"
            active={leftView === 'fileExplorer'}
            onClick={() => setLeftView('fileExplorer')}
            tooltip="File Explorer"
          />
          <ActivityButton
            icon="VscServerProcess"
            active={leftView === 'sessionManager'}
            onClick={() => setLeftView('sessionManager')}
            tooltip="Sessions"
          />
          <ActivityButton
            icon="VscTerminalBash"
            active={leftView === 'batchExecution'}
            onClick={() => setLeftView('batchExecution')}
            tooltip="Batch Execution"
          />
          <ActivityButton
            icon="VscPulse"
            active={leftView === 'monitor'}
            onClick={() => setLeftView('monitor')}
            tooltip="Performance"
          />
        </div>

        {/* Left Sidebar */}
        {leftSidebarVisible && (
          <div style={{
            width: `${leftSidebarWidth}px`,
            borderRight: '1px solid var(--border-color)',
            overflow: 'hidden'
          }}>
            {renderLeftSidebar()}
          </div>
        )}

        {/* Main Content */}
        <div style={{
          flex: 1,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column'
        }}>
          <div style={{ flex: 1, overflow: 'hidden' }}>
            {activeSessionId ? (
              <TerminalPanel sessionId={activeSessionId} />
            ) : (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%',
                color: 'var(--text-secondary)',
                fontSize: '14px',
                gap: '16px'
              }}>
                <Icon name="VscTerminal" size={48} />
                <div>Create a new SSH session to get started</div>
                <div style={{ fontSize: '12px' }}>Click the + button in the Sessions panel</div>
              </div>
            )}
          </div>

          {/* Bottom Panel */}
          {bottomPanelVisible && (
            <div style={{
              height: `${bottomPanelHeight}px`,
              borderTop: '1px solid var(--border-color)',
              overflow: 'hidden',
              backgroundColor: 'var(--bg-secondary)',
              padding: '12px',
            }}>
              <h3 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 600 }}>
                Command History
              </h3>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                Command history will appear here...
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar - AI Assistant */}
        {rightSidebarVisible && (
          <div style={{
            width: `${rightSidebarWidth}px`,
            borderLeft: '1px solid var(--border-color)',
            overflow: 'hidden'
          }}>
            <AIAssistant />
          </div>
        )}
      </div>

      {/* Keyboard Shortcuts Modal */}
      {showShortcuts && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
          onClick={() => setShowShortcuts(false)}
        >
          <div
            style={{
              backgroundColor: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '24px',
              maxWidth: '500px',
              width: '90%',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: 600 }}>
              Keyboard Shortcuts
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {Object.values(DEFAULT_KEY_BINDINGS).map((binding, index) => (
                <div
                  key={index}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px',
                    backgroundColor: 'var(--bg-tertiary)',
                    borderRadius: '4px',
                  }}
                >
                  <span style={{ fontSize: '13px' }}>{binding.description}</span>
                  <kbd
                    style={{
                      padding: '4px 8px',
                      backgroundColor: 'var(--bg-primary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontFamily: 'monospace',
                    }}
                  >
                    {('ctrlKey' in binding && binding.ctrlKey) ? 'Ctrl+' : ''}
                    {('metaKey' in binding && binding.metaKey) ? 'Cmd+' : ''}
                    {('shiftKey' in binding && binding.shiftKey) ? 'Shift+' : ''}
                    {('altKey' in binding && binding.altKey) ? 'Alt+' : ''}
                    {binding.key.toUpperCase()}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface ActivityButtonProps {
  icon: string;
  active: boolean;
  onClick: () => void;
  tooltip: string;
}

const ActivityButton: React.FC<ActivityButtonProps> = ({ icon, active, onClick, tooltip }) => {
  return (
    <button
      onClick={onClick}
      title={tooltip}
      style={{
        width: '36px',
        height: '36px',
        margin: '4px auto',
        backgroundColor: active ? 'var(--accent-color)' : 'transparent',
        border: 'none',
        borderRadius: '4px',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--text-primary)',
        transition: 'all 0.2s',
      }}
      onMouseEnter={(e) => {
        if (!active) {
          e.currentTarget.style.backgroundColor = 'var(--bg-secondary)';
        }
      }}
      onMouseLeave={(e) => {
        if (!active) {
          e.currentTarget.style.backgroundColor = 'transparent';
        }
      }}
    >
      <Icon name={icon} size={20} />
    </button>
  );
};

export default App;
