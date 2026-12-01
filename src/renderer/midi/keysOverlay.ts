import type { ControllerProfile } from '../../ipc/settings';
import { noteName } from '../shared/util';
import { keyLayout, keysWindow, MOD_CC, padFor } from './controller';
import type { MidiInputState } from './inputState';

/** Drawing size in canvas units; the element is scaled to any width. */
export const OVERLAY_W = 300;
export const OVERLAY_H = 118;

// Where everything sits, in drawing units. Drawing and clicking both use these.
const WHEEL_Y = 9;
const WHEEL_H = 40;
const WHEEL_W = 9;
const PITCH_X = 10;
const MOD_X = 23;
const PEDAL = { x: 21, y: 54, r: 2.4 };
const PAD = { x: 42, y: 8, w: 27, h: 19, dx: 30, dy: 22 };
const KNOB = { x: 180, y: 17, r: 8.5, dx: 29, dy: 22 };
const KEYS = { x: 8, y: 60, h: 50 };

/** The keys channel when the picture is played with the mouse; the MPK mini sends keys on 1. */
export const KEYS_CHANNEL = 1;

/** What a click on the picture landed on, with what the position under the pointer means. */
export type OverlayHit =
  | { kind: 'key'; note: number; velocity: number }
  | { kind: 'pad'; index: number; note: number; velocity: number }
  | { kind: 'knob'; index: number; cc: number }
  | { kind: 'pitch'; value: number }
  | { kind: 'mod'; value: number }
  | { kind: 'sustain' };

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Lower on a key or pad is harder, as on a real key: 40 at the top edge to 127 at the bottom. */
function velocityAt(y: number, top: number, height: number): number {
  return Math.round(clamp(40 + 87 * ((y - top) / height), 1, 127));
}

/** Pitch bend for a point on the wheel: -1 at the bottom, 0 in the middle, 1 at the top. */
export function pitchAt(y: number): number {
  return clamp((WHEEL_Y + WHEEL_H / 2 - y) / (WHEEL_H / 2 - 3), -1, 1);
}

/** Mod wheel position (0..127) for a point on it: empty at the bottom, full at the top. */
export function modAt(y: number): number {
  return Math.round(clamp(1 - (y - WHEEL_Y - 1) / (WHEEL_H - 2), 0, 1) * 127);
}

/**
 * What is under a point of the picture, in drawing units (0..OVERLAY_W across).
 * `low` is the lowest key the picture is showing. Black keys sit over white
 * ones, so they are tried first.
 */
export function overlayHit(
  x: number,
  y: number,
  profile: ControllerProfile,
  low: number,
): OverlayHit | null {
  if (
    x >= PITCH_X - 2 &&
    x <= PITCH_X + WHEEL_W + 1 &&
    y >= WHEEL_Y - 2 &&
    y <= WHEEL_Y + WHEEL_H + 2
  )
    return { kind: 'pitch', value: pitchAt(y) };
  if (x >= MOD_X - 1 && x <= MOD_X + WHEEL_W + 2 && y >= WHEEL_Y - 2 && y <= WHEEL_Y + WHEEL_H + 2)
    return { kind: 'mod', value: modAt(y) };
  if (Math.hypot(x - PEDAL.x, y - PEDAL.y) <= 6) return { kind: 'sustain' };
  for (let i = 0; i < 8; i++) {
    const px = PAD.x + (i % 4) * PAD.dx;
    const py = PAD.y + (i < 4 ? 1 : 0) * PAD.dy;
    if (x >= px && x <= px + PAD.w && y >= py && y <= py + PAD.h) {
      const note = profile.padNotes[i] ?? 36 + i;
      return { kind: 'pad', index: i, note, velocity: velocityAt(y, py, PAD.h) };
    }
  }
  for (let i = 0; i < 8; i++) {
    const cx = KNOB.x + (i % 4) * KNOB.dx;
    const cy = KNOB.y + Math.floor(i / 4) * KNOB.dy;
    const cc = profile.knobCCs[i];
    if (cc !== undefined && Math.hypot(x - cx, y - cy) <= KNOB.r + 3)
      return { kind: 'knob', index: i, cc };
  }
  if (y < KEYS.y || y > KEYS.y + KEYS.h) return null;
  const { whites, blacks } = keyLayout(low);
  const kw = (OVERLAY_W - 2 * KEYS.x) / whites.length;
  if (y <= KEYS.y + KEYS.h * 0.6) {
    for (const b of blacks) {
      const bx = KEYS.x + b.afterWhite * kw - kw * 0.3;
      if (x >= bx && x <= bx + kw * 0.6)
        return { kind: 'key', note: b.note, velocity: velocityAt(y, KEYS.y, KEYS.h * 0.6) };
    }
  }
  const i = Math.floor((x - KEYS.x) / kw);
  const note = whites[i];
  if (note === undefined) return null;
  return { kind: 'key', note, velocity: velocityAt(y, KEYS.y, KEYS.h) };
}

/** MIDI bytes for the messages the picture sends. Channels are 1..16. */
export const midiBytes = {
  noteOn: (channel: number, note: number, velocity: number): number[] => [
    0x90 | ((channel - 1) & 15),
    note & 127,
    clamp(Math.round(velocity), 1, 127),
  ],
  noteOff: (channel: number, note: number): number[] => [
    0x80 | ((channel - 1) & 15),
    note & 127,
    0,
  ],
  cc: (channel: number, controller: number, value: number): number[] => [
    0xb0 | ((channel - 1) & 15),
    controller & 127,
    clamp(Math.round(value), 0, 127),
  ],
  /** -1..1, the same scale the parser reads back. */
  pitchBend: (channel: number, value: number): number[] => {
    const v = clamp(value, -1, 1);
    const raw = Math.round(8192 + (v >= 0 ? v * 8191 : v * 8192));
    return [0xe0 | ((channel - 1) & 15), raw & 127, (raw >> 7) & 127];
  },
};

const INK = {
  body: 'rgba(30, 24, 21, 0.9)',
  edge: 'rgba(243, 237, 228, 0.14)',
  white: '#f3ede4',
  whiteEdge: '#b9aca2',
  black: '#2b2320',
  held: '#d8a4af',
  heldDeep: '#b97f8c',
  pad: '#3a302c',
  padLit: '#c1bc77',
  knob: '#3a302c',
  mark: '#f3ede4',
  wheel: '#14100e',
  label: '#8a736b',
};

function roundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/**
 * Draws a small MPK mini IV with what is being played: held keys, hit pads,
 * knob positions, both wheels and the sustain pedal. Plain canvas, no React,
 * and it only redraws when the MIDI state actually changed.
 */
export class KeysOverlay {
  private raf = 0;
  private drawn = -1;
  private profileDrawn: ControllerProfile | null = null;
  private cssWidth = 0;
  private dpr = 1;
  /** The lowest key drawn last, so a click lands on the key that is on screen. */
  private low = 48;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly input: MidiInputState,
    private readonly profile: () => ControllerProfile,
  ) {}

  /** Sets the on-screen width in CSS pixels. */
  setWidth(cssWidth: number, dpr = globalThis.devicePixelRatio || 1): void {
    if (cssWidth === this.cssWidth && dpr === this.dpr) return;
    this.cssWidth = cssWidth;
    this.dpr = dpr;
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${(cssWidth * OVERLAY_H) / OVERLAY_W}px`;
    this.canvas.width = Math.round(cssWidth * dpr);
    this.canvas.height = Math.round(((cssWidth * OVERLAY_H) / OVERLAY_W) * dpr);
    this.drawn = -1;
  }

  start(): void {
    if (this.raf) return;
    const tick = (): void => {
      this.raf = requestAnimationFrame(tick);
      const profile = this.profile();
      if (this.input.version === this.drawn && profile === this.profileDrawn) return;
      this.drawn = this.input.version;
      this.profileDrawn = profile;
      try {
        this.draw(profile);
      } catch {
        // A drawing problem must never affect the show.
      }
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** What is under a point given in CSS pixels from the picture's top-left corner. */
  hitAt(cssX: number, cssY: number, profile: ControllerProfile): OverlayHit | null {
    if (this.cssWidth <= 0) return null;
    const k = OVERLAY_W / this.cssWidth;
    return overlayHit(cssX * k, cssY * k, profile, this.low);
  }

  /** Converts a CSS-pixel height into drawing units (for dragging knobs). */
  toUnits(cssPixels: number): number {
    return this.cssWidth > 0 ? (cssPixels * OVERLAY_W) / this.cssWidth : cssPixels;
  }

  private draw(profile: ControllerProfile): void {
    const g = this.canvas.getContext('2d');
    if (!g || this.canvas.width === 0) return;
    const input = this.input;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const s = this.canvas.width / OVERLAY_W;
    g.setTransform(s, 0, 0, s, 0, 0);

    roundRect(g, 0.5, 0.5, OVERLAY_W - 1, OVERLAY_H - 1, 10);
    g.fillStyle = INK.body;
    g.fill();
    g.strokeStyle = INK.edge;
    g.lineWidth = 1;
    g.stroke();

    // Wheels: pitch (centre mark moves) and mod (fills up).
    const wheelY = WHEEL_Y;
    const wheelH = WHEEL_H;
    for (const [i, x] of [PITCH_X, MOD_X].entries()) {
      roundRect(g, x, wheelY, WHEEL_W, wheelH, 3);
      g.fillStyle = INK.wheel;
      g.fill();
      if (i === 0) {
        const y = wheelY + wheelH / 2 - input.pitchBend * (wheelH / 2 - 3);
        g.fillStyle = input.pitchBend !== 0 ? INK.held : INK.mark;
        g.fillRect(x + 1, y - 1.5, 7, 3);
      } else {
        const v = (input.cc[MOD_CC] ?? 0) / 127;
        g.fillStyle = INK.padLit;
        g.globalAlpha = 0.85;
        g.fillRect(x + 1, wheelY + wheelH - 1 - v * (wheelH - 2), 7, v * (wheelH - 2));
        g.globalAlpha = 1;
      }
    }
    // Sustain pedal.
    g.beginPath();
    g.arc(PEDAL.x, PEDAL.y, PEDAL.r, 0, Math.PI * 2);
    g.fillStyle = input.sustain ? INK.held : INK.knob;
    g.fill();

    // Pads: bottom row 1-4, top row 5-8, lit by velocity.
    const lit = new Map<number, number>();
    for (const [note, velocity] of input.held) {
      if (input.heldChannel.get(note) === profile.padChannel) {
        lit.set(padFor(note, profile).index, velocity);
      }
    }
    for (let i = 0; i < 8; i++) {
      const col = i % 4;
      const row = i < 4 ? 1 : 0;
      const x = PAD.x + col * PAD.dx;
      const y = PAD.y + row * PAD.dy;
      roundRect(g, x, y, PAD.w, PAD.h, 3);
      const v = lit.get(i);
      g.fillStyle = INK.pad;
      g.fill();
      if (v !== undefined) {
        g.globalAlpha = 0.45 + 0.55 * (v / 127);
        g.fillStyle = INK.padLit;
        g.fill();
        g.globalAlpha = 1;
      }
    }

    // Knobs: two rows of four, indicator from -135° to +135°.
    for (let i = 0; i < 8; i++) {
      const cx = KNOB.x + (i % 4) * KNOB.dx;
      const cy = KNOB.y + Math.floor(i / 4) * KNOB.dy;
      g.beginPath();
      g.arc(cx, cy, KNOB.r, 0, Math.PI * 2);
      g.fillStyle = INK.knob;
      g.fill();
      const cc = profile.knobCCs[i] ?? -1;
      const v = cc >= 0 ? (input.cc[cc] ?? 0) / 127 : 0;
      const a = (-135 + 270 * v - 90) * (Math.PI / 180);
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * 7, cy + Math.sin(a) * 7);
      g.strokeStyle = v > 0 ? INK.held : INK.mark;
      g.lineWidth = 1.8;
      g.lineCap = 'round';
      g.stroke();
    }

    // Keys: 25, following the octave being played.
    const keyHeld = [...input.held.keys()].filter(
      (n) => input.heldChannel.get(n) !== profile.padChannel,
    );
    const low = keysWindow(profile.keysLow, keyHeld);
    this.low = low;
    const { whites, blacks } = keyLayout(low);
    const kx = KEYS.x;
    const ky = KEYS.y;
    const kw = (OVERLAY_W - 2 * KEYS.x) / whites.length;
    const kh = KEYS.h;
    whites.forEach((note, i) => {
      const held = input.held.has(note) && input.heldChannel.get(note) !== profile.padChannel;
      g.fillStyle = held ? INK.held : INK.white;
      g.fillRect(kx + i * kw + 0.5, ky, kw - 1, kh);
      if (!held) {
        g.fillStyle = INK.whiteEdge;
        g.fillRect(kx + i * kw + 0.5, ky + kh - 2, kw - 1, 2);
      }
    });
    for (const b of blacks) {
      const held = input.held.has(b.note) && input.heldChannel.get(b.note) !== profile.padChannel;
      const x = kx + b.afterWhite * kw - kw * 0.3;
      g.fillStyle = held ? INK.heldDeep : INK.black;
      g.fillRect(x, ky, kw * 0.6, kh * 0.6);
    }
    g.fillStyle = INK.label;
    g.font = '500 7px "IBM Plex Mono", monospace';
    g.textBaseline = 'alphabetic';
    g.fillText(noteName(low), kx + 2, ky + kh - 5);
  }
}
