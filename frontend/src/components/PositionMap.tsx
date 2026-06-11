import { useRef, useEffect } from 'react';
import { TelemetryPacket } from '../types';

interface Props {
  history: TelemetryPacket[];
  latest:  TelemetryPacket | null;
  width?:  number;
  height?: number;
}

// Flat-earth conversion: degrees → local ENU meters from origin.
// Valid for tracks < ~50 km from origin.
const M_PER_DEG_LAT = 111320;

function latLonToENU(lat: number, lon: number, lat0: number, lon0: number) {
  const N = (lat - lat0) * M_PER_DEG_LAT;
  const E = (lon - lon0) * M_PER_DEG_LAT * Math.cos(lat0 * Math.PI / 180);
  return { N, E };
}

function drawMap(
  ctx:    CanvasRenderingContext2D,
  W:      number,
  H:      number,
  history: TelemetryPacket[],
  latest:  TelemetryPacket | null,
) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, H);

  if (history.length < 2) {
    ctx.fillStyle = '#475569';
    ctx.font = '13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Waiting for position data…', W/2, H/2);
    return;
  }

  const origin = history[0];
  const lat0   = origin.latitude;
  const lon0   = origin.longitude;

  // Compute all ENU positions
  const pts = history.map(p => latLonToENU(p.latitude, p.longitude, lat0, lon0));

  // Bounding box
  let minN = Infinity, maxN = -Infinity, minE = Infinity, maxE = -Infinity;
  for (const { N, E } of pts) {
    if (N < minN) minN = N; if (N > maxN) maxN = N;
    if (E < minE) minE = E; if (E > maxE) maxE = E;
  }
  const pad = 0.2;
  const rangeN = Math.max(maxN - minN, 10);
  const rangeE = Math.max(maxE - minE, 10);
  minN -= rangeN * pad; maxN += rangeN * pad;
  minE -= rangeE * pad; maxE += rangeE * pad;

  const toX = (E: number) => ((E - minE) / (maxE - minE)) * W;
  const toY = (N: number) => H - ((N - minN) / (maxN - minN)) * H; // flip Y

  // Grid lines (every 100 m or scaled)
  const gridStep = Math.pow(10, Math.ceil(Math.log10(rangeE / 4)));
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  for (let e = Math.ceil(minE / gridStep) * gridStep; e < maxE; e += gridStep) {
    ctx.beginPath(); ctx.moveTo(toX(e), 0); ctx.lineTo(toX(e), H); ctx.stroke();
  }
  for (let n = Math.ceil(minN / gridStep) * gridStep; n < maxN; n += gridStep) {
    ctx.beginPath(); ctx.moveTo(0, toY(n)); ctx.lineTo(W, toY(n)); ctx.stroke();
  }

  // Trail — gradient from grey (old) to blue (recent)
  const N_TRAIL = pts.length;
  for (let i = 1; i < N_TRAIL; i++) {
    const t     = i / N_TRAIL;
    const alpha = 0.2 + 0.8 * t;
    const r = Math.round(59  + (37  - 59)  * t);
    const g = Math.round(130 + (99  - 130) * t);
    const b = Math.round(246 + (235 - 246) * t);
    ctx.strokeStyle = `rgba(${r},${g},${b},${alpha})`;
    ctx.lineWidth = 1.5 + t * 1.5;
    ctx.beginPath();
    ctx.moveTo(toX(pts[i-1].E), toY(pts[i-1].N));
    ctx.lineTo(toX(pts[i].E),   toY(pts[i].N));
    ctx.stroke();
  }

  // Current position dot
  if (latest) {
    const { N, E } = latLonToENU(latest.latitude, latest.longitude, lat0, lon0);
    const x = toX(E), y = toY(N);

    // Halo
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239,68,68,0.25)';
    ctx.fill();

    // Dot
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
  }

  // Scale label
  const scalePx = W * 0.2;
  const scaleM  = (scalePx / W) * (maxE - minE);
  ctx.fillStyle  = '#475569';
  ctx.font = '10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`~${Math.round(scaleM)} m`, 10, H - 8);
}

// MapLibre GL can be dropped in to replace this canvas with a real basemap
// (open-source, no API key required with a PMTiles source or raster-tile server).
// The toX/toY coordinate mapping above would simply become map.project({lng, lat}).

export function PositionMap({ history, latest, width = 440, height = 360 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawMap(ctx, width, height, history, latest);
  }, [history, latest, width, height]);

  return (
    <div>
      <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1,
                    color: '#475569', marginBottom: 4 }}>Position Track</div>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ display: 'block', borderRadius: 4 }}
      />
    </div>
  );
}
