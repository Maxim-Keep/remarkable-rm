import { describe, it, expect } from 'vitest';
import { DataStream } from '../../../src/parser/common/data-stream.js';
import { parseV6Point } from '../../../src/parser/v6/parser.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function encodeFloat32LE(value: number): number[] {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setFloat32(0, value, true);
  return Array.from(new Uint8Array(buf));
}

function encodeUint16LE(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff];
}

function makeStream(bytes: number[]): DataStream {
  return new DataStream(new Uint8Array(bytes));
}

// ---------------------------------------------------------------------------
// parseV6Point tests
// ---------------------------------------------------------------------------

describe('parseV6Point', () => {
  describe('v2 point (14 bytes)', () => {
    it('parses x and y correctly', () => {
      const bytes = [
        ...encodeFloat32LE(100), // x
        ...encodeFloat32LE(200), // y
        ...encodeUint16LE(500), // speed
        ...encodeUint16LE(300), // width
        128, // direction (uint8)
        200, // pressure (uint8)
      ];
      expect(bytes).toHaveLength(14);
      const stream = makeStream(bytes);
      const point = parseV6Point(stream, 2);
      expect(point.x).toBeCloseTo(100, 3);
      expect(point.y).toBeCloseTo(200, 3);
    });

    it('parses speed and width as raw uint16 values', () => {
      const bytes = [
        ...encodeFloat32LE(0), // x
        ...encodeFloat32LE(0), // y
        ...encodeUint16LE(500), // speed
        ...encodeUint16LE(300), // width
        128, // direction
        200, // pressure
      ];
      const stream = makeStream(bytes);
      const point = parseV6Point(stream, 2);
      expect(point.speed).toBe(500);
      expect(point.width).toBe(300);
    });

    it('parses direction and pressure as raw uint8 values', () => {
      const bytes = [
        ...encodeFloat32LE(0), // x
        ...encodeFloat32LE(0), // y
        ...encodeUint16LE(0), // speed
        ...encodeUint16LE(0), // width
        128, // direction = 128
        200, // pressure = 200
      ];
      const stream = makeStream(bytes);
      const point = parseV6Point(stream, 2);
      expect(point.direction).toBe(128);
      expect(point.pressure).toBe(200);
    });

    it('consumes exactly 14 bytes', () => {
      const bytes = [
        ...encodeFloat32LE(1.0),
        ...encodeFloat32LE(2.0),
        ...encodeUint16LE(100),
        ...encodeUint16LE(200),
        50,
        100,
        0xff, // extra byte — should not be consumed
      ];
      const stream = makeStream(bytes);
      parseV6Point(stream, 2);
      expect(stream.tell()).toBe(14);
    });
  });

  describe('v1 point (24 bytes) with float conversions', () => {
    it('parses x and y correctly', () => {
      // v1: x, y, speed(float), direction(float), width(float), pressure(float)
      const bytes = [
        ...encodeFloat32LE(50.0), // x
        ...encodeFloat32LE(75.0), // y
        ...encodeFloat32LE(10.0), // speed raw → speed = round(10 * 4) = 40
        ...encodeFloat32LE(0.0), // direction raw → direction = round(255 * 0 / (2π)) = 0
        ...encodeFloat32LE(5.0), // width raw → width = round(5 * 4) = 20
        ...encodeFloat32LE(0.5), // pressure raw → pressure = round(0.5 * 255) = 128
      ];
      expect(bytes).toHaveLength(24);
      const stream = makeStream(bytes);
      const point = parseV6Point(stream, 1);
      expect(point.x).toBeCloseTo(50.0, 3);
      expect(point.y).toBeCloseTo(75.0, 3);
    });

    it('converts speed via float * 4 rounded', () => {
      const bytes = [
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(10.0), // speed raw = 10 → round(10 * 4) = 40
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
      ];
      const stream = makeStream(bytes);
      const point = parseV6Point(stream, 1);
      expect(point.speed).toBe(40);
    });

    it('converts direction via 255 * raw / (2π) rounded', () => {
      const twoPi = 2 * Math.PI;
      const directionRaw = twoPi / 2; // half circle → 127.5 → 128 rounded
      const bytes = [
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(directionRaw), // direction raw
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
      ];
      const stream = makeStream(bytes);
      const point = parseV6Point(stream, 1);
      expect(point.direction).toBe(128);
    });

    it('converts width via float * 4 rounded', () => {
      const bytes = [
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(3.5), // width raw = 3.5 → round(3.5 * 4) = 14
        ...encodeFloat32LE(0),
      ];
      const stream = makeStream(bytes);
      const point = parseV6Point(stream, 1);
      expect(point.width).toBe(14);
    });

    it('converts pressure via float * 255 rounded', () => {
      const bytes = [
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0.8), // pressure raw = 0.8 → round(0.8 * 255) = 204
      ];
      const stream = makeStream(bytes);
      const point = parseV6Point(stream, 1);
      expect(point.pressure).toBe(204);
    });

    it('consumes exactly 24 bytes', () => {
      const bytes = [
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        ...encodeFloat32LE(0),
        0xff, // extra — must not be consumed
      ];
      const stream = makeStream(bytes);
      parseV6Point(stream, 1);
      expect(stream.tell()).toBe(24);
    });
  });
});
