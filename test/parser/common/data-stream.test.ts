import { describe, it, expect } from 'vitest';
import { DataStream } from '../../../src/parser/common/data-stream.js';

describe('DataStream', () => {
  describe('constructor and tell()', () => {
    it('starts at position 0', () => {
      const stream = new DataStream(new Uint8Array([1, 2, 3]));
      expect(stream.tell()).toBe(0);
    });
  });

  describe('remaining()', () => {
    it('returns full length initially', () => {
      const stream = new DataStream(new Uint8Array([1, 2, 3, 4]));
      expect(stream.remaining()).toBe(4);
    });

    it('decreases after reads', () => {
      const stream = new DataStream(new Uint8Array([1, 2, 3, 4]));
      stream.readUint8();
      expect(stream.remaining()).toBe(3);
    });

    it('returns 0 when exhausted', () => {
      const stream = new DataStream(new Uint8Array([0xff]));
      stream.readUint8();
      expect(stream.remaining()).toBe(0);
    });
  });

  describe('seek() and tell()', () => {
    it('repositions the cursor', () => {
      const stream = new DataStream(new Uint8Array([10, 20, 30, 40]));
      stream.seek(2);
      expect(stream.tell()).toBe(2);
    });

    it('reads from the seeked position', () => {
      const stream = new DataStream(new Uint8Array([10, 20, 30, 40]));
      stream.seek(2);
      expect(stream.readUint8()).toBe(30);
    });

    it('seek to 0 resets to start', () => {
      const stream = new DataStream(new Uint8Array([10, 20, 30]));
      stream.readUint8();
      stream.readUint8();
      stream.seek(0);
      expect(stream.tell()).toBe(0);
      expect(stream.readUint8()).toBe(10);
    });

    it('throws RangeError when seeking past end', () => {
      const stream = new DataStream(new Uint8Array([1, 2, 3]));
      expect(() => stream.seek(4)).toThrow(RangeError);
    });

    it('allows seeking to exactly the end', () => {
      const stream = new DataStream(new Uint8Array([1, 2, 3]));
      expect(() => stream.seek(3)).not.toThrow();
      expect(stream.remaining()).toBe(0);
    });
  });

  describe('readBytes()', () => {
    it('reads n bytes and advances position', () => {
      const stream = new DataStream(new Uint8Array([0x01, 0x02, 0x03, 0x04]));
      const bytes = stream.readBytes(2);
      expect(bytes).toEqual(new Uint8Array([0x01, 0x02]));
      expect(stream.tell()).toBe(2);
    });

    it('reads remaining bytes exactly', () => {
      const stream = new DataStream(new Uint8Array([0xaa, 0xbb]));
      const bytes = stream.readBytes(2);
      expect(bytes).toEqual(new Uint8Array([0xaa, 0xbb]));
    });

    it('throws RangeError when reading past end', () => {
      const stream = new DataStream(new Uint8Array([0x01, 0x02]));
      expect(() => stream.readBytes(3)).toThrow(RangeError);
    });

    it('throws RangeError when buffer is exhausted', () => {
      const stream = new DataStream(new Uint8Array([0x01]));
      stream.readUint8();
      expect(() => stream.readBytes(1)).toThrow(RangeError);
    });
  });

  describe('readUint8()', () => {
    it('reads a single byte', () => {
      const stream = new DataStream(new Uint8Array([0xab]));
      expect(stream.readUint8()).toBe(0xab);
    });

    it('advances position by 1', () => {
      const stream = new DataStream(new Uint8Array([0x01, 0x02]));
      stream.readUint8();
      expect(stream.tell()).toBe(1);
    });

    it('reads sequential bytes correctly', () => {
      const stream = new DataStream(new Uint8Array([0x10, 0x20, 0x30]));
      expect(stream.readUint8()).toBe(0x10);
      expect(stream.readUint8()).toBe(0x20);
      expect(stream.readUint8()).toBe(0x30);
    });

    it('throws RangeError at end of buffer', () => {
      const stream = new DataStream(new Uint8Array([0xff]));
      stream.readUint8();
      expect(() => stream.readUint8()).toThrow(RangeError);
    });

    it('throws RangeError on empty buffer', () => {
      const stream = new DataStream(new Uint8Array([]));
      expect(() => stream.readUint8()).toThrow(RangeError);
    });
  });

  describe('readUint16() — little-endian', () => {
    it('reads a little-endian uint16', () => {
      // 0x0102 in little-endian is [0x02, 0x01]
      const stream = new DataStream(new Uint8Array([0x02, 0x01]));
      expect(stream.readUint16()).toBe(0x0102);
    });

    it('reads 0x0000 correctly', () => {
      const stream = new DataStream(new Uint8Array([0x00, 0x00]));
      expect(stream.readUint16()).toBe(0);
    });

    it('reads 0xffff correctly', () => {
      const stream = new DataStream(new Uint8Array([0xff, 0xff]));
      expect(stream.readUint16()).toBe(0xffff);
    });

    it('advances position by 2', () => {
      const stream = new DataStream(new Uint8Array([0x01, 0x02, 0x03]));
      stream.readUint16();
      expect(stream.tell()).toBe(2);
    });

    it('throws RangeError when fewer than 2 bytes remain', () => {
      const stream = new DataStream(new Uint8Array([0x01]));
      expect(() => stream.readUint16()).toThrow(RangeError);
    });
  });

  describe('readUint32() — little-endian', () => {
    it('reads a little-endian uint32', () => {
      // 0x01020304 in little-endian is [0x04, 0x03, 0x02, 0x01]
      const stream = new DataStream(new Uint8Array([0x04, 0x03, 0x02, 0x01]));
      expect(stream.readUint32()).toBe(0x01020304);
    });

    it('reads 0x00000000 correctly', () => {
      const stream = new DataStream(new Uint8Array([0x00, 0x00, 0x00, 0x00]));
      expect(stream.readUint32()).toBe(0);
    });

    it('reads 0xffffffff correctly', () => {
      const stream = new DataStream(new Uint8Array([0xff, 0xff, 0xff, 0xff]));
      expect(stream.readUint32()).toBe(0xffffffff);
    });

    it('advances position by 4', () => {
      const stream = new DataStream(new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05]));
      stream.readUint32();
      expect(stream.tell()).toBe(4);
    });

    it('throws RangeError when fewer than 4 bytes remain', () => {
      const stream = new DataStream(new Uint8Array([0x01, 0x02, 0x03]));
      expect(() => stream.readUint32()).toThrow(RangeError);
    });
  });

  describe('readFloat32() — little-endian IEEE 754', () => {
    it('reads 1.0f correctly', () => {
      // IEEE 754 single 1.0 = 0x3F800000, little-endian: [0x00, 0x00, 0x80, 0x3F]
      const stream = new DataStream(new Uint8Array([0x00, 0x00, 0x80, 0x3f]));
      expect(stream.readFloat32()).toBeCloseTo(1.0, 6);
    });

    it('reads 0.0f correctly', () => {
      const stream = new DataStream(new Uint8Array([0x00, 0x00, 0x00, 0x00]));
      expect(stream.readFloat32()).toBe(0.0);
    });

    it('reads -1.0f correctly', () => {
      // IEEE 754 single -1.0 = 0xBF800000, little-endian: [0x00, 0x00, 0x80, 0xBF]
      const stream = new DataStream(new Uint8Array([0x00, 0x00, 0x80, 0xbf]));
      expect(stream.readFloat32()).toBeCloseTo(-1.0, 6);
    });

    it('reads 3.14f correctly', () => {
      // IEEE 754 single 3.14 ≈ 0x4048F5C3, little-endian: [0xC3, 0xF5, 0x48, 0x40]
      const stream = new DataStream(new Uint8Array([0xc3, 0xf5, 0x48, 0x40]));
      expect(stream.readFloat32()).toBeCloseTo(3.14, 2);
    });

    it('advances position by 4', () => {
      const stream = new DataStream(new Uint8Array([0x00, 0x00, 0x80, 0x3f, 0x00]));
      stream.readFloat32();
      expect(stream.tell()).toBe(4);
    });

    it('throws RangeError when fewer than 4 bytes remain', () => {
      const stream = new DataStream(new Uint8Array([0x01, 0x02]));
      expect(() => stream.readFloat32()).toThrow(RangeError);
    });
  });

  describe('readFloat64() — little-endian IEEE 754', () => {
    it('reads 1.0 correctly', () => {
      // IEEE 754 double 1.0 = 0x3FF0000000000000, little-endian
      const stream = new DataStream(
        new Uint8Array([0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xf0, 0x3f]),
      );
      expect(stream.readFloat64()).toBe(1.0);
    });

    it('reads 0.0 correctly', () => {
      const stream = new DataStream(new Uint8Array(8));
      expect(stream.readFloat64()).toBe(0.0);
    });

    it('reads Math.PI correctly', () => {
      // Encode Math.PI as little-endian float64
      const buf = new ArrayBuffer(8);
      new DataView(buf).setFloat64(0, Math.PI, true);
      const stream = new DataStream(new Uint8Array(buf));
      expect(stream.readFloat64()).toBeCloseTo(Math.PI, 10);
    });

    it('advances position by 8', () => {
      const buf = new ArrayBuffer(9);
      const stream = new DataStream(new Uint8Array(buf));
      stream.readFloat64();
      expect(stream.tell()).toBe(8);
    });

    it('throws RangeError when fewer than 8 bytes remain', () => {
      const stream = new DataStream(new Uint8Array([0x01, 0x02, 0x03, 0x04]));
      expect(() => stream.readFloat64()).toThrow(RangeError);
    });
  });

  describe('readBool()', () => {
    it('returns true for non-zero byte', () => {
      const stream = new DataStream(new Uint8Array([0x01]));
      expect(stream.readBool()).toBe(true);
    });

    it('returns false for zero byte', () => {
      const stream = new DataStream(new Uint8Array([0x00]));
      expect(stream.readBool()).toBe(false);
    });

    it('returns true for any non-zero value', () => {
      const stream = new DataStream(new Uint8Array([0xff]));
      expect(stream.readBool()).toBe(true);
    });

    it('advances position by 1', () => {
      const stream = new DataStream(new Uint8Array([0x01, 0x00]));
      stream.readBool();
      expect(stream.tell()).toBe(1);
    });

    it('throws RangeError at end of buffer', () => {
      const stream = new DataStream(new Uint8Array([]));
      expect(() => stream.readBool()).toThrow(RangeError);
    });
  });

  describe('readVaruint() — LEB128', () => {
    it('reads 0', () => {
      const stream = new DataStream(new Uint8Array([0x00]));
      expect(stream.readVaruint()).toBe(0);
    });

    it('reads 5', () => {
      const stream = new DataStream(new Uint8Array([0x05]));
      expect(stream.readVaruint()).toBe(5);
    });

    it('reads 127 (max single-byte)', () => {
      const stream = new DataStream(new Uint8Array([0x7f]));
      expect(stream.readVaruint()).toBe(127);
    });

    it('reads 128 (first two-byte value)', () => {
      // LEB128: 128 = 0x80 0x01
      const stream = new DataStream(new Uint8Array([0x80, 0x01]));
      expect(stream.readVaruint()).toBe(128);
    });

    it('reads 150', () => {
      // LEB128: 150 = 0x96 0x01
      const stream = new DataStream(new Uint8Array([0x96, 0x01]));
      expect(stream.readVaruint()).toBe(150);
    });

    it('reads 16384 (three-byte value)', () => {
      // LEB128: 16384 = 0x80 0x80 0x01
      const stream = new DataStream(new Uint8Array([0x80, 0x80, 0x01]));
      expect(stream.readVaruint()).toBe(16384);
    });

    it('reads 48-bit value 0xFFFFFFFFFFFE (reMarkable top-of-page anchor)', () => {
      // 281474976710654 = 0xFFFFFFFFFFFE
      // LEB128: 7-bit groups from LSB: 0x7e, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x3f
      // With continuation bits: 0xfe, 0xff, 0xff, 0xff, 0xff, 0xff, 0x3f
      const stream = new DataStream(new Uint8Array([0xfe, 0xff, 0xff, 0xff, 0xff, 0xff, 0x3f]));
      expect(stream.readVaruint()).toBe(281474976710654);
    });

    it('reads 48-bit value 0xFFFFFFFFFFFF (reMarkable bottom-of-page anchor)', () => {
      // 281474976710655 = 0xFFFFFFFFFFFF
      // LEB128: 7-bit groups from LSB: 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x3f
      // With continuation bits: 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x3f
      const stream = new DataStream(new Uint8Array([0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x3f]));
      expect(stream.readVaruint()).toBe(281474976710655);
    });

    it('advances position by the number of bytes consumed', () => {
      // 128 takes 2 bytes
      const stream = new DataStream(new Uint8Array([0x80, 0x01, 0xff]));
      stream.readVaruint();
      expect(stream.tell()).toBe(2);
    });

    it('advances position by 1 for a single-byte varuint', () => {
      const stream = new DataStream(new Uint8Array([0x05, 0xff]));
      stream.readVaruint();
      expect(stream.tell()).toBe(1);
    });

    it('throws RangeError when buffer ends mid-varuint', () => {
      // 0x80 has continuation bit set but no following byte
      const stream = new DataStream(new Uint8Array([0x80]));
      expect(() => stream.readVaruint()).toThrow(RangeError);
    });

    it('throws RangeError on empty buffer', () => {
      const stream = new DataStream(new Uint8Array([]));
      expect(() => stream.readVaruint()).toThrow(RangeError);
    });
  });
});
