import React from 'react';
import { motion } from 'framer-motion';
import { Icon } from '../common/Icon';
import { ThemeSwitcher } from '../theme/ThemeSwitcher';
import { useLayoutStore } from '../../stores/layoutStore';
import { useSessionStore } from '../../stores/sessionStore';

const IconButton: React.FC<{
  icon: string;
  onClick?: () => void;
  title?: string;
}> = ({ icon, onClick, title }) => (
  <motion.button
    onClick={onClick}
    title={title}
    whileHover={{ y: -1 }}
    whileTap={{ scale: 0.9 }}
    style={{
      background: 'transparent',
      border: '1px solid transparent',
      color: 'var(--text-secondary)',
      cursor: 'pointer',
      padding: '8px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: '6px',
      transition: 'background 0.2s, color 0.2s, border-color 0.2s, box-shadow 0.2s',
    }}
    onMouseEnter={(e) => {
      e.currentTarget.style.background = 'var(--hover-bg)';
      e.currentTarget.style.color = 'var(--accent-color)';
      e.currentTarget.style.borderColor = 'var(--border-color)';
      e.currentTarget.style.boxShadow = '0 0 12px var(--glow-accent)';
    }}
    onMouseLeave={(e) => {
      e.currentTarget.style.background = 'transparent';
      e.currentTarget.style.color = 'var(--text-secondary)';
      e.currentTarget.style.borderColor = 'transparent';
      e.currentTarget.style.boxShadow = 'none';
    }}
  >
    <Icon name={icon} size={16} />
  </motion.button>
);

export const TopBar: React.FC = () => {
  const { toggleLeftSidebar, toggleRightSidebar, toggleBottomPanel } = useLayoutStore();
  const { activeSessionId, splitCurrentPane } = useSessionStore();

  const handleSplitHorizontal = () => {
    if (activeSessionId) {
      splitCurrentPane('row', 'after');
    }
  };

  const handleSplitVertical = () => {
    if (activeSessionId) {
      splitCurrentPane('column', 'after');
    }
  };

  return (
    <motion.div
      initial={{ y: -48, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      style={{
        height: '48px',
        background: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
        display: 'flex',
        alignItems: 'center',
        padding: '0 16px',
        gap: '12px',
        position: 'relative',
        zIndex: 2,
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.25)',
      }}
    >
      {/* Logo and Title */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        marginRight: '16px'
      }}>
        <motion.div
          title="DriverZeng-Tmux"
          whileHover={{ scale: 1.08 }}
          transition={{ type: 'spring', stiffness: 400, damping: 20 }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'default',
          }}
        >
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="logoBorder" x1="0" y1="0" x2="28" y2="28" gradientUnits="userSpaceOnUse">
                <stop stopColor="var(--neon-cyan)" />
                <stop offset="1" stopColor="var(--neon-purple)" />
              </linearGradient>
              <linearGradient id="logoBg" x1="0" y1="0" x2="0" y2="28" gradientUnits="userSpaceOnUse">
                <stop stopColor="#0b162e" />
                <stop offset="1" stopColor="#03081a" />
              </linearGradient>
            </defs>
            <rect x="1" y="1" width="26" height="26" rx="7" fill="url(#logoBg)" stroke="url(#logoBorder)" strokeWidth="1.4" />
            <g
              stroke="var(--neon-cyan)"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: 'drop-shadow(0 0 3px var(--glow-accent))' }}
            >
              <path d="M9 9 L14 14 L9 19" fill="none" />
              <path d="M16 18 L20 18" fill="none" />
            </g>
          </svg>
        </motion.div>
        <span
          className="gradient-text"
          style={{
            fontWeight: 700,
            fontSize: '15px',
            fontFamily: 'var(--font-display)',
            letterSpacing: '2px',
          }}
        >
          DriverZeng-Tmux
        </span>
      </div>

      {/* Live status pill */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '4px 10px',
        borderRadius: '20px',
        border: '1px solid var(--border-color)',
        background: 'var(--bg-tertiary)',
      }}>
        <span className="status-dot" />
        <span style={{
          fontFamily: 'var(--font-hud)',
          fontSize: '11px',
          letterSpacing: '1px',
          color: 'var(--text-secondary)',
        }}>
          ONLINE
        </span>
      </div>

      <div style={{ flex: 1 }} />

      <div style={{ display: 'flex', gap: '6px' }}>
        <IconButton
          icon="VscSplitHorizontal"
          onClick={handleSplitHorizontal}
          title="Split Right (Ctrl+\)"
        />
        <IconButton
          icon="VscSplitVertical"
          onClick={handleSplitVertical}
          title="Split Down (Ctrl+Shift+\)"
        />
      </div>

      <div style={{ width: '1px', height: '24px', background: 'var(--border-color)' }} />

      <div style={{ display: 'flex', gap: '6px' }}>
        <IconButton icon="VscMenu" onClick={toggleLeftSidebar} title="Toggle Sidebar" />
        <IconButton icon="VscLayoutSidebarRight" onClick={toggleRightSidebar} title="Toggle AI Panel" />
        <IconButton icon="VscLayoutPanel" onClick={toggleBottomPanel} title="Toggle Bottom Panel" />
      </div>

      <div style={{ width: '1px', height: '24px', background: 'var(--border-color)' }} />

      <div style={{ display: 'flex', gap: '6px' }}>
        <ThemeSwitcher />
        <IconButton icon="VscSettingsGear" title="Settings" />
      </div>
    </motion.div>
  );
};
