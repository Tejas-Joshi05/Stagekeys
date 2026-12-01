import { Particle, ParticleContainer, Rectangle } from 'pixi.js';
import { encode, QrCodeDataType } from 'uqr';
import { z } from 'zod';
import { hexToNumber, isDarkColour } from '../../shared/util';
import { PLANTS, plantImage, type PlantName } from '../art';
import { defineAnimation, param } from '../define';
import {
  hash,
  inkToGlyph,
  RAMP,
  RAMP_MAX,
  sharedGlyphAtlas,
  SOLID,
  ATLAS_FONT_PX,
  type GlyphAtlas,
} from '../glyphs';

/*
 * The live ASCII plants from tejasjoshi.vercel.app, made playable.
 *
 * Each plant is a greyscale ink-density map. About 30 times a second the map is
 * drawn into a small hidden canvas with a little wind, sampled once per grid
 * cell, and each cell gets the glyph whose weight matches. Glyphs are GPU
 * particles from one atlas, printed twice like a riso: a second ink slightly
 * off register underneath, the main ink on top.
 *
 * What MIDI does:
 *   - a key press sends a ripple of flickering glyphs out from that key's
 *     position (harder hits ripple further), or moves to the next plant;
 *   - a mapped trigger (no key) always moves to the next plant, with the
 *     website's centre-out ripple between plants;
 *   - held keys thicken the ink; pitch bend leans the plant; the mod wheel
 *     (bound to Wind by default) blows it about.
 *
 * With a link set, the plant can ripple into a QR code of it and back, the
 * same way it changes plant. The QR code is a hidden extra "plant" (index QR),
 * the same size as the plant it replaces, made of heavy characters drawn as
 * blocks so a phone can still scan it from the audience.
 */

const CHARS = `${RAMP}v`;
/** The QR code's characters: the heaviest of the ramp, each drawn to fill its cell. */
export const QR_CHARS = '#8@MW';
const BIRD_UP = RAMP.length; // 'v'
const BIRD_FLAT = RAMP.indexOf('-');
/** Glyph index of the first QR character; the others follow it, then the solid block. */
const QR_INK = CHARS.length;
const QR_SOLID = QR_INK + QR_CHARS.length;
/** The plant index that stands for the QR code. */
const QR = -1;
const QR_PRESS = 'QR code and back';
const SS = 2; // samples per cell edge
const SAMPLE_DT = 1 / 30;
const TRANS = 1.7; // seconds for the plant-to-plant ripple
const ENTER = 2.8; // seconds for the first grow-in
const MAX_CELLS = 24000;
const MAX_BIRDS = 6;
const MAX_RIPPLES = 12;
const MOD_WHEEL = 1;

const PLANT_LABELS = PLANTS as unknown as readonly [PlantName, ...PlantName[]];

const paramsSchema = z.object({
  plant: param.choice('Plant', PLANT_LABELS, 'tulip'),
  keyPress: param.choice(
    'A key press',
    ['ripple', 'next plant', 'ripple and next plant', 'grow again', QR_PRESS],
    'ripple',
  ),
  qrLink: param.text('Link (empty = no QR code)', ''),
  qrAfter: param.number('Turn into the QR code after (s, 0 = only on a press)', 0, 0, 300, 1),
  inkColour: param.colour('Ink', '#4f4b2e'),
  misColour: param.colour('Second ink', '#d8a4af'),
  print: param.choice('Print as', ['riso on light', 'ink', 'glow on dark'], 'riso on light'),
  cellSize: param.number('Glyph size (px)', 15, 8, 48, 1),
  fit: param.number('Plant size', 0.85, 0.3, 1),
  wind: param.number('Wind (the mod wheel adds more)', 0, 0, 1),
  sway: param.number('Idle sway', 1, 0, 3),
  rippleSize: param.number('Ripple reach', 0.6, 0.1, 1.5),
  autoChange: param.number('Change plant every (s, 0 = never)', 0, 0, 120, 1),
  growIn: param.boolean('Grow in when the slide appears', true),
  birds: param.boolean('Birds fly past', true),
});
type Params = z.infer<typeof paramsSchema>;

interface Ripple {
  x: number;
  y: number;
  t0: number;
  strength: number;
}

interface Bird {
  dx: number;
  dy: number;
  ph: number;
  f: number;
}

interface Garden {
  W: number;
  H: number;
  cell: number;
  cols: number;
  rows: number;
  gx0: number;
  gy0: number;
  atlas: GlyphAtlas | null;
  ink: ParticleContainer<Particle> | null;
  mis: ParticleContainer<Particle> | null;
  inkCells: Particle[];
  misCells: Particle[];
  birdParticles: Particle[];
  off: CanvasRenderingContext2D | null;
  cur: Uint8Array;
  prev: Uint8Array;
  plant: number;
  prevPlant: number;
  /** -1 none, otherwise the start time of the plant-to-plant ripple. */
  trans: number;
  /** -1 waiting for the art, >= 0 grow-in start time, -2 grown. */
  enterT: number;
  lastSwitch: number;
  sinceSample: number;
  wind: number;
  ripples: Ripple[];
  flock: { t0: number; dur: number; y: number; birds: Bird[] } | null;
  nextFlock: number;
  printKey: string;
  /** The Plant setting last seen, to notice when it is changed in the editor. */
  plantParam: string;
  /** The link encoded once in setup, or null when there is none or it cannot be encoded. */
  qrModules: QrModules | null;
  /** The QR code on its own grid, or null when there is none or it does not fit. */
  qr: QrGrid | null;
  qrInk: ParticleContainer<Particle> | null;
  qrMis: ParticleContainer<Particle> | null;
  qrInkCells: Particle[];
  qrMisCells: Particle[];
  /** A still sample of the plant the QR code replaces, to measure it. */
  qrScratch: Uint8Array;
  qrKey: string;
  /** The plant to return to when the QR code turns back. */
  plantBeforeQr: number;
  qrAutoDone: boolean;
}

const ease3 = (x: number): number => 1 - Math.pow(1 - x, 3);

function plantIndex(name: string): number {
  const i = (PLANTS as readonly string[]).indexOf(name);
  return i < 0 ? 0 : i;
}

/** A QR code's modules, row by row. */
export interface QrModules {
  /** True for a dark module. */
  dark: boolean[][];
  /** True for the eyes: the three corner squares and the smaller alignment squares a phone finds the code by. */
  eye: boolean[][];
}

/** QR modules for a link, high error correction so passing ripples and the riso offset do not stop it scanning. */
export function encodeLink(link: string): QrModules | null {
  const text = link.trim();
  if (!text) return null;
  try {
    const qr = encode(text, { ecc: 'Q', border: 0 });
    return {
      dark: qr.data,
      eye: qr.types.map((row) =>
        row.map((t) => t === QrCodeDataType.Position || t === QrCodeDataType.Alignment),
      ),
    };
  } catch {
    return null; // Too long for any QR version.
  }
}

/** A rectangle, in cells of a grid or in pixels. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The cells a sampled plant inks, or null when it inks none. */
export function inkBounds(cells: Uint8Array, cols: number): Box | null {
  let c0 = Infinity;
  let r0 = Infinity;
  let c1 = -1;
  let r1 = -1;
  for (let k = 0; k < cells.length; k++) {
    if (!cells[k]) continue;
    const c = k % cols;
    const r = Math.floor(k / cols);
    if (c < c0) c0 = c;
    if (c > c1) c1 = c;
    if (r < r0) r0 = r;
    if (r > r1) r1 = r;
  }
  return c1 < 0 ? null : { x: c0, y: r0, w: c1 - c0 + 1, h: r1 - r0 + 1 };
}

/** The QR code's own grid: one character per module, quiet zone included. */
export interface QrGrid {
  /** Size of a module, and so of its character, in px. */
  cell: number;
  /** Modules per side, quiet zone included. */
  n: number;
  /** Quiet zone, in modules. */
  quiet: number;
  /** Top left corner in px. */
  x0: number;
  y0: number;
  /** A QR glyph index or 0 per module, row by row. */
  cells: Uint8Array;
  /** All zeros: the grid showing nothing. */
  blank: Uint8Array;
}

/** The smallest quiet zone, in modules. */
export const QR_MIN_QUIET = 2;

/**
 * Lays a QR code out as its own grid, one character per module: as big as
 * `plant` (the plant it replaces, in px: its longer side) and centred on it,
 * inside a `width` by `height` box. Its quiet zone (4 modules where they fit,
 * at least 2) stays inside the box. Light ink (on a dark slide) inks the light
 * modules and the quiet zone instead, so the code still reads dark on light,
 * which every phone scans. Each inked module gets one of the QR characters,
 * mixed but fixed, so the code holds still. Dark eyes are solid squares: the
 * holes in characters there stop phones finding the code (light eyes on a
 * dark slide scan fine as characters).
 */
export function layoutQr(
  qr: QrModules,
  width: number,
  height: number,
  plant: Box,
  lightInk: boolean,
): QrGrid | null {
  const size = qr.dark.length;
  const room = Math.min(width, height);
  if (!size || room <= 0) return null;
  const side = Math.min(Math.max(plant.w, plant.h), room);
  // What shows is the modules, plus the quiet zone when that is inked.
  let quiet = 4;
  let cell = side / (size + (lightInk ? 8 : 0));
  while (quiet > QR_MIN_QUIET && (size + 2 * quiet) * cell > room) {
    quiet--;
    cell = side / (size + (lightInk ? 2 * quiet : 0));
  }
  cell = Math.min(cell, room / (size + 2 * quiet));
  const n = size + 2 * quiet;
  const span = n * cell;
  const place = (centre: number, length: number): number =>
    Math.min(length - span, Math.max(0, Math.round(centre - span / 2)));
  const cells = new Uint8Array(n * n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const dark = qr.dark[r - quiet]?.[c - quiet] ?? false;
      if (dark === lightInk) continue;
      cells[r * n + c] =
        qr.eye[r - quiet]?.[c - quiet] && !lightInk
          ? QR_SOLID
          : QR_INK + Math.floor(hash(c, r, 29) * QR_CHARS.length);
    }
  }
  return {
    cell,
    n,
    quiet,
    x0: place(plant.x + plant.w / 2, width),
    y0: place(plant.y + plant.h / 2, height),
    cells,
    blank: new Uint8Array(n * n),
  };
}

/** One character per module of the QR grid, in both inks, replacing any from an earlier layout. */
function placeQrParticles(s: Garden, p: Params): void {
  const { qr, qrInk, qrMis, atlas } = s;
  const empty = atlas?.glyphs[0];
  if (!qrInk || !qrMis || !empty) return;
  qrInk.removeParticles();
  qrMis.removeParticles();
  s.qrInkCells = [];
  s.qrMisCells = [];
  if (!qr) return;
  // Characters fill their cell, so neighbours just touch.
  const scale = (qr.cell * 1.08) / ATLAS_FONT_PX;
  const ink = hexToNumber(p.inkColour);
  const mis = hexToNumber(p.misColour);
  for (let r = 0; r < qr.n; r++) {
    for (let c = 0; c < qr.n; c++) {
      const opts = {
        texture: empty,
        x: qr.x0 + (c + 0.5) * qr.cell,
        y: qr.y0 + (r + 0.5) * qr.cell,
        scaleX: scale,
        scaleY: scale,
        anchorX: 0.5,
        anchorY: 0.5,
        alpha: 0,
      };
      s.qrMisCells.push(qrMis.addParticle(new Particle({ ...opts, tint: mis })));
      s.qrInkCells.push(qrInk.addParticle(new Particle({ ...opts, tint: ink })));
    }
  }
  qrMis.position.set((1.6 * qr.cell) / 13, (1.2 * qr.cell) / 13);
}

/** Keeps the QR code in step with the ink (its polarity) and the plant it replaces. */
function refreshQr(s: Garden, p: Params): void {
  if (!s.qrModules) return;
  const light = !isDarkColour(p.inkColour);
  const base = s.plant === QR ? s.plantBeforeQr : s.plant;
  const loaded = ready(s, base);
  const key = `${light}|${p.fit}|${base}|${loaded}`;
  if (key === s.qrKey) return;
  s.qrKey = key;
  // Measure the plant standing still; before its art has loaded, the box it will fill.
  let box: Box | null = null;
  if (loaded) {
    sample(s, base, 0, p, 0, 0, s.qrScratch, true);
    const cells = inkBounds(s.qrScratch, s.cols);
    if (cells) {
      box = {
        x: s.gx0 + cells.x * s.cell,
        y: s.gy0 + cells.y * s.cell,
        w: cells.w * s.cell,
        h: cells.h * s.cell,
      };
    }
  }
  if (!box) {
    const side = Math.min(s.W, s.H) * p.fit;
    box = { x: (s.W - side) / 2, y: (s.H - side) / 2, w: side, h: side };
  }
  s.qr = layoutQr(s.qrModules, s.W, s.H, box, light);
  placeQrParticles(s, p);
}

/**
 * Draws plant `index` into the sampling canvas and writes a glyph index per
 * cell into `out`. `still` leaves out the sway and wind, to measure the plant.
 */
function sample(
  s: Garden,
  index: number,
  t: number,
  p: Params,
  boost: number,
  bend: number,
  out: Uint8Array,
  still = false,
): void {
  out.fill(0);
  // The QR code has a grid of its own: on the plant's grid it is nothing.
  if (index === QR) return;
  const g = s.off;
  const name = PLANTS[index];
  const im = name ? plantImage(name) : null;
  if (!g || !im) return;
  const ow = s.cols * SS;
  const oh = s.rows * SS;
  const k = SS / s.cell;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, ow, oh);

  const iw = im.naturalWidth;
  const ih = im.naturalHeight;
  const scale = Math.min((s.W * p.fit) / iw, (s.H * p.fit) / ih);
  const w = iw * scale;
  const h = ih * scale;
  const ang = still
    ? 0
    : p.sway * (0.018 * Math.sin(t * 0.5) + 0.01 * Math.sin(t * 1.3)) +
      // Kept small so a full gust plus full bend (about 12°) never pushes the plant out of its box.
      s.wind * (0.04 + 0.03 * Math.sin(t * 2.1) + 0.015 * Math.sin(t * 5.3)) +
      bend * 0.13;
  const breathe = still ? 1 : 1 + 0.008 * p.sway * Math.sin(t * 0.8);
  g.setTransform(k, 0, 0, k, -s.gx0 * k, -s.gy0 * k);
  g.translate(s.W / 2, s.H / 2 + h / 2);
  g.rotate(ang);
  g.scale(breathe, breathe);
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, -w / 2, -h, w, h);

  const data = g.getImageData(0, 0, ow, oh).data;
  const inv = 1 / (SS * SS * 255);
  const step = Math.floor(t * 8);
  for (let r = 0; r < s.rows; r++) {
    for (let c = 0; c < s.cols; c++) {
      let sum = 0;
      for (let yy = 0; yy < SS; yy++) {
        const o = ((r * SS + yy) * ow + c * SS) * 4;
        for (let xx = 0; xx < SS; xx++) sum += data[o + xx * 4] ?? 255;
      }
      out[r * s.cols + c] = inkToGlyph(1 - sum * inv, hash(c, r, step + 7), boost);
    }
  }
}

function ready(s: Garden, index: number): boolean {
  if (index === QR) return s.qr !== null;
  const name = PLANTS[index];
  return !!name && !!plantImage(name);
}

function switchTo(s: Garden, next: number, t: number): void {
  if (next === s.plant || s.trans >= 0 || !ready(s, next)) return;
  s.prevPlant = s.plant;
  s.plant = next;
  s.trans = t;
  s.lastSwitch = t;
}

/** Plant to QR code, or QR code back to the plant it came from. */
function toggleQr(s: Garden, t: number): void {
  if (s.plant === QR) {
    switchTo(s, s.plantBeforeQr, t);
    return;
  }
  const from = s.plant;
  switchTo(s, QR, t);
  if (s.plant === QR) s.plantBeforeQr = from;
}

/** Whether this garden ends on its QR code: what thumbnails and the PDF export show. */
function endsOnQr(p: Params): boolean {
  return p.qrLink.trim() !== '' && (p.keyPress === QR_PRESS || p.qrAfter > 0);
}

function applyPrint(s: Garden, p: Params): void {
  const key = `${p.print}|${p.inkColour}|${p.misColour}`;
  if (key === s.printKey || !s.ink || !s.mis) return;
  s.printKey = key;
  s.ink.blendMode =
    p.print === 'riso on light' ? 'multiply' : p.print === 'glow on dark' ? 'add' : 'normal';
  s.mis.blendMode = p.print === 'glow on dark' ? 'add' : 'normal';
  const ink = hexToNumber(p.inkColour);
  const mis = hexToNumber(p.misColour);
  for (const q of s.inkCells) q.tint = ink;
  for (const q of s.misCells) q.tint = mis;
  for (const q of s.birdParticles) q.tint = ink;
  for (const q of s.qrInkCells) q.tint = ink;
  for (const q of s.qrMisCells) q.tint = mis;
  if (s.qrInk && s.qrMis) {
    // Not multiplied: where neighbouring characters overlap, multiply would print darker seams,
    // and that unevenness inside a dark module is enough to stop a phone reading it.
    s.qrInk.blendMode = p.print === 'glow on dark' ? 'add' : 'normal';
    s.qrMis.blendMode = s.mis.blendMode;
  }
}

/** A grid of characters: the plant's, or the QR code's. */
interface GridView {
  cols: number;
  rows: number;
  cell: number;
  x0: number;
  y0: number;
  /** What it shows now, and what it showed before the change in progress. */
  cur: Uint8Array;
  prev: Uint8Array;
  ink: readonly Particle[];
  mis: readonly Particle[];
}

/**
 * Works out each cell's glyph for this moment and writes it to both inks.
 * `ep` is the time into the grow-in, `q` the progress of a plant change. Both
 * grids time their ripples by position on the slide, so they move as one.
 */
function drawGrid(s: Garden, v: GridView, t: number, ep: number, q: number): void {
  const { cols, rows, cell, x0, y0, cur, prev } = v;
  const { W, H } = s;
  const n = cols * rows;
  const step = Math.floor(t * 8);

  // Grow-in: bounds of the plant, so it grows from its base, stem first.
  let gb = 0;
  let gt = H;
  let gw = 1;
  if (ep >= 0 && ep < ENTER) {
    for (let k = 0; k < n; k++) {
      if (!cur[k]) continue;
      const y = y0 + (Math.floor(k / cols) + 0.5) * cell;
      const x = x0 + ((k % cols) + 0.5) * cell;
      if (y > gb) gb = y;
      if (y < gt) gt = y;
      gw = Math.max(gw, Math.abs(x - W / 2));
    }
  }
  const gh = Math.max(cell, gb - gt);
  const reach = Math.hypot(W, H);
  const band = s.cell * 3.4;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = r * cols + c;
      const x = x0 + (c + 0.5) * cell;
      const y = y0 + (r + 0.5) * cell;
      const ix = cur[k] ?? 0;
      let g = 0;
      if (ep === -1) {
        g = 0;
      } else if (ep < ENTER) {
        if (ix) {
          let u = (gb - y) / gh;
          u = u < 0 ? 0 : u > 1 ? 1 : u;
          const side = Math.min(1, Math.abs(x - W / 2) / gw);
          const tr =
            0.1 + (ENTER - 0.6) * (u * 0.72 + side * 0.28 * (0.5 + 0.5 * u)) + hash(c, r, 5) * 0.12;
          const e = (ep - tr) / 0.45;
          g = e <= 0 ? 0 : e >= 1 ? ix : Math.max(1, Math.round(ix * ease3(e)));
        }
      } else if (s.trans >= 0) {
        // The website's plant change: a ripple from the centre, each cell
        // flickering before it lands on the next plant.
        const a = prev[k] ?? 0;
        if (a || ix) {
          const rr = Math.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2)) / 1.42;
          const tc = 0.62 * (rr * 0.78 + hash(c, r, 3) * 0.22);
          const e = (q - tc) / 0.26;
          if (e <= 0) g = a;
          else if (e >= 1) g = ix;
          else
            g =
              hash(c, r, 17) > 0.85 && (!a || !ix)
                ? 0
                : 1 + Math.floor(hash(c, r, step * 3 + 1) * RAMP_MAX);
        }
      } else {
        g = ix;
      }

      // Key ripples: a ring of flickering glyphs moving out from the key.
      for (const rp of s.ripples) {
        const radius = (t - rp.t0) * reach * 0.55;
        const d = Math.abs(Math.hypot(x - rp.x, y - rp.y) - radius);
        if (d > band) continue;
        const fade = rp.strength * (1 - radius / (reach * rp.strength + 1));
        if (fade <= 0) continue;
        const chance = (1 - d / band) * fade;
        if (g ? hash(c, r, step + 11) < chance * 1.8 : hash(c, r, step + 23) < chance * 0.7) {
          g = 1 + Math.floor(hash(c, r, step * 5 + 3) * RAMP_MAX);
        }
      }

      const inkCell = v.ink[k];
      const misCell = v.mis[k];
      if (!inkCell || !misCell) continue;
      const tex = s.atlas?.glyphs[g];
      if (g === 0 || !tex) {
        inkCell.alpha = 0;
        misCell.alpha = 0;
      } else {
        inkCell.texture = tex;
        misCell.texture = tex;
        inkCell.alpha = 1;
        misCell.alpha = 0.8;
      }
    }
  }
}

/** Draws the plant grid and the QR grid for this moment. */
function draw(s: Garden, t: number): void {
  const ep = s.enterT >= 0 ? t - s.enterT : s.enterT === -1 ? -1 : 1e9;
  const q = s.trans < 0 ? 1 : Math.min(1, (t - s.trans) / TRANS);
  drawGrid(
    s,
    {
      cols: s.cols,
      rows: s.rows,
      cell: s.cell,
      x0: s.gx0,
      y0: s.gy0,
      cur: s.cur,
      prev: s.prev,
      ink: s.inkCells,
      mis: s.misCells,
    },
    t,
    ep,
    q,
  );
  const qr = s.qr;
  if (qr) {
    drawGrid(
      s,
      {
        cols: qr.n,
        rows: qr.n,
        cell: qr.cell,
        x0: qr.x0,
        y0: qr.y0,
        cur: s.plant === QR ? qr.cells : qr.blank,
        prev: s.trans >= 0 && s.prevPlant === QR ? qr.cells : qr.blank,
        ink: s.qrInkCells,
        mis: s.qrMisCells,
      },
      t,
      ep,
      q,
    );
  }
  if (ep >= ENTER && s.enterT >= 0) {
    s.enterT = -2;
    s.lastSwitch = t;
  }
  if (q >= 1) s.trans = -1;
}

/** A flock of 3-6 small 'v's crossing near the top every 10-18 seconds, flapping between v and -. */
function birds(s: Garden, t: number, on: boolean): void {
  const hide = (): void => {
    for (const b of s.birdParticles) b.alpha = 0;
  };
  if (!on || s.enterT !== -2) return hide();
  if (!s.flock) {
    if (!s.nextFlock) s.nextFlock = t + 4;
    if (t < s.nextFlock) return hide();
    const count = 3 + Math.floor(Math.random() * 4);
    s.flock = {
      t0: t,
      dur: 13 + Math.random() * 5,
      y: s.cell * 1.6 + Math.random() * s.H * 0.16,
      birds: Array.from({ length: count }, (_, j) => ({
        dx: -j * s.cell * (1.8 + Math.random() * 1.6),
        dy: j ? (Math.random() - 0.5) * s.cell * 3 : 0,
        ph: Math.random() * 6.28,
        f: 5 + Math.random() * 2,
      })),
    };
  }
  const q = (t - s.flock.t0) / s.flock.dur;
  if (q > 1) {
    s.flock = null;
    s.nextFlock = t + 10 + Math.random() * 8;
    return hide();
  }
  s.birdParticles.forEach((particle, j) => {
    const b = s.flock?.birds[j];
    const tex = s.atlas?.glyphs[b && Math.sin(t * b.f + b.ph) > -0.2 ? BIRD_UP : BIRD_FLAT];
    if (!b || !tex || !s.flock) {
      particle.alpha = 0;
      return;
    }
    particle.texture = tex;
    particle.x = -s.cell * 2 + q * (s.W + s.cell * 8) + b.dx;
    particle.y = s.flock.y + b.dy + Math.sin(t * 1.3 + b.ph) * s.cell * 0.6 - q * s.cell;
    particle.alpha = particle.x > 0 && particle.x < s.W ? 0.55 : 0;
  });
}

export const asciiGarden = defineAnimation({
  id: 'ascii-garden',
  name: 'ASCII garden',
  summary: 'plants that ripple as you play',
  category: 'art',
  groups: [
    { title: 'Plant', params: ['plant', 'fit', 'cellSize', 'growIn', 'autoChange', 'birds'] },
    { title: 'Ink', params: ['print', 'inkColour', 'misColour'] },
    { title: 'Movement', params: ['wind', 'sway'] },
    { title: 'When you press a key', params: ['keyPress', 'rippleSize'] },
    { title: 'QR code', params: ['qrLink', 'qrAfter'] },
  ],
  description:
    'The live ASCII plants from tejasjoshi.vercel.app. Keys send ripples through the glyphs, a mapped trigger grows the next plant, held keys thicken the ink, pitch bend leans it and the mod wheel blows it about. Give it a link and the plant can ripple into a QR code of it.',
  inputs: ['trigger', 'velocity', 'heldNotes', 'pitchBend', 'cc'],
  defaultSize: { width: 1000, height: 900 },
  params: paramsSchema,
  // Only the grids need rebuilding (the QR code is encoded once); everything else changes live.
  rebuildOn: ['cellSize', 'qrLink'],
  // The website prints olive ink on cream paper; on a dark slide, cream ink glows instead.
  paramsFor: ({ dark }) =>
    dark ? { inkColour: '#efe6d8', misColour: '#d8a4af', print: 'glow on dark' as const } : {},

  setup(ctx) {
    const p = ctx.params;
    const W = ctx.width;
    const H = ctx.height;
    let cell = p.cellSize;
    const qrModules = encodeLink(p.qrLink);
    while ((W / cell) * (H / cell) > MAX_CELLS) cell *= 1.15;
    const cols = Math.max(1, Math.floor(W / cell));
    const rows = Math.max(1, Math.floor(H / cell));
    const s: Garden = {
      W,
      H,
      cell,
      cols,
      rows,
      gx0: (W - cols * cell) / 2,
      gy0: (H - rows * cell) / 2,
      atlas: null,
      ink: null,
      mis: null,
      inkCells: [],
      misCells: [],
      birdParticles: [],
      off: null,
      cur: new Uint8Array(cols * rows),
      prev: new Uint8Array(cols * rows),
      plant: plantIndex(p.plant),
      prevPlant: plantIndex(p.plant),
      trans: -1,
      enterT: p.growIn ? -1 : -2,
      lastSwitch: 0,
      sinceSample: SAMPLE_DT,
      wind: 0,
      ripples: [],
      flock: null,
      nextFlock: 0,
      printKey: '',
      plantParam: p.plant,
      qrModules,
      qr: null,
      qrInk: null,
      qrMis: null,
      qrInkCells: [],
      qrMisCells: [],
      qrScratch: new Uint8Array(cols * rows),
      qrKey: '',
      plantBeforeQr: plantIndex(p.plant),
      qrAutoDone: false,
    };

    // Shared and kept for the app's lifetime; see sharedGlyphAtlas.
    s.atlas = sharedGlyphAtlas(CHARS, 'IBM Plex Mono', 500, `${QR_CHARS}${SOLID}`);
    if (!s.atlas) return s; // No DOM (unit tests): an inert garden.
    const canvas = document.createElement('canvas');
    canvas.width = cols * SS;
    canvas.height = rows * SS;
    s.off = canvas.getContext('2d', { willReadFrequently: true });

    const make = (): ParticleContainer<Particle> => {
      const container = new ParticleContainer<Particle>({
        texture: s.atlas?.sheet,
        dynamicProperties: {
          position: true,
          uvs: true,
          color: true,
          vertex: false,
          rotation: false,
        },
      });
      container.boundsArea = new Rectangle(0, 0, W, H);
      return container;
    };
    s.mis = make();
    s.ink = make();
    s.qrMis = make();
    s.qrInk = make();
    // Off register by about a pixel and a half at the website's 13px cell.
    s.mis.position.set((1.6 * cell) / 13, (1.2 * cell) / 13);
    const scale = (cell * 1.04) / 48;
    const empty = s.atlas.glyphs[0];
    if (!empty) return s;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const opts = {
          texture: empty,
          x: s.gx0 + (c + 0.5) * cell,
          y: s.gy0 + (r + 0.5) * cell,
          scaleX: scale,
          scaleY: scale,
          anchorX: 0.5,
          anchorY: 0.5,
          alpha: 0,
        };
        s.misCells.push(s.mis.addParticle(new Particle(opts)));
        s.inkCells.push(s.ink.addParticle(new Particle(opts)));
      }
    }
    for (let i = 0; i < MAX_BIRDS; i++) {
      s.birdParticles.push(
        s.ink.addParticle(
          new Particle({
            texture: empty,
            scaleX: scale,
            scaleY: scale,
            anchorX: 0.5,
            anchorY: 0.5,
            alpha: 0,
          }),
        ),
      );
    }
    ctx.root.addChild(s.mis, s.qrMis, s.ink, s.qrInk);
    applyPrint(s, p);
    return s;
  },

  update(s, frame, inputs) {
    if (!s.atlas) return;
    const p = inputs.params;
    const t = frame.time;
    applyPrint(s, p);
    refreshQr(s, p);

    if (s.enterT === -1) {
      const name = PLANTS[s.plant];
      if (name && plantImage(name)) s.enterT = t;
    }

    const advance = (): void => {
      const from = s.plant === QR ? s.plantBeforeQr : s.plant;
      switchTo(s, (from + 1) % PLANTS.length, t);
    };
    for (const trigger of inputs.triggers) {
      if (trigger.note === null) {
        if (p.keyPress === QR_PRESS) toggleQr(s, t);
        else advance();
        continue;
      }
      const note = trigger.note;
      const ripple = (): void => {
        const x = s.W * Math.min(1, Math.max(0, (note - 36) / 48));
        s.ripples.push({
          x,
          y: s.H * (0.45 + Math.random() * 0.25),
          t0: t,
          strength: p.rippleSize * (0.35 + 0.65 * trigger.value),
        });
        if (s.ripples.length > MAX_RIPPLES) s.ripples.shift();
      };
      if (p.keyPress === 'ripple') ripple();
      else if (p.keyPress === 'next plant') advance();
      else if (p.keyPress === 'ripple and next plant') {
        ripple();
        advance();
      } else if (p.keyPress === QR_PRESS) toggleQr(s, t);
      else if (s.enterT === -2 && s.trans < 0) s.enterT = t;
    }
    const settled = s.enterT === -2 && s.trans < 0;
    if (p.qrAfter > 0 && !s.qrAutoDone && settled && t - s.lastSwitch > p.qrAfter) {
      s.qrAutoDone = true;
      if (s.plant !== QR) toggleQr(s, t);
    }
    if (p.autoChange > 0 && settled && s.plant !== QR && t - s.lastSwitch > p.autoChange) advance();

    const reach = Math.hypot(s.W, s.H);
    s.ripples = s.ripples.filter(
      (rp) => (t - rp.t0) * reach * 0.55 < reach * rp.strength + s.cell * 3,
    );
    // The Wind setting is the calm level; the mod wheel blows harder on top of it.
    const wind = Math.max(p.wind, inputs.cc(MOD_WHEEL));
    s.wind += (wind - s.wind) * Math.min(1, frame.dt * 4);
    // Choosing another plant in the editor grows it with the plant-change ripple.
    if (p.plant !== s.plantParam) {
      const target = plantIndex(p.plant);
      switchTo(s, target, t);
      // Mid-change, the switch waits; it is retried next frame.
      if (s.plant === target) s.plantParam = p.plant;
    }

    s.sinceSample += frame.dt;
    if (s.sinceSample >= SAMPLE_DT) {
      s.sinceSample = 0;
      const boost = Math.min(0.22, inputs.held.size * 0.05) + (inputs.sustain ? 0.04 : 0);
      sample(s, s.plant, t, p, boost, inputs.pitchBend, s.cur);
      if (s.trans >= 0) sample(s, s.prevPlant, t, p, boost, inputs.pitchBend, s.prev);
      draw(s, t);
    }
    // No birds across the code while it is up.
    birds(s, t, p.birds && s.plant !== QR);
  },

  teardown() {
    // Particles live under root, which the host destroys. The atlas is shared and stays.
  },

  showFinal(s, p) {
    if (!s.atlas) return;
    s.enterT = -2;
    s.trans = -1;
    s.ripples = [];
    s.flock = null;
    applyPrint(s, p);
    refreshQr(s, p);
    if (endsOnQr(p) && s.qr) s.plant = QR;
    sample(s, s.plant, 0, p, 0, 0, s.cur);
    draw(s, 0);
    for (const b of s.birdParticles) b.alpha = 0;
  },
});
