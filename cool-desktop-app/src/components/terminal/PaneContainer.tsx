import React, { useState, useRef } from 'react';
import { useSessionStore } from '../../stores/sessionStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { invoke } from '@tauri-apps/api/core';

// 主题颜色配置
const THEME_COLORS = {
  default: {
    tabBarBg: '#1A1E1B',
    activeTabBg: '#2A2F2B',
    inactiveTabBg: '#1F2421',
    activeTabText: '#F7F4EF',
    inactiveTabText: '#8A8F8B',
    border: '#58a6ff',
    borderSecondary: '#2A2F2B',
  },
  gryffindor: {
    tabBarBg: '#2A1515',
    activeTabBg: '#3D1F1F',
    inactiveTabBg: '#2F1818',
    activeTabText: '#FFD700',
    inactiveTabText: '#B8968C',
    border: '#d41a2c',
    borderSecondary: '#3D1F1F',
  },
  ravenclaw: {
    tabBarBg: '#0A1428',
    activeTabBg: '#152540',
    inactiveTabBg: '#0F1A30',
    activeTabText: '#C4A960',
    inactiveTabText: '#7A8FA8',
    border: '#0d2a5c',
    borderSecondary: '#152540',
  },
  hufflepuff: {
    tabBarBg: '#2A2310',
    activeTabBg: '#3D3418',
    inactiveTabBg: '#2F2814',
    activeTabText: '#FFC706',
    inactiveTabText: '#A89968',
    border: '#ffc706',
    borderSecondary: '#3D3418',
  },
  slytherin: {
    tabBarBg: '#0F1F15',
    activeTabBg: '#1A2F20',
    inactiveTabBg: '#14241A',
    activeTabText: '#AAAAAA',
    inactiveTabText: '#7A8A7F',
    border: '#1a592c',
    borderSecondary: '#1A2F20',
  },
};

interface PaneContainerProps {
  paneId: string;
}

const PaneContainer: React.FC<PaneContainerProps> = ({ paneId }) => {
  const pane = useSessionStore((state) => state.panes.get(paneId));
  const activePaneId = useSessionStore((state) => state.activePaneId);
  const setActiveTabInPane = useSessionStore((state) => state.setActiveTabInPane);
  const removeTabFromPane = useSessionStore((state) => state.removeTabFromPane);
  const splitPane = useSessionStore((state) => state.splitPane);
  const setActivePane = useSessionStore((state) => state.setActivePane);
  const registerSession = useSessionStore((state) => state.registerSession);
  const setDraggingTab = useSessionStore((state) => state.setDraggingTab);
  const draggingTabId = useSessionStore((state) => state.draggingTabId);
  const moveTabBetweenPanes = useSessionStore((state) => state.moveTabBetweenPanes);
  const theme = useSettingsStore((state) => state.theme);

  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; tabId?: string } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // 获取当前主题的颜色
  const colors = THEME_COLORS[theme.preset] || THEME_COLORS.default;

  if (!pane) {
    return <div>Pane not found: {paneId}</div>;
  }

  const isActive = activePaneId === paneId;
  const activeTab = pane.tabs.find((t) => t.tabId === pane.activeTabId);

  // 点击标签
  const handleTabClick = (tabId: string) => {
    setActiveTabInPane(paneId, tabId);
  };

  // 关闭标签
  const handleCloseTab = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation();
    const tab = pane.tabs.find((t) => t.tabId === tabId);
    if (tab) {
      // 断开 SSH 连接
      invoke('ssh_disconnect', { sessionId: tab.sessionId }).catch(console.error);
    }
    removeTabFromPane(paneId, tabId);
  };

  // 右键菜单
  const handleContextMenu = (e: React.MouseEvent, tabId?: string) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, tabId });
  };

  // 分屏操作
  const handleSplit = async (direction: 'row' | 'column', position: 'before' | 'after') => {
    setContextMenu(null);

    if (!activeTab || !activeTab.config) {
      console.error('No active tab or config to duplicate');
      return;
    }

    try {
      // 创建新的 SSH 连接
      const newSessionId = await invoke<string>('ssh_connect', { config: activeTab.config });

      // 注册 session
      registerSession(newSessionId, activeTab.info, activeTab.config);

      // 分屏并在新窗格中添加标签
      splitPane(paneId, direction, position, newSessionId);
    } catch (error) {
      console.error('Failed to create new session for split:', error);
    }
  };

  // 拖放标签
  const handleDragStart = (e: React.DragEvent, tabId: string) => {
    setDraggingTab(tabId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEnd = () => {
    setDraggingTab(null);
    setIsDragOver(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!draggingTabId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    if (!draggingTabId) return;

    // 找到被拖动标签所在的 pane
    const allPanes = useSessionStore.getState().panes;
    let fromPaneId: string | null = null;

    for (const [pid, p] of allPanes.entries()) {
      if (p.tabs.some((t) => t.tabId === draggingTabId)) {
        fromPaneId = pid;
        break;
      }
    }

    if (fromPaneId && fromPaneId !== paneId) {
      moveTabBetweenPanes(draggingTabId, fromPaneId, paneId);
    }

    setDraggingTab(null);
  };

  // 点击窗格使其活跃
  const handlePaneClick = () => {
    if (!isActive) {
      setActivePane(paneId);
    }
  };

  return (
    <div
      ref={containerRef}
      onClick={handlePaneClick}
      onContextMenu={(e) => handleContextMenu(e)}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#FBF9F5',
        border: isActive ? '2px solid #C4612F' : '1px solid #E7E1D7',
        borderRadius: '8px',
        overflow: 'hidden',
        position: 'relative',
        boxShadow: isDragOver ? '0 0 0 3px rgba(196, 97, 47, 0.3)' : undefined,
        transition: 'border-color 0.2s, box-shadow 0.2s',
      }}
    >
      {/* 标签栏 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          padding: '8px',
          borderBottom: `1px solid ${colors.borderSecondary}`,
          backgroundColor: colors.tabBarBg,
          minHeight: '40px',
          flexShrink: 0,
          flexWrap: 'nowrap',
          overflowX: 'auto',
          overflowY: 'hidden',
        }}
      >
        {pane.tabs.map((tab) => (
          <div
            key={tab.tabId}
            draggable
            onDragStart={(e) => handleDragStart(e, tab.tabId)}
            onDragEnd={handleDragEnd}
            onClick={() => handleTabClick(tab.tabId)}
            onContextMenu={(e) => handleContextMenu(e, tab.tabId)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 12px',
              backgroundColor: tab.tabId === pane.activeTabId ? colors.activeTabBg : colors.inactiveTabBg,
              border: tab.tabId === pane.activeTabId ? `1px solid ${colors.border}` : `1px solid ${colors.borderSecondary}`,
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '13px',
              fontFamily: 'Inter, sans-serif',
              fontWeight: tab.tabId === pane.activeTabId ? 500 : 400,
              color: tab.tabId === pane.activeTabId ? colors.activeTabText : colors.inactiveTabText,
              transition: 'all 0.2s',
              userSelect: 'none',
            }}
            onMouseEnter={(e) => {
              if (tab.tabId !== pane.activeTabId) {
                (e.currentTarget as HTMLDivElement).style.backgroundColor = colors.activeTabBg;
                (e.currentTarget as HTMLDivElement).style.color = colors.activeTabText;
                (e.currentTarget as HTMLDivElement).style.opacity = '0.8';
              }
            }}
            onMouseLeave={(e) => {
              if (tab.tabId !== pane.activeTabId) {
                (e.currentTarget as HTMLDivElement).style.backgroundColor = colors.inactiveTabBg;
                (e.currentTarget as HTMLDivElement).style.color = colors.inactiveTabText;
                (e.currentTarget as HTMLDivElement).style.opacity = '1';
              }
            }}
          >
            <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {tab.displayName}
            </span>
            <button
              onClick={(e) => handleCloseTab(e, tab.tabId)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '2px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: tab.tabId === pane.activeTabId ? colors.activeTabText : colors.inactiveTabText,
                fontSize: '16px',
                lineHeight: 1,
                opacity: 0.7,
              }}
              onMouseEnter={(e) => {
                (e.target as HTMLButtonElement).style.color = colors.border;
                (e.target as HTMLButtonElement).style.opacity = '1';
              }}
              onMouseLeave={(e) => {
                (e.target as HTMLButtonElement).style.color = tab.tabId === pane.activeTabId ? colors.activeTabText : colors.inactiveTabText;
                (e.target as HTMLButtonElement).style.opacity = '0.7';
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      {/* 终端显示区域 */}
      <div
        id={`terminal-slot-${paneId}`}
        style={{
          flex: 1,
          overflow: 'hidden',
          position: 'relative',
          backgroundColor: '#1F2421',
        }}
      />

      {/* 右键菜单 */}
      {contextMenu && (
        <>
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 999,
            }}
            onClick={() => setContextMenu(null)}
          />
          <div
            style={{
              position: 'fixed',
              top: contextMenu.y,
              left: contextMenu.x,
              backgroundColor: '#FFFFFF',
              border: '1px solid #E7E1D7',
              borderRadius: '8px',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
              padding: '8px 0',
              minWidth: '180px',
              zIndex: 1000,
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
            }}
          >
            <div
              onClick={() => handleSplit('row', 'after')}
              style={{
                padding: '8px 16px',
                cursor: 'pointer',
                color: '#1F2421',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLDivElement).style.backgroundColor = '#F2E3D6';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLDivElement).style.backgroundColor = 'transparent';
              }}
            >
              Split Right
            </div>
            <div
              onClick={() => handleSplit('row', 'before')}
              style={{
                padding: '8px 16px',
                cursor: 'pointer',
                color: '#1F2421',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLDivElement).style.backgroundColor = '#F2E3D6';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLDivElement).style.backgroundColor = 'transparent';
              }}
            >
              Split Left
            </div>
            <div
              onClick={() => handleSplit('column', 'after')}
              style={{
                padding: '8px 16px',
                cursor: 'pointer',
                color: '#1F2421',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLDivElement).style.backgroundColor = '#F2E3D6';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLDivElement).style.backgroundColor = 'transparent';
              }}
            >
              Split Down
            </div>
            <div
              onClick={() => handleSplit('column', 'before')}
              style={{
                padding: '8px 16px',
                cursor: 'pointer',
                color: '#1F2421',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLDivElement).style.backgroundColor = '#F2E3D6';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLDivElement).style.backgroundColor = 'transparent';
              }}
            >
              Split Up
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default PaneContainer;
