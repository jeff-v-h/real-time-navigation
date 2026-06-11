import { ConnectionStatus as Status } from '../types';

const CONFIG: Record<Status, { color: string; label: string }> = {
  connected:    { color: '#22c55e', label: 'Connected' },
  connecting:   { color: '#a3a3a3', label: 'Connecting…' },
  stale:        { color: '#f59e0b', label: 'Stale' },
  disconnected: { color: '#ef4444', label: 'Disconnected' },
};

interface Props {
  status: Status;
}

export function ConnectionStatus({ status }: Props) {
  const { color, label } = CONFIG[status];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, userSelect: 'none' }}>
      <div style={{
        width: 10, height: 10, borderRadius: '50%',
        background: color,
        boxShadow: status === 'connected' ? `0 0 6px ${color}` : 'none',
        transition: 'background 0.3s',
      }} />
      <span style={{ color, fontWeight: 600 }}>{label}</span>
    </div>
  );
}
