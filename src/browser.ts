export type {
  RmDocument,
  RmPage,
  RmLayer,
  RmItem,
  RmStroke,
  RmPoint,
  RmText,
  RmGroup,
  RmHighlight,
  RmParagraph,
  RmTextSpan,
  RmRectangle,
  RmColour,
  PenType,
  PenColour,
  ParagraphStyle,
  RenderOptions,
} from './types.js';

import type { RmDocument, RenderOptions } from './types.js';
import { detectVersion } from './parser/detect.js';
import { parseV5 } from './parser/v5/parser.js';
import { parseV6 } from './parser/v6/parser.js';
import { renderDocumentToSvg } from './renderer/svg.js';

export function parse(data: Uint8Array): RmDocument {
  const version = detectVersion(data);
  if (version === 5) return parseV5(data);
  return parseV6(data);
}

export function renderToSvg(input: Uint8Array | RmDocument, options?: RenderOptions): string {
  const doc = input instanceof Uint8Array ? parse(input) : input;
  return renderDocumentToSvg(doc, options);
}
