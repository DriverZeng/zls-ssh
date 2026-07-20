# iTerm2 模型测试指南

## 🚀 快速启动

```bash
npm run tauri dev
```

---

## 📋 核心测试场景（按优先级）

### ⭐ 测试 1：基础标签管理
**目标：** 验证单个 Pane 的多标签功能

1. 打开应用 → 自动创建第一个连接
2. 点击 "New Connection" → 创建第二个连接
3. **期望：** 顶部显示标签栏 `[Tab1✓] [Tab2]`
4. 点击 Tab1 → 切换到第一个终端
5. 点击 Tab2 → 切换到第二个终端
6. **验证：** 
   - ✅ 标签栏显示正确
   - ✅ 点击标签切换终端内容
   - ✅ 活动标签有视觉标记（✓）
   - ✅ 键盘输入进入活动标签的终端

---

### ⭐⭐ 测试 2：水平分屏
**目标：** 验证左右分屏功能

1. 当前：1 个 Pane，2 个标签 `[Tab1✓] [Tab2]`
2. 右键 Tab1 → 选择 "Split Right"
3. **期望：** 窗口左右分割成 2 个 Panes
   ```
   ┌─────────────────┬─────────────────┐
   │ Pane A          │ Pane B (empty)  │
   │ [Tab1✓] [Tab2]  │ [ + ]           │
   └─────────────────┴─────────────────┘
   ```
4. 在 Pane B 点击 "+" → 创建新连接 Tab3
5. **验证：**
   - ✅ 两个 Panes 各有独立标签栏
   - ✅ Pane A 保留原有的 2 个标签
   - ✅ Pane B 有自己的新标签
   - ✅ 点击不同 Pane 切换焦点
   - ✅ 拖动中间的分隔条可以调整大小

---

### ⭐⭐⭐ 测试 3：垂直分屏（嵌套）
**目标：** 验证上下分屏和嵌套布局

1. 当前：2 个 Panes（左右分割）
2. 右键 Pane B 的标签 → 选择 "Split Down"
3. **期望：** Pane B 上下分割
   ```
   ┌─────────────────┬─────────────────┐
   │ Pane A          │ Pane B          │
   │ [Tab1✓] [Tab2]  │ [Tab3✓]         │
   │                 ├─────────────────┤
   │                 │ Pane C (empty)  │
   │                 │ [ + ]           │
   └─────────────────┴─────────────────┘
   ```
4. **验证：**
   - ✅ 3 个 Panes 各有独立标签栏
   - ✅ 布局正确（左侧一列，右侧上下两行）
   - ✅ 可以调整所有分隔条
   - ✅ 点击任意 Pane 切换焦点

---

### ⭐⭐ 测试 4：标签拖放（Pane 内重排）
**目标：** 验证同一 Pane 内标签重新排序

1. 当前：Pane A 有 `[Tab1✓] [Tab2]`
2. 拖动 Tab2 到 Tab1 左侧
3. **期望：** 标签顺序变为 `[Tab2] [Tab1✓]`
4. **验证：**
   - ✅ 标签顺序改变
   - ✅ 活动标签不变
   - ✅ 拖动时有视觉反馈

---

### ⭐⭐⭐ 测试 5：标签拖放（跨 Pane 移动）
**目标：** 验证标签在 Panes 之间移动

1. 当前：
   - Pane A: `[Tab1✓] [Tab2]`
   - Pane B: `[Tab3✓]`
2. 拖动 Tab2 到 Pane B 的标签栏
3. **期望：**
   - Pane A: `[Tab1✓]`
   - Pane B: `[Tab3] [Tab2✓]`
4. **验证：**
   - ✅ Tab2 从 Pane A 移除
   - ✅ Tab2 添加到 Pane B
   - ✅ Tab2 成为 Pane B 的活动标签
   - ✅ Pane B 自动获得焦点
   - ✅ SSH 连接保持不断（测试方法：在 Tab2 中运行 `top`，拖动后 `top` 仍在运行）

---

### ⭐⭐ 测试 6：关闭标签（保留 Pane）
**目标：** 验证关闭标签不影响其他标签

1. 当前：Pane A 有 `[Tab1✓] [Tab2]`
2. 点击 Tab1 的关闭按钮（×）
3. **期望：** Pane A 变为 `[Tab2✓]`
4. **验证：**
   - ✅ Tab1 被移除
   - ✅ Tab2 自动成为活动标签
   - ✅ Pane A 仍然存在
   - ✅ Tab1 的 SSH 连接关闭

---

### ⭐⭐⭐ 测试 7：关闭最后一个标签（自动合并 Pane）
**目标：** 验证空 Pane 自动移除

1. 当前：
   ```
   ┌─────────────────┬─────────────────┐
   │ Pane A [Tab1✓]  │ Pane B [Tab2✓]  │
   └─────────────────┴─────────────────┘
   ```
2. 关闭 Tab1（Pane A 的最后一个标签）
3. **期望：** Pane A 消失，Pane B 占满整个窗口
   ```
   ┌───────────────────────────────────┐
   │ Pane B [Tab2✓]                    │
   └───────────────────────────────────┘
   ```
4. **验证：**
   - ✅ Pane A 被移除
   - ✅ Pane B 自动扩展到全窗口
   - ✅ 分隔条消失
   - ✅ Tab2 保持连接和状态

---

### ⭐ 测试 8：焦点管理
**目标：** 验证焦点正确跟踪

1. 创建布局：3 个 Panes，每个 Pane 有 2 个标签
2. 点击 Pane A → **期望：** Pane A 高亮（边框/背景色变化）
3. 键盘输入 → **期望：** 输入进入 Pane A 的活动标签
4. 点击 Pane B 的 Tab3 → **期望：** 
   - Pane B 高亮
   - Tab3 成为活动标签
   - 键盘输入进入 Tab3
5. **验证：**
   - ✅ 活动 Pane 有视觉标记
   - ✅ 活动标签有视觉标记
   - ✅ 键盘输入进入正确的终端
   - ✅ 点击 Pane 内任何位置都能激活该 Pane

---

### ⭐ 测试 9：调整分隔条
**目标：** 验证动态调整 Pane 大小

1. 创建左右分屏（50:50）
2. 拖动中间的分隔条向左
3. **期望：** 左侧 Pane 变窄，右侧 Pane 变宽
4. 拖动到最左侧（接近 0%）
5. **期望：** 左侧 Pane 最小宽度限制（如 10%）
6. **验证：**
   - ✅ 拖动分隔条流畅
   - ✅ 终端内容自动适应新尺寸
   - ✅ 有最小/最大尺寸限制
   - ✅ 释放鼠标后尺寸固定

---

### ⭐⭐ 测试 10：复杂嵌套布局
**目标：** 验证深度嵌套场景

1. 创建如下布局：
   ```
   ┌───────┬───────┬───────┐
   │ A     │ B     │ C     │
   │       ├───────┤       │
   │       │ D     │       │
   └───────┴───────┴───────┘
   ```
   操作步骤：
   - 初始：Pane A
   - Split Right → Pane B
   - Split Right → Pane C
   - 在 Pane B 上 Split Down → Pane D

2. **验证：**
   - ✅ 所有 4 个 Panes 正确显示
   - ✅ 布局结构正确（A 占左侧，B/D 占中间上下，C 占右侧）
   - ✅ 可以独立调整每个分隔条
   - ✅ 关闭任意 Pane 的最后一个标签，布局正确重排

---

## 🐛 常见问题排查

### 问题 1：点击标签不切换终端内容
**原因：** Terminal DOM 移动逻辑错误

**检查：**
```javascript
// TerminalHost.tsx
console.log('Active tab:', pane.activeTabId);
console.log('Terminal slot:', slotElement);
console.log('Terminal div:', terminalDiv);
```

**期望：** `appendChild()` 被调用，终端 div 移动到正确的 slot

---

### 问题 2：拖放标签后连接断开
**原因：** 拖放时重新挂载了组件

**检查：**
```javascript
// PaneContainer.tsx
console.log('moveTabBetweenPanes called:', tabId, fromPaneId, toPaneId);
```

**期望：** 只修改 `pane.tabs` 数组，不销毁 session

---

### 问题 3：分屏后布局错乱
**原因：** Layout 树更新逻辑错误

**检查：**
```javascript
// sessionStore.ts - replaceNodeInLayout()
console.log('Before replace:', JSON.stringify(layout));
console.log('After replace:', JSON.stringify(newLayout));
```

**期望：** 找到正确的节点并替换为 split 节点

---

### 问题 4：关闭标签后 Pane 没有合并
**原因：** 空 Pane 清理逻辑缺失

**检查：**
```javascript
// sessionStore.ts - removeTabFromPane()
if (pane.tabs.length === 0) {
  console.log('Removing empty pane:', paneId);
  this.removePaneFromLayout(paneId);
}
```

**期望：** 空 Pane 从 layout 树中移除，父 split 节点合并

---

### 问题 5：键盘输入进入错误的终端
**原因：** 焦点管理错误

**检查：**
```javascript
// PaneContainer.tsx
console.log('Active pane:', activePaneId);
console.log('Focus event on pane:', paneId);
```

**期望：** 点击 Pane 时调用 `setActivePane(paneId)`

---

## ✅ 成功标准

所有 10 个测试场景通过，且：
- ✅ 无 TypeScript 编译错误
- ✅ 无 console 错误
- ✅ 无内存泄漏（关闭标签后 session 清理）
- ✅ 拖动分隔条流畅（60 FPS）
- ✅ 标签切换无闪烁
- ✅ SSH 连接在拖放时保持

---

## 🎯 下一步优化（可选）

1. **性能优化：**
   - 虚拟化标签栏（标签数 > 20 时）
   - 懒加载终端实例（只为可见标签创建 xterm）
   - 防抖调整大小事件

2. **用户体验：**
   - 标签拖放时显示预览
   - 快捷键支持（Ctrl+T 新标签，Ctrl+W 关闭标签）
   - 保存/恢复布局到 localStorage

3. **高级功能：**
   - 标签组（Tab Groups）
   - 命名 Pane
   - 拖动标签到窗口边缘创建新 Pane
   - 标签搜索/过滤

---

## 📝 测试记录模板

```
测试日期：2026-XX-XX
测试环境：macOS / Windows / Linux
构建版本：X.X.X

| 测试场景 | 状态 | 问题描述 | 修复状态 |
|---------|------|---------|---------|
| 测试 1  | ✅   | -       | -       |
| 测试 2  | ❌   | 分隔条无法拖动 | 🔧 修复中 |
| ...     | ...  | ...     | ...     |
```
