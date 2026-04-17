export interface RmDocument {
  version: 5 | 6;
  pages: RmPage[];
}

export interface RmPage {
  layers: RmLayer[];
  rootText?: RmText;
  /** @internal Anchor position map for group placement (v6 only). */
  _anchorPositions?: Map<string, number>;
}

export interface RmLayer {
  id: string;
  visible: boolean;
  items: RmItem[];
}

export type RmItem = RmStroke | RmText | RmGroup | RmHighlight;

export interface RmStroke {
  type: 'stroke';
  pen: PenType;
  colour: RmColour;
  penColour: PenColour;
  thicknessScale: number;
  points: RmPoint[];
}

export interface RmPoint {
  x: number;
  y: number;
  pressure: number;
  speed: number;
  direction: number;
  width: number;
}

export interface RmText {
  type: 'text';
  paragraphs: RmParagraph[];
  position: { x: number; y: number };
  width: number;
}

export interface RmGroup {
  type: 'group';
  items: RmItem[];
  anchorId?: string;
  anchorOriginX?: number;
}

export interface RmHighlight {
  type: 'highlight';
  colour: RmColour;
  rectangles: RmRectangle[];
  text: string;
}

export interface RmParagraph {
  style: ParagraphStyle;
  spans: RmTextSpan[];
}

export interface RmTextSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strikethrough?: boolean;
}

export interface RmRectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RmColour {
  r: number;
  g: number;
  b: number;
  /** Optional alpha (0–255). When present, overrides the pen's default opacity. */
  a?: number;
}

export type PenType =
  | 'ballpoint'
  | 'fineliner'
  | 'highlighter'
  | 'eraser'
  | 'eraser-area'
  | 'paintbrush'
  | 'pencil'
  | 'mechanical-pencil'
  | 'marker'
  | 'calligraphy'
  | 'shader';

export type PenColour =
  | 'black'
  | 'grey'
  | 'white'
  | 'yellow'
  | 'green'
  | 'pink'
  | 'blue'
  | 'red'
  | 'grey-overlap'
  | 'highlight'
  | 'green-2'
  | 'cyan'
  | 'magenta'
  | 'yellow-2';

export type ParagraphStyle =
  | 'plain'
  | 'heading'
  | 'bold'
  | 'bullet'
  | 'bullet2'
  | 'checkbox'
  | 'checkbox-checked'
  | 'numbered';

export interface RenderOptions {
  /** Embed the Noto Sans font as base64 in the SVG. Makes the SVG self-contained. */
  embedFont?: boolean;
  /** Custom font data (TTF/OTF) to embed instead of the bundled Noto Sans. */
  fontData?: Uint8Array;
  /** Background colour for PNG/JPG output. Default: 'white'. */
  background?: string;
  /** Pixel width for PNG/JPG output. Default: 1404 (tablet screen width). */
  width?: number;
}
