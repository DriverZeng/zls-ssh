import { useEffect } from 'react';
import { TopBar } from './components/layout/TopBar';
import { useSettingsStore } from './stores/settingsStore';
import './styles/globals.css';

function App() {
  const { theme } = useSettingsStore();

  useEffect(() => {
    document.body.className = theme.mode;
  }, [theme.mode]);

  return (
    <div style={{
      height: '100vh',
      backgroundColor: 'var(--bg-primary)',
      color: 'var(--text-primary)',
      display: 'flex',
      flexDirection: 'column'
    }}>
      <TopBar />
      <div style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        <h1>Terminal Tool - Phase 1 Foundation Ready</h1>
      </div>
    </div>
  );
}

export default App;
