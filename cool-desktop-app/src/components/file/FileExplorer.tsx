import React, { useState, useEffect, useCallback, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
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

interface TransferProgress {
  transfer_id: string;
  file_name: string;
  bytes_transferred: number;
  total_bytes: number;
  completed: boolean;
  speed_mbps: number;
}

const CHUNK_SIZE = 2 * 1024 * 1024; // 2 MB per chunk

function resolveCurrentDirectory(files: FileItem[], fallbackPath: string): string {
  const entry = files.find((f) => f.name !== '..');
  if (entry) {
    const lastSlash = entry.path.lastIndexOf('/');
    return lastSlash > 0 ? entry.path.substring(0, lastSlash) : '/';
  }
  return fallbackPath;
}

export const FileExplorer: React.FC = () => {
  const [currentPath, setCurrentPath] = useState('');
  const [pathInput, setPathInput] = useState('');
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeSessionId = useSessionStore((state) => state.getActiveSession());
  const addFileTab = useFileTabStore((state) => state.addFileTab);

  // ── Transfer state ──────────────────────────────────────────────────────
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadSpeed, setUploadSpeed] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);

  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<TransferProgress | null>(null);

  // ── Auto-sync: follow terminal cd via OSC 777 escape sequences ─────────
  const currentPathRef = useRef(currentPath);
  currentPathRef.current = currentPath;

  const startTimeRef = useRef<number>(0);

  // Drag detection: require 8px movement before triggering download drag
  const dragStartRef = useRef<{ x: number; y: number; file: FileItem } | null>(null);
  const dragTriggeredRef = useRef(false);
  // Prevent self-drop: when a download-drag is in progress, ignore internal
  // drop events so the temp file doesn't get re-uploaded to the server.
  const isDragOutActiveRef = useRef(false);

  useEffect(() => {
    if (!activeSessionId) return;

    let unlistenFn: (() => void) | undefined;
    const eventName = `ssh-output-${activeSessionId}`;
    let outputBuffer = '';

    listen<number[]>(eventName, (event) => {
      const data = new Uint8Array(event.payload);
      const text = new TextDecoder().decode(data);
      outputBuffer += text;

      // Parse OSC 777: \x1b]777;pwd;/path\x1b\\  or  \x1b]777;pwd;/path\x07
      const oscPattern = /\x1b\]777;pwd;(.+?)(?:\x1b\\|\x07)/g;
      let match: RegExpExecArray | null;
      let lastPath: string | null = null;

      while ((match = oscPattern.exec(outputBuffer)) !== null) {
        lastPath = match[1];
      }

      if (outputBuffer.length > 4096) {
        outputBuffer = outputBuffer.slice(-1024);
      }

      if (lastPath && lastPath !== currentPathRef.current) {
        loadFiles(lastPath);
      }
    }).then((fn) => {
      unlistenFn = fn;
    });

    return () => {
      unlistenFn?.();
    };
  }, [activeSessionId]);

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

      // Resolve the actual directory from file entries (handles ~ expansion)
      const resolvedDir = resolveCurrentDirectory(result, path);
      setCurrentPath(resolvedDir);
      setPathInput(resolvedDir);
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

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);

      // Ignore self-drop: if a download-drag is active, the drop comes from
      // our own native drag session delivering the temp file back to the app.
      if (isDragOutActiveRef.current) return;

      if (!activeSessionId || !currentPath) return;

      const droppedFiles = Array.from(e.dataTransfer.files);
      if (droppedFiles.length === 0) return;

      setUploading(true);
      let completed = 0;

      for (const file of droppedFiles) {
        const remotePath =
          currentPath === '/'
            ? `/${file.name}`
            : `${currentPath}/${file.name}`;

        const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
        let bytesWritten = 0;
        startTimeRef.current = Date.now();

        for (let i = 0; i < totalChunks; i++) {
          const start = i * CHUNK_SIZE;
          const end = Math.min(start + CHUNK_SIZE, file.size);
          const blob = file.slice(start, end);

          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const result = reader.result as string;
              const idx = result.indexOf(',');
              resolve(idx >= 0 ? result.slice(idx + 1) : result);
            };
            reader.onerror = () => reject(new Error('Failed to read file chunk'));
            reader.readAsDataURL(blob);
          });

          try {
            await invoke('write_remote_file', {
              sessionId: activeSessionId,
              path: remotePath,
              content: base64,
              append: i > 0, // truncate on first chunk, append on rest
            });
          } catch (err) {
            console.error(`Failed to upload chunk ${i + 1}/${totalChunks} of ${file.name}:`, err);
            setError(
              `Upload failed: ${file.name} — ${err instanceof Error ? err.message : String(err)}`
            );
            setUploading(false);
            setUploadProgress('');
            setUploadPercent(0);
            setUploadSpeed('');
            return;
          }

          bytesWritten += end - start;
          const elapsed = (Date.now() - startTimeRef.current) / 1000;
          const pct = file.size > 0 ? (bytesWritten / file.size) * 100 : 100;
          const speed = elapsed > 0 ? bytesWritten / elapsed : 0;

          setUploadPercent(pct);
          setUploadProgress(
            `${file.name} (${formatSize(bytesWritten)}/${formatSize(file.size)})`
          );
          setUploadSpeed(formatSpeed(speed));
        }

        completed++;
      }

      setUploading(false);
      setUploadProgress('');
      setUploadPercent(0);
      setUploadSpeed('');
      loadFiles(currentPath);
    },
    [activeSessionId, currentPath]
  );

  // ── Download: triggered by mousedown + mousemove > 8px threshold ──────

  const handleFileDownloadDrag = useCallback(
    async (file: FileItem) => {
      if (file.is_directory || file.name === '..') return;
      if (!activeSessionId) return;

      // Prevent self-drop re-upload during native drag-out.
      isDragOutActiveRef.current = true;

      // Await listener registration BEFORE starting the download, so
      // no progress events are lost (Tauri events are fire-and-forget).
      const eventName = `download-progress-${activeSessionId}`;
      const unlisten = await listen<TransferProgress>(eventName, (event) => {
        setDownloadProgress(event.payload);
        if (event.payload.completed) {
          setIsDownloading(false);
        } else {
          setIsDownloading(true);
        }
      });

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
      } finally {
        unlisten();
        setIsDownloading(false);
        setDownloadProgress(null);
        isDragOutActiveRef.current = false;
      }
    },
    [activeSessionId]
  );

  const formatSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  const formatSpeed = (bytesPerSec: number): string => {
    return formatSize(bytesPerSec) + '/s';
  };

  const isTransferring = uploading || isDownloading;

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
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>File Explorer</h3>
          <button
            onClick={() => currentPath && loadFiles(currentPath)}
            disabled={!activeSessionId || loading}
            title="Refresh"
            style={{
              background: 'none',
              border: 'none',
              cursor: activeSessionId && !loading ? 'pointer' : 'default',
              color: loading ? 'var(--text-secondary)' : 'var(--text-primary)',
              fontSize: '16px',
              padding: '2px 4px',
              lineHeight: 1,
              opacity: !activeSessionId ? 0.4 : 1,
              transition: 'opacity 0.15s',
            }}
          >
            ↻
          </button>
        </div>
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

      {/* Transfer progress indicator */}
      {isTransferring && (
        <div
          style={{
            padding: '8px 12px',
            backgroundColor: 'rgba(0, 240, 255, 0.08)',
            borderBottom: '1px solid var(--border-color)',
          }}
        >
          {/* Status text */}
          <div
            style={{
              fontSize: '11px',
              fontFamily: 'var(--font-hud)',
              color: 'var(--accent-color)',
              marginBottom: '4px',
              display: 'flex',
              justifyContent: 'space-between',
            }}
          >
            <span>
              {uploading
                ? `Uploading ${uploadProgress}`
                : downloadProgress
                ? `Downloading ${downloadProgress.file_name} (${formatSize(downloadProgress.bytes_transferred)}/${formatSize(downloadProgress.total_bytes)})`
                : 'Preparing...'}
            </span>
            <span>
              {uploading
                ? `${uploadPercent.toFixed(0)}%`
                : downloadProgress
                ? `${((downloadProgress.bytes_transferred / downloadProgress.total_bytes) * 100).toFixed(0)}%`
                : ''}
            </span>
          </div>
          {/* Progress bar */}
          <div
            style={{
              width: '100%',
              height: '4px',
              backgroundColor: 'var(--bg-primary)',
              borderRadius: '2px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${
                  uploading
                    ? uploadPercent
                    : downloadProgress
                    ? (downloadProgress.bytes_transferred / downloadProgress.total_bytes) * 100
                    : 0
                }%`,
                background:
                  'linear-gradient(90deg, var(--accent-color), rgba(168, 85, 247, 0.8))',
                transition: 'width 0.2s ease',
                borderRadius: '2px',
              }}
            />
          </div>
          {/* Speed */}
          {(uploadSpeed || (downloadProgress && downloadProgress.speed_mbps > 0)) && (
            <div
              style={{
                fontSize: '10px',
                color: 'var(--text-secondary)',
                fontFamily: 'var(--font-hud)',
                marginTop: '2px',
              }}
            >
              {uploading
                ? uploadSpeed
                : `${downloadProgress?.speed_mbps.toFixed(1)} MB/s`}
            </div>
          )}
        </div>
      )}

      <div style={{ flex: 1, overflow: 'auto', userSelect: 'none', WebkitUserSelect: 'none' }}>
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
                onMouseDown={isDraggable ? (e) => {
                  // Prevent browser text selection during drag
                  e.preventDefault();
                  dragStartRef.current = { x: e.clientX, y: e.clientY, file };
                  dragTriggeredRef.current = false;
                } : undefined}
                onMouseMove={isDraggable ? (e) => {
                  if (!dragStartRef.current || dragTriggeredRef.current) return;
                  const dx = e.clientX - dragStartRef.current.x;
                  const dy = e.clientY - dragStartRef.current.y;
                  if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
                    dragTriggeredRef.current = true;
                    dragStartRef.current = null;
                    handleFileDownloadDrag(file);
                  }
                } : undefined}
                onMouseUp={() => { dragStartRef.current = null; }}
                onClick={() => {
                  if (!dragTriggeredRef.current) {
                    handleFileClick(file);
                  }
                  dragTriggeredRef.current = false;
                }}
                style={{
                  padding: '8px 12px',
                  borderBottom: '1px solid var(--border-color)',
                  cursor: isDraggable ? 'grab' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '12px',
                  userSelect: 'none',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-tertiary)';
                }}
                onMouseLeave={(e) => {
                  dragStartRef.current = null;
                  e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                <span style={{ fontSize: '16px' }}>{style.icon}</span>
                <div style={{ flex: 1, overflow: 'hidden' }}>
                  <div
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      fontWeight: file.name === '..' ? 600 : 400,
                      color: style.color,
                    }}
                  >
                    {file.name}
                  </div>
                  {!file.is_directory && (
                    <div
                      style={{
                        fontSize: '10px',
                        color: 'var(--text-secondary)',
                        marginTop: '2px',
                      }}
                    >
                      {formatSize(file.size)}
                    </div>
                  )}
                </div>
                {file.permissions && (
                  <div
                    style={{
                      fontSize: '10px',
                      color: 'var(--text-secondary)',
                      fontFamily: 'monospace',
                    }}
                  >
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
