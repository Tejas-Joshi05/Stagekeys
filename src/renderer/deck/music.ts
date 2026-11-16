import type { Deck, Slide } from './schema';

/** What the music player needs to play a slide's song. Matches `MusicCue` in audio/. */
export interface SlideMusicCue {
  file: string;
  mime: string;
  name: string;
  volume: number;
  start: number;
  fadeIn: number;
}

/** The song a slide asks for, or null if it has none or its file is missing from the deck. */
export function musicCueFor(deck: Deck, slide: Slide | undefined): SlideMusicCue | null {
  const music = slide?.music;
  const asset = music ? deck.assets[music.assetId] : undefined;
  if (!music || !asset || !asset.mime.startsWith('audio/')) return null;
  return {
    file: asset.file,
    mime: asset.mime,
    name: asset.name || 'Music',
    volume: music.volume,
    start: music.start,
    fadeIn: music.fadeIn,
  };
}
