import { describe, it, expect } from 'vitest';
import { DataStream } from '../../../src/parser/common/data-stream.js';
import { TaggedBlockReader, TagType, readCrdtId } from '../../../src/parser/v6/block-reader.js';

// Helper: encode a tag as a varuint byte sequence
function encodeTag(index: number, tagType: number): number[] {
  const value = (index << 4) | tagType;
  const bytes: number[] = [];
  let v = value;
  while (true) {
    const byte = v & 0x7f;
    v >>>= 7;
    if (v) bytes.push(byte | 0x80);
    else {
      bytes.push(byte);
      break;
    }
  }
  return bytes;
}

// Helper: encode a varuint
function encodeVarint(value: number): number[] {
  const bytes: number[] = [];
  let v = value;
  while (true) {
    const byte = v & 0x7f;
    v >>>= 7;
    if (v) bytes.push(byte | 0x80);
    else {
      bytes.push(byte);
      break;
    }
  }
  return bytes;
}

// Helper: encode a little-endian uint32
function encodeUint32LE(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >> 24) & 0xff];
}

// Helper: encode a little-endian float32
function encodeFloat32LE(value: number): number[] {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setFloat32(0, value, true);
  return Array.from(new Uint8Array(buf));
}

// Helper: encode a little-endian float64
function encodeFloat64LE(value: number): number[] {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setFloat64(0, value, true);
  return Array.from(new Uint8Array(buf));
}

function makeStream(bytes: number[]): DataStream {
  return new DataStream(new Uint8Array(bytes));
}

describe('TaggedBlockReader', () => {
  describe('TagType constants', () => {
    it('has the correct values', () => {
      expect(TagType.ID).toBe(0xf);
      expect(TagType.Length4).toBe(0xc);
      expect(TagType.Byte8).toBe(0x8);
      expect(TagType.Byte4).toBe(0x4);
      expect(TagType.Byte1).toBe(0x1);
    });
  });

  describe('readTag()', () => {
    it('succeeds when index and type match', () => {
      const tag = encodeTag(3, TagType.Byte4);
      const stream = makeStream(tag);
      const reader = new TaggedBlockReader(stream);
      expect(() => reader.readTag(3, TagType.Byte4)).not.toThrow();
    });

    it('throws when index does not match', () => {
      const tag = encodeTag(3, TagType.Byte4);
      const stream = makeStream(tag);
      const reader = new TaggedBlockReader(stream);
      expect(() => reader.readTag(5, TagType.Byte4)).toThrow();
    });

    it('throws when type does not match', () => {
      const tag = encodeTag(3, TagType.Byte4);
      const stream = makeStream(tag);
      const reader = new TaggedBlockReader(stream);
      expect(() => reader.readTag(3, TagType.Byte1)).toThrow();
    });

    it('rewinds position on failure', () => {
      const tag = encodeTag(3, TagType.Byte4);
      const stream = makeStream(tag);
      const positionBefore = stream.tell();
      const reader = new TaggedBlockReader(stream);
      try {
        reader.readTag(5, TagType.Byte4);
      } catch {
        // expected
      }
      expect(stream.tell()).toBe(positionBefore);
    });
  });

  describe('checkTag()', () => {
    it('returns true when the next tag matches', () => {
      const tag = encodeTag(2, TagType.Byte1);
      const stream = makeStream(tag);
      const reader = new TaggedBlockReader(stream);
      expect(reader.checkTag(2, TagType.Byte1)).toBe(true);
    });

    it('returns false when the next tag does not match', () => {
      const tag = encodeTag(2, TagType.Byte1);
      const stream = makeStream(tag);
      const reader = new TaggedBlockReader(stream);
      expect(reader.checkTag(9, TagType.Byte4)).toBe(false);
    });

    it('does not advance position on match', () => {
      const tag = encodeTag(2, TagType.Byte1);
      const stream = makeStream(tag);
      const posBefore = stream.tell();
      const reader = new TaggedBlockReader(stream);
      reader.checkTag(2, TagType.Byte1);
      expect(stream.tell()).toBe(posBefore);
    });

    it('does not advance position on mismatch', () => {
      const tag = encodeTag(2, TagType.Byte1);
      const stream = makeStream(tag);
      const posBefore = stream.tell();
      const reader = new TaggedBlockReader(stream);
      reader.checkTag(9, TagType.Byte4);
      expect(stream.tell()).toBe(posBefore);
    });
  });

  describe('readBool()', () => {
    it('reads true', () => {
      const bytes = [...encodeTag(1, TagType.Byte1), 0x01];
      const reader = new TaggedBlockReader(makeStream(bytes));
      expect(reader.readBool(1)).toBe(true);
    });

    it('reads false', () => {
      const bytes = [...encodeTag(1, TagType.Byte1), 0x00];
      const reader = new TaggedBlockReader(makeStream(bytes));
      expect(reader.readBool(1)).toBe(false);
    });
  });

  describe('readByte()', () => {
    it('reads a uint8 value', () => {
      const bytes = [...encodeTag(2, TagType.Byte1), 0xab];
      const reader = new TaggedBlockReader(makeStream(bytes));
      expect(reader.readByte(2)).toBe(0xab);
    });
  });

  describe('readInt()', () => {
    it('reads a uint32 value', () => {
      const value = 0xdeadbeef;
      const bytes = [...encodeTag(1, TagType.Byte4), ...encodeUint32LE(value)];
      const reader = new TaggedBlockReader(makeStream(bytes));
      expect(reader.readInt(1)).toBe(value >>> 0);
    });

    it('reads zero', () => {
      const bytes = [...encodeTag(5, TagType.Byte4), ...encodeUint32LE(0)];
      const reader = new TaggedBlockReader(makeStream(bytes));
      expect(reader.readInt(5)).toBe(0);
    });
  });

  describe('readFloat()', () => {
    it('reads a float32 value', () => {
      const value = 3.14;
      const bytes = [...encodeTag(1, TagType.Byte4), ...encodeFloat32LE(value)];
      const reader = new TaggedBlockReader(makeStream(bytes));
      expect(reader.readFloat(1)).toBeCloseTo(value, 5);
    });
  });

  describe('readDouble()', () => {
    it('reads a float64 value', () => {
      const value = 2.718281828459045;
      const bytes = [...encodeTag(1, TagType.Byte8), ...encodeFloat64LE(value)];
      const reader = new TaggedBlockReader(makeStream(bytes));
      expect(reader.readDouble(1)).toBeCloseTo(value, 12);
    });
  });

  describe('readId()', () => {
    it('reads a CrdtId with part1=1 and part2=5', () => {
      const part1 = 1;
      const part2 = 5;
      const bytes = [...encodeTag(3, TagType.ID), part1, ...encodeVarint(part2)];
      const reader = new TaggedBlockReader(makeStream(bytes));
      const id = reader.readId(3);
      expect(id.part1).toBe(part1);
      expect(id.part2).toBe(part2);
    });

    it('reads a CrdtId with part1=0 and part2=0', () => {
      const bytes = [...encodeTag(1, TagType.ID), 0x00, ...encodeVarint(0)];
      const reader = new TaggedBlockReader(makeStream(bytes));
      const id = reader.readId(1);
      expect(id.part1).toBe(0);
      expect(id.part2).toBe(0);
    });
  });

  describe('readIntOptional()', () => {
    it('returns the value when tag is present', () => {
      const value = 42;
      const bytes = [...encodeTag(3, TagType.Byte4), ...encodeUint32LE(value)];
      const reader = new TaggedBlockReader(makeStream(bytes));
      expect(reader.readIntOptional(3)).toBe(value);
    });

    it('returns null when tag is absent', () => {
      // A different tag is present
      const bytes = [...encodeTag(99, TagType.Byte4), ...encodeUint32LE(0)];
      const reader = new TaggedBlockReader(makeStream(bytes));
      expect(reader.readIntOptional(3)).toBeNull();
    });
  });

  describe('readIdOptional()', () => {
    it('returns the value when tag is present', () => {
      const bytes = [...encodeTag(2, TagType.ID), 0x07, ...encodeVarint(12)];
      const reader = new TaggedBlockReader(makeStream(bytes));
      const id = reader.readIdOptional(2);
      expect(id).not.toBeNull();
      expect(id!.part1).toBe(7);
      expect(id!.part2).toBe(12);
    });

    it('returns null when tag is absent', () => {
      const bytes = [...encodeTag(9, TagType.ID), 0x01, ...encodeVarint(1)];
      const reader = new TaggedBlockReader(makeStream(bytes));
      expect(reader.readIdOptional(2)).toBeNull();
    });
  });

  describe('readSubblock() and endSubblock()', () => {
    it('reads a subblock and reports correct offset and size', () => {
      // Content is a single byte: 0xAA
      const content = [0xaa];
      const length = content.length;
      const bytes = [...encodeTag(1, TagType.Length4), ...encodeUint32LE(length), ...content];
      const stream = makeStream(bytes);
      const reader = new TaggedBlockReader(stream);
      const info = reader.readSubblock(1);
      expect(info.size).toBe(length);
      expect(info.offset).toBe(stream.tell());
    });

    it('endSubblock does not throw when at exact end', () => {
      const content = [0x01, 0x02, 0x03];
      const bytes = [
        ...encodeTag(1, TagType.Length4),
        ...encodeUint32LE(content.length),
        ...content,
      ];
      const stream = makeStream(bytes);
      const reader = new TaggedBlockReader(stream);
      const info = reader.readSubblock(1);
      // Consume the content
      stream.readBytes(content.length);
      expect(() => reader.endSubblock(info)).not.toThrow();
    });
  });

  describe('hasSubblock()', () => {
    it('returns true when the next tag matches', () => {
      const bytes = [...encodeTag(2, TagType.Length4), ...encodeUint32LE(0)];
      const reader = new TaggedBlockReader(makeStream(bytes));
      expect(reader.hasSubblock(2)).toBe(true);
    });

    it('returns false when the next tag does not match', () => {
      const bytes = [...encodeTag(9, TagType.Length4), ...encodeUint32LE(0)];
      const reader = new TaggedBlockReader(makeStream(bytes));
      expect(reader.hasSubblock(2)).toBe(false);
    });
  });

  describe('readBlock()', () => {
    it('returns null at EOF', () => {
      const stream = makeStream([]);
      const reader = new TaggedBlockReader(stream);
      expect(reader.readBlock()).toBeNull();
    });

    it('reads a block header correctly', () => {
      // Block header: uint32 length, uint8 unknown, uint8 minVersion, uint8 currentVersion, uint8 blockType
      const blockContent: number[] = [0x01, 0x02]; // 2 bytes of content
      const length = blockContent.length;
      const bytes = [
        ...encodeUint32LE(length), // uint32 length
        0x00, // unknown
        0x01, // minVersion
        0x02, // currentVersion
        0x05, // blockType
        ...blockContent,
      ];
      const stream = makeStream(bytes);
      const reader = new TaggedBlockReader(stream);
      const result = reader.readBlock();
      expect(result).not.toBeNull();
      expect(result!.info.size).toBe(length);
      expect(result!.info.minVersion).toBe(1);
      expect(result!.info.currentVersion).toBe(2);
      expect(result!.info.blockType).toBe(5);
    });
  });

  describe('readCrdtId() (standalone export)', () => {
    it('reads part1 (uint8) and part2 (varuint)', () => {
      const bytes = [0x03, ...encodeVarint(42)];
      const stream = makeStream(bytes);
      const id = readCrdtId(stream);
      expect(id.part1).toBe(3);
      expect(id.part2).toBe(42);
    });
  });

  describe('readLwwBool()', () => {
    it('reads an LWW bool subblock', () => {
      // subblock tag + length + content (id(1) + bool(2))
      const idBytes = [...encodeTag(1, TagType.ID), 0x00, ...encodeVarint(0)];
      const boolBytes = [...encodeTag(2, TagType.Byte1), 0x01];
      const content = [...idBytes, ...boolBytes];
      const bytes = [
        ...encodeTag(5, TagType.Length4),
        ...encodeUint32LE(content.length),
        ...content,
      ];
      const reader = new TaggedBlockReader(makeStream(bytes));
      const result = reader.readLwwBool(5);
      expect(result.value).toBe(true);
      expect(result.timestamp.part1).toBe(0);
      expect(result.timestamp.part2).toBe(0);
    });
  });

  describe('readLwwFloat()', () => {
    it('reads an LWW float subblock', () => {
      const floatValue = 1.5;
      const idBytes = [...encodeTag(1, TagType.ID), 0x01, ...encodeVarint(2)];
      const floatBytes = [...encodeTag(2, TagType.Byte4), ...encodeFloat32LE(floatValue)];
      const content = [...idBytes, ...floatBytes];
      const bytes = [
        ...encodeTag(3, TagType.Length4),
        ...encodeUint32LE(content.length),
        ...content,
      ];
      const reader = new TaggedBlockReader(makeStream(bytes));
      const result = reader.readLwwFloat(3);
      expect(result.value).toBeCloseTo(floatValue, 5);
      expect(result.timestamp.part1).toBe(1);
      expect(result.timestamp.part2).toBe(2);
    });
  });

  describe('readString()', () => {
    it('reads a string subblock', () => {
      const text = 'hello';
      const encoded = new TextEncoder().encode(text);
      const content = [
        ...encodeVarint(encoded.length), // length varuint
        0x01, // isAscii = true
        ...encoded, // the string bytes
      ];
      const bytes = [
        ...encodeTag(1, TagType.Length4),
        ...encodeUint32LE(content.length),
        ...content,
      ];
      const reader = new TaggedBlockReader(makeStream(bytes));
      const result = reader.readString(1);
      expect(result).toBe(text);
    });
  });

  describe('readStringWithFormat()', () => {
    it('reads a string subblock without format', () => {
      const text = 'world';
      const encoded = new TextEncoder().encode(text);
      const content = [
        ...encodeVarint(encoded.length),
        0x01,
        ...encoded,
        // no format tag follows
      ];
      const bytes = [
        ...encodeTag(1, TagType.Length4),
        ...encodeUint32LE(content.length),
        ...content,
      ];
      const reader = new TaggedBlockReader(makeStream(bytes));
      const result = reader.readStringWithFormat(1);
      expect(result.text).toBe(text);
      expect(result.format).toBeNull();
    });

    it('reads a string subblock with format', () => {
      const text = 'fmt';
      const encoded = new TextEncoder().encode(text);
      const formatVal = 7;
      const content = [
        ...encodeVarint(encoded.length),
        0x01,
        ...encoded,
        ...encodeTag(2, TagType.Byte4),
        ...encodeUint32LE(formatVal),
      ];
      const bytes = [
        ...encodeTag(1, TagType.Length4),
        ...encodeUint32LE(content.length),
        ...content,
      ];
      const reader = new TaggedBlockReader(makeStream(bytes));
      const result = reader.readStringWithFormat(1);
      expect(result.text).toBe(text);
      expect(result.format).toBe(formatVal);
    });
  });
});
