import React, { useState, useEffect } from 'react';
import { Icon } from '../common/Icon';

interface FileItem {
  name: string;
  path: string;
  isDirectory: boolean;
}

export const FileExplorer: React.FC = () => {
  const [currentPath, setCurrentPath] = useState('/');
  const [files, setFiles] = useState<FileItem[]>([]);

  useEffect(() => {
    setFiles([
      { name: '..', path: '/', isDirectory: true },
      { name: 'Documents', path: '/Documents', isDirectory: true },
      { name: 'Downloads', path: '/Downloads', isDirectory: true },
      { name: 'Desktop', path: '/Desktop', isDirectory: true },
      { name: 'file.txt', path: '/file.txt', isDirectory: false },
    ]);
  }, [currentPath]);

  const handleFileClick = (file: FileItem) => {
    if (file.isDirectory) {
      setCurrentPath(file.path);
    }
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
        <div
          style={{
            padding: '6px 8px',
            backgroundColor: 'var(--bg-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '4px',
            fontSize: '11px',
            fontFamily: 'monospace',
          }}
        >
          {currentPath}
        </div>
      </div>

      <div style={{ flex: 1, overflow: 'auto' }}>
        {files.map((file, index) => (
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
            <Icon
              name={file.isDirectory ? 'VscFolder' : 'VscFile'}
              size={16}
              className={file.isDirectory ? 'text-blue-400' : 'text-gray-400'}
            />
            <span>{file.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default FileExplorer;
