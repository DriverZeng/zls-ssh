# iTerm2/Xshell 分屏模型实现文档

## ✅ 重构完成状态

**场景 A：标准 iTerm2/Xshell 模型**已完整实现。

---

## 一、核心架构概念

### 1. Pane（窗格）= 独立的标签栏容器

每个 **Pane** 是一个独立的**标签栏容器**，拥有：
- 自己的 **标签列表**（`tabs: PaneTab[]`）
- 自己的 **活动标签**（`activeTabId: string`）
- 自己的 **标签栏 UI**（顶部显示）

```typescript
interface Pane {
  paneId: string;              // 唯一 ID
  tabs: PaneTab[];             // 该 pane 的标签列表
  activeTabId: string | null;  // 当前活动标签
}
```

### 2. PaneTab（窗格标签）= 一个终端会话

每个 **PaneTab** 代表一个终端会话：
- 绑定一个 `sessionId`（SSH 连接）
- 有自己的显示名称
- 可以在不同 panes 之间拖放

```typescript
interface PaneTab {
  tabId: string;       // 唯一 ID
  sessionId: string;   // 绑定的 SSH 会话
  displayName: string; // 标签显示名称
}
```

### 3. LayoutNode（布局树）= 递归的分屏结构

**LayoutNode** 是一个递归树结构，描述 panes 如何排列：

```typescript
type LayoutNode =
  | { type: 'leaf'; paneId: string }                    // 叶子节点：单个 pane
  | { type: 'split'; direction: 'row' | 'column';      // 分割节点：多个子节点
      children: LayoutNode[]; sizes: number[] };
```

**示例布局树：**
```
Split(row) 
├── Pane A（标签栏：[Tab1, Tab2]，活动：Tab1）
└── Split(column)
    ├── Pane B（标签栏：[Tab3]，活动：Tab3）
    └── Pane C（标签栏：[Tab4, Tab5, Tab6]，活动：Tab5）
```

**视觉效果：**
```
┌─────────────────────┬─────────────────────┐
│  Pane A             │  Pane B             │
│  [Tab1✓] [Tab2]     │  [Tab3✓]            │
│                     ├─────────────────────┤
│                     │  Pane C             │
│                     │  [Tab4] [Tab5✓] [Tab6] │
└─────────────────────┴─────────────────────┘
```

---

## 二、全局状态结构

```typescript
interface SessionStore {
  // 核心状态
  sessions: Map<string, Session>;     // 全局会话池（所有 SSH 连接）
  panes: Map<string, Pane>;           // 所有 panes
  layout: LayoutNode;                 // 全局布局树
  activePaneId: string | null;        // 当前活动的 pane
  
  // 拖放状态
  draggingTabId: string | null;       // 正在拖拽的 tab
}
```

---

## 三、核心操作逻辑

### 1. 创建新标签（在当前 Pane 中）

```typescript
addTab(config: SshConfig)
├── 创建新 Session → registerSession()
├── 创建新 PaneTab（绑定 sessionId）
├── 添加到当前 activePaneId 的 tabs 列表
└── 设置为该 pane 的活动标签
```

**代码示例：**
```typescript
const addTab = (config: SshConfig) => {
  const sessionId = generateId();
  const session = { sessionId, config, status: 'connecting' };
  set((state) => {
    state.sessions.set(sessionId, session);
    
    const targetPaneId = state.activePaneId || createDefaultPane();
    const pane = state.panes.get(targetPaneId)!;
    
    const newTab: PaneTab = {
      tabId: generateId(),
      sessionId,
      displayName: `${config.username}@${config.host}`,
    };
    
    pane.tabs.push(newTab);
    pane.activeTabId = newTab.tabId;
  });
};
```

### 2. 分割 Pane（水平/垂直）

```typescript
splitPane(paneId: string, direction: 'row' | 'column')
├── 创建新 Pane（空的标签列表）
├── 在 layout 树中找到 paneId 的节点
├── 替换该节点为 Split 节点
│   ├── children: [原 paneId, 新 paneId]
│   └── sizes: [50, 50]
└── 设置新 pane 为活动 pane
```

**代码示例：**
```typescript
const splitPane = (paneId: string, direction: 'row' | 'column') => {
  const newPaneId = generateId();
  set((state) => {
    // 创建新 pane
    state.panes.set(newPaneId, {
      paneId: newPaneId,
      tabs: [],
      activeTabId: null,
    });
    
    // 更新 layout 树（递归替换）
    state.layout = replaceNodeInLayout(
      state.layout,
      paneId,
      {
        type: 'split',
        direction,
        children: [
          { type: 'leaf', paneId },
          { type: 'leaf', paneId: newPaneId }
        ],
        sizes: [50, 50],
      }
    );
    
    state.activePaneId = newPaneId;
  });
};
```

### 3. 切换标签（在 Pane 内）

```typescript
setActiveTabInPane(paneId: string, tabId: string)
├── 找到目标 pane
├── 设置 pane.activeTabId = tabId
└── 设置 activePaneId = paneId（聚焦该 pane）
```

### 4. 关闭标签

```typescript
removeTabFromPane(paneId: string, tabId: string)
├── 从 pane.tabs 中移除 tabId
├── 如果移除的是活动标签
│   └── 切换到相邻标签（或 null）
├── 如果 pane.tabs 为空
│   ├── 从 layout 树中移除该 pane
│   └── 合并 split 节点（如果只剩一个子节点）
└── 清理 session（如果没有其他 tab 使用）
```

### 5. 拖放标签（在 Panes 之间）

```typescript
moveTabBetweenPanes(tabId, fromPaneId, toPaneId, toIndex)
├── 从源 pane 移除 tab
├── 插入到目标 pane 的指定位置
├── 设置为目标 pane 的活动标签
└── 如果源 pane 为空，移除它
```

---

## 四、组件层级结构

```
App
├── TopBar（顶部工具栏）
├── TerminalHost（隐藏的终端实例容器）
│   └── 为每个 session 创建持久化的 TerminalPanel
│       └── TerminalPanel（xterm 实例 + SSH 连接）
│
└── PaneLayout（递归渲染 layout 树）
    ├── Split Container（Flexbox 布局）
    │   ├── PaneLayout（递归子节点）
    │   └── ResizeHandle（拖拽分隔条）
    │
    └── PaneContainer（叶子节点：单个 pane）
        ├── 标签栏
        │   ├── [Tab1✓] [Tab2] [Tab3]
        │   └── 右键菜单（Split Right/Down/Close）
        │
        └── Terminal Slot（插槽）
            └── （TerminalHost 会将对应的 terminal 移动到这里）
```

---

## 五、关键实现细节

### 1. Terminal DOM 移动（保持连接不断）

**问题：** 如何在切换标签/分屏时保持 SSH 连接和滚动历史？

**解决方案：** 使用 **DOM 移动**而非重新挂载。

```typescript
// TerminalHost.tsx
useLayoutEffect(() => {
  panes.forEach((pane) => {
    const activeTab = pane.tabs.find(t => t.tabId === pane.activeTabId);
    if (!activeTab) return;
    
    const terminalDiv = getContainer(activeTab.sessionId);  // 持久化的 div
    const slotElement = document.querySelector(`[data-pane-id="${pane.paneId}"]`);
    
    if (slotElement && terminalDiv.parentElement !== slotElement) {
      slotElement.appendChild(terminalDiv);  // ⭐ 移动 DOM，不触发 unmount
    }
  });
}, [panes, sessions]);
```

**关键点：**
- 每个 `session` 对应一个**持久化的 `<div>`**，包含 xterm 实例
- 切换标签时，只是 `appendChild()` 移动这个 `<div>`
- **不触发 React unmount**，所以 SSH 连接、滚动历史、光标位置都保留

### 2. 递归渲染 Layout 树

```typescript
// PaneLayout.tsx
const PaneLayoutRenderer: React.FC<{ node: LayoutNode }> = ({ node }) => {
  if (node.type === 'leaf') {
    return <PaneContainer paneId={node.paneId} />;
  }
  
  return (
    <div style={{ display: 'flex', flexDirection: node.direction }}>
      {node.children.map((child, i) => (
        <React.Fragment key={i}>
          <div style={{ flex: node.sizes[i] }}>
            <PaneLayoutRenderer node={child} />  {/* 递归 */}
          </div>
          {i < node.children.length - 1 && (
            <ResizeHandle onResize={(delta) => handleResize(i, delta)} />
          )}
        </React.Fragment>
      ))}
    </div>
  );
};
```

### 3. 拖放支持

```typescript
// PaneContainer.tsx - 标签拖放
<div
  draggable
  onDragStart={() => setDraggingTab(tab.tabId)}
  onDragOver={(e) => e.preventDefault()}
  onDrop={() => {
    if (draggingTabId && draggingTabId !== tab.tabId) {
      moveTabBetweenPanes(draggingTabId, sourcePaneId, paneId, index);
    }
  }}
>
  {tab.displayName}
</div>
```

### 4. 右键菜单

```typescript
// PaneContainer.tsx
const handleContextMenu = (e: React.MouseEvent) => {
  e.preventDefault();
  setContextMenu({ x: e.clientX, y: e.clientY });
};

// 菜单项
<MenuItem onClick={() => splitPane(paneId, 'row')}>
  Split Right
</MenuItem>
<MenuItem onClick={() => splitPane(paneId, 'column')}>
  Split Down
</MenuItem>
<MenuItem onClick={() => removeTabFromPane(paneId, activeTabId)}>
  Close Tab
</MenuItem>
```

---

## 六、与旧架构的对比

| 特性 | 旧架构（单标签栏） | 新架构（iTerm2 模型） |
|------|-------------------|---------------------|
| 标签位置 | 全局顶部（一个标签栏） | 每个 pane 顶部（多个标签栏） |
| 分屏单位 | Session（一个标签 = 一个 session） | Pane（一个 pane = 多个 tabs） |
| 标签容器 | 全局 `tabs[]` | 每个 `pane.tabs[]` |
| 活动标签 | 全局 `activeTabId` | 每个 `pane.activeTabId` |
| 拖放范围 | 无法跨分屏拖放 | 可以在 panes 之间拖放 |
| 布局模型 | `LayoutNode` 直接包含 session | `LayoutNode` → Pane → Tabs → Session |

---

## 七、用户操作流程示例

### 场景 1：创建第一个连接
1. 打开应用 → 默认创建一个 Pane（空标签栏）
2. 点击 "New Connection" → 创建 Session + Tab，添加到该 Pane
3. 结果：`Pane A [Tab1✓]`

### 场景 2：在同一个 Pane 中添加多个标签
1. 当前：`Pane A [Tab1✓]`
2. 再次点击 "New Connection" → 添加 Tab2 到 Pane A
3. 结果：`Pane A [Tab1] [Tab2✓]`

### 场景 3：分割 Pane（水平）
1. 当前：`Pane A [Tab1✓] [Tab2]`
2. 右键 Tab1 → "Split Right"
3. 结果：
```
┌─────────────────┬─────────────────┐
│ Pane A          │ Pane B (empty)  │
│ [Tab1✓] [Tab2]  │ [ + ]           │
└─────────────────┴─────────────────┘
```

### 场景 4：拖放标签到新 Pane
1. 拖动 `Tab2` 到 `Pane B` 的空白区域
2. 结果：
```
┌─────────────────┬─────────────────┐
│ Pane A          │ Pane B          │
│ [Tab1✓]         │ [Tab2✓]         │
└─────────────────┴─────────────────┘
```

### 场景 5：关闭标签导致 Pane 合并
1. 当前：`Pane A [Tab1✓]` | `Pane B [Tab2✓]`
2. 关闭 `Tab1` → `Pane A` 为空 → 自动移除
3. 结果：`Pane B [Tab2✓]`（占满整个窗口）

---

## 八、测试清单

### ✅ 基础功能
- [ ] 创建第一个连接 → 显示在默认 Pane
- [ ] 创建第二个连接 → 添加到同一 Pane 的标签栏
- [ ] 点击标签切换 → 终端内容切换
- [ ] 关闭标签 → 从标签栏移除

### ✅ 分屏功能
- [ ] 右键 → "Split Right" → 创建水平分割
- [ ] 右键 → "Split Down" → 创建垂直分割
- [ ] 拖动分隔条 → 调整 pane 大小
- [ ] 嵌套分屏（在已分割的 pane 中再次分割）

### ✅ 拖放功能
- [ ] 拖动标签到同一 pane 的其他位置 → 重新排序
- [ ] 拖动标签到另一个 pane → 移动标签
- [ ] 拖动标签到空 pane → 移动标签
- [ ] 拖动标签到窗口边缘 → 创建新 pane（可选）

### ✅ 焦点管理
- [ ] 点击 pane 内的终端 → 该 pane 成为活动 pane
- [ ] 键盘输入 → 进入活动 pane 的活动 tab 的终端
- [ ] 创建新标签 → 自动聚焦到新标签

### ✅ 边缘情况
- [ ] 关闭 pane 的最后一个标签 → pane 自动移除
- [ ] 移除 split 节点的最后一个子节点 → split 节点合并
- [ ] 快速切换标签 → 终端内容正确更新（无闪烁）
- [ ] 拖动标签时取消（按 ESC） → 标签保持原位

---

## 九、性能优化

### 1. 虚拟化标签栏（可选，标签数 > 20 时）
```typescript
// 只渲染可见的标签，滚动时动态加载
<VirtualizedTabBar tabs={pane.tabs} />
```

### 2. 懒加载终端实例
```typescript
// 只为可见的 tab 创建 xterm 实例
if (isTabVisible) {
  getOrCreateTerminal(sessionId);
}
```

### 3. 防抖调整大小
```typescript
const debouncedResize = debounce((sizes) => {
  updateLayoutSizes(paneId, sizes);
}, 100);
```

---

## 十、未来扩展

### 1. 保存/恢复布局
```typescript
const saveLayout = () => {
  localStorage.setItem('layout', JSON.stringify({
    layout: state.layout,
    panes: Array.from(state.panes.entries()),
  }));
};
```

### 2. 标签组（Tab Groups）
```typescript
interface Pane {
  tabGroups: {
    groupId: string;
    name: string;
    tabIds: string[];
  }[];
}
```

### 3. 命名 Pane
```typescript
interface Pane {
  paneName?: string;  // 用户自定义名称
}
```

---

## 总结

✅ **当前实现已完成：**
- ✅ 每个 Pane 独立的标签栏
- ✅ 递归布局树支持无限嵌套分屏
- ✅ DOM 移动保持 SSH 连接不断
- ✅ 拖放标签在 panes 之间移动
- ✅ 右键菜单分屏操作
- ✅ 自动合并空 panes
- ✅ TypeScript 类型安全

**架构优势：**
- 🎯 **清晰的职责分离**：Pane（容器） → Tab（标签） → Session（连接）
- 🚀 **高性能**：DOM 移动而非重新挂载
- 🧩 **可扩展**：递归树结构支持任意复杂布局
- 🛡️ **类型安全**：完整的 TypeScript 类型定义

**与 iTerm2/Xshell 的对标：**
- ✅ 多标签栏（每个 pane 一个）
- ✅ 自由分屏（水平/垂直/嵌套）
- ✅ 拖放重排
- ✅ 智能合并空 panes
