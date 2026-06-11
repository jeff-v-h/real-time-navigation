import { useRef, useEffect } from 'react';
import { TelemetryPacket } from '../types';

interface Props {
  packet: TelemetryPacket | null;
  size?: number;
}

// Extract roll and pitch from NED-to-body ZYX quaternion.
function quatToRollPitch(w: number, x: number, y: number, z: number) {
  const roll  = Math.atan2(2*(w*x + y*z), 1 - 2*(x*x + y*y));
  const sinp  = 2*(w*y - z*x);
  const pitch = Math.abs(sinp) >= 1 ? Math.sign(sinp) * Math.PI/2 : Math.asin(sinp);
  return { roll, pitch };
}

function drawAI(
  ctx:   CanvasRenderingContext2D,
  W:     number,
  H:     number,
  roll:  number,
  pitch: number,
) {
  const cx = W / 2;
  const cy = H / 2;
  const R  = Math.min(W, H) / 2 - 4;

  ctx.clearRect(0, 0, W, H);

  // Clipping circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();

  // ---- Rotating horizon sphere ----
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-roll);

  // Pitch shift: positive pitch = nose up = horizon moves down in canvas coords
  const pitchPx = (pitch / (Math.PI / 2)) * R;

  // Sky
  const skyGrad = ctx.createLinearGradient(0, -R, 0, pitchPx);
  skyGrad.addColorStop(0, '#1a4a8a');
  skyGrad.addColorStop(1, '#2563eb');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-R * 2, -R * 2, R * 4, R * 2 + pitchPx);

  // Ground
  const gndGrad = ctx.createLinearGradient(0, pitchPx, 0, R);
  gndGrad.addColorStop(0, '#7c3f00');
  gndGrad.addColorStop(1, '#3d1f00');
  ctx.fillStyle = gndGrad;
  ctx.fillRect(-R * 2, pitchPx, R * 4, R * 2);

  // Horizon line
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-R * 1.5, pitchPx);
  ctx.lineTo( R * 1.5, pitchPx);
  ctx.stroke();

  // Pitch ladder (every 10°)
  ctx.font = '10px monospace';
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  for (let deg = -30; deg <= 30; deg += 10) {
    if (deg === 0) continue;
    const rad = deg * (Math.PI / 180);
    const py  = pitchPx - (rad / (Math.PI / 2)) * R;
    const len = deg % 20 === 0 ? 28 : 16;
    ctx.strokeStyle = '#ffffffcc';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-len, py);
    ctx.lineTo( len, py);
    ctx.stroke();
    if (deg % 20 === 0) {
      ctx.fillText(String(deg), len + 14, py + 4);
      ctx.fillText(String(deg), -(len + 14), py + 4);
    }
  }

  ctx.restore(); // un-rotate

  // ---- Static overlay ----

  // Bank angle arc
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#ffffff88';
  ctx.lineWidth = 1;
  for (const ang of [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60]) {
    const a = ang * Math.PI / 180 - Math.PI / 2;
    const len = Math.abs(ang) % 30 === 0 ? 10 : 6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (R - len), Math.sin(a) * (R - len));
    ctx.lineTo(Math.cos(a) * R,          Math.sin(a) * R);
    ctx.stroke();
  }
  ctx.restore();

  // Roll pointer (triangle at top, rotates with roll)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-roll);
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(0, -(R - 12));
  ctx.lineTo(-6, -(R + 2));
  ctx.lineTo( 6, -(R + 2));
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Fixed aircraft symbol
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  // Wings
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.lineTo(-12, 0);
  ctx.lineTo(0, 8);
  ctx.lineTo(12, 0);
  ctx.lineTo(36, 0);
  ctx.stroke();
  // Centre dot
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#fbbf24';
  ctx.fill();
  ctx.restore();

  ctx.restore(); // clip

  // Outer ring
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.stroke();
}

export function AttitudeIndicator({ packet, size = 240 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = size, H = size;
    if (packet) {
      const { roll, pitch } = quatToRollPitch(
        packet.quat_w, packet.quat_x, packet.quat_y, packet.quat_z
      );
      drawAI(ctx, W, H, roll, pitch);
    } else {
      // No data: draw grey disc
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.beginPath();
      ctx.arc(W/2, H/2, W/2 - 4, 0, Math.PI*2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.restore();
    }
  }, [packet, size]);

  return (
    <div>
      <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1,
                    color: '#475569', marginBottom: 4 }}>Attitude</div>
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        style={{ borderRadius: '50%', display: 'block' }}
      />
    </div>
  );
}
