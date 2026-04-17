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

export { parse, renderToSvg } from './browser.js';

import type { RmDocument, RenderOptions } from './types.js';
import { renderToSvg } from './browser.js';

// Shared rasterisation helper
async function rasterise(
  input: Uint8Array | RmDocument,
  options?: RenderOptions,
): Promise<{ pixels: Uint8Array; width: number; height: number; asPng: () => Buffer }> {
  const { Resvg } = await import('@resvg/resvg-js');

  const svg = renderToSvg(input, options);
  const targetWidth = options?.width ?? 1404;
  const background = options?.background ?? 'white';

  const fontFiles: string[] = [];
  try {
    const path = await import('path');
    const fontsDir = path.resolve(__dirname, '..', 'fonts');
    for (const name of [
      'NotoSans-Regular.ttf',
      'NotoSans-Bold.ttf',
      'NotoSans-Italic.ttf',
      'NotoSans-BoldItalic.ttf',
    ]) {
      fontFiles.push(path.join(fontsDir, name));
    }
  } catch {
    // Font files not available (browser environment)
  }

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width' as const, value: targetWidth },
    background,
    font: {
      fontFiles,
      defaultFontFamily: 'Noto Sans',
    },
  });

  const rendered = resvg.render();
  return {
    pixels: new Uint8Array(rendered.pixels),
    width: rendered.width,
    height: rendered.height,
    asPng: () => rendered.asPng(),
  };
}

/**
 * Render to PNG. Requires `@resvg/resvg-js` as a peer dependency.
 *
 * Uses the bundled Noto Sans font for accurate text rendering.
 */
export async function renderToPng(
  input: Uint8Array | RmDocument,
  options?: RenderOptions,
): Promise<Uint8Array> {
  const rendered = await rasterise(input, options);
  return new Uint8Array(rendered.asPng());
}

/**
 * Render to JPEG. Requires `@resvg/resvg-js` and `sharp` as peer dependencies.
 *
 * Uses the bundled Noto Sans font for accurate text rendering.
 * Produces smaller files than PNG at the cost of lossy compression.
 */
export async function renderToJpeg(
  input: Uint8Array | RmDocument,
  options?: RenderOptions & { quality?: number },
): Promise<Uint8Array> {
  const rendered = await rasterise(input, options);
  const pngBuffer = rendered.asPng();

  const sharp = (await import('sharp')).default;
  const jpegBuffer = await sharp(pngBuffer)
    .jpeg({ quality: options?.quality ?? 85 })
    .toBuffer();

  return new Uint8Array(jpegBuffer);
}
