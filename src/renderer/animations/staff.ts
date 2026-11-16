/*
 * Where a MIDI note sits on a stave, and how it is spelled in a key.
 * Plain arithmetic, no drawing, so it can be tested.
 *
 * A "step" counts lines and spaces upwards: C0 is 0, each letter is one step,
 * each octave seven. E4 (the bottom line of the treble stave) is step 30.
 */

/** Major keys the sheet music can be written in: positive counts sharps, negative flats. */
export const KEY_SIGNATURES = {
  C: 0,
  G: 1,
  D: 2,
  A: 3,
  E: 4,
  B: 5,
  'F#': 6,
  F: -1,
  Bb: -2,
  Eb: -3,
  Ab: -4,
  Db: -5,
} as const;
export type KeyName = keyof typeof KEY_SIGNATURES;
export const KEY_NAMES = Object.keys(KEY_SIGNATURES) as [KeyName, ...KeyName[]];

/** Letters as indices: C 0, D 1, E 2, F 3, G 4, A 5, B 6. */
const NATURAL_CLASS = [0, 2, 4, 5, 7, 9, 11] as const;
/** The order sharps and flats are added to a key signature, as letters. */
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6] as const;
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3] as const;
/** Where each sharp or flat of a key signature is written on the treble stave (steps). */
const SHARP_STEPS = [38, 35, 39, 36, 33, 37, 34] as const;
const FLAT_STEPS = [34, 37, 33, 36, 32, 35, 31] as const;

export const TREBLE = { low: 30, high: 38, middle: 34 } as const;
export const BASS = { low: 18, high: 26, middle: 22 } as const;
/** Middle C: the ledger line between the two staves. */
export const MIDDLE_C_STEP = 28;

export type Accidental = 'none' | 'sharp' | 'flat' | 'natural';

export interface Spelling {
  /** Line or space, counted upwards from C0. */
  step: number;
  /** What has to be written in front of the note in this key. */
  accidental: Accidental;
}

/** How far each letter is raised (+1) or lowered (-1) by a key signature. */
export function keyAlterations(signature: number): number[] {
  const alter = [0, 0, 0, 0, 0, 0, 0];
  const order = signature >= 0 ? SHARP_ORDER : FLAT_ORDER;
  for (let i = 0; i < Math.min(7, Math.abs(signature)); i++) {
    const letter = order[i];
    if (letter !== undefined) alter[letter] = signature >= 0 ? 1 : -1;
  }
  return alter;
}

/** Steps on the treble stave where a key signature's sharps or flats are written. */
export function signatureSteps(signature: number): number[] {
  const steps = signature >= 0 ? SHARP_STEPS : FLAT_STEPS;
  return steps.slice(0, Math.min(7, Math.abs(signature)));
}

/**
 * Spells a MIDI note in a major key. Notes of the key need no accidental (the
 * key signature covers them). Others are written as a natural where that
 * cancels the signature, and otherwise as a sharp in sharp keys or a flat in
 * flat keys.
 */
export function spellNote(note: number, signature: number): Spelling {
  const alter = keyAlterations(signature);
  const pc = ((note % 12) + 12) % 12;
  const letterAt = (wanted: number): number =>
    NATURAL_CLASS.findIndex(
      (natural, letter) => (natural + (alter[letter] ?? 0) + 12) % 12 === wanted,
    );

  let letter = letterAt(pc);
  let alteration = letter >= 0 ? (alter[letter] ?? 0) : 0;
  let accidental: Accidental = 'none';
  if (letter < 0) {
    const sharpKey = signature >= 0;
    // The neighbour the signature altered towards us: cancelling it gives this note.
    const altered = letterAt((pc + (sharpKey ? 1 : 11)) % 12);
    if (altered >= 0 && (alter[altered] ?? 0) === (sharpKey ? 1 : -1)) {
      letter = altered;
      alteration = 0;
      accidental = 'natural';
    } else {
      letter = letterAt((pc + (sharpKey ? 11 : 1)) % 12);
      if (letter < 0) letter = 0;
      alteration = (alter[letter] ?? 0) + (sharpKey ? 1 : -1);
      accidental = sharpKey ? 'sharp' : 'flat';
    }
  }
  const natural = note - alteration;
  return { step: (Math.floor(natural / 12) - 1) * 7 + letter, accidental };
}

/** The stave a note is written on when both are shown: middle C and above go on the treble. */
export function staveFor(
  step: number,
  clef: 'treble' | 'bass' | 'both',
): { low: number; high: number; middle: number } {
  if (clef === 'treble') return TREBLE;
  if (clef === 'bass') return BASS;
  return step >= MIDDLE_C_STEP ? TREBLE : BASS;
}

/** Steps of the short ledger lines a note needs outside its stave. */
export function ledgerSteps(step: number, stave: { low: number; high: number }): number[] {
  const out: number[] = [];
  for (let s = stave.low - 2; s >= step; s -= 2) out.push(s);
  for (let s = stave.high + 2; s <= step; s += 2) out.push(s);
  return out;
}

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;

/** "F♯", "B", "E♯": the note's name as spelled in the key, without its octave. */
export function spelledName(note: number, signature: number): string {
  const { step } = spellNote(note, signature);
  const letter = ((step % 7) + 7) % 7;
  const natural = (Math.floor(step / 7) + 1) * 12 + (NATURAL_CLASS[letter] ?? 0);
  const diff = note - natural;
  return `${LETTERS[letter] ?? '?'}${diff > 0 ? '♯' : diff < 0 ? '♭' : ''}`;
}
