import type { PenType, RmColour } from '../types.js';

export interface PenInstance {
  segmentLength: number;
  baseOpacity: number;
  strokeLinecap: 'round' | 'square';
  getSegmentWidth(
    speed: number,
    direction: number,
    width: number,
    pressure: number,
    lastWidth: number,
  ): number;
  getSegmentColour(
    speed: number,
    direction: number,
    width: number,
    pressure: number,
    lastWidth: number,
  ): RmColour;
  getSegmentOpacity(
    speed: number,
    direction: number,
    width: number,
    pressure: number,
    lastWidth: number,
  ): number;
}

function clamp(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

function directionToTilt(direction: number): number {
  return (direction * Math.PI * 2) / 255;
}

function basePen(baseColour: RmColour, baseWidth: number): PenInstance {
  return {
    segmentLength: 1000,
    baseOpacity: 1,
    strokeLinecap: 'round',
    getSegmentWidth(_speed, _direction, _width, _pressure, _lastWidth) {
      return baseWidth;
    },
    getSegmentColour(_speed, _direction, _width, _pressure, _lastWidth) {
      return baseColour;
    },
    getSegmentOpacity(_speed, _direction, _width, _pressure, _lastWidth) {
      return 1;
    },
  };
}

export function createPen(penType: PenType, baseColour: RmColour, baseWidth: number): PenInstance {
  switch (penType) {
    case 'fineliner': {
      const effectiveWidth = baseWidth * 1.8;
      const base = basePen(baseColour, effectiveWidth);
      return base;
    }

    case 'ballpoint': {
      return {
        segmentLength: 5,
        baseOpacity: 1,
        strokeLinecap: 'round',
        getSegmentWidth(speed, _direction, width, pressure, _lastWidth) {
          return 0.5 + pressure / 255 + width / 4 - 0.5 * (speed / 4 / 50);
        },
        getSegmentColour(speed, _direction, _width, pressure, _lastWidth) {
          let intensity = 0.1 * -(speed / 4 / 35) + 1.2 * (pressure / 255) + 0.5;
          intensity = clamp(intensity);
          // Blend base colour toward white based on inverse intensity.
          // At full intensity the colour is baseColour; at zero it fades toward white.
          const fade = Math.abs(intensity - 1);
          const cap = 60 / 255; // original greyscale cap
          const t = Math.min(fade, cap);
          return {
            r: Math.round(baseColour.r + (255 - baseColour.r) * t),
            g: Math.round(baseColour.g + (255 - baseColour.g) * t),
            b: Math.round(baseColour.b + (255 - baseColour.b) * t),
          };
        },
        getSegmentOpacity(_speed, _direction, _width, _pressure, _lastWidth) {
          return 1;
        },
      };
    }

    case 'marker': {
      return {
        segmentLength: 3,
        baseOpacity: 1,
        strokeLinecap: 'round',
        getSegmentWidth(_speed, direction, width, _pressure, lastWidth) {
          return 0.9 * (width / 4 - 0.4 * directionToTilt(direction)) + 0.1 * lastWidth;
        },
        getSegmentColour(_speed, _direction, _width, _pressure, _lastWidth) {
          return baseColour;
        },
        getSegmentOpacity(_speed, _direction, _width, _pressure, _lastWidth) {
          return 1;
        },
      };
    }

    case 'pencil': {
      return {
        segmentLength: 2,
        baseOpacity: 1,
        strokeLinecap: 'round',
        getSegmentWidth(speed, direction, width, pressure, _lastWidth) {
          const w =
            0.7 *
            ((0.8 * baseWidth + 0.5 * (pressure / 255)) * (width / 4) -
              0.25 * Math.pow(directionToTilt(direction), 1.8) -
              0.6 * (speed / 4 / 50));
          return Math.min(w, baseWidth * 10);
        },
        getSegmentColour(_speed, _direction, _width, _pressure, _lastWidth) {
          return baseColour;
        },
        getSegmentOpacity(speed, _direction, _width, pressure, _lastWidth) {
          const opacity = 0.1 * -(speed / 4 / 35) + 1 * (pressure / 255);
          return clamp(opacity) - 0.1;
        },
      };
    }

    case 'mechanical-pencil': {
      const effectiveWidth = baseWidth ** 2;
      return {
        segmentLength: 1000,
        baseOpacity: 0.7,
        strokeLinecap: 'round',
        getSegmentWidth(_speed, _direction, _width, _pressure, _lastWidth) {
          return effectiveWidth;
        },
        getSegmentColour(_speed, _direction, _width, _pressure, _lastWidth) {
          return baseColour;
        },
        getSegmentOpacity(_speed, _direction, _width, _pressure, _lastWidth) {
          return 1;
        },
      };
    }

    case 'paintbrush': {
      return {
        segmentLength: 2,
        baseOpacity: 1,
        strokeLinecap: 'round',
        getSegmentWidth(speed, direction, width, pressure, _lastWidth) {
          return (
            0.5 *
            ((1 + 1.4 * (pressure / 255)) * (width / 4) -
              0.5 * directionToTilt(direction) -
              speed / 4 / 50)
          );
        },
        getSegmentColour(speed, _direction, _width, pressure, _lastWidth) {
          let intensity = (Math.pow(pressure / 255, 1.5) - 0.2 * (speed / 4 / 50)) * 1.5;
          intensity = clamp(intensity);
          // Blend base colour toward white: at full intensity show baseColour,
          // at zero intensity fade to white.
          const fade = 1 - intensity;
          return {
            r: Math.round(baseColour.r + (255 - baseColour.r) * fade),
            g: Math.round(baseColour.g + (255 - baseColour.g) * fade),
            b: Math.round(baseColour.b + (255 - baseColour.b) * fade),
          };
        },
        getSegmentOpacity(_speed, _direction, _width, _pressure, _lastWidth) {
          return 1;
        },
      };
    }

    case 'highlighter': {
      return {
        segmentLength: 1000,
        baseOpacity: 1,
        strokeLinecap: 'square',
        getSegmentWidth(_speed, _direction, width, _pressure, _lastWidth) {
          return width / 4;
        },
        getSegmentColour(_speed, _direction, _width, _pressure, _lastWidth) {
          // Saturate the highlight colour slightly: the BGRA values from the
          // tablet are pastel, but they render behind text at full opacity
          // so they appear more vivid than pastel-on-white.
          return {
            r: Math.min(255, Math.round(baseColour.r * 1.05)),
            g: Math.min(255, Math.round(baseColour.g * 1.05)),
            b: Math.min(255, Math.round(baseColour.b * 1.05)),
          };
        },
        getSegmentOpacity(_speed, _direction, _width, _pressure, _lastWidth) {
          return 1;
        },
      };
    }

    case 'eraser': {
      const effectiveWidth = baseWidth * 2;
      const white: RmColour = { r: 255, g: 255, b: 255 };
      return {
        segmentLength: 1000,
        baseOpacity: 1,
        strokeLinecap: 'square',
        getSegmentWidth(_speed, _direction, _width, _pressure, _lastWidth) {
          return effectiveWidth;
        },
        getSegmentColour(_speed, _direction, _width, _pressure, _lastWidth) {
          return white;
        },
        getSegmentOpacity(_speed, _direction, _width, _pressure, _lastWidth) {
          return 1;
        },
      };
    }

    case 'eraser-area': {
      return {
        segmentLength: 1000,
        baseOpacity: 0,
        strokeLinecap: 'square',
        getSegmentWidth(_speed, _direction, _width, _pressure, _lastWidth) {
          return baseWidth;
        },
        getSegmentColour(_speed, _direction, _width, _pressure, _lastWidth) {
          return baseColour;
        },
        getSegmentOpacity(_speed, _direction, _width, _pressure, _lastWidth) {
          return 1;
        },
      };
    }

    case 'calligraphy': {
      return {
        segmentLength: 2,
        baseOpacity: 1,
        strokeLinecap: 'round',
        getSegmentWidth(_speed, direction, width, pressure, lastWidth) {
          return (
            0.9 * ((1 + pressure / 255) * (width / 4) - 0.3 * directionToTilt(direction)) +
            0.1 * lastWidth
          );
        },
        getSegmentColour(_speed, _direction, _width, _pressure, _lastWidth) {
          return baseColour;
        },
        getSegmentOpacity(_speed, _direction, _width, _pressure, _lastWidth) {
          return 1;
        },
      };
    }

    case 'shader': {
      return {
        segmentLength: 1000,
        baseOpacity: 0.1,
        strokeLinecap: 'round',
        getSegmentWidth(_speed, _direction, width, _pressure, _lastWidth) {
          // Use actual point width (divided by 4, like other pens)
          return width / 4;
        },
        getSegmentColour(_speed, _direction, _width, _pressure, _lastWidth) {
          return baseColour;
        },
        getSegmentOpacity(_speed, _direction, _width, _pressure, _lastWidth) {
          return 1;
        },
      };
    }
  }
}
