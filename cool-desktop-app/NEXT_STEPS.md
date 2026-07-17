# DriverZeng-Tmux - 下一步工作指南

## 当前状态

✅ **已完成**：
- UI 全面美化（科技感 + 卡通风格）
- Live2D 看板娘组件
- 性能监控系统（真实数据）
- SSH 配置界面增强
- 终端名称修改为 DriverZeng-Tmux

⚠️ **进行中**：
- SSH 连接功能（存在编译错误，需要修复锁守卫问题）

## 立即需要修复的问题

### 1. 编译错误修复（优先级：最高）

**问题**：Rust 异步函数中使用 `parking_lot` 锁守卫导致 `Send` trait 错误

**位置**：
- `src-tauri/src/commands.rs`
- `src-tauri/src/ssh/manager.rs`

**解决方案**：
已经将 `parking_lot` 改为 `tokio::sync`，但还需要在所有方法中添加 `.await`：

```rust
// 错误的方式（parking_lot）
let sessions = self.sessions.read();
sessions.get(session_id)  // 这里缺少 .await

// 正确的方式（tokio::sync）
let sessions = self.sessions.read().await;
sessions.get(session_id)
```

**需要修改的文件**：
1. `src-tauri/src/ssh/manager.rs` - 所有使用 `self.sessions` 的地方
2. `src-tauri/src/commands.rs` - 所有调用 manager 方法的地方

### 2. SSH 连接实现

修复编译错误后，完成以下功能：

**优先级 1 - 基础连接**：
```rust
// 需要实现的功能
1. 密码认证连接
2. 公钥认证连接
3. 连接状态管理
4. 错误处理
```

**优先级 2 - 终端交互**：
```rust
1. PTY 分配
2. 终端输入处理
3. 终端输出流
4. 窗口大小调整
```

**优先级 3 - 会话管理**：
```rust
1. 多会话支持
2. 会话持久化
3. 自动重连
4. 会话列表刷新
```

## 快速修复步骤

### Step 1: 修复 manager.rs

打开 `src-tauri/src/ssh/manager.rs`，修改所有方法：

```rust
// 修改前
pub async fn get_session(&self, session_id: &str) -> Option<Arc<RwLock<SshSession>>> {
    let sessions = self.sessions.read();  // ❌ 缺少 await
    sessions.get(session_id).cloned()
}

// 修改后
pub async fn get_session(&self, session_id: &str) -> Option<Arc<RwLock<SshSession>>> {
    let sessions = self.sessions.read().await;  // ✅ 添加 await
    sessions.get(session_id).cloned()
}
```

需要修改的方法：
- `add_session()` - line 29-31
- `get_session()` - line 40-43
- `write_data()` - line 47-48
- `resize()` - line 63-64
- `disconnect()` - line 71-74
- `list_sessions()` - line 85-86
- `get_session_info()` - line 102

### Step 2: 修复 commands.rs

打开 `src-tauri/src/commands.rs`，移除所有不必要的 `.await`：

```rust
// list_sessions() 和 get_session_info() 已经返回同步数据
// 移除这些调用后的 .await

// 修改前
Ok(app_state.ssh_manager.list_sessions().await)  // ❌

// 修改后  
Ok(app_state.ssh_manager.list_sessions())  // ✅
```

### Step 3: 测试编译

```bash
cd cool-desktop-app
npm run tauri dev
```

如果看到应用窗口打开，说明编译成功！

## 功能测试清单

编译成功后，按以下顺序测试：

### ✅ 基础 UI
- [ ] 应用启动成功
- [ ] Activity Bar 显示正常
- [ ] 主题切换工作
- [ ] 按钮悬停效果正常

### ✅ 性能监控
- [ ] 切换到 Performance 视图
- [ ] CPU 数据正常显示
- [ ] 内存数据正常显示
- [ ] 磁盘数据正常显示
- [ ] 进程列表显示（Top 10）
- [ ] 数据每 2 秒更新

### ✅ Live2D 看板娘
- [ ] 看板娘显示在右下角
- [ ] 悬浮动画正常
- [ ] 点击有反应
- [ ] 自动闲聊功能
- [ ] 关闭按钮工作

### ⚠️ SSH 功能（待修复后测试）
- [ ] 切换到 Sessions 视图
- [ ] 点击 "New Connection" 按钮
- [ ] 填写 SSH 配置
- [ ] 保存配置
- [ ] 尝试连接
- [ ] 查看连接状态
- [ ] 终端输入输出
- [ ] 断开连接

## 开发建议

### 调试工具
```bash
# 查看 Rust 日志
RUST_LOG=debug npm run tauri dev

# 打开 DevTools
右键 -> Inspect Element
```

### 常用命令
```bash
# 重新编译
npm run tauri build

# 清理缓存
rm -rf src-tauri/target
npm run tauri dev

# 检查 Rust 错误
cd src-tauri
cargo check
```

### 代码风格
- 使用 `rustfmt` 格式化 Rust 代码
- 使用 `prettier` 格式化 TypeScript/CSS
- 提交前运行 `cargo clippy` 检查警告

## 未来功能规划

### Phase 1 - 核心功能（1-2 周）
- [x] SSH 连接框架
- [ ] 密码认证
- [ ] 终端 I/O
- [ ] 会话管理

### Phase 2 - 增强功能（2-3 周）
- [ ] 公钥认证
- [ ] SFTP 文件传输
- [ ] 批量执行
- [ ] 会话持久化

### Phase 3 - 高级功能（3-4 周）
- [ ] AI 助手集成
- [ ] 命令历史搜索
- [ ] 自定义快捷键
- [ ] 插件系统

### Phase 4 - 体验优化（持续）
- [ ] 背景图片自定义
- [ ] 更多主题
- [ ] 更多 Live2D 模型
- [ ] 国际化（i18n）

## 参考资源

### Rust
- [russh 文档](https://docs.rs/russh/)
- [tokio 异步编程](https://tokio.rs/tokio/tutorial)
- [Tauri 指南](https://tauri.app/zh-cn/)

### 前端
- [React 文档](https://react.dev/)
- [Zustand 状态管理](https://github.com/pmndrs/zustand)
- [Vite 构建工具](https://vitejs.dev/)

## 联系方式

- **开发者**: DriverZeng
- **AI 助手**: Claude Opus 4.7
- **项目地址**: `/Users/driverzeng/Desktop/zls_ssh/cool-desktop-app`

---

**最后更新**: 2026-07-16 20:30
**下次更新**: 修复编译错误后
