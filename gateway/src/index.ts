// Gateway entry point: wires TcpClient → StreamParser → WsServer.
//
// Data flow:
//   C++ simulator (TCP :5005) → raw bytes
//     → StreamParser (reframe + CRC validate)
//     → TelemetryPacket objects
//     → WsServer (stage latest)
//     → browser clients (JSON over WebSocket :8080, 30 Hz)

import { TcpClient } from './tcpClient.js';
import { StreamParser } from './parser.js';
import { WsServer } from './wsServer.js';

const TCP_HOST = process.env.SIM_HOST ?? '127.0.0.1';
const TCP_PORT = parseInt(process.env.SIM_PORT  ?? '5005', 10);
const WS_PORT  = parseInt(process.env.WS_PORT   ?? '8080', 10);

const parser = new StreamParser();
const ws     = new WsServer(WS_PORT);
const tcp    = new TcpClient(TCP_HOST, TCP_PORT);

tcp.on('connect',    ()      => console.log('[gw] simulator connected'));
tcp.on('disconnect', ()      => console.log('[gw] simulator disconnected'));
tcp.on('data',       (chunk) => {
  // Each call to parser.feed() may return 0 or more complete packets.
  // This is the core of the stream-reframing problem:
  // TCP fragments our 89-byte packets arbitrarily across chunk boundaries.
  const packets = parser.feed(chunk);
  for (const pkt of packets) {
    ws.stage(pkt);
  }
});

tcp.connect();

process.on('SIGINT', () => {
  console.log('\n[gw] shutting down');
  tcp.stop();
  ws.close();
  process.exit(0);
});

console.log(`[gw] starting — sim=${TCP_HOST}:${TCP_PORT}  ws=:${WS_PORT}`);
