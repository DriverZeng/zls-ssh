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
        background: 'linear-gradient(135deg, rgba(88, 166, 255, 0.1) 0%, rgba(168, 85, 247, 0.1) 100%)',
        backdropFilter: 'blur(10px)',
        borderBottom: '1px solid rgba(88, 166, 255, 0.2)',
        display: 'flex',
        alignItems: 'center',
        padding: '0 16px',
        gap: '12px',
        boxShadow: '0 2px 8px rgba(88, 166, 255, 0.1)',
      }}
    >
      {/* Logo and Title */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        marginRight: '16px'
      }}>
        <div style={{ color: '#58a6ff' }}>
          <Icon name="VscTerminal" size={20} />
        </div>
        <span style={{
          fontWeight: 700,
          fontSize: '15px',
          background: 'linear-gradient(135deg, #58a6ff 0%, #a855f7 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          letterSpacing: '0.5px'
        }}>
          DriverZeng-Tmux
        </span>
      </div>

      <div style={{ flex: 1 }} />

      <div style={{ display: 'flex', gap: '6px' }}>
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

      <div style={{ width: '1px', height: '24px', background: 'rgba(88, 166, 255, 0.2)' }} />

      <div style={{ display: 'flex', gap: '6px' }}>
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
