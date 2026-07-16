import React, { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Icon } from '../common/Icon';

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

export const PerformanceMonitor: React.FC = () => {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [processes, setProcesses] = useState<ProcessInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const [metricsData, processesData] = await Promise.all([
          invoke<SystemMetrics>('get_system_metrics_cmd'),
          invoke<ProcessInfo[]>('get_top_processes_cmd', { limit: 10 }),
        ]);
        setMetrics(metricsData);
        setProcesses(processesData);
        setLoading(false);
      } catch (error) {
        console.error('Failed to fetch metrics:', error);
      }
    };

    fetchMetrics();
    const interval = setInterval(fetchMetrics, 2000);
    return () => clearInterval(interval);
  }, []);

  const formatBytes = (bytes: number): string => {
    const gb = bytes / (1024 * 1024 * 1024);
    if (gb >= 1) return `${gb.toFixed(2)} GB`;
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(2)} MB`;
  };

  const formatUptime = (seconds: number): string => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    return `${days}d ${hours}h ${mins}m`;
  };

  if (loading || !metrics) {
    return (
      <div style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-primary)',
      }}>
        <div style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
          <Icon name="VscLoading" size={32} />
          <div style={{ marginTop: '12px', fontSize: '13px' }}>Loading metrics...</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      width: '100%',
      height: '100%',
      background: 'linear-gradient(180deg, rgba(88, 166, 255, 0.02) 0%, rgba(168, 85, 247, 0.02) 100%)',
      overflow: 'auto',
      padding: '20px',
    }}>
      {/* Header */}
      <div style={{ marginBottom: '24px' }}>
        <h2 style={{
          margin: 0,
          fontSize: '20px',
          fontWeight: 700,
          background: 'linear-gradient(135deg, #58a6ff 0%, #a855f7 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          marginBottom: '8px',
        }}>
          System Performance
        </h2>
        <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
          Uptime: {formatUptime(metrics.uptime)} • {metrics.process_count} processes
        </div>
      </div>

      {/* Metrics Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '16px',
        marginBottom: '24px',
      }}>
        {/* CPU Usage */}
        <div style={{
          background: 'rgba(88, 166, 255, 0.05)',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(88, 166, 255, 0.2)',
          borderRadius: '12px',
          padding: '16px',
          position: 'relative',
          overflow: 'hidden',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, rgba(88, 166, 255, 0.3), rgba(168, 85, 247, 0.3))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Icon name="VscPulse" size={16} />
            </div>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                CPU Usage
              </div>
              <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--text-primary)' }}>
                {metrics.cpu_usage.toFixed(1)}%
              </div>
            </div>
          </div>
          <div style={{
            width: '100%',
            height: '6px',
            background: 'rgba(88, 166, 255, 0.1)',
            borderRadius: '3px',
            overflow: 'hidden',
          }}>
            <div style={{
              width: `${metrics.cpu_usage}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #58a6ff, #a855f7)',
              transition: 'width 0.3s ease',
            }} />
          </div>
        </div>

        {/* Memory Usage */}
        <div style={{
          background: 'rgba(168, 85, 247, 0.05)',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(168, 85, 247, 0.2)',
          borderRadius: '12px',
          padding: '16px',
          position: 'relative',
          overflow: 'hidden',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.3), rgba(255, 0, 110, 0.3))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Icon name="VscDatabase" size={16} />
            </div>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Memory
              </div>
              <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--text-primary)' }}>
                {metrics.memory_percent.toFixed(1)}%
              </div>
            </div>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
            {formatBytes(metrics.memory_used)} / {formatBytes(metrics.memory_total)}
          </div>
          <div style={{
            width: '100%',
            height: '6px',
            background: 'rgba(168, 85, 247, 0.1)',
            borderRadius: '3px',
            overflow: 'hidden',
          }}>
            <div style={{
              width: `${metrics.memory_percent}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #a855f7, #ff006e)',
              transition: 'width 0.3s ease',
            }} />
          </div>
        </div>

        {/* Disk Usage */}
        <div style={{
          background: 'rgba(0, 217, 255, 0.05)',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(0, 217, 255, 0.2)',
          borderRadius: '12px',
          padding: '16px',
          position: 'relative',
          overflow: 'hidden',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, rgba(0, 217, 255, 0.3), rgba(0, 255, 159, 0.3))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Icon name="VscServer" size={16} />
            </div>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Disk
              </div>
              <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--text-primary)' }}>
                {metrics.disk_percent.toFixed(1)}%
              </div>
            </div>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
            {formatBytes(metrics.disk_used)} / {formatBytes(metrics.disk_total)}
          </div>
          <div style={{
            width: '100%',
            height: '6px',
            background: 'rgba(0, 217, 255, 0.1)',
            borderRadius: '3px',
            overflow: 'hidden',
          }}>
            <div style={{
              width: `${metrics.disk_percent}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #00d9ff, #00ff9f)',
              transition: 'width 0.3s ease',
            }} />
          </div>
        </div>

        {/* Network */}
        <div style={{
          background: 'rgba(0, 255, 159, 0.05)',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(0, 255, 159, 0.2)',
          borderRadius: '12px',
          padding: '16px',
          position: 'relative',
          overflow: 'hidden',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, rgba(0, 255, 159, 0.3), rgba(255, 140, 0, 0.3))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Icon name="VscCloudDownload" size={16} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Network
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>↓ RX:</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{formatBytes(metrics.network_rx)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>↑ TX:</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{formatBytes(metrics.network_tx)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Top Processes */}
      <div style={{
        background: 'rgba(88, 166, 255, 0.05)',
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(88, 166, 255, 0.15)',
        borderRadius: '12px',
        padding: '16px',
      }}>
        <h3 style={{
          margin: '0 0 16px 0',
          fontSize: '15px',
          fontWeight: 700,
          background: 'linear-gradient(135deg, #58a6ff 0%, #a855f7 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
        }}>
          Top Processes
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {processes.map((proc) => (
            <div
              key={proc.pid}
              style={{
                padding: '12px',
                background: 'rgba(88, 166, 255, 0.05)',
                border: '1px solid rgba(88, 166, 255, 0.1)',
                borderRadius: '8px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(88, 166, 255, 0.1)';
                e.currentTarget.style.borderColor = 'rgba(88, 166, 255, 0.3)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(88, 166, 255, 0.05)';
                e.currentTarget.style.borderColor = 'rgba(88, 166, 255, 0.1)';
              }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '2px' }}>
                  {proc.name}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                  PID: {proc.pid}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>CPU</div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#58a6ff' }}>
                    {proc.cpu_usage.toFixed(1)}%
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Memory</div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#a855f7' }}>
                    {formatBytes(proc.memory)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default PerformanceMonitor;
