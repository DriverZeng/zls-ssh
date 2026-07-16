# 类 Xshell 全功能终端工具设计方案

## 一、项目概述

基于现有的 Tauri + React + TypeScript 框架，构建一个全功能的跨平台（macOS/Windows）SSH 终端工具，集成 AI 助手功能。

**核心特性：**
- 多标签、自由分屏的终端界面
- SSH/SFTP 完整支持
- 远程文件可视化管理
- 实时性能监控
- 批量命令执行
- AI 智能助手集成

---

## 二、技术架构

### 技术栈

**前端：**
- React 19 + TypeScript
- Vite 构建工具
- xterm.js（终端渲染）
- golden-layout（布局引擎）
- Zustand（状态管理）
- Recharts（数据可视化）
- Radix UI / shadcn/ui（UI 组件）

**后端：**
- Rust + Tauri 2
- russh / ssh2（SSH/SFTP 实现）
- keyring（跨平台密钥链访问）
- serde（配置序列化）

---

## 三、整体布局设计

### VSCode 式四区域布局

```
┌──────────────────────────────────────────────────────┐
│          顶部导航栏（菜单、工具栏）                    │
├──────┬─────────────┬─────────────────────────┬───────┤
│  A   │  左侧边栏   │                         │ 右侧  │
│  c   │  (可折叠)   │    主工作区（自由布局）    │  AI  │
│  t   ├─────────────┤   ┌──────────┬────────┐ │ 助手 │
│  i   │ 📁 文件浏览器│   │  终端1   │ 终端2  │ │ (可  │
│  v   │  ├─ src/    │   ├──────────┼────────┤ │ 折叠 │
│  i   │  ├─ docs/   │   │  SFTP    │批量执行│ │  )  │
│  t   │  └─ ...     │   └──────────┴────────┘ │     │
│  y   │             │                         │     │
│      │             │                         │     │
│  B   │             │                         │     │
│  a   │             ├─────────────────────────┤     │
│  r   │             │  底部面板（可折叠）       │     │
│      │             │  性能监控/命令历史/问题   │     │
│ 📁   │             │                         │     │
│ 🔌   │             │                         │     │
│ 🔍   │             │                         │     │
│ 📊   │             │                         │     │
│ 🧩   │             │                         │     │
└──────┴─────────────┴─────────────────────────┴─────┘
```

### 区域说明

**1. 顶部导航栏**
- 菜单栏：文件、编辑、查看、会话、工具、帮助
- 工具栏快捷按钮：新建连接、新建终端、打开 SFTP、设置、主题切换

**2. 左侧 Activity Bar + 侧边栏**
- 📁 文件浏览器：本地文件系统浏览
- 🔌 会话管理：SSH 连接配置、快速连接
- 🔍 搜索：命令历史、文件搜索
- 📊 性能监控：可选停靠位置
- 🧩 扩展管理：主题、插件、AI 配置

**3. 主工作区**
- 完全自由拖拽、分割、停靠
- 支持面板类型：终端、SFTP、批量执行、文件编辑器
- 每个面板独立标题栏和操作按钮

**4. 右侧 AI 助手**
- 可折叠设计（窄条 ↔️ 聊天界面）
- 功能：对话、命令建议、日志分析、脚本生成
- 快捷键：Cmd/Ctrl + Shift + A

**5. 底部面板**
- 性能监控、命令历史、问题日志
- 快捷键：Cmd/Ctrl + J

---

## 四、核心功能模块

### 1. 终端模块（Terminal）

**功能：**
- SSH 连接（密码/密钥/2FA）
- PTY 终端仿真
- 复制/粘贴、文本搜索
- 选中文本右键菜单（复制、AI 分析、保存）
- 终端主题、字体自定义

**技术实现：**
- 前端：xterm.js + addons（fit/search/web-links）
- 后端：russh/ssh2 crate
  - SSH 连接池
  - PTY 分配
  - 数据流转发（Tauri IPC）

**Tauri Commands：**
```rust
ssh_connect(host, port, username, auth) -> session_id
ssh_disconnect(session_id)
terminal_write(session_id, data)
terminal_resize(session_id, cols, rows)
```

**Tauri Events：**
```rust
terminal_output(session_id, data) // 输出推送到前端
terminal_closed(session_id)
```

---

### 2. SFTP 资源管理器

**功能：**
- 双栏布局（本地 ↔️ 远程）
- 文件操作：上传/下载、拖拽、删除、重命名、创建文件夹
- 权限修改（chmod）
- 文件预览（文本、图片）
- 传输队列（进度、暂停、恢复、取消）

**技术实现：**
- 前端：自定义文件浏览器
  - 虚拟滚动（react-window）
  - 拖拽（react-dnd）
- 后端：ssh2 的 SFTP 功能

**Tauri Commands：**
```rust
sftp_list_dir(session_id, path) -> FileList
sftp_upload(session_id, local_path, remote_path)
sftp_download(session_id, remote_path, local_path)
sftp_delete(session_id, path)
sftp_rename(session_id, old_path, new_path)
sftp_chmod(session_id, path, mode)
```

**Tauri Events：**
```rust
sftp_transfer_progress(transfer_id, bytes, total)
sftp_transfer_complete(transfer_id)
```

---

### 3. 会话管理

**功能：**
- 连接配置 CRUD
- 连接分组（文件夹）
- 快速连接、历史记录
- 批量导入/导出

**配置存储：**
- 基本信息：JSON 文件（`~/.terminal-app/sessions/`）
- 敏感信息：系统密钥链
  - macOS: Keychain
  - Windows: Credential Manager
- 可选：Master Password 额外加密

**技术实现：**
- 前端：树形列表（react-arborist）
- 后端：keyring crate + serde

---

### 4. 性能监控

**功能：**
- 实时系统资源（CPU/内存/磁盘/网络）
- 进程列表（Top 进程，支持 kill）
- 可视化图表（实时曲线、历史趋势）
- 告警设置（阈值通知）

**数据获取：**
- 方式 1（推荐）：通过 SSH 执行系统命令解析
  - Linux: `top -bn1`, `free`, `df -h`, `iostat`
  - macOS: `top -l 1`, `vm_stat`, `df -h`
- 方式 2（可选）：轻量级 agent（Rust 二进制）

**技术实现：**
- 前端：Recharts 可视化
- 后端：定时执行命令，解析输出

---

### 5. 批量执行

**功能：**
- 选择多个 SSH 会话
- 同时发送命令到所有会话
- 网格布局显示所有输出
- 输出同步滚动（可选）
- 保存输出到文件

**技术实现：**
- 前端：网格布局 + 小型 xterm.js 实例（只读）
- 后端：并发发送命令，收集输出

---

### 6. AI 助手

**功能：**
- 基础对话（技术问答）
- 命令建议（点击插入终端）
- 日志分析（选中文本 → AI 分析）
- 脚本生成（直接执行或保存）
- 上下文感知（当前会话信息、命令历史）

**多模型支持：**
- OpenAI (GPT-4)
- Anthropic (Claude)
- 本地模型（Ollama）
- 自定义 API endpoint

**技术实现：**
- 前端：聊天界面（markdown 渲染 + 代码高亮）
- 后端：HTTP 客户端调用 AI API，流式响应

---

### 7. 文件浏览器

**功能：**
- 本地文件系统浏览
- 文件/文件夹 CRUD
- 右键菜单（在终端中打开、复制路径）
- 拖拽文件到终端（插入路径）
- 多工作目录支持

**技术实现：**
- 前端：树形组件（react-arborist）
- 后端：std::fs 读取本地文件系统

---

## 五、数据流架构

### 终端数据流

```
用户输入（xterm.js）
  ↓
React 组件
  ↓ Tauri Command: terminal_write
Rust TerminalManager
  ↓ SSH 通道
远程服务器
  ↓ PTY 输出
Rust TerminalManager
  ↓ Tauri Event: terminal_output
React 组件
  ↓
xterm.js 渲染
```

### SFTP 数据流

```
用户操作（拖拽上传）
  ↓
FileManager 组件
  ↓ Tauri Command: sftp_upload
Rust FileManager
  ↓ SFTP 协议
远程服务器
  ↓ 传输进度
Rust FileManager
  ↓ Tauri Event: upload_progress
FileManager 组件
  ↓
进度条更新
```

---

## 六、安全性设计

### 敏感信息存储

**系统密钥链 + 可选 Master Password：**

1. **基本配置（明文）**：
   ```json
   {
     "id": "uuid",
     "name": "生产服务器",
     "host": "192.168.1.100",
     "port": 22,
     "username": "root",
     "auth_type": "password"
   }
   ```

2. **敏感信息（系统密钥链）**：
   - 使用 keyring crate
   - macOS: Keychain
   - Windows: Credential Manager

3. **Master Password（可选）**：
   - Argon2 派生密钥
   - AES-256-GCM 二次加密

### SSH 密钥管理

- 支持 PEM/OpenSSH 格式私钥
- 私钥 AES-256 加密存储
- 解密密钥存入系统密钥链
- 支持 passphrase 保护

### 连接安全

- 验证服务器指纹（known_hosts）
- 首次连接提示确认
- 支持代理（HTTP/SOCKS5）
- 支持 SSH 端口转发

---

## 七、性能优化

### 终端渲染

- xterm.js WebGL 渲染器
- 输出缓冲（避免频繁 DOM 更新）
- 虚拟滚动（只渲染可见区域）
- 历史记录限制（最多 10000 行）

### 文件传输

- 分块传输（大文件分割）
- 并发传输（多文件同时）
- 断点续传
- 可选 gzip 压缩

### 资源监控

- 轮询间隔 2-5 秒（可配置）
- 数据缓存
- 按需加载（只监控激活会话）

---

## 八、状态管理

使用 Zustand 管理全局状态：

**核心 Store：**
- `sessionStore`：SSH 会话管理
- `layoutStore`：布局状态（侧边栏显示/隐藏）
- `aiStore`：AI 聊天消息和状态
- `fileStore`：SFTP 传输队列
- `settingsStore`：用户配置

---

## 九、实现阶段

### Phase 1：基础框架（2 周）
- ✅ 项目初始化
- 布局系统集成（golden-layout）
- 基础 UI 组件（侧边栏、顶部导航）
- 状态管理搭建（Zustand）

### Phase 2：终端核心（3 周）
- SSH 连接实现（Rust）
- xterm.js 集成
- 终端数据流（IPC 通信）
- 会话管理（配置 CRUD）

### Phase 3：SFTP 功能（2 周）
- SFTP 实现（Rust）
- 文件浏览器 UI
- 拖拽上传/下载
- 传输队列和进度

### Phase 4：高级功能（3 周）
- 性能监控
- 批量执行
- 文件浏览器（本地）
- 命令历史

### Phase 5：AI 集成（2 周）
- AI 助手 UI
- API 调用（OpenAI/Claude）
- 命令建议和插入
- 日志分析功能

### Phase 6：完善和优化（2 周）
- 安全加固（密钥链、Master Password）
- 性能优化
- 主题系统
- 快捷键系统
- 用户文档

---

## 十、关键技术挑战

### 1. 布局系统复杂性
- **挑战**：golden-layout 与 React 集成、状态持久化
- **方案**：参考 VSCode 布局实现，使用 layout config 序列化

### 2. SSH 长连接管理
- **挑战**：连接池、心跳保活、断线重连
- **方案**：实现连接池管理器，定时发送 keepalive

### 3. 大文件传输性能
- **挑战**：内存占用、传输速度
- **方案**：流式传输、分块处理、并发控制

### 4. 跨平台密钥链访问
- **挑战**：macOS/Windows API 差异
- **方案**：使用 keyring crate 统一接口

### 5. AI 上下文管理
- **挑战**：终端输出量大、上下文截断
- **方案**：智能选择上下文（最近命令、错误日志）

---

## 十一、成功标准

### 功能完整性
- ✅ SSH 连接稳定（密码/密钥认证）
- ✅ 终端完整支持 ANSI 转义序列
- ✅ SFTP 文件操作正常
- ✅ 性能监控数据准确
- ✅ AI 命令建议可用

### 性能指标
- 终端输入延迟 < 50ms
- SFTP 传输速度 > 10MB/s
- 内存占用 < 500MB（10 个活跃会话）
- 启动时间 < 3s

### 用户体验
- 布局拖拽流畅（60fps）
- 快捷键完整覆盖
- 主题切换无闪烁
- 错误提示清晰友好

---

## 十二、风险和缓解

### 技术风险
- **风险**：Rust SSH 库不够成熟
- **缓解**：评估 russh vs ssh2，准备降级方案

### 安全风险
- **风险**：密钥泄露、中间人攻击
- **缓解**：强制指纹验证、密钥加密存储

### 性能风险
- **风险**：多会话下内存/CPU 占用过高
- **缓解**：连接池、懒加载、资源限制

---

## 十三、参考项目

- **Xshell**：商业 SSH 客户端（Windows）
- **WindTerm**：开源跨平台终端
- **Warp**：AI 原生终端
- **Tabby**：Electron 终端（参考架构）
- **VSCode**：布局系统参考

---

## 附录：目录结构

```
cool-desktop-app/
├── src/
│   ├── components/         # React 组件
│   │   ├── layout/        # 布局相关
│   │   ├── terminal/      # 终端组件
│   │   ├── sftp/          # SFTP 文件管理器
│   │   ├── ai/            # AI 助手
│   │   ├── session/       # 会话管理
│   │   └── monitor/       # 性能监控
│   ├── stores/            # Zustand 状态管理
│   ├── hooks/             # 自定义 Hooks
│   ├── utils/             # 工具函数
│   ├── types/             # TypeScript 类型
│   └── styles/            # 全局样式
├── src-tauri/
│   ├── src/
│   │   ├── main.rs
│   │   ├── lib.rs
│   │   ├── ssh/           # SSH 模块
│   │   ├── sftp/          # SFTP 模块
│   │   ├── config/        # 配置管理
│   │   ├── monitor/       # 性能监控
│   │   └── ai/            # AI 集成
│   └── Cargo.toml
└── docs/
    └── superpowers/
        └── specs/
            └── 2026-07-16-terminal-tool-design.md
```
