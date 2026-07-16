# 快速开始指南

## 🎯 项目已搭建完成！

这是一个炫酷的桌面应用脚手架，包含以下特性：

### ✨ 已实现的功能

1. **炫酷界面设计**
   - 深色科技感主题
   - 动态粒子背景（20个粒子飘动）
   - 毛玻璃效果卡片
   - 渐变文字动画

2. **流畅动画效果**
   - 页面加载淡入动画
   - 标题颜色呼吸动画
   - 卡片悬停缩放
   - 按钮发光效果
   - 输入框聚焦动画
   - 功能卡片图标旋转

3. **响应式设计**
   - 支持各种屏幕尺寸
   - 移动端适配

## 🚀 启动应用

### 方法 1：开发模式（推荐）

```bash
npm run tauri dev
```

首次启动需要编译 Rust，大约需要 3-5 分钟，请耐心等待。

### 方法 2：只启动前端（快速预览）

```bash
npm run dev
```

在浏览器中打开 http://localhost:5173 查看界面（但无法调用 Rust 后端）

## 📝 自定义你的应用

### 1. 修改应用名称

编辑 `src-tauri/tauri.conf.json`：

```json
{
  "productName": "你的应用名称",
  "identifier": "com.yourcompany.yourapp"
}
```

### 2. 修改窗口大小

编辑 `src-tauri/tauri.conf.json`：

```json
{
  "windows": [
    {
      "width": 1200,
      "height": 800
    }
  ]
}
```

### 3. 添加自定义动画

在 `src/App.tsx` 中使用 Framer Motion：

```tsx
import { motion } from "framer-motion";

<motion.div
  animate={{ x: 100 }}
  transition={{ duration: 0.5 }}
>
  动画元素
</motion.div>
```

### 4. 调用 Rust 后端

在 `src-tauri/src/main.rs` 中添加命令：

```rust
#[tauri::command]
fn my_custom_command(name: &str) -> String {
    format!("Hello, {}!", name)
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![my_custom_command])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

在 React 中调用：

```tsx
import { invoke } from "@tauri-apps/api/core";

const result = await invoke("my_custom_command", { name: "World" });
```

## 🎨 界面元素说明

### 当前界面包含：

1. **标题区域**
   - 渐变文字 "Cool Desktop"
   - 动态颜色变化的 "App"
   - 副标题技术栈说明

2. **交互卡片**
   - 圆角输入框（带聚焦效果）
   - 渐变按钮（悬停发光）
   - 结果显示区域

3. **功能展示**
   - 3 个功能卡片
   - 图标旋转动画
   - 悬停浮起效果

## 🏗️ 构建生产版本

```bash
npm run tauri build
```

构建产物：
- **macOS**: `src-tauri/target/release/bundle/dmg/`
- **Windows**: `src-tauri/target/release/bundle/msi/`
- **Linux**: `src-tauri/target/release/bundle/appimage/`

## 📚 进阶学习

- [Tauri 文档](https://tauri.app/develop/)
- [Framer Motion 文档](https://www.framer.com/motion/)
- [React 文档](https://react.dev/)

## 🐛 常见问题

### 1. 启动失败

确保已安装：
- Node.js >= 18
- Rust >= 1.70
- 对应平台的依赖：
  - **macOS**: Xcode Command Line Tools
  - **Windows**: Microsoft C++ Build Tools
  - **Linux**: 参考 [Tauri 先决条件](https://tauri.app/start/prerequisites/)

### 2. 动画卡顿

- 检查是否在集成显卡上运行
- 减少粒子数量（在 App.tsx 中修改 `[...Array(20)]` 为更小的数字）

### 3. 窗口无法显示

- 检查 `src-tauri/tauri.conf.json` 中的窗口配置
- 确保没有其他进程占用端口 1420

## 🎉 下一步

你可以：
1. 添加更多页面和路由
2. 集成状态管理（Redux/Zustand）
3. 添加数据库（SQLite）
4. 实现文件系统操作
5. 添加系统托盘图标
6. 实现自动更新

祝你开发愉快！🚀
