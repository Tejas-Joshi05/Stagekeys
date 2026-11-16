import type { Migration } from './index';

/**
 * Version 4 → 5. Version 5 lets a slide carry music. Every older slide gets
 * `music: null` (no music), so it plays exactly as before. Audio files are
 * ordinary assets, so the assets map needs nothing.
 */
export const slideMusic: Migration = (deck) => {
  if (!Array.isArray(deck.slides)) return deck;
  return {
    ...deck,
    slides: deck.slides.map((slide: unknown) => {
      if (typeof slide !== 'object' || slide === null || Array.isArray(slide)) return slide;
      const s = slide as Record<string, unknown>;
      return 'music' in s ? s : { ...s, music: null };
    }),
  };
};
