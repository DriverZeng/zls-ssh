# GitHub Actions 构建指南

## 概述

这个项目现在配置了 GitHub Actions 自动构建工作流，可以自动构建 Windows、macOS 和 Linux 版本的应用程序。

## 工作流文件

位置: `.github/workflows/build.yml`

## 触发条件

工作流会在以下情况下自动触发：

1. **推送到分支**: 
   - `main` 分支
   - `feat/*` 分支（如 `feat/file-editor`）

2. **Pull Request**: 
   - 目标分支为 `main`

3. **手动触发**: 
   - 在 GitHub 仓库的 Actions 页面手动运行

4. **发布版本** (可选):
   - 推送标签 `v*`（如 `v1.0.0`）会触发构建并自动创建 GitHub Release

## 使用方法

### 方法 1: 推送代码自动构建

```bash
# 提交你的修改
git add .
git commit -m "fix: resolve Windows platform issues"

# 推送到 GitHub（会自动触发构建）
git push origin feat/file-editor
```

### 方法 2: 手动触发构建

1. 打开你的 GitHub 仓库
2. 点击顶部的 **Actions** 标签
3. 在左侧选择 **Build and Release** 工作流
4. 点击右上角的 **Run workflow** 按钮
5. 选择分支，点击 **Run workflow**

### 方法 3: 发布版本（创建 Release）

```bash
# 创建并推送标签
git tag v0.1.0
git push origin v0.1.0
```

这会自动：
- 构建所有平台版本
- 创建 GitHub Release
- 上传构建产物到 Release

## 构建产物

构建完成后，可以在以下位置找到：

### Actions 页面（每次构建）

1. 进入 **Actions** 标签
2. 点击具体的工作流运行
3. 在页面底部的 **Artifacts** 区域下载：
   - `windows-build` - Windows 安装包 (.msi, .exe)
   - `macos-build` - macOS 安装包 (.dmg, .app)
   - `linux-build` - Linux 安装包 (.deb, .AppImage)

### Releases 页面（版本发布）

如果是通过 tag 触发的构建：
1. 进入 **Releases** 标签
2. 找到对应版本
3. 下载对应平台的安装包

## Windows 构建产物

Windows 平台会生成两种格式：

1. **MSI 安装包** - 传统的 Windows 安装程序
   - 位置: `src-tauri/target/release/bundle/msi/*.msi`
   - 推荐用于企业部署

2. **NSIS 安装包** - 更现代的安装程序
   - 位置: `src-tauri/target/release/bundle/nsis/*.exe`
   - 推荐用于普通用户

## 构建时间

预计构建时间（每个平台）：
- Windows: ~5-8 分钟
- macOS: ~5-8 分钟
- Linux: ~4-6 分钟

总共约 15-20 分钟完成所有平台的构建。

## 配置说明

### 构建目标

当前配置的构建目标：
- **Windows**: `x86_64-pc-windows-msvc` (64位)
- **macOS**: `x86_64-apple-darwin` (Intel)
- **Linux**: `x86_64-unknown-linux-gnu` (64位)

### 环境要求

工作流自动安装所需依赖：
- Node.js 20
- Rust stable
- 各平台特定的系统依赖

### 签名（可选）

如果需要对应用进行代码签名，在 GitHub 仓库设置中添加以下 Secrets：

1. 进入仓库 **Settings** → **Secrets and variables** → **Actions**
2. 添加以下 secrets：
   - `TAURI_SIGNING_PRIVATE_KEY` - Tauri 签名私钥
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` - 私钥密码

如果不添加，构建仍会成功，只是不会签名。

## 故障排除

### 构建失败

1. 检查 Actions 页面的日志
2. 确认所有依赖正确安装
3. 验证 Rust 代码编译通过：
   ```bash
   cd src-tauri
   cargo build --release
   ```

### 产物未上传

如果构建成功但没有产物：
1. 检查 `src-tauri/tauri.conf.json` 中的 bundle 配置
2. 确认目标平台支持对应的打包格式

### Windows 特定问题

如果 Windows 构建产物在本地运行有问题：
1. 使用 GitHub Actions 构建的版本（环境一致）
2. 检查是否需要安装 VC++ Redistributable
3. 确认 WebView2 已安装

## 下一步

1. **现在就推送代码**，GitHub Actions 会自动开始构建
2. 约 15-20 分钟后，在 Actions 页面下载构建产物
3. 在 Windows 机器上测试安装包，验证所有修复是否生效

## 快速开始命令

```bash
# 1. 提交所有修改
git add .
git commit -m "fix: resolve all Windows platform issues"

# 2. 推送触发构建
git push origin feat/file-editor

# 3. 查看构建进度
# 打开浏览器访问: https://github.com/你的用户名/cool-desktop-app/actions
```

构建完成后，你就可以在 Windows 上安装测试了！
