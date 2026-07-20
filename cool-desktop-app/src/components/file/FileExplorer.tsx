import React, { useState, useEffect, useCallback } from 'react';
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

  // ── Upload state ────────────────────────────────────────────────────────
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);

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
      if (activeSessionId) {
        addFileTab(activeSessionId, file.path, file.name);
      }
    }
  };

  // ── Upload: drop local files onto File Explorer ─────────────────────────

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types.includes('Files')) {
      e.dataTransfer.dropEffect = 'copy';
      setIsDragOver(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false);
    }
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    if (!activeSessionId || !currentPath) return;

    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length === 0) return;

    setUploading(true);
    let completed = 0;

    for (const file of droppedFiles) {
      setUploadProgress(`Uploading ${file.name} (${completed + 1}/${droppedFiles.length})…`);

      try {
        // Read file as base64
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = reader.result as string;
            const idx = result.indexOf(',');
            resolve(idx >= 0 ? result.slice(idx + 1) : result);
          };
          reader.onerror = () => reject(new Error('Failed to read file'));
          reader.readAsDataURL(file);
        });

        const remotePath = currentPath === '/'
          ? `/${file.name}`
          : `${currentPath}/${file.name}`;

        await invoke('write_remote_file', {
          sessionId: activeSessionId,
          path: remotePath,
          content: base64,
        });
        completed++;
      } catch (err) {
        console.error(`Failed to upload ${file.name}:`, err);
        setError(`Upload failed: ${file.name} — ${err instanceof Error ? err.message : String(err)}`);
        break;
      }
    }

    setUploading(false);
    setUploadProgress('');
    loadFiles(currentPath);
  }, [activeSessionId, currentPath]);

  // ── Download: drag file entry out to desktop ────────────────────────────

  const handleFileDragStart = useCallback(async (e: React.DragEvent, file: FileItem) => {
    if (file.is_directory || file.name === '..') {
      e.preventDefault();
      return;
    }
    if (!activeSessionId) {
      e.preventDefault();
      return;
    }

    // Cancel the browser's default drag — we use native OS drag via Tauri
    e.preventDefault();
    e.stopPropagation();

    // Create a ghost drag image
    const ghost = document.createElement('div');
    ghost.textContent = `📄 ${file.name}`;
    ghost.style.cssText = `
      position: fixed;
      top: -1000px;
      left: -1000px;
      padding: 6px 12px;
      background: var(--bg-secondary);
      color: var(--text-primary);
      font-size: 13px;
      font-family: var(--font-hud);
      border: 1px solid var(--accent-color);
      border-radius: 6px;
      box-shadow: 0 0 12px var(--glow-accent);
      white-space: nowrap;
      z-index: 99999;
    `;
    document.body.appendChild(ghost);
    e.dataTransfer.setDragImage(ghost, 0, 0);
    setTimeout(() => document.body.removeChild(ghost), 100);

    try {
      await invoke<string>('start_file_drag', {
        sessionId: activeSessionId,
        filePath: file.path,
        fileName: file.name,
        fileSize: file.size,
      });
    } catch (err) {
      console.error('Download drag failed:', err);
      setError(`Download failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [activeSessionId]);

  const formatSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragEnter={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        height: '100%',
        backgroundColor: isDragOver
          ? 'rgba(0, 240, 255, 0.06)'
          : 'var(--bg-secondary)',
        display: 'flex',
        flexDirection: 'column',
        border: isDragOver
          ? '2px dashed var(--accent-color)'
          : '2px solid transparent',
        transition: 'background-color 0.2s, border-color 0.2s',
        position: 'relative',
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

      {/* Upload progress indicator */}
      {uploading && (
        <div style={{
          padding: '6px 12px',
          backgroundColor: 'rgba(0, 240, 255, 0.1)',
          color: 'var(--accent-color)',
          fontSize: '11px',
          fontFamily: 'var(--font-hud)',
          borderBottom: '1px solid var(--border-color)',
        }}>
          {uploadProgress}
        </div>
      )}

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
            const isDraggable = !file.is_directory && file.name !== '..';

            return (
              <div
                key={index}
                draggable={isDraggable}
                onDragStart={isDraggable ? (e) => handleFileDragStart(e, file) : undefined}
                onClick={() => handleFileClick(file)}
                style={{
                  padding: '8px 12px',
                  borderBottom: '1px solid var(--border-color)',
                  cursor: isDraggable ? 'grab' : 'pointer',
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
