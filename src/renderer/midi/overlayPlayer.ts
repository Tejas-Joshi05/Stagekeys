import type { ControllerProfile } from '../../ipc/settings';
import { MOD_CC } from './controller';
import type { MidiInputState } from './inputState';
import {
  KEYS_CHANNEL,
  midiBytes,
  modAt,
  pitchAt,
  type KeysOverlay,
  type OverlayHit,
} from './keysOverlay';
import { SUSTAIN_CC } from './types';

/** Where the picture's MIDI goes: into this window's bus, or to the stage during a show. */
export type MidiSend = (bytes: number[]) => void;

type Gesture =
  | { kind: 'note'; channel: number; note: number; pad: boolean }
  | { kind: 'knob'; cc: number; startY: number; startValue: number; last: number }
  | { kind: 'pitch'; last: number }
  | { kind: 'mod'; last: number }
  | { kind: 'none' };

const KNOB_UNITS_PER_STEP = 1 / 2.2; // about 58 drawing units for the whole sweep

/**
 * Plays the keys picture with a mouse or trackpad. Keys and pads sound while
 * held (slide across them for a glissando; lower on a key is harder), knobs
 * turn by dragging up and down, the mod wheel follows the pointer, the pitch
 * wheel does too and springs back on release, and the pedal toggles.
 *
 * Every gesture becomes the MIDI bytes a real MPK mini would send, so
 * mappings, animations and the piano treat a click exactly like a press.
 * Nothing here touches React; held notes are always released on pointer up,
 * when the window loses focus, and when the picture goes away.
 */
export class OverlayPlayer {
  private readonly gestures = new Map<number, Gesture>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly overlay: KeysOverlay,
    private readonly input: MidiInputState,
    private readonly profile: () => ControllerProfile,
    private readonly send: () => MidiSend,
  ) {}

  attach(): void {
    this.canvas.addEventListener('pointerdown', this.onDown);
    this.canvas.addEventListener('pointermove', this.onMove);
    this.canvas.addEventListener('pointerup', this.onUp);
    this.canvas.addEventListener('pointercancel', this.onUp);
    this.canvas.addEventListener('lostpointercapture', this.onUp);
    window.addEventListener('blur', this.releaseAll);
  }

  detach(): void {
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onUp);
    this.canvas.removeEventListener('lostpointercapture', this.onUp);
    window.removeEventListener('blur', this.releaseAll);
    this.releaseAll();
  }

  private emit(bytes: number[]): void {
    try {
      this.send()(bytes);
    } catch {
      // A click must never break the editor or the show.
    }
  }

  private local(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private hit(e: PointerEvent): OverlayHit | null {
    const { x, y } = this.local(e);
    return this.overlay.hitAt(x, y, this.profile());
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    const hit = this.hit(e);
    if (!hit) return;
    // The picture sits over the slide: a press on it must not also select or drag.
    e.preventDefault();
    e.stopPropagation();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Capture is a nicety; without it the gesture ends when the pointer leaves.
    }
    const profile = this.profile();
    switch (hit.kind) {
      case 'key':
      case 'pad': {
        const channel = hit.kind === 'pad' ? profile.padChannel : KEYS_CHANNEL;
        this.emit(midiBytes.noteOn(channel, hit.note, hit.velocity));
        this.gestures.set(e.pointerId, {
          kind: 'note',
          channel,
          note: hit.note,
          pad: hit.kind === 'pad',
        });
        return;
      }
      case 'knob': {
        const value = this.input.cc[hit.cc] ?? 0;
        this.gestures.set(e.pointerId, {
          kind: 'knob',
          cc: hit.cc,
          startY: e.clientY,
          startValue: value,
          last: value,
        });
        return;
      }
      case 'pitch':
        this.emit(midiBytes.pitchBend(KEYS_CHANNEL, hit.value));
        this.gestures.set(e.pointerId, { kind: 'pitch', last: hit.value });
        return;
      case 'mod':
        this.emit(midiBytes.cc(KEYS_CHANNEL, MOD_CC, hit.value));
        this.gestures.set(e.pointerId, { kind: 'mod', last: hit.value });
        return;
      case 'sustain':
        this.emit(midiBytes.cc(KEYS_CHANNEL, SUSTAIN_CC, this.input.sustain ? 0 : 127));
        this.gestures.set(e.pointerId, { kind: 'none' });
        return;
    }
  };

  private readonly onMove = (e: PointerEvent): void => {
    const g = this.gestures.get(e.pointerId);
    if (!g) return;
    const units = (): number => this.overlay.toUnits(this.local(e).y);
    switch (g.kind) {
      case 'note': {
        // Sliding onto another key (or pad) moves the note there.
        const hit = this.hit(e);
        if (!hit || hit.kind !== (g.pad ? 'pad' : 'key') || hit.note === g.note) return;
        this.emit(midiBytes.noteOff(g.channel, g.note));
        this.emit(midiBytes.noteOn(g.channel, hit.note, hit.velocity));
        g.note = hit.note;
        return;
      }
      case 'knob': {
        const steps = this.overlay.toUnits(g.startY - e.clientY) / KNOB_UNITS_PER_STEP;
        const value = Math.max(0, Math.min(127, Math.round(g.startValue + steps)));
        if (value === g.last) return;
        g.last = value;
        this.emit(midiBytes.cc(KEYS_CHANNEL, g.cc, value));
        return;
      }
      case 'pitch': {
        const value = Math.round(pitchAt(units()) * 64) / 64;
        if (value === g.last) return;
        g.last = value;
        this.emit(midiBytes.pitchBend(KEYS_CHANNEL, value));
        return;
      }
      case 'mod': {
        const value = modAt(units());
        if (value === g.last) return;
        g.last = value;
        this.emit(midiBytes.cc(KEYS_CHANNEL, MOD_CC, value));
        return;
      }
      case 'none':
        return;
    }
  };

  private readonly onUp = (e: PointerEvent): void => {
    this.release(e.pointerId);
  };

  private release(id: number): void {
    const g = this.gestures.get(id);
    if (!g) return;
    this.gestures.delete(id);
    if (g.kind === 'note') this.emit(midiBytes.noteOff(g.channel, g.note));
    // The pitch wheel springs back, as the real one does.
    if (g.kind === 'pitch' && g.last !== 0) this.emit(midiBytes.pitchBend(KEYS_CHANNEL, 0));
  }

  /** Lets go of everything held: on blur and when the picture is removed. No stuck notes. */
  readonly releaseAll = (): void => {
    for (const id of [...this.gestures.keys()]) this.release(id);
  };
}
