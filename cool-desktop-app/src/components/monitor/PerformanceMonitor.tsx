import React, { useState, useEffect } from 'react';
import { Icon } from '../common/Icon';

interface SystemMetrics {
  cpu: number;
  memory: number;
  disk: number;
  network: { sent: number; received: number };
}

export const PerformanceMonitor: React.FC = () => {
  const [metrics, setMetrics] = useState<SystemMetrics>({
    cpu: 0,
    memory: 0,
    disk: 0,
    network: { sent: 0, received: 0 },
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setMetrics({
        cpu: Math.random() * 100,
        memory: Math.random() * 100,
        disk: Math.random() * 100,
        network: {
          sent: Math.random() * 1000,
          received: Math.random() * 1000,
        },
      });
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div
      style={{
        padding: '16px',
        backgroundColor: 'var(--bg-secondary)',
        height: '100%',
        overflow: 'auto',
      }}
    >
      <h3 style={{ margin: '0 0 16px 0', fontSize: '14px', fontWeight: 600 }}>
        Performance Monitor
      </h3>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <MetricCard
          icon="VscPulse"
          label="CPU"
          value={metrics.cpu}
          unit="%"
          color="#007acc"
        />
        <MetricCard
          icon="VscDatabase"
          label="Memory"
          value={metrics.memory}
          unit="%"
          color="#00aa00"
        />
        <MetricCard
          icon="VscServerProcess"
          label="Disk"
          value={metrics.disk}
          unit="%"
          color="#ff6600"
        />
        <div
          style={{
            padding: '12px',
            backgroundColor: 'var(--bg-tertiary)',
            borderRadius: '4px',
            border: '1px solid var(--border-color)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <Icon name="VscArrowBoth" size={16} />
            <span style={{ fontSize: '12px', fontWeight: 500 }}>Network</span>
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
            <div>↑ Sent: {metrics.network.sent.toFixed(2)} KB/s</div>
            <div>↓ Received: {metrics.network.received.toFixed(2)} KB/s</div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface MetricCardProps {
  icon: string;
  label: string;
  value: number;
  unit: string;
  color: string;
}

const MetricCard: React.FC<MetricCardProps> = ({ icon, label, value, unit, color }) => {
  return (
    <div
      style={{
        padding: '12px',
        backgroundColor: 'var(--bg-tertiary)',
        borderRadius: '4px',
        border: '1px solid var(--border-color)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
        <Icon name={icon} size={16} />
        <span style={{ fontSize: '12px', fontWeight: 500 }}>{label}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
        <span style={{ fontSize: '24px', fontWeight: 600, color }}>{value.toFixed(1)}</span>
        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{unit}</span>
      </div>
      <div
        style={{
          marginTop: '8px',
          height: '4px',
          backgroundColor: 'var(--bg-primary)',
          borderRadius: '2px',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${value}%`,
            height: '100%',
            backgroundColor: color,
            transition: 'width 0.3s ease',
          }}
        />
      </div>
    </div>
  );
};

export default PerformanceMonitor;
