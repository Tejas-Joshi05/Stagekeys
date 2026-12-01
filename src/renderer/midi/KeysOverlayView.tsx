import { useEffect, useRef } from 'react';
import type { ControllerProfile } from '../../ipc/settings';
import { useSettings } from '../shared/settings';
import type { MidiInputState } from './inputState';
import { KeysOverlay } from './keysOverlay';
import { OverlayPlayer, type MidiSend } from './overlayPlayer';

interface Props {
  input: MidiInputState;
  width?: number;
  /** Profile to draw with; defaults to the one in settings. */
  profile?: ControllerProfile;
  className?: string;
  /**
   * Makes the picture playable: clicks become MIDI sent here, exactly as the
   * real controller would send it. Off when the "click to play" setting is off.
   */
  onPlay?: MidiSend;
}

/** The little MPK mini IV picture. Redraws itself from MIDI state; React renders it once. */
export function KeysOverlayView({ input, width = 260, profile, className, onPlay }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<KeysOverlay | null>(null);
  const fixed = useRef(profile);
  const send = useRef(onPlay);
  const playableSetting = useSettings((s) => s.keysOverlay.playable);
  const playable = !!onPlay && playableSetting;
  useEffect(() => {
    fixed.current = profile;
  }, [profile]);
  useEffect(() => {
    send.current = onPlay;
  }, [onPlay]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const o = new KeysOverlay(el, input, () => fixed.current ?? useSettings.getState().controller);
    overlay.current = o;
    o.start();
    return () => {
      o.stop();
      overlay.current = null;
    };
  }, [input]);

  useEffect(() => {
    overlay.current?.setWidth(width);
  }, [width, input]);

  // Mouse play: listeners on the canvas, released (with every held note) when turned off.
  useEffect(() => {
    const el = canvas.current;
    const o = overlay.current;
    if (!playable || !el || !o) return;
    const player = new OverlayPlayer(
      el,
      o,
      input,
      () => fixed.current ?? useSettings.getState().controller,
      () => send.current ?? (() => undefined),
    );
    player.attach();
    return () => player.detach();
  }, [playable, input]);

  const classes = ['keys-overlay', className, playable ? 'playable' : ''].filter(Boolean).join(' ');
  return (
    <canvas
      ref={canvas}
      className={classes}
      data-testid="keys-overlay"
      aria-label={
        playable ? 'Keys picture: click to play it like the real keys' : 'Keys being played'
      }
      title={playable ? 'Click to play, like the real keys. Lower on a key is harder.' : undefined}
    />
  );
}
