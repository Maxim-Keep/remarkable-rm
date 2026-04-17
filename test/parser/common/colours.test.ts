import { describe, it, expect } from 'vitest';
import { penColourFromId, resolveColour } from '../../../src/parser/common/colours.js';

describe('penColourFromId', () => {
  it('maps 0 to black', () => {
    expect(penColourFromId(0)).toBe('black');
  });

  it('maps 6 to blue', () => {
    expect(penColourFromId(6)).toBe('blue');
  });

  it('maps 7 to red', () => {
    expect(penColourFromId(7)).toBe('red');
  });

  it('maps 13 to yellow-2', () => {
    expect(penColourFromId(13)).toBe('yellow-2');
  });

  it('throws for unknown id 99', () => {
    expect(() => penColourFromId(99)).toThrow();
  });
});

describe('resolveColour', () => {
  it('resolves black to {r:0, g:0, b:0}', () => {
    expect(resolveColour('black')).toEqual({ r: 0, g: 0, b: 0 });
  });

  it('resolves blue to {r:78, g:105, b:201}', () => {
    expect(resolveColour('blue')).toEqual({ r: 78, g: 105, b: 201 });
  });

  it('resolves highlight to {r:255, g:235, b:59}', () => {
    expect(resolveColour('highlight')).toEqual({ r: 255, g: 235, b: 59 });
  });

  it('resolves white to {r:255, g:255, b:255}', () => {
    expect(resolveColour('white')).toEqual({ r: 255, g: 255, b: 255 });
  });
});
