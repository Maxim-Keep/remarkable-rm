import type { PenType } from '../../types.js';

const PEN_ID_MAP: Record<number, PenType> = {
  0: 'paintbrush',
  1: 'pencil',
  2: 'ballpoint',
  3: 'marker',
  4: 'fineliner',
  5: 'highlighter',
  6: 'eraser',
  7: 'mechanical-pencil',
  8: 'eraser-area',
  12: 'paintbrush',
  13: 'mechanical-pencil',
  14: 'pencil',
  15: 'ballpoint',
  16: 'marker',
  17: 'fineliner',
  18: 'highlighter',
  21: 'calligraphy',
  23: 'shader',
};

export function penTypeFromId(id: number): PenType {
  const penType = PEN_ID_MAP[id];
  if (penType === undefined) {
    throw new Error(`Unknown pen ID: ${id}`);
  }
  return penType;
}
