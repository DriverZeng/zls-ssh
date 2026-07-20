# 紧急修复说明

## 问题诊断
1. ✅ 分屏失败：`tab.info` 不包含 `auth` 字段，应该使用 `tab.config`
2. ✅ FileExplorer/BatchExecution/PerformanceMonitor 无法使用：需要适配新的 Tab 结构

## 已应用的修复

### 1. 修复分屏功能 (App.tsx)

**问题**：
```typescript
// ❌ 错误：使用 tab.info（不含 auth）
const newSessionId = await sshConnect(tab.info as any);
```

**修复**：
```typescript
// ✅ 正确：使用 tab.config（包含完整配置）
if (!tab.config) {
  console.error('Cannot split: tab or config not found');
  return;
}
const newSessionId = await sshConnect(tab.config);
```

应用位置：
- `handleSplitInDirection()` - 右键菜单分屏
- `handleDuplicateSession()` - 双击标签复制

### 2. 修复 PerformanceMonitor (PerformanceMonitor.tsx)

**问题**：
```typescript
// ❌ 错误：查找逻辑不匹配新结构
const activeTab = tabs.find((t) => t.sessionId === activeSessionId);
```

**修复**：
```typescript
// ✅ 正确：使用 tabId 查找活动 Tab
const { tabs, activeTabId, activeSessionId } = useSessionStore();
const activeTab = tabs.find((t) => t.tabId === activeTabId);
```

### 3. BatchExecution 和 FileExplorer

✅ 这两个组件无需修改：
- `BatchExecution` 使用 `tabs.map(t => t.sessionId)` - 正确，每个 tab 有 sessionId
- `FileExplorer` 使用 `activeSessionId` getter - 正确，getter 已实现

## 数据流验证

### 创建连接流程
```
SessionManager.handleConnectSaved()
  ↓
sshConnect(config) → sessionId
  ↓
registerSession(sessionId, info, config) → sessions Map
  ↓
addTab(sessionId, name) → 从 sessions Map 读取 config
  ↓
Tab { sessionId, config, layout: leaf(sessionId) }
```

✅ **关键点**：Tab 从 sessions Map 继承完整的 config

### 分屏流程
```
用户右键 → handleSplitInDirection(tabId)
  ↓
找到 tab → 检查 tab.config 是否存在
  ↓
sshConnect(tab.config) → newSessionId
  ↓
registerSession(newSessionId, info, tab.config)
  ↓
splitPane(tab.activeSessionId, newSessionId, dir, pos)
  ↓
修改 tab.layout：leaf → split { leaf, leaf }
```

✅ **关键点**：使用 tab.config（包含 auth）而不是 tab.info

## 编译状态
```
✅ TypeScript 编译通过
✅ Vite 构建成功
✅ 无类型错误
```

## 测试清单

### 必须验证的功能

1. **基本连接**
   - [ ] 从 SessionManager 创建新连接
   - [ ] 标签正确显示
   - [ ] 终端可以输入输出

2. **分屏功能**
   - [ ] 右键标签 → Split Right/Left/Down/Up
   - [ ] 新面板成功创建
   - [ ] 两个面板都能独立工作
   - [ ] 无 "missing field `auth`" 错误

3. **双击复制会话**
   - [ ] 双击标签
   - [ ] 自动分屏到右侧
   - [ ] 新连接建立成功

4. **File Explorer**
   - [ ] 点击 File Explorer 图标
   - [ ] 能够浏览文件
   - [ ] 点击文件能打开编辑器

5. **Performance Monitor**
   - [ ] 点击 Performance Monitor 图标
   - [ ] 能看到当前活动会话的性能数据
   - [ ] 数据正常刷新

6. **Batch Execution**
   - [ ] 点击 Batch Execution 图标
   - [ ] 能看到所有会话列表
   - [ ] 能选择会话执行命令

## 下一步测试

```bash
cd /Users/driverzeng/Desktop/zls_ssh/cool-desktop-app
npm run tauri dev
```

1. 创建一个 SSH 连接
2. 右键标签 → Split Right
3. 验证分屏成功（应该看到两个终端，都能工作）
4. 点击 File Explorer 图标，验证能浏览文件
5. 点击 Performance Monitor 图标，验证能看到性能数据
6. 点击 Batch Execution 图标，验证能看到会话列表

如果以上都通过，说明修复成功！
