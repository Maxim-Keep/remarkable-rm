import { describe, it, expect } from 'vitest';
import { penTypeFromId } from '../../../src/parser/common/pens.js';

describe('penTypeFromId', () => {
  describe('primary IDs', () => {
    it('maps 0 to paintbrush', () => {
      expect(penTypeFromId(0)).toBe('paintbrush');
    });

    it('maps 1 to pencil', () => {
      expect(penTypeFromId(1)).toBe('pencil');
    });

    it('maps 2 to ballpoint', () => {
      expect(penTypeFromId(2)).toBe('ballpoint');
    });

    it('maps 3 to marker', () => {
      expect(penTypeFromId(3)).toBe('marker');
    });

    it('maps 4 to fineliner', () => {
      expect(penTypeFromId(4)).toBe('fineliner');
    });

    it('maps 5 to highlighter', () => {
      expect(penTypeFromId(5)).toBe('highlighter');
    });

    it('maps 6 to eraser', () => {
      expect(penTypeFromId(6)).toBe('eraser');
    });

    it('maps 7 to mechanical-pencil', () => {
      expect(penTypeFromId(7)).toBe('mechanical-pencil');
    });

    it('maps 8 to eraser-area', () => {
      expect(penTypeFromId(8)).toBe('eraser-area');
    });

    it('maps 21 to calligraphy', () => {
      expect(penTypeFromId(21)).toBe('calligraphy');
    });

    it('maps 23 to shader', () => {
      expect(penTypeFromId(23)).toBe('shader');
    });
  });

  describe('variant IDs', () => {
    it('maps 12 to paintbrush', () => {
      expect(penTypeFromId(12)).toBe('paintbrush');
    });

    it('maps 13 to mechanical-pencil', () => {
      expect(penTypeFromId(13)).toBe('mechanical-pencil');
    });

    it('maps 14 to pencil', () => {
      expect(penTypeFromId(14)).toBe('pencil');
    });

    it('maps 15 to ballpoint', () => {
      expect(penTypeFromId(15)).toBe('ballpoint');
    });

    it('maps 16 to marker', () => {
      expect(penTypeFromId(16)).toBe('marker');
    });

    it('maps 17 to fineliner', () => {
      expect(penTypeFromId(17)).toBe('fineliner');
    });

    it('maps 18 to highlighter', () => {
      expect(penTypeFromId(18)).toBe('highlighter');
    });
  });

  describe('unknown IDs', () => {
    it('throws for unknown ID 99', () => {
      expect(() => penTypeFromId(99)).toThrow();
    });
  });
});
