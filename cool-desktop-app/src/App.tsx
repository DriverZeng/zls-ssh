import { useEffect } from 'react';
import { TopBar } from './components/layout/TopBar';
import { SessionManager } from './components/session/SessionManager';
import { TerminalPanel } from './components/terminal/TerminalPanel';
import { useSettingsStore } from './stores/settingsStore';
import { useSessionStore } from './stores/sessionStore';
import './styles/globals.css';

function App() {
  const { theme } = useSettingsStore();
  const { activeSessionId } = useSessionStore();

  useEffect(() => {
    document.body.className = theme.mode;
  }, [theme.mode]);

  return (
    <div style={{
      height: '100vh',
      backgroundColor: 'var(--bg-primary)',
      color: 'var(--text-primary)',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden'
    }}>
      <TopBar />
      <div style={{
        flex: 1,
        display: 'flex',
        overflow: 'hidden'
      }}>
        <div style={{
          width: '250px',
          borderRight: '1px solid var(--border-color)',
          overflow: 'hidden'
        }}>
          <SessionManager />
        </div>
        <div style={{ flex: 1, overflow: 'hidden' }}>
          {activeSessionId ? (
            <TerminalPanel sessionId={activeSessionId} />
          ) : (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100%',
              color: 'var(--text-secondary)',
              fontSize: '14px'
            }}>
              Create a new session to get started
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
