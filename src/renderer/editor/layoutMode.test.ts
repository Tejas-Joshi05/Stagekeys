import { describe, expect, it } from 'vitest';
import { choiceStyle } from './layoutMode';

describe('how the studio shows a choice', () => {
  it('lays short options out as chips', () => {
    expect(choiceStyle(['riso on light', 'ink', 'glow on dark'])).toBe('chips');
    expect(choiceStyle(['tulip', 'maple', 'lily', 'branch', 'squill', 'ficus', 'rowan'])).toBe(
      'chips',
    );
  });

  it('lists a few long options, and keeps a menu for long lists and empty choices', () => {
    expect(
      choiceStyle([
        'Any key that is not mapped to something else',
        'Keys in a zone',
        'Keys in a note range',
        'Only keys mapped to it',
      ]),
    ).toBe('list');
    expect(choiceStyle(Array.from({ length: 20 }, (_, i) => `Option ${i}`))).toBe('menu');
    expect(choiceStyle(['Choose a zone…', 'Top octave'])).toBe('menu');
    expect(choiceStyle(['Only one'])).toBe('menu');
  });
});
