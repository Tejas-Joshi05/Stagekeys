import { Rectangle, Texture } from 'pixi.js';

/** Light to heavy, the same 25-step ramp the website uses. Index 0 is empty. */
export const RAMP = " .'`,-:;~+=<>*ixo%S&#8@MW";
export const RAMP_MAX = RAMP.length - 1;

/** The font size glyphs are drawn at inside the atlas. Particles scale from this. */
export const ATLAS_FONT_PX = 48;

export interface GlyphAtlas {
  /** The whole sheet. Every glyph texture shares its source, which a ParticleContainer requires. */
  sheet: Texture;
  /** One texture per character of `chars`, then one per character of `blocks`, in order. */
  glyphs: Texture[];
  destroy(): void;
}

/**
 * Draws each character once, white, into a canvas sheet. Tinted per particle,
 * so one sheet serves both inks. Returns null without a DOM (unit tests).
 *
 * `blocks` are characters drawn as blocks: bold, and stretched so their ink
 * fills a whole cell. A run of them reads as one dark shape (a QR module, from
 * the back of a room) while each is still a letter up close.
 */
export function createGlyphAtlas(
  chars: string,
  fontFamily: string,
  weight = 500,
  blocks = '',
): GlyphAtlas | null {
  if (typeof document === 'undefined') return null;
  const all = [...chars, ...blocks];
  const plain = [...chars].length;
  const slot = Math.ceil(ATLAS_FONT_PX * 1.25);
  const perRow = 8;
  const rows = Math.ceil(all.length / perRow);
  const canvas = document.createElement('canvas');
  canvas.width = slot * perRow;
  canvas.height = slot * rows;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const font = (w: number): string =>
    `${w} ${ATLAS_FONT_PX}px "${fontFamily}", "JetBrains Mono Variable", monospace`;
  g.font = font(weight);
  all.forEach((ch, i) => {
    const cx = (i % perRow) * slot + slot / 2;
    const cy = Math.floor(i / perRow) * slot + slot / 2;
    if (i < plain) {
      g.fillText(ch, cx, cy);
      return;
    }
    drawBlock(g, ch, cx, cy, font(800));
  });
  g.font = font(weight);

  const sheet = Texture.from(canvas);
  const glyphs = all.map(
    (_, i) =>
      new Texture({
        source: sheet.source,
        frame: new Rectangle((i % perRow) * slot, Math.floor(i / perRow) * slot, slot, slot),
      }),
  );
  return {
    sheet,
    glyphs,
    destroy() {
      for (const glyph of glyphs) glyph.destroy(false);
      sheet.destroy(true);
    },
  };
}

/** Not a character: a filled square, for the parts of a QR code a phone finds it by. */
export const SOLID = '\u2588';

/** How much a block character is thickened, as a share of the font size. */
const BLOCK_STROKE = 0.16;

/** Draws `ch` so its ink exactly fills the cell-sized square centred on (cx, cy). */
function drawBlock(
  g: CanvasRenderingContext2D,
  ch: string,
  cx: number,
  cy: number,
  font: string,
): void {
  const half = ATLAS_FONT_PX / 2;
  if (ch === SOLID) {
    g.fillRect(cx - half, cy - half, ATLAS_FONT_PX, ATLAS_FONT_PX);
    return;
  }
  g.save();
  g.font = font;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  // Thickened with a stroke, so the character carries enough ink to read as a dark block.
  const stroke = BLOCK_STROKE * ATLAS_FONT_PX;
  const m = g.measureText(ch);
  const left = m.actualBoundingBoxLeft + stroke / 2;
  const top = m.actualBoundingBoxAscent + stroke / 2;
  const w = left + m.actualBoundingBoxRight + stroke / 2;
  const h = top + m.actualBoundingBoxDescent + stroke / 2;
  if (w > stroke && h > stroke) {
    g.translate(cx - half, cy - half);
    g.scale(ATLAS_FONT_PX / w, ATLAS_FONT_PX / h);
    g.strokeStyle = g.fillStyle;
    g.lineWidth = stroke;
    g.lineJoin = 'round';
    g.fillText(ch, left, top);
    g.strokeText(ch, left, top);
  } else {
    g.fillRect(cx - half, cy - half, ATLAS_FONT_PX, ATLAS_FONT_PX);
  }
  g.restore();
}

/** Cheap deterministic noise in 0..1, as on the website. */
export function hash(a: number, b: number, c: number): number {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Ink darkness (0 white .. 1 full ink) to a ramp index, 0 meaning no glyph.
 * A steep S-curve applied twice: darks go dense, highlights stay sparse, little
 * mush in between. `boost` thickens the ink (held keys).
 */
export function inkToGlyph(darkness: number, noise: number, boost = 0): number {
  if (darkness < 0.1) return 0;
  let e = (darkness - 0.12) / 0.74;
  e = e < 0 ? 0 : e > 1 ? 1 : e;
  e = e * e * (3 - 2 * e);
  e = 0.35 * e + 0.65 * e * e * (3 - 2 * e);
  let d = 0.03 + 0.97 * e + boost;
  d += (noise - 0.5) * 0.04;
  const ix = Math.round(d * RAMP_MAX);
  return ix < 1 ? 1 : ix > RAMP_MAX ? RAMP_MAX : ix;
}

const shared = new Map<string, GlyphAtlas | null>();

/**
 * One atlas per character set and font for the whole app. It is tiny, every
 * renderer can draw from it, and keeping it alive means no instance ever
 * destroys a texture another one (or the GPU batch) is still using.
 */
export function sharedGlyphAtlas(
  chars: string,
  fontFamily: string,
  weight = 500,
  blocks = '',
): GlyphAtlas | null {
  const key = `${chars}|${blocks}|${fontFamily}|${weight}`;
  if (!shared.has(key)) shared.set(key, createGlyphAtlas(chars, fontFamily, weight, blocks));
  return shared.get(key) ?? null;
}
