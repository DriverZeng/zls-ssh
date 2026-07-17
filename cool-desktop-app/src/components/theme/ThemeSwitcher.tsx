import React, { useState } from 'react';
import { useSettingsStore, ThemePreset } from '../../stores/settingsStore';
import { Icon } from '../common/Icon';

interface HouseTheme {
  id: ThemePreset;
  name: string;
  icon: string;
  colors: {
    primary: string;
    secondary: string;
  };
  motto: string;
}

const houseThemes: HouseTheme[] = [
  {
    id: 'gryffindor',
    name: 'Gryffindor',
    icon: '🦁',
    colors: { primary: '#d41a2c', secondary: '#ffd700' },
    motto: 'Courage, Bravery, Determination',
  },
  {
    id: 'ravenclaw',
    name: 'Ravenclaw',
    icon: '🦅',
    colors: { primary: '#0d2a5c', secondary: '#946b2d' },
    motto: 'Intelligence, Wisdom, Creativity',
  },
  {
    id: 'hufflepuff',
    name: 'Hufflepuff',
    icon: '🦡',
    colors: { primary: '#ffc706', secondary: '#3d3020' },
    motto: 'Loyalty, Patience, Hard Work',
  },
  {
    id: 'slytherin',
    name: 'Slytherin',
    icon: '🐍',
    colors: { primary: '#1a592c', secondary: '#aaaaaa' },
    motto: 'Ambition, Cunning, Leadership',
  },
];

export const ThemeSwitcher: React.FC = () => {
  const { theme, setThemePreset } = useSettingsStore();
  const [isOpen, setIsOpen] = useState(false);

  const currentHouse = houseThemes.find((h) => h.id === theme.preset);

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        style={{
          background: 'transparent',
          border: 'none',
          color: 'var(--text-secondary)',
          cursor: 'pointer',
          padding: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '6px',
          transition: 'all 0.2s',
          fontSize: '18px',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'rgba(88, 166, 255, 0.15)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent';
        }}
      >
        {currentHouse ? currentHouse.icon : '🎨'}
      </button>

      {isOpen && (
        <>
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 9998,
            }}
            onClick={() => setIsOpen(false)}
          />
          <div
            style={{
              position: 'absolute',
              top: 'calc(100% + 8px)',
              right: 0,
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              padding: '16px',
              minWidth: '320px',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
              backdropFilter: 'blur(10px)',
              zIndex: 9999,
            }}
          >
            <div
              style={{
                fontSize: '14px',
                fontWeight: 700,
                marginBottom: '12px',
                color: 'var(--text-primary)',
                textAlign: 'center',
              }}
            >
              🏰 Choose Your House
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '12px',
              }}
            >
              {houseThemes.map((house) => (
                <button
                  key={house.id}
                  onClick={() => {
                    setThemePreset(house.id);
                    setIsOpen(false);
                  }}
                  style={{
                    background:
                      theme.preset === house.id
                        ? `linear-gradient(135deg, ${house.colors.primary}40, ${house.colors.secondary}40)`
                        : 'rgba(88, 166, 255, 0.05)',
                    border:
                      theme.preset === house.id
                        ? `2px solid ${house.colors.primary}`
                        : '1px solid var(--border-color)',
                    borderRadius: '8px',
                    padding: '16px 12px',
                    cursor: 'pointer',
                    transition: 'all 0.3s',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                  onMouseEnter={(e) => {
                    if (theme.preset !== house.id) {
                      e.currentTarget.style.background = `linear-gradient(135deg, ${house.colors.primary}20, ${house.colors.secondary}20)`;
                      e.currentTarget.style.borderColor = house.colors.primary;
                      e.currentTarget.style.transform = 'translateY(-2px)';
                      e.currentTarget.style.boxShadow = `0 4px 12px ${house.colors.primary}40`;
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (theme.preset !== house.id) {
                      e.currentTarget.style.background = 'rgba(88, 166, 255, 0.05)';
                      e.currentTarget.style.borderColor = 'var(--border-color)';
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.boxShadow = 'none';
                    }
                  }}
                >
                  <div style={{ fontSize: '32px' }}>{house.icon}</div>
                  <div
                    style={{
                      fontSize: '13px',
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      textAlign: 'center',
                    }}
                  >
                    {house.name}
                  </div>
                  <div
                    style={{
                      fontSize: '10px',
                      color: 'var(--text-secondary)',
                      textAlign: 'center',
                      lineHeight: '1.3',
                    }}
                  >
                    {house.motto}
                  </div>
                </button>
              ))}
            </div>

            <div
              style={{
                marginTop: '12px',
                paddingTop: '12px',
                borderTop: '1px solid var(--border-color)',
              }}
            >
              <button
                onClick={() => {
                  setThemePreset('default');
                  setIsOpen(false);
                }}
                style={{
                  width: '100%',
                  background:
                    theme.preset === 'default'
                      ? 'linear-gradient(135deg, rgba(88, 166, 255, 0.3), rgba(168, 85, 247, 0.3))'
                      : 'rgba(88, 166, 255, 0.05)',
                  border:
                    theme.preset === 'default'
                      ? '1px solid #58a6ff'
                      : '1px solid var(--border-color)',
                  borderRadius: '6px',
                  padding: '10px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                  transition: 'all 0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
                onMouseEnter={(e) => {
                  if (theme.preset !== 'default') {
                    e.currentTarget.style.background = 'rgba(88, 166, 255, 0.15)';
                    e.currentTarget.style.borderColor = '#58a6ff';
                  }
                }}
                onMouseLeave={(e) => {
                  if (theme.preset !== 'default') {
                    e.currentTarget.style.background = 'rgba(88, 166, 255, 0.05)';
                    e.currentTarget.style.borderColor = 'var(--border-color)';
                  }
                }}
              >
                <Icon name="VscColorMode" size={14} />
                Default Theme
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
