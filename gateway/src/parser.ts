// TCP stream reframing — the classic Node.js binary-protocol problem.
//
// TCP is a byte stream, not a message stream. A single 'data' event may
// deliver 0.3 packets, 7 packets, or anything in between. StreamParser
// maintains an internal buffer and extracts complete, CRC-validated packets
// regardless of how the bytes arrived.

import { TelemetryPacket, PACKET_SIZE, MAGIC_0, MAGIC_1, FixStatus } from './types.js';

// CRC-16/CCITT-XMODEM: poly=0x1021, init=0x0000, no reflection.
// Covers bytes [0..PACKET_SIZE-3] (everything except the 2-byte crc16 field).
function crc16(buf: Buffer, len: number): number {
  let crc = 0x0000;
  for (let i = 0; i < len; i++) {
    crc ^= buf[i] << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

function decodePacket(buf: Buffer): TelemetryPacket {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const LE = true; // little-endian

  return {
    type:    buf[2],
    version: buf[3],

    // timestamp_us: uint64 at offset 4.
    // DataView has no getUint64; we read two uint32s and combine.
    // Safe for timestamps up to ~2^53 µs (≈285 years of sim time).
    timestamp_us: dv.getUint32(4, LE) + dv.getUint32(8, LE) * 0x100000000,

    accel_x: dv.getFloat32(12, LE),
    accel_y: dv.getFloat32(16, LE),
    accel_z: dv.getFloat32(20, LE),

    gyro_x: dv.getFloat32(24, LE),
    gyro_y: dv.getFloat32(28, LE),
    gyro_z: dv.getFloat32(32, LE),

    mag_x: dv.getFloat32(36, LE),
    mag_y: dv.getFloat32(40, LE),
    mag_z: dv.getFloat32(44, LE),

    quat_w: dv.getFloat32(48, LE),
    quat_x: dv.getFloat32(52, LE),
    quat_y: dv.getFloat32(56, LE),
    quat_z: dv.getFloat32(60, LE),

    latitude:  dv.getFloat64(64, LE),
    longitude: dv.getFloat64(72, LE),
    altitude:  dv.getFloat32(80, LE),
    fix_status: buf[84] as FixStatus,

    sequence: dv.getUint16(85, LE),
  };
}

export class StreamParser {
  private buf: Buffer = Buffer.alloc(0);

  /**
   * Feed a chunk of bytes from the TCP stream.
   * Returns all complete, CRC-validated packets found in the accumulated buffer.
   * Call this on every 'data' event from the TCP socket.
   */
  feed(chunk: Buffer): TelemetryPacket[] {
    // Append chunk to internal buffer.
    this.buf = Buffer.concat([this.buf, chunk]);

    const packets: TelemetryPacket[] = [];

    // Keep consuming packets until we can't fill a complete one.
    while (this.buf.length >= PACKET_SIZE) {
      // Find the sync word.
      const syncIdx = this.findSync();

      if (syncIdx === -1) {
        // No sync word anywhere. Keep the last byte in case it's the start of a sync pair.
        this.buf = this.buf.slice(Math.max(0, this.buf.length - 1));
        break;
      }

      if (syncIdx > 0) {
        // Garbage bytes before the sync word — discard them.
        this.buf = this.buf.slice(syncIdx);
      }

      if (this.buf.length < PACKET_SIZE) {
        // Sync found but packet isn't complete yet — wait for more data.
        break;
      }

      // Validate CRC.
      const expected = crc16(this.buf, PACKET_SIZE - 2);
      const actual   = this.buf.readUInt16LE(PACKET_SIZE - 2);

      if (expected !== actual) {
        // CRC mismatch at this sync position. Advance by 1 (not PACKET_SIZE) so we
        // don't accidentally skip the next real sync word.
        this.buf = this.buf.slice(1);
        continue;
      }

      // Valid packet — decode and emit.
      packets.push(decodePacket(this.buf.slice(0, PACKET_SIZE)));
      this.buf = this.buf.slice(PACKET_SIZE);
    }

    return packets;
  }

  /** Scan for the two-byte magic sequence 0xAD 0x7E. */
  private findSync(): number {
    for (let i = 0; i < this.buf.length - 1; i++) {
      if (this.buf[i] === MAGIC_0 && this.buf[i + 1] === MAGIC_1) {
        return i;
      }
    }
    return -1;
  }

  /** How many bytes are currently buffered (useful for diagnostics). */
  get buffered(): number {
    return this.buf.length;
  }
}
