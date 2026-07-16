## Task 8: 底部面板组件

**Files:**
- Create: `cool-desktop-app/src/components/layout/BottomPanel.tsx`

**Interfaces:**
- Consumes:
  - `Icon` from `../common/Icon`
  - `useLayoutStore()` from `../../stores/layoutStore`
- Produces: `<BottomPanel>` 组件，无 props

- [ ] **Step 1: 创建 BottomPanel 组件**

创建 `cool-desktop-app/src/components/layout/BottomPanel.tsx`:
```typescript
import React, { useState } from 'react';
import { Icon } from '../common/Icon';
import { useLayoutStore } from '../../stores/layoutStore';

type BottomPanelTab = 'monitor' | 'history' | 'problems';

export const BottomPanel: React.FC = () => {
  const { bottomPanelVisible, bottomPanelHeight, toggleBottomPanel } = useLayoutStore();
  const [activeTab, setActiveTab] = useState<BottomPanelTab>('monitor');

  if (!bottomPanelVisible) {
    return null;
  }

  const tabs: { id: BottomPanelTab; icon: string; label: string }[] = [
    { id: 'monitor', icon: 'VscPulse', label: 'Performance Monitor' },
    { id: 'history', icon: 'VscHistory', label: 'Command History' },
    { id: 'problems', icon: 'VscWarning', label: 'Problems' },
  ];

  const renderTabContent = () => {
    switch (activeTab) {
      case 'monitor':
        return (
          <div style={{ padding: '16px' }}>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
              Performance monitoring charts will be implemented in Phase 4.
            </p>
          </div>
        );
      case 'history':
        return (
          <div style={{ padding: '16px' }}>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
              Command history will be implemented in Phase 4.
            </p>
          </div>
        );
      case 'problems':
        return (
          <div style={{ padding: '16px' }}>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
              No problems to report.
            </p>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div
      style={{
        height: `${bottomPanelHeight}px`,
        backgroundColor: 'var(--bg-primary)',
        borderTop: '1px solid var(--border-color)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* 标签栏 */}
      <div
        style={{
          height: '36px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 8px',
        }}
      >
        <div style={{ display: 'flex', gap: '4px' }}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '6px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                color: activeTab === tab.id 
                  ? 'var(--text-primary)' 
                  : 'var(--text-secondary)',
                borderBottom: activeTab === tab.id 
                  ? '2px solid var(--accent-color)' 
                  : '2px solid transparent',
                fontSize: '13px',
              }}
            >
              <Icon name={tab.icon} size={16} />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* 关闭按钮 */}
        <button
          onClick={toggleBottomPanel}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '4px',
            color: 'var(--text-secondary)',
          }}
          title="Close Panel"
        >
          <Icon name="VscClose" size={16} />
        </button>
      </div>

      {/* 内容区域 */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
        }}
      >
        {renderTabContent()}
      </div>
    </div>
  );
};
```

- [ ] **Step 2: 提交 BottomPanel 组件**

```bash
git add cool-desktop-app/src/components/layout/BottomPanel.tsx
git commit -m "feat: add BottomPanel component with tabs"
```

---

## Task 9: 主布局容器组件

**Files:**
- Create: `cool-desktop-app/src/components/layout/MainLayout.tsx`

**Interfaces:**
- Consumes:
  - `TopBar` from `./TopBar`
  - `ActivityBar` from `./ActivityBar`
  - `Sidebar` from `./Sidebar`
  - `AIAssistant` from `./AIAssistant`
  - `BottomPanel` from `./BottomPanel`
  - `useLayoutStore()` from `../../stores/layoutStore`
- Produces: `<MainLayout>` 组件，props: `{ children: React.ReactNode }`

- [ ] **Step 1: 创建 MainLayout 组件**

创建 `cool-desktop-app/src/components/layout/MainLayout.tsx`:
```typescript
import React from 'react';
import { TopBar } from './TopBar';
import { ActivityBar } from './ActivityBar';
import { Sidebar } from './Sidebar';
import { AIAssistant } from './AIAssistant';
import { BottomPanel } from './BottomPanel';
import { useLayoutStore } from '../../stores/layoutStore';

interface MainLayoutProps {
  children: React.ReactNode;
}

export const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
  const { bottomPanelVisible, bottomPanelHeight } = useLayoutStore();

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        backgroundColor: 'var(--bg-primary)',
        color: 'var(--text-primary)',
      }}
    >
      {/* 顶部导航栏 */}
      <TopBar />

      {/* 主内容区域 */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          overflow: 'hidden',
        }}
      >
        {/* Activity Bar */}
        <ActivityBar />

        {/* 左侧边栏 */}
        <Sidebar />

        {/* 中间主工作区 */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* 主内容 */}
          <div
            style={{
              flex: 1,
              overflow: 'auto',
              backgroundColor: 'var(--bg-secondary)',
            }}
          >
            {children}
          </div>

          {/* 底部面板 */}
          {bottomPanelVisible && <BottomPanel />}
        </div>

        {/* 右侧 AI 助手 */}
        <AIAssistant />
      </div>
    </div>
  );
};
```

- [ ] **Step 2: 提交 MainLayout 组件**

```bash
git add cool-desktop-app/src/components/layout/MainLayout.tsx
git commit -m "feat: add MainLayout component integrating all layout parts"
```

---

## Task 10: 更新 App 入口集成布局

**Files:**
- Modify: `cool-desktop-app/src/App.tsx`
- Modify: `cool-desktop-app/src/main.tsx`
- Modify: `cool-desktop-app/src/App.css`

**Interfaces:**
- Consumes:
  - `MainLayout` from `./components/layout/MainLayout`
  - `useSettingsStore()` from `./stores/settingsStore`
- Produces: 完整的应用入口，集成主布局

- [ ] **Step 1: 更新 App.tsx**

修改 `cool-desktop-app/src/App.tsx`:
```typescript
import React, { useEffect } from 'react';
import { MainLayout } from './components/layout/MainLayout';
import { useSettingsStore } from './stores/settingsStore';
import './App.css';

function App() {
  const { theme } = useSettingsStore();

  useEffect(() => {
    // 应用主题到 body
    document.body.className = theme.mode;
  }, [theme.mode]);

  return (
    <MainLayout>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <h1 style={{ fontSize: '24px', fontWeight: 600 }}>
          Welcome to Terminal Tool
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
          Phase 1: Basic layout framework is ready.
        </p>
        <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
          Terminal and SSH functionality will be implemented in Phase 2.
        </p>
      </div>
    </MainLayout>
  );
}

export default App;
```

- [ ] **Step 2: 更新 main.tsx 导入全局样式**

修改 `cool-desktop-app/src/main.tsx`:
```typescript
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles/globals.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

- [ ] **Step 3: 清理 App.css（移除旧样式）**

修改 `cool-desktop-app/src/App.css`:
```css
/* App-specific styles (if needed) */
/* Most styles are now in globals.css and inline styles */
```

- [ ] **Step 4: 运行开发服务器测试**

运行: `npm run dev`
预期: 应用启动，显示新的布局界面

- [ ] **Step 5: 测试布局功能**

手动测试:
1. 点击顶部左侧菜单按钮，切换左侧边栏显示/隐藏
2. 点击 Activity Bar 不同图标，切换侧边栏内容
3. 点击顶部右侧 AI 图标，切换 AI 助手显示/隐藏
4. 点击底部面板图标，切换底部面板显示/隐藏
5. 点击主题切换按钮，切换明暗主题

预期: 所有布局切换功能正常工作

- [ ] **Step 6: 提交 App 集成更改**

```bash
git add cool-desktop-app/src/App.tsx cool-desktop-app/src/main.tsx cool-desktop-app/src/App.css
git commit -m "feat: integrate MainLayout into App entry point"
```

---

## 验证检查清单

完成所有任务后，执行以下验证：

- [ ] **依赖安装验证**
  - 运行 `npm list zustand golden-layout react-icons`
  - 预期: 所有依赖正确安装

- [ ] **TypeScript 编译验证**
  - 运行 `npm run build`
  - 预期: 无 TypeScript 错误

- [ ] **布局功能验证**
  - 启动开发服务器 `npm run dev`
  - 测试所有侧边栏、面板的显示/隐藏功能
  - 测试主题切换功能
  - 预期: 所有功能正常

- [ ] **代码规范验证**
  - 所有组件都有正确的 TypeScript 类型
  - 使用函数式组件 + Hooks
  - 遵循项目编码规范

---

## Phase 1 完成标志

当所有任务完成且验证通过后，Phase 1 基础框架实现完毕。此时应具备：

✅ 完整的 VSCode 式布局系统
✅ 顶部导航栏
✅ 左侧 Activity Bar 和侧边栏（占位内容）
✅ 右侧 AI 助手面板（占位内容）
✅ 底部面板（占位内容）
✅ 主题切换功能
✅ 布局状态管理（Zustand）
✅ 所有区域可折叠/展开

**下一步:** Phase 2 - 终端核心功能实现（SSH 连接、xterm.js 集成、会话管理）
