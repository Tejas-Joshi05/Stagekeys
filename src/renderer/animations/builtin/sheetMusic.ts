import { Container, Graphics, GraphicsContext, Text } from 'pixi.js';
import { z } from 'zod';
import { hexToNumber, parseNoteList } from '../../shared/util';
import { defineAnimation, param } from '../define';
import {
  BASS,
  KEY_NAMES,
  KEY_SIGNATURES,
  ledgerSteps,
  signatureSteps,
  spelledName,
  spellNote,
  staveFor,
  TREBLE,
  type Accidental,
} from '../staff';

/*
 * Sheet music that writes itself. In "what you play" every key lands on the
 * stave as a note at the right-hand edge and drifts left, like a score being
 * printed as it is played; a held key draws a line for as long as it is held.
 * In "a set of notes" a written phrase waits on the stave and each note fills
 * in as it is played, so a scale or a tune can be stepped through.
 *
 * Every shape is drawn once (shared geometry) and each note is a small group
 * of them made in setup. A key press only moves and shows a group; a frame
 * only changes positions and alphas.
 */

const POOL = 72;
const MAX_LEDGERS = 5;
const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12] as const;
/** Fonts that carry the clef signs. Apple Symbols ships with macOS. */
const CLEF_FONTS = ['Apple Symbols', 'Noto Music', 'Segoe UI Symbol', 'serif'];

const paramsSchema = z.object({
  mode: param.choice('Shows', ['what you play', 'a set of notes'], 'what you play'),
  notes: param.text('The set of notes, in order', 'F#4 G#4 A#4 B4 C#5 D#5 F5 F#5'),
  advance: param.choice(
    'A note fills in when you play',
    ['that note, in any octave', 'any key'],
    'that note, in any octave',
  ),
  loop: param.boolean('Start again after the last note', false),
  noteNames: param.boolean('Letter names under the set of notes', true),
  count: param.boolean('Count the notes in the presenter view', true),
  key: param.choice('Key', KEY_NAMES, 'C'),
  clef: param.choice('Staves', ['treble', 'bass', 'both'], 'treble'),
  speed: param.number('Scroll speed', 0.12, 0.02, 0.6),
  trails: param.boolean('Held keys draw a line', true),
  colour: param.colour('Ink', '#3b2420'),
  activeColour: param.colour('Notes being played', '#b97f8c'),
  shadow: param.colour('Second plate', '#d8a4af'),
  offset: param.number('Plate offset (px)', 4, 0, 30, 1),
  lineWeight: param.number('Line weight', 1, 0.4, 3),
});
type Params = z.infer<typeof paramsSchema>;

interface NoteMark {
  box: Container;
  head: Graphics;
  plate: Graphics;
  ring: Graphics;
  stemUp: Graphics;
  stemDown: Graphics;
  sharp: Graphics;
  flat: Graphics;
  natural: Graphics;
  ledgers: Graphics[];
  trail: Graphics;
  label: Text | null;
  note: number;
  x: number;
  alive: boolean;
  held: boolean;
  /** 1 just after it was played, easing to 0: a small swell. */
  pop: number;
}

interface Sheet {
  ready: boolean;
  W: number;
  g: number;
  low: number;
  baseY: number;
  /** Where notes may be drawn from, after the clef and key signature. */
  startX: number;
  nowX: number;
  signature: number;
  clef: Params['clef'];
  marks: NoteMark[];
  next: number;
  /** Set-of-notes mode: the phrase, and how many of its notes have been played. */
  phrase: number[];
  done: number;
  counted: boolean;
  time: number;
  ink: number;
  active: number;
}

const yFor = (s: Sheet, step: number): number => s.baseY - ((step - s.low) * s.g) / 2;

function drawShapes(g: number, weight: number): Record<string, GraphicsContext> {
  const line = Math.max(1.5, g * 0.09 * weight);
  const head = new GraphicsContext().ellipse(0, 0, g * 0.64, g * 0.45).fill({ color: 0xffffff });
  const ring = new GraphicsContext()
    .ellipse(0, 0, g * 0.95, g * 0.72)
    .stroke({ color: 0xffffff, width: line * 1.3 });
  const stemUp = new GraphicsContext()
    .moveTo(g * 0.57, -g * 0.12)
    .lineTo(g * 0.57, -g * 3.4)
    .stroke({ color: 0xffffff, width: line * 1.25 });
  const stemDown = new GraphicsContext()
    .moveTo(-g * 0.57, g * 0.12)
    .lineTo(-g * 0.57, g * 3.4)
    .stroke({ color: 0xffffff, width: line * 1.25 });
  const ledger = new GraphicsContext()
    .moveTo(-g * 1.1, 0)
    .lineTo(g * 1.1, 0)
    .stroke({ color: 0xffffff, width: line });
  const trail = new GraphicsContext().rect(0, -g * 0.17, 1, g * 0.34).fill({ color: 0xffffff });
  const thin = line * 0.95;
  const thick = g * 0.2;
  const sharp = new GraphicsContext()
    .moveTo(-g * 0.17, -g * 0.85)
    .lineTo(-g * 0.17, g * 1.0)
    .moveTo(g * 0.17, -g * 1.0)
    .lineTo(g * 0.17, g * 0.85)
    .stroke({ color: 0xffffff, width: thin })
    .moveTo(-g * 0.38, -g * 0.2)
    .lineTo(g * 0.38, -g * 0.42)
    .moveTo(-g * 0.38, g * 0.42)
    .lineTo(g * 0.38, g * 0.2)
    .stroke({ color: 0xffffff, width: thick });
  const flat = new GraphicsContext()
    .moveTo(-g * 0.22, -g * 1.45)
    .lineTo(-g * 0.22, g * 0.48)
    .stroke({ color: 0xffffff, width: thin })
    .moveTo(-g * 0.22, -g * 0.08)
    .bezierCurveTo(g * 0.3, -g * 0.6, g * 0.55, g * 0.02, -g * 0.22, g * 0.48)
    .stroke({ color: 0xffffff, width: g * 0.13 });
  const natural = new GraphicsContext()
    .moveTo(-g * 0.17, -g * 1.05)
    .lineTo(-g * 0.17, g * 0.4)
    .moveTo(g * 0.17, -g * 0.4)
    .lineTo(g * 0.17, g * 1.05)
    .stroke({ color: 0xffffff, width: thin })
    .moveTo(-g * 0.17, -g * 0.22)
    .lineTo(g * 0.17, -g * 0.4)
    .moveTo(-g * 0.17, g * 0.4)
    .lineTo(g * 0.17, g * 0.22)
    .stroke({ color: 0xffffff, width: thick });
  return { head, ring, stemUp, stemDown, ledger, trail, sharp, flat, natural };
}

/** Points one pooled mark at a note: its height, stem, accidental and ledger lines. */
function assign(s: Sheet, mark: NoteMark, note: number, x: number): void {
  const { step, accidental } = spellNote(note, s.signature);
  const stave = staveFor(step, s.clef);
  mark.note = note;
  mark.x = x;
  mark.box.position.set(x, yFor(s, step));
  const up = step < stave.middle;
  mark.stemUp.visible = up;
  mark.stemDown.visible = !up;
  const show = (kind: Accidental): void => {
    mark.sharp.visible = kind === 'sharp';
    mark.flat.visible = kind === 'flat';
    mark.natural.visible = kind === 'natural';
  };
  show(accidental);
  const ledgers = ledgerSteps(step, stave);
  mark.ledgers.forEach((line, i) => {
    const at = ledgers[i];
    line.visible = at !== undefined;
    if (at !== undefined) line.y = ((step - at) * s.g) / 2;
  });
  if (mark.label) mark.label.text = spelledName(note, s.signature);
}

function tint(mark: NoteMark, colour: number): void {
  mark.head.tint = colour;
  mark.stemUp.tint = colour;
  mark.stemDown.tint = colour;
  mark.sharp.tint = colour;
  mark.flat.tint = colour;
  mark.natural.tint = colour;
  mark.trail.tint = colour;
}

/** The phrase laid out evenly across the stave. */
function phraseX(s: Sheet, index: number, count: number): number {
  const room = s.W - s.startX - s.g;
  return s.startX + ((index + 0.5) * room) / Math.max(1, count);
}

function paintPhrase(s: Sheet): void {
  s.marks.forEach((mark, i) => {
    if (i >= s.phrase.length) {
      mark.box.visible = false;
      if (mark.label) mark.label.visible = false;
      return;
    }
    const played = i < s.done;
    const next = i === s.done;
    mark.box.visible = true;
    mark.box.alpha = played ? 1 : next ? 0.55 : 0.26;
    tint(mark, played ? s.active : s.ink);
    mark.plate.visible = played;
    mark.ring.visible = next;
    mark.ring.alpha = 0.55 + 0.45 * Math.sin(s.time * 5);
    mark.box.scale.set(1 + 0.3 * mark.pop);
    if (mark.label) {
      mark.label.visible = true;
      mark.label.alpha = played ? 1 : next ? 0.6 : 0.3;
    }
  });
}

export const sheetMusic = defineAnimation({
  id: 'sheet-music',
  name: 'Sheet music',
  summary: 'what you play, written on a stave',
  category: 'reveal',
  groups: [
    { title: 'What it shows', params: ['mode', 'key', 'clef'] },
    { title: 'What you play', params: ['speed', 'trails'] },
    { title: 'A set of notes', params: ['notes', 'advance', 'loop', 'noteNames', 'count'] },
    { title: 'Inks', params: ['colour', 'activeColour', 'shadow', 'offset', 'lineWeight'] },
  ],
  description:
    'Sheet music that writes itself. Every key you play lands on the stave as a note and drifts left; a held key draws a line. Or give it a set of notes (a scale, a tune): they wait on the stave and each one fills in as you play it, with a counter in the presenter view.',
  inputs: ['trigger', 'heldNotes'],
  defaultSize: { width: 1600, height: 420 },
  params: paramsSchema,
  rebuildOn: [
    'mode',
    'notes',
    'noteNames',
    'count',
    'key',
    'clef',
    'colour',
    'activeColour',
    'shadow',
    'offset',
    'lineWeight',
  ],
  paramsFor: ({ dark }) => (dark ? { colour: '#efe6d8', activeColour: '#d8a4af' } : {}),

  setup(ctx) {
    const p = ctx.params;
    const both = p.clef === 'both';
    const low = p.clef === 'treble' ? TREBLE.low : BASS.low;
    const high = p.clef === 'bass' ? BASS.high : TREBLE.high;
    const margin = both ? 3.2 : 4.2;
    const g = ctx.height / ((high - low) / 2 + margin * 2);
    const signature = KEY_SIGNATURES[p.key];
    const s: Sheet = {
      ready: false,
      W: ctx.width,
      g,
      low,
      baseY: ctx.height - margin * g,
      startX: 0,
      nowX: ctx.width - g * 3,
      signature,
      clef: p.clef,
      marks: [],
      next: 0,
      phrase: p.mode === 'a set of notes' ? parseNoteList(p.notes).slice(0, POOL) : [],
      done: 0,
      counted: p.count,
      time: 0,
      ink: hexToNumber(p.colour),
      active: hexToNumber(p.activeColour),
    };
    if (typeof document === 'undefined') return s; // No DOM (unit tests): nothing to draw.

    const shapes = drawShapes(g, p.lineWeight);
    for (const shape of Object.values(shapes)) ctx.own(shape);
    const shape = (name: string): GraphicsContext => shapes[name] ?? new GraphicsContext();
    const plateColour = hexToNumber(p.shadow);
    const line = Math.max(1.5, g * 0.09 * p.lineWeight);

    // The staves, with a second plate under them.
    const staves: { low: number; high: number }[] = [];
    if (p.clef !== 'bass') staves.push(TREBLE);
    if (p.clef !== 'treble') staves.push(BASS);
    const drawLines = (colour: number): Graphics => {
      const lines = new Graphics();
      for (const stave of staves) {
        for (let step = stave.low; step <= stave.high; step += 2) {
          lines.moveTo(0, yFor(s, step)).lineTo(ctx.width, yFor(s, step));
        }
      }
      return lines.stroke({ color: colour, width: line });
    };
    if (p.offset > 0) {
      const plate = drawLines(plateColour);
      plate.position.set(p.offset, p.offset);
      ctx.root.addChild(plate);
    }
    ctx.root.addChild(drawLines(s.ink));

    // Clefs and the key signature.
    let x = g * 1.7;
    for (const stave of staves) {
      const treble = stave === TREBLE;
      const clef = new Text({
        text: treble ? '\u{1D11E}' : '\u{1D122}',
        style: { fontFamily: CLEF_FONTS, fontSize: g * (treble ? 7.4 : 4.1), fill: s.ink },
      });
      clef.anchor.set(0.5, treble ? 0.57 : 0.42);
      clef.position.set(x, yFor(s, treble ? 34 : 23));
      ctx.root.addChild(clef);
    }
    x += g * 2.2;
    const signs = signatureSteps(signature);
    signs.forEach((step, i) => {
      for (const stave of staves) {
        const sign = new Graphics(shape(signature >= 0 ? 'sharp' : 'flat'));
        sign.tint = s.ink;
        sign.position.set(x + i * g * 0.95, yFor(s, stave === TREBLE ? step : step - 14));
        ctx.root.addChild(sign);
      }
    });
    s.startX = x + signs.length * g * 0.95 + g * 1.2;

    // Where a played note lands.
    if (p.mode === 'what you play') {
      const now = new Graphics();
      const top = yFor(s, high) - g * 1.5;
      const bottom = yFor(s, low) + g * 1.5;
      for (let y = top; y < bottom; y += g * 0.7) now.moveTo(s.nowX, y).lineTo(s.nowX, y + g * 0.3);
      now.stroke({ color: s.active, width: line, alpha: 0.6 });
      ctx.root.addChild(now);
    }

    const labels = p.mode === 'a set of notes' && p.noteNames;
    const count = p.mode === 'a set of notes' ? Math.max(1, s.phrase.length) : POOL;
    for (let k = 0; k < count; k++) {
      const box = new Container();
      const trail = new Graphics(shape('trail'));
      trail.alpha = 0.45;
      trail.visible = false;
      const ledgers: Graphics[] = [];
      for (let i = 0; i < MAX_LEDGERS; i++) {
        const ledger = new Graphics(shape('ledger'));
        ledger.tint = s.ink;
        ledger.visible = false;
        ledgers.push(ledger);
      }
      const plate = new Graphics(shape('head'));
      plate.tint = plateColour;
      plate.rotation = -0.35;
      plate.position.set(p.offset, p.offset);
      plate.visible = p.offset > 0;
      const head = new Graphics(shape('head'));
      head.rotation = -0.35;
      const ring = new Graphics(shape('ring'));
      ring.rotation = -0.35;
      ring.tint = s.active;
      ring.visible = false;
      const stemUp = new Graphics(shape('stemUp'));
      const stemDown = new Graphics(shape('stemDown'));
      const accidentals = (['sharp', 'flat', 'natural'] as const).map((name) => {
        const sign = new Graphics(shape(name));
        sign.x = -g * 1.4;
        sign.visible = false;
        return sign;
      });
      const [sharp, flat, natural] = accidentals;
      if (!sharp || !flat || !natural) continue;
      box.addChild(trail, ...ledgers, plate, stemUp, stemDown, head, ring, sharp, flat, natural);
      box.visible = false;
      ctx.root.addChild(box);
      let label: Text | null = null;
      if (labels) {
        label = new Text({
          text: '',
          style: {
            fontFamily: 'IBM Plex Mono',
            fontSize: g * 0.95,
            fontWeight: '500',
            fill: s.ink,
          },
        });
        label.anchor.set(0.5, 1);
        ctx.root.addChild(label);
      }
      const mark: NoteMark = {
        box,
        head,
        plate,
        ring,
        stemUp,
        stemDown,
        sharp,
        flat,
        natural,
        ledgers,
        trail,
        label,
        note: 60,
        x: 0,
        alive: false,
        held: false,
        pop: 0,
      };
      tint(mark, s.ink);
      s.marks.push(mark);
    }

    s.phrase.forEach((note, i) => {
      const mark = s.marks[i];
      if (!mark) return;
      const at = phraseX(s, i, s.phrase.length);
      assign(s, mark, note, at);
      mark.label?.position.set(at, ctx.height - g * 0.25);
    });
    s.ready = true;
    if (s.phrase.length > 0) paintPhrase(s);
    return s;
  },

  update(s, frame, inputs) {
    if (!s.ready) return;
    const p = inputs.params;
    const dt = frame.dt;
    s.time = frame.time;

    if (p.mode === 'a set of notes') {
      for (const trigger of inputs.triggers) {
        if (s.done >= s.phrase.length) {
          if (!p.loop) continue;
          s.done = 0;
          continue;
        }
        const wanted = s.phrase[s.done] ?? 0;
        const right =
          trigger.note === null || p.advance === 'any key' || (trigger.note - wanted) % 12 === 0;
        if (!right) continue;
        const mark = s.marks[s.done];
        if (mark) mark.pop = 1;
        s.done += 1;
      }
      for (const mark of s.marks) if (mark.pop > 0) mark.pop = Math.max(0, mark.pop - dt * 4);
      paintPhrase(s);
      return;
    }

    for (const trigger of inputs.triggers) {
      if (trigger.note === null) continue;
      const mark = s.marks[s.next];
      s.next = (s.next + 1) % s.marks.length;
      if (!mark) continue;
      assign(s, mark, trigger.note, s.nowX);
      mark.alive = true;
      mark.held = true;
      mark.pop = 1;
      mark.box.visible = true;
      mark.trail.visible = false;
      mark.trail.scale.x = 1;
      tint(mark, s.active);
    }
    const travel = p.speed * s.W * dt;
    const fade = s.g * 5;
    for (const mark of s.marks) {
      if (!mark.alive) continue;
      if (mark.held && !inputs.held.has(mark.note)) {
        mark.held = false;
        tint(mark, s.ink);
      }
      mark.x -= travel;
      if (mark.x < s.startX - s.g) {
        mark.alive = false;
        mark.box.visible = false;
        continue;
      }
      mark.box.x = mark.x;
      if (mark.held && p.trails) {
        mark.trail.visible = true;
        mark.trail.scale.x = Math.max(1, s.nowX - mark.x);
      }
      if (mark.pop > 0) mark.pop = Math.max(0, mark.pop - dt * 5);
      mark.box.scale.set(1 + 0.25 * mark.pop);
      const left = mark.x - s.startX;
      mark.box.alpha = left < fade ? Math.max(0, left / fade) : 1;
    }
  },

  teardown() {
    // Marks live under root and the shared shapes were registered with own().
  },

  progress: (s) =>
    s.counted && s.phrase.length > 0
      ? { done: s.done, total: s.phrase.length }
      : { done: 0, total: 0 },

  showFinal(s, p) {
    if (!s.ready) return;
    if (p.mode === 'a set of notes') {
      s.done = s.phrase.length;
      paintPhrase(s);
      return;
    }
    // A scale in the key, as if it had just been played.
    const tonic = 60 + ((((KEY_SIGNATURES[p.key] * 7) % 12) + 12) % 12);
    MAJOR.forEach((interval, i) => {
      const mark = s.marks[i];
      if (!mark) return;
      assign(s, mark, tonic + interval - (p.clef === 'bass' ? 24 : 0), phraseX(s, i, MAJOR.length));
      mark.box.visible = true;
      mark.box.alpha = 1;
      tint(mark, i === MAJOR.length - 1 ? s.active : s.ink);
    });
  },
});
