import { Particle, ParticleContainer, type Texture } from 'pixi.js';
import { z } from 'zod';
import { SPECTRUM_BANDS } from '../../audio';
import { hexToNumber } from '../../shared/util';
import { defineAnimation, param } from '../define';
import { ATLAS_FONT_PX, sharedGlyphAtlas } from '../glyphs';

/*
 * The sound as printed type: a grid of glyphs where each column is a slice of
 * the spectrum, low on the left and high on the right, and each column fills
 * up as loud as that slice is. A rose copy sits a few pixels off, like a
 * second riso plate. Keys played on the keyboard lift their own column, so
 * playing along with a song shows on top of it.
 *
 * Every cell is a particle made once in setup; a frame only changes tints and
 * alphas, so the grid costs the same whether the music is quiet or loud.
 */

const GLYPHS = {
  riso: ' .:-=+*ixo%S#8@',
  blocks: ' ░░▒▒▓▓██',
  code: ' .,:;=+*<>{}[]#',
  dots: ' ..··•••●●●',
} as const;
type GlyphSet = keyof typeof GLYPHS;
const GLYPH_NAMES = Object.keys(GLYPHS) as [GlyphSet, ...GlyphSet[]];

const LOW_NOTE = 36;
const HIGH_NOTE = 96;
/** How fast a peak cap falls back, in rows per second. */
const PEAK_FALL = 9;
/** How long a peak cap waits before it falls, in seconds. */
const PEAK_HOLD = 0.35;
/** A key's lift fades over this many seconds after it is released. */
const KEY_RELEASE = 0.25;

const paramsSchema = z.object({
  columns: param.integer('Columns', 32, 8, 96),
  rows: param.integer('Rows', 14, 4, 40),
  glyphs: param.choice('Glyphs', GLYPH_NAMES, 'riso'),
  shape: param.choice(
    'Shape',
    ['bars from the bottom', 'mirrored from the middle'],
    'bars from the bottom',
  ),
  gain: param.number('Height', 1, 0.2, 3),
  peaks: param.boolean('Peak caps', true),
  keys: param.boolean('Keys lift their column', true),
  idle: param.boolean('Faint baseline when silent', true),
  colour: param.colour('Ink', '#4f4b2e'),
  shadow: param.colour('Second plate', '#d8a4af'),
  peakColour: param.colour('Peaks and keys', '#b97f8c'),
  offset: param.number('Plate offset (px)', 5, 0, 30, 1),
});
type Params = z.infer<typeof paramsSchema>;

interface Spectrum {
  cols: number;
  rows: number;
  ink: Particle[];
  shadow: Particle[];
  shadowLayer: ParticleContainer<Particle> | null;
  /** Shown height per column, in rows (fractional). */
  height: Float32Array;
  peak: Float32Array;
  peakAge: Float32Array;
  /** 0..1 lift from keys, per column. */
  lift: Float32Array;
  /** Fill and tint written into each cell last frame, so unchanged cells are skipped. */
  cellFill: Float32Array;
  cellTint: Float64Array;
}

/** Spectrum band (fractional) that column `col` of `cols` reads. Pure, for tests. */
export function bandForColumn(col: number, cols: number, bands = SPECTRUM_BANDS): number {
  if (cols <= 1) return 0;
  return (col / (cols - 1)) * (bands - 1);
}

/** Column a MIDI note lifts, or -1 when the note is outside the keyboard range shown. */
export function columnForNote(note: number, cols: number): number {
  if (note < LOW_NOTE || note > HIGH_NOTE) return -1;
  return Math.round(((note - LOW_NOTE) / (HIGH_NOTE - LOW_NOTE)) * (cols - 1));
}

function sample(spectrum: Float32Array, band: number): number {
  const i = Math.floor(band);
  const f = band - i;
  const a = spectrum[i] ?? 0;
  const b = spectrum[Math.min(spectrum.length - 1, i + 1)] ?? a;
  return a + (b - a) * f;
}

/** Draws the grid for the column heights in `s.height`. */
function paint(s: Spectrum, p: Params, silent: boolean): void {
  const ink = hexToNumber(p.colour);
  const hot = hexToNumber(p.peakColour);
  for (let col = 0; col < s.cols; col++) {
    const h = s.height[col] ?? 0;
    const peak = p.peaks ? Math.floor(s.peak[col] ?? 0) : -1;
    const lifted = (s.lift[col] ?? 0) > 0.05;
    for (let row = 0; row < s.rows; row++) {
      const k = col * s.rows + row;
      // 1 = solid, a fraction = the topmost, partly filled cell, 0 = empty.
      let v = h >= row + 1 ? 1 : h > row ? h - row : 0;
      let tint = lifted && v > 0 ? hot : ink;
      if (v <= 0 && row === peak && peak > 0) {
        v = 0.85;
        tint = hot;
      }
      if (v <= 0 && silent && p.idle && row === 0) v = 0.18;
      if (s.cellFill[k] === v && s.cellTint[k] === tint) continue;
      s.cellFill[k] = v;
      s.cellTint[k] = tint;
      const a = s.ink[k];
      const b = s.shadow[k];
      if (a) {
        a.alpha = v <= 0 ? 0 : 0.35 + 0.65 * v;
        a.tint = tint;
      }
      if (b) b.alpha = v <= 0 ? 0 : 0.8 * v;
    }
  }
}

function placeShadow(s: Spectrum, p: Params): void {
  if (!s.shadowLayer) return;
  s.shadowLayer.x = p.offset;
  s.shadowLayer.y = p.offset;
  const tint = hexToNumber(p.shadow);
  for (const particle of s.shadow) particle.tint = tint;
}

export const soundSpectrum = defineAnimation({
  id: 'sound-spectrum',
  name: 'Sound spectrum',
  summary: 'music and voice as columns of glyphs',
  category: 'sound',
  groups: [
    { title: 'Grid', params: ['columns', 'rows', 'glyphs', 'shape', 'gain'] },
    { title: 'Playing along', params: ['keys', 'peaks', 'idle'] },
    { title: 'Inks', params: ['colour', 'shadow', 'peakColour', 'offset'] },
  ],
  description:
    'The sound as printed type: each column is a slice of the spectrum, low on the left and high on the right, and fills up as loud as that slice is. It follows the slide music and the sound input. Keys you play lift their own column in the peak ink, so playing along shows over the song.',
  inputs: ['audio', 'heldNotes', 'velocity'],
  defaultSize: { width: 1600, height: 640 },
  params: paramsSchema,
  rebuildOn: ['columns', 'rows', 'glyphs', 'shape'],
  paramsFor: ({ dark }) =>
    dark ? { colour: '#efe6d8', shadow: '#d8a4af', peakColour: '#c1bc77' } : {},
  listensToSound: () => true,

  setup(ctx) {
    const p = ctx.params;
    const cols = p.columns;
    const rows = p.rows;
    const s: Spectrum = {
      cols,
      rows,
      ink: [],
      shadow: [],
      shadowLayer: null,
      height: new Float32Array(cols),
      peak: new Float32Array(cols),
      peakAge: new Float32Array(cols),
      lift: new Float32Array(cols),
      cellFill: new Float32Array(cols * rows).fill(-1),
      cellTint: new Float64Array(cols * rows),
    };
    const chars = GLYPHS[p.glyphs].trim() || '#';
    const atlas = sharedGlyphAtlas(chars, 'IBM Plex Mono', 600);
    if (!atlas || atlas.glyphs.length === 0) return s; // No DOM (unit tests).
    const cellW = ctx.width / cols;
    const cellH = ctx.height / rows;
    const scale = (Math.min(cellW / 0.62, cellH) * 0.95) / ATLAS_FONT_PX;
    const mirrored = p.shape === 'mirrored from the middle';
    const make = (): ParticleContainer<Particle> =>
      new ParticleContainer<Particle>({
        texture: atlas.sheet,
        dynamicProperties: {
          position: false,
          rotation: false,
          uvs: false,
          vertex: false,
          color: true,
        },
      });
    const shadowLayer = make();
    const inkLayer = make();
    const glyphFor = (row: number): Texture | undefined =>
      atlas.glyphs[
        Math.min(
          atlas.glyphs.length - 1,
          Math.floor((row / Math.max(1, rows - 1)) * atlas.glyphs.length),
        )
      ];
    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows; row++) {
        const texture = glyphFor(row);
        if (!texture) continue;
        const x = (col + 0.5) * cellW;
        // Mirrored: rows alternate above and below the middle line, so "row" still means "how far out".
        const y = mirrored
          ? ctx.height / 2 + (row % 2 === 0 ? -1 : 1) * (Math.floor(row / 2) + 0.5) * cellH
          : ctx.height - (row + 0.5) * cellH;
        const options = {
          texture,
          x,
          y,
          scaleX: scale,
          scaleY: scale,
          anchorX: 0.5,
          anchorY: 0.5,
          alpha: 0,
        };
        s.shadow.push(shadowLayer.addParticle(new Particle(options)));
        s.ink.push(inkLayer.addParticle(new Particle(options)));
      }
    }
    s.shadowLayer = shadowLayer;
    ctx.root.addChild(shadowLayer, inkLayer);
    placeShadow(s, p);
    return s;
  },

  update(s, frame, inputs) {
    if (s.ink.length === 0) return;
    const p = inputs.params;
    placeShadow(s, p);
    const dt = frame.dt;
    const audio = inputs.audio;
    // Keys: a held note lifts its column by its velocity; released ones sink back.
    for (let col = 0; col < s.cols; col++) {
      s.lift[col] = Math.max(0, (s.lift[col] ?? 0) - dt / KEY_RELEASE);
    }
    if (p.keys) {
      for (const [note, velocity] of inputs.held) {
        const col = columnForNote(note, s.cols);
        if (col >= 0) s.lift[col] = Math.max(s.lift[col] ?? 0, 0.35 + 0.65 * (velocity / 127));
      }
    }
    let silent = true;
    for (let col = 0; col < s.cols; col++) {
      const level = sample(audio.spectrum, bandForColumn(col, s.cols)) * p.gain;
      const lift = s.lift[col] ?? 0;
      // Neighbours of a lifted key rise a little too, so a chord reads as a shape.
      const near = Math.max(s.lift[col - 1] ?? 0, s.lift[col + 1] ?? 0) * 0.45;
      const target = Math.min(1, Math.max(level, lift, near)) * s.rows;
      const h = s.height[col] ?? 0;
      // Up at once, down smoothly: the follower already shaped the attack.
      const next = target >= h ? target : h + (target - h) * Math.min(1, dt * 14);
      s.height[col] = next < 0.02 ? 0 : next;
      if (next > 0.05) silent = false;
      if (next >= (s.peak[col] ?? 0)) {
        s.peak[col] = next;
        s.peakAge[col] = 0;
      } else {
        const age = (s.peakAge[col] ?? 0) + dt;
        s.peakAge[col] = age;
        if (age > PEAK_HOLD) s.peak[col] = Math.max(next, (s.peak[col] ?? 0) - PEAK_FALL * dt);
      }
    }
    paint(s, p, silent);
  },

  teardown() {
    // Particles live under root, which the host destroys. The atlas is shared and stays.
  },

  showFinal(s, p) {
    if (s.ink.length === 0) return;
    placeShadow(s, p);
    // A made-up mix: a heavy low end, a hump in the middle, a falling top.
    for (let col = 0; col < s.cols; col++) {
      const x = col / Math.max(1, s.cols - 1);
      const level =
        0.85 * Math.exp(-((x - 0.08) ** 2) / 0.012) +
        0.6 * Math.exp(-((x - 0.42) ** 2) / 0.03) +
        0.3 * (1 - x) +
        0.12 * Math.sin(col * 2.3) ** 2;
      const height = Math.min(1, level) * s.rows;
      s.height[col] = height;
      s.peak[col] = Math.min(s.rows - 1, height + 1.5);
    }
    s.cellFill.fill(-1);
    paint(s, p, false);
  },
});
