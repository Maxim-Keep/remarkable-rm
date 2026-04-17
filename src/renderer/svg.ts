import type {
  RmDocument,
  RmItem,
  RmStroke,
  RmText,
  RmGroup,
  RmHighlight,
  RenderOptions,
} from '../types.js';
import { createPen } from './pens.js';
import { scale, getBoundingBox, getAllItems } from './layout.js';

// Base64 encoding for font embedding
function uint8ArrayToBase64(bytes: Uint8Array): string {
  // Works in both Node.js and browsers
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  // Node.js fallback
  return Buffer.from(bytes).toString('base64');
}

// Bundled font loader: returns null if not available (e.g. browser without font data)
let _bundledFont: Uint8Array | null | undefined;
function getBundledFont(): Uint8Array | null {
  if (_bundledFont !== undefined) return _bundledFont;
  try {
    // Lazy require so bundlers producing browser output never see 'fs'/'path'.
    const req = typeof require === 'function' ? require : null;
    if (!req) {
      _bundledFont = null;
      return null;
    }
    const { readFileSync } = req('fs') as typeof import('fs');
    const { resolve } = req('path') as typeof import('path');
    const fontPath = resolve(__dirname, '..', 'fonts', 'NotoSans-Regular.ttf');
    _bundledFont = new Uint8Array(readFileSync(fontPath));
    return _bundledFont;
  } catch {
    _bundledFont = null;
    return null;
  }
}

/** Map of paragraph text content → rendered position in screen coords (for highlight alignment) */
interface TextPosition {
  x: number;
  y: number;
}
type TextYMap = Map<string, TextPosition>;

// Line heights matching rmscene (screen coordinates, 226 DPI)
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

const TEXT_TOP_Y_OFFSET = -88;

function escapeXmlContent(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeXmlAttr(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderStroke(stroke: RmStroke): string {
  if (stroke.points.length === 0) return '';

  const pen = createPen(stroke.pen, stroke.colour, stroke.thicknessScale);
  const parts: string[] = [];

  let lastX = -1;
  let lastY = -1;
  let lastSegmentWidth = 0;
  let segmentWidth = 0;
  let currentPoints = '';

  for (let i = 0; i < stroke.points.length; i++) {
    const point = stroke.points[i]!;
    const xPos = point.x;
    const yPos = point.y;

    if (i % pen.segmentLength === 0) {
      // End previous segment if there was one
      if (lastX !== -1) {
        parts.push(`${currentPoints}"/>`);
      }

      // Calculate segment attributes from this point
      const colour = pen.getSegmentColour(
        point.speed,
        point.direction,
        point.width,
        point.pressure,
        lastSegmentWidth,
      );
      segmentWidth = pen.getSegmentWidth(
        point.speed,
        point.direction,
        point.width,
        point.pressure,
        lastSegmentWidth,
      );
      let opacity = pen.getSegmentOpacity(
        point.speed,
        point.direction,
        point.width,
        point.pressure,
        lastSegmentWidth,
      );

      // If the stroke has an RGBA alpha < 255, use it as opacity override.
      // Alpha=255 means "colour is fully defined" — keep the pen's natural opacity.
      // Alpha<255 (e.g. shader alpha=64) means "render at this transparency".
      if (stroke.colour.a !== undefined && stroke.colour.a < 255) {
        opacity = stroke.colour.a / 255;
      }

      const r = Math.round(colour.r);
      const g = Math.round(colour.g);
      const b = Math.round(colour.b);

      const svgWidth = scale(segmentWidth).toFixed(3);
      currentPoints =
        `<polyline style="fill:none; stroke:rgb(${r},${g},${b}); stroke-width:${svgWidth}; opacity:${opacity}" ` +
        `stroke-linecap="${pen.strokeLinecap}" ` +
        `points="`;

      // Join from previous segment's last point
      if (lastX !== -1) {
        currentPoints += `${scale(lastX).toFixed(3)},${scale(lastY).toFixed(3)} `;
      }
    }

    lastX = xPos;
    lastY = yPos;
    lastSegmentWidth = segmentWidth;

    currentPoints += `${scale(xPos).toFixed(3)},${scale(yPos).toFixed(3)} `;
  }

  // End final segment
  if (stroke.points.length > 0) {
    parts.push(`${currentPoints}"/>`);
  }

  return parts.join('\n');
}

// Prefixes that the reMarkable tablet renders automatically for paragraph styles
const STYLE_PREFIXES: Record<string, string> = {
  bullet: '\u2022 ',
  bullet2: '\u2022 ',
  checkbox: '\u2610 ',
  'checkbox-checked': '\u2611 ',
};

function renderText(text: RmText, textYMap?: TextYMap, fontFamily?: string): string {
  const sansFont = fontFamily ?? 'sans-serif';
  const serifFont = fontFamily ? `${fontFamily}, serif` : 'serif';
  const lines: string[] = [];
  lines.push('<g class="root-text" style="display:inline">');

  // Accumulate Y in screen coordinates (unscaled), scale at output
  let yOffset = TEXT_TOP_Y_OFFSET;
  let numberedCounter = 0;

  for (const para of text.paragraphs) {
    const lineHeight = LINE_HEIGHTS[para.style] ?? 70;
    yOffset += lineHeight;

    let prefix: string;
    if (para.style === 'numbered') {
      numberedCounter++;
      prefix = `${numberedCounter}. `;
    } else {
      numberedCounter = 0;
      prefix = STYLE_PREFIXES[para.style] ?? '';
    }
    const rawText = para.spans.map((s) => s.text).join('');

    // Build content with inline formatting via tspan elements
    let content = prefix ? escapeXmlContent(prefix) : '';
    const hasFormatting = para.spans.some((s) => s.bold || s.italic || s.strikethrough);
    if (hasFormatting) {
      for (const span of para.spans) {
        const attrs: string[] = [];
        if (span.bold) attrs.push('font-weight="bold"');
        if (span.italic) attrs.push('font-style="italic"');
        if (span.strikethrough) attrs.push('text-decoration="line-through"');
        if (attrs.length > 0) {
          content += `<tspan ${attrs.join(' ')}>${escapeXmlContent(span.text)}</tspan>`;
        } else {
          content += escapeXmlContent(span.text);
        }
      }
    } else {
      content += para.spans.map((s) => escapeXmlContent(s.text)).join('');
    }
    // Text at posX directly (matching rmscene)
    const x = scale(text.position.x).toFixed(3);
    const screenY = text.position.y + yOffset;
    const y = scale(screenY).toFixed(3);

    // Register position for highlight alignment
    if (textYMap && rawText.length > 0) {
      textYMap.set(rawText, { x: text.position.x, y: screenY });
    }

    if (content) {
      // Font sizes matching rmscene (7pt/14pt). These are SVG user units
      // which work correctly with the full-page-width viewBox.
      const plainFontSize = 10;
      const headingFontSize = 20;
      const fontSize = para.style === 'heading' ? headingFontSize : plainFontSize;
      const fontWeight = para.style === 'bold' ? 'bold' : 'normal';
      const ff = para.style === 'heading' ? serifFont : sansFont;
      // Checked checkboxes get strikethrough on the whole line (tablet convention)
      const textDecor = para.style === 'checkbox-checked' ? ' text-decoration="line-through"' : '';
      lines.push(
        `  <text x="${x}" y="${y}" font-size="${fontSize}" font-weight="${fontWeight}" font-family="${ff}"${textDecor}>${content}</text>`,
      );
    }
  }

  lines.push('</g>');
  return lines.join('\n');
}

function renderHighlight(highlight: RmHighlight, textYMap: TextYMap): string {
  const parts: string[] = [];
  const r = Math.round(highlight.colour.r);
  const g = Math.round(highlight.colour.g);
  const b = Math.round(highlight.colour.b);

  // Match highlight text to paragraphs and render one rect per matched paragraph.
  // The raw rect coordinates are from the tablet's layout and don't match ours.
  // Split the highlight text into words and find which paragraphs contain them.
  const matchedParas: TextPosition[] = [];
  for (const [paraText, pos] of textYMap) {
    // Check if this paragraph contains any part of the highlight text
    // or the highlight text contains this paragraph text
    if (
      highlight.text.includes(paraText) ||
      paraText.includes(highlight.text) ||
      highlight.text.split(/\s+/).some((word) => word.length > 2 && paraText.includes(word))
    ) {
      matchedParas.push(pos);
    }
  }

  for (const matched of matchedParas) {
    const rectX = matched.x;
    const rectY = matched.y - 35;
    const rectH = 45;
    // Use the width from the first raw rect as an approximation
    const rect = highlight.rectangles[0]!;

    const x = scale(rectX).toFixed(3);
    const y = scale(rectY).toFixed(3);
    const w = scale(rect.width).toFixed(3);
    const h = scale(rectH).toFixed(3);
    parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="rgb(${r},${g},${b})" opacity="0.8"/>`,
    );
  }

  return parts.join('\n');
}

function renderGroup(
  group: RmGroup,
  anchorPositions: Map<string, number>,
  textYMap: TextYMap,
): string {
  // Look up anchor position for this group
  let anchorX = 0;
  let anchorY = 0;
  if (group.anchorId !== undefined) {
    anchorX = group.anchorOriginX ?? 0;
    const yPos = anchorPositions.get(group.anchorId);
    if (yPos !== undefined) {
      anchorY = yPos;
    }
  }

  // Sort items: highlights/shaders first (behind), then other strokes on top.
  // This matches the tablet which renders highlights behind text and ink.
  const sortedItems = [...group.items].sort((a, b) => {
    const aBack = a.type === 'stroke' && (a.pen === 'highlighter' || a.pen === 'shader') ? 0 : 1;
    const bBack = b.type === 'stroke' && (b.pen === 'highlighter' || b.pen === 'shader') ? 0 : 1;
    return aBack - bBack;
  });
  const inner = sortedItems
    .map((item) => renderItem(item, anchorPositions, textYMap))
    .filter((s) => s.length > 0)
    .join('\n');
  return `<g transform="translate(${scale(anchorX).toFixed(3)}, ${scale(anchorY).toFixed(3)})">\n${inner}\n</g>`;
}

function renderItem(
  item: RmItem,
  anchorPositions: Map<string, number>,
  textYMap: TextYMap,
): string {
  switch (item.type) {
    case 'stroke':
      return renderStroke(item);
    case 'text':
      return renderText(item);
    case 'highlight':
      return renderHighlight(item, textYMap);
    case 'group':
      return renderGroup(item, anchorPositions, textYMap);
    default:
      return '';
  }
}

export function renderDocumentToSvg(doc: RmDocument, options?: RenderOptions): string {
  const allItems = getAllItems(doc);
  // Pass anchor positions so bounding box accounts for group translations
  const anchorPositions =
    doc.pages.length > 0
      ? (doc.pages[0]!._anchorPositions ?? new Map<string, number>())
      : new Map<string, number>();
  const bbox = getBoundingBox(allItems, anchorPositions);

  // Extend Y for text block
  for (const page of doc.pages) {
    if (page.rootText) {
      const t = page.rootText;
      let yOffset = TEXT_TOP_Y_OFFSET;
      for (const para of t.paragraphs) {
        yOffset += LINE_HEIGHTS[para.style] ?? 70;
      }
      const textBottom = t.position.y + yOffset + 50;
      if (textBottom > bbox.maxY) bbox.maxY = textBottom;
    }
  }

  // rmscene uses (maxX - minX + 1) for width
  const viewMinX = scale(bbox.minX).toFixed(3);
  const viewMinY = scale(bbox.minY).toFixed(3);
  const viewWidth = scale(bbox.maxX - bbox.minX + 1).toFixed(3);
  const viewHeight = scale(bbox.maxY - bbox.minY + 1).toFixed(3);

  // Determine font family and optional embedding
  let fontFamily: string | undefined;
  let fontFaceCss = '';

  if (options?.embedFont || options?.fontData) {
    const fontBytes = options.fontData ?? getBundledFont();
    if (fontBytes) {
      const b64 = uint8ArrayToBase64(fontBytes);
      fontFamily = 'reMarkable';
      fontFaceCss =
        `<defs><style>@font-face { font-family: "reMarkable"; ` +
        `src: url("data:font/truetype;base64,${b64}") format("truetype"); }</style></defs>`;
    }
  }

  const lines: string[] = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${viewMinX} ${viewMinY} ${viewWidth} ${viewHeight}" overflow="visible">`,
  );

  if (fontFaceCss) {
    lines.push(fontFaceCss);
  }

  for (const page of doc.pages) {
    const anchorPositions = page._anchorPositions ?? new Map<string, number>();
    const textYMap: TextYMap = new Map();

    // Pre-render text to populate textYMap (for highlight alignment)
    // but don't add to output yet - it renders AFTER layers so
    // highlight rects appear behind text.
    let textSvg = '';
    if (page.rootText) {
      textSvg = renderText(page.rootText, textYMap, fontFamily);
    }

    for (const layer of page.layers) {
      if (!layer.visible) continue;

      const layerId = escapeXmlAttr(layer.id);
      lines.push(`<g id="${layerId}">`);

      // Render highlights first (behind), then other items on top
      const sortedLayerItems = [...layer.items].sort((a, _b) => {
        return a.type === 'highlight' ? -1 : 0;
      });
      for (const item of sortedLayerItems) {
        const rendered = renderItem(item, anchorPositions, textYMap);
        if (rendered.length > 0) {
          lines.push(rendered);
        }
      }

      lines.push('</g>');
    }

    if (textSvg) {
      lines.push(textSvg);
    }
  }

  lines.push('</svg>');
  return lines.join('\n');
}
