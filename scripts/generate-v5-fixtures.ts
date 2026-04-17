/**
 * Generates synthetic v5 .rm fixture files for testing.
 *
 * Run with: npx tsx scripts/generate-v5-fixtures.ts
 */

import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = join(__dirname, '..', 'test', 'fixtures', 'v5');

function makeHeader(version: number): Uint8Array {
  const text = `reMarkable .lines file, version=${version}          `;
  const bytes = new Uint8Array(43);
  for (let i = 0; i < 43; i++) {
    bytes[i] = text.charCodeAt(i);
  }
  return bytes;
}

function writeUint32LE(buf: DataView, offset: number, value: number): number {
  buf.setUint32(offset, value, true);
  return offset + 4;
}

function writeFloat32LE(buf: DataView, offset: number, value: number): number {
  buf.setFloat32(offset, value, true);
  return offset + 4;
}

/**
 * simple.rm: 1 layer, 1 ballpoint (pen id 2) black (colour id 0) stroke,
 *            3 points at (100,200), (150,250), (200,300), baseWidth 2.0
 */
function generateSimple(): Uint8Array {
  const numLayers = 1;
  const numStrokes = 1;
  const numPoints = 3;

  // Header (43) + num_layers (4) + num_strokes (4)
  // + pen_type (4) + colour (4) + pad (4) + base_width (4) + pad (4) + num_points (4)
  // + points (3 * 24 = 72)
  const bodySize = 4 + 4 + (4 + 4 + 4 + 4 + 4 + 4) + numPoints * 24;
  const total = 43 + bodySize;

  const buffer = new ArrayBuffer(total);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // Write header
  bytes.set(makeHeader(5), 0);

  let offset = 43;
  offset = writeUint32LE(view, offset, numLayers);  // num_layers
  offset = writeUint32LE(view, offset, numStrokes); // num_strokes

  // Stroke: ballpoint (2), black (0), padding, baseWidth 2.0, padding, num_points
  offset = writeUint32LE(view, offset, 2);   // pen_type_id (ballpoint)
  offset = writeUint32LE(view, offset, 0);   // colour_id (black)
  offset = writeUint32LE(view, offset, 0);   // padding
  offset = writeFloat32LE(view, offset, 2.0); // base_width
  offset = writeUint32LE(view, offset, 0);   // padding
  offset = writeUint32LE(view, offset, numPoints); // num_points

  // Points: x, y, speed, direction, width, pressure
  const points = [
    [100, 200, 50, 0.5, 1.0, 0.8],
    [150, 250, 55, 0.6, 1.1, 0.85],
    [200, 300, 60, 0.7, 1.2, 0.9],
  ];

  for (const [x, y, speed, direction, width, pressure] of points) {
    offset = writeFloat32LE(view, offset, x!);
    offset = writeFloat32LE(view, offset, y!);
    offset = writeFloat32LE(view, offset, speed!);
    offset = writeFloat32LE(view, offset, direction!);
    offset = writeFloat32LE(view, offset, width!);
    offset = writeFloat32LE(view, offset, pressure!);
  }

  return bytes;
}

/**
 * multi-layer.rm: 2 layers
 *   Layer 0: 1 fineliner (pen id 4) blue (colour id 6) stroke, 2 points, baseWidth 1.5
 *   Layer 1: 1 pencil (pen id 1) red (colour id 7) stroke, 4 points, baseWidth 2.0
 */
function generateMultiLayer(): Uint8Array {
  const numLayers = 2;

  // Layer 0: 1 stroke, 2 points
  const layer0Points = [
    [10, 20, 30, 0.1, 0.5, 0.6],
    [30, 40, 35, 0.2, 0.6, 0.65],
  ];

  // Layer 1: 1 stroke, 4 points
  const layer1Points = [
    [50, 60, 40, 0.3, 0.7, 0.7],
    [70, 80, 45, 0.4, 0.8, 0.75],
    [90, 100, 50, 0.5, 0.9, 0.8],
    [110, 120, 55, 0.6, 1.0, 0.85],
  ];

  // Calculate size:
  // Header (43)
  // num_layers (4)
  // Layer 0: num_strokes (4) + stroke header (24) + 2*24 = 76
  // Layer 1: num_strokes (4) + stroke header (24) + 4*24 = 124
  const layer0Size = 4 + 24 + layer0Points.length * 24;
  const layer1Size = 4 + 24 + layer1Points.length * 24;
  const total = 44 + 4 + layer0Size + layer1Size;

  const buffer = new ArrayBuffer(total);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  bytes.set(makeHeader(5), 0);

  let offset = 43;
  offset = writeUint32LE(view, offset, numLayers);

  // Layer 0
  offset = writeUint32LE(view, offset, 1); // num_strokes
  offset = writeUint32LE(view, offset, 4);   // pen_type_id (fineliner)
  offset = writeUint32LE(view, offset, 6);   // colour_id (blue)
  offset = writeUint32LE(view, offset, 0);   // padding
  offset = writeFloat32LE(view, offset, 1.5); // base_width
  offset = writeUint32LE(view, offset, 0);   // padding
  offset = writeUint32LE(view, offset, layer0Points.length); // num_points
  for (const [x, y, speed, direction, width, pressure] of layer0Points) {
    offset = writeFloat32LE(view, offset, x!);
    offset = writeFloat32LE(view, offset, y!);
    offset = writeFloat32LE(view, offset, speed!);
    offset = writeFloat32LE(view, offset, direction!);
    offset = writeFloat32LE(view, offset, width!);
    offset = writeFloat32LE(view, offset, pressure!);
  }

  // Layer 1
  offset = writeUint32LE(view, offset, 1); // num_strokes
  offset = writeUint32LE(view, offset, 1);   // pen_type_id (pencil)
  offset = writeUint32LE(view, offset, 7);   // colour_id (red)
  offset = writeUint32LE(view, offset, 0);   // padding
  offset = writeFloat32LE(view, offset, 2.0); // base_width
  offset = writeUint32LE(view, offset, 0);   // padding
  offset = writeUint32LE(view, offset, layer1Points.length); // num_points
  for (const [x, y, speed, direction, width, pressure] of layer1Points) {
    offset = writeFloat32LE(view, offset, x!);
    offset = writeFloat32LE(view, offset, y!);
    offset = writeFloat32LE(view, offset, speed!);
    offset = writeFloat32LE(view, offset, direction!);
    offset = writeFloat32LE(view, offset, width!);
    offset = writeFloat32LE(view, offset, pressure!);
  }

  return bytes;
}

const simple = generateSimple();
writeFileSync(join(FIXTURES_DIR, 'simple.rm'), simple);
console.log(`Written ${simple.length} bytes to test/fixtures/v5/simple.rm`);

const multiLayer = generateMultiLayer();
writeFileSync(join(FIXTURES_DIR, 'multi-layer.rm'), multiLayer);
console.log(`Written ${multiLayer.length} bytes to test/fixtures/v5/multi-layer.rm`);
