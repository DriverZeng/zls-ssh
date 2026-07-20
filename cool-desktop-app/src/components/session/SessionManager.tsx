import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { SessionDialog } from './SessionDialog';
import { Icon } from '../common/Icon';
import { useSessionStore } from '../../stores/sessionStore';
import { sshConnect, type SshConfig } from '../../utils/ssh';

interface SavedSession {
  id: string;
  name: string;
  config: SshConfig;
  folder?: string;
}

interface Folder {
  id: string;
  name: string;
  sessions: SavedSession[];
}

export const SessionManager: React.FC = () => {
  const { registerSession, addTab } = useSessionStore();
  const [showDialog, setShowDialog] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set(['default']));
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('default');
  // Folder pending deletion confirmation. Native confirm() is disabled in the
  // Tauri webview, so we use an inline two-step confirm instead.
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<string | null>(null);
  // Drag and drop state
  const [draggedSession, setDraggedSession] = useState<{ sessionId: string; folderId: string } | null>(null);
  const [dropTargetFolder, setDropTargetFolder] = useState<string | null>(null);

  // Load saved sessions from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('ssh_sessions');
    if (saved) {
      try {
        setFolders(JSON.parse(saved));
      } catch (e) {
        console.error('Failed to load saved sessions:', e);
      }
    } else {
      // Initialize with default folder
      setFolders([{ id: 'default', name: 'My Sessions', sessions: [] }]);
    }
  }, []);

  const saveToStorage = (newFolders: Folder[]) => {
    setFolders(newFolders);
    localStorage.setItem('ssh_sessions', JSON.stringify(newFolders));
  };

  const handleSaveSession = async (config: SshConfig, saveName?: string) => {
    // If a name is provided, just save the session without connecting (like Xshell)
    if (saveName) {
      const newSession: SavedSession = {
        id: Date.now().toString(),
        name: saveName,
        config,
        folder: selectedFolder,
      };

      const newFolders = folders.map((folder) => {
        if (folder.id === selectedFolder) {
          return { ...folder, sessions: [...folder.sessions, newSession] };
        }
        return folder;
      });
      saveToStorage(newFolders);
      setShowDialog(false);
      return;
    }

    // Otherwise, connect immediately (quick connect without saving)
    setConnecting(true);
    setError(null);

    try {
      const sessionId = await sshConnect(config);

      // Register session in global registry
      registerSession(sessionId, {
        session_id: sessionId,
        host: config.host,
        port: config.port,
        username: config.username,
        connected: true,
      }, config);

      // Create a new tab for this session
      addTab(sessionId, `${config.username}@${config.host}`);
      setShowDialog(false);
    } catch (err) {
      setError(`Failed to connect: ${err}`);
      console.error('Connection error:', err);
    } finally {
      setConnecting(false);
    }
  };

  const handleConnectSaved = async (session: SavedSession) => {
    // Prevent multiple simultaneous connections
    if (connecting) {
      console.log('Already connecting, ignoring click');
      return;
    }

    setConnecting(true);
    setError(null);

    try {
      console.log('Connecting to:', session.name);
      const sessionId = await sshConnect(session.config);

      // Register session in global registry
      registerSession(sessionId, {
        session_id: sessionId,
        host: session.config.host,
        port: session.config.port,
        username: session.config.username,
        connected: true,
      }, session.config);

      // Create a new tab for this session
      addTab(sessionId, session.name);
      console.log('Connected successfully:', sessionId);
    } catch (err) {
      setError(`Failed to connect: ${err}`);
      console.error('Connection error:', err);
    } finally {
      setConnecting(false);
    }
  };

  const handleDeleteSession = (folderId: string, sessionId: string) => {
    const newFolders = folders.map((folder) => {
      if (folder.id === folderId) {
        return {
          ...folder,
          sessions: folder.sessions.filter((s) => s.id !== sessionId),
        };
      }
      return folder;
    });
    saveToStorage(newFolders);
  };

  const toggleFolder = (folderId: string) => {
    const newExpanded = new Set(expandedFolders);
    if (newExpanded.has(folderId)) {
      newExpanded.delete(folderId);
    } else {
      newExpanded.add(folderId);
    }
    setExpandedFolders(newExpanded);
  };

  const handleCreateFolder = () => {
    const newFolder: Folder = {
      id: Date.now().toString(),
      name: 'New Folder',
      sessions: [],
    };
    const newFolders = [...folders, newFolder];
    saveToStorage(newFolders);
    setExpandedFolders(new Set([...expandedFolders, newFolder.id]));
    setEditingFolderId(newFolder.id);
    setEditingFolderName('New Folder');
  };

  const handleRenameFolder = (folderId: string, newName: string) => {
    if (!newName.trim()) return;
    const newFolders = folders.map((folder) => {
      if (folder.id === folderId) {
        return { ...folder, name: newName.trim() };
      }
      return folder;
    });
    saveToStorage(newFolders);
    setEditingFolderId(null);
  };

  const handleDeleteFolder = (folderId: string) => {
    if (folderId === 'default') return; // Don't delete default folder
    const newFolders = folders.filter((f) => f.id !== folderId);
    saveToStorage(newFolders);
    setConfirmDeleteFolder(null);
  };

  const startEditingFolder = (folderId: string, currentName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingFolderId(folderId);
    setEditingFolderName(currentName);
  };

  // Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, sessionId: string, folderId: string) => {
    e.stopPropagation();
    setDraggedSession({ sessionId, folderId });
    // Set drag data for cross-window compatibility (important for Windows)
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', sessionId);
  };

  const handleDragEnd = (e: React.DragEvent) => {
    e.stopPropagation();
    setDraggedSession(null);
    setDropTargetFolder(null);
  };

  const handleDragOver = (e: React.DragEvent, folderId: string) => {
    e.preventDefault();
    e.stopPropagation();
    // Only show drop target if dragging to a different folder
    if (draggedSession && draggedSession.folderId !== folderId) {
      e.dataTransfer.dropEffect = 'move';
      setDropTargetFolder(folderId);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetFolder(null);
  };

  const handleDrop = (e: React.DragEvent, targetFolderId: string) => {
    e.preventDefault();
    e.stopPropagation();

    if (!draggedSession || draggedSession.folderId === targetFolderId) {
      setDropTargetFolder(null);
      return;
    }

    // Move session from source folder to target folder
    const sourceFolderId = draggedSession.folderId;
    const sessionId = draggedSession.sessionId;

    const newFolders = folders.map((folder) => {
      // Remove from source folder
      if (folder.id === sourceFolderId) {
        return {
          ...folder,
          sessions: folder.sessions.filter((s) => s.id !== sessionId),
        };
      }
      // Add to target folder
      if (folder.id === targetFolderId) {
        const sessionToMove = folders
          .find((f) => f.id === sourceFolderId)
          ?.sessions.find((s) => s.id === sessionId);

        if (sessionToMove) {
          return {
            ...folder,
            sessions: [...folder.sessions, { ...sessionToMove, folder: targetFolderId }],
          };
        }
      }
      return folder;
    });

    saveToStorage(newFolders);
    setDraggedSession(null);
    setDropTargetFolder(null);
  };

  return (
    <div
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-secondary)',
        borderRight: '1px solid var(--border-color)',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '16px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: '13px',
            fontWeight: 700,
            fontFamily: 'var(--font-display)',
            letterSpacing: '1.5px',
            color: 'var(--text-primary)',
          }}
        >
          SSH SESSIONS
        </h3>
        <div style={{ display: 'flex', gap: '8px' }}>
          <motion.button
            onClick={handleCreateFolder}
            disabled={connecting}
            whileHover={{ y: connecting ? 0 : -1 }}
            whileTap={{ scale: 0.92 }}
            style={{
              background: 'var(--bg-tertiary)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              width: '36px',
              height: '36px',
              cursor: connecting ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s',
              opacity: connecting ? 0.5 : 1,
            }}
            onMouseEnter={(e) => {
              if (!connecting) {
                e.currentTarget.style.boxShadow = '0 0 12px var(--glow-accent)';
                e.currentTarget.style.borderColor = 'var(--accent-color)';
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.boxShadow = 'none';
              e.currentTarget.style.borderColor = 'var(--border-color)';
            }}
            title="New Folder"
          >
            <Icon name="VscNewFolder" size={16} />
          </motion.button>
          <motion.button
            onClick={() => setShowDialog(true)}
            disabled={connecting}
            whileHover={{ y: connecting ? 0 : -1 }}
            whileTap={{ scale: 0.92 }}
            style={{
              background: 'var(--bg-tertiary)',
              color: 'var(--accent-color)',
              border: '1px solid var(--accent-color)',
              borderRadius: '8px',
              width: '36px',
              height: '36px',
              cursor: connecting ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s',
              opacity: connecting ? 0.5 : 1,
            }}
            onMouseEnter={(e) => {
              if (!connecting) {
                e.currentTarget.style.background = 'var(--hover-bg)';
                e.currentTarget.style.boxShadow = '0 0 10px var(--glow-accent)';
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'var(--bg-tertiary)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            title="New SSH Connection"
          >
            <Icon name="VscAdd" size={18} />
          </motion.button>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          style={{
            padding: '12px 16px',
            background: 'linear-gradient(90deg, var(--neon-pink), #cc0033)',
            color: 'white',
            fontSize: '12px',
            fontFamily: 'var(--font-mono)',
          }}
        >
          {error}
        </motion.div>
      )}

      {/* Saved Sessions List */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '8px',
        }}
      >
        {folders.map((folder) => (
          <div key={folder.id} style={{ marginBottom: '8px' }}>
            {/* Folder Header */}
            <div
              onDragOver={(e) => handleDragOver(e, folder.id)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, folder.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '8px 12px',
                borderRadius: '6px',
                backgroundColor: dropTargetFolder === folder.id ? 'var(--hover-bg)' : 'var(--bg-tertiary)',
                marginBottom: '4px',
                transition: 'background-color 0.2s',
                border: dropTargetFolder === folder.id ? '2px dashed var(--accent-color)' : '2px solid transparent',
              }}
            >
              <span
                onClick={() => toggleFolder(folder.id)}
                style={{ marginRight: '8px', fontSize: '12px', cursor: 'pointer' }}
              >
                {expandedFolders.has(folder.id) ? '▼' : '▶'}
              </span>

              {editingFolderId === folder.id ? (
                <input
                  type="text"
                  value={editingFolderName}
                  onChange={(e) => setEditingFolderName(e.target.value)}
                  onBlur={() => handleRenameFolder(folder.id, editingFolderName)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleRenameFolder(folder.id, editingFolderName);
                    } else if (e.key === 'Escape') {
                      setEditingFolderId(null);
                    }
                  }}
                  autoFocus
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  style={{
                    flex: 1,
                    fontSize: '13px',
                    fontWeight: 600,
                    padding: '2px 6px',
                    backgroundColor: 'var(--bg-primary)',
                    border: '1px solid var(--accent-color)',
                    borderRadius: '4px',
                    color: 'var(--text-primary)',
                    outline: 'none',
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <span
                  onClick={() => toggleFolder(folder.id)}
                  style={{
                    flex: 1,
                    fontSize: '13px',
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                  onDoubleClick={(e) => startEditingFolder(folder.id, folder.name, e)}
                >
                  <Icon name="VscFolder" size={13} />
                  {folder.name}
                </span>
              )}

              <span
                style={{
                  marginLeft: '8px',
                  fontSize: '11px',
                  color: 'var(--text-secondary)',
                }}
              >
                {folder.sessions.length}
              </span>

              {folder.id !== 'default' && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirmDeleteFolder === folder.id) {
                      handleDeleteFolder(folder.id);
                    } else {
                      setConfirmDeleteFolder(folder.id);
                    }
                  }}
                  style={{
                    background: confirmDeleteFolder === folder.id ? '#ff4444' : 'none',
                    border: 'none',
                    color: confirmDeleteFolder === folder.id ? 'white' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    fontSize: confirmDeleteFolder === folder.id ? '11px' : '14px',
                    padding: '4px 8px',
                    marginLeft: '4px',
                    borderRadius: '4px',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.2s',
                  }}
                  onMouseLeave={(e) => {
                    if (confirmDeleteFolder !== folder.id) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.color = 'var(--text-secondary)';
                    }
                    // Reset armed state when the pointer leaves without confirming
                    if (confirmDeleteFolder === folder.id) {
                      setConfirmDeleteFolder(null);
                    }
                  }}
                  onMouseEnter={(e) => {
                    if (confirmDeleteFolder !== folder.id) {
                      e.currentTarget.style.backgroundColor = '#ff4444';
                      e.currentTarget.style.color = 'white';
                    }
                  }}
                  title="Delete Folder"
                >
                  {confirmDeleteFolder === folder.id ? '确认删除?' : '✕'}
                </button>
              )}
            </div>

            {/* Sessions in Folder */}
            {expandedFolders.has(folder.id) && (
              <div style={{ paddingLeft: '12px' }}>
                {folder.sessions.length === 0 ? (
                  <div
                    style={{
                      padding: '16px',
                      fontSize: '12px',
                      color: 'var(--text-secondary)',
                      textAlign: 'center',
                    }}
                  >
                    No saved sessions
                  </div>
                ) : (
                  folder.sessions.map((session, idx) => (
                    <motion.div
                      key={session.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.04, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                      whileHover={{ x: 3 }}
                    >
                      <div
                        draggable
                        onDragStart={(e) => handleDragStart(e, session.id, folder.id)}
                        onDragEnd={handleDragEnd}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '10px 12px',
                          marginBottom: '6px',
                          borderRadius: '8px',
                          backgroundColor: 'var(--bg-tertiary)',
                          border: '1px solid var(--border-color)',
                          transition: 'border-color 0.2s, box-shadow 0.2s, background-color 0.2s',
                          cursor: draggedSession?.sessionId === session.id ? 'grabbing' : 'grab',
                          opacity: draggedSession?.sessionId === session.id ? 0.5 : 1,
                        }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = 'var(--accent-color)';
                        e.currentTarget.style.boxShadow = '0 0 14px var(--glow-accent)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = 'var(--border-color)';
                        e.currentTarget.style.boxShadow = 'none';
                      }}
                      onClick={() => handleConnectSaved(session)}
                    >
                      <span style={{ color: 'var(--accent-color)', display: 'flex' }}>
                        <Icon name="VscServerProcess" size={16} />
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: 500,
                            color: 'var(--text-primary)',
                            marginBottom: '4px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {session.name}
                        </div>
                        <div
                          style={{
                            fontSize: '11px',
                            fontFamily: 'var(--font-hud)',
                            color: 'var(--text-secondary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {session.config.username}@{session.config.host}:{session.config.port}
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSession(folder.id, session.id);
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-secondary)',
                          cursor: 'pointer',
                          fontSize: '16px',
                          padding: '4px 8px',
                          borderRadius: '4px',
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
                        title="Delete"
                      >
                        ✕
                      </button>
                    </div>
                    </motion.div>
                  ))
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Quick Connect Hint */}
      {folders.every((f) => f.sessions.length === 0) && (
        <div
          style={{
            padding: '20px',
            textAlign: 'center',
            color: 'var(--text-secondary)',
            fontSize: '13px',
            borderTop: '1px solid var(--border-color)',
          }}
        >
          <div style={{ marginBottom: '8px' }}>💡 Quick Start</div>
          <div style={{ fontSize: '12px', lineHeight: '1.6' }}>
            Click the <strong>+</strong> button to create your first SSH connection
          </div>
        </div>
      )}

      {/* Session Dialog */}
      <SessionDialog
        isOpen={showDialog}
        onClose={() => setShowDialog(false)}
        onSave={handleSaveSession}
        folders={folders.map(f => ({ id: f.id, name: f.name }))}
        selectedFolder={selectedFolder}
        onFolderChange={setSelectedFolder}
      />
    </div>
  );
};

export default SessionManager;
