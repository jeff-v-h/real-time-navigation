/**
 * Fixed-capacity ring buffer. When full, the oldest entry is overwritten.
 * No React imports — pure TypeScript, unit-testable in isolation.
 */
export class RingBuffer<T> {
  private buf: T[];
  private writeIdx = 0;
  private count    = 0;

  constructor(readonly capacity: number) {
    this.buf = new Array<T>(capacity);
  }

  push(item: T): void {
    this.buf[this.writeIdx] = item;
    this.writeIdx = (this.writeIdx + 1) % this.capacity;
    if (this.count < this.capacity) this.count++;
  }

  /** Returns items in insertion order (oldest first). */
  toArray(): T[] {
    if (this.count < this.capacity) {
      return this.buf.slice(0, this.count);
    }
    // Buffer is full: writeIdx points to the oldest entry.
    return [
      ...this.buf.slice(this.writeIdx),
      ...this.buf.slice(0, this.writeIdx),
    ];
  }

  get length(): number {
    return this.count;
  }

  clear(): void {
    this.writeIdx = 0;
    this.count    = 0;
  }
}
