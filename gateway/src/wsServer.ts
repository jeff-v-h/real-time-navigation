// WebSocket server: fan-out decoded packets to all connected browser clients.
//
// Key design choices:
// - Downsampling: the simulator runs at 100 Hz, but browsers don't need 100 fps.
//   A setInterval at 30 Hz picks the latest staged packet and sends it.
//   This decouples the producer rate from the consumer rate.
// - Backpressure: if a client's send buffer exceeds 16 KB we skip that tick.
//   This prevents a slow browser from causing the gateway to queue unbounded data.
// - Fan-out: every connected client gets the same packet. The Set<WebSocket>
//   is managed on 'connection' / 'close' events — no polling.

import { WebSocketServer, WebSocket } from 'ws';
import { TelemetryPacket } from './types.js';

const BROADCAST_INTERVAL_MS = 33; // ~30 Hz
const BACKPRESSURE_BYTES    = 16 * 1024;

export class WsServer {
  private wss: WebSocketServer;
  private clients: Set<WebSocket> = new Set();
  private staged: TelemetryPacket | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(port: number) {
    this.wss = new WebSocketServer({ port });

    this.wss.on('listening', () => {
      console.log(`[ws] listening on port ${port}`);
    });

    this.wss.on('connection', (ws) => {
      this.clients.add(ws);
      console.log(`[ws] client connected (total: ${this.clients.size})`);

      ws.on('close', () => {
        this.clients.delete(ws);
        console.log(`[ws] client disconnected (total: ${this.clients.size})`);
      });

      ws.on('error', (err) => {
        console.error('[ws] client error:', err.message);
      });
    });

    // Broadcast at a fixed rate regardless of how fast packets arrive.
    this.timer = setInterval(() => this.broadcast(), BROADCAST_INTERVAL_MS);
  }

  /** Stage the latest decoded packet. Only the most recent survives to the next broadcast. */
  stage(packet: TelemetryPacket): void {
    this.staged = packet;
  }

  close(): void {
    if (this.timer) clearInterval(this.timer);
    this.wss.close();
  }

  private broadcast(): void {
    if (!this.staged || this.clients.size === 0) return;

    const json = JSON.stringify(this.staged);
    this.staged = null;

    for (const ws of this.clients) {
      if (ws.readyState !== WebSocket.OPEN) continue;

      // Skip slow clients — let them fall behind rather than queue indefinitely.
      if ((ws as WebSocket & { bufferedAmount?: number }).bufferedAmount ?? 0 > BACKPRESSURE_BYTES) {
        continue;
      }

      ws.send(json);
    }
  }
}
