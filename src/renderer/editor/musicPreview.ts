import { audioInput, MusicPlayer, type MusicStatus } from '../audio';
import { getCurrentSlide, musicCueFor, useDeckStore, type Slide } from '../deck';
import { api } from '../shared/api';
import { logger } from '../shared/log';
import { notify } from '../shared/notify';

/*
 * Hearing a slide's music while editing. The editor canvas follows it like
 * the stage does, so audio-reactive animations can be tuned to the real song.
 * One player per open deck; it is let go when the deck changes or a show
 * starts (the stage plays the music then).
 */

let player: MusicPlayer | null = null;
let playerPath: string | null = null;

function playerFor(path: string): MusicPlayer {
  if (player && playerPath === path) return player;
  disposeMusicPreview();
  const created = new MusicPlayer({
    load: async (file) => {
      const result = await api().readAsset(path, file);
      return result.ok ? result.value : null;
    },
    onProblem: (message) => {
      logger.warn(message);
      notify('warn', message);
    },
  });
  player = created;
  playerPath = path;
  audioInput.setMusic(created);
  return created;
}

/** Plays a slide's music from its start point, or stops it if it is the one playing. */
export function previewSlideMusic(slide: Slide): void {
  const { deck, path } = useDeckStore.getState();
  if (!deck || !path) return;
  const cue = musicCueFor(deck, slide);
  if (!cue) return;
  const p = playerFor(path);
  const status = p.status();
  if (status?.playing && status.file === cue.file) {
    p.fadeOut(300);
    return;
  }
  void p.play(cue);
}

/** M in the editor: pause or resume what is playing, or start this slide's music. */
export function toggleMusicPreview(): void {
  if (player?.toggle()) return;
  const slide = getCurrentSlide(useDeckStore.getState());
  if (slide) previewSlideMusic(slide);
}

export function stopMusicPreview(): void {
  player?.fadeOut(300);
}

export function musicPreviewStatus(): MusicStatus | null {
  return player?.status() ?? null;
}

/** Stops at once and lets go of every file. */
export function disposeMusicPreview(): void {
  if (!player) return;
  audioInput.setMusic(null);
  player.dispose();
  player = null;
  playerPath = null;
}

// A different deck (or none) means the old deck's files are no longer ours to play.
useDeckStore.subscribe((s, prev) => {
  if (s.path !== prev.path && player) disposeMusicPreview();
});
