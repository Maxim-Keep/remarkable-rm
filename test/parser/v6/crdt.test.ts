import { describe, it, expect } from 'vitest';
import { CrdtSequence } from '../../../src/parser/v6/crdt.js';
import type { CrdtId, CrdtSequenceItem } from '../../../src/parser/v6/crdt.js';

const END_MARKER: CrdtId = { part1: 0, part2: 0 };

function id(p1: number, p2: number): CrdtId {
  return { part1: p1, part2: p2 };
}

function item<T>(itemId: CrdtId, leftId: CrdtId, rightId: CrdtId, value: T): CrdtSequenceItem<T> {
  return { itemId, leftId, rightId, deletedLength: 0, value };
}

describe('CrdtSequence', () => {
  it('empty sequence returns empty values', () => {
    const seq = new CrdtSequence<string>();
    expect(seq.values()).toEqual([]);
    expect(seq.keys()).toEqual([]);
    expect(seq.sequenceItems()).toEqual([]);
  });

  it('single item sequence returns that item value', () => {
    const seq = new CrdtSequence<string>();
    seq.add(item(id(1, 1), END_MARKER, END_MARKER, 'a'));
    expect(seq.values()).toEqual(['a']);
    expect(seq.keys()).toHaveLength(1);
  });

  it('two items given in order are returned in order', () => {
    // a is left of b: a.rightId = b, b.leftId = a
    const a = item(id(1, 1), END_MARKER, id(1, 2), 'a');
    const b = item(id(1, 2), id(1, 1), END_MARKER, 'b');
    const seq = new CrdtSequence<string>([a, b]);
    expect(seq.values()).toEqual(['a', 'b']);
  });

  it('two items given in reverse insertion order are still returned in correct order', () => {
    // Insert b first, then a — but a should come before b
    const a = item(id(1, 1), END_MARKER, id(1, 2), 'a');
    const b = item(id(1, 2), id(1, 1), END_MARKER, 'b');
    const seq = new CrdtSequence<string>([b, a]);
    expect(seq.values()).toEqual(['a', 'b']);
  });

  it('three items are returned in correct order', () => {
    const a = item(id(1, 1), END_MARKER, id(1, 2), 'a');
    const b = item(id(1, 2), id(1, 1), id(1, 3), 'b');
    const c = item(id(1, 3), id(1, 2), END_MARKER, 'c');
    const seq = new CrdtSequence<string>([a, b, c]);
    expect(seq.values()).toEqual(['a', 'b', 'c']);
  });

  it('three items given in reverse order are sorted correctly', () => {
    const a = item(id(1, 1), END_MARKER, id(1, 2), 'a');
    const b = item(id(1, 2), id(1, 1), id(1, 3), 'b');
    const c = item(id(1, 3), id(1, 2), END_MARKER, 'c');
    const seq = new CrdtSequence<string>([c, b, a]);
    expect(seq.values()).toEqual(['a', 'b', 'c']);
  });

  it('add() appends items one at a time', () => {
    const seq = new CrdtSequence<number>();
    seq.add(item(id(1, 1), END_MARKER, id(1, 2), 1));
    seq.add(item(id(1, 2), id(1, 1), END_MARKER, 2));
    expect(seq.values()).toEqual([1, 2]);
  });

  it('add() throws on duplicate itemId', () => {
    const seq = new CrdtSequence<string>();
    seq.add(item(id(1, 1), END_MARKER, END_MARKER, 'a'));
    expect(() => seq.add(item(id(1, 1), END_MARKER, END_MARKER, 'b'))).toThrow();
  });

  it('keys() returns CrdtIds in topological order', () => {
    const a = item(id(2, 5), END_MARKER, id(3, 7), 'first');
    const b = item(id(3, 7), id(2, 5), END_MARKER, 'second');
    const seq = new CrdtSequence<string>([a, b]);
    const keys = seq.keys();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toEqual({ part1: 2, part2: 5 });
    expect(keys[1]).toEqual({ part1: 3, part2: 7 });
  });

  it('get() retrieves value by CrdtId', () => {
    const seq = new CrdtSequence<string>();
    seq.add(item(id(1, 1), END_MARKER, END_MARKER, 'hello'));
    expect(seq.get(id(1, 1))).toBe('hello');
  });

  it('get() throws when ID is not found', () => {
    const seq = new CrdtSequence<string>();
    expect(() => seq.get(id(99, 99))).toThrow();
  });

  it('sequenceItems() returns raw unsorted items', () => {
    const a = item(id(1, 1), END_MARKER, id(1, 2), 'a');
    const b = item(id(1, 2), id(1, 1), END_MARKER, 'b');
    const seq = new CrdtSequence<string>([b, a]);
    // Raw order — insertion order, not topological
    const raw = seq.sequenceItems();
    expect(raw).toHaveLength(2);
    // Values should be present (order is insertion order)
    const values = raw.map((i) => i.value);
    expect(values).toContain('a');
    expect(values).toContain('b');
  });

  it('constructor accepts initial items array', () => {
    const items = [item(id(1, 1), END_MARKER, END_MARKER, 42)];
    const seq = new CrdtSequence<number>(items);
    expect(seq.values()).toEqual([42]);
  });
});
