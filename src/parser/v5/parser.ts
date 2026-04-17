import type { RmDocument, RmLayer, RmStroke, RmPoint } from '../../types.js';
import { DataStream } from '../common/data-stream.js';
import { penColourFromId, resolveColour } from '../common/colours.js';
import { penTypeFromId } from '../common/pens.js';

const HEADER_LENGTH = 43;

/**
 * Parses a reMarkable v5 .rm file (after header validation by detectVersion).
 *
 * Binary layout after the 44-byte header:
 *   uint32 num_layers
 *   For each layer:
 *     uint32 num_strokes
 *     For each stroke:
 *       uint32 pen_type_id
 *       uint32 colour_id
 *       uint32 padding (always 0)
 *       float32 base_width (thickness_scale)
 *       uint32 padding (always 0)
 *       uint32 num_points
 *       For each point (24 bytes):
 *         float32 x, y, speed, direction, width, pressure
 */
export function parseV5(data: Uint8Array): RmDocument {
  const stream = new DataStream(data);
  stream.seek(HEADER_LENGTH);

  const numLayers = stream.readUint32();
  const layers: RmLayer[] = [];

  for (let layerIndex = 0; layerIndex < numLayers; layerIndex++) {
    const numStrokes = stream.readUint32();
    const items: RmStroke[] = [];

    for (let strokeIndex = 0; strokeIndex < numStrokes; strokeIndex++) {
      const penTypeId = stream.readUint32();
      const colourId = stream.readUint32();
      stream.readUint32(); // padding
      const baseWidth = stream.readFloat32();
      stream.readUint32(); // padding
      const numPoints = stream.readUint32();

      const pen = penTypeFromId(penTypeId);
      const penColour = penColourFromId(colourId);
      const colour = resolveColour(penColour);

      const points: RmPoint[] = [];
      for (let pointIndex = 0; pointIndex < numPoints; pointIndex++) {
        const x = stream.readFloat32();
        const y = stream.readFloat32();
        const speed = stream.readFloat32();
        const direction = stream.readFloat32();
        const width = stream.readFloat32();
        const pressure = stream.readFloat32();
        points.push({ x, y, speed, direction, width, pressure });
      }

      const stroke: RmStroke = {
        type: 'stroke',
        pen,
        colour,
        penColour,
        thicknessScale: baseWidth,
        points,
      };
      items.push(stroke);
    }

    layers.push({
      id: `layer-${layerIndex}`,
      visible: true,
      items,
    });
  }

  return {
    version: 5,
    pages: [{ layers }],
  };
}
