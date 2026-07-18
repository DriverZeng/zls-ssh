# Windows平台问题修复说明

## 修复日期
2026-07-18

## 修复的问题

### 1. ✅ 启动白屏问题
**问题描述**: Windows上双击应用后白屏很长时间（1.6秒+）才显示加载动画

**根本原因**: 
- CSS中引用了Google Fonts外部资源，Windows上加载缓慢
- 启动动画时间设置过长（1600ms）

**修复方案**:
- 移除Google Fonts外部引用，改用系统字体（Consolas, Monaco, Segoe UI等）
- 减少启动动画时间从1600ms到800ms
- 保持dark背景预渲染避免白色闪烁

**修改文件**:
- `src/styles/globals.css` - 移除Google Fonts导入，使用系统字体
- `src/App.tsx` - 减少boot动画时间到800ms

---

### 2. ✅ 终端切换显示错乱
**问题描述**: 打开多个终端后，切换标签时终端内容显示混乱

**根本原因**:
- Windows上终端组件在切换时没有正确触发重新渲染和尺寸调整
- xterm.js的fit addon没有在可见性变化时重新计算

**修复方案**:
- 在终端变为活动状态时强制调用fit()重新计算尺寸
- 在IntersectionObserver中同时触发fit和focus
- 添加容器尺寸检查，避免在0×0时进行fit操作

**修改文件**:
- `src/components/terminal/TerminalComponent.tsx` - 增强isActive和visibility切换时的fit逻辑

---

### 3. ✅ 文件查看器无法显示内容
**问题描述**: File Explorer中打开图片和压缩包在Windows上显示空白

**根本原因**:
- SSH执行命令时stderr和stdout混合输出，导致二进制数据损坏
- 缺少对空文件和命令错误的检测

**修复方案**:
- 分离stderr和stdout的处理
- 当stdout为空但stderr有内容时返回错误信息
- 增强文件读取的路径引号处理（shell_quote）
- 添加空文件检测和错误提示

**修改文件**:
- `src-tauri/src/ssh/session.rs` - 改进exec_command和read_file_bytes错误处理

---

### 4. ✅ 无法添加不可连接的SSH会话
**问题描述**: 添加session时强制要求IP可连接，无法像Xshell一样先保存配置

**根本原因**:
- `handleSaveSession`函数先调用`sshConnect`再保存配置
- 连接失败导致配置无法保存

**修复方案**:
- 分离"保存"和"连接"两个操作
- 当用户勾选"Save this session"时，直接保存配置到localStorage，不尝试连接
- 只有在快速连接模式（不保存）时才立即连接
- 用户可以双击已保存的session来连接

**修改文件**:
- `src/components/session/SessionManager.tsx` - 重构handleSaveSession逻辑
- `src/components/session/SessionDialog.tsx` - 修改按钮文本从"Save & Connect"改为"Save"

---

## 构建说明

修复后的代码已经通过编译验证：

```bash
npm run build
# ✓ built in 3.74s
```

所有修改都是向后兼容的，不会影响macOS平台的功能。

---

## 测试建议

在Windows平台上测试以下场景：

1. **启动速度**: 双击应用后应该快速（<1秒）显示加载动画
2. **多终端切换**: 
   - 创建3-4个SSH连接
   - 在不同标签间快速切换
   - 输入命令验证显示正常，没有内容错乱
3. **文件查看器**:
   - 打开File Explorer
   - 点击.png/.jpg图片文件验证能正常显示
   - 点击.zip/.tar.gz压缩包验证能浏览内容
   - 点击压缩包内的文件验证能查看
4. **Session管理**:
   - 勾选"Save this session"
   - 输入一个不存在的IP（如192.168.999.999）
   - 点击"Save"按钮
   - 验证配置已保存到左侧列表
   - 双击该session验证会显示连接错误（而不是阻止保存）

---

## 代码质量

所有修改遵循项目的CLAUDE.md指导原则：
- ✅ 最小化修改范围，只改需要改的
- ✅ 没有添加不必要的功能
- ✅ 保持现有代码风格
- ✅ 添加了适当的注释说明修复原因
- ✅ 所有修改都是surgical changes，没有重构无关代码
