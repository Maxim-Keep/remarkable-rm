import type { RmDocument, RmItem } from '../types.js';

export const SCREEN_WIDTH = 1404;
export const SCREEN_HEIGHT = 1872;
export const SCREEN_DPI = 226;
export const SCALE = 72.0 / SCREEN_DPI;

export function scale(screenUnit: number): number {
  return screenUnit * SCALE;
}

export interface BoundingBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Compute bounding box matching rmscene's get_bounding_box exactly.
 *
 * - Root defaults to full page: (-702, +702, 0, 1872)
 * - Child groups start from (0, 0, 0, 0) defaults
 * - Groups offset their children's bounds by anchor_x / anchor_y
 * - Lines use raw point coords (group-local space)
 */
function walkItems(
  items: RmItem[],
  anchorPositions: Map<string, number>,
  defaults: BoundingBox,
): BoundingBox {
  const box = { ...defaults };

  for (const item of items) {
    if (item.type === 'stroke') {
      for (const pt of item.points) {
        if (pt.x < box.minX) box.minX = pt.x;
        if (pt.x > box.maxX) box.maxX = pt.x;
        if (pt.y < box.minY) box.minY = pt.y;
        if (pt.y > box.maxY) box.maxY = pt.y;
      }
    } else if (item.type === 'group') {
      const ax = item.anchorOriginX ?? 0;
      const ay = anchorPositions.get(item.anchorId ?? '') ?? 0;
      const child = walkItems(item.items, anchorPositions, {
        minX: 0,
        maxX: 0,
        minY: 0,
        maxY: 0,
      });
      box.minX = Math.min(box.minX, child.minX + ax);
      box.maxX = Math.max(box.maxX, child.maxX + ax);
      box.minY = Math.min(box.minY, child.minY + ay);
      box.maxY = Math.max(box.maxY, child.maxY + ay);
    }
  }

  return box;
}

export function getBoundingBox(
  items: RmItem[],
  anchorPositions?: Map<string, number>,
): BoundingBox {
  // Full page as default bounds (matching rmscene)
  return walkItems(items, anchorPositions ?? new Map(), {
    minX: -SCREEN_WIDTH / 2,
    maxX: SCREEN_WIDTH / 2,
    minY: 0,
    maxY: SCREEN_HEIGHT,
  });
}

export function getAllItems(doc: RmDocument): RmItem[] {
  const all: RmItem[] = [];
  for (const page of doc.pages) {
    for (const layer of page.layers) {
      all.push(...layer.items);
    }
  }
  return all;
}
