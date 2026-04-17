import { describe, it, expect } from 'vitest';
import { detectVersion } from '../../src/parser/detect';

const encoder = new TextEncoder();

function makeHeader(version: string): Uint8Array {
  const header = `reMarkable .lines file, version=${version}          `;
  // Ensure exactly 43 bytes
  const bytes = encoder.encode(header.slice(0, 43).padEnd(43, ' '));
  return bytes;
}

describe('detectVersion', () => {
  it('detects v6 header and returns 6', () => {
    const data = makeHeader('6');
    expect(detectVersion(data)).toBe(6);
  });

  it('detects v5 header and returns 5', () => {
    const data = makeHeader('5');
    expect(detectVersion(data)).toBe(5);
  });

  it('throws "Unsupported" for version=3', () => {
    const data = makeHeader('3');
    expect(() => detectVersion(data)).toThrow(/Unsupported/i);
  });

  it('throws for truncated input (10 bytes)', () => {
    const data = new Uint8Array(10);
    expect(() => detectVersion(data)).toThrow();
  });

  it('throws for non-remarkable file content', () => {
    const data = encoder.encode('This is not a reMarkable file at all!!!!!!!');
    expect(() => detectVersion(data)).toThrow();
  });
});
