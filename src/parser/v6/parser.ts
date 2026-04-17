import type {
  RmDocument,
  RmPage,
  RmLayer,
  RmItem,
  RmStroke,
  RmPoint,
  RmGroup,
  RmHighlight,
  RmRectangle,
} from '../../types.js';
import { DataStream } from '../common/data-stream.js';
import { penColourFromId, resolveColour } from '../common/colours.js';
import { penTypeFromId } from '../common/pens.js';
import { TaggedBlockReader, readCrdtId, type CrdtId, type LwwValue } from './block-reader.js';
import { CrdtSequence, type CrdtSequenceItem } from './crdt.js';
import { parseTextDocument } from './text.js';

// ---------------------------------------------------------------------------
// Block type constants
// ---------------------------------------------------------------------------

const BLOCK_MIGRATION_INFO = 0x00;
const BLOCK_SCENE_TREE = 0x01;
const BLOCK_TREE_NODE = 0x02;
const BLOCK_SCENE_GLYPH_ITEM = 0x03;
const BLOCK_SCENE_GROUP_ITEM = 0x04;
const BLOCK_SCENE_LINE_ITEM = 0x05;
const BLOCK_SCENE_TEXT_ITEM = 0x06;
const BLOCK_ROOT_TEXT = 0x07;
const BLOCK_SCENE_TOMBSTONE_ITEM = 0x08;
const BLOCK_AUTHOR_IDS = 0x09;
const BLOCK_PAGE_INFO = 0x0a;
const BLOCK_SCENE_INFO = 0x0d;

// ---------------------------------------------------------------------------
// Internal tree types
// ---------------------------------------------------------------------------

function crdtKey(id: CrdtId): string {
  return `${id.part1}:${id.part2}`;
}

interface TreeNodeInfo {
  nodeId: CrdtId;
  label: LwwValue<string> | null;
  visible: LwwValue<boolean> | null;
  anchorId: LwwValue<CrdtId> | null;
  anchorOriginX: LwwValue<number> | null;
  children: CrdtSequence<SceneItem>;
}

type SceneItem =
  | { kind: 'line'; stroke: RmStroke }
  | { kind: 'group'; nodeRef: CrdtId }
  | { kind: 'glyph'; highlight: RmHighlight };

interface RootTextData {
  blockId: CrdtId;
  items: CrdtSequence<string | number>;
  styles: Map<string, LwwValue<number>>;
  posX: number;
  posY: number;
  width: number;
}

// ---------------------------------------------------------------------------
// Point parsing
// ---------------------------------------------------------------------------

/** Size in bytes for a v2 point. */
const POINT_SIZE_V2 = 14;
/** Size in bytes for a v1 point. */
const POINT_SIZE_V1 = 24;

/**
 * Parses a single RawPoint from the stream.
 *
 * Version 2 (14 bytes): x(float32), y(float32), speed(uint16), width(uint16),
 *   direction(uint8), pressure(uint8)
 *
 * Version 1 (24 bytes): x(float32), y(float32), speed(float32*4),
 *   direction(255*float32/(2π)), width(round(float32*4)), pressure(float32*255)
 */
export function parseV6Point(stream: DataStream, version: number): RmPoint {
  if (version === 2) {
    const x = stream.readFloat32();
    const y = stream.readFloat32();
    const speed = stream.readUint16();
    const width = stream.readUint16();
    const direction = stream.readUint8();
    const pressure = stream.readUint8();
    return { x, y, speed, width, direction, pressure };
  } else {
    // version 1
    const x = stream.readFloat32();
    const y = stream.readFloat32();
    const speedRaw = stream.readFloat32();
    const directionRaw = stream.readFloat32();
    const widthRaw = stream.readFloat32();
    const pressureRaw = stream.readFloat32();
    const speed = Math.round(speedRaw * 4);
    const direction = Math.round((255 * directionRaw) / (2 * Math.PI));
    const width = Math.round(widthRaw * 4);
    const pressure = Math.round(pressureRaw * 255);
    return { x, y, speed, direction, width, pressure };
  }
}

// ---------------------------------------------------------------------------
// Line parsing
// ---------------------------------------------------------------------------

function parseLine(reader: TaggedBlockReader, stream: DataStream, blockVersion: number): RmStroke {
  const penId = reader.readInt(1);
  const colourId = reader.readInt(2);
  const thicknessScale = reader.readDouble(3);
  /* startingLength */ reader.readFloat(4);

  const pointsSub = reader.readSubblock(5);
  const pointSize = blockVersion >= 2 ? POINT_SIZE_V2 : POINT_SIZE_V1;
  const numPoints = pointsSub.size / pointSize;
  const points: RmPoint[] = [];
  for (let i = 0; i < numPoints; i++) {
    points.push(parseV6Point(stream, blockVersion >= 2 ? 2 : 1));
  }
  reader.endSubblock(pointsSub);

  /* timestamp */ reader.readIdOptional(6);
  /* moveId   */ reader.readIdOptional(7);

  // Tag index 8, type Byte4: optional RGBA colour override.
  // Added in newer firmware for highlight/shader colours (green, cyan, etc.)
  // that all share colour ID 9 (HIGHLIGHT) in the base format.
  const rgbaOverride = reader.readIntOptional(8);

  const pen = penTypeFromId(penId);
  const penColour = penColourFromId(colourId);
  let colour = resolveColour(penColour);

  if (rgbaOverride !== null) {
    // Stored as BGRA in a little-endian uint32
    const b = rgbaOverride & 0xff;
    const g = (rgbaOverride >>> 8) & 0xff;
    const r = (rgbaOverride >>> 16) & 0xff;
    const a = (rgbaOverride >>> 24) & 0xff;
    colour = { r, g, b, a };
  }

  return {
    type: 'stroke',
    pen,
    colour,
    penColour,
    thicknessScale,
    points,
  };
}

// ---------------------------------------------------------------------------
// Glyph range parsing
// ---------------------------------------------------------------------------

function parseGlyphRange(reader: TaggedBlockReader, stream: DataStream): RmHighlight {
  /* start  */ reader.readIntOptional(2);
  /* length */ reader.readIntOptional(3);
  const colourId = reader.readInt(4);
  const text = reader.readString(5);

  const rectsSub = reader.readSubblock(6);
  // Read numRects as a varuint directly from the underlying stream
  const numRects = stream.readVaruint();
  const rectangles: RmRectangle[] = [];
  for (let i = 0; i < numRects; i++) {
    const x = stream.readFloat64();
    const y = stream.readFloat64();
    const width = stream.readFloat64();
    const height = stream.readFloat64();
    rectangles.push({ x, y, width, height });
  }
  reader.endSubblock(rectsSub);

  // Optional fields added in newer firmware (tags 7-10)
  reader.readIdOptional(7);
  reader.readIdOptional(8);
  reader.readByteOptional(9);

  // Tag index 10, type Byte4: optional RGBA colour override
  const rgbaOverride = reader.readIntOptional(10);

  const penColour = penColourFromId(colourId);
  let colour = resolveColour(penColour);

  if (rgbaOverride !== null) {
    // BGRA byte order (same as stroke colour override)
    const b = rgbaOverride & 0xff;
    const g = (rgbaOverride >>> 8) & 0xff;
    const r = (rgbaOverride >>> 16) & 0xff;
    colour = { r, g, b };
  }

  return {
    type: 'highlight',
    colour,
    rectangles,
    text,
  };
}

// ---------------------------------------------------------------------------
// Root text block parsing
// ---------------------------------------------------------------------------

function parseRootTextBlock(reader: TaggedBlockReader, stream: DataStream): RootTextData {
  const blockId = reader.readId(1);

  const outerSub = reader.readSubblock(2);

  // subblock(1) → subblock(1) → items
  const itemsOuter = reader.readSubblock(1);
  const itemsInner = reader.readSubblock(1);
  const numItems = stream.readVaruint();
  const items = new CrdtSequence<string | number>();

  for (let i = 0; i < numItems; i++) {
    const itemSub = reader.readSubblock(0);
    const itemId = reader.readId(2);
    const leftId = reader.readId(3);
    const rightId = reader.readId(4);
    const deletedLength = reader.readInt(5);

    let value: string | number = '';
    if (deletedLength > 0) {
      value = ''; // tombstoned item
    } else if (reader.hasSubblock(6)) {
      const { text, format } = reader.readStringWithFormat(6);
      // Format codes (bold=1, unbold=2, italic=3, unitalic=4, etc.)
      // are stored as numbers instead of text strings
      value = format !== null ? format : text;
    }

    reader.endSubblock(itemSub);

    const seqItem: CrdtSequenceItem<string | number> = {
      itemId,
      leftId,
      rightId,
      deletedLength,
      value,
    };
    items.add(seqItem);
  }

  reader.endSubblock(itemsInner);
  reader.endSubblock(itemsOuter);

  // subblock(2) → subblock(1) → formats
  const stylesOuter = reader.readSubblock(2);
  const stylesInner = reader.readSubblock(1);
  const numFormats = stream.readVaruint();
  const styles = new Map<string, LwwValue<number>>();

  for (let i = 0; i < numFormats; i++) {
    const formatId = readCrdtId(stream);
    const timestamp = reader.readId(1);
    const formatSub = reader.readSubblock(2);
    /* always 17 */ stream.readUint8();
    const formatCode = stream.readUint8();
    reader.endSubblock(formatSub);

    styles.set(crdtKey(formatId), { timestamp, value: formatCode });
  }

  reader.endSubblock(stylesInner);
  reader.endSubblock(stylesOuter);

  reader.endSubblock(outerSub);

  const posSub = reader.readSubblock(3);
  const posX = stream.readFloat64();
  const posY = stream.readFloat64();
  reader.endSubblock(posSub);

  const width = reader.readFloat(4);

  return { blockId, items, styles, posX, posY, width };
}

// ---------------------------------------------------------------------------
// Main parser
// ---------------------------------------------------------------------------

export function parseV6(data: Uint8Array): RmDocument {
  const stream = new DataStream(data);
  // Skip the 44-byte header
  stream.seek(43);

  // Expose the stream via the reader for subblock content access
  const reader = new TaggedBlockReader(stream);

  // Initialise scene tree
  const rootNodeId: CrdtId = { part1: 0, part2: 1 };
  const nodes = new Map<string, TreeNodeInfo>();
  const sceneTreeParents = new Map<string, CrdtId>(); // nodeId → parentId
  const rootText: RootTextData[] = [];

  const rootNode: TreeNodeInfo = {
    nodeId: rootNodeId,
    label: null,
    visible: null,
    anchorId: null,
    anchorOriginX: null,
    children: new CrdtSequence(),
  };
  nodes.set(crdtKey(rootNodeId), rootNode);

  // Read all blocks
  for (;;) {
    const block = reader.readBlock();
    if (block === null) break;

    const { info, end } = block;

    try {
      switch (info.blockType) {
        case BLOCK_SCENE_TREE: {
          /* treeId    */ reader.readId(1);
          const nodeId = reader.readId(2);
          /* isUpdate  */ reader.readBool(3);
          const parentSub = reader.readSubblock(4);
          const parentId = reader.readId(1);
          reader.endSubblock(parentSub);

          // Register node if not already present
          const key = crdtKey(nodeId);
          if (!nodes.has(key)) {
            nodes.set(key, {
              nodeId,
              label: null,
              visible: null,
              anchorId: null,
              anchorOriginX: null,
              children: new CrdtSequence(),
            });
          }
          sceneTreeParents.set(key, parentId);
          break;
        }

        case BLOCK_TREE_NODE: {
          const nodeId = reader.readId(1);
          const label = reader.readLwwString(2);
          const visible = reader.readLwwBool(3);

          let anchorId: LwwValue<CrdtId> | null = null;
          let anchorOriginX: LwwValue<number> | null = null;

          if (reader.hasSubblock(7)) {
            anchorId = reader.readLwwId(7);
          }
          if (reader.hasSubblock(8)) {
            /* anchorType */ reader.readLwwByte(8);
          }
          if (reader.hasSubblock(9)) {
            /* anchorThreshold */ reader.readLwwFloat(9);
          }
          if (reader.hasSubblock(10)) {
            anchorOriginX = reader.readLwwFloat(10);
          }

          const key = crdtKey(nodeId);
          if (!nodes.has(key)) {
            nodes.set(key, {
              nodeId,
              label: null,
              visible: null,
              anchorId: null,
              anchorOriginX: null,
              children: new CrdtSequence(),
            });
          }
          const node = nodes.get(key)!;
          node.label = label;
          node.visible = visible;
          node.anchorId = anchorId;
          node.anchorOriginX = anchorOriginX;
          break;
        }

        case BLOCK_SCENE_LINE_ITEM: {
          const parentId = reader.readId(1);
          const itemId = reader.readId(2);
          const leftId = reader.readId(3);
          const rightId = reader.readId(4);
          const deletedLength = reader.readInt(5);

          let sceneItem: SceneItem | null = null;

          if (reader.hasSubblock(6)) {
            const itemSub = reader.readSubblock(6);
            /* item_type */ stream.readUint8();
            const stroke = parseLine(reader, stream, info.currentVersion);
            reader.endSubblock(itemSub);
            sceneItem = { kind: 'line', stroke };
          }

          if (sceneItem !== null) {
            const parentKey = crdtKey(parentId);
            const parentNode = nodes.get(parentKey);
            if (parentNode) {
              const seqItem: CrdtSequenceItem<SceneItem> = {
                itemId,
                leftId,
                rightId,
                deletedLength,
                value: sceneItem,
              };
              try {
                parentNode.children.add(seqItem);
              } catch {
                // Duplicate — skip
              }
            }
          }
          break;
        }

        case BLOCK_SCENE_GROUP_ITEM: {
          const parentId = reader.readId(1);
          const itemId = reader.readId(2);
          const leftId = reader.readId(3);
          const rightId = reader.readId(4);
          const deletedLength = reader.readInt(5);

          let nodeRef: CrdtId | null = null;
          if (reader.hasSubblock(6)) {
            const itemSub = reader.readSubblock(6);
            /* item_type */ stream.readUint8();
            nodeRef = reader.readId(2);
            reader.endSubblock(itemSub);
          }

          if (nodeRef !== null) {
            const parentKey = crdtKey(parentId);
            const parentNode = nodes.get(parentKey);
            if (parentNode) {
              const sceneItem: SceneItem = { kind: 'group', nodeRef };
              const seqItem: CrdtSequenceItem<SceneItem> = {
                itemId,
                leftId,
                rightId,
                deletedLength,
                value: sceneItem,
              };
              try {
                parentNode.children.add(seqItem);
              } catch {
                // Duplicate — skip
              }
            }
          }
          break;
        }

        case BLOCK_SCENE_GLYPH_ITEM: {
          const parentId = reader.readId(1);
          const itemId = reader.readId(2);
          const leftId = reader.readId(3);
          const rightId = reader.readId(4);
          const deletedLength = reader.readInt(5);

          let highlight: RmHighlight | null = null;
          if (reader.hasSubblock(6)) {
            const itemSub = reader.readSubblock(6);
            /* item_type */ stream.readUint8();
            highlight = parseGlyphRange(reader, stream);
            reader.endSubblock(itemSub);
          }

          if (highlight !== null) {
            const parentKey = crdtKey(parentId);
            const parentNode = nodes.get(parentKey);
            if (parentNode) {
              const sceneItem: SceneItem = { kind: 'glyph', highlight };
              const seqItem: CrdtSequenceItem<SceneItem> = {
                itemId,
                leftId,
                rightId,
                deletedLength,
                value: sceneItem,
              };
              try {
                parentNode.children.add(seqItem);
              } catch {
                // Duplicate — skip
              }
            }
          }
          break;
        }

        case BLOCK_ROOT_TEXT: {
          try {
            const rtData = parseRootTextBlock(reader, stream);
            rootText.push(rtData);
          } catch {
            // Malformed root text — skip
          }
          break;
        }

        case BLOCK_MIGRATION_INFO:
        case BLOCK_SCENE_TEXT_ITEM:
        case BLOCK_SCENE_TOMBSTONE_ITEM:
        case BLOCK_AUTHOR_IDS:
        case BLOCK_PAGE_INFO:
        case BLOCK_SCENE_INFO:
        default:
          // Unknown or unhandled block — skip
          break;
      }
    } catch {
      // Parse error in block — skip and continue
    }

    end();
  }

  // -------------------------------------------------------------------------
  // Convert tree to RmDocument
  // -------------------------------------------------------------------------

  function convertNode(node: TreeNodeInfo): RmItem[] {
    const items: RmItem[] = [];
    const children = node.children.sequenceItems();

    for (const seqItem of children) {
      if (seqItem.deletedLength > 0) continue; // tombstoned

      const child = seqItem.value;

      if (child.kind === 'line') {
        items.push(child.stroke);
      } else if (child.kind === 'glyph') {
        items.push(child.highlight);
      } else if (child.kind === 'group') {
        const childNodeKey = crdtKey(child.nodeRef);
        const childNode = nodes.get(childNodeKey);
        if (childNode) {
          const groupItems = convertNode(childNode);
          const group: RmGroup = {
            type: 'group',
            items: groupItems,
          };
          if (childNode.anchorId) {
            group.anchorId = crdtKey(childNode.anchorId.value);
          }
          if (childNode.anchorOriginX) {
            group.anchorOriginX = childNode.anchorOriginX.value;
          }
          items.push(group);
        }
      }
    }

    return items;
  }

  // Root's direct children (group items) become layers
  const layers: RmLayer[] = [];
  const rootNodeInfo = nodes.get(crdtKey(rootNodeId));

  if (rootNodeInfo) {
    const layerSeqItems = rootNodeInfo.children.sequenceItems();
    let layerIndex = 0;

    for (const seqItem of layerSeqItems) {
      if (seqItem.deletedLength > 0) continue;

      const child = seqItem.value;
      if (child.kind === 'group') {
        const layerNodeKey = crdtKey(child.nodeRef);
        const layerNode = nodes.get(layerNodeKey);
        if (layerNode) {
          const layerItems = convertNode(layerNode);
          const isVisible = layerNode.visible?.value ?? true;
          const layerId = layerNode.label?.value ?? `layer-${layerIndex}`;
          layers.push({
            id: layerId,
            visible: isVisible,
            items: layerItems,
          });
          layerIndex++;
        }
      }
    }
  }

  // Root text and anchor positions
  let pageRootText = undefined;
  let anchorPositions: Map<string, number> | undefined = undefined;
  if (rootText.length > 0) {
    const rt = rootText[0]!;
    try {
      const result = parseTextDocument(rt.items, rt.styles, rt.posX, rt.posY, rt.width);
      pageRootText = result.text;
      anchorPositions = result.anchorPositions;
    } catch {
      // Text parse failed — skip
    }
  }

  const page: RmPage = { layers };
  if (pageRootText !== undefined) {
    page.rootText = pageRootText;
  }
  if (anchorPositions !== undefined) {
    page._anchorPositions = anchorPositions;
  }

  return {
    version: 6,
    pages: [page],
  };
}
