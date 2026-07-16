# 🚀 炫酷桌面应用

一个使用 Tauri + React + Framer Motion 构建的跨平台桌面应用，具有炫酷的科技感界面和流畅的动画效果。

## ✨ 特性

- ⚡ **超快启动** - 基于 Tauri，应用体积小（约 3-10MB），启动速度快
- 🎨 **流畅动画** - 使用 Framer Motion 实现 60FPS 丝滑动画效果
- 🔒 **安全可靠** - Rust 后端保障应用安全性
- 🌓 **炫酷界面** - 深色科技风格，粒子背景，毛玻璃效果
- 🖥️ **跨平台** - 支持 Windows、macOS 和 Linux

## 🛠️ 技术栈

- **前端框架**: React 19 + TypeScript
- **桌面框架**: Tauri 2.x
- **动画库**: Framer Motion
- **构建工具**: Vite 7
- **后端语言**: Rust 1.97

## 📦 安装依赖

```bash
npm install
```

## 🚦 运行项目

### 开发模式

```bash
npm run tauri dev
```

这将启动：
1. Vite 开发服务器（前端热重载）
2. Tauri 窗口（显示应用）

### 构建生产版本

```bash
npm run tauri build
```

构建完成后，可执行文件将在 `src-tauri/target/release` 目录中。

## 📂 项目结构

```
cool-desktop-app/
├── src/                    # React 前端源码
│   ├── App.tsx            # 主应用组件
│   ├── App.css            # 样式文件
│   └── main.tsx           # 入口文件
├── src-tauri/             # Tauri/Rust 后端
│   ├── src/
│   │   └── main.rs        # Rust 主程序
│   ├── Cargo.toml         # Rust 依赖配置
│   └── tauri.conf.json    # Tauri 配置
├── public/                # 静态资源
└── package.json           # Node.js 依赖配置
```

## 🎨 界面特性

### 动画效果
- ✅ 页面加载淡入动画
- ✅ 标题文字渐变色彩动画
- ✅ 粒子背景飘动效果
- ✅ 卡片悬停缩放效果
- ✅ 按钮悬停发光效果
- ✅ 输入框聚焦动画
- ✅ 图标旋转动画

### 视觉设计
- 🎨 深色科技感主题
- 🎨 毛玻璃 (Glassmorphism) 效果
- 🎨 暖色调点缀 (Terracotta)
- 🎨 动态粒子背景
- 🎨 平滑渐变色

## 🔧 自定义

### 修改主题颜色

编辑 `src/App.css` 中的颜色变量：

```css
/* 主色调 - Terracotta */
#C4612F  /* 主要强调色 */
#A94E22  /* 深色变体 */

/* 背景色 */
#0a0a0a  /* 深黑色 */
#1a1a1a  /* 中黑色 */
```

### 添加新功能

1. 在 `src-tauri/src/main.rs` 中添加 Rust 命令
2. 在 `src/App.tsx` 中使用 `invoke()` 调用

## 📝 常见问题

### Q: Rust 如何安装？
```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

### Q: 如何调试应用？
- 开发模式下按 `Cmd+Option+I` (macOS) 或 `Ctrl+Shift+I` (Windows/Linux) 打开开发者工具

### Q: 构建失败怎么办？
1. 确保 Rust 已安装：`rustc --version`
2. 确保 Node.js 版本 >= 18：`node --version`
3. 清理缓存：`rm -rf node_modules && npm install`

## 📄 License

MIT

## 🙏 致谢

- [Tauri](https://tauri.app/) - 桌面应用框架
- [React](https://react.dev/) - UI 框架
- [Framer Motion](https://www.framer.com/motion/) - 动画库
- [Vite](https://vitejs.dev/) - 构建工具
