import { bandForColumn, columnForNote } from './builtin/soundSpectrum';
import { revealsStep } from './builtin/stepSequence';
import { parseNoteList } from '../shared/util';
import {
  KEY_SIGNATURES,
  ledgerSteps,
  signatureSteps,
  spelledName,
  spellNote,
  staveFor,
  TREBLE,
  BASS,
} from './staff';
import { Container } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { MidiInputState, type MidiMessage } from '../midi';
import { audioInput } from '../audio';
import {
  encodeLink,
  inkBounds,
  layoutQr,
  QR_CHARS,
  QR_MIN_QUIET,
  type Box,
  type QrGrid,
} from './builtin/asciiGarden';
import { rimPoint, shapeDistance, VIGNETTE_SHAPES } from './builtin/asciiVignette';
import { burstOrigin } from './builtin/glyphBurst';
import { asciiBar, readoutLines } from './builtin/midiReadout';
import { barSpan, mixColour } from './builtin/noteTrails';
import { splitUnits } from './builtin/textReveal';
import { bindableParams, controlsFor } from './controls';
import { ANIMATION_CATEGORIES, defineAnimation, param, type Trigger } from './define';
import { AnimationInstance, type AnimationConfig } from './host';
import { getAnimation, listAnimations } from './registry';

const config = (partial: Partial<AnimationConfig> = {}): AnimationConfig => ({
  id: 'el',
  width: 400,
  height: 300,
  params: {},
  bindings: [],
  listen: { mode: 'all', from: 0, to: 127 },
  ...partial,
});

const noteOn = (note: number, velocity = 127, consumed = false): MidiMessage => ({
  type: 'noteOn',
  channel: 1,
  note,
  velocity,
  device: 'Keys',
  time: 0,
  seq: 1,
  consumed,
});

/** A probe animation that records what the host hands it. */
function probe() {
  const seen: { triggers: Trigger[]; size: number }[] = [];
  const calls = { setup: 0, teardown: 0 };
  const owned = { destroy: vi.fn() };
  const def = defineAnimation({
    id: 'probe',
    category: 'playing',
    name: 'Probe',
    description: '',
    inputs: ['trigger'],
    params: z.object({ size: param.number('Size', 0.5, 0, 1), label: param.text('Label', 'hi') }),
    setup(ctx) {
      calls.setup++;
      ctx.root.addChild(new Container());
      ctx.own(owned);
      return {};
    },
    update(_state, _frame, inputs) {
      seen.push({ triggers: [...inputs.triggers], size: inputs.params.size });
    },
    teardown() {
      calls.teardown++;
    },
  });
  return { def, seen, calls, owned };
}

describe('animation registry', () => {
  it('contains the built-in animations with unique ids', () => {
    const ids = listAnimations().map((a) => a.id);
    expect(ids).toEqual([
      'ascii-garden',
      'ascii-vignette',
      'pressed-bloom',
      'bloom',
      'pulse',
      'ripple',
      'text-reveal',
      'step-sequence',
      'midi-readout',
      'note-trails',
      'glyph-burst',
      'sound-spectrum',
      'sheet-music',
    ]);
    expect(new Set(ids).size).toBe(ids.length);
    // Each is listed under one of the browser's headings.
    const headings = new Set(ANIMATION_CATEGORIES.map((c) => c.id));
    for (const animation of listAnimations()) expect(headings.has(animation.category)).toBe(true);
    expect(getAnimation('bloom')?.name).toBe('Bloom');
    expect(getAnimation('missing')).toBeUndefined();
  });

  it('every animation has defaults for all parameters and at least one control', () => {
    for (const animation of listAnimations()) {
      const defaults = animation.parseParams({});
      const controls = controlsFor(animation);
      expect(controls.length, animation.id).toBeGreaterThan(0);
      for (const control of controls) expect(defaults).toHaveProperty(control.key);
    }
  });
});

describe('parameter controls generated from the schema', () => {
  it('derives control kinds, labels, ranges and defaults', () => {
    const bloom = getAnimation('bloom');
    if (!bloom) throw new Error('bloom missing');
    const controls = controlsFor(bloom);
    expect(controls.find((c) => c.key === 'size')).toMatchObject({
      kind: 'number',
      label: 'Size',
      min: 0.05,
      max: 1,
      default: 0.8,
    });
    expect(controls.find((c) => c.key === 'colour')).toMatchObject({
      kind: 'colour',
      default: '#ff5fa2',
    });
    expect(controls.find((c) => c.key === 'shape')).toMatchObject({
      kind: 'choice',
      options: ['circle', 'ring', 'petals'],
    });
    const reveal = getAnimation('text-reveal');
    if (!reveal) throw new Error('text-reveal missing');
    expect(controlsFor(reveal).find((c) => c.key === 'text')).toMatchObject({
      kind: 'text',
      multiline: true,
    });
    expect(controlsFor(reveal).find((c) => c.key === 'loop')).toMatchObject({ kind: 'boolean' });
    expect(controlsFor(reveal).find((c) => c.key === 'fontFamily')).toMatchObject({ kind: 'font' });
  });

  it('lists only numeric parameters as bindable', () => {
    const bloom = getAnimation('bloom');
    if (!bloom) throw new Error('bloom missing');
    expect(bindableParams(bloom).map((c) => c.key)).toEqual(['size', 'duration', 'startOpacity']);
  });

  it('keeps valid stored values and replaces only the invalid ones', () => {
    const bloom = getAnimation('bloom');
    if (!bloom) throw new Error('bloom missing');
    const parsed = bloom.parseParams({ size: 0.3, colour: 'not-a-colour', shape: 'ring' });
    expect(parsed).toMatchObject({ size: 0.3, colour: '#ff5fa2', shape: 'ring' });
    expect(bloom.parseParams(null)).toMatchObject({ size: 0.8 });
  });
});

describe('AnimationInstance', () => {
  it('turns key presses into triggers, once, and ignores mapped keys', () => {
    const { def, seen } = probe();
    const inst = new AnimationInstance(def, config(), vi.fn());
    const input = new MidiInputState();
    inst.offer(noteOn(60, 127), []);
    inst.offer(noteOn(61, 64, true), []);
    inst.update(0.016, input);
    inst.update(0.016, input);
    expect(seen[0]?.triggers).toEqual([{ value: 1, note: 60 }]);
    expect(seen[1]?.triggers).toEqual([]);
  });

  it('respects the note filter: range, zone and none', () => {
    const input = new MidiInputState();
    const run = (listen: AnimationConfig['listen'], note: number): number => {
      const { def, seen } = probe();
      const inst = new AnimationInstance(def, config({ listen }), vi.fn());
      inst.offer(noteOn(note), [{ id: 'z', fromNote: 72, toNote: 84 }]);
      inst.update(0.016, input);
      return seen[0]?.triggers.length ?? 0;
    };
    expect(run({ mode: 'range', from: 48, to: 59 }, 50)).toBe(1);
    expect(run({ mode: 'range', from: 48, to: 59 }, 60)).toBe(0);
    expect(run({ mode: 'zone', zoneId: 'z', from: 0, to: 127 }, 80)).toBe(1);
    expect(run({ mode: 'zone', zoneId: 'z', from: 0, to: 127 }, 60)).toBe(0);
    expect(run({ mode: 'zone', zoneId: 'gone', from: 0, to: 127 }, 80)).toBe(0);
    expect(run({ mode: 'none', from: 0, to: 127 }, 60)).toBe(0);
  });

  it('accepts triggers from the anim.trigger action', () => {
    const { def, seen } = probe();
    const inst = new AnimationInstance(
      def,
      config({ listen: { mode: 'none', from: 0, to: 127 } }),
      vi.fn(),
    );
    inst.trigger(0.4);
    inst.update(0.016, new MidiInputState());
    expect(seen[0]?.triggers).toEqual([{ value: 0.4, note: null }]);
  });

  it('binds velocity to a parameter through the curve and range', () => {
    const { def, seen } = probe();
    const inst = new AnimationInstance(
      def,
      config({
        bindings: [
          { param: 'size', source: 'velocity', controller: 1, curve: 'linear', min: 0.2, max: 1 },
        ],
      }),
      vi.fn(),
    );
    const input = new MidiInputState();
    inst.update(0.016, input);
    expect(seen[0]?.size).toBeCloseTo(0.2);
    input.apply({ type: 'noteOn', channel: 1, note: 60, velocity: 127 });
    inst.update(0.016, input);
    expect(seen[1]?.size).toBeCloseTo(1);
  });

  it('binds a CC to a parameter and applies anim.setParam overrides', () => {
    const { def, seen } = probe();
    const inst = new AnimationInstance(
      def,
      config({
        bindings: [
          { param: 'size', source: 'cc', controller: 7, curve: 'linear', min: 0, max: 10 },
        ],
      }),
      vi.fn(),
    );
    const input = new MidiInputState();
    input.apply({ type: 'cc', channel: 1, controller: 7, value: 127 });
    inst.update(0.016, input);
    expect(seen[0]?.size).toBeCloseTo(10);

    const plain = probe();
    const other = new AnimationInstance(plain.def, config(), vi.fn());
    other.setParam('size', 0.9);
    other.setParam('label', 3);
    other.setParam('nope', 3);
    other.update(0.016, input);
    expect(plain.seen[0]?.size).toBe(0.9);
  });

  it('cleans up after itself: teardown runs, owned resources and children are destroyed', () => {
    const { def, calls, owned } = probe();
    const inst = new AnimationInstance(def, config(), vi.fn());
    expect(inst.root.children.length).toBe(1);
    inst.destroy();
    expect(calls.teardown).toBe(1);
    expect(owned.destroy).toHaveBeenCalledTimes(1);
    expect(inst.root.destroyed).toBe(true);
  });

  it('reset tears down and sets up again without leaking children', () => {
    const { def, calls } = probe();
    const inst = new AnimationInstance(def, config(), vi.fn());
    inst.reset();
    inst.reset();
    expect(calls).toEqual({ setup: 3, teardown: 2 });
    expect(inst.root.children.length).toBe(1);
  });

  it.each(['setup', 'update', 'teardown'] as const)(
    'show-safe: an error in %s is caught, reported once, and the instance is switched off',
    (phase) => {
      const onError = vi.fn();
      const boom = (p: string) => {
        if (p === phase) throw new Error(`${p} failed`);
      };
      const def = defineAnimation({
        id: 'bad',
        category: 'playing',
        name: 'Bad',
        description: '',
        inputs: [],
        params: z.object({}),
        setup: () => {
          boom('setup');
          return {};
        },
        update: () => boom('update'),
        teardown: () => boom('teardown'),
      });
      const inst = new AnimationInstance(def, config(), onError);
      const input = new MidiInputState();
      expect(() => {
        inst.update(0.016, input);
        inst.update(0.016, input);
        inst.destroy();
      }).not.toThrow();
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError.mock.calls[0]?.[1]).toBe(phase);
      expect(inst.hasFailed).toBe(true);
    },
  );

  it('caps the frame time so a stall does not make animations jump', () => {
    const frames: number[] = [];
    const def = defineAnimation({
      id: 'dt',
      category: 'playing',
      name: 'dt',
      description: '',
      inputs: [],
      params: z.object({}),
      setup: () => ({}),
      update: (_s, frame) => void frames.push(frame.dt),
      teardown: () => undefined,
    });
    const inst = new AnimationInstance(def, config(), vi.fn());
    inst.update(5, new MidiInputState());
    expect(frames[0]).toBeLessThanOrEqual(0.1);
  });
});

describe('live parameter changes', () => {
  const live = (rebuildOn?: readonly ('size' | 'label')[]) => {
    const seen: number[] = [];
    let setups = 0;
    const def = defineAnimation({
      id: 'live',
      category: 'playing',
      name: 'Live',
      description: '',
      inputs: [],
      rebuildOn,
      params: z.object({ size: param.number('Size', 0.5, 0, 1), label: param.text('Label', 'a') }),
      setup() {
        setups++;
        return {};
      },
      update(_s, _f, inputs) {
        seen.push(inputs.params.size);
      },
      teardown() {},
    });
    return { def, seen, setups: () => setups };
  };

  it('applies a live parameter without a restart', () => {
    const { def, seen, setups } = live(['label']);
    const instance = new AnimationInstance(def, config({ params: { size: 0.2 } }), vi.fn());
    const next = config({ params: { size: 0.9 } });
    expect(instance.canReconfigure(next)).toBe(true);
    instance.reconfigure(next);
    instance.update(0.016, new MidiInputState());
    expect(seen.at(-1)).toBe(0.9);
    expect(setups()).toBe(1);
  });

  it('asks for a rebuild when a layout parameter changes, or when it declares nothing', () => {
    const { def } = live(['label']);
    const instance = new AnimationInstance(def, config({ params: { label: 'a' } }), vi.fn());
    expect(instance.canReconfigure(config({ params: { label: 'b' } }))).toBe(false);
    const legacy = new AnimationInstance(live().def, config({ params: { size: 0.2 } }), vi.fn());
    expect(legacy.canReconfigure(config({ params: { size: 0.3 } }))).toBe(false);
  });
});

describe('text reveal splitting', () => {
  it('splits by word keeping spaces with the word before', () => {
    expect(splitUnits('art over  optimisation', 'word')).toEqual([
      'art ',
      'over  ',
      'optimisation',
    ]);
  });
  it('splits by letter and by line', () => {
    expect(splitUnits('hey', 'letter')).toEqual(['h', 'e', 'y']);
    expect(splitUnits('one line', 'line')).toEqual(['one line']);
    expect(splitUnits('', 'line')).toEqual([]);
  });
});

describe('sound input in animations', () => {
  const options = { requestAccess: () => Promise.resolve(false), mock: true, onProblem: () => {} };

  it('hands every animation the sound levels and binds parameters to them', () => {
    const seen: { size: number; level: number; active: boolean }[] = [];
    const def = defineAnimation({
      id: 'listener',
      category: 'playing',
      name: 'Listener',
      description: '',
      inputs: ['audio'],
      params: z.object({ size: param.number('Size', 0.5, 0, 1) }),
      setup: () => ({}),
      update(_s, _f, inputs) {
        seen.push({
          size: inputs.params.size,
          level: inputs.audio.level,
          active: inputs.audio.active,
        });
      },
      teardown() {},
    });
    const instance = new AnimationInstance(
      def,
      config({
        bindings: [
          {
            param: 'size',
            source: 'audioBass',
            controller: 1,
            curve: 'linear',
            min: 0.2,
            max: 0.8,
          },
        ],
      }),
      vi.fn(),
    );
    const input = new MidiInputState();

    // Sound input off: silent levels, the binding sits at its lowest value.
    instance.update(1 / 60, input);
    expect(seen.at(-1)).toEqual({ size: 0.2, level: 0, active: false });

    try {
      audioInput.start(options);
      audioInput.configure({ enabled: true, sensitivity: 1, deviceId: '' });
      audioInput.inject({ level: 0.5, bass: 0.5, mid: 0, treble: 0 });
      audioInput.read(performance.now() + 50);
      audioInput.read(performance.now() + 100);
      instance.update(1 / 60, input);
      expect(seen.at(-1)).toEqual({ size: 0.8, level: 1, active: true });
    } finally {
      audioInput.inject(null);
      audioInput.dispose();
      audioInput.configure({ enabled: false, sensitivity: 0.5, deviceId: '' });
    }
    instance.destroy();
  });
});

describe('ASCII garden QR code', () => {
  const link = 'https://tejasjoshi.vercel.app';
  const matrix = encodeLink(link);
  if (!matrix) throw new Error('link did not encode');
  const size = matrix.dark.length;

  it('encodes a link, and nothing for an empty one', () => {
    expect(size).toBe(29); // version 3 at error correction Q
    expect(encodeLink('   ')).toBeNull();
    expect(encodeLink('x'.repeat(5000))).toBeNull();
  });

  /** Whether the module at (column, row) of the code itself is inked. */
  const inkedAt = (qr: QrGrid, c: number, r: number): boolean =>
    (qr.cells[(r + qr.quiet) * qr.n + c + qr.quiet] ?? 0) > 0;

  it('gives each module one character, with a 4-module quiet zone', () => {
    const qr = layoutQr(matrix, 900, 800, { x: 200, y: 150, w: 500, h: 500 }, false);
    if (!qr) throw new Error('did not fit');
    expect(qr.quiet).toBe(4);
    expect(qr.n).toBe(size + 8);
    for (let r = 0; r < size; r++)
      for (let c = 0; c < size; c++) expect(inkedAt(qr, c, r)).toBe(matrix.dark[r]?.[c] ?? false);
    // Only the dark modules are inked: nothing in the quiet zone.
    expect(qr.cells.subarray(0, qr.n * qr.quiet).every((v) => v === 0)).toBe(true);
    expect(qr.cells.filter((v) => v > 0).length).toBe(matrix.dark.flat().filter(Boolean).length);
    expect(qr.blank.length).toBe(qr.cells.length);
  });

  it('is made of the heavy QR characters, mixed, not solid squares', () => {
    // Light ink: no solid eyes, so every inked module is a character.
    const qr = layoutQr(matrix, 600, 600, { x: 0, y: 0, w: 600, h: 600 }, true);
    if (!qr) throw new Error('did not fit');
    expect(new Set(qr.cells.filter((v) => v > 0)).size).toBe(QR_CHARS.length);
    // The same layout every time, so the code holds still.
    expect(layoutQr(matrix, 600, 600, { x: 0, y: 0, w: 600, h: 600 }, true)).toEqual(qr);
  });

  it('is the size of the plant it replaces, centred on it', () => {
    // A plant 580 px tall and 400 wide in a 1200 x 1000 box, low on it.
    const plant: Box = { x: 300, y: 400, w: 400, h: 580 };
    const qr = layoutQr(matrix, 1200, 1000, plant, false);
    if (!qr) throw new Error('did not fit');
    // Dark ink: the modules themselves are what shows, as tall as the plant.
    expect(qr.cell * size).toBeCloseTo(580);
    expect(qr.x0 + (qr.n * qr.cell) / 2).toBeCloseTo(500, 0);
    // Pushed up just enough to keep its quiet zone in the box.
    expect(qr.y0 + qr.n * qr.cell).toBeCloseTo(1000, 0);
    // Light ink: the inked quiet zone is part of what shows.
    const light = layoutQr(matrix, 1200, 1000, plant, true);
    expect(light && light.cell * light.n).toBeCloseTo(580);
  });

  it('inks the light modules and the quiet zone for light ink on a dark slide', () => {
    const box = { x: 85, y: 85, w: 200, h: 200 };
    const dark = layoutQr(matrix, 370, 370, box, false);
    const light = layoutQr(matrix, 370, 370, box, true);
    if (!dark || !light) throw new Error('did not fit');
    expect(light.n).toBe(dark.n);
    for (let i = 0; i < dark.cells.length; i++)
      expect(light.cells[i] ? 1 : 0).toBe(dark.cells[i] ? 0 : 1);
    expect(light.cells[0]).toBeTruthy(); // the corner is quiet zone
  });

  it('gives up quiet zone before shrinking below the plant', () => {
    // Room for the code and 2 modules each side at the plant's size, not 4.
    const room = (size + 2 * QR_MIN_QUIET) * 10;
    const qr = layoutQr(matrix, room, room, { x: 0, y: 0, w: size * 10, h: room }, false);
    expect(qr?.quiet).toBe(QR_MIN_QUIET);
    expect(qr?.cell).toBeCloseTo(10);
    expect(layoutQr(matrix, 0, 100, { x: 0, y: 0, w: 10, h: 10 }, false)).toBeNull();
  });

  it('makes the dark eyes solid, and keeps light eyes on a dark slide as characters', () => {
    const box = { x: 85, y: 85, w: 200, h: 200 };
    const dark = layoutQr(matrix, 370, 370, box, false);
    const light = layoutQr(matrix, 370, 370, box, true);
    if (!dark || !light) throw new Error('did not fit');
    const at = (qr: QrGrid, c: number, r: number): number =>
      qr.cells[(r + qr.quiet) * qr.n + c + qr.quiet] ?? 0;
    const solid = Math.max(...dark.cells);
    // The top left eye's corner is the solid block; a data module is a character.
    expect(at(dark, 0, 0)).toBe(solid);
    expect(new Set(dark.cells.filter((v) => v > 0 && v !== solid)).size).toBe(QR_CHARS.length);
    expect(matrix.eye[0]?.[0]).toBe(true);
    expect(matrix.eye[10]?.[10]).toBe(false);
    // On a dark slide, the inked ring inside the eye is characters.
    expect(at(light, 1, 1)).toBeGreaterThan(0);
    expect(at(light, 1, 1)).toBeLessThan(solid);
  });

  it('measures what a plant inks', () => {
    const cells = new Uint8Array(10 * 6);
    cells[2 * 10 + 3] = 5;
    cells[4 * 10 + 7] = 9;
    expect(inkBounds(cells, 10)).toEqual({ x: 3, y: 2, w: 5, h: 3 });
    expect(inkBounds(new Uint8Array(4), 2)).toBeNull();
  });
});

describe('ASCII vignette shapes', () => {
  it('every shape is 0 or small at the centre and grows towards a corner', () => {
    for (const shape of VIGNETTE_SHAPES) {
      for (const aspect of [16 / 9, 1, 0.5]) {
        const centre = shapeDistance(shape, 0, 0.001, aspect);
        const corner = shapeDistance(shape, 0.98, 0.98, aspect);
        expect(Number.isFinite(centre), `${shape} centre`).toBe(true);
        expect(Number.isFinite(corner), `${shape} corner`).toBe(true);
        expect(centre, `${shape} centre`).toBeLessThan(0.5);
        expect(corner, `${shape} corner`).toBeGreaterThan(centre);
      }
    }
  });

  it('measures the simple shapes as expected', () => {
    expect(shapeDistance('oval', 1, 0, 16 / 9)).toBeCloseTo(1);
    expect(shapeDistance('oval', 0, 1, 16 / 9)).toBeCloseTo(1);
    // A circle is not stretched by a wide box: it touches top and bottom, not the sides.
    expect(shapeDistance('circle', 0, 1, 16 / 9)).toBeCloseTo(1);
    expect(shapeDistance('circle', 1, 0, 16 / 9)).toBeCloseTo(16 / 9);
    expect(shapeDistance('letterbox', 0.9, 0.5, 2)).toBeCloseTo(0.5);
    expect(shapeDistance('curtains', 0.9, 0.5, 2)).toBeCloseTo(0.9);
    expect(shapeDistance('corners', 1, 0, 2)).toBe(0);
    expect(shapeDistance('corners', 1, 1, 2)).toBeCloseTo(1);
    expect(shapeDistance('diamond', 0.5, 0.5, 1)).toBeCloseTo(1);
  });

  it('places keys along the chosen edge, low notes first', () => {
    expect(rimPoint(36, 'bottom')).toEqual({ x: -1, y: 1 });
    expect(rimPoint(84, 'bottom')).toEqual({ x: 1, y: 1 });
    expect(rimPoint(60, 'top')).toEqual({ x: 0, y: -1 });
    expect(rimPoint(0, 'bottom').x).toBe(-1);
    expect(rimPoint(127, 'bottom').x).toBe(1);
    expect(rimPoint(36, 'left')).toEqual({ x: -1, y: 1 });
    for (const note of [36, 48, 60, 72, 84]) {
      const at = rimPoint(note, 'all around');
      expect(Math.max(Math.abs(at.x), Math.abs(at.y))).toBeCloseTo(1);
    }
  });

  it('sets up, runs and shows its final state without a GPU', () => {
    const def = getAnimation('ascii-vignette');
    if (!def) throw new Error('missing');
    const onError = vi.fn();
    const instance = new AnimationInstance(def, config({ width: 1920, height: 1080 }), onError);
    const input = new MidiInputState();
    instance.offer(noteOn(60), []);
    for (let i = 0; i < 10; i++) instance.update(1 / 60, input);
    instance.showFinal();
    instance.destroy();
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('MIDI readout', () => {
  const p = {
    show: 'both numbers',
    bars: true,
    noteNames: true,
    keyLabel: 'which key',
    velocityLabel: 'how hard',
  } as const;

  it('draws bars in proportion', () => {
    expect(asciiBar(0, 127, 8)).toBe('[--------]');
    expect(asciiBar(127, 127, 8)).toBe('[########]');
    expect(asciiBar(64, 127, 8)).toBe('[####----]');
    expect(asciiBar(999, 127, 8)).toBe('[########]');
    expect(asciiBar(-5, 127, 8)).toBe('[--------]');
  });

  it('shows the two numbers a key sends', () => {
    const lines = readoutLines(60, 97, { ...p, bars: false });
    expect(lines.labels).toBe('which key\nhow hard');
    expect(lines.values).toBe(' 60  C4\n 97');
    expect(readoutLines(60, 97, p).values.split('\n')).toHaveLength(4);
  });

  it('shows dashes before anything is played, and the raw bytes when asked', () => {
    expect(readoutLines(-1, 0, { ...p, bars: false }).values).toBe(' --\n --');
    const rawLines = readoutLines(60, 97, { ...p, show: 'raw message' });
    expect(rawLines.values).toBe('90 3C 61\nnote on, key 60, velocity 97');
    expect(readoutLines(60, 97, { ...p, show: 'key only', bars: false }).labels).toBe('which key');
  });
});

describe('reveal progress', () => {
  it('reports how many key-press steps are done, for the presenter view', () => {
    const def = getAnimation('step-sequence');
    if (!def) throw new Error('missing');
    const instance = new AnimationInstance(
      def,
      config({ params: { steps: 'one\ntwo\nthree' } }),
      vi.fn(),
    );
    const input = new MidiInputState();
    expect(instance.progress()).toEqual({ done: 0, total: 3 });
    instance.trigger(1);
    instance.trigger(1);
    instance.update(1 / 60, input);
    expect(instance.progress()).toEqual({ done: 2, total: 3 });
    instance.reset();
    expect(instance.progress()).toEqual({ done: 0, total: 3 });
    instance.destroy();
    expect(instance.progress()).toBeNull();
  });

  it('is null for animations that are not stepped through, and never throws', () => {
    const { def } = probe();
    const plain = new AnimationInstance(def, config(), vi.fn());
    expect(plain.progress()).toBeNull();
    const broken = defineAnimation({
      id: 'broken-progress',
      category: 'playing',
      name: 'Broken',
      description: '',
      inputs: [],
      params: z.object({ size: param.number('Size', 0.5, 0, 1) }),
      setup: () => ({}),
      update() {},
      teardown() {},
      progress() {
        throw new Error('boom');
      },
    });
    expect(new AnimationInstance(broken, config(), vi.fn()).progress()).toBeNull();
  });
});

describe('note trails', () => {
  it('mixes the low and high colours', () => {
    expect(mixColour(0x000000, 0xffffff, 0)).toBe(0x000000);
    expect(mixColour(0x000000, 0xffffff, 1)).toBe(0xffffff);
    expect(mixColour(0xff0000, 0x0000ff, 0.5)).toBe(0x800080);
    expect(mixColour(0x102030, 0x405060, -4)).toBe(0x102030);
    expect(mixColour(0x102030, 0x405060, 9)).toBe(0x405060);
  });

  it('grows a bar while the key is held and lets it drift off after release', () => {
    // Held for half a second at half a height per second: a quarter of the box, from the bottom.
    expect(barSpan(0.5, -1, 0.5, 1000, 'up')).toEqual({ y: 750, h: 250 });
    expect(barSpan(0.5, -1, 0.5, 1000, 'down')).toEqual({ y: 0, h: 250 });
    // Held for a long time: it fills the box and stops there.
    expect(barSpan(60, -1, 0.5, 1000, 'up')).toEqual({ y: 0, h: 1000 });
    // Released: the tail follows the head.
    expect(barSpan(1, 0.5, 0.5, 1000, 'up')).toEqual({ y: 500, h: 250 });
    expect(barSpan(1, 0.5, 0.5, 1000, 'down')).toEqual({ y: 250, h: 250 });
    // Gone once the tail has crossed the box.
    expect(barSpan(5, 2, 0.5, 1000, 'up')).toBeNull();
  });

  it('runs through presses, releases and its final state without a GPU', () => {
    const def = getAnimation('note-trails');
    if (!def) throw new Error('missing');
    const onError = vi.fn();
    const instance = new AnimationInstance(def, config({ width: 1920, height: 1080 }), onError);
    const input = new MidiInputState();
    for (const note of [10, 48, 60, 72, 120]) {
      const on = noteOn(note);
      input.apply(on);
      instance.offer(on, []);
    }
    for (let i = 0; i < 20; i++) instance.update(1 / 60, input);
    input.releaseAll(); // as panic does: no note-off arrives
    for (let i = 0; i < 400; i++) instance.update(1 / 60, input);
    instance.showFinal();
    instance.destroy();
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('glyph burst', () => {
  it('starts where the key is, or where it is told to', () => {
    expect(burstOrigin('where the key is', 36, 1000, 500, 0.5)).toEqual({ x: 0, y: 500 });
    expect(burstOrigin('where the key is', 84, 1000, 500, 0.5)).toEqual({ x: 1000, y: 500 });
    expect(burstOrigin('where the key is', 200, 1000, 500, 0.5).x).toBe(1000);
    expect(burstOrigin('centre', 60, 1000, 500, 0.5)).toEqual({ x: 500, y: 250 });
    expect(burstOrigin('bottom centre', null, 1000, 500, 0.5)).toEqual({ x: 500, y: 500 });
    for (const roll of [0, 0.3, 0.999]) {
      const at = burstOrigin('anywhere', null, 1000, 500, roll);
      expect(at.x).toBeGreaterThanOrEqual(100);
      expect(at.x).toBeLessThanOrEqual(900);
      expect(at.y).toBeGreaterThanOrEqual(150);
      expect(at.y).toBeLessThanOrEqual(400);
      // A mapped trigger has no key, so it lands somewhere along the bottom.
      expect(burstOrigin('where the key is', null, 1000, 500, roll).y).toBe(500);
    }
  });

  it('sets up, runs and shows its final state without a GPU', () => {
    const def = getAnimation('glyph-burst');
    if (!def) throw new Error('missing');
    const onError = vi.fn();
    const instance = new AnimationInstance(def, config({ width: 1920, height: 1080 }), onError);
    const input = new MidiInputState();
    instance.offer(noteOn(60), []);
    instance.trigger(1);
    for (let i = 0; i < 10; i++) instance.update(1 / 60, input);
    instance.showFinal();
    instance.destroy();
    expect(onError).not.toHaveBeenCalled();
    expect(def.listensToSound(def.parseParams({}))).toBe(false);
    expect(def.listensToSound(def.parseParams({ soundBeats: true }))).toBe(true);
  });
});

describe('how animations present themselves in the editor', () => {
  it('every animation has a short summary for the Add animation menu', () => {
    for (const animation of listAnimations()) {
      expect(animation.summary.length, animation.id).toBeGreaterThan(5);
      expect(animation.summary.length, animation.id).toBeLessThanOrEqual(40);
    }
  });

  it('groups name real parameters, each at most once', () => {
    for (const animation of listAnimations()) {
      const keys = controlsFor(animation).map((c) => c.key);
      const grouped = animation.groups.flatMap((g) => g.params);
      for (const key of grouped) expect(keys, `${animation.id}: ${key}`).toContain(key);
      expect(new Set(grouped).size, animation.id).toBe(grouped.length);
      for (const group of animation.groups) {
        expect(group.title.length, animation.id).toBeGreaterThan(0);
        expect(group.params.length, `${animation.id}: ${group.title}`).toBeGreaterThan(0);
      }
    }
  });

  it('animations with many settings are grouped, and leave nothing out', () => {
    for (const animation of listAnimations()) {
      const keys = controlsFor(animation).map((c) => c.key);
      if (keys.length <= 11) continue;
      const grouped = new Set(animation.groups.flatMap((g) => g.params));
      expect(
        keys.filter((k) => !grouped.has(k)),
        animation.id,
      ).toEqual([]);
    }
  });
});

describe('sound spectrum', () => {
  it('spreads the columns over every band, low on the left', () => {
    expect(bandForColumn(0, 32)).toBe(0);
    expect(bandForColumn(31, 32)).toBe(31);
    expect(bandForColumn(8, 17)).toBe(15.5);
    expect(bandForColumn(0, 1)).toBe(0);
  });

  it('gives each key in range a column and ignores keys outside it', () => {
    expect(columnForNote(36, 32)).toBe(0);
    expect(columnForNote(96, 32)).toBe(31);
    expect(columnForNote(66, 32)).toBe(16);
    expect(columnForNote(20, 32)).toBe(-1);
    expect(columnForNote(100, 32)).toBe(-1);
  });
});

describe('sheet music: where notes sit and how they are spelled', () => {
  it('puts E4 on the bottom line of the treble stave and middle C one ledger below', () => {
    expect(spellNote(64, 0)).toEqual({ step: 30, accidental: 'none' });
    expect(spellNote(60, 0)).toEqual({ step: 28, accidental: 'none' });
    expect(ledgerSteps(28, TREBLE)).toEqual([28]);
    expect(ledgerSteps(30, TREBLE)).toEqual([]);
    expect(ledgerSteps(42, TREBLE)).toEqual([40, 42]);
    expect(ledgerSteps(14, BASS)).toEqual([16, 14]);
  });

  it('writes the F sharp major scale with no accidentals, E sharp included', () => {
    const fSharp = KEY_SIGNATURES['F#'];
    const scale = [66, 68, 70, 71, 73, 75, 77, 78];
    expect(scale.map((n) => spellNote(n, fSharp).accidental)).toEqual(Array(8).fill('none'));
    expect(scale.map((n) => spellNote(n, fSharp).step)).toEqual([31, 32, 33, 34, 35, 36, 37, 38]);
    expect(scale.map((n) => spelledName(n, fSharp))).toEqual([
      'F♯',
      'G♯',
      'A♯',
      'B',
      'C♯',
      'D♯',
      'E♯',
      'F♯',
    ]);
    // A white key that the signature sharpens needs a natural sign.
    expect(spellNote(67, fSharp)).toEqual({ step: 32, accidental: 'natural' });
  });

  it('uses sharps in sharp keys and flats in flat keys for notes outside the key', () => {
    expect(spellNote(61, 0)).toEqual({ step: 28, accidental: 'sharp' });
    expect(spellNote(61, KEY_SIGNATURES.F)).toEqual({ step: 29, accidental: 'flat' });
    expect(spellNote(70, KEY_SIGNATURES.F)).toEqual({ step: 34, accidental: 'none' });
    expect(spellNote(71, KEY_SIGNATURES.F)).toEqual({ step: 34, accidental: 'natural' });
    expect(spelledName(63, KEY_SIGNATURES.Eb)).toBe('E♭');
  });

  it('writes key signatures in the usual order and splits notes between two staves', () => {
    expect(signatureSteps(2)).toEqual([38, 35]);
    expect(signatureSteps(-2)).toEqual([34, 37]);
    expect(signatureSteps(0)).toEqual([]);
    expect(staveFor(28, 'both')).toBe(TREBLE);
    expect(staveFor(27, 'both')).toBe(BASS);
    expect(staveFor(10, 'treble')).toBe(TREBLE);
  });
});

describe('notes that reveal steps', () => {
  it('reads a list of notes in the order written and skips what it cannot read', () => {
    expect(parseNoteList('F#4 G#4, A#4 B4')).toEqual([66, 68, 70, 71]);
    expect(parseNoteList('c bb3 60 nope H2')).toEqual([60, 58, 60]);
    expect(parseNoteList('')).toEqual([]);
  });

  it('lets any key through without a list, and only the right note with one', () => {
    expect(revealsStep([], 0, 40)).toBe(true);
    const scale = [66, 68, 70];
    expect(revealsStep(scale, 0, 66)).toBe(true);
    expect(revealsStep(scale, 0, 54)).toBe(true); // any octave
    expect(revealsStep(scale, 0, 68)).toBe(false);
    expect(revealsStep(scale, 1, 68)).toBe(true);
    expect(revealsStep(scale, 3, 66)).toBe(true); // the list repeats
    expect(revealsStep(scale, 1, null)).toBe(true); // a mapped trigger
  });
});
