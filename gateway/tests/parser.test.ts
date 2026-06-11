import { describe, it, expect, beforeEach } from 'vitest';
import { StreamParser } from '../src/parser.js';
import { PACKET_SIZE, MAGIC_0, MAGIC_1, TelemetryPacket } from '../src/types.js';

// Build a valid 89-byte packet buffer from a partial NavState.
function buildPacket(fields: Partial<TelemetryPacket> = {}): Buffer {
  const buf = Buffer.alloc(PACKET_SIZE, 0);
  const dv  = new DataView(buf.buffer);
  const LE  = true;

  buf[0] = MAGIC_0;
  buf[1] = MAGIC_1;
  buf[2] = fields.type    ?? 0x01;
  buf[3] = fields.version ?? 0x01;

  // timestamp_us as two uint32 halves
  const ts = fields.timestamp_us ?? 0;
  dv.setUint32(4, ts >>> 0,          LE);
  dv.setUint32(8, Math.floor(ts / 0x100000000), LE);

  dv.setFloat32(12, fields.accel_x ?? 0, LE);
  dv.setFloat32(16, fields.accel_y ?? 0, LE);
  dv.setFloat32(20, fields.accel_z ?? 9.81, LE);
  dv.setFloat32(24, fields.gyro_x  ?? 0, LE);
  dv.setFloat32(28, fields.gyro_y  ?? 0, LE);
  dv.setFloat32(32, fields.gyro_z  ?? 0, LE);
  dv.setFloat32(36, fields.mag_x   ?? 22, LE);
  dv.setFloat32(40, fields.mag_y   ?? 5,  LE);
  dv.setFloat32(44, fields.mag_z   ?? 43, LE);

  dv.setFloat32(48, fields.quat_w ?? 1, LE);
  dv.setFloat32(52, fields.quat_x ?? 0, LE);
  dv.setFloat32(56, fields.quat_y ?? 0, LE);
  dv.setFloat32(60, fields.quat_z ?? 0, LE);

  dv.setFloat64(64, fields.latitude  ?? 37.7749,   LE);
  dv.setFloat64(72, fields.longitude ?? -122.4194, LE);
  dv.setFloat32(80, fields.altitude  ?? 100, LE);
  buf[84] = fields.fix_status ?? 3;
  dv.setUint16(85, fields.sequence ?? 0, LE);

  // Compute and write CRC-16 over bytes [0..86]
  let crc = 0;
  for (let i = 0; i < PACKET_SIZE - 2; i++) {
    crc ^= buf[i] << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  dv.setUint16(87, crc, LE);

  return buf;
}

describe('StreamParser', () => {
  let parser: StreamParser;

  beforeEach(() => {
    parser = new StreamParser();
  });

  it('decodes a single complete packet', () => {
    const pkt = buildPacket({ accel_z: 9.81, latitude: 37.7749, sequence: 42 });
    const results = parser.feed(pkt);

    expect(results).toHaveLength(1);
    expect(results[0].sequence).toBe(42);
    expect(results[0].fix_status).toBe(3);
    expect(results[0].latitude).toBeCloseTo(37.7749, 4);
    expect(results[0].accel_z).toBeCloseTo(9.81, 3);
  });

  it('handles a packet split across two feed() calls', () => {
    const pkt = buildPacket({ sequence: 7 });
    const half1 = pkt.slice(0, 40);
    const half2 = pkt.slice(40);

    const r1 = parser.feed(half1);
    expect(r1).toHaveLength(0); // incomplete packet

    const r2 = parser.feed(half2);
    expect(r2).toHaveLength(1);
    expect(r2[0].sequence).toBe(7);
  });

  it('discards garbage bytes before the sync word', () => {
    const garbage = Buffer.from([0x00, 0xff, 0xde, 0xad, 0xbe, 0xef]);
    const pkt     = buildPacket({ sequence: 99 });
    const chunk   = Buffer.concat([garbage, pkt]);

    const results = parser.feed(chunk);
    expect(results).toHaveLength(1);
    expect(results[0].sequence).toBe(99);
  });

  it('rejects a packet with a bad CRC', () => {
    const pkt = buildPacket({ sequence: 5 });
    pkt[10] ^= 0xff; // corrupt a byte

    const results = parser.feed(pkt);
    expect(results).toHaveLength(0);
  });

  it('decodes two back-to-back packets in a single feed() call', () => {
    const p1 = buildPacket({ sequence: 1 });
    const p2 = buildPacket({ sequence: 2 });
    const chunk = Buffer.concat([p1, p2]);

    const results = parser.feed(chunk);
    expect(results).toHaveLength(2);
    expect(results[0].sequence).toBe(1);
    expect(results[1].sequence).toBe(2);
  });
});
