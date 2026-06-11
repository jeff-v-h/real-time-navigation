import { useRef, useEffect } from 'react';
import { TelemetryPacket } from '../types';

interface Props {
  packet: TelemetryPacket | null;
  width?: number;
  height?: number;
}

// Extract yaw from NED-to-body ZYX quaternion.
function quatToYaw(w: number, x: number, y: number, z: number): number {
  return Math.atan2(2*(w*z + x*y), 1 - 2*(y*y + z*z));
}

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function drawCompass(
  ctx:  CanvasRenderingContext2D,
  W:    number,
  H:    number,
  yaw:  number, // radians
) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, H);

  const cx     = W / 2;
  const cy     = H / 2;
  const yawDeg = yaw * (180 / Math.PI);

  // --- Rotating tape ---
  const degPerPx = W / 120; // 120 degrees visible at once
  const tickH    = H / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();

  // Draw ticks from -180 to +180 relative to centre
  for (let deg = -200; deg <= 200; deg += 5) {
    const trueDeg = ((deg - yawDeg) % 360 + 360) % 360;
    const screenX = cx + (deg - 0) * degPerPx;

    const isCardinal = trueDeg % 45 === 0;
    const isMajor    = trueDeg % 10 === 0;
    const h = isCardinal ? tickH * 0.6 : isMajor ? tickH * 0.35 : tickH * 0.2;

    ctx.strokeStyle = isCardinal ? '#94a3b8' : '#334155';
    ctx.lineWidth   = isCardinal ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(screenX, cy - h / 2);
    ctx.lineTo(screenX, cy + h / 2);
    ctx.stroke();

    if (isCardinal) {
      const idx = Math.round(trueDeg / 45) % 8;
      ctx.fillStyle = trueDeg === 0 ? '#ef4444' : '#94a3b8';
      ctx.font = `bold ${H * 0.22}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(CARDINALS[idx], screenX, cy - h / 2 - 4);
    } else if (isMajor && trueDeg % 30 === 0) {
      ctx.fillStyle = '#475569';
      ctx.font = `${H * 0.16}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(String(trueDeg), screenX, cy + h / 2 + 12);
    }
  }

  ctx.restore();

  // --- Fixed lubber line (pointing up = current heading) ---
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(cx, 2);
  ctx.lineTo(cx - 7, 14);
  ctx.lineTo(cx + 7, 14);
  ctx.closePath();
  ctx.fill();

  // Heading readout
  const hdg = ((yawDeg % 360) + 360) % 360;
  ctx.fillStyle = '#e2e8f0';
  ctx.font      = `bold ${H * 0.28}px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(hdg).toString().padStart(3, '0')}°`, cx, H - 6);
}

export function HeadingCompass({ packet, width = 240, height = 70 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (packet) {
      const yaw = quatToYaw(packet.quat_w, packet.quat_x, packet.quat_y, packet.quat_z);
      drawCompass(ctx, width, height, yaw);
    } else {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);
    }
  }, [packet, width, height]);

  return (
    <div>
      <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1,
                    color: '#475569', marginBottom: 4 }}>Heading</div>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ display: 'block', borderRadius: 4 }}
      />
    </div>
  );
}
