import type { Slide } from '../deck';

/** One song on the music lane: the slides it plays over, in slide order. */
export interface MusicSpan {
  /** Index of the slide that starts it. */
  from: number;
  /** Index of the last slide it plays on. */
  to: number;
  slideId: string;
  assetId: string;
  keepPlaying: boolean;
}

/**
 * Where each song plays when the slides are shown in order, as the stage does
 * it: a slide's song starts when the slide arrives, and with "keep playing" it
 * carries on through the following slides until one with music of its own.
 */
export function musicSpans(slides: readonly Pick<Slide, 'id' | 'music'>[]): MusicSpan[] {
  const spans: MusicSpan[] = [];
  let open: MusicSpan | null = null;
  slides.forEach((slide, i) => {
    if (slide.music) {
      const span: MusicSpan = {
        from: i,
        to: i,
        slideId: slide.id,
        assetId: slide.music.assetId,
        keepPlaying: slide.music.keepPlaying,
      };
      spans.push(span);
      open = span.keepPlaying ? span : null;
    } else if (open) {
      open.to = i;
    }
  });
  return spans;
}
