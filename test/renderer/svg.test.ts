import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToSvg, parse } from '../../src/index.js';

function readFixture(path: string): Uint8Array {
  return readFileSync(`test/fixtures/${path}`);
}

describe('SVG renderer', () => {
  describe('v5 simple fixture', () => {
    it('produces valid SVG', () => {
      const svg = renderToSvg(readFixture('v5/simple.rm'));
      expect(svg).toContain('<?xml version="1.0"');
      expect(svg).toContain('<svg xmlns=');
      expect(svg).toContain('</svg>');
    });

    it('contains polyline elements', () => {
      const svg = renderToSvg(readFixture('v5/simple.rm'));
      expect(svg).toContain('<polyline');
    });

    it('contains stroke style attributes', () => {
      const svg = renderToSvg(readFixture('v5/simple.rm'));
      expect(svg).toMatch(/stroke:rgb\(\d+,\d+,\d+\)/);
      expect(svg).toMatch(/stroke-width:\d/);
    });
  });

  describe('v5 multi-layer fixture', () => {
    it('contains group elements for layers', () => {
      const svg = renderToSvg(readFixture('v5/multi-layer.rm'));
      expect(svg).toMatch(/<g id="/);
    });
  });

  describe('accepts pre-parsed document', () => {
    it('renders from RmDocument', () => {
      const doc = parse(readFixture('v5/simple.rm'));
      const svg = renderToSvg(doc);
      expect(svg).toContain('<svg xmlns=');
      expect(svg).toContain('<polyline');
    });
  });
});
