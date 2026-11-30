import type { Container } from 'pixi.js';
import { z } from 'zod';
import type { AudioLevels } from '../audio';

/** What an animation reacts to. Shown in the editor so you know what will drive it. */
export type MidiInputKind =
  | 'trigger'
  | 'velocity'
  | 'heldNotes'
  | 'cc'
  | 'pitchBend'
  | 'sustain'
  /** Sound input: loudness, bass, mid, treble and beats. */
  | 'audio';

/** What a numeric parameter can follow: MIDI values, or the loudness of the sound input. */
export type BindingSource =
  | 'velocity'
  | 'cc'
  | 'pitchBend'
  | 'note'
  | 'audioLevel'
  | 'audioBass'
  | 'audioMid'
  | 'audioTreble'
  | 'audioBeat';

/** One "go" signal: a key press that passed the element's note filter, or a mapped trigger action. */
export interface Trigger {
  /** 0..1. Velocity for key presses; the mapping's shaped value for mapped triggers. */
  value: number;
  /** MIDI note number, or null when the trigger came from a mapping rather than a key. */
  note: number | null;
}

/**
 * Where an animation is listed in the editor's animation browser. Every
 * animation picks one, so the browser stays tidy however many there are.
 */
export type AnimationCategory = 'art' | 'playing' | 'reveal' | 'sound';

/** The browser's headings, in the order it shows them. */
export const ANIMATION_CATEGORIES: readonly {
  id: AnimationCategory;
  title: string;
  hint: string;
}[] = [
  { id: 'art', title: 'Artwork', hint: 'ASCII and riso pieces that come alive' },
  { id: 'playing', title: 'Answers your playing', hint: 'something happens on every note' },
  { id: 'reveal', title: 'Explain and reveal', hint: 'step through an idea, key by key' },
  { id: 'sound', title: 'Follows sound', hint: 'moves with the music or the room' },
];

export interface AnimationProgress {
  done: number;
  total: number;
}

export interface FrameInfo {
  /** Seconds since this instance was set up. */
  time: number;
  /** Seconds since the previous frame (capped, so a stall never causes a jump). */
  dt: number;
  frame: number;
}

export interface AnimationInputs<P> {
  /** Parameters for this frame, with MIDI bindings and overrides already applied. */
  params: P;
  triggers: readonly Trigger[];
  /** Notes released this frame. */
  releases: readonly number[];
  /** Currently held notes: note number → velocity (1..127). */
  held: ReadonlyMap<number, number>;
  /** Current position of a controller, 0..1. */
  cc: (controller: number) => number;
  /** -1..1. */
  pitchBend: number;
  sustain: boolean;
  /**
   * Sound input this frame, each value 0..1, already shaped by the app's
   * sensitivity setting. All zero (and `active` false) when sound input is off.
   */
  audio: Readonly<AudioLevels>;
}

export interface AnimationContext<P> {
  /** Draw into this. Local coordinates run from (0,0) to (width,height). */
  root: Container;
  width: number;
  height: number;
  params: P;
  /**
   * Register anything that needs destroying and is not a child of `root`
   * (generated textures, filters). The host destroys these after teardown.
   */
  own<T extends { destroy(): void }>(resource: T): T;
}

export interface AnimationDefinition<S extends z.ZodObject, State> {
  id: string;
  name: string;
  description: string;
  /** Parameter schema. Every field needs a default; the properties panel is generated from it. */
  params: S;
  inputs: readonly MidiInputKind[];
  /** A few words for the animation browser: "plants that ripple as you play". */
  summary?: string;
  /** Which heading of the animation browser it is listed under. */
  category: AnimationCategory;
  /**
   * Headings for the properties panel, each with the parameters under it, in
   * order. Worth adding once there are more than ten or so parameters.
   * Parameters left out are listed last under "More".
   */
  groups?: readonly ParamGroup<keyof z.infer<S> & string>[];
  /** Size of a newly placed instance, in slide pixels. */
  defaultSize?: { width: number; height: number };
  /** Bindings a newly placed instance starts with. */
  defaultBindings?: readonly DefaultBinding[];
  setup(ctx: AnimationContext<z.infer<S>>): State;
  update(state: State, frame: FrameInfo, inputs: AnimationInputs<z.infer<S>>): void;
  /** Release anything `setup` created that is not under `root` or registered with `own`. */
  teardown(state: State): void;
  /** Draw the finished state, for thumbnails and the PNG/PDF backup export. */
  showFinal?(state: State, params: z.infer<S>): void;
  /**
   * For animations that are stepped through with key presses: how far along
   * they are. The presenter view shows it, so the speaker knows how many
   * presses are left before moving on. Must be cheap: it is polled.
   */
  progress?(state: State): AnimationProgress;
  /**
   * Parameters read in `setup` (layout, counts, text). Changing one rebuilds
   * the instance; every other parameter is picked up live, so tweaking a colour
   * in the editor does not restart the animation. Leave out to rebuild on any change.
   */
  rebuildOn?: readonly (keyof z.infer<S> & string)[];
  /** Starting values that suit the slide it is placed on (light inks on dark slides, and so on). */
  paramsFor?(slide: { dark: boolean }): Partial<z.infer<S>>;
  /**
   * True if, with these settings, the animation moves to the sound input by
   * itself (not through a binding). Used to warn before a show that sound input is off.
   */
  listensToSound?(params: z.infer<S>): boolean;
}

export interface ParamGroup<K extends string = string> {
  title: string;
  params: readonly K[];
}

export interface DefaultBinding {
  param: string;
  source: BindingSource;
  controller?: number;
  min: number;
  max: number;
}

export type ParamValues = Record<string, unknown>;

/** A definition with its parameter types erased, so different animations can share one registry. */
export interface RegisteredAnimation {
  id: string;
  name: string;
  description: string;
  summary: string;
  category: AnimationCategory;
  groups: readonly ParamGroup[];
  schema: z.ZodObject;
  inputs: readonly MidiInputKind[];
  defaultSize: { width: number; height: number };
  defaultBindings: readonly DefaultBinding[];
  /** Validates stored parameters, falling back to defaults for anything invalid. */
  parseParams(raw: unknown): ParamValues;
  setup(ctx: AnimationContext<ParamValues>): unknown;
  update(state: unknown, frame: FrameInfo, inputs: AnimationInputs<ParamValues>): void;
  teardown(state: unknown): void;
  showFinal: ((state: unknown, params: ParamValues) => void) | null;
  progress: ((state: unknown) => AnimationProgress) | null;
  /** Parameters that need a rebuild when changed; null means all of them. */
  rebuildOn: readonly string[] | null;
  /** Parameters to store on a newly placed instance; empty means "all defaults". */
  paramsFor(slide: { dark: boolean }): ParamValues;
  listensToSound(params: ParamValues): boolean;
}

export function defineAnimation<S extends z.ZodObject, State>(
  def: AnimationDefinition<S, State>,
): RegisteredAnimation {
  type P = z.infer<S>;
  const defaults = def.params.parse({}) as ParamValues;
  const showFinal = def.showFinal;
  const progress = def.progress;
  return {
    id: def.id,
    name: def.name,
    description: def.description,
    summary: def.summary ?? '',
    category: def.category,
    groups: def.groups ?? [],
    schema: def.params,
    inputs: def.inputs,
    defaultSize: def.defaultSize ?? { width: 600, height: 600 },
    defaultBindings: def.defaultBindings ?? [],
    parseParams(raw) {
      const source = typeof raw === 'object' && raw !== null ? (raw as ParamValues) : {};
      const whole = def.params.safeParse(source);
      if (whole.success) return whole.data as ParamValues;
      // Keep every individually valid value; only the bad ones fall back to defaults.
      const out: ParamValues = { ...defaults };
      for (const key of Object.keys(defaults)) {
        if (!(key in source)) continue;
        const one = def.params.safeParse({ ...defaults, [key]: source[key] });
        if (one.success) out[key] = (one.data as ParamValues)[key];
      }
      return out;
    },
    setup: (ctx) => def.setup(ctx as AnimationContext<P>),
    update: (state, frame, inputs) =>
      def.update(state as State, frame, inputs as AnimationInputs<P>),
    teardown: (state) => def.teardown(state as State),
    showFinal: showFinal ? (state, params) => showFinal(state as State, params as P) : null,
    progress: progress ? (state) => progress(state as State) : null,
    rebuildOn: def.rebuildOn ?? null,
    paramsFor: (slide) => ({ ...(def.paramsFor?.(slide) ?? {}) }) as ParamValues,
    listensToSound: (params) => def.listensToSound?.(params as P) ?? false,
  };
}

// ── Parameter helpers ───────────────────────────────────────────────────────
// Small wrappers so animation files read cleanly and the editor knows which
// control to show. `title` becomes the label; `ui` picks a specialised control.

export const param = {
  number: (title: string, def: number, min: number, max: number, step = 0.01) =>
    z.number().min(min).max(max).default(def).meta({ title, step }),
  integer: (title: string, def: number, min: number, max: number) =>
    z.number().int().min(min).max(max).default(def).meta({ title, step: 1 }),
  boolean: (title: string, def: boolean) => z.boolean().default(def).meta({ title }),
  colour: (title: string, def: string) =>
    z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default(def)
      .meta({ title, ui: 'colour' }),
  choice: <const T extends readonly [string, ...string[]]>(
    title: string,
    options: T,
    def: T[number],
  ) => z.enum(options).default(def).meta({ title }),
  text: (title: string, def: string) => z.string().default(def).meta({ title, ui: 'multiline' }),
  font: (title: string, def: string) => z.string().min(1).default(def).meta({ title, ui: 'font' }),
};
