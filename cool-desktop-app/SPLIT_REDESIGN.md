# SSH 终端分屏功能重构说明

## 问题诊断

### 之前的架构问题
1. **单一全局布局模型**：所有 tabs 共享一个全局 `layout` 树
2. **状态混乱**：点击标签时 `focusSession` 会**替换**全局 layout 中的节点
3. **结果**：
   - 点击标签 A 会改变全局 layout，破坏标签 B 的分屏结构
   - Session 输出可能被路由到错误的终端，造成乱码
   - 切换标签后之前的分屏布局丢失

### 根本原因
**错误模型**：全局共享布局树
**正确模型**：每个标签拥有独立布局树（Xshell 模型）

## 新架构设计

### 核心概念

```typescript
// 1. Session（会话）- 全局资源
//    一个 SSH 连接，可以被多个 Tab 共享
interface Session {
  sessionId: string;
  info: SessionInfo;
  config?: SshConfig;
}

// 2. Tab（标签页）- 独立布局容器
//    每个 Tab 拥有自己的布局树和活动面板
interface SessionTab {
  tabId: string;              // 唯一标识
  sessionId: string;          // 该 Tab 的主会话
  displayName: string;
  info: SessionInfo;
  config?: SshConfig;
  layout: LayoutNode;         // ⭐ 每个 Tab 独立的布局树
  activeSessionId: string;    // ⭐ Tab 内部的活动面板
}

// 3. LayoutNode（布局节点）
//    递归树结构：leaf（终端面板）或 split（分割容器）
type LayoutNode =
  | { type: 'leaf'; sessionId: string }
  | { type: 'split'; direction: 'row' | 'column'; children: LayoutNode[]; sizes: number[] }
```

### 层级结构（Xshell 模型）

```
Window (主窗口)
├── TabBar (标签栏)
│   ├── Tab 1 (标签页 1)
│   ├── Tab 2 (标签页 2) ← 当前活动
│   └── Tab 3 (标签页 3)
│
└── ContentArea (内容区域)
    └── Tab 2 的 Layout Tree (布局树)
        ├── Split (水平分割)
        │   ├── Pane A (终端面板 A) ← 活动
        │   └── Pane B (终端面板 B)
        └── ...
```

### 核心组件职责

#### 1. `sessionStore.ts` - 状态管理
- **全局 Session 注册表**：`sessions: Map<string, Session>`
- **Tab 列表**：`tabs: SessionTab[]`，每个 Tab 独立管理布局
- **当前活动 Tab**：`activeTabId: string | null`

**关键操作**：
- `registerSession()`：注册新会话到全局池
- `addTab(sessionId, name)`：创建新 Tab，初始布局为单面板
- `setActiveTab(tabId)`：切换 Tab（切换整个布局树）
- `focusPane(sessionId)`：激活当前 Tab 内的某个面板
- `splitPane(target, new, dir, pos)`：在当前 Tab 内分屏
- `closePane(sessionId)`：关闭当前 Tab 内的某个面板

#### 2. `TerminalHost.tsx` - 终端管理器
- 为每个 Session 维护一个**持久化的 DOM 容器**
- 使用 `appendChild` 移动容器到对应的插槽（不触发 React 重新挂载）
- 隐藏区域保持后台终端的 SSH 连接和滚动历史

**关键逻辑**：
```typescript
// 1. 获取当前活动 Tab 的布局
const activeTab = tabs.find(t => t.tabId === activeTabId);
const layout = activeTab?.layout || null;

// 2. 渲染当前 Tab 的布局树
<SplitLayout node={layout} ... />

// 3. 为所有 Session 创建持久化终端（Portal）
{Array.from(sessions.values()).map(session => 
  createPortal(<TerminalPanel />, getContainer(session.sessionId))
)}
```

#### 3. `SplitLayout.tsx` - 布局渲染器
- 递归渲染当前 Tab 的布局树
- `Leaf`：终端面板插槽，支持拖放分屏
- `Split`：分割容器，支持拖拽调整大小
- 调用 `focusPane()` 激活面板，调用 `splitPane()` 执行分屏

#### 4. `App.tsx` - UI 协调层
- 渲染 Tab 栏
- 处理 Tab 点击：`setActiveTab(tab.tabId)`
- 处理 Tab 关闭：`removeTab(tab.tabId)` + 断开未共享的 Session
- 处理右键菜单：分屏、复制会话

## 操作流程

### 1. 创建新连接
```
SessionManager → sshConnect() → registerSession() → addTab()
                                                      ↓
                                          Tab { layout: leaf(sessionId) }
```

### 2. 切换标签
```
用户点击 Tab 2 → setActiveTab(tab2.id)
                ↓
TerminalHost 读取 tab2.layout → 渲染 tab2 的布局树
                ↓
移动对应 Session 的容器到可见插槽
```

### 3. 分屏操作（在当前 Tab 内）
```
右键菜单 "Split Right" → handleSplitInDirection()
                          ↓
                   创建新 SSH 连接 → registerSession()
                          ↓
                   splitPane(activeSessionId, newSessionId, 'row', 'after')
                          ↓
                   修改当前 Tab 的 layout 树：
                   leaf(active) → split { children: [leaf(active), leaf(new)] }
```

### 4. 关闭面板
```
closePane(sessionId)
  ↓
从当前 Tab 的 layout 中移除该 leaf
  ↓
如果 layout 变为空 → removeTab()
```

### 5. 关闭标签
```
removeTab(tabId)
  ↓
收集该 Tab 的 layout 中所有 sessionId
  ↓
检查每个 Session 是否在其他 Tab 中使用
  ↓
如果未共享 → sshDisconnect() + unregisterSession()
```

## 关键改进

### ✅ 问题 1：标签切换后分屏丢失
**之前**：全局 layout，切换 Tab 会替换节点
**现在**：每个 Tab 独立 layout，切换 Tab = 切换整个树

### ✅ 问题 2：输出串到错误的终端
**之前**：Session 和 Tab 混淆，输出路由错误
**现在**：Session 是全局资源，Terminal 通过 sessionId 精确订阅

### ✅ 问题 3：拖放标签到分屏槽位失败
**之前**：全局 layout 导致拖放逻辑错误
**现在**：拖放只修改当前 Tab 的 layout，逻辑清晰

### ✅ 问题 4：分屏后乱码
**之前**：可能共享了同一个 Session 的输出流
**现在**：每个分屏面板绑定独立的 Session，通过 `sessionId` 严格隔离

## 测试验证

### 测试场景 1：多标签分屏独立性
1. 创建标签 A，分屏成 2 个面板
2. 创建标签 B，分屏成 3 个面板
3. 切换回标签 A
4. **预期**：标签 A 仍然是 2 个面板，布局完整
5. **预期**：标签 B 仍然是 3 个面板，布局完整

### 测试场景 2：Session 共享
1. 在标签 A 中连接到 server1
2. 右键复制会话，分屏
3. 在标签 B 中也连接到 server1
4. 关闭标签 A
5. **预期**：server1 的连接仍然活跃（被标签 B 使用）
6. 关闭标签 B
7. **预期**：server1 的连接被正确断开

### 测试场景 3：输出隔离
1. 标签 A 分屏成 2 个面板，连接到不同的服务器
2. 在两个面板中同时执行命令
3. **预期**：左面板的输出不会出现在右面板
4. **预期**：没有乱码或串流

### 测试场景 4：拖放分屏
1. 创建标签 A 和标签 B
2. 将标签 B 拖放到标签 A 的右侧区域
3. **预期**：标签 A 变成左右分屏，左边原内容，右边标签 B 的会话
4. **预期**：标签 B 从标签栏消失（被合并）

## 迁移说明

### API 变化

**移除的方法**：
- ~~`addSession(sessionId, name)`~~ → 分为 `registerSession()` + `addTab()`
- ~~`removeSession(sessionId)`~~ → 分为 `closePane()` + `removeTab()`
- ~~`focusSession(sessionId)`~~ → 改为 `setActiveTab()` + `focusPane()`
- ~~`splitWithSession()`~~ → 改为 `splitPane()`

**新增的方法**：
- `registerSession(sessionId, info, config)`：注册会话到全局池
- `unregisterSession(sessionId)`：从全局池移除
- `addTab(sessionId, name)`：创建新标签
- `removeTab(tabId)`：移除标签
- `setActiveTab(tabId)`：切换标签
- `focusPane(sessionId)`：激活面板
- `splitPane(target, new, dir, pos)`：分屏
- `closePane(sessionId)`：关闭面板

### 兼容层

为了保持部分旧代码兼容，提供了 getter：
```typescript
get activeSessionId(): string | null {
  const activeTab = tabs.find(t => t.tabId === activeTabId);
  return activeTab?.activeSessionId || null;
}

get layout(): LayoutNode | null {
  const activeTab = tabs.find(t => t.tabId === activeTabId);
  return activeTab?.layout || null;
}
```

## 总结

这次重构从根本上修正了架构模型：

**核心转变**：全局共享布局 → 每个标签独立布局（Xshell 模型）

**关键原则**：
1. **Session 是全局资源**：可被多个 Tab/Pane 共享
2. **Tab 是布局容器**：拥有独立的布局树和活动状态
3. **Pane 是 UI 插槽**：显示某个 Session 的终端
4. **切换 Tab = 切换整个布局树**：不修改其他 Tab
5. **分屏只影响当前 Tab**：不影响其他 Tab 的布局

这样的设计确保了：
- ✅ 标签之间完全隔离
- ✅ Session 输出精确路由
- ✅ 布局状态持久化
- ✅ 拖放逻辑清晰
- ✅ 无乱码无串流

