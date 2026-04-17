import type { PenColour, RmColour } from '../../types.js';

const PEN_COLOUR_ID_MAP: Record<number, PenColour> = {
  0: 'black',
  1: 'grey',
  2: 'white',
  3: 'yellow',
  4: 'green',
  5: 'pink',
  6: 'blue',
  7: 'red',
  8: 'grey-overlap',
  9: 'highlight',
  10: 'green-2',
  11: 'cyan',
  12: 'magenta',
  13: 'yellow-2',
};

const COLOUR_RGB_MAP: Record<PenColour, RmColour> = {
  black: { r: 0, g: 0, b: 0 },
  grey: { r: 144, g: 144, b: 144 },
  white: { r: 255, g: 255, b: 255 },
  yellow: { r: 251, g: 247, b: 25 },
  green: { r: 0, g: 255, b: 0 },
  pink: { r: 255, g: 192, b: 203 },
  blue: { r: 78, g: 105, b: 201 },
  red: { r: 179, g: 62, b: 57 },
  'grey-overlap': { r: 125, g: 125, b: 125 },
  highlight: { r: 255, g: 235, b: 59 },
  'green-2': { r: 161, g: 216, b: 125 },
  cyan: { r: 139, g: 208, b: 229 },
  magenta: { r: 183, g: 130, b: 205 },
  'yellow-2': { r: 247, g: 232, b: 81 },
};

export function penColourFromId(id: number): PenColour {
  const colour = PEN_COLOUR_ID_MAP[id];
  if (colour === undefined) {
    throw new Error(`Unknown pen colour id: ${id}`);
  }
  return colour;
}

export function resolveColour(penColour: PenColour): RmColour {
  return COLOUR_RGB_MAP[penColour];
}
