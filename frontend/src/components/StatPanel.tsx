import { TelemetryPacket } from '../types';

const FIX_LABEL = ['No Fix', '2D Fix', '3D Fix', 'RTK'];

interface Props {
  packet: TelemetryPacket | null;
}

function fmt(v: number | undefined, digits = 4): string {
  return v == null ? '—' : v.toFixed(digits);
}

function accelMag(p: TelemetryPacket): string {
  return Math.sqrt(p.accel_x**2 + p.accel_y**2 + p.accel_z**2).toFixed(3);
}

function gyroMag(p: TelemetryPacket): string {
  return Math.sqrt(p.gyro_x**2 + p.gyro_y**2 + p.gyro_z**2).toFixed(4);
}

export function StatPanel({ packet: p }: Props) {
  const rows: [string, string][] = p ? [
    ['Lat',      fmt(p.latitude,  6) + '°'],
    ['Lon',      fmt(p.longitude, 6) + '°'],
    ['Alt',      fmt(p.altitude,  1) + ' m'],
    ['Fix',      FIX_LABEL[p.fix_status] ?? '?'],
    ['Seq',      String(p.sequence)],
    ['|Accel|',  accelMag(p) + ' m/s²'],
    ['|Gyro|',   gyroMag(p) + ' rad/s'],
    ['Az (Az)',  fmt(p.accel_z, 3) + ' m/s²'],
  ] : [];

  return (
    <div style={{ fontSize: 12, lineHeight: '1.8', color: '#94a3b8' }}>
      <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1,
                    color: '#475569', marginBottom: 6 }}>Telemetry</div>
      {p == null
        ? <span style={{ color: '#475569' }}>No data</span>
        : rows.map(([label, val]) => (
          <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
            <span style={{ color: '#64748b' }}>{label}</span>
            <span style={{ color: '#e2e8f0', fontVariantNumeric: 'tabular-nums' }}>{val}</span>
          </div>
        ))
      }
    </div>
  );
}
