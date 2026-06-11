import { useTelemetry } from './hooks/useTelemetry';
import { ConnectionStatus } from './components/ConnectionStatus';
import { StatPanel }         from './components/StatPanel';
import { AttitudeIndicator } from './components/AttitudeIndicator';
import { HeadingCompass }    from './components/HeadingCompass';
import { PositionMap }       from './components/PositionMap';
import { TelemetryCharts }   from './components/TelemetryCharts';

const PANEL: React.CSSProperties = {
  background: '#111827',
  borderRadius: 8,
  padding: 16,
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
};

export function App() {
  const { latest, history, status } = useTelemetry();

  return (
    <div style={{
      minHeight: '100vh',
      padding: '12px 16px',
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
    }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: 8,
        borderBottom: '1px solid #1e293b',
      }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#94a3b8', letterSpacing: 2,
                        textTransform: 'uppercase' }}>
          Nav Telemetry Dashboard
        </span>
        <ConnectionStatus status={status} />
      </div>

      {/* Three-panel grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '260px 1fr 280px',
        gap: 12,
        flex: 1,
        alignItems: 'start',
      }}>
        {/* Left: Attitude + Compass */}
        <div style={PANEL}>
          <AttitudeIndicator packet={latest} size={228} />
          <HeadingCompass    packet={latest} width={228} height={64} />
          <StatPanel         packet={latest} />
        </div>

        {/* Centre: Position map */}
        <div style={{ ...PANEL, alignItems: 'center' }}>
          <PositionMap
            history={history}
            latest={latest}
            width={480}
            height={420}
          />
        </div>

        {/* Right: Charts */}
        <div style={PANEL}>
          <TelemetryCharts history={history} />
        </div>
      </div>
    </div>
  );
}
