# iTerm2 架构重构实施计划

## 需要修改的文件

### 核心文件（必须重写）
1. ✅ `src/stores/sessionStore.ts` - 已完成，新的 Pane+Tab 模型
2. ⏳ `src/components/terminal/PaneLayout.tsx` - 新建，递归渲染窗格布局
3. ⏳ `src/components/terminal/PaneContainer.tsx` - 新建，单个窗格容器+标签栏
4. ⏳ `src/components/terminal/TerminalHost.tsx` - 重写，管理所有终端实例
5. ⏳ `src/App.tsx` - 重写主应用逻辑
6. ⏳ `src/components/session/SessionManager.tsx` - 更新连接逻辑

### 可能需要更新的文件
7. `src/components/terminal/TerminalComponent.tsx` - 可能需要小调整
8. `src/components/terminal/TerminalPanel.tsx` - 可能需要小调整
9. `src/components/file/FileExplorer.tsx` - 使用 getActiveSession()
10. `src/components/performance/PerformanceMonitor.tsx` - 使用 getActiveSession()
11. `src/components/batch/BatchExecution.tsx` - 遍历所有 sessions

### 可以删除的文件
- `src/components/terminal/SplitLayout.tsx` - 被 PaneLayout 替代

## 实施步骤

### 阶段 1：创建新组件（不破坏现有代码）
1. 创建 `PaneLayout.tsx` - 递归渲染布局树
2. 创建 `PaneContainer.tsx` - 窗格容器+标签栏

### 阶段 2：重写核心组件
3. 重写 `TerminalHost.tsx` - 适配新的 Pane 模型
4. 重写 `App.tsx` - 使用新组件

### 阶段 3：更新辅助组件
5. 更新 `SessionManager.tsx`
6. 更新 `FileExplorer.tsx`
7. 更新 `PerformanceMonitor.tsx`
8. 更新 `BatchExecution.tsx`

### 阶段 4：测试和清理
9. 删除旧的 `SplitLayout.tsx`
10. 全面测试

## 风险和注意事项

### 高风险区域
1. **TerminalHost** - 终端实例管理，必须保持 SSH 连接不断
2. **拖放逻辑** - 标签之间的拖放需要完全重写
3. **快捷键** - 分屏快捷键需要重新映射

### 兼容性问题
- 旧的代码使用 `tabs[]` 和 `activeSessionId`
- 新的代码使用 `panes[]` 和 `activePaneId`
- 需要逐步迁移，不能一次性替换

## 预计工作量
- 每个核心组件：30-60 分钟
- 总计：3-4 小时

## 建议
考虑到工作量巨大，建议：
1. **先暂停，让用户确认这个方向**
2. 或者**分阶段实施，每个阶段都能编译运行**
3. 或者**创建一个独立分支进行重构**
