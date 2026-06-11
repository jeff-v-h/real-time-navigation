import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { TelemetryPacket } from '../types';

interface Props {
  history: TelemetryPacket[];
}

// Subsample to at most MAX_POINTS to keep chart render fast.
const MAX_POINTS = 200;

function subsample(arr: TelemetryPacket[]): TelemetryPacket[] {
  if (arr.length <= MAX_POINTS) return arr;
  const step = Math.floor(arr.length / MAX_POINTS);
  return arr.filter((_, i) => i % step === 0);
}

const ACCEL_LINES = [
  { key: 'accel_x', color: '#ef4444', name: 'X' },
  { key: 'accel_y', color: '#22c55e', name: 'Y' },
  { key: 'accel_z', color: '#3b82f6', name: 'Z' },
] as const;

const GYRO_LINES = [
  { key: 'gyro_x', color: '#f97316', name: 'X' },
  { key: 'gyro_y', color: '#a855f7', name: 'Y' },
  { key: 'gyro_z', color: '#06b6d4', name: 'Z' },
] as const;

type ChartDatum = { t: number } & Partial<Record<string, number>>;

function toChartData(history: TelemetryPacket[], keys: readonly { key: string }[]): ChartDatum[] {
  const samples = subsample(history);
  const t0 = samples[0]?.timestamp_us ?? 0;
  return samples.map(p => {
    const datum: ChartDatum = { t: +(( p.timestamp_us - t0) / 1e6).toFixed(2) };
    for (const { key } of keys) {
      datum[key] = +(p[key as keyof TelemetryPacket] as number).toFixed(4);
    }
    return datum;
  });
}

const CHART_STYLE: React.CSSProperties = {
  fontSize: 10,
  fontFamily: 'monospace',
};

export function TelemetryCharts({ history }: Props) {
  if (history.length < 2) {
    return (
      <div style={{ color: '#475569', fontSize: 12, padding: 8 }}>
        Collecting data…
      </div>
    );
  }

  const accelData = toChartData(history, ACCEL_LINES);
  const gyroData  = toChartData(history, GYRO_LINES);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Accelerometer */}
      <div>
        <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1,
                      color: '#475569', marginBottom: 4 }}>Accel (m/s²)</div>
        <ResponsiveContainer width="100%" height={130}>
          <LineChart data={accelData} style={CHART_STYLE}>
            <XAxis dataKey="t" tick={{ fill: '#475569' }} tickCount={4}
                   label={{ value: 's', position: 'insideRight', fill: '#475569', fontSize: 10 }} />
            <YAxis tick={{ fill: '#475569' }} width={40} />
            <Tooltip
              contentStyle={{ background: '#1e293b', border: '1px solid #334155', fontSize: 11 }}
              labelStyle={{ color: '#94a3b8' }}
            />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            {ACCEL_LINES.map(({ key, color, name }) => (
              <Line key={key} type="monotone" dataKey={key} name={name}
                    stroke={color} dot={false} isAnimationActive={false} strokeWidth={1.5} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Gyroscope */}
      <div>
        <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1,
                      color: '#475569', marginBottom: 4 }}>Gyro (rad/s)</div>
        <ResponsiveContainer width="100%" height={130}>
          <LineChart data={gyroData} style={CHART_STYLE}>
            <XAxis dataKey="t" tick={{ fill: '#475569' }} tickCount={4}
                   label={{ value: 's', position: 'insideRight', fill: '#475569', fontSize: 10 }} />
            <YAxis tick={{ fill: '#475569' }} width={40} />
            <Tooltip
              contentStyle={{ background: '#1e293b', border: '1px solid #334155', fontSize: 11 }}
              labelStyle={{ color: '#94a3b8' }}
            />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            {GYRO_LINES.map(({ key, color, name }) => (
              <Line key={key} type="monotone" dataKey={key} name={name}
                    stroke={color} dot={false} isAnimationActive={false} strokeWidth={1.5} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
