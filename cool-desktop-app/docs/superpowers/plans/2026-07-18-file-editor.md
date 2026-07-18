# File Explorer 编辑并保存 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 File Explorer 打开的文本文件可以进入编辑模式，修改后写回远程主机。

**Architecture:** 后端新增 `write_remote_file` Tauri 命令，链路与现有读文件对称（commands → manager → session），通过 SSH exec channel 执行 `printf '%s' '<base64>' | base64 -d > '<path>'` 写入。前端 `FileViewer.tsx` 增加编辑/保存/取消交互，用 CodeMirror 6 编辑，base64 传输内容。

**Tech Stack:** Rust + Tauri 2 + russh（后端）；React 19 + TypeScript + `@uiw/react-codemirror`（前端）。

## Global Constraints

- 使用 TypeScript 严格模式。
- 所有新增的可测 API 逻辑必须有测试（本项目此前无测试框架；后端新增 Rust 单元测试，见 Task 1）。
- 写入内容用 base64 传输，禁止把文件内容直接拼进 shell 命令。
- 仅普通文本文件可编辑；图片、压缩包不可编辑。
- 遵循现有代码风格，最小化改动，不重构无关代码。

---

### Task 1: 写入命令构造（纯函数 + 单元测试）

把"如何构造写文件 shell 命令"抽成纯函数，便于单元测试且不依赖 live SSH。

**Files:**
- Modify: `src-tauri/src/ssh/session.rs`（在文件末尾 `shell_quote` 附近新增函数与测试模块）

**Interfaces:**
- Produces: `fn build_write_command(path: &str, content_base64: &str) -> String` — 返回形如 `printf '%s' '<b64>' | base64 -d > '<path>'` 的命令，`path` 用 `shell_quote` 转义。

- [ ] **Step 1: 写失败测试**

在 `src-tauri/src/ssh/session.rs` 末尾新增：

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_write_command_quotes_path_and_pipes_base64() {
        let cmd = build_write_command("/tmp/a b.txt", "aGVsbG8=");
        assert_eq!(cmd, "printf '%s' 'aGVsbG8=' | base64 -d > '/tmp/a b.txt'");
    }

    #[test]
    fn build_write_command_escapes_single_quote_in_path() {
        let cmd = build_write_command("/tmp/it's.txt", "eA==");
        assert_eq!(cmd, "printf '%s' 'eA==' | base64 -d > '/tmp/it'\\''s.txt'");
    }
}
```

- [ ] **Step 2: 运行测试确认失败**

Run: `cd src-tauri && cargo test build_write_command`
Expected: 编译失败，`cannot find function build_write_command`

- [ ] **Step 3: 实现纯函数**

在 `src-tauri/src/ssh/session.rs` 的 `shell_quote` 函数下方新增：

```rust
/// Build the shell command that writes `content_base64` (a base64-encoded
/// payload) to `path`. base64 contains only [A-Za-z0-9+/=], so it is safe to
/// embed in single quotes; the path is shell-quoted separately.
fn build_write_command(path: &str, content_base64: &str) -> String {
    format!("printf '%s' '{}' | base64 -d > {}", content_base64, shell_quote(path))
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `cd src-tauri && cargo test build_write_command`
Expected: 2 passed

- [ ] **Step 5: 提交**

```bash
git add src-tauri/src/ssh/session.rs
git commit -m "feat: add build_write_command helper with unit tests"
```

---

### Task 2: `SshSession::write_file`

在 session 层执行写命令并检查退出码。

**Files:**
- Modify: `src-tauri/src/ssh/session.rs`（在 `read_file_bytes` 附近新增方法）

**Interfaces:**
- Consumes: `build_write_command`（Task 1）、已有 `exec_command_result(&self, command: &str) -> Result<CommandResult, Box<dyn std::error::Error>>`（返回 `CommandResult { stdout, stderr, exit_code }`）。
- Produces: `pub async fn write_file(&self, path: &str, content_base64: &str) -> Result<(), Box<dyn std::error::Error>>`。

- [ ] **Step 1: 实现方法**

无法对 live SSH 做单元测试，逻辑已由 Task 1 的命令构造测试覆盖。在 `src-tauri/src/ssh/session.rs` 的 `read_file_base64` 方法之后新增：

```rust
    /// Write `content_base64` (base64-encoded bytes) to a remote file at `path`.
    /// Returns an error carrying stderr if the remote command exits non-zero
    /// (e.g. permission denied).
    pub async fn write_file(&self, path: &str, content_base64: &str) -> Result<(), Box<dyn std::error::Error>> {
        let command = build_write_command(path, content_base64);
        let result = self.exec_command_result(&command).await?;
        if result.exit_code != 0 {
            let msg = if result.stderr.trim().is_empty() {
                format!("write failed with exit code {}", result.exit_code)
            } else {
                result.stderr.trim().to_string()
            };
            return Err(msg.into());
        }
        Ok(())
    }
```

- [ ] **Step 2: 编译确认通过**

Run: `cd src-tauri && cargo build`
Expected: 编译成功（可能有既存的无关 warning）。

- [ ] **Step 3: 提交**

```bash
git add src-tauri/src/ssh/session.rs
git commit -m "feat: add SshSession::write_file"
```

---

### Task 3: manager 转发 + Tauri 命令 + 注册

打通 command → manager → session，并注册命令供前端 `invoke`。

**Files:**
- Modify: `src-tauri/src/ssh/manager.rs`（在 `read_file` 附近新增 `write_file`）
- Modify: `src-tauri/src/commands.rs`（在 `read_remote_file` 附近新增命令）
- Modify: `src-tauri/src/lib.rs:19-36`（`generate_handler!` 列表新增一行）

**Interfaces:**
- Consumes: `SshSession::write_file`（Task 2）。
- Produces: Tauri 命令 `write_remote_file(session_id, path, content, state)`，前端以 `invoke('write_remote_file', { sessionId, path, content })` 调用（`content` 为 base64 字符串）。

- [ ] **Step 1: manager 层新增转发**

在 `src-tauri/src/ssh/manager.rs` 的 `read_file` 方法之后新增：

```rust
    pub async fn write_file(
        &self,
        session_id: &str,
        path: &str,
        content: &str,
    ) -> Result<(), Box<dyn std::error::Error>> {
        let session_arc = {
            let sessions = self.sessions.read().await;
            sessions.get(session_id).cloned()
                .ok_or_else(|| format!("Session {} not found", session_id))?
        };

        let session = session_arc.read().await;
        session.write_file(path, content).await
    }
```

- [ ] **Step 2: 新增 Tauri 命令**

在 `src-tauri/src/commands.rs` 的 `read_remote_file` 命令之后新增：

```rust
#[tauri::command]
pub async fn write_remote_file(
    session_id: String,
    path: String,
    content: String,
    state: State<'_, Arc<Mutex<AppState>>>,
) -> Result<(), String> {
    let ssh_manager = {
        let app_state = state.lock().await;
        Arc::clone(&app_state.ssh_manager)
    };
    ssh_manager
        .write_file(&session_id, &path, &content)
        .await
        .map_err(|e| e.to_string())
}
```

- [ ] **Step 3: 注册命令**

在 `src-tauri/src/lib.rs` 的 `generate_handler!` 列表里，`read_remote_file_base64,` 一行下方新增：

```rust
            write_remote_file,
```

- [ ] **Step 4: 编译确认通过**

Run: `cd src-tauri && cargo build`
Expected: 编译成功。

- [ ] **Step 5: 提交**

```bash
git add src-tauri/src/ssh/manager.rs src-tauri/src/commands.rs src-tauri/src/lib.rs
git commit -m "feat: expose write_remote_file tauri command"
```

---

### Task 4: 安装 CodeMirror 依赖

**Files:**
- Modify: `package.json`、`package-lock.json`（由 npm 自动更新）

**Interfaces:**
- Produces: 可 import 的模块 `@uiw/react-codemirror`（默认导出 `CodeMirror`）、语言包、主题 `@uiw/codemirror-theme-vscode`（导出 `vscodeDark`）。

- [ ] **Step 1: 安装**

Run:
```bash
npm install @uiw/react-codemirror @uiw/codemirror-theme-vscode @codemirror/lang-javascript @codemirror/lang-json @codemirror/lang-python @codemirror/lang-css @codemirror/lang-html @codemirror/lang-markdown
```
Expected: 安装成功，`package.json` dependencies 出现上述包。

- [ ] **Step 2: 提交**

```bash
git add package.json package-lock.json
git commit -m "chore: add codemirror editor dependencies"
```

---

### Task 5: 语言映射工具

按扩展名选择 CodeMirror 语言扩展。抽成独立模块便于聚焦。

**Files:**
- Create: `src/components/file/editorLanguage.ts`

**Interfaces:**
- Consumes: Task 4 的语言包。
- Produces: `export function languageExtension(fileName: string): Extension[]` — 返回 CodeMirror 扩展数组（未知扩展名返回 `[]`）。

- [ ] **Step 1: 实现**

创建 `src/components/file/editorLanguage.ts`：

```ts
import type { Extension } from '@codemirror/state';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { python } from '@codemirror/lang-python';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { markdown } from '@codemirror/lang-markdown';

// Map file extension -> CodeMirror language extension factory.
const LANGUAGES: Record<string, () => Extension> = {
  js: () => javascript(),
  jsx: () => javascript({ jsx: true }),
  ts: () => javascript({ typescript: true }),
  tsx: () => javascript({ typescript: true, jsx: true }),
  mjs: () => javascript(),
  cjs: () => javascript(),
  json: () => json(),
  py: () => python(),
  css: () => css(),
  scss: () => css(),
  html: () => html(),
  htm: () => html(),
  md: () => markdown(),
  markdown: () => markdown(),
};

export function languageExtension(fileName: string): Extension[] {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  const factory = LANGUAGES[ext];
  return factory ? [factory()] : [];
}
```

- [ ] **Step 2: 类型检查**

Run: `npx tsc --noEmit`
Expected: 无新增错误。

- [ ] **Step 3: 提交**

```bash
git add src/components/file/editorLanguage.ts
git commit -m "feat: add codemirror language mapping helper"
```

---

### Task 6: FileViewer 编辑/保存交互

给文本文件加编辑模式、CodeMirror 编辑、保存/取消、Ctrl+S。图片与压缩包分支完全不动。

**Files:**
- Modify: `src/components/file/FileViewer.tsx`

**Interfaces:**
- Consumes: Task 3 命令 `write_remote_file`；Task 5 `languageExtension`；`@uiw/react-codemirror` 默认导出；`vscodeDark` 主题。

- [ ] **Step 1: 新增 import**

在 `src/components/file/FileViewer.tsx` 顶部 import 区新增：

```tsx
import CodeMirror from '@uiw/react-codemirror';
import { vscodeDark } from '@uiw/codemirror-theme-vscode';
import { languageExtension } from './editorLanguage';
```

- [ ] **Step 2: 新增编辑状态**

在组件内、`entryError` 的 `useState` 之后新增：

```tsx
  // Edit mode state (text files only).
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
```

- [ ] **Step 3: 切换文件时重置编辑状态**

把现有的首个 `useEffect`（依赖 `[sessionId, filePath]`）body 顶部补上重置：

```tsx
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
```

- [ ] **Step 4: 新增派生标志与处理函数**

在 `goUp` 函数之后新增（`canEdit` 表示当前是可编辑的文本文件：非压缩包、非图片、内容已加载无错误）：

```tsx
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
```

- [ ] **Step 5: 类型检查（先于 JSX 改动，允许存在"未使用"告警）**

Run: `npx tsc --noEmit`
Expected: 可能提示新函数暂未使用；下一步接入 JSX 后消除。

- [ ] **Step 6: 头部新增编辑/保存/取消按钮**

在头部右侧、现有关闭按钮（`onClick={onClose}` 的 `✕` 按钮）**之前**插入。这些按钮包在一个 flex 容器里，和关闭按钮并排：

```tsx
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
```

说明：原本 `onClose` 的 `✕` 按钮是头部第二个直接子元素。用上面的 `<div>` 把它和新按钮一起包起来（删除原独立的 `✕` 按钮，改为这个 div 内的版本），保持头部 `justify-content: space-between` 布局：左侧文件名、右侧按钮组。

- [ ] **Step 7: 保存错误提示**

在头部 `</div>`（`borderBottom` 的那个头部容器结束）之后、文件内容容器 `<div style={{ flex: 1, overflow: 'auto', ...`（`FileViewer.tsx:324` 附近）之前插入：

```tsx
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
```

- [ ] **Step 8: 只读文本分支接入编辑器**

找到最后的只读 `<pre>` 分支（`FileViewer.tsx` 末尾 `) : (` 之后渲染 `{content}` 的那个 `<pre>`）。把它替换为：编辑态渲染 CodeMirror，否则维持原 `<pre>`。

```tsx
        ) : editing ? (
          <CodeMirror
            value={draft}
            theme={vscodeDark}
            extensions={languageExtension(fileName)}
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
```

- [ ] **Step 9: 类型检查**

Run: `npx tsc --noEmit`
Expected: 无错误。

- [ ] **Step 10: 构建验证**

Run: `npm run build`
Expected: `tsc && vite build` 成功。

- [ ] **Step 11: 提交**

```bash
git add src/components/file/FileViewer.tsx
git commit -m "feat: add edit and save for text files in FileViewer"
```

---

### Task 7: 手动验证

**Files:** 无（手动测试）。

- [ ] **Step 1: 启动应用**

Run: `npm run tauri dev`

- [ ] **Step 2: 逐项验证**

- 打开一个文本文件 → 出现"编辑"按钮；图片、压缩包 → 无"编辑"按钮。
- 点"编辑" → 出现 CodeMirror（行号、高亮）；改内容 → 点"保存" → 无报错；关闭重开，内容为新值。
- 编辑含 `"` `'` `` ` `` `$` 中文 emoji 换行的文件并保存 → 重开内容一字不差。
- 编辑无写权限文件（如普通用户改 `/etc/hostname`）→ 顶部红色"保存失败"，编辑态保留、草稿不丢。
- 编辑态有改动时点"取消" → 弹确认；确认后回只读。
- 编辑态按 Ctrl/Cmd+S → 触发保存。

- [ ] **Step 3: 关闭 dev**

结束 `npm run tauri dev`。

---

## Self-Review

- **Spec 覆盖**：后端写命令（Task 1-3）、依赖（Task 4）、语言映射（Task 5）、编辑/保存/取消/Ctrl+S/错误提示/状态重置（Task 6）、手动测试（Task 7）——覆盖 spec 全部条目。
- **Placeholder**：无 TBD/TODO，代码步骤均含完整代码。
- **类型一致**：`build_write_command`、`write_file`、`write_remote_file`、`languageExtension`、`canEdit`、`draft`、`dirty`、`saving`、`saveError` 全程命名一致；命令参数 `sessionId/path/content` 前后端对齐。

