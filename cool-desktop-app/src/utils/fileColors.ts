// File type colors and icons based on ANSI color scheme
// Similar to ls --color output in terminals

export interface FileTypeStyle {
  color: string;
  icon: string;
}

export function getFileTypeStyle(
  fileName: string,
  isDirectory: boolean,
  permissions?: string
): FileTypeStyle {
  // Directories
  if (isDirectory) {
    // Executable directories
    if (permissions?.includes('x')) {
      return { color: '#5FCFFF', icon: '📁' }; // Bright blue
    }
    return { color: '#4B9FE1', icon: '📁' }; // Blue
  }

  const ext = fileName.split('.').pop()?.toLowerCase() || '';

  // Archives (red)
  const archiveExts = ['tar', 'tgz', 'gz', 'bz2', 'zip', 'rar', '7z', 'xz', 'zst', 'deb', 'rpm'];
  if (archiveExts.includes(ext)) {
    return { color: '#E74856', icon: '📦' }; // Red
  }

  // Images (magenta/pink)
  const imageExts = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'ico', 'webp', 'tiff', 'psd'];
  if (imageExts.includes(ext)) {
    return { color: '#D670D6', icon: '🖼️' }; // Magenta
  }

  // Videos (magenta/pink)
  const videoExts = ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v'];
  if (videoExts.includes(ext)) {
    return { color: '#D670D6', icon: '🎬' }; // Magenta
  }

  // Audio (cyan)
  const audioExts = ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma'];
  if (audioExts.includes(ext)) {
    return { color: '#13A10E', icon: '🎵' }; // Cyan
  }

  // Documents (yellow)
  const docExts = ['pdf', 'doc', 'docx', 'txt', 'rtf', 'odt', 'md', 'tex'];
  if (docExts.includes(ext)) {
    return { color: '#F9F1A5', icon: '📄' }; // Yellow
  }

  // Code files (green)
  const codeExts = ['js', 'ts', 'jsx', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'hpp', 'rs', 'go', 'rb', 'php', 'swift', 'kt', 'cs', 'scala', 'sh', 'bash', 'zsh'];
  if (codeExts.includes(ext)) {
    return { color: '#16C60C', icon: '📝' }; // Green
  }

  // Config files (yellow)
  const configExts = ['json', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'xml', 'env'];
  if (configExts.includes(ext)) {
    return { color: '#F9F1A5', icon: '⚙️' }; // Yellow
  }

  // Executables (bright green)
  if (permissions?.includes('x') && !isDirectory) {
    return { color: '#16C60C', icon: '⚡' }; // Bright green
  }

  // Database files (cyan)
  const dbExts = ['db', 'sqlite', 'sqlite3', 'sql', 'mdb'];
  if (dbExts.includes(ext)) {
    return { color: '#3A96DD', icon: '🗄️' }; // Cyan
  }

  // Spreadsheets (green)
  const spreadsheetExts = ['xls', 'xlsx', 'csv', 'ods'];
  if (spreadsheetExts.includes(ext)) {
    return { color: '#16C60C', icon: '📊' }; // Green
  }

  // Default (white/gray)
  return { color: '#CCCCCC', icon: '📄' };
}
