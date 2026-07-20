import React, { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useSessionStore } from '../../stores/sessionStore';
import { useFileTabStore } from '../../stores/fileTabStore';
import { getFileTypeStyle } from '../../utils/fileColors';

interface FileItem {
  name: string;
  path: string;
  is_directory: boolean;
  size: number;
  modified?: string;
  permissions?: string;
}

export const FileExplorer: React.FC = () => {
  const [currentPath, setCurrentPath] = useState('');
  const [pathInput, setPathInput] = useState('');
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeSessionId = useSessionStore((state) => state.getActiveSession());
  const addFileTab = useFileTabStore((state) => state.addFileTab);

  const loadFiles = async (path: string) => {
    if (!activeSessionId) {
      setError('No active SSH session');
      setFiles([]);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      console.log(`Loading files from: ${path} for session: ${activeSessionId}`);
      const result = await invoke<FileItem[]>('list_remote_files', {
        sessionId: activeSessionId,
        path: path,
      });
      console.log('Files loaded:', result.length, 'items');
      setFiles(result);
      setCurrentPath(path);
      setPathInput(path);
    } catch (err) {
      console.error('Failed to load files:', err);
      setError(err instanceof Error ? err.message : String(err));
      setFiles([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeSessionId) {
      loadFiles('~');
    } else {
      setFiles([]);
      setCurrentPath('');
      setPathInput('');
      setError(null);
    }
  }, [activeSessionId]);

  const handleFileClick = (file: FileItem) => {
    if (file.is_directory) {
      loadFiles(file.path);
    } else {
      // Open file in a new tab
      if (activeSessionId) {
        addFileTab(activeSessionId, file.path, file.name);
      }
    }
  };

  const formatSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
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
        <h3 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 600 }}>
          File Explorer
        </h3>
        <input
          type="text"
          value={pathInput}
          onChange={(e) => setPathInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const target = pathInput.trim();
              if (target) {
                loadFiles(target);
              }
            } else if (e.key === 'Escape') {
              setPathInput(currentPath);
              e.currentTarget.blur();
            }
          }}
          onBlur={() => setPathInput(currentPath)}
          spellCheck={false}
          placeholder="Enter path and press Enter"
          disabled={!activeSessionId}
          style={{
            width: '100%',
            padding: '6px 8px',
            backgroundColor: 'var(--bg-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '4px',
            fontSize: '11px',
            fontFamily: 'monospace',
            color: 'var(--text-primary)',
            outline: 'none',
            boxSizing: 'border-box',
          }}
        />
      </div>

      <div style={{ flex: 1, overflow: 'auto' }}>
        {!activeSessionId ? (
          <div
            style={{
              padding: '20px',
              textAlign: 'center',
              color: 'var(--text-secondary)',
              fontSize: '12px',
            }}
          >
            No active SSH session
          </div>
        ) : loading ? (
          <div
            style={{
              padding: '20px',
              textAlign: 'center',
              color: 'var(--text-secondary)',
              fontSize: '12px',
            }}
          >
            Loading...
          </div>
        ) : error ? (
          <div
            style={{
              padding: '20px',
              textAlign: 'center',
              color: '#ff4444',
              fontSize: '12px',
            }}
          >
            {error}
          </div>
        ) : files.length === 0 ? (
          <div
            style={{
              padding: '20px',
              textAlign: 'center',
              color: 'var(--text-secondary)',
              fontSize: '12px',
            }}
          >
            Empty directory
          </div>
        ) : (
          files.map((file, index) => {
            const style = getFileTypeStyle(file.name, file.is_directory, file.permissions);

            return (
              <div
                key={index}
                onClick={() => handleFileClick(file)}
                style={{
                  padding: '8px 12px',
                  borderBottom: '1px solid var(--border-color)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '12px',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                <span style={{ fontSize: '16px' }}>
                  {style.icon}
                </span>
                <div style={{ flex: 1, overflow: 'hidden' }}>
                  <div style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    fontWeight: file.name === '..' ? 600 : 400,
                    color: style.color,
                  }}>
                    {file.name}
                  </div>
                  {!file.is_directory && (
                    <div style={{
                      fontSize: '10px',
                      color: 'var(--text-secondary)',
                      marginTop: '2px',
                    }}>
                      {formatSize(file.size)}
                    </div>
                  )}
                </div>
                {file.permissions && (
                  <div style={{
                    fontSize: '10px',
                    color: 'var(--text-secondary)',
                    fontFamily: 'monospace',
                  }}>
                    {file.permissions}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default FileExplorer;
