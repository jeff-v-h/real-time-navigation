// Event-driven TCP client with exponential-backoff reconnect.
//
// Node's net module is entirely non-blocking: every socket operation emits
// an event. There are no threads, no blocking calls — this is the event-driven
// model in practice. The reconnect logic uses setTimeout (scheduled callbacks)
// rather than blocking retries, so the event loop is never stalled.

import { EventEmitter } from 'events';
import * as net from 'net';

export interface TcpClientEvents {
  data: (chunk: Buffer) => void;
  connect: () => void;
  disconnect: () => void;
}

export declare interface TcpClient {
  on<K extends keyof TcpClientEvents>(event: K, listener: TcpClientEvents[K]): this;
  emit<K extends keyof TcpClientEvents>(event: K, ...args: Parameters<TcpClientEvents[K]>): boolean;
}

export class TcpClient extends EventEmitter {
  private host: string;
  private port: number;
  private socket: net.Socket | null = null;
  private stopped = false;
  private attempt  = 0;

  constructor(host: string, port: number) {
    super();
    this.host = host;
    this.port = port;
  }

  connect(): void {
    this.stopped = false;
    this.tryConnect();
  }

  stop(): void {
    this.stopped = true;
    this.socket?.destroy();
  }

  private tryConnect(): void {
    if (this.stopped) return;

    const sock = net.createConnection({ host: this.host, port: this.port });
    this.socket = sock;

    sock.on('connect', () => {
      console.log(`[tcp] connected to ${this.host}:${this.port}`);
      this.attempt = 0;
      this.emit('connect');
    });

    // Each 'data' event is a Buffer chunk of arbitrary size.
    // We forward it raw to StreamParser — it handles fragmentation.
    sock.on('data', (chunk: Buffer) => {
      this.emit('data', chunk);
    });

    sock.on('close', () => {
      console.log('[tcp] disconnected');
      this.emit('disconnect');
      this.scheduleReconnect();
    });

    sock.on('error', (err: NodeJS.ErrnoException) => {
      // 'error' is always followed by 'close'; we log here and reconnect on 'close'.
      if (err.code !== 'ECONNREFUSED') {
        console.error('[tcp] error:', err.message);
      }
    });
  }

  private scheduleReconnect(): void {
    if (this.stopped) return;
    // Exponential backoff: 500ms, 1s, 2s, 4s … up to 30s, with ±500ms jitter.
    const jitter  = Math.random() * 500;
    const delay   = Math.min(500 * Math.pow(2, this.attempt) + jitter, 30_000);
    this.attempt += 1;
    console.log(`[tcp] reconnecting in ${Math.round(delay)}ms (attempt ${this.attempt})`);
    setTimeout(() => this.tryConnect(), delay);
  }
}
