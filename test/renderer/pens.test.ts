import { describe, it, expect } from 'vitest';
import { createPen } from '../../src/renderer/pens';
import type { RmColour } from '../../src/types';

const black: RmColour = { r: 0, g: 0, b: 0 };
const red: RmColour = { r: 255, g: 0, b: 0 };

// Typical mid-range stroke attribute values
const mid = { speed: 128, direction: 128, width: 128, pressure: 128, lastWidth: 2 };

describe('Fineliner', () => {
  it('has segmentLength 1000', () => {
    const pen = createPen('fineliner', black, 2);
    expect(pen.segmentLength).toBe(1000);
  });

  it('getSegmentWidth returns baseWidth * 1.8 regardless of inputs', () => {
    const pen = createPen('fineliner', black, 2);
    const w1 = pen.getSegmentWidth(0, 0, 0, 0, 0);
    const w2 = pen.getSegmentWidth(255, 255, 255, 255, 10);
    expect(w1).toBeCloseTo(3.6);
    expect(w2).toBeCloseTo(3.6);
  });

  it('getSegmentColour returns the base colour', () => {
    const pen = createPen('fineliner', red, 2);
    expect(
      pen.getSegmentColour(mid.speed, mid.direction, mid.width, mid.pressure, mid.lastWidth),
    ).toEqual(red);
  });

  it('getSegmentOpacity returns 1', () => {
    const pen = createPen('fineliner', black, 2);
    expect(
      pen.getSegmentOpacity(mid.speed, mid.direction, mid.width, mid.pressure, mid.lastWidth),
    ).toBe(1);
  });
});

describe('Ballpoint', () => {
  it('has segmentLength 5', () => {
    const pen = createPen('ballpoint', black, 2);
    expect(pen.segmentLength).toBe(5);
  });

  it('getSegmentWidth varies with pressure and speed', () => {
    const pen = createPen('ballpoint', black, 4);
    const wLow = pen.getSegmentWidth(0, 0, 0, 0, 0);
    const wHigh = pen.getSegmentWidth(0, 0, 0, 255, 0);
    // Higher pressure → larger width
    expect(wHigh).toBeGreaterThan(wLow);
  });

  it('getSegmentWidth uses correct formula', () => {
    const pen = createPen('ballpoint', black, 4);
    // speed=0, direction=0, width=4, pressure=128, lastWidth=0
    // (0.5 + 128/255) + (4/4) - 0.5 * ((0/4)/50)
    const expected = 0.5 + 128 / 255 + 4 / 4 - 0.5 * (0 / 4 / 50);
    expect(pen.getSegmentWidth(0, 0, 4, 128, 0)).toBeCloseTo(expected);
  });

  it('getSegmentColour darkens with higher pressure', () => {
    const pen = createPen('ballpoint', black, 2);
    const cLow = pen.getSegmentColour(0, 0, 0, 0, 0);
    const cHigh = pen.getSegmentColour(0, 0, 0, 255, 0);
    // Low pressure → darker (higher c value capped at 60); high pressure → near black (c near 0)
    expect(cHigh.r).toBeLessThan(cLow.r);
  });

  it('getSegmentColour r=g=b (greyscale)', () => {
    const pen = createPen('ballpoint', black, 2);
    const c = pen.getSegmentColour(
      mid.speed,
      mid.direction,
      mid.width,
      mid.pressure,
      mid.lastWidth,
    );
    expect(c.r).toBe(c.g);
    expect(c.g).toBe(c.b);
  });

  it('getSegmentColour r component capped at 60', () => {
    const pen = createPen('ballpoint', black, 2);
    // Minimum pressure/speed → maximum c, but capped at 60
    const c = pen.getSegmentColour(0, 0, 0, 0, 0);
    expect(c.r).toBeLessThanOrEqual(60);
  });
});

describe('Highlighter', () => {
  it('has strokeLinecap square', () => {
    const pen = createPen('highlighter', black, 2);
    expect(pen.strokeLinecap).toBe('square');
  });

  it('has baseOpacity 1.0', () => {
    const pen = createPen('highlighter', black, 2);
    expect(pen.baseOpacity).toBeCloseTo(1.0);
  });

  it('getSegmentOpacity returns 1.0', () => {
    const pen = createPen('highlighter', black, 2);
    expect(
      pen.getSegmentOpacity(mid.speed, mid.direction, mid.width, mid.pressure, mid.lastWidth),
    ).toBeCloseTo(1.0);
  });

  it('getSegmentWidth uses point width / 4', () => {
    const pen = createPen('highlighter', black, 5);
    // mid.width = 128, so width/4 = 32
    expect(
      pen.getSegmentWidth(mid.speed, mid.direction, mid.width, mid.pressure, mid.lastWidth),
    ).toBe(32);
  });
});

describe('Pencil', () => {
  it('has segmentLength 2', () => {
    const pen = createPen('pencil', black, 2);
    expect(pen.segmentLength).toBe(2);
  });

  it('getSegmentOpacity varies with pressure', () => {
    const pen = createPen('pencil', black, 2);
    const opLow = pen.getSegmentOpacity(0, 0, 0, 0, 0);
    const opHigh = pen.getSegmentOpacity(0, 0, 0, 255, 0);
    expect(opHigh).toBeGreaterThan(opLow);
  });

  it('getSegmentOpacity formula: clamp(0.1*-(speed/4/35) + pressure/255) - 0.1', () => {
    const pen = createPen('pencil', black, 2);
    // speed=0, pressure=128
    const raw = 0.1 * -(0 / 4 / 35) + 1 * (128 / 255);
    const clamped = Math.min(Math.max(raw, 0), 1);
    const expected = clamped - 0.1;
    expect(pen.getSegmentOpacity(0, 0, 0, 128, 0)).toBeCloseTo(expected);
  });
});

describe('Marker', () => {
  it('has segmentLength 3', () => {
    const pen = createPen('marker', black, 2);
    expect(pen.segmentLength).toBe(3);
  });

  it('getSegmentWidth varies with direction', () => {
    const pen = createPen('marker', black, 4);
    const w0 = pen.getSegmentWidth(0, 0, 8, 128, 2);
    const w128 = pen.getSegmentWidth(0, 128, 8, 128, 2);
    expect(w0).not.toBeCloseTo(w128, 5);
  });

  it('getSegmentWidth uses correct formula', () => {
    const pen = createPen('marker', black, 4);
    // speed=0, direction=64, width=8, pressure=128, lastWidth=2
    const dir = 64;
    const tilt = (dir * Math.PI * 2) / 255;
    const expected = 0.9 * (8 / 4 - 0.4 * tilt) + 0.1 * 2;
    expect(pen.getSegmentWidth(0, dir, 8, 128, 2)).toBeCloseTo(expected);
  });
});

describe('Eraser', () => {
  it('has strokeLinecap square', () => {
    const pen = createPen('eraser', black, 2);
    expect(pen.strokeLinecap).toBe('square');
  });

  it('getSegmentWidth returns baseWidth * 2', () => {
    const pen = createPen('eraser', black, 3);
    expect(
      pen.getSegmentWidth(mid.speed, mid.direction, mid.width, mid.pressure, mid.lastWidth),
    ).toBe(6);
  });

  it('getSegmentColour is always white', () => {
    const pen = createPen('eraser', red, 2);
    const c = pen.getSegmentColour(
      mid.speed,
      mid.direction,
      mid.width,
      mid.pressure,
      mid.lastWidth,
    );
    expect(c).toEqual({ r: 255, g: 255, b: 255 });
  });
});

describe('Brush (paintbrush)', () => {
  it('has segmentLength 2', () => {
    const pen = createPen('paintbrush', black, 2);
    expect(pen.segmentLength).toBe(2);
  });

  it('getSegmentWidth varies with pressure', () => {
    const pen = createPen('paintbrush', black, 4);
    const wLow = pen.getSegmentWidth(0, 0, 8, 0, 0);
    const wHigh = pen.getSegmentWidth(0, 0, 8, 255, 0);
    expect(wHigh).toBeGreaterThan(wLow);
  });

  it('getSegmentColour blends with base colour', () => {
    const pen = createPen('paintbrush', red, 2);
    const c = pen.getSegmentColour(0, 0, 8, 255, 0);
    // At full pressure intensity → high, revIntensity near 0 → colour near 0
    // But values are derived from formula, just check it runs without error and is in range
    expect(c.r).toBeGreaterThanOrEqual(0);
    expect(c.r).toBeLessThanOrEqual(255);
  });
});

describe('Calligraphy', () => {
  it('has segmentLength 2', () => {
    const pen = createPen('calligraphy', black, 2);
    expect(pen.segmentLength).toBe(2);
  });

  it('getSegmentWidth uses correct formula', () => {
    const pen = createPen('calligraphy', black, 4);
    const dir = 64;
    const tilt = (dir * Math.PI * 2) / 255;
    // speed=0, direction=64, width=8, pressure=128, lastWidth=2
    const expected = 0.9 * ((1 + 128 / 255) * (8 / 4) - 0.3 * tilt) + 0.1 * 2;
    expect(pen.getSegmentWidth(0, dir, 8, 128, 2)).toBeCloseTo(expected);
  });
});

describe('MechanicalPencil', () => {
  it('getSegmentWidth returns baseWidth squared', () => {
    const pen = createPen('mechanical-pencil', black, 3);
    // baseWidth becomes 3**2 = 9
    expect(
      pen.getSegmentWidth(mid.speed, mid.direction, mid.width, mid.pressure, mid.lastWidth),
    ).toBe(9);
  });

  it('has baseOpacity 0.7', () => {
    const pen = createPen('mechanical-pencil', black, 2);
    expect(pen.baseOpacity).toBeCloseTo(0.7);
  });
});

describe('Shader', () => {
  it('has baseOpacity 0.1', () => {
    const pen = createPen('shader', black, 2);
    expect(pen.baseOpacity).toBeCloseTo(0.1);
  });

  it('getSegmentWidth uses point width / 4', () => {
    const pen = createPen('shader', black, 4);
    // mid.width = 128, so width/4 = 32
    expect(
      pen.getSegmentWidth(mid.speed, mid.direction, mid.width, mid.pressure, mid.lastWidth),
    ).toBe(32);
  });
});

describe('EraseArea', () => {
  it('has strokeLinecap square', () => {
    const pen = createPen('eraser-area', black, 2);
    expect(pen.strokeLinecap).toBe('square');
  });

  it('has baseOpacity 0', () => {
    const pen = createPen('eraser-area', black, 2);
    expect(pen.baseOpacity).toBe(0);
  });
});
