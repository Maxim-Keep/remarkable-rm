/**
 * DataStream wraps a Uint8Array and provides sequential binary reading
 * methods using little-endian byte order (matching reMarkable .rm file format).
 */
export class DataStream {
  private readonly view: DataView;
  private position: number = 0;

  constructor(data: Uint8Array) {
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }

  /** Returns the current read position. */
  tell(): number {
    return this.position;
  }

  /** Repositions the cursor to the given offset. Throws RangeError if out of bounds. */
  seek(position: number): void {
    if (position < 0 || position > this.view.byteLength) {
      throw new RangeError(
        `seek position ${position} is out of bounds (buffer length: ${this.view.byteLength})`,
      );
    }
    this.position = position;
  }

  /** Returns the number of bytes remaining from the current position. */
  remaining(): number {
    return this.view.byteLength - this.position;
  }

  /** Reads exactly n bytes and advances the position. Throws RangeError if insufficient data. */
  readBytes(n: number): Uint8Array {
    this.assertRemaining(n);
    const result = new Uint8Array(this.view.buffer, this.view.byteOffset + this.position, n);
    this.position += n;
    // Return a copy so the caller cannot mutate internal state
    return result.slice();
  }

  /** Reads one unsigned byte. Throws RangeError if at end of buffer. */
  readUint8(): number {
    this.assertRemaining(1);
    const value = this.view.getUint8(this.position);
    this.position += 1;
    return value;
  }

  /** Reads a little-endian unsigned 16-bit integer. Throws RangeError if insufficient data. */
  readUint16(): number {
    this.assertRemaining(2);
    const value = this.view.getUint16(this.position, true);
    this.position += 2;
    return value;
  }

  /** Reads a little-endian unsigned 32-bit integer. Throws RangeError if insufficient data. */
  readUint32(): number {
    this.assertRemaining(4);
    const value = this.view.getUint32(this.position, true);
    this.position += 4;
    return value;
  }

  /** Reads a little-endian IEEE 754 single-precision float. Throws RangeError if insufficient data. */
  readFloat32(): number {
    this.assertRemaining(4);
    const value = this.view.getFloat32(this.position, true);
    this.position += 4;
    return value;
  }

  /** Reads a little-endian IEEE 754 double-precision float. Throws RangeError if insufficient data. */
  readFloat64(): number {
    this.assertRemaining(8);
    const value = this.view.getFloat64(this.position, true);
    this.position += 8;
    return value;
  }

  /** Reads one byte and interprets it as a boolean (non-zero = true). */
  readBool(): boolean {
    return this.readUint8() !== 0;
  }

  /**
   * Reads a LEB128 variable-length unsigned integer.
   * Throws RangeError if the buffer ends before the integer is complete.
   */
  readVaruint(): number {
    let result = 0;
    let shift = 0;

    for (;;) {
      this.assertRemaining(1);
      const byte = this.view.getUint8(this.position);
      this.position += 1;

      // Use multiplication instead of bitwise shift to support values > 32 bits.
      // JS bitwise operators truncate to 32-bit integers, but Number can safely
      // represent integers up to 2^53.
      result += (byte & 0x7f) * 2 ** shift;
      shift += 7;

      if ((byte & 0x80) === 0) {
        break;
      }
    }

    return result;
  }

  private assertRemaining(needed: number): void {
    if (this.remaining() < needed) {
      throw new RangeError(
        `attempted to read ${needed} byte(s) but only ${this.remaining()} remain(s) at position ${this.position}`,
      );
    }
  }
}
