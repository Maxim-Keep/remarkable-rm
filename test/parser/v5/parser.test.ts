import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseV5 } from '../../../src/parser/v5/parser';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = join(__dirname, '../../fixtures/v5');

function loadFixture(name: string): Uint8Array {
  const buf = readFileSync(join(FIXTURES_DIR, name));
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

describe('v5 parser', () => {
  describe('simple.rm', () => {
    const doc = parseV5(loadFixture('simple.rm'));

    it('returns version 5', () => {
      expect(doc.version).toBe(5);
    });

    it('has 1 page', () => {
      expect(doc.pages).toHaveLength(1);
    });

    it('has 1 layer', () => {
      expect(doc.pages[0]!.layers).toHaveLength(1);
    });

    it('layer id is "layer-0"', () => {
      expect(doc.pages[0]!.layers[0]!.id).toBe('layer-0');
    });

    it('layer is visible', () => {
      expect(doc.pages[0]!.layers[0]!.visible).toBe(true);
    });

    it('layer has 1 stroke', () => {
      expect(doc.pages[0]!.layers[0]!.items).toHaveLength(1);
    });

    it('stroke is a ballpoint', () => {
      const stroke = doc.pages[0]!.layers[0]!.items[0]!;
      expect(stroke.type).toBe('stroke');
      if (stroke.type === 'stroke') {
        expect(stroke.pen).toBe('ballpoint');
      }
    });

    it('stroke colour is black', () => {
      const stroke = doc.pages[0]!.layers[0]!.items[0]!;
      if (stroke.type === 'stroke') {
        expect(stroke.penColour).toBe('black');
        expect(stroke.colour).toEqual({ r: 0, g: 0, b: 0 });
      }
    });

    it('stroke has thicknessScale 2.0', () => {
      const stroke = doc.pages[0]!.layers[0]!.items[0]!;
      if (stroke.type === 'stroke') {
        expect(stroke.thicknessScale).toBeCloseTo(2.0);
      }
    });

    it('stroke has 3 points', () => {
      const stroke = doc.pages[0]!.layers[0]!.items[0]!;
      if (stroke.type === 'stroke') {
        expect(stroke.points).toHaveLength(3);
      }
    });

    it('first point is approximately x=100, y=200', () => {
      const stroke = doc.pages[0]!.layers[0]!.items[0]!;
      if (stroke.type === 'stroke') {
        expect(stroke.points[0]!.x).toBeCloseTo(100);
        expect(stroke.points[0]!.y).toBeCloseTo(200);
      }
    });
  });

  describe('multi-layer.rm', () => {
    const doc = parseV5(loadFixture('multi-layer.rm'));

    it('returns version 5', () => {
      expect(doc.version).toBe(5);
    });

    it('has 2 layers', () => {
      expect(doc.pages[0]!.layers).toHaveLength(2);
    });

    it('layer ids are "layer-0" and "layer-1"', () => {
      expect(doc.pages[0]!.layers[0]!.id).toBe('layer-0');
      expect(doc.pages[0]!.layers[1]!.id).toBe('layer-1');
    });

    it('both layers are visible', () => {
      expect(doc.pages[0]!.layers[0]!.visible).toBe(true);
      expect(doc.pages[0]!.layers[1]!.visible).toBe(true);
    });

    it('layer 0 has a fineliner stroke', () => {
      const stroke = doc.pages[0]!.layers[0]!.items[0]!;
      expect(stroke.type).toBe('stroke');
      if (stroke.type === 'stroke') {
        expect(stroke.pen).toBe('fineliner');
      }
    });

    it('layer 0 stroke is blue', () => {
      const stroke = doc.pages[0]!.layers[0]!.items[0]!;
      if (stroke.type === 'stroke') {
        expect(stroke.penColour).toBe('blue');
      }
    });

    it('layer 0 stroke has thicknessScale 1.5', () => {
      const stroke = doc.pages[0]!.layers[0]!.items[0]!;
      if (stroke.type === 'stroke') {
        expect(stroke.thicknessScale).toBeCloseTo(1.5);
      }
    });

    it('layer 0 stroke has 2 points', () => {
      const stroke = doc.pages[0]!.layers[0]!.items[0]!;
      if (stroke.type === 'stroke') {
        expect(stroke.points).toHaveLength(2);
      }
    });

    it('layer 1 has a pencil stroke', () => {
      const stroke = doc.pages[0]!.layers[1]!.items[0]!;
      expect(stroke.type).toBe('stroke');
      if (stroke.type === 'stroke') {
        expect(stroke.pen).toBe('pencil');
      }
    });

    it('layer 1 stroke is red', () => {
      const stroke = doc.pages[0]!.layers[1]!.items[0]!;
      if (stroke.type === 'stroke') {
        expect(stroke.penColour).toBe('red');
      }
    });

    it('layer 1 stroke has 4 points', () => {
      const stroke = doc.pages[0]!.layers[1]!.items[0]!;
      if (stroke.type === 'stroke') {
        expect(stroke.points).toHaveLength(4);
      }
    });
  });
});
