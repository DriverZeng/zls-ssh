# 启动指南

## 方式一：完整的桌面应用（推荐）

### 前置要求
1. **安装 Rust**（首次运行必需）
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   ```
   
   安装完成后，重新加载环境变量：
   ```bash
   source ~/.zshrc  # 或 source ~/.bashrc
   ```
   
   验证安装：
   ```bash
   cargo --version
   ```

2. **安装 Node.js 依赖**
   ```bash
   cd cool-desktop-app
   npm install
   ```

### 启动桌面应用
```bash
npm run tauri dev
```

首次启动会编译 Rust 代码，需要等待 2-5 分钟。之后的启动会快很多。

成功后会自动打开桌面窗口，显示完整的 SSH 终端工具界面。

## 方式二：仅 Web 预览（功能受限）

如果暂时不想安装 Rust，可以先在浏览器中预览界面：

```bash
cd cool-desktop-app
npm run dev
```

然后访问：http://localhost:1420/

**注意**：Web 模式下 SSH 连接功能无法使用（需要 Rust 后端支持）。

## 构建生产版本

```bash
npm run tauri build
```

构建完成后，可执行文件位于 `src-tauri/target/release/`。

## 常见问题

### 1. 找不到 cargo 命令
确保已安装 Rust 并重新加载了环境变量：
```bash
source ~/.zshrc  # 或重新打开终端
```

### 2. 编译时间过长
首次编译需要下载并编译所有 Rust 依赖，耐心等待。后续启动会快很多。

### 3. SSH 连接失败
确保目标服务器的 SSH 端口开放，防火墙允许连接。

## 功能测试

启动后可以测试以下功能：
- ✅ 创建 SSH 连接（点击左侧 Sessions 视图的 + 按钮）
- ✅ 终端交互（输入命令、查看输出）
- ✅ 切换主题（Ctrl+T 或顶部设置按钮）
- ✅ 键盘快捷键（按 Shift+? 查看）
- ✅ AI 助手（Ctrl+I 切换右侧边栏）
- ✅ 批量执行（切换到 Batch Execution 视图）
- ✅ 性能监控（切换到 Performance 视图）
