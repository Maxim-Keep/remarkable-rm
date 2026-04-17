import type { RmText, RmParagraph, RmTextSpan, ParagraphStyle } from '../../types.js';
import type { CrdtId, LwwValue } from './block-reader.js';
import { CrdtSequence } from './crdt.js';
import type { CrdtSequenceItem } from './crdt.js';

// ---------------------------------------------------------------------------
// Style code → ParagraphStyle mapping
// ---------------------------------------------------------------------------

const STYLE_CODE_MAP: Record<number, ParagraphStyle> = {
  0: 'plain',
  1: 'plain',
  2: 'heading',
  3: 'bold',
  4: 'bullet',
  5: 'bullet2',
  6: 'checkbox',
  7: 'checkbox-checked',
  10: 'numbered',
};

function styleFromCode(code: number): ParagraphStyle {
  return STYLE_CODE_MAP[code] ?? 'plain';
}

// Line heights for anchor positioning (matching rmscene exactly).
// These control where handwriting groups are placed relative to text.
const LINE_HEIGHTS: Record<string, number> = {
  plain: 70,
  heading: 150,
  bold: 70,
  bullet: 35,
  bullet2: 35,
  checkbox: 35,
  'checkbox-checked': 35,
  numbered: 35,
};

const TEXT_TOP_Y = -88;

function crdtKey(id: CrdtId): string {
  return `${id.part1}:${id.part2}`;
}

// ---------------------------------------------------------------------------
// Expand multi-character CRDT items to single characters with explicit IDs
// ---------------------------------------------------------------------------

function expandTextItems(
  items: CrdtSequenceItem<string | number>[],
): CrdtSequenceItem<string | number>[] {
  const expanded: CrdtSequenceItem<string | number>[] = [];

  for (const item of items) {
    if (item.deletedLength > 0) {
      // Expand tombstones to individual entries
      for (let i = 0; i < item.deletedLength; i++) {
        expanded.push({
          itemId: { part1: item.itemId.part1, part2: item.itemId.part2 + i },
          leftId:
            i === 0 ? item.leftId : { part1: item.itemId.part1, part2: item.itemId.part2 + i - 1 },
          rightId:
            i === item.deletedLength - 1
              ? item.rightId
              : { part1: item.itemId.part1, part2: item.itemId.part2 + i + 1 },
          deletedLength: 1,
          value: '',
        });
      }
    } else if (typeof item.value === 'number') {
      // Formatting code — keep as-is
      expanded.push(item);
    } else if (typeof item.value === 'string' && item.value.length > 0) {
      const chars = item.value;
      let leftId = item.leftId;
      for (let i = 0; i < chars.length; i++) {
        const itemId = { part1: item.itemId.part1, part2: item.itemId.part2 + i };
        const rightId =
          i === chars.length - 1
            ? item.rightId
            : { part1: item.itemId.part1, part2: item.itemId.part2 + i + 1 };
        expanded.push({
          itemId,
          leftId,
          rightId,
          deletedLength: 0,
          value: chars[i]!,
        });
        leftId = itemId;
      }
    }
  }
  return expanded;
}

// ---------------------------------------------------------------------------
// Parse text document and build anchor position map
// ---------------------------------------------------------------------------

export interface TextParseResult {
  text: RmText;
  anchorPositions: Map<string, number>;
}

export function parseTextDocument(
  items: CrdtSequence<string | number>,
  styles: Map<string, LwwValue<number>>,
  posX: number,
  posY: number,
  width: number,
): TextParseResult {
  // Expand to single characters with proper CRDT ordering
  const charItems = new CrdtSequence(expandTextItems(items.sequenceItems()));
  const keys = charItems.keys();

  // Build anchor position map
  const anchorPositions = new Map<string, number>();

  // Top-of-page anchor: before text starts
  anchorPositions.set('0:281474976710654', posY + TEXT_TOP_Y); // 0xFFFFFFFFFFFE

  const paragraphs: RmParagraph[] = [];
  let yPos = posY + TEXT_TOP_Y;

  // Process paragraphs matching the Python rmscene TextDocument model:
  // Each paragraph starts with a newline (popped) followed by content until
  // the next newline. The newline's CRDT ID is the paragraph's start_id,
  // used to look up the paragraph style.
  let idx = 0;

  while (idx < keys.length) {
    let startId: CrdtId;

    // Pop leading newline (if present) as this paragraph's start ID
    const firstValue = charItems.get(keys[idx]!);
    if (firstValue === '\n') {
      startId = keys[idx]!;
      anchorPositions.set(crdtKey(startId), yPos);
      idx++;
    } else {
      // No leading newline — first paragraph uses END_MARKER
      startId = { part1: 0, part2: 0 };
    }

    // Collect content characters with inline formatting until next newline.
    // Formatting codes: 1=bold-on, 2=bold-off, 3=italic-on, 4=italic-off,
    // 5=strikethrough-on, 6=strikethrough-off (inferred from tablet behaviour)
    const spans: RmTextSpan[] = [];
    let currentText = '';
    let bold = false;
    let italic = false;
    let strikethrough = false;

    function flushSpan() {
      if (currentText.length > 0) {
        const span: RmTextSpan = { text: currentText };
        if (bold) span.bold = true;
        if (italic) span.italic = true;
        if (strikethrough) span.strikethrough = true;
        spans.push(span);
        currentText = '';
      }
    }

    while (idx < keys.length) {
      const value = charItems.get(keys[idx]!);
      if (value === '\n') break; // Next paragraph boundary
      if (typeof value === 'number') {
        // Formatting code: flush current span, apply new style
        flushSpan();
        switch (value) {
          case 1:
            bold = true;
            break;
          case 2:
            bold = false;
            break;
          case 3:
            italic = true;
            break;
          case 4:
            italic = false;
            break;
          case 5:
            strikethrough = true;
            break;
          case 6:
            strikethrough = false;
            break;
        }
      } else if (typeof value === 'string') {
        currentText += value;
        anchorPositions.set(crdtKey(keys[idx]!), yPos);
      }
      idx++;
    }
    flushSpan();

    // Look up style
    const styleKey = crdtKey(startId);
    const styleLww = styles.get(styleKey);
    const style = styleLww ? styleFromCode(styleLww.value) : 'plain';

    // Register anchor and accumulate line height.
    // Accumulate Y using rmscene line heights for correct anchor positioning
    anchorPositions.set(styleKey, yPos);
    yPos += LINE_HEIGHTS[style] ?? 70;

    paragraphs.push({ style, spans });
  }

  // Bottom-of-page anchor: after all text content
  anchorPositions.set('0:281474976710655', yPos); // 0xFFFFFFFFFFFF

  const text: RmText = {
    type: 'text',
    paragraphs,
    position: { x: posX, y: posY },
    width,
  };

  return { text, anchorPositions };
}
