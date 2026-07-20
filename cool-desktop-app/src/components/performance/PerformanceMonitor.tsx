import React, { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Icon } from '../common/Icon';
import { useSessionStore } from '../../stores/sessionStore';
import { getRemoteMetrics, type RemoteMetrics } from '../../utils/ssh';

interface SystemMetrics {
  cpu_usage: number;
  memory_used: number;
  memory_total: number;
  memory_percent: number;
  disk_used: number;
  disk_total: number;
  disk_percent: number;
  network_rx: number;
  network_tx: number;
  uptime: number;
  process_count: number;
}

interface ProcessInfo {
  pid: number;
  name: string;
  cpu_usage: number;
  memory: number;
}

const formatBytes = (bytes: number): string => {
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(2)} MB`;
};

const formatRate = (bytesPerSec: number): string => {
  const mb = bytesPerSec / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB/s`;
  const kb = bytesPerSec / 1024;
  return `${kb.toFixed(0)} KB/s`;
};

const formatUptime = (seconds: number): string => {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return `${days}d ${hours}h ${mins}m`;
};

// A single metric card. Uses minWidth:0 and clamped font sizes so it never
// clips its content when the sidebar is dragged narrow.
const MetricCard: React.FC<{
  icon: string;
  label: string;
  value: string;
  sub?: string;
  percent?: number;
  tint: string; // rgb triplet like "88, 166, 255"
  gradient: string;
}> = ({ icon, label, value, sub, percent, tint, gradient }) => (
  <div style={{
    background: `rgba(${tint}, 0.05)`,
    border: `1px solid rgba(${tint}, 0.2)`,
    borderRadius: '12px',
    padding: '14px',
    minWidth: 0,
    overflow: 'hidden',
  }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', minWidth: 0 }}>
      <div style={{
        width: '28px',
        height: '28px',
        flexShrink: 0,
        borderRadius: '8px',
        background: gradient,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <Icon name={icon} size={15} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{
          fontSize: '10px',
          color: 'var(--text-secondary)',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}>
          {label}
        </div>
        <div style={{
          fontSize: 'clamp(16px, 4vw, 22px)',
          fontWeight: 700,
          color: 'var(--text-primary)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}>
          {value}
        </div>
      </div>
    </div>
    {sub && (
      <div style={{
        fontSize: '11px',
        color: 'var(--text-secondary)',
        marginBottom: percent !== undefined ? '6px' : 0,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}>
        {sub}
      </div>
    )}
    {percent !== undefined && (
      <div style={{
        width: '100%',
        height: '6px',
        background: `rgba(${tint}, 0.1)`,
        borderRadius: '3px',
        overflow: 'hidden',
      }}>
        <div style={{
          width: `${Math.min(100, Math.max(0, percent))}%`,
          height: '100%',
          background: gradient,
          transition: 'width 0.3s ease',
        }} />
      </div>
    )}
  </div>
);

const ProcessRow: React.FC<{
  pid: number;
  name: string;
  cpu: number;
  memory: number;
}> = ({ pid, name, cpu, memory }) => (
  <div style={{
    padding: '10px 12px',
    background: 'rgba(88, 166, 255, 0.05)',
    border: '1px solid rgba(88, 166, 255, 0.1)',
    borderRadius: '8px',
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '8px 12px',
    minWidth: 0,
  }}>
    <div style={{ flex: '1 1 110px', minWidth: 0 }}>
      <div style={{
        fontSize: '13px',
        fontWeight: 600,
        color: 'var(--text-primary)',
        marginBottom: '2px',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}>
        {name}
      </div>
      <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>PID: {pid}</div>
    </div>
    <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexShrink: 0, marginLeft: 'auto' }}>
      <div style={{ textAlign: 'right' }}>
        <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>CPU</div>
        <div style={{ fontSize: '13px', fontWeight: 600, color: '#58a6ff' }}>{cpu.toFixed(1)}%</div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>MEM</div>
        <div style={{ fontSize: '13px', fontWeight: 600, color: '#a855f7' }}>{formatBytes(memory)}</div>
      </div>
    </div>
  </div>
);

// Responsive grid: cards drop to 140px min so multiple fit even in a narrow
// sidebar, and collapse to a single column when there is no room.
const gridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
  gap: '12px',
  marginBottom: '20px',
};

const sectionTitle: React.CSSProperties = {
  margin: '0 0 6px 0',
  fontSize: '18px',
  fontWeight: 700,
  background: 'linear-gradient(135deg, #58a6ff 0%, #a855f7 100%)',
  WebkitBackgroundClip: 'text',
  WebkitTextFillColor: 'transparent',
};

// ---- Local machine section ----
const LocalSection: React.FC = () => {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [processes, setProcesses] = useState<ProcessInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const fetchMetrics = async () => {
      try {
        const [metricsData, processesData] = await Promise.all([
          invoke<SystemMetrics>('get_system_metrics_cmd'),
          invoke<ProcessInfo[]>('get_top_processes_cmd', { limit: 10 }),
        ]);
        if (cancelled) return;
        setMetrics(metricsData);
        setProcesses(processesData);
        setLoading(false);
      } catch (error) {
        console.error('Failed to fetch metrics:', error);
      }
    };

    fetchMetrics();
    const interval = setInterval(fetchMetrics, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  if (loading || !metrics) {
    return (
      <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
        <Icon name="VscLoading" size={28} />
        <div style={{ marginTop: '10px', fontSize: '13px' }}>Loading local metrics...</div>
      </div>
    );
  }

  return (
    <>
      <div style={{ marginBottom: '16px' }}>
        <h2 style={sectionTitle}>Local Machine</h2>
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
          Uptime: {formatUptime(metrics.uptime)} • {metrics.process_count} processes
        </div>
      </div>

      <div style={gridStyle}>
        <MetricCard
          icon="VscPulse"
          label="CPU"
          value={`${metrics.cpu_usage.toFixed(1)}%`}
          percent={metrics.cpu_usage}
          tint="88, 166, 255"
          gradient="linear-gradient(90deg, #58a6ff, #a855f7)"
        />
        <MetricCard
          icon="VscDatabase"
          label="Memory"
          value={`${metrics.memory_percent.toFixed(1)}%`}
          sub={`${formatBytes(metrics.memory_used)} / ${formatBytes(metrics.memory_total)}`}
          percent={metrics.memory_percent}
          tint="168, 85, 247"
          gradient="linear-gradient(90deg, #a855f7, #ff006e)"
        />
        <MetricCard
          icon="VscServer"
          label="Disk"
          value={`${metrics.disk_percent.toFixed(1)}%`}
          sub={`${formatBytes(metrics.disk_used)} / ${formatBytes(metrics.disk_total)}`}
          percent={metrics.disk_percent}
          tint="0, 217, 255"
          gradient="linear-gradient(90deg, #00d9ff, #00ff9f)"
        />
        <MetricCard
          icon="VscCloudDownload"
          label="Net ↓ RX"
          value={formatRate(metrics.network_rx)}
          sub={`↑ TX: ${formatRate(metrics.network_tx)}`}
          tint="0, 255, 159"
          gradient="linear-gradient(90deg, #00ff9f, #ff8c00)"
        />
      </div>

      <div style={{
        background: 'rgba(88, 166, 255, 0.05)',
        border: '1px solid rgba(88, 166, 255, 0.15)',
        borderRadius: '12px',
        padding: '14px',
        marginBottom: '24px',
      }}>
        <h3 style={{ ...sectionTitle, fontSize: '14px', marginBottom: '12px' }}>Top Processes</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {processes.map((proc) => (
            <ProcessRow key={proc.pid} pid={proc.pid} name={proc.name} cpu={proc.cpu_usage} memory={proc.memory} />
          ))}
        </div>
      </div>
    </>
  );
};

// ---- Remote server section (active session) ----
const RemoteSection: React.FC = () => {
  const activeSessionId = useSessionStore((state) => state.getActiveSession());
  const sessions = useSessionStore((state) => state.sessions);
  const [metrics, setMetrics] = useState<RemoteMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!activeSessionId) {
      setMetrics(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setMetrics(null);

    const fetchMetrics = async () => {
      try {
        const data = await getRemoteMetrics(activeSessionId);
        if (cancelled) return;
        setMetrics(data);
        setError(null);
        setLoading(false);
      } catch (e) {
        if (cancelled) return;
        setError(String(e));
        setLoading(false);
      }
    };

    fetchMetrics();
    const interval = setInterval(fetchMetrics, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeSessionId]);

  const activeSession = activeSessionId ? sessions.get(activeSessionId) : null;
  const hostLabel = activeSession && activeSession.config
    ? `${activeSession.config.username}@${activeSession.config.host}`
    : activeSessionId || 'No session';

  return (
    <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '20px' }}>
      <div style={{ marginBottom: '16px' }}>
        <h2 style={sectionTitle}>Remote Server</h2>
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
          {activeSessionId
            ? metrics
              ? `${hostLabel} • Uptime: ${formatUptime(metrics.uptime)} • ${metrics.process_count} processes`
              : hostLabel
            : 'No active session'}
        </div>
      </div>

      {!activeSessionId && (
        <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '13px' }}>
          Connect to a server and select its tab to view its metrics.
        </div>
      )}

      {activeSessionId && loading && !metrics && !error && (
        <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-secondary)' }}>
          <Icon name="VscLoading" size={24} />
          <div style={{ marginTop: '10px', fontSize: '13px' }}>Fetching remote metrics...</div>
        </div>
      )}

      {activeSessionId && error && !metrics && (
        <div style={{
          padding: '14px',
          borderRadius: '10px',
          background: 'rgba(255, 0, 110, 0.08)',
          border: '1px solid rgba(255, 0, 110, 0.25)',
          color: 'var(--text-secondary)',
          fontSize: '12px',
        }}>
          Failed to read remote metrics: {error}
        </div>
      )}

      {activeSessionId && metrics && (
        <>
          <div style={gridStyle}>
            <MetricCard
              icon="VscPulse"
              label="CPU"
              value={`${metrics.cpu_usage.toFixed(1)}%`}
              sub={`load: ${metrics.load1.toFixed(2)} ${metrics.load5.toFixed(2)} ${metrics.load15.toFixed(2)}`}
              percent={metrics.cpu_usage}
              tint="88, 166, 255"
              gradient="linear-gradient(90deg, #58a6ff, #a855f7)"
            />
            <MetricCard
              icon="VscDatabase"
              label="Memory"
              value={`${metrics.memory_percent.toFixed(1)}%`}
              sub={`${formatBytes(metrics.memory_used)} / ${formatBytes(metrics.memory_total)}`}
              percent={metrics.memory_percent}
              tint="168, 85, 247"
              gradient="linear-gradient(90deg, #a855f7, #ff006e)"
            />
            <MetricCard
              icon="VscServer"
              label="Disk"
              value={`${metrics.disk_percent.toFixed(1)}%`}
              sub={`${formatBytes(metrics.disk_used)} / ${formatBytes(metrics.disk_total)}`}
              percent={metrics.disk_percent}
              tint="0, 217, 255"
              gradient="linear-gradient(90deg, #00d9ff, #00ff9f)"
            />
            <MetricCard
              icon="VscCloudDownload"
              label="Net ↓ RX"
              value={formatRate(metrics.network_rx)}
              sub={`↑ TX: ${formatRate(metrics.network_tx)}`}
              tint="0, 255, 159"
              gradient="linear-gradient(90deg, #00ff9f, #ff8c00)"
            />
          </div>

          {metrics.top_processes.length > 0 && (
            <div style={{
              background: 'rgba(88, 166, 255, 0.05)',
              border: '1px solid rgba(88, 166, 255, 0.15)',
              borderRadius: '12px',
              padding: '14px',
            }}>
              <h3 style={{ ...sectionTitle, fontSize: '14px', marginBottom: '12px' }}>Top Processes</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {metrics.top_processes.map((proc) => (
                  <ProcessRow key={proc.pid} pid={proc.pid} name={proc.name} cpu={proc.cpu_usage} memory={proc.memory} />
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export const PerformanceMonitor: React.FC = () => {
  return (
    <div style={{
      width: '100%',
      height: '100%',
      background: 'linear-gradient(180deg, rgba(88, 166, 255, 0.02) 0%, rgba(168, 85, 247, 0.02) 100%)',
      overflow: 'auto',
      padding: '18px',
    }}>
      <LocalSection />
      <RemoteSection />
    </div>
  );
};

export default PerformanceMonitor;
