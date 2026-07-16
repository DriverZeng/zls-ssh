# Phase 1: 基础框架实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 搭建应用的基础架构，包括布局系统、状态管理、基础 UI 组件

**Architecture:** 使用 React 19 + TypeScript + Tauri 2 构建桌面应用框架，集成 golden-layout 作为灵活布局引擎，使用 Zustand 管理全局状态

**Tech Stack:** 
- React 19 + TypeScript
- Tauri 2
- golden-layout (布局引擎)
- Zustand (状态管理)
- Vite (构建工具)

## Global Constraints

- TypeScript 严格模式启用
- 所有组件必须有 TypeScript 类型定义
- 使用函数式组件 + Hooks
- 遵循项目 CLAUDE.md 中的编码规范

---

## Task 1: 依赖安装和项目配置

**Files:**
- Modify: `cool-desktop-app/package.json`
- Modify: `cool-desktop-app/tsconfig.json`
- Create: `cool-desktop-app/src/types/index.ts`

**Interfaces:**
- Consumes: 现有 Tauri + React 项目框架
- Produces: 完整的依赖配置，供后续任务使用

- [ ] **Step 1: 安装前端依赖**

```bash
cd cool-desktop-app
npm install zustand golden-layout react-icons
npm install -D @types/node
```

- [ ] **Step 2: 验证依赖安装**

运行: `npm list zustand golden-layout react-icons`
预期: 显示已安装的版本号

- [ ] **Step 3: 更新 TypeScript 配置启用严格模式**

在 `cool-desktop-app/tsconfig.json` 中确保以下配置:
```json
{
  "compilerOptions": {
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  }
}
```

- [ ] **Step 4: 创建全局类型定义文件**

创建 `cool-desktop-app/src/types/index.ts`:
```typescript
// 面板类型
export type PanelType = 
  | 'terminal'
  | 'sftp'
  | 'fileExplorer'
  | 'sessionManager'
  | 'performanceMonitor'
  | 'batchExecution'
  | 'aiAssistant';

// 侧边栏视图类型
export type SidebarView = 
  | 'fileExplorer'
  | 'sessionManager'
  | 'search'
  | 'monitor'
  | 'extensions';

// 布局配置
export interface LayoutConfig {
  leftSidebarVisible: boolean;
  rightSidebarVisible: boolean;
  bottomPanelVisible: boolean;
  leftSidebarWidth: number;
  rightSidebarWidth: number;
  bottomPanelHeight: number;
  activeSidebarView: SidebarView | null;
}
```

- [ ] **Step 5: 提交配置更改**

```bash
git add cool-desktop-app/package.json cool-desktop-app/package-lock.json cool-desktop-app/tsconfig.json cool-desktop-app/src/types/index.ts
git commit -m "feat: add project dependencies and type definitions"
```

---

## Task 2: 状态管理搭建（Zustand Stores）

**Files:**
- Create: `cool-desktop-app/src/stores/layoutStore.ts`
- Create: `cool-desktop-app/src/stores/settingsStore.ts`

**Interfaces:**
- Consumes: `src/types/index.ts` 中的类型定义
- Produces: 
  - `useLayoutStore()` hook，提供布局状态和操作方法
  - `useSettingsStore()` hook，提供设置状态和操作方法

- [ ] **Step 1: 创建布局状态管理 store**

创建 `cool-desktop-app/src/stores/layoutStore.ts`:
```typescript
import { create } from 'zustand';
import { LayoutConfig, SidebarView } from '../types';

interface LayoutState extends LayoutConfig {
  toggleLeftSidebar: () => void;
  toggleRightSidebar: () => void;
  toggleBottomPanel: () => void;
  setLeftSidebarWidth: (width: number) => void;
  setRightSidebarWidth: (width: number) => void;
  setBottomPanelHeight: (height: number) => void;
  setActiveSidebarView: (view: SidebarView | null) => void;
}

export const useLayoutStore = create<LayoutState>((set) => ({
  // 初始状态
  leftSidebarVisible: true,
  rightSidebarVisible: true,
  bottomPanelVisible: false,
  leftSidebarWidth: 250,
  rightSidebarWidth: 350,
  bottomPanelHeight: 200,
  activeSidebarView: 'fileExplorer',

  // 操作方法
  toggleLeftSidebar: () => 
    set((state) => ({ leftSidebarVisible: !state.leftSidebarVisible })),
  
  toggleRightSidebar: () => 
    set((state) => ({ rightSidebarVisible: !state.rightSidebarVisible })),
  
  toggleBottomPanel: () => 
    set((state) => ({ bottomPanelVisible: !state.bottomPanelVisible })),
  
  setLeftSidebarWidth: (width: number) => 
    set({ leftSidebarWidth: width }),
  
  setRightSidebarWidth: (width: number) => 
    set({ rightSidebarWidth: width }),
  
  setBottomPanelHeight: (height: number) => 
    set({ bottomPanelHeight: height }),
  
  setActiveSidebarView: (view: SidebarView | null) => 
    set({ activeSidebarView: view }),
}));
```

- [ ] **Step 2: 创建设置状态管理 store**

创建 `cool-desktop-app/src/stores/settingsStore.ts`:
```typescript
import { create } from 'zustand';

interface Theme {
  mode: 'light' | 'dark';
  primaryColor: string;
}

interface SettingsState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleThemeMode: () => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  theme: {
    mode: 'dark',
    primaryColor: '#007acc',
  },

  setTheme: (theme: Theme) => set({ theme }),

  toggleThemeMode: () => 
    set((state) => ({
      theme: {
        ...state.theme,
        mode: state.theme.mode === 'dark' ? 'light' : 'dark',
      },
    })),
}));
```

- [ ] **Step 3: 提交状态管理代码**

```bash
git add cool-desktop-app/src/stores/
git commit -m "feat: add Zustand stores for layout and settings"
```

---

## Task 3: 通用组件开发

**Files:**
- Create: `cool-desktop-app/src/components/common/Button.tsx`
- Create: `cool-desktop-app/src/components/common/Icon.tsx`

**Interfaces:**
- Consumes: React 19, TypeScript
- Produces:
  - `<Button>` 组件，props: `{ onClick?: () => void; children: React.ReactNode; variant?: 'primary' | 'secondary'; className?: string }`
  - `<Icon>` 组件，props: `{ name: string; size?: number; className?: string }`

- [ ] **Step 1: 创建 Button 组件**

创建 `cool-desktop-app/src/components/common/Button.tsx`:
```typescript
import React from 'react';

interface ButtonProps {
  onClick?: () => void;
  children: React.ReactNode;
  variant?: 'primary' | 'secondary';
  className?: string;
  disabled?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  onClick,
  children,
  variant = 'primary',
  className = '',
  disabled = false,
}) => {
  const baseStyles = 'px-4 py-2 rounded font-medium transition-colors';
  const variantStyles = variant === 'primary'
    ? 'bg-blue-600 text-white hover:bg-blue-700 disabled:bg-gray-400'
    : 'bg-gray-200 text-gray-800 hover:bg-gray-300 disabled:bg-gray-100';

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${baseStyles} ${variantStyles} ${className}`}
    >
      {children}
    </button>
  );
};
```

- [ ] **Step 2: 创建 Icon 组件**

创建 `cool-desktop-app/src/components/common/Icon.tsx`:
```typescript
import React from 'react';
import * as Icons from 'react-icons/vsc';

interface IconProps {
  name: string;
  size?: number;
  className?: string;
}

export const Icon: React.FC<IconProps> = ({
  name,
  size = 20,
  className = '',
}) => {
  const IconComponent = (Icons as any)[name] || Icons.VscQuestion;
  
  return <IconComponent size={size} className={className} />;
};
```

- [ ] **Step 3: 提交通用组件**

```bash
git add cool-desktop-app/src/components/common/
git commit -m "feat: add Button and Icon common components"
```

---

## Task 4: 顶部导航栏和全局样式

**Files:**
- Create: `cool-desktop-app/src/components/layout/TopBar.tsx`
- Create: `cool-desktop-app/src/styles/globals.css`

**Interfaces:**
- Consumes:
  - `Button` from `../common/Button`
  - `Icon` from `../common/Icon`
  - `useLayoutStore()` from `../../stores/layoutStore`
- Produces: `<TopBar>` 组件，无 props

- [ ] **Step 1: 创建全局样式文件**

创建 `cool-desktop-app/src/styles/globals.css`:
```css
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 
    'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 
    'Helvetica Neue', sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

:root {
  --bg-primary: #1e1e1e;
  --bg-secondary: #252526;
  --bg-tertiary: #2d2d30;
  --border-color: #3e3e42;
  --text-primary: #cccccc;
  --text-secondary: #858585;
  --accent-color: #007acc;
}

body.light {
  --bg-primary: #ffffff;
  --bg-secondary: #f3f3f3;
  --bg-tertiary: #e8e8e8;
  --border-color: #d4d4d4;
  --text-primary: #333333;
  --text-secondary: #666666;
}
```

- [ ] **Step 2: 创建顶部导航栏组件（代码见下页）**

---
