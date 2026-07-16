import React from 'react';
import { Button } from '../common/Button';
import { Icon } from '../common/Icon';
import { useLayoutStore } from '../../stores/layoutStore';
import { useSettingsStore } from '../../stores/settingsStore';

export const TopBar: React.FC = () => {
  const { toggleLeftSidebar, toggleRightSidebar, toggleBottomPanel } = useLayoutStore();
  const { toggleThemeMode, theme } = useSettingsStore();

  return (
    <div
      style={{
        height: '48px',
        backgroundColor: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
        display: 'flex',
        alignItems: 'center',
        padding: '0 12px',
        gap: '8px',
      }}
    >
      <div style={{ display: 'flex', gap: '4px' }}>
        <Button variant="secondary" onClick={toggleLeftSidebar}>
          <Icon name="VscMenu" size={16} />
        </Button>
        <Button variant="secondary" onClick={toggleRightSidebar}>
          <Icon name="VscLayoutSidebarRight" size={16} />
        </Button>
        <Button variant="secondary" onClick={toggleBottomPanel}>
          <Icon name="VscLayoutPanel" size={16} />
        </Button>
      </div>

      <div style={{ flex: 1 }} />

      <div style={{ display: 'flex', gap: '4px' }}>
        <Button variant="secondary" onClick={toggleThemeMode}>
          <Icon name={theme.mode === 'dark' ? 'VscColorMode' : 'VscColorMode'} size={16} />
        </Button>
        <Button variant="secondary">
          <Icon name="VscSettingsGear" size={16} />
        </Button>
      </div>
    </div>
  );
};
