# 主题标签栏颜色 + 空状态优化

## 📝 修改内容

### 1. **恢复老版本空状态设计** (`PaneLayout.tsx`)

从 git 历史 `3b8ba24` 恢复了原始的空状态设计：

```tsx
<Icon name="VscTerminal" size={48} />
<div>Create a new SSH session to get started</div>
<div style={{ fontSize: '12px' }}>Click the + button in the Sessions panel</div>
```

**视觉效果**：
- ✅ 大的终端图标 (48px)
- ✅ 清晰的提示文字
- ✅ 二级提示说明如何操作

---

### 2. **标签栏主题颜色适配** (`PaneContainer.tsx`)

新增 5 个主题的标签栏配色方案：

#### 🎨 主题配色表

| 主题 | 标签栏背景 | 激活标签背景 | 激活标签文字 | 边框颜色 |
|------|-----------|-------------|-------------|---------|
| **Default** | `#1A1E1B` | `#2A2F2B` | `#F7F4EF` | `#58a6ff` |
| **Gryffindor** 🦁 | `#2A1515` | `#3D1F1F` | `#FFD700` | `#d41a2c` |
| **Ravenclaw** 🦅 | `#0A1428` | `#152540` | `#C4A960` | `#0d2a5c` |
| **Hufflepuff** 🦡 | `#2A2310` | `#3D3418` | `#FFC706` | `#ffc706` |
| **Slytherin** 🐍 | `#0F1F15` | `#1A2F20` | `#AAAAAA` | `#1a592c` |

#### 📐 配色逻辑

```typescript
const THEME_COLORS = {
  gryffindor: {
    tabBarBg: '#2A1515',        // 深红色背景
    activeTabBg: '#3D1F1F',     // 稍亮的红色
    inactiveTabBg: '#2F1818',   // 中间色
    activeTabText: '#FFD700',   // 金色文字（学院色）
    inactiveTabText: '#B8968C', // 灰红色
    border: '#d41a2c',          // 格兰芬多红
    borderSecondary: '#3D1F1F',
  },
  // ... 其他主题类似
}
```

#### 🔄 动态切换

```typescript
const theme = useSettingsStore((state) => state.theme);
const colors = THEME_COLORS[theme.preset] || THEME_COLORS.default;
```

- ✅ 监听 `settingsStore.theme.preset`
- ✅ 自动应用对应主题颜色
- ✅ 切换主题即时生效

---

## 🎯 视觉效果

### Default 主题
```
┌────────────────────────────────────┐
│ 🟦 [test_lan] [test_build] [mq]   │ ← 蓝色系深色
└────────────────────────────────────┘
```

### Gryffindor 主题
```
┌────────────────────────────────────┐
│ 🔴 [test_lan] [test_build] [mq]   │ ← 红金色系
└────────────────────────────────────┘
```

### Ravenclaw 主题
```
┌────────────────────────────────────┐
│ 🔵 [test_lan] [test_build] [mq]   │ ← 蓝铜色系
└────────────────────────────────────┘
```

### Hufflepuff 主题
```
┌────────────────────────────────────┐
│ 🟡 [test_lan] [test_build] [mq]   │ ← 黄黑色系
└────────────────────────────────────┘
```

### Slytherin 主题
```
┌────────────────────────────────────┐
│ 🟢 [test_lan] [test_build] [mq]   │ ← 绿银色系
└────────────────────────────────────┘
```

---

## 🧪 测试步骤

1. **测试空状态**
   ```bash
   npm run tauri dev
   # 清空所有会话，应该看到终端图标 + 提示文字
   ```

2. **测试主题切换**
   ```bash
   # 连接一个 SSH 会话
   # 点击右上角主题切换按钮（🦁 / 🦅 / 🦡 / 🐍）
   # 观察标签栏颜色是否随主题变化
   ```

3. **测试分屏场景**
   ```bash
   # 右键菜单 → Split Right / Split Down
   # 所有 Pane 的标签栏应该使用相同主题颜色
   # 激活不同 Pane 时，边框高亮不同
   ```

4. **测试悬停效果**
   ```bash
   # 悬停未激活标签：背景变亮，文字变清晰
   # 悬停关闭按钮：颜色变为主题边框色
   ```

---

## ✅ 编译状态

```bash
✓ TypeScript 编译通过
✓ Vite 构建成功
✓ 无类型错误
```

---

## 📋 修改文件清单

1. **PaneLayout.tsx**
   - ✅ 添加 `Icon` 导入
   - ✅ 恢复老版本空状态 JSX

2. **PaneContainer.tsx**
   - ✅ 添加 `useSettingsStore` 导入
   - ✅ 新增 `THEME_COLORS` 配置对象
   - ✅ 读取当前主题 `theme.preset`
   - ✅ 标签栏样式使用 `colors.*` 动态变量

---

## 🎉 完成效果

- ✅ 空状态美观直观（Icon + 文字提示）
- ✅ 标签栏颜色跟随主题切换
- ✅ 5 个主题各有特色配色
- ✅ 激活/未激活状态区分明显
- ✅ 悬停效果平滑自然

现在标签栏完全融入各个主题，不再有突兀的白色或固定颜色！🚀
