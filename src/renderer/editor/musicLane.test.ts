import { describe, expect, it } from 'vitest';
import { musicSpans } from './musicLane';

const slide = (id: string, song?: string, keepPlaying = false) => ({
  id,
  music: song
    ? { assetId: song, volume: 0.8, start: 0, fadeIn: 0, fadeOut: 1500, keepPlaying }
    : null,
});

describe('music lane', () => {
  it('is empty without music', () => {
    expect(musicSpans([slide('a'), slide('b')])).toEqual([]);
  });

  it('plays a song on its own slide unless it keeps playing', () => {
    const spans = musicSpans([
      slide('a', 'intro'),
      slide('b'),
      slide('c', 'outro', true),
      slide('d'),
      slide('e'),
    ]);
    expect(spans.map((s) => [s.assetId, s.from, s.to])).toEqual([
      ['intro', 0, 0],
      ['outro', 2, 4],
    ]);
  });

  it('stops carrying a song at the next slide with music', () => {
    const spans = musicSpans([slide('a', 'one', true), slide('b'), slide('c', 'two'), slide('d')]);
    expect(spans.map((s) => [s.assetId, s.from, s.to])).toEqual([
      ['one', 0, 1],
      ['two', 2, 2],
    ]);
  });
});
