import { DataStream } from '../common/data-stream.js';

export const TagType = {
  ID: 0xf,
  Length4: 0xc,
  Byte8: 0x8,
  Byte4: 0x4,
  Byte1: 0x1,
} as const;

export type TagTypeValue = (typeof TagType)[keyof typeof TagType];

export interface CrdtId {
  part1: number; // uint8
  part2: number; // varuint
}

export interface LwwValue<T> {
  timestamp: CrdtId;
  value: T;
}

export interface MainBlockInfo {
  offset: number;
  size: number;
  blockType: number;
  minVersion: number;
  currentVersion: number;
  extraData: Uint8Array;
}

export interface SubBlockInfo {
  offset: number;
  size: number;
  extraData: Uint8Array;
}

/** Reads a raw CrdtId (uint8 + varuint) from the stream without consuming a tag. */
export function readCrdtId(stream: DataStream): CrdtId {
  const part1 = stream.readUint8();
  const part2 = stream.readVaruint();
  return { part1, part2 };
}

/**
 * Reads and validates the 44-byte v6 file header.
 * Throws if the header magic does not match.
 */
export function readHeader(stream: DataStream): void {
  const magic = stream.readBytes(43);
  const expected = 'reMarkable .lines file, version=6          ';
  const decoder = new TextDecoder('ascii');
  const actual = decoder.decode(magic);
  if (actual !== expected) {
    throw new Error(`Invalid v6 header: ${JSON.stringify(actual)}`);
  }
}

export class TaggedBlockReader {
  private readonly stream: DataStream;

  constructor(stream: DataStream) {
    this.stream = stream;
  }

  // -------------------------------------------------------------------------
  // Tag reading
  // -------------------------------------------------------------------------

  /**
   * Reads the next varuint tag and verifies that it has the expected index and
   * type.  On failure the stream position is rewound to before the tag bytes
   * and an error is thrown.
   */
  readTag(expectedIndex: number, expectedType: number): void {
    const before = this.stream.tell();
    const raw = this.stream.readVaruint();
    const index = raw >> 4;
    const type = raw & 0xf;

    if (index !== expectedIndex || type !== expectedType) {
      this.stream.seek(before);
      throw new Error(
        `Tag mismatch: expected index=${expectedIndex} type=${expectedType}, ` +
          `got index=${index} type=${type}`,
      );
    }
  }

  /**
   * Peeks at the next tag without advancing the stream.
   * Returns true if it matches, false otherwise.
   */
  checkTag(expectedIndex: number, expectedType: number): boolean {
    const before = this.stream.tell();
    try {
      this.readTag(expectedIndex, expectedType);
      return true;
    } catch {
      return false;
    } finally {
      this.stream.seek(before);
    }
  }

  // -------------------------------------------------------------------------
  // Value readers
  // -------------------------------------------------------------------------

  readId(index: number): CrdtId {
    this.readTag(index, TagType.ID);
    return readCrdtId(this.stream);
  }

  readBool(index: number): boolean {
    this.readTag(index, TagType.Byte1);
    return this.stream.readBool();
  }

  readByte(index: number): number {
    this.readTag(index, TagType.Byte1);
    return this.stream.readUint8();
  }

  readInt(index: number): number {
    this.readTag(index, TagType.Byte4);
    return this.stream.readUint32();
  }

  readFloat(index: number): number {
    this.readTag(index, TagType.Byte4);
    return this.stream.readFloat32();
  }

  readDouble(index: number): number {
    this.readTag(index, TagType.Byte8);
    return this.stream.readFloat64();
  }

  // -------------------------------------------------------------------------
  // Optional value readers
  // -------------------------------------------------------------------------

  readIntOptional(index: number): number | null {
    if (!this.checkTag(index, TagType.Byte4)) return null;
    return this.readInt(index);
  }

  readByteOptional(index: number): number | null {
    if (!this.checkTag(index, TagType.Byte1)) return null;
    return this.readByte(index);
  }

  readIdOptional(index: number): CrdtId | null {
    if (!this.checkTag(index, TagType.ID)) return null;
    return this.readId(index);
  }

  // -------------------------------------------------------------------------
  // Block / subblock reading
  // -------------------------------------------------------------------------

  /** Returns null at EOF, otherwise reads the 8-byte block header. */
  readBlock(): { info: MainBlockInfo; end: () => void } | null {
    if (this.stream.remaining() === 0) return null;

    const size = this.stream.readUint32();
    /* unknown */ this.stream.readUint8();
    const minVersion = this.stream.readUint8();
    const currentVersion = this.stream.readUint8();
    const blockType = this.stream.readUint8();
    const offset = this.stream.tell();

    const info: MainBlockInfo = {
      offset,
      size,
      blockType,
      minVersion,
      currentVersion,
      extraData: new Uint8Array(0),
    };

    const end = () => {
      const expectedEnd = info.offset + info.size;
      const current = this.stream.tell();
      if (current < expectedEnd) {
        // Consume and store any extra/unread data (newer format fields)
        const extra = this.stream.readBytes(expectedEnd - current);
        info.extraData = extra;
      } else if (current > expectedEnd) {
        // Block overrun — seek to expected end and continue.
        // This can happen with newer format versions that pack data
        // differently than we expect.
        this.stream.seek(expectedEnd);
      }
    };

    return { info, end };
  }

  /** Reads tag(Length4) + uint32 length, returns SubBlockInfo. */
  readSubblock(index: number): SubBlockInfo {
    this.readTag(index, TagType.Length4);
    const size = this.stream.readUint32();
    const offset = this.stream.tell();
    return {
      offset,
      size,
      extraData: new Uint8Array(0),
    };
  }

  /** Checks whether the current position is exactly at the end; consumes extra data if not. */
  endSubblock(info: SubBlockInfo): void {
    const expectedEnd = info.offset + info.size;
    const current = this.stream.tell();
    if (current < expectedEnd) {
      const extra = this.stream.readBytes(expectedEnd - current);
      info.extraData = extra;
    } else if (current > expectedEnd) {
      // Subblock overrun — seek back to expected end
      this.stream.seek(expectedEnd);
    }
  }

  /** Returns true if the next tag is a Length4 tag for the given index. */
  hasSubblock(index: number): boolean {
    return this.checkTag(index, TagType.Length4);
  }

  /** Returns the number of bytes remaining inside the current outer context. */
  bytesRemainingInBlock(): number {
    return this.stream.remaining();
  }

  // -------------------------------------------------------------------------
  // LWW value readers
  // -------------------------------------------------------------------------

  readLwwBool(index: number): LwwValue<boolean> {
    const sub = this.readSubblock(index);
    const timestamp = this.readId(1);
    const value = this.readBool(2);
    this.endSubblock(sub);
    return { timestamp, value };
  }

  readLwwByte(index: number): LwwValue<number> {
    const sub = this.readSubblock(index);
    const timestamp = this.readId(1);
    const value = this.readByte(2);
    this.endSubblock(sub);
    return { timestamp, value };
  }

  readLwwFloat(index: number): LwwValue<number> {
    const sub = this.readSubblock(index);
    const timestamp = this.readId(1);
    const value = this.readFloat(2);
    this.endSubblock(sub);
    return { timestamp, value };
  }

  readLwwId(index: number): LwwValue<CrdtId> {
    const sub = this.readSubblock(index);
    const timestamp = this.readId(1);
    const value = this.readId(2);
    this.endSubblock(sub);
    return { timestamp, value };
  }

  readLwwString(index: number): LwwValue<string> {
    const sub = this.readSubblock(index);
    const timestamp = this.readId(1);
    const value = this.readString(2);
    this.endSubblock(sub);
    return { timestamp, value };
  }

  // -------------------------------------------------------------------------
  // String readers
  // -------------------------------------------------------------------------

  /** Reads a subblock containing varuint length + bool isAscii + string bytes. */
  readString(index: number): string {
    const sub = this.readSubblock(index);
    const length = this.stream.readVaruint();
    /* isAscii */ this.stream.readBool();
    const bytes = this.stream.readBytes(length);
    this.endSubblock(sub);
    return new TextDecoder('utf-8').decode(bytes);
  }

  /**
   * Reads a string subblock; optionally followed by a format int(2).
   * Returns the text and the format value (or null if absent).
   */
  readStringWithFormat(index: number): { text: string; format: number | null } {
    const sub = this.readSubblock(index);
    const length = this.stream.readVaruint();
    /* isAscii */ this.stream.readBool();
    const bytes = this.stream.readBytes(length);
    const text = new TextDecoder('utf-8').decode(bytes);
    const format = this.readIntOptional(2);
    this.endSubblock(sub);
    return { text, format };
  }
}
