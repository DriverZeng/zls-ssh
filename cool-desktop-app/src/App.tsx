import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TopBar } from './components/layout/TopBar';
import { SessionManager } from './components/session/SessionManager';
import { TerminalHost } from './components/terminal/TerminalHost';
import { FileExplorer } from './components/file/FileExplorer';
import { FileViewer } from './components/file/FileViewer';
import { PerformanceMonitor } from './components/performance/PerformanceMonitor';
import { BatchExecution } from './components/batch/BatchExecution';
import { AIAssistant } from './components/ai/AIAssistant';
import { ResizeHandle } from './components/common/ResizeHandle';
import { ContextMenu, type MenuItem } from './components/common/ContextMenu';
import { useSettingsStore } from './stores/settingsStore';
import { useSessionStore, collectLayoutSessions } from './stores/sessionStore';
import { useFileTabStore } from './stores/fileTabStore';
import { useLayoutStore } from './stores/layoutStore';
import { useKeyboardShortcuts, DEFAULT_KEY_BINDINGS } from './hooks/useKeyboardShortcuts';
import { Icon } from './components/common/Icon';
import { sshDisconnect, sshConnect } from './utils/ssh';
import './styles/globals.css';

type LeftSidebarView = 'fileExplorer' | 'sessionManager' | 'batchExecution' | 'monitor';

function App() {
  const { theme } = useSettingsStore();
  const { tabs, activeSessionId, focusSession, removeSession, setDraggingSession, addSession, splitWithSession } = useSessionStore();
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
  const [contextMenu, setContextMenu] = useState<{
    isOpen: boolean;
    x: number;
    y: number;
    sessionId: string | null;
  }>({ isOpen: false, x: 0, y: 0, sessionId: null });

  useEffect(() => {
    // Remove pre-rendered HTML splash screen immediately on mount
    const splash = document.getElementById('splash');
    if (splash) {
      splash.remove();
    }
  }, []);

  const handleCloseTab = async (sessionId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      await sshDisconnect(sessionId);
    } catch (err) {
      console.error('Failed to disconnect:', err);
    } finally {
      removeSession(sessionId);
    }
  };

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
    {
      ...DEFAULT_KEY_BINDINGS.SPLIT_RIGHT,
      action: () => {
        if (activeSessionId) {
          handleSplitSessionInDirection(activeSessionId, 'row', 'after');
        }
      },
    },
    {
      ...DEFAULT_KEY_BINDINGS.SPLIT_DOWN,
      action: () => {
        if (activeSessionId) {
          handleSplitSessionInDirection(activeSessionId, 'column', 'after');
        }
      },
    },
  ]);

  const handleContextMenu = (e: React.MouseEvent, sessionId: string) => {
    e.preventDefault();
    setContextMenu({
      isOpen: true,
      x: e.clientX,
      y: e.clientY,
      sessionId,
    });
  };

  const handleDuplicateSession = async (sessionId: string) => {
    const tab = tabs.find((t) => t.sessionId === sessionId);
    if (!tab) return;

    try {
      // Create a new SSH connection with the same config
      const newSessionId = await sshConnect(tab.info as any);
      const newDisplayName = `${tab.displayName} (Copy)`;

      // Add the new session
      addSession(newSessionId, newDisplayName);

      // Wait for state to update, then split
      setTimeout(() => {
        const currentLayout = useSessionStore.getState().layout;
        if (!currentLayout) return;

        const layoutSessions = collectLayoutSessions(currentLayout);

        // If the clicked session is in the layout, split from it
        if (layoutSessions.includes(sessionId)) {
          splitWithSession(sessionId, newSessionId, 'row', 'after');
        } else {
          // If clicked session is not in layout, create a new split layout with both
          const newLayout: any = {
            id: `n${Date.now()}`,
            type: 'split',
            direction: 'row',
            children: [
              { id: `n${Date.now()}_1`, type: 'leaf', sessionId: sessionId },
              { id: `n${Date.now()}_2`, type: 'leaf', sessionId: newSessionId }
            ],
            sizes: [0.5, 0.5]
          };
          useSessionStore.setState({ layout: newLayout, activeSessionId: newSessionId });
        }
      }, 150);
    } catch (err) {
      console.error('Failed to duplicate session:', err);
    }
  };

  const getContextMenuItems = (sessionId: string): MenuItem[] => {
    return [
      {
        label: 'Split Right',
        icon: 'VscSplitHorizontal',
        onClick: async () => {
          await handleSplitSessionInDirection(sessionId, 'row', 'after');
        },
      },
      {
        label: 'Split Left',
        icon: 'VscSplitHorizontal',
        onClick: async () => {
          await handleSplitSessionInDirection(sessionId, 'row', 'before');
        },
      },
      {
        label: 'Split Down',
        icon: 'VscSplitVertical',
        onClick: async () => {
          await handleSplitSessionInDirection(sessionId, 'column', 'after');
        },
      },
      {
        label: 'Split Up',
        icon: 'VscSplitVertical',
        onClick: async () => {
          await handleSplitSessionInDirection(sessionId, 'column', 'before');
        },
      },
      {
        divider: true,
        label: '',
        onClick: () => {},
      },
      {
        label: 'Duplicate Session',
        icon: 'VscCopy',
        onClick: () => handleDuplicateSession(sessionId),
      },
      {
        divider: true,
        label: '',
        onClick: () => {},
      },
      {
        label: 'Close',
        icon: 'VscClose',
        onClick: () => handleCloseTab(sessionId, { preventDefault: () => {}, stopPropagation: () => {} } as React.MouseEvent),
      },
    ];
  };

  const handleSplitSessionInDirection = async (sessionId: string, direction: 'row' | 'column', position: 'before' | 'after') => {
    const tab = tabs.find(t => t.sessionId === sessionId);
    if (!tab) return;

    const currentLayout = useSessionStore.getState().layout;
    const layoutSessions = currentLayout ? collectLayoutSessions(currentLayout) : [];

    // Find a background tab to use
    const backgroundTabs = tabs.filter(t => !layoutSessions.includes(t.sessionId) && t.sessionId !== sessionId);

    if (backgroundTabs.length > 0) {
      // Use existing background tab
      const bgSessionId = backgroundTabs[0].sessionId;

      if (layoutSessions.includes(sessionId)) {
        // Session is in layout, split from it
        splitWithSession(sessionId, bgSessionId, direction, position);
      } else {
        // Session not in layout, create new split
        const newLayout: any = {
          id: `n${Date.now()}`,
          type: 'split',
          direction,
          children: position === 'before'
            ? [
                { id: `n${Date.now()}_1`, type: 'leaf', sessionId: bgSessionId },
                { id: `n${Date.now()}_2`, type: 'leaf', sessionId: sessionId }
              ]
            : [
                { id: `n${Date.now()}_1`, type: 'leaf', sessionId: sessionId },
                { id: `n${Date.now()}_2`, type: 'leaf', sessionId: bgSessionId }
              ],
          sizes: [0.5, 0.5]
        };
        useSessionStore.setState({ layout: newLayout, activeSessionId: bgSessionId });
      }
    } else {
      // No background tabs - create new session
      try {
        const newSessionId = await sshConnect(tab.info as any);
        addSession(newSessionId, `${tab.displayName} (${tabs.length + 1})`);

        setTimeout(() => {
          const currentLayout = useSessionStore.getState().layout;
          const layoutSessions = currentLayout ? collectLayoutSessions(currentLayout) : [];

          if (layoutSessions.includes(sessionId)) {
            splitWithSession(sessionId, newSessionId, direction, position);
          } else {
            const newLayout: any = {
              id: `n${Date.now()}`,
              type: 'split',
              direction,
              children: position === 'before'
                ? [
                    { id: `n${Date.now()}_1`, type: 'leaf', sessionId: newSessionId },
                    { id: `n${Date.now()}_2`, type: 'leaf', sessionId: sessionId }
                  ]
                : [
                    { id: `n${Date.now()}_1`, type: 'leaf', sessionId: sessionId },
                    { id: `n${Date.now()}_2`, type: 'leaf', sessionId: newSessionId }
                  ],
              sizes: [0.5, 0.5]
            };
            useSessionStore.setState({ layout: newLayout, activeSessionId: newSessionId });
          }
        }, 150);
      } catch (err) {
        console.error('Failed to create new session:', err);
      }
    }
  };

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
      overflow: 'hidden',
      position: 'relative',
    }}>
      {/* Animated HUD background */}
      <div className="hud-backdrop">
        <div className="hud-blob b1" />
        <div className="hud-blob b2" />
        <div className="hud-blob b3" />
      </div>
      <div className="hud-scanlines" />

      <TopBar />
      <div style={{
        flex: 1,
        display: 'flex',
        overflow: 'hidden',
        position: 'relative',
        zIndex: 1,
      }}>
        {/* Left Activity Bar */}
        <div style={{
          width: '56px',
          background: 'linear-gradient(180deg, rgba(0, 240, 255, 0.06) 0%, rgba(168, 85, 247, 0.06) 100%)',
          borderRight: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          padding: '12px 0',
          gap: '8px',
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
            overflow: 'hidden',
            position: 'relative'
          }}>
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

        {/* Main Content */}
        <div style={{
          flex: 1,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column'
        }}>
          {/* Tab Bar */}
          {(tabs.length > 0 || fileTabs.length > 0) && (
            <div style={{
              display: 'flex',
              backgroundColor: 'var(--bg-secondary)',
              borderBottom: '1px solid var(--border-color)',
              overflowX: 'auto',
              overflowY: 'hidden',
            }}>
              {/* Terminal Tabs */}
              {tabs.map((tab) => {
                const isActive = activeSessionId === tab.sessionId && !activeFileTabId;
                return (
                <div
                  key={tab.sessionId}
                  draggable
                  onDragStart={(e: React.DragEvent) => {
                    // Track the dragged session in the store; WKWebView hides
                    // custom dataTransfer types during dragover, so the drop
                    // zones can't read them there. Still set dataTransfer so the
                    // OS treats this as a valid drag.
                    e.dataTransfer.setData('text/plain', tab.sessionId);
                    e.dataTransfer.effectAllowed = 'move';
                    setDraggingSession(tab.sessionId);
                  }}
                  onDragEnd={() => setDraggingSession(null)}
                  onClick={() => {
                    // focusSession syncs the split layout to this session; a
                    // plain setActiveSession would only move the highlight and
                    // leave the previous session's terminal on screen.
                    focusSession(tab.sessionId);
                    setActiveFileTab(null);
                  }}
                  onDoubleClick={() => handleDuplicateSession(tab.sessionId)}
                  onContextMenu={(e) => handleContextMenu(e, tab.sessionId)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 16px',
                    cursor: 'pointer',
                    backgroundColor: isActive ? 'var(--bg-primary)' : 'transparent',
                    borderRight: '1px solid var(--border-color)',
                    borderBottom: isActive
                      ? '2px solid var(--accent-color)'
                      : '2px solid transparent',
                    boxShadow: isActive ? 'inset 0 -8px 16px -12px var(--glow-accent)' : 'none',
                    minWidth: '150px',
                    maxWidth: '200px',
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = 'var(--hover-bg)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                    }
                  }}
                >
                  <span style={{
                    color: isActive ? 'var(--accent-color)' : 'var(--text-secondary)',
                    display: 'flex',
                  }}>
                    <Icon name="VscTerminal" size={14} />
                  </span>
                  <span style={{
                    flex: 1,
                    fontSize: '13px',
                    fontWeight: isActive ? 600 : 400,
                    color: 'var(--text-primary)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}>
                    {tab.displayName}
                  </span>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleCloseTab(tab.sessionId, e);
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
                      e.currentTarget.style.backgroundColor = 'var(--neon-pink)';
                      e.currentTarget.style.color = 'white';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.color = 'var(--text-secondary)';
                    }}
                  >
                    ✕
                  </button>
                </div>
                );
              })}

              {/* File Tabs */}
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
                    borderBottom: isActive
                      ? '2px solid var(--accent-color)'
                      : '2px solid transparent',
                    boxShadow: isActive ? 'inset 0 -8px 16px -12px var(--glow-accent)' : 'none',
                    minWidth: '150px',
                    maxWidth: '200px',
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = 'var(--hover-bg)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                    }
                  }}
                >
                  <span style={{
                    color: isActive ? 'var(--accent-color)' : 'var(--text-secondary)',
                    display: 'flex',
                  }}>
                    <Icon name="VscFile" size={14} />
                  </span>
                  <span style={{
                    flex: 1,
                    fontSize: '13px',
                    fontWeight: isActive ? 600 : 400,
                    color: 'var(--text-primary)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}>
                    {fileTab.fileName}
                  </span>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      removeFileTab(fileTab.id);
                    }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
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
                      e.currentTarget.style.backgroundColor = 'var(--neon-pink)';
                      e.currentTarget.style.color = 'white';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.color = 'var(--text-secondary)';
                    }}
                  >
                    ✕
                  </button>
                </motion.div>
                );
              })}
            </div>
          )}

          {/* Terminal Content */}
          <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
            {/* Persistent terminals live in TerminalHost and are portaled into
                the drag-resizable split layout. They stay mounted (SSH alive)
                even while a file tab is shown on top. */}
            {tabs.length > 0 && <TerminalHost hidden={!!activeFileTabId} />}

            {/* File viewers overlay on top of the terminals when active. */}
            {fileTabs.map((fileTab) => (
              <div
                key={fileTab.id}
                style={{
                  width: '100%',
                  height: '100%',
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  display: activeFileTabId === fileTab.id ? 'flex' : 'none',
                  flexDirection: 'column',
                }}
              >
                <FileViewer
                  sessionId={fileTab.sessionId}
                  filePath={fileTab.filePath}
                  fileName={fileTab.fileName}
                  onClose={() => removeFileTab(fileTab.id)}
                />
              </div>
            ))}

            {/* Empty state when there is nothing to show. */}
            {tabs.length === 0 && fileTabs.length === 0 && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '100%',
                  color: 'var(--text-secondary)',
                  fontSize: '14px',
                  gap: '20px'
                }}
              >
                <div
                  style={{
                    width: '96px',
                    height: '96px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid var(--accent-color)',
                    background: 'radial-gradient(circle, rgba(0,240,255,0.08), transparent)',
                    color: 'var(--accent-color)',
                    boxShadow: '0 0 30px var(--glow-accent)',
                  }}
                >
                  <Icon name="VscTerminal" size={44} />
                </div>
                <div
                  className="gradient-text"
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '20px',
                    fontWeight: 700,
                    letterSpacing: '2px',
                  }}
                >
                  NO ACTIVE SESSION
                </div>
                <div style={{ fontFamily: 'var(--font-hud)', letterSpacing: '1px' }}>
                  Create a new SSH session to get started
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', opacity: 0.7 }}>
                  Click the + button in the Sessions panel
                </div>
              </motion.div>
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
              position: 'relative'
            }}>
              <ResizeHandle
                direction="vertical"
                onResize={(delta) => {
                  const newHeight = Math.max(100, Math.min(500, bottomPanelHeight - delta));
                  setBottomPanelHeight(newHeight);
                }}
                style={{ top: '-2px' }}
              />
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
            overflow: 'hidden',
            position: 'relative'
          }}>
            <ResizeHandle
              direction="horizontal"
              onResize={(delta) => {
                const newWidth = Math.max(250, Math.min(600, rightSidebarWidth - delta));
                setRightSidebarWidth(newWidth);
              }}
              style={{ left: '-2px' }}
            />
            <AIAssistant />
          </div>
        )}
      </div>

      {/* Keyboard Shortcuts Modal */}
      <AnimatePresence>
        {showShortcuts && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(3, 9, 22, 0.7)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
            }}
            onClick={() => setShowShortcuts(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 20 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              className="hud-corners"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                border: '1px solid var(--accent-color)',
                boxShadow: '0 0 30px var(--glow-accent)',
                borderRadius: '10px',
                padding: '24px',
                maxWidth: '500px',
                width: '90%',
                position: 'relative',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2
                className="gradient-text"
                style={{
                  margin: '0 0 16px 0',
                  fontSize: '18px',
                  fontWeight: 700,
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '1px',
                }}
              >
                KEYBOARD SHORTCUTS
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {Object.values(DEFAULT_KEY_BINDINGS).map((binding, index) => (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.04, duration: 0.25 }}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px',
                      backgroundColor: 'var(--bg-tertiary)',
                      borderRadius: '4px',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    <span style={{ fontSize: '13px' }}>{binding.description}</span>
                    <kbd
                      style={{
                        padding: '4px 8px',
                        backgroundColor: 'var(--bg-primary)',
                        border: '1px solid var(--accent-color)',
                        borderRadius: '4px',
                        fontSize: '12px',
                        fontFamily: 'var(--font-mono)',
                        color: 'var(--accent-color)',
                      }}
                    >
                      {('ctrlKey' in binding && binding.ctrlKey) ? 'Ctrl+' : ''}
                      {('metaKey' in binding && binding.metaKey) ? 'Cmd+' : ''}
                      {('shiftKey' in binding && binding.shiftKey) ? 'Shift+' : ''}
                      {('altKey' in binding && binding.altKey) ? 'Alt+' : ''}
                      {binding.key.toUpperCase()}
                    </kbd>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Context Menu */}
      <ContextMenu
        isOpen={contextMenu.isOpen}
        x={contextMenu.x}
        y={contextMenu.y}
        items={contextMenu.sessionId ? getContextMenuItems(contextMenu.sessionId) : []}
        onClose={() => setContextMenu({ isOpen: false, x: 0, y: 0, sessionId: null })}
      />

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
    <motion.button
      onClick={onClick}
      title={tooltip}
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ x: active ? 0 : 4 }}
      whileTap={{ scale: 0.9 }}
      style={{
        width: '40px',
        height: '40px',
        margin: '0 auto',
        background: active
          ? 'linear-gradient(135deg, rgba(0, 240, 255, 0.3), rgba(168, 85, 247, 0.3))'
          : 'transparent',
        border: active ? '1px solid rgba(0, 240, 255, 0.5)' : '1px solid transparent',
        borderRadius: '8px',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: active ? 'var(--accent-color)' : 'var(--text-secondary)',
        transition: 'background 0.3s var(--ease-hud), border-color 0.3s var(--ease-hud), color 0.3s var(--ease-hud)',
        position: 'relative',
        boxShadow: active ? '0 0 15px var(--glow-accent)' : 'none',
      }}
      onMouseEnter={(e) => {
        if (!active) {
          e.currentTarget.style.background = 'var(--hover-bg)';
          e.currentTarget.style.borderColor = 'rgba(0, 240, 255, 0.25)';
          e.currentTarget.style.color = 'var(--accent-color)';
        }
      }}
      onMouseLeave={(e) => {
        if (!active) {
          e.currentTarget.style.background = 'transparent';
          e.currentTarget.style.borderColor = 'transparent';
          e.currentTarget.style.color = 'var(--text-secondary)';
        }
      }}
    >
      <Icon name={icon} size={20} />
    </motion.button>
  );
};

export default App;
