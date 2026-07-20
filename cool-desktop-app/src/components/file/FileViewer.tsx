import React, { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import CodeMirror from '@uiw/react-codemirror';
import { vscodeDark } from '@uiw/codemirror-theme-vscode';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { languageExtension } from './editorLanguage';

interface FileViewerProps {
  sessionId: string;
  filePath: string;
  fileName: string;
  onClose: () => void;
}

interface ArchiveEntry {
  name: string;
  path: string;
  is_directory: boolean;
  size: number;
}

const IMAGE_EXTENSIONS: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  avif: 'image/avif',
};

const getImageMime = (name: string): string | null => {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return IMAGE_EXTENSIONS[ext] ?? null;
};

const isArchive = (name: string): boolean => {
  const lower = name.toLowerCase();
  return (
    lower.endsWith('.zip') ||
    lower.endsWith('.tar') ||
    lower.endsWith('.tar.gz') ||
    lower.endsWith('.tgz') ||
    lower.endsWith('.tar.bz2') ||
    lower.endsWith('.tbz2') ||
    lower.endsWith('.tar.xz') ||
    lower.endsWith('.txz') ||
    lower.endsWith('.tar.zst')
  );
};

const formatSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
};

export const FileViewer: React.FC<FileViewerProps> = ({
  sessionId,
  filePath,
  fileName,
  onClose,
}) => {
  const archive = isArchive(fileName);

  const [content, setContent] = useState('');
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Archive browsing state.
  const [entries, setEntries] = useState<ArchiveEntry[]>([]);
  // Current folder prefix inside the archive ('' = root, otherwise ends with '/').
  const [currentPath, setCurrentPath] = useState('');
  const [selectedEntry, setSelectedEntry] = useState<ArchiveEntry | null>(null);
  const [entryContent, setEntryContent] = useState('');
  const [entryImageSrc, setEntryImageSrc] = useState<string | null>(null);
  const [entryLoading, setEntryLoading] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);

  // Edit mode state (text files only).
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedEntry(null);
    setCurrentPath('');
    setEditing(false);
    setDraft('');
    setDirty(false);
    setSaving(false);
    setSaveError(null);
    if (archive) {
      loadArchive();
    } else {
      loadFile();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, filePath]);

  const loadFile = async () => {
    setLoading(true);
    setError(null);
    setImageSrc(null);
    setContent('');

    const mime = getImageMime(fileName);

    try {
      if (mime) {
        const base64 = await invoke<string>('read_remote_file_base64', {
          sessionId,
          path: filePath,
        });
        setImageSrc(`data:${mime};base64,${base64}`);
      } else {
        const result = await invoke<string>('read_remote_file', {
          sessionId,
          path: filePath,
        });
        setContent(result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const loadArchive = async () => {
    setLoading(true);
    setError(null);
    setEntries([]);

    try {
      const result = await invoke<ArchiveEntry[]>('list_archive_entries', {
        sessionId,
        path: filePath,
      });
      setEntries(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const openEntry = async (entry: ArchiveEntry) => {
    if (entry.is_directory) {
      // Descend into the folder. entry.path is the full path within the archive.
      setCurrentPath(entry.path.endsWith('/') ? entry.path : entry.path + '/');
      return;
    }
    setSelectedEntry(entry);
    setEntryLoading(true);
    setEntryError(null);
    setEntryContent('');
    setEntryImageSrc(null);

    const mime = getImageMime(entry.name);

    try {
      const base64 = await invoke<string>('read_archive_entry_base64', {
        sessionId,
        path: filePath,
        entry: entry.path,
      });
      if (mime) {
        setEntryImageSrc(`data:${mime};base64,${base64}`);
      } else {
        // Decode base64 -> UTF-8 text for non-image entries.
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        setEntryContent(new TextDecoder().decode(bytes));
      }
    } catch (err) {
      setEntryError(err instanceof Error ? err.message : String(err));
    } finally {
      setEntryLoading(false);
    }
  };

  // Compute the immediate children of `currentPath`. Folders are synthesized
  // from nested paths so archives without explicit directory entries still
  // show navigable folders.
  const currentEntries = (() => {
    const dirs = new Map<string, ArchiveEntry>();
    const files: ArchiveEntry[] = [];
    for (const entry of entries) {
      if (!entry.path.startsWith(currentPath)) continue;
      const rest = entry.path.slice(currentPath.length);
      if (rest === '') continue;
      const slash = rest.indexOf('/');
      if (slash === -1) {
        // Immediate child.
        if (entry.is_directory) {
          if (!dirs.has(rest)) {
            dirs.set(rest, { ...entry, name: rest });
          }
        } else {
          files.push({ ...entry, name: rest });
        }
      } else {
        // Nested deeper — synthesize the intermediate folder.
        const dirName = rest.slice(0, slash);
        if (!dirs.has(dirName)) {
          dirs.set(dirName, {
            name: dirName,
            path: currentPath + dirName,
            is_directory: true,
            size: 0,
          });
        }
      }
    }
    const dirList = Array.from(dirs.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    files.sort((a, b) => a.name.localeCompare(b.name));
    return [...dirList, ...files];
  })();

  const goUp = () => {
    const trimmed = currentPath.replace(/\/$/, '');
    const idx = trimmed.lastIndexOf('/');
    setCurrentPath(idx === -1 ? '' : trimmed.slice(0, idx + 1));
  };

  const isMarkdown = fileName.endsWith('.md') || fileName.endsWith('.markdown');
  const canEdit = !archive && !imageSrc && !error && !loading;

  const startEditing = () => {
    setDraft(content);
    setDirty(false);
    setSaveError(null);
    setEditing(true);
  };

  const cancelEditing = () => {
    if (dirty && !window.confirm('放弃未保存的修改？')) return;
    setEditing(false);
    setDraft('');
    setDirty(false);
    setSaveError(null);
  };

  const saveFile = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      // UTF-8 safe base64 encode (handles CJK / emoji correctly).
      const contentBase64 = btoa(unescape(encodeURIComponent(draft)));
      await invoke('write_remote_file', {
        sessionId,
        path: filePath,
        content: contentBase64,
      });
      setContent(draft);
      setDirty(false);
      setEditing(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg-primary)',
      }}
    >
      {/* File header */}
      <div
        style={{
          padding: '8px 12px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: 'var(--bg-secondary)',
        }}
      >
        <div
          style={{
            fontSize: '12px',
            fontWeight: 500,
            color: 'var(--text-primary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          {archive && selectedEntry && (
            <button
              onClick={() => setSelectedEntry(null)}
              title="Back to archive contents"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                fontSize: '13px',
                padding: '0 4px',
              }}
            >
              ←
            </button>
          )}
          {archive && !selectedEntry && currentPath && (
            <button
              onClick={goUp}
              title="Up one folder"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                fontSize: '13px',
                padding: '0 4px',
              }}
            >
              ←
            </button>
          )}
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {archive ? '📦' : '📄'} {fileName}
            {archive && !selectedEntry && currentPath ? ` › ${currentPath.replace(/\/$/, '')}` : ''}
            {archive && selectedEntry ? ` › ${selectedEntry.name}` : ''}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {canEdit && !editing && (
            <button
              onClick={startEditing}
              title="编辑"
              style={{
                background: 'none',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                fontSize: '11px',
                padding: '2px 10px',
                borderRadius: '4px',
              }}
            >
              编辑
            </button>
          )}
          {canEdit && editing && (
            <>
              <button
                onClick={saveFile}
                disabled={saving}
                title="保存 (Ctrl/Cmd+S)"
                style={{
                  background: 'var(--accent-color)',
                  border: 'none',
                  color: '#fff',
                  cursor: saving ? 'default' : 'pointer',
                  fontSize: '11px',
                  padding: '2px 10px',
                  borderRadius: '4px',
                  opacity: saving ? 0.6 : 1,
                }}
              >
                {saving ? '保存中…' : '保存'}
              </button>
              <button
                onClick={cancelEditing}
                disabled={saving}
                title="取消"
                style={{
                  background: 'none',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '11px',
                  padding: '2px 10px',
                  borderRadius: '4px',
                }}
              >
                取消
              </button>
            </>
          )}
          <button
            onClick={onClose}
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
              e.currentTarget.style.backgroundColor = '#ff4444';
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
      </div>

      {saveError && (
        <div
          style={{
            padding: '6px 12px',
            backgroundColor: 'rgba(255,68,68,0.12)',
            color: '#ff6b6b',
            fontSize: '11px',
            borderBottom: '1px solid var(--border-color)',
          }}
        >
          保存失败：{saveError}
        </div>
      )}

      {/* File content */}
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', backgroundColor: 'var(--bg-primary)', padding: archive && !selectedEntry ? 0 : '12px' }}>
        {loading ? (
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
        ) : archive && !selectedEntry ? (
          currentEntries.length === 0 ? (
            <div
              style={{
                padding: '20px',
                textAlign: 'center',
                color: 'var(--text-secondary)',
                fontSize: '12px',
              }}
            >
              Empty archive
            </div>
          ) : (
            currentEntries.map((entry, index) => (
              <div
                key={index}
                onClick={() => openEntry(entry)}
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
                  {entry.is_directory ? '📁' : getImageMime(entry.name) ? '🖼️' : '📄'}
                </span>
                <div
                  style={{
                    flex: 1,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    color: 'var(--text-primary)',
                  }}
                >
                  {entry.name}
                </div>
                {!entry.is_directory && (
                  <div
                    style={{
                      fontSize: '10px',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {formatSize(entry.size)}
                  </div>
                )}
              </div>
            ))
          )
        ) : archive && selectedEntry ? (
          entryLoading ? (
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
          ) : entryError ? (
            <div
              style={{
                padding: '20px',
                textAlign: 'center',
                color: '#ff4444',
                fontSize: '12px',
              }}
            >
              {entryError}
            </div>
          ) : entryImageSrc ? (
            <div style={{ overflow: 'auto' }}>
              <img
                src={entryImageSrc}
                alt={selectedEntry.name}
                style={{ maxWidth: '100%', height: 'auto', display: 'block' }}
              />
            </div>
          ) : (
            <pre
              style={{
                margin: 0,
                fontSize: '12px',
                fontFamily: 'monospace',
                color: 'var(--text-primary)',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {entryContent}
            </pre>
          )
        ) : imageSrc ? (
          <div style={{ overflow: 'auto', height: '100%' }}>
            <img
              src={imageSrc}
              alt={fileName}
              style={{ maxWidth: '100%', height: 'auto', display: 'block' }}
            />
          </div>
        ) : editing && isMarkdown ? (
          // Markdown split-pane editor: left = raw, right = preview
          <div style={{ display: 'flex', height: '100%', gap: 0 }}>
            <div style={{ flex: 1, minWidth: 0, borderRight: '1px solid var(--border-color)', overflow: 'hidden' }}>
              <CodeMirror
                value={draft}
                theme={vscodeDark}
                extensions={languageExtension(fileName)}
                height="100%"
                onChange={(value) => {
                  setDraft(value);
                  setDirty(true);
                }}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                    e.preventDefault();
                    saveFile();
                  }
                }}
                style={{ fontSize: '12px', height: '100%' }}
              />
            </div>
            <div
              style={{
                flex: 1,
                minWidth: 0,
                overflow: 'auto',
                padding: '16px 20px',
                backgroundColor: 'var(--bg-primary)',
                color: 'var(--text-primary)',
                fontSize: '13px',
                lineHeight: 1.7,
              }}
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{draft}</ReactMarkdown>
            </div>
          </div>
        ) : editing ? (
          <CodeMirror
            value={draft}
            theme={vscodeDark}
            extensions={languageExtension(fileName)}
            height="100%"
            onChange={(value) => {
              setDraft(value);
              setDirty(true);
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                e.preventDefault();
                saveFile();
              }
            }}
            style={{ fontSize: '12px' }}
          />
        ) : isMarkdown && content ? (
          // Markdown view mode: rendered
          <div
            style={{
              padding: '16px 20px',
              color: 'var(--text-primary)',
              fontSize: '13px',
              lineHeight: 1.7,
            }}
          >
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
          </div>
        ) : (
          <pre
            style={{
              margin: 0,
              fontSize: '12px',
              fontFamily: 'monospace',
              color: 'var(--text-primary)',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {content}
          </pre>
        )}
      </div>
    </div>
  );
};

export default FileViewer;
