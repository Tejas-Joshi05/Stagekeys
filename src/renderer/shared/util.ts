export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const clamp01 = (value: number): number => clamp(value, 0, 1);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** Short random id, e.g. "el_k3v9x0qa2m". */
export function newId(prefix: string): string {
  const bytes = new Uint8Array(10);
  globalThis.crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return `${prefix}_${out}`;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** MIDI note number to name, with middle C (60) as C4. */
export function noteName(note: number): string {
  return `${NOTE_NAMES[((note % 12) + 12) % 12]}${Math.floor(note / 12) - 1}`;
}

export function isBlackKey(note: number): boolean {
  return [1, 3, 6, 8, 10].includes(((note % 12) + 12) % 12);
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Parses "#rgb" or "#rrggbb" into a 0xRRGGBB number. Falls back to white. */
export function hexToNumber(hex: string): number {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) return 0xffffff;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return parseInt(h, 16);
}

/** True for colours dark enough that light ink reads better on them (relative luminance below 0.4). */
export function isDarkColour(hex: string): boolean {
  const n = hexToNumber(hex);
  const lin = (c: number): number => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const l = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return l < 0.4;
}

const NOTE_CLASS: Readonly<Record<string, number>> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/**
 * Reads notes in the order written: "F#4 G#4 A#4 B4", "Bb3, 60". A name with
 * no octave lands in octave 4. Parts that cannot be read are left out, so a
 * half-typed list still works.
 */
export function parseNoteList(text: string): number[] {
  const out: number[] = [];
  for (const part of text.split(/[\s,+]+/)) {
    if (part === '') continue;
    let note: number;
    if (/^\d+$/.test(part)) {
      note = Number(part);
    } else {
      const found = /^([a-g])([#♯b♭]?)(-?\d+)?$/i.exec(part);
      const base = NOTE_CLASS[(found?.[1] ?? '').toLowerCase()];
      if (!found || base === undefined) continue;
      const accidental = found[2] === '#' || found[2] === '♯' ? 1 : found[2] ? -1 : 0;
      note = ((found[3] === undefined ? 4 : Number(found[3])) + 1) * 12 + base + accidental;
    }
    if (Number.isInteger(note) && note >= 0 && note <= 127) out.push(note);
  }
  return out;
}
