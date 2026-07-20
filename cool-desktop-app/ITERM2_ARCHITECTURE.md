# iTerm2/Xshell 分屏架构 - 正确实现

## 核心概念

### 数据模型

```
Window (窗口)
  └── Layout (分屏布局树)
      ├── Pane 1 (左窗格)
      │   ├── TabBar (标签栏 - 属于这个窗格)
      │   │   ├── Tab A
      │   │   ├── Tab B
      │   │   └── Tab C (active) ← 点击切换这个窗格的内容
      │   └── Terminal (显示 active tab 的 session)
      │
      └── Split (分割容器)
          ├── Pane 2 (右上窗格)
          │   ├── TabBar
          │   │   ├── Tab D (active)
          │   │   └── Tab E
          │   └── Terminal (显示 Tab D 的 session)
          │
          └── Pane 3 (右下窗格)
              ├── TabBar
              │   └── Tab F (active)
              └── Terminal (显示 Tab F 的 session)
```

### 关键原则

1. **窗格（Pane）是独立的容器**
   - 每个窗格有自己的标签栏
   - 标签栏跟着窗格走
   - 点击窗格的标签 = 切换该窗格显示的内容

2. **分屏是窗格之间的关系**
   - 分屏 = 创建新窗格
   - Layout 树描述窗格之间的空间关系
   - Split 节点有 direction (row/column) 和 sizes

3. **Session 是全局资源**
   - 一个 SSH 连接
   - 可以被多个 Tab 引用
   - 但一个 Tab 只显示一个 Session

## 操作流程

### 1. 创建第一个连接

```
用户连接 SSH
  ↓
registerSession(sessionId, info, config)
  ↓
createPane() → paneId
  ↓
addTabToPane(paneId, sessionId, "server1")
  ↓
结果：
  layout: { type: 'pane', paneId: 'pane_1' }
  panes: {
    'pane_1': {
      tabs: [{ tabId: 'tab_1', sessionId: 'session_1' }],
      activeTabId: 'tab_1'
    }
  }
```

### 2. 在同一个窗格添加新标签

```
用户连接新 SSH
  ↓
registerSession(sessionId2, info, config)
  ↓
addTabToPane(activePaneId, sessionId2, "server2")
  ↓
结果：
  layout: 不变 (还是单个 pane)
  panes: {
    'pane_1': {
      tabs: [
        { tabId: 'tab_1', sessionId: 'session_1' },
        { tabId: 'tab_2', sessionId: 'session_2' }  ← 新增
      ],
      activeTabId: 'tab_2'  ← 切换到新标签
    }
  }
```

### 3. 分屏操作

```
用户右键某个窗格 → Split Right
  ↓
创建新 SSH 连接 → sessionId3
  ↓
registerSession(sessionId3, info, config)
  ↓
splitPane(activePaneId, 'row', 'after', sessionId3)
  ↓
结果：
  layout: {
    type: 'split',
    direction: 'row',
    children: [
      { type: 'pane', paneId: 'pane_1' },  ← 原窗格
      { type: 'pane', paneId: 'pane_2' }   ← 新窗格
    ],
    sizes: [0.5, 0.5]
  }
  panes: {
    'pane_1': {
      tabs: [tab_1, tab_2],
      activeTabId: 'tab_2'
    },
    'pane_2': {  ← 新窗格
      tabs: [{ tabId: 'tab_3', sessionId: 'session_3' }],
      activeTabId: 'tab_3'
    }
  }
```

### 4. 点击标签

```
用户点击 Pane 1 的 Tab A
  ↓
setActiveTabInPane('pane_1', 'tab_1')
  ↓
结果：
  - Pane 1 的内容切换到显示 Tab A 的 session
  - Pane 2 不受影响
  - activePaneId 切换到 'pane_1'
```

### 5. 拖放标签到另一个窗格

```
用户拖动 Pane 1 的 Tab A 到 Pane 2
  ↓
moveTabBetweenPanes('tab_1', 'pane_1', 'pane_2')
  ↓
结果：
  panes: {
    'pane_1': {
      tabs: [tab_2],  ← Tab A 被移除
      activeTabId: 'tab_2'
    },
    'pane_2': {
      tabs: [tab_3, tab_1],  ← Tab A 被添加
      activeTabId: 'tab_1'    ← 激活被拖入的标签
    }
  }
```

### 6. 关闭标签

```
用户关闭 Pane 2 的最后一个标签
  ↓
removeTabFromPane('pane_2', 'tab_3')
  ↓
检测到 pane_2 没有标签了
  ↓
removePane('pane_2')
  ↓
结果：
  layout: { type: 'pane', paneId: 'pane_1' }  ← 折叠回单窗格
  panes: {
    'pane_1': { tabs: [tab_2], activeTabId: 'tab_2' }
  }
```

## UI 组件结构

```jsx
<App>
  <Sidebar>
    <SessionManager />  {/* 创建新连接 */}
    <FileExplorer />
    <PerformanceMonitor />
    <BatchExecution />
  </Sidebar>

  <MainArea>
    <PaneLayout layout={layout}>  {/* 递归渲染 layout 树 */}
      {/* 渲染每个 Pane */}
      <PaneContainer paneId="pane_1">
        <TabBar pane={pane1}>
          {pane1.tabs.map(tab =>
            <Tab
              active={tab.tabId === pane1.activeTabId}
              onClick={() => setActiveTabInPane(pane1.paneId, tab.tabId)}
            />
          )}
        </TabBar>
        <TerminalHost sessionId={activeTab.sessionId} />
      </PaneContainer>

      <PaneContainer paneId="pane_2">
        <TabBar pane={pane2}>
          {/* ... */}
        </TabBar>
        <TerminalHost sessionId={activeTab.sessionId} />
      </PaneContainer>
    </PaneLayout>
  </MainArea>
</App>
```

## 关键实现点

### 1. PaneLayout 组件

递归渲染 layout 树：
- `type: 'pane'` → 渲染 PaneContainer
- `type: 'split'` → 渲染 Splitter 容器，递归子节点

### 2. PaneContainer 组件

每个窗格的容器：
- 渲染该窗格的 TabBar
- 渲染 active tab 的 Terminal
- 处理窗格级别的右键菜单（分屏、关闭窗格）

### 3. TabBar 组件

窗格的标签栏：
- 渲染该窗格的所有 tabs
- 点击标签 → setActiveTabInPane(paneId, tabId)
- 关闭标签 → removeTabFromPane(paneId, tabId)
- 拖放标签 → moveTabBetweenPanes(...)

### 4. TerminalHost 组件

管理所有终端实例：
- 为每个 Session 创建持久化的 Terminal DOM
- 根据每个 Pane 的 activeTab，将对应的 Terminal 移动到对应的插槽
- 使用 Portal 和 appendChild 避免重新挂载

### 5. SessionManager 组件

创建新连接：
```typescript
const handleConnect = async (config) => {
  const sessionId = await sshConnect(config);
  registerSession(sessionId, info, config);
  
  // 如果没有窗格，创建第一个
  if (!layout) {
    const paneId = createPane();
    addTabToPane(paneId, sessionId, displayName);
  } else {
    // 在当前活动窗格添加新标签
    addTabToPane(activePaneId, sessionId, displayName);
  }
};
```

## 与其他功能的集成

### FileExplorer

使用当前活动 session：
```typescript
const activeSessionId = useSessionStore((state) => state.getActiveSession());
```

### PerformanceMonitor

同上，使用 `getActiveSession()`。

### BatchExecution

获取所有 sessions：
```typescript
const sessions = useSessionStore((state) => state.sessions);
const allSessionIds = Array.from(sessions.keys());
```

## 总结

**核心转变**：
- ❌ 之前：全局标签栏 + 全局 layout（标签点击替换 layout 节点）
- ✅ 现在：每个窗格独立标签栏（标签点击切换该窗格内容）

**分屏逻辑**：
- ❌ 之前：在标签内分屏（错误理解）
- ✅ 现在：创建新窗格，新窗格有新标签栏

**标签栏位置**：
- ❌ 之前：全局顶部
- ✅ 现在：每个窗格有自己的标签栏
