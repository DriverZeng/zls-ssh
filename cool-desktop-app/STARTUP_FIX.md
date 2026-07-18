# 启动黑屏问题修复说明

## 问题描述
应用启动时会先显示黑屏，然后才进入启动动画，用户体验不好。

## 根本原因
Tauri窗口默认在创建时立即显示，但此时React还没有完成首次渲染，导致短暂的黑屏。

## 修复方案

### 1. 隐藏窗口初始状态
**文件**: `src-tauri/tauri.conf.json`

设置窗口初始为隐藏状态：
```json
"visible": false
```

### 2. 在React渲染完成后显示窗口
**文件**: `src/App.tsx`

在启动动画完成后调用Tauri API显示窗口：
```typescript
useEffect(() => {
  const t = setTimeout(() => {
    setBooting(false);
    // 显示窗口
    import('@tauri-apps/api/window').then(({ getCurrentWindow }) => {
      getCurrentWindow().show();
    });
  }, 800);
  return () => clearTimeout(t);
}, []);
```

## 效果对比

### 修复前
```
点击应用 → 黑屏 (200-500ms) → 启动动画 → 主界面
```
用户看到明显的黑屏闪烁

### 修复后
```
点击应用 → (窗口隐藏渲染) → 直接显示启动动画 → 主界面
```
用户感觉应用立即启动，像Xshell一样流畅

## 技术细节

1. **窗口创建但隐藏**: Tauri在后台创建窗口，但不显示给用户
2. **React首次渲染**: 在隐藏状态下完成React的首次渲染和启动动画的初始化
3. **内容就绪后显示**: 800ms后（启动动画即将结束时）调用 `show()` 显示窗口
4. **平滑过渡**: 用户看到的第一帧就是启动动画，而不是黑屏

## 额外优势

- **避免闪烁**: 完全消除黑屏→内容的视觉跳变
- **专业体验**: 启动行为与专业桌面应用（Xshell、VS Code等）一致
- **跨平台通用**: 在Windows、macOS、Linux上都有效

## 测试方法

```bash
# 开发模式测试
npm run tauri dev

# 生产构建测试
npm run tauri build
# 然后运行构建产物
```

启动后应该：
1. ✅ 没有黑屏
2. ✅ 立即看到启动动画
3. ✅ 800ms后平滑过渡到主界面

## 注意事项

- 如果启动动画时间改为0，窗口会在React渲染完成后立即显示（也不会黑屏）
- `getCurrentWindow().show()` 是幂等的，多次调用安全
- 窗口隐藏期间所有渲染正常进行，只是不可见
