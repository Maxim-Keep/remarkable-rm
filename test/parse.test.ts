import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from '../src/index.js';

function readFixture(path: string): Uint8Array {
  return readFileSync(`test/fixtures/${path}`);
}

describe('parse', () => {
  it('parses v5 simple fixture', () => {
    const doc = parse(readFixture('v5/simple.rm'));
    expect(doc.version).toBe(5);
    expect(doc.pages).toHaveLength(1);
    expect(doc.pages[0]!.layers[0]!.items[0]!.type).toBe('stroke');
  });

  it('parses v5 multi-layer fixture', () => {
    const doc = parse(readFixture('v5/multi-layer.rm'));
    expect(doc.version).toBe(5);
    expect(doc.pages[0]!.layers).toHaveLength(2);
  });

  it('throws for invalid data', () => {
    expect(() => parse(new Uint8Array([1, 2, 3]))).toThrow();
  });

  it('throws for empty data', () => {
    expect(() => parse(new Uint8Array([]))).toThrow();
  });
});
