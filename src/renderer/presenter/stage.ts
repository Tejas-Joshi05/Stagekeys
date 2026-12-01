import { actionForKey, actions, dispatch } from '../actions';
import { preloadArt } from '../animations';
import {
  audioInput,
  MusicPlayer,
  setAudioSensitivity,
  type MusicCue,
  startAudioInput,
  startPiano,
  useAudioInputStore,
  type AudioInputStatus,
  type AudioLevels,
} from '../audio';
import { musicCueFor, parseDeck, type Slide } from '../deck';
import { startMappingEngine } from '../mapping';
import {
  KeysOverlay,
  midi,
  MockMidiSource,
  toMonitorLine,
  useMidiStore,
  WebMidiSource,
} from '../midi';
import { getDeckResources, loadBundledFonts } from '../render';
import { api } from '../shared/api';
import { errorMessage, logger } from '../shared/log';
import { initSettings, updateSettings, useSettings } from '../shared/settings';
import { formatDuration } from '../shared/util';
import { ControlMessageSchema, type StageMessage, type StageState } from './messages';
import { StagePlayer } from './StagePlayer';
import { ShowTimeline } from './timeline';

declare global {
  interface Window {
    /** Test and development hook: feed raw MIDI bytes into this window. */
    __stagekeysMidi?: (bytes: number[]) => void;
    /** Test and development hook: feed raw sound levels as if a microphone delivered them. */
    __stagekeysAudio?: (
      raw: { level: number; bass: number; mid: number; treble: number } | null,
    ) => void;
    /** Test and development hook: the current overall sound level, 0..1. */
    __stagekeysSound?: () => number;
    __stagekeysStage?: {
      slideIndex: () => number;
      black: () => boolean;
      fps: () => number;
      sound: () => number;
      music: () => { name: string; playing: boolean; time: number } | null;
    };
  }
}

const send = (message: StageMessage): void => {
  try {
    api().sendShowMessage(message);
  } catch {
    // The presenter view may be gone; the show goes on regardless.
  }
};

/** The meter's part of the levels: the spectrum stays in this window. */
function audioState(status: AudioInputStatus, l: AudioLevels): StageState['audio'] {
  return {
    status,
    active: l.active,
    level: l.level,
    bass: l.bass,
    mid: l.mid,
    treble: l.treble,
    beat: l.beat,
  };
}

function musicState(music: MusicPlayer): StageState['music'] {
  const status = music.status();
  if (!status) return undefined;
  return {
    name: status.name,
    playing: status.playing,
    time: status.time,
    duration: status.duration,
  };
}

function showFatal(root: HTMLElement, text: string): void {
  const el = document.createElement('div');
  el.className = 'stage-fatal';
  el.textContent = text;
  root.appendChild(el);
}

/**
 * The stage window. Deliberately plain TypeScript with no React: it holds the
 * deck, MIDI input, mappings and the render loop, so the show keeps running
 * even if the presenter view on the laptop has a problem.
 */
export async function runStage(root: HTMLElement): Promise<void> {
  root.className = 'stage-root';

  // Show-safe: nothing here may throw to the top level or open a dialog.
  window.addEventListener('error', (e) => logger.error('Stage error', e.message));
  window.addEventListener('unhandledrejection', (e) =>
    logger.error('Stage rejection', String(e.reason)),
  );
  actions.setErrorSink((action, error) =>
    logger.error(`Action ${action.type} failed on stage`, errorMessage(error)),
  );

  const [info, init] = await Promise.all([api().getInfo(), api().getShowInit(), initSettings()]);
  if (!init) {
    showFatal(root, 'No show to present.');
    return;
  }
  const parsed = parseDeck(init.deckJson);
  if (!parsed.ok) {
    logger.error('Stage could not read the deck', parsed.error);
    send({
      t: 'notice',
      level: 'error',
      message: `The stage could not read the deck: ${parsed.error}`,
    });
    showFatal(root, 'This deck could not be opened.');
    return;
  }
  const deck = parsed.deck;
  await Promise.all([loadBundledFonts(), preloadArt()]);

  const canvas = document.createElement('canvas');
  canvas.className = 'stage-canvas';
  const fpsEl = document.createElement('div');
  fpsEl.className = 'fps-overlay';
  fpsEl.hidden = true;
  const timerEl = document.createElement('div');
  timerEl.className = 'rehearsal-timer';
  timerEl.hidden = !init.rehearsal;
  const keysEl = document.createElement('canvas');
  keysEl.className = 'stage-keys';
  root.append(canvas, fpsEl, timerEl, keysEl);

  // The little controller picture for the audience. Toggled with K or a mapped key.
  const keys = new KeysOverlay(keysEl, midi.input, () => useSettings.getState().controller);
  const placeKeys = (): void => {
    const { stage, corner } = useSettings.getState().keysOverlay;
    keysEl.hidden = !stage;
    keysEl.dataset.corner = corner;
    keys.setWidth(Math.round(Math.min(440, Math.max(220, window.innerWidth * 0.2))));
    if (stage) keys.start();
    else keys.stop();
  };
  placeKeys();
  useSettings.subscribe((s, prev) => {
    if (s.keysOverlay !== prev.keysOverlay) placeKeys();
  });
  window.addEventListener('resize', placeKeys);

  let animationErrors = 0;
  // Frame-rate warnings only count once the audience can see something.
  let live = false;
  const timeline = new ShowTimeline();
  const player = new StagePlayer({
    canvas,
    deck,
    textures: getDeckResources(init.deckPath).textures,
    bus: midi.bus,
    input: midi.input,
    onAnimationError: (elementId, phase, error) => {
      animationErrors += 1;
      logger.error(
        `Animation ${elementId} failed in ${phase}; it has been switched off`,
        errorMessage(error),
      );
    },
    onFrameSummary: (summary) => {
      if (info.isDev && summary.latencyAvg > 0) {
        logger.debug('MIDI to frame latency', {
          avgMs: Number(summary.latencyAvg.toFixed(2)),
          maxMs: Number(summary.latencyMax.toFixed(2)),
          fps: Number(summary.fps.toFixed(1)),
        });
      }
      if (live && summary.fps < 50) {
        logger.warn('Frame rate dipped', {
          fps: Number(summary.fps.toFixed(1)),
          worstFrameMs: Number(summary.worstFrameMs.toFixed(1)),
        });
      }
    },
  });
  player.meter.attach(fpsEl);

  const fit = (): void => {
    const { width, height } = deck.meta.canvas;
    const scale = Math.min(window.innerWidth / width, window.innerHeight / height);
    const cssWidth = Math.max(1, Math.floor(width * scale));
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${Math.max(1, Math.floor(height * scale))}px`;
    player.resize(cssWidth, window.devicePixelRatio || 1);
  };

  try {
    await player.init();
  } catch (e) {
    logger.error('Stage renderer failed to start', errorMessage(e));
    send({ t: 'notice', level: 'error', message: 'The stage could not start its renderer.' });
    showFatal(root, 'The renderer could not start.');
    return;
  }
  fit();
  window.addEventListener('resize', fit);

  // ── Music: a slide's song starts when the slide arrives ───────────────────
  const music = new MusicPlayer({
    load: async (file) => {
      const result = await api().readAsset(init.deckPath, file);
      return result.ok ? result.value : null;
    },
    onProblem: (message) => {
      logger.warn(message);
      send({ t: 'notice', level: 'warn', message });
    },
  });
  // Audio-reactive animations follow the music as well as the sound input.
  audioInput.setMusic(music);
  window.addEventListener('beforeunload', () => music.dispose());
  const cueFor = (slide: Slide | undefined): MusicCue | null => musicCueFor(deck, slide);
  /** Arriving at a slide with music plays it; leaving one fades it unless it keeps playing. */
  const followMusic = (from: number, to: number): void => {
    const arriving = cueFor(deck.slides[to]);
    if (arriving) {
      void music.play(arriving);
      return;
    }
    const leaving = deck.slides[from];
    const leavingCue = cueFor(leaving);
    if (leaving?.music && !leaving.music.keepPlaying && leavingCue?.file === music.currentFile) {
      music.fadeOut(leaving.music.fadeOut);
    }
  };

  // Before the first slide: every image decoded, and every slide drawn once off
  // screen, so nothing pops in or stutters the first time it is shown.
  try {
    const warmStart = performance.now();
    const textures = getDeckResources(init.deckPath).textures;
    await Promise.race([
      textures.preload(
        Object.values(deck.assets)
          .filter((a) => a.mime.startsWith('image/'))
          .map((a) => ({ file: a.file, mime: a.mime })),
      ),
      music.preload(
        Object.values(deck.assets)
          .filter((a) => a.mime.startsWith('audio/'))
          .map((a) => ({ file: a.file, mime: a.mime })),
      ),
      new Promise((resolve) => setTimeout(resolve, 6000)),
    ]);
    const warmed = await player.warmUp();
    logger.info('Stage warmed up', {
      slides: warmed,
      images: Object.keys(deck.assets).length,
      ms: Math.round(performance.now() - warmStart),
    });
  } catch (e) {
    logger.warn('Stage warm-up skipped', errorMessage(e));
  }

  const goto = (index: number, animate = true): void => {
    const from = player.slideIndex;
    if (!player.goto(index, animate)) return;
    timeline.enter(player.slideIndex, performance.now());
    followMusic(from, player.slideIndex);
  };
  goto(Math.min(init.slideIndex, deck.slides.length - 1), false);
  setTimeout(() => {
    live = true;
  }, 500);

  // ── Actions: the only way anything happens on stage ───────────────────────
  actions.register('nav.next', () => goto(player.slideIndex + 1));
  actions.register('nav.prev', () => goto(player.slideIndex - 1));
  actions.register('nav.goto', (a) => goto(a.index));
  actions.register('nav.gotoNamed', (a) => {
    const index = deck.slides.findIndex((s) => s.id === a.slideId);
    if (index >= 0) goto(index);
  });
  actions.register('show.blackToggle', () => player.setBlack(!player.isBlack));
  actions.register('show.panic', () => {
    player.panic();
    music.fadeOut(400);
    logger.info('Panic: stage reset to a calm state', { slide: player.slideIndex });
  });
  actions.register('anim.trigger', (a) => player.trigger(a.elementId, a.value ?? 1));
  actions.register('anim.setParam', (a) => player.setParam(a.elementId, a.param, a.value));
  actions.register('view.toggleFps', () => {
    fpsEl.hidden = !fpsEl.hidden;
  });
  actions.register('view.toggleKeys', () => {
    updateSettings({ keysOverlay: { stage: !useSettings.getState().keysOverlay.stage } });
  });
  actions.register('audio.togglePiano', () => {
    updateSettings({ piano: { enabled: !useSettings.getState().piano.enabled } });
  });
  actions.register('audio.toggleInput', () => {
    updateSettings({ audioInput: { enabled: !useSettings.getState().audioInput.enabled } });
  });
  actions.register('audio.setSensitivity', (a) => setAudioSensitivity(a.value));
  actions.register('music.toggle', () => {
    if (music.toggle()) return;
    const cue = cueFor(deck.slides[player.slideIndex]);
    if (cue) void music.play(cue);
  });
  actions.register('music.stop', () => {
    music.fadeOut(deck.slides[player.slideIndex]?.music?.fadeOut ?? 1000);
  });
  let ending = false;
  actions.register('show.end', () => {
    if (ending) return;
    ending = true;
    const report = timeline.finish(
      performance.now(),
      deck.slides.map((s, i) => s.name || `Slide ${i + 1}`),
    );
    logger.info(init.rehearsal ? 'Rehearsal timings' : 'Show timings', report);
    send({ t: 'report', rehearsal: init.rehearsal, ...report });
    music.fadeOut(250);
    void api().endShow();
  });

  // ── Keyboard fallback: always works, with or without MIDI ─────────────────
  window.addEventListener('keydown', (e) => {
    const action = actionForKey(e, 'show');
    if (!action) return;
    e.preventDefault();
    dispatch(action, 'keyboard');
  });
  api().onShowMessage((raw) => {
    const message = ControlMessageSchema.safeParse(raw);
    if (!message.success) return;
    // The keys picture in the presenter view plays here, the same as the controller.
    if (message.data.t === 'midi') midi.inject(message.data.bytes);
    else dispatch(message.data.action, message.data.source);
  });

  // ── MIDI ──────────────────────────────────────────────────────────────────
  midi.setHooks({
    onWarn: (message) => {
      logger.warn(message);
      send({ t: 'notice', level: 'warn', message });
    },
    onInfo: (message) => {
      logger.info(message);
      send({ t: 'notice', level: 'info', message });
    },
  });
  startMappingEngine({
    bus: midi.bus,
    dispatch,
    getMappings: () => ({
      slide: deck.slides[player.slideIndex]?.mappings ?? [],
      global: deck.mappings,
    }),
  });
  startPiano({ bus: midi.bus });
  // Sound input for audio-reactive animations. During a show the system is never
  // asked for access (that is a dialog); grant it once from the editor beforehand.
  startAudioInput({
    requestAccess: () => api().requestMicrophone(),
    mock: info.e2e && !info.fakeMic,
    onProblem: (message) => {
      logger.warn(message);
      send({ t: 'notice', level: 'warn', message });
    },
  });
  if (info.e2e) {
    await midi.start(
      new MockMidiSource([{ id: 'mock', name: 'Mock Keys', manufacturer: 'Stagekeys' }]),
    );
  } else {
    await midi.start(new WebMidiSource());
  }
  if (info.e2e || info.isDev) {
    window.__stagekeysMidi = (bytes) => midi.inject(bytes);
    window.__stagekeysAudio = (raw) => audioInput.inject(raw);
    window.__stagekeysStage = {
      slideIndex: () => player.slideIndex,
      black: () => player.isBlack,
      fps: () => player.meter.fps,
      sound: () => audioInput.read().level,
      music: () => {
        const status = music.status();
        return status ? { name: status.name, playing: status.playing, time: status.time } : null;
      },
    };
  }

  // ── Status for the presenter view, ten times a second ─────────────────────
  setInterval(() => {
    const now = performance.now();
    const midiState = useMidiStore.getState();
    const state: StageState = {
      t: 'state',
      slideIndex: player.slideIndex,
      slideCount: deck.slides.length,
      black: player.isBlack,
      rehearsal: init.rehearsal,
      elapsedMs: timeline.elapsed(now),
      slideElapsedMs: timeline.currentSlideElapsed(now),
      midiStatus: midiState.status,
      midiDetail: midiState.detail,
      devices: midiState.devices.map((d) => d.name),
      monitor: midi.bus.recent(12).map(toMonitorLine).reverse(),
      fps: player.meter.fps,
      latencyMs: player.meter.latency,
      animationErrors,
      held: [...midi.input.held].map(([note, velocity]) => [
        note,
        velocity,
        midi.input.heldChannel.get(note) ?? 1,
      ]),
      cc: [...midi.input.cc.entries()].filter(([, v]) => v > 0),
      pitchBend: midi.input.pitchBend,
      sustain: midi.input.sustain,
      steps: player.progress() ?? undefined,
      audio: audioState(useAudioInputStore.getState().status, audioInput.read(now)),
      music: musicState(music),
    };
    send(state);
    if (init.rehearsal) {
      timerEl.textContent = `${formatDuration(state.elapsedMs)}  ·  slide ${state.slideIndex + 1}/${state.slideCount}  ${formatDuration(state.slideElapsedMs)}`;
    }
  }, 100);

  logger.info('Stage ready', { slides: deck.slides.length, rehearsal: init.rehearsal });
}
