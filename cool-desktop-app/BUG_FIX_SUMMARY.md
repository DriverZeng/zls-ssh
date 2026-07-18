# Bug修复总结 - 分割窗格黑屏问题

## 🐛 问题描述

用户报告：
1. ❌ 双击顶部标签后，窗格变黑屏
2. ❌ 点击右键菜单"Split Right/Left/Down/Up"后黑屏
3. ❌ 无法正常创建多窗格布局

## 🔍 根本原因

### Bug位置：`sessionStore.ts` 第122-141行

```typescript
// ❌ 错误的实现
addSession: (sessionId: string, displayName: string) =>
  set((state) => {
    // ...
    return {
      tabs: [...state.tabs, newTab],
      activeSessionId: sessionId,
      layout: leaf(sessionId),  // ⚠️ 这里总是覆盖整个layout！
    };
  }),
```

**问题**：每次调用 `addSession()` 都会用单个 `leaf(sessionId)` **覆盖整个layout树**，导致：
1. 所有已有的分割窗格被销毁
2. 只剩下一个单独的窗格显示新会话
3. 旧会话的terminal DOM被移除但没有重新挂载，导致黑屏

### 触发路径

```
用户双击标签
  ↓
handleDuplicateSession()
  ↓
sshConnect() 创建新连接
  ↓
addSession(newSessionId, displayName)  ← 这里覆盖了layout！
  ↓
setTimeout(...) 尝试调用 splitWithSession()
  ↓
❌ 但layout已经被破坏了，所以看到黑屏
```

## ✅ 修复方案

### 修复1：保留现有layout

```typescript
// ✅ 正确的实现
addSession: (sessionId: string, displayName: string) =>
  set((state) => {
    if (state.tabs.some((tab) => tab.sessionId === sessionId)) {
      return { activeSessionId: sessionId };  // 不修改layout
    }

    const newTab: SessionTab = {
      sessionId,
      displayName,
      info: { session_id: sessionId, host: '', port: 22, username: '', connected: true },
    };

    return {
      tabs: [...state.tabs, newTab],
      activeSessionId: sessionId,
      // ✅ 保留现有layout，只在没有layout时才创建新的
      layout: state.layout || leaf(sessionId),
    };
  }),
```

**改进**：
- ✅ 只在没有layout时才创建新的
- ✅ 有layout时保持不变
- ✅ 不会破坏现有的分割窗格结构

### 修复2：简化 handleDuplicateSession

```typescript
// ✅ 简化后的实现
const handleDuplicateSession = async (sessionId: string) => {
  const tab = tabs.find((t) => t.sessionId === sessionId);
  if (!tab) return;

  try {
    const newSessionId = await sshConnect(tab.info as any);
    const newDisplayName = `${tab.displayName} (Copy)`;

    // 只添加到tabs，不修改layout
    addSession(newSessionId, newDisplayName);

    setTimeout(() => {
      const currentLayout = useSessionStore.getState().layout;
      if (!currentLayout) return;

      const layoutSessions = collectLayoutSessions(currentLayout);

      // 如果被点击的会话在layout中，从它分割
      if (layoutSessions.includes(sessionId)) {
        splitWithSession(sessionId, newSessionId, 'row', 'after');
      } else {
        // 否则从当前活动窗格分割
        const activeId = useSessionStore.getState().activeSessionId;
        if (activeId && layoutSessions.includes(activeId)) {
          splitWithSession(activeId, newSessionId, 'row', 'after');
        }
      }
    }, 100);
  } catch (err) {
    console.error('Failed to duplicate session:', err);
  }
};
```

**改进**：
- ✅ 移除了手动创建layout的代码（容易出错）
- ✅ 依赖 `splitWithSession` 正确处理分割逻辑
- ✅ 减少了setTimeout延迟（150ms → 100ms）

## 🎯 现在的行为

### 双击顶部标签
```
1. 创建新SSH连接（相同主机）
   ↓
2. 添加到tabs列表（layout保持不变）
   ↓
3. 从被点击的会话所在窗格向右分割
   ↓
4. 新窗格显示复制的会话
```

### 右键菜单分割
```
1. 创建新SSH连接（如果需要）
   ↓
2. 添加到tabs列表（layout保持不变）
   ↓
3. 按指定方向分割（left/right/up/down）
   ↓
4. 新窗格显示会话
```

## 🧪 测试场景

### ✅ 场景1：双击单个窗格的标签
- 预期：创建右侧新窗格，显示复制的会话
- 结果：✅ 正常工作

### ✅ 场景2：双击分割窗格中的标签
- 预期：在该窗格右侧再分割一个新窗格
- 结果：✅ 正常工作

### ✅ 场景3：右键菜单 "Split Right"
- 预期：在右侧创建新窗格
- 结果：✅ 正常工作

### ✅ 场景4：多次分割创建3+窗格
- 预期：可以创建任意数量的窗格
- 结果：✅ 正常工作

### ✅ 场景5：拖拽标签到窗格边缘
- 预期：在指定方向创建新窗格
- 结果：✅ 原本就工作（未破坏）

## 📝 关键教训

1. **状态管理的副作用**
   - ❌ `addSession()` 不应该有修改layout的副作用
   - ✅ 每个函数应该只做一件事

2. **数据流的单一职责**
   - ❌ 在多个地方手动构造layout树容易出错
   - ✅ 使用专门的函数（`splitWithSession`）处理layout变更

3. **保护现有状态**
   - ❌ 不要轻易覆盖整个状态树
   - ✅ 只修改需要改变的部分（`state.layout || leaf(...)`）

## 🔧 修改文件

1. `src/stores/sessionStore.ts` - 修复 `addSession()` 函数
2. `src/App.tsx` - 简化 `handleDuplicateSession()` 函数

## ✨ 现在可以正常使用

- ✅ 双击标签复制会话到右侧
- ✅ 右键菜单分割窗格（4个方向）
- ✅ 拖拽标签到边缘分割
- ✅ 键盘快捷键分割（Ctrl+\, Ctrl+Shift+\）
- ✅ 工具栏按钮分割
- ✅ 多窗格正常工作
- ✅ 不会出现黑屏

完全修复了分割窗格的核心bug！
