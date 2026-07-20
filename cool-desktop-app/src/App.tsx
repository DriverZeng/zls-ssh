import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { TopBar } from './components/layout/TopBar';
import { SessionManager } from './components/session/SessionManager';
import { TerminalHost } from './components/terminal/TerminalHost';
import { FileExplorer } from './components/file/FileExplorer';
import { FileViewer } from './components/file/FileViewer';
import { PerformanceMonitor } from './components/performance/PerformanceMonitor';
import { BatchExecution } from './components/batch/BatchExecution';
import { AIAssistant } from './components/ai/AIAssistant';
import { ResizeHandle } from './components/common/ResizeHandle';
import { useSettingsStore } from './stores/settingsStore';
import { useFileTabStore } from './stores/fileTabStore';
import { useLayoutStore } from './stores/layoutStore';
import { useKeyboardShortcuts, DEFAULT_KEY_BINDINGS } from './hooks/useKeyboardShortcuts';
import { Icon } from './components/common/Icon';
import PaneLayout from './components/terminal/PaneLayout';
import './styles/globals.css';

type LeftSidebarView = 'fileExplorer' | 'sessionManager' | 'batchExecution' | 'monitor';

// Activity Button Component
const ActivityButton = ({
  icon,
  active,
  onClick,
  tooltip,
}: {
  icon: string;
  active: boolean;
  onClick: () => void;
  tooltip: string;
}) => (
  <div
    onClick={onClick}
    title={tooltip}
    style={{
      width: '40px',
      height: '40px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      borderRadius: '8px',
      backgroundColor: active ? 'rgba(196, 97, 47, 0.2)' : 'transparent',
      border: active ? '1px solid #C4612F' : '1px solid transparent',
      color: active ? '#C4612F' : '#5C635D',
      transition: 'all 0.2s',
      margin: '0 8px',
    }}
    onMouseEnter={(e) => {
      if (!active) {
        (e.currentTarget as HTMLDivElement).style.backgroundColor = 'rgba(196, 97, 47, 0.1)';
        (e.currentTarget as HTMLDivElement).style.color = '#C4612F';
      }
    }}
    onMouseLeave={(e) => {
      if (!active) {
        (e.currentTarget as HTMLDivElement).style.backgroundColor = 'transparent';
        (e.currentTarget as HTMLDivElement).style.color = '#5C635D';
      }
    }}
  >
    <Icon name={icon} size={20} />
  </div>
);

function App() {
  const { theme } = useSettingsStore();

  const { fileTabs, activeFileTabId, setActiveFileTab, removeFileTab } = useFileTabStore();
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
    setLeftSidebarWidth,
    setRightSidebarWidth,
    setBottomPanelHeight,
  } = useLayoutStore();

  const [leftView, setLeftView] = useState<LeftSidebarView>('sessionManager');
  const [showShortcuts, setShowShortcuts] = useState(false);

  useEffect(() => {
    // Remove pre-rendered HTML splash screen immediately on mount
    const splash = document.getElementById('splash');
    if (splash) {
      splash.remove();
    }
  }, []);

  useEffect(() => {
    const themeClass = theme.preset === 'default' ? 'dark' : theme.preset;
    document.body.className = themeClass;
  }, [theme.preset]);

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
    <div
      style={{
        height: '100vh',
        backgroundColor: 'var(--bg-primary)',
        color: 'var(--text-primary)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* Animated HUD background */}
      <div className="hud-backdrop">
        <div className="hud-blob b1" />
        <div className="hud-blob b2" />
        <div className="hud-blob b3" />
      </div>
      <div className="hud-scanlines" />

      <TopBar />

      <div
        style={{
          flex: 1,
          display: 'flex',
          overflow: 'hidden',
          position: 'relative',
          zIndex: 1,
        }}
      >
        {/* Left Activity Bar */}
        <div
          style={{
            width: '56px',
            background: 'linear-gradient(180deg, rgba(0, 240, 255, 0.06) 0%, rgba(168, 85, 247, 0.06) 100%)',
            borderRight: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            padding: '12px 0',
            gap: '8px',
          }}
        >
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
          <div
            style={{
              width: `${leftSidebarWidth}px`,
              borderRight: '1px solid var(--border-color)',
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            {renderLeftSidebar()}
            <ResizeHandle
              direction="horizontal"
              onResize={(delta) => {
                const newWidth = Math.max(200, Math.min(600, leftSidebarWidth + delta));
                setLeftSidebarWidth(newWidth);
              }}
              style={{ right: '-2px' }}
            />
          </div>
        )}

        {/* Main Content Area */}
        <div
          style={{
            flex: 1,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* File Tabs (if any open files) */}
          {fileTabs.length > 0 && (
            <div
              style={{
                display: 'flex',
                backgroundColor: 'var(--bg-secondary)',
                borderBottom: '1px solid var(--border-color)',
                overflowX: 'auto',
                overflowY: 'hidden',
              }}
            >
              {fileTabs.map((fileTab) => {
                const isActive = activeFileTabId === fileTab.id;
                return (
                  <motion.div
                    key={fileTab.id}
                    layout
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    onClick={() => setActiveFileTab(fileTab.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 16px',
                      cursor: 'pointer',
                      backgroundColor: isActive ? 'var(--bg-primary)' : 'transparent',
                      borderRight: '1px solid var(--border-color)',
                      borderBottom: isActive ? '2px solid var(--accent-color)' : '2px solid transparent',
                      boxShadow: isActive ? 'inset 0 -8px 16px -12px var(--glow-accent)' : 'none',
                      minWidth: '150px',
                      maxWidth: '200px',
                      transition: 'all 0.2s',
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) {
                        (e.currentTarget as HTMLDivElement).style.backgroundColor = 'var(--hover-bg)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) {
                        (e.currentTarget as HTMLDivElement).style.backgroundColor = 'transparent';
                      }
                    }}
                  >
                    <span
                      style={{
                        color: isActive ? 'var(--accent-color)' : 'var(--text-secondary)',
                        display: 'flex',
                      }}
                    >
                      <Icon name="VscFile" size={14} />
                    </span>
                    <span
                      style={{
                        flex: 1,
                        fontSize: '13px',
                        fontWeight: isActive ? 600 : 400,
                        color: 'var(--text-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {fileTab.fileName}
                    </span>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        removeFileTab(fileTab.id);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        fontSize: '14px',
                        padding: '2px 4px',
                        borderRadius: '3px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transition: 'all 0.2s',
                      }}
                      onMouseEnter={(e) => {
                        (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--neon-pink)';
                        (e.currentTarget as HTMLButtonElement).style.color = 'white';
                      }}
                      onMouseLeave={(e) => {
                        (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent';
                        (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)';
                      }}
                    >
                      ✕
                    </button>
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* Main Terminal or File Viewer Area */}
          <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
            {/* Pane Layout - 窗格分屏布局 (包含每个窗格的标签栏) */}
            <div style={{ display: activeFileTabId ? 'none' : 'block', width: '100%', height: '100%' }}>
              <PaneLayout />
            </div>

            {/* File Viewer - 当有活动文件标签时显示 */}
            {activeFileTabId && (() => {
              const fileTab = fileTabs.find((ft) => ft.id === activeFileTabId);
              if (!fileTab) return null;
              return (
                <div style={{ width: '100%', height: '100%' }}>
                  <FileViewer
                    sessionId={fileTab.sessionId}
                    filePath={fileTab.filePath}
                    fileName={fileTab.fileName}
                    onClose={() => removeFileTab(fileTab.id)}
                  />
                </div>
              );
            })()}

            {/* Terminal Host - 管理所有终端实例 */}
            <TerminalHost hidden={!!activeFileTabId} />
          </div>
        </div>

        {/* Right Sidebar - AI Assistant */}
        {rightSidebarVisible && (
          <div
            style={{
              width: `${rightSidebarWidth}px`,
              borderLeft: '1px solid var(--border-color)',
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            <AIAssistant />
            <ResizeHandle
              direction="horizontal"
              onResize={(delta) => {
                const newWidth = Math.max(200, Math.min(600, rightSidebarWidth - delta));
                setRightSidebarWidth(newWidth);
              }}
              style={{ left: '-2px' }}
            />
          </div>
        )}
      </div>

      {/* Bottom Panel */}
      {bottomPanelVisible && (
        <div
          style={{
            height: `${bottomPanelHeight}px`,
            borderTop: '1px solid var(--border-color)',
            overflow: 'hidden',
            position: 'relative',
            zIndex: 1,
            backgroundColor: 'var(--bg-secondary)',
          }}
        >
          <div style={{ padding: '12px', fontSize: '13px', color: 'var(--text-secondary)' }}>
            Bottom Panel (Output / Problems / etc.)
          </div>
          <ResizeHandle
            direction="vertical"
            onResize={(delta) => {
              const newHeight = Math.max(100, Math.min(400, bottomPanelHeight - delta));
              setBottomPanelHeight(newHeight);
            }}
            style={{ top: '-2px' }}
          />
        </div>
      )}

      {/* Keyboard Shortcuts Overlay */}
      {showShortcuts && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          onClick={() => setShowShortcuts(false)}
        >
          <div
            style={{
              backgroundColor: 'var(--bg-primary)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              padding: '24px',
              maxWidth: '600px',
              maxHeight: '80vh',
              overflow: 'auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ marginBottom: '16px', fontSize: '18px', fontWeight: 600 }}>Keyboard Shortcuts</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '14px' }}>
              <ShortcutRow label="Toggle Left Sidebar" binding={DEFAULT_KEY_BINDINGS.TOGGLE_LEFT_SIDEBAR} />
              <ShortcutRow label="Toggle Right Sidebar" binding={DEFAULT_KEY_BINDINGS.TOGGLE_RIGHT_SIDEBAR} />
              <ShortcutRow label="Toggle Bottom Panel" binding={DEFAULT_KEY_BINDINGS.TOGGLE_BOTTOM_PANEL} />
              <ShortcutRow label="Show Shortcuts" binding={DEFAULT_KEY_BINDINGS.SHOW_SHORTCUTS} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const ShortcutRow = ({ label, binding }: { label: string; binding: { key: string; ctrlKey?: boolean; shiftKey?: boolean; metaKey?: boolean; altKey?: boolean } }) => {
  const keys = [];
  if (binding.ctrlKey) keys.push('Ctrl');
  if (binding.shiftKey) keys.push('Shift');
  if (binding.metaKey) keys.push('Cmd');
  if (binding.altKey) keys.push('Alt');
  keys.push(binding.key.toUpperCase());

  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span style={{ color: 'var(--text-primary)' }}>{label}</span>
      <span
        style={{
          backgroundColor: 'var(--bg-secondary)',
          padding: '4px 8px',
          borderRadius: '4px',
          fontSize: '12px',
          fontFamily: 'monospace',
          color: 'var(--accent-color)',
        }}
      >
        {keys.join(' + ')}
      </span>
    </div>
  );
};

export default App;
