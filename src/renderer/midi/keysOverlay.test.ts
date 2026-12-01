import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../ipc/settings';
import { midiBytes, OVERLAY_W, overlayHit } from './keysOverlay';
import { parseMidi } from './parse';

const profile = DEFAULT_SETTINGS.controller;
const LOW = 48; // C3: whites C3 D3 E3 F3 G3 A3 B3 C4 … C5 (15 of them)
const kw = (OVERLAY_W - 16) / 15;
const whiteX = (i: number): number => 8 + (i + 0.5) * kw;

describe('playing the keys picture: what a click lands on', () => {
  it('finds white keys below the black ones, in the octave on screen', () => {
    expect(overlayHit(whiteX(0), 100, profile, LOW)).toMatchObject({ kind: 'key', note: 48 });
    expect(overlayHit(whiteX(7), 100, profile, LOW)).toMatchObject({ kind: 'key', note: 60 });
    expect(overlayHit(whiteX(14), 100, profile, 60)).toMatchObject({ kind: 'key', note: 84 });
  });

  it('finds black keys over the gap between whites', () => {
    // C#3 sits over the line between C3 and D3.
    expect(overlayHit(8 + kw, 70, profile, LOW)).toMatchObject({ kind: 'key', note: 49 });
    // Low on the same spot is the white key under it.
    expect(overlayHit(8 + kw + 2, 100, profile, LOW)).toMatchObject({ kind: 'key', note: 50 });
  });

  it('plays harder lower on a key', () => {
    const top = overlayHit(whiteX(3), 62, profile, LOW);
    const bottom = overlayHit(whiteX(3), 108, profile, LOW);
    if (top?.kind !== 'key' || bottom?.kind !== 'key') throw new Error('missed the key');
    expect(top.velocity).toBeLessThan(50);
    expect(bottom.velocity).toBeGreaterThan(120);
  });

  it('finds pads (1-4 on the bottom row), knobs and both wheels', () => {
    expect(overlayHit(55, 40, profile, LOW)).toMatchObject({ kind: 'pad', index: 0, note: 36 });
    expect(overlayHit(55, 17, profile, LOW)).toMatchObject({ kind: 'pad', index: 4, note: 40 });
    expect(overlayHit(180, 17, profile, LOW)).toMatchObject({ kind: 'knob', index: 0, cc: 70 });
    expect(overlayHit(267, 39, profile, LOW)).toMatchObject({ kind: 'knob', index: 7, cc: 77 });
    expect(overlayHit(14, 29, profile, LOW)).toMatchObject({ kind: 'pitch', value: 0 });
    const up = overlayHit(14, 11, profile, LOW);
    expect(up?.kind === 'pitch' && up.value).toBeGreaterThan(0.9);
    const full = overlayHit(27, 10, profile, LOW);
    expect(full?.kind === 'mod' && full.value).toBe(127);
    expect(overlayHit(21, 54, profile, LOW)).toEqual({ kind: 'sustain' });
    expect(overlayHit(150, 54, profile, LOW)).toBeNull();
  });
});

describe('playing the keys picture: the MIDI it sends', () => {
  it('sends what the parser reads back as the same press', () => {
    expect(parseMidi(midiBytes.noteOn(1, 60, 100))).toMatchObject({
      type: 'noteOn',
      channel: 1,
      note: 60,
      velocity: 100,
    });
    expect(parseMidi(midiBytes.noteOn(10, 36, 90))).toMatchObject({ type: 'noteOn', channel: 10 });
    expect(parseMidi(midiBytes.noteOff(1, 60))).toMatchObject({ type: 'noteOff', note: 60 });
    expect(parseMidi(midiBytes.cc(1, 70, 64))).toMatchObject({
      type: 'cc',
      controller: 70,
      value: 64,
    });
    for (const bend of [-1, -0.5, 0, 0.5, 1]) {
      const parsed = parseMidi(midiBytes.pitchBend(1, bend));
      expect(parsed?.type === 'pitchBend' && parsed.value).toBeCloseTo(bend, 3);
    }
  });
});
