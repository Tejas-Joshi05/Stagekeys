import type { LevelSource } from './input';
import { bandsFromSpectrum, rms, spectrumFromDecibels, type RawLevels } from './levels';

/*
 * Music: a song stored in the deck, played on the stage when a slide asks for
 * it. It goes to the speakers and through an analyser, and the analyser feeds
 * the same levels the sound input does, so every audio-reactive animation
 * follows the track without a microphone in the way.
 *
 * Nothing here throws to the caller, opens a dialog or touches React. Problems
 * are reported through `onProblem` and the show goes on in silence.
 */

/** One track to play, worked out from a slide's music settings. */
export interface MusicCue {
  /** File name inside the deck's assets folder. */
  file: string;
  mime: string;
  /** For the presenter view and messages. */
  name: string;
  /** 0..1. */
  volume: number;
  /** Seconds into the track to start from. */
  start: number;
  /** Milliseconds to fade in over. */
  fadeIn: number;
}

export interface MusicStatus {
  name: string;
  file: string;
  playing: boolean;
  /** Seconds. */
  time: number;
  /** Seconds; 0 until the file has been read. */
  duration: number;
}

export interface MusicPlayerOptions {
  /** Reads a file from the deck's assets folder. */
  load: (file: string) => Promise<Uint8Array | null>;
  onProblem: (message: string) => void;
}

/**
 * Music arrives at full scale, far louder than a voice in a microphone. This
 * brings it down so that at the middle sensitivity a typical mix moves the
 * levels through their whole range without pinning them at the top.
 */
export const MUSIC_TRIM = 1 / 12;
/** Fade used when one track replaces another, and for pause and resume. */
export const CROSSFADE_MS = 600;
const PAUSE_FADE_MS = 150;
const FFT_SIZE = 2048;
const LOAD_TIMEOUT_MS = 8000;

interface Track {
  file: string;
  url: string;
  element: HTMLAudioElement;
  gain: GainNode | null;
  source: MediaElementAudioSourceNode | null;
  stopTimer: ReturnType<typeof setTimeout> | null;
}

interface Graph {
  context: AudioContext;
  analyser: AnalyserNode;
  samples: Float32Array<ArrayBuffer>;
  spectrum: Float32Array<ArrayBuffer>;
  binHz: number;
}

export class MusicPlayer implements LevelSource {
  private graph: Graph | null = null;
  private readonly tracks = new Map<string, Track>();
  private readonly loading = new Map<string, Promise<Track | null>>();
  private current: { track: Track; cue: MusicCue; paused: boolean } | null = null;
  /** Bumped by every play, fade and stop, so a slow load that was overtaken gives up. */
  private generation = 0;
  private disposed = false;

  constructor(private readonly options: MusicPlayerOptions) {}

  /** The file of the track that is playing or paused, or null. */
  get currentFile(): string | null {
    return this.current?.track.file ?? null;
  }

  /** Reads and decodes the files ahead of time, so the first note of a song is not late. */
  async preload(files: readonly { file: string; mime: string }[]): Promise<void> {
    await Promise.all(files.map((f) => this.track(f.file, f.mime)));
  }

  /**
   * Starts a track. If the same file is already playing it carries on (only
   * its volume follows the new cue); any other track fades out first.
   */
  async play(cue: MusicCue): Promise<void> {
    if (this.disposed) return;
    const current = this.current;
    if (current && current.track.file === cue.file && !current.paused) {
      current.cue = cue;
      this.ramp(current.track, cue.volume, PAUSE_FADE_MS);
      return;
    }
    const generation = ++this.generation;
    if (current) this.fadeTrack(current.track, CROSSFADE_MS);
    this.current = null;
    const track = await this.track(cue.file, cue.mime);
    if (!track || generation !== this.generation || this.disposed) return;
    this.clearStop(track);
    const element = track.element;
    const duration = Number.isFinite(element.duration) ? element.duration : Infinity;
    element.currentTime = Math.max(0, Math.min(cue.start, Math.max(0, duration - 0.05)));
    this.ramp(track, 0, 0);
    this.current = { track, cue, paused: false };
    try {
      await this.resumeContext();
      await element.play();
    } catch (e) {
      if (generation !== this.generation) return;
      this.current = null;
      this.options.onProblem(`The music "${cue.name}" could not play: ${String(e)}`);
      return;
    }
    if (generation !== this.generation) return;
    this.ramp(track, cue.volume, cue.fadeIn);
  }

  /** Fades the current track out and stops it. */
  fadeOut(ms: number): void {
    this.generation++;
    const current = this.current;
    this.current = null;
    if (current) this.fadeTrack(current.track, ms);
  }

  /**
   * Pauses or resumes the current track, with a short fade either way.
   * Returns false when there is nothing to pause or resume.
   */
  toggle(): boolean {
    const current = this.current;
    if (!current) return false;
    const { track, cue } = current;
    this.generation++;
    current.paused = !current.paused;
    if (!current.paused) {
      this.clearStop(track);
      this.ramp(track, 0, 0);
      void this.resumeContext()
        .then(() => track.element.play())
        .then(() => this.ramp(track, cue.volume, PAUSE_FADE_MS))
        .catch((e: unknown) => this.options.onProblem(`The music could not resume: ${String(e)}`));
    } else {
      this.ramp(track, 0, PAUSE_FADE_MS);
      this.scheduleStop(track, PAUSE_FADE_MS, false);
    }
    return true;
  }

  status(): MusicStatus | null {
    const current = this.current;
    if (!current) return null;
    const element = current.track.element;
    return {
      name: current.cue.name,
      file: current.track.file,
      playing: !current.paused,
      time: element.currentTime || 0,
      duration: Number.isFinite(element.duration) ? element.duration : 0,
    };
  }

  /** Levels of everything audible right now (a fading track included), or null when silent. */
  measure(out: RawLevels): RawLevels | null {
    const graph = this.graph;
    if (!graph || !this.anyPlaying()) return null;
    graph.analyser.getFloatTimeDomainData(graph.samples);
    graph.analyser.getFloatFrequencyData(graph.spectrum);
    bandsFromSpectrum(graph.spectrum, graph.binHz, out);
    if (out.spectrum) {
      spectrumFromDecibels(graph.spectrum, graph.binHz, out.spectrum);
      for (let i = 0; i < out.spectrum.length; i++) {
        out.spectrum[i] = (out.spectrum[i] ?? 0) * MUSIC_TRIM;
      }
    }
    out.level = rms(graph.samples) * MUSIC_TRIM;
    out.bass *= MUSIC_TRIM;
    out.mid *= MUSIC_TRIM;
    out.treble *= MUSIC_TRIM;
    return out;
  }

  /** Stops everything at once and lets go of every file, element and timer. */
  dispose(): void {
    this.disposed = true;
    this.generation++;
    this.current = null;
    for (const track of this.tracks.values()) {
      this.clearStop(track);
      track.element.pause();
      track.element.removeAttribute('src');
      track.element.load();
      track.source?.disconnect();
      track.gain?.disconnect();
      URL.revokeObjectURL(track.url);
    }
    this.tracks.clear();
    this.loading.clear();
    const graph = this.graph;
    this.graph = null;
    if (graph) void graph.context.close().catch(() => undefined);
  }

  private anyPlaying(): boolean {
    for (const track of this.tracks.values()) if (!track.element.paused) return true;
    return false;
  }

  private ensureGraph(): Graph | null {
    if (this.graph) return this.graph;
    if (typeof AudioContext === 'undefined') return null;
    try {
      const context = new AudioContext({ latencyHint: 'playback' });
      const analyser = context.createAnalyser();
      analyser.fftSize = FFT_SIZE;
      // Smoothing is the level follower's job, where the sensitivity controls it.
      analyser.smoothingTimeConstant = 0;
      analyser.connect(context.destination);
      this.graph = {
        context,
        analyser,
        samples: new Float32Array(FFT_SIZE),
        spectrum: new Float32Array(analyser.frequencyBinCount),
        binHz: context.sampleRate / FFT_SIZE,
      };
      return this.graph;
    } catch {
      return null;
    }
  }

  private async resumeContext(): Promise<void> {
    const context = this.graph?.context;
    if (context && context.state === 'suspended') await context.resume();
  }

  private track(file: string, mime: string): Promise<Track | null> {
    const ready = this.tracks.get(file);
    if (ready) return Promise.resolve(ready);
    const pending = this.loading.get(file);
    if (pending) return pending;
    const promise = this.open(file, mime).finally(() => this.loading.delete(file));
    this.loading.set(file, promise);
    return promise;
  }

  private async open(file: string, mime: string): Promise<Track | null> {
    let bytes: Uint8Array | null;
    try {
      bytes = await this.options.load(file);
    } catch {
      bytes = null;
    }
    if (this.disposed) return null;
    if (!bytes) {
      this.options.onProblem(`The music file ${file} could not be read from the deck.`);
      return null;
    }
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
    const element = new Audio();
    element.preload = 'auto';
    element.src = url;
    const loaded = await new Promise<boolean>((resolve) => {
      const done = (ok: boolean): void => {
        clearTimeout(timer);
        element.removeEventListener('canplaythrough', yes);
        element.removeEventListener('error', no);
        resolve(ok);
      };
      const yes = (): void => done(true);
      const no = (): void => done(false);
      // Some files never say "can play through" until asked to play; carry on regardless.
      const timer = setTimeout(() => done(element.error === null), LOAD_TIMEOUT_MS);
      element.addEventListener('canplaythrough', yes);
      element.addEventListener('error', no);
    });
    if (this.disposed || !loaded) {
      URL.revokeObjectURL(url);
      if (!this.disposed) {
        this.options.onProblem(`The music file ${file} is not a format Stagekeys can play.`);
      }
      return null;
    }
    const track: Track = { file, url, element, gain: null, source: null, stopTimer: null };
    const graph = this.ensureGraph();
    if (graph) {
      try {
        const source = graph.context.createMediaElementSource(element);
        const gain = graph.context.createGain();
        gain.gain.value = 0;
        source.connect(gain).connect(graph.analyser);
        track.source = source;
        track.gain = gain;
      } catch {
        // Without the graph the track still plays; it just cannot move the visuals.
      }
    }
    this.tracks.set(file, track);
    return track;
  }

  /** Moves a track's volume to `to` over `ms`, from wherever it is now. */
  private ramp(track: Track, to: number, ms: number): void {
    const context = this.graph?.context;
    const level = Math.min(1, Math.max(0, to));
    if (!track.gain || !context) {
      track.element.volume = level;
      return;
    }
    const gain = track.gain.gain;
    const now = context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    if (ms <= 0) gain.setValueAtTime(level, now);
    else gain.linearRampToValueAtTime(level, now + ms / 1000);
  }

  private fadeTrack(track: Track, ms: number): void {
    this.ramp(track, 0, ms);
    this.scheduleStop(track, ms, true);
  }

  /** Pauses the track once its fade has finished; `rewind` also puts it back to the start. */
  private scheduleStop(track: Track, ms: number, rewind: boolean): void {
    this.clearStop(track);
    track.stopTimer = setTimeout(
      () => {
        track.stopTimer = null;
        track.element.pause();
        if (rewind) track.element.currentTime = 0;
      },
      Math.max(0, ms) + 30,
    );
  }

  private clearStop(track: Track): void {
    if (track.stopTimer) clearTimeout(track.stopTimer);
    track.stopTimer = null;
  }
}

/** "1:05". */
export function formatTrackTime(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
