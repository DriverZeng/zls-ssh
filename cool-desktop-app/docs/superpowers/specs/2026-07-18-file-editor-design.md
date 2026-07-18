# File Explorer 编辑并保存 — 设计文档

日期：2026-07-18

## 目标

给 File Explorer 打开的**文本文件**增加"编辑并保存"能力。当前 `FileViewer` 只能只读查看文件。本功能让用户在查看器中进入编辑模式，修改内容后写回远程主机。图片、压缩包不受影响，仍为只读。

## 范围

- **可编辑**：仅普通文本文件（非图片、非压缩包）。
- **不可编辑**：图片、压缩包（`.zip`/`.tar.*` 等）及其内部条目。
- 交互模式：默认只读，显式点"编辑"进入编辑态，"保存"或 Ctrl/Cmd+S 写回，"取消"放弃。
- 编辑器：CodeMirror 6（`@uiw/react-codemirror`），带行号、语法高亮。
- 写入方式：base64 编码传输，后端 `base64 -d` 写入，避免特殊字符损坏与 shell 注入。

## 架构

### 后端（Rust / Tauri）

新增一条写文件命令，与现有读文件链路对称，均走 SSH exec channel（非 SFTP）。

1. **`src-tauri/src/ssh/session.rs`** — 新增 `write_file(&self, path: &str, content_base64: &str)`：
   - 命令：`printf '%s' '<base64>' | base64 -d > <quoted_path>`。
   - `<base64>` 仅含 `A-Za-z0-9+/=`，无 shell 特殊字符；`<quoted_path>` 用已有的 `shell_quote` 转义。
   - 复用 `exec_command_result` 获取 exit_code / stderr；退出码非 0（如 `Permission denied`）时返回 stderr 作为错误。
2. **`src-tauri/src/ssh/manager.rs`** — 新增 `write_file(session_id, path, content)`，按现有模式取 session 并转发。
3. **`src-tauri/src/commands.rs`** — 新增 `#[tauri::command] write_remote_file(session_id, path, content, state)`。
4. **`src-tauri/src/lib.rs`** — 在 `invoke_handler` 的 `generate_handler!` 列表注册 `write_remote_file`。

参数命名与前端 `invoke` 对齐：`sessionId`、`path`、`content`（content 为已 base64 编码的字符串）。

### 前端（React）

改动集中在 `src/components/file/FileViewer.tsx`，新增依赖。

**依赖**
- `@uiw/react-codemirror`
- 语言包：`@codemirror/lang-javascript`、`-json`、`-python`、`-css`、`-html`、`-markdown`（按需）
- 暗色主题：`@uiw/codemirror-theme-vscode`（配合现有深色 UI）
- 扩展名 → 语言包映射；未知扩展名则纯文本、无高亮。

**新增状态**
- `editing: boolean` — 是否处于编辑模式
- `draft: string` — 编辑中的内容
- `saving: boolean` — 保存中
- `dirty: boolean` — 是否有未保存改动
- `saveError: string | null` — 保存失败信息

**交互流程**
- 仅当「非图片 && 非压缩包 && content 已加载」时，头部显示"编辑"按钮（在关闭按钮旁）。
- **只读态**：沿用现有 `<pre>` 展示 `content`（图片/压缩包分支完全不动）。
- 点"编辑"：`editing=true`，`draft=content`，渲染 CodeMirror。头部按钮变为"保存""取消"。
- 编辑改动：`draft` 更新，`dirty=true`。
- **Ctrl/Cmd+S**：触发保存（编辑态下）。
- 点"保存"：`content_base64 = btoa(unescape(encodeURIComponent(draft)))` → `invoke('write_remote_file', { sessionId, path, content: content_base64 })`。
  - 成功：`content=draft`、`dirty=false`、`editing=false`、清除 `saveError`。
  - 失败：`saveError` 显示在头部下方，保持编辑态，不丢 `draft`。
- 点"取消"：若 `dirty` 则 `window.confirm` 确认，否则直接丢弃 `draft`，回只读。

**Edge cases**
- 切换文件（`useEffect` 依赖 `[sessionId, filePath]`）时重置 `editing/draft/dirty/saving/saveError`，避免草稿串文件。

## 数据流

```
[编辑] 点击
  → editing=true, draft=content
  → CodeMirror(value=draft, onChange=setDraft, dirty=true)

[保存] / Ctrl+S
  → btoa(UTF-8 safe) → invoke('write_remote_file', {sessionId, path, content})
  → commands.write_remote_file → manager.write_file → session.write_file
  → printf '%s' '<b64>' | base64 -d > '<path>'
  → exit_code==0 ? content=draft,editing=false : saveError=stderr
```

## 错误处理

- 写入权限不足 / 磁盘满等：后端返回 stderr 文本，前端在编辑态头部下方红色提示，草稿保留。
- 会话失效：命令报错，同上路径提示。
- UTF-8：前端 `encodeURIComponent` 保证中文/emoji 正确 base64 编码。

## 测试

- 手动：编辑一个含引号、`$`、反引号、中文、换行的文本文件并保存，重新打开验证内容一字不差。
- 手动：编辑无写权限的文件（如 `/etc/hostname` 普通用户），验证报错且草稿不丢。
- 手动：编辑态未保存时切换到另一文件 / 点取消，验证确认与状态重置。
- 手动：图片、压缩包不出现"编辑"按钮。

## 非目标（YAGNI）

- 不做 SFTP 改造（沿用现有 exec 架构）。
- 不做大文件分片、diff、多标签脏标记聚合。
- 不做压缩包内条目编辑、图片编辑。
- 不做自动保存。
