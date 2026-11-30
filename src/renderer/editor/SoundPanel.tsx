import { useEffect, useState } from 'react';
import {
  AUDIO_STATUS_TEXT,
  audioInput,
  AudioMeter,
  listAudioInputs,
  PIANO_MAX_VOLUME,
  setAudioSensitivity,
  useAudioInputStore,
  type AudioDevice,
} from '../audio';
import { getCurrentSlide, useDeckStore } from '../deck';
import { updateSettings, useSettings } from '../shared/settings';
import { CheckField, Section, SelectField } from './fields';
import { MusicSection } from './MusicSection';

function PianoSetup() {
  const piano = useSettings((s) => s.piano);
  return (
    <Section
      title="Piano sound"
      actions={
        <label className="switch big" data-testid="piano-toggle">
          <input
            type="checkbox"
            checked={piano.enabled}
            onChange={(e) => updateSettings({ piano: { enabled: e.target.checked } })}
          />
          <span>{piano.enabled ? 'On' : 'Off'}</span>
        </label>
      }
    >
      <p className="hint">
        Plays each key you press through this Mac’s sound output. Toggle it with ⇧⌘P, or P during a
        show.
      </p>
      <div className="segmented small" role="radiogroup" aria-label="Sound">
        {(
          [
            ['felt', 'Felt'],
            ['grand', 'Grand'],
            ['electric', 'Electric'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            className={piano.sound === value ? 'on' : ''}
            role="radio"
            aria-checked={piano.sound === value}
            onClick={() => updateSettings({ piano: { sound: value } })}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="field wide">
        <span>Volume {Math.round(piano.volume * 100)}%</span>
        <input
          type="range"
          min={0}
          max={PIANO_MAX_VOLUME}
          step={0.01}
          value={piano.volume}
          data-testid="piano-volume"
          onChange={(e) => updateSettings({ piano: { volume: Number(e.target.value) } })}
        />
      </label>
      <CheckField
        label="Keys that do something (next slide…) stay silent"
        value={piano.skipMapped}
        onChange={(skipMapped) => updateSettings({ piano: { skipMapped } })}
      />
      <CheckField
        label="Pads play notes too"
        value={piano.pads}
        onChange={(pads) => updateSettings({ piano: { pads } })}
      />
    </Section>
  );
}

const readAudio = () => audioInput.read();

function sensitivityWord(value: number): string {
  if (value >= 0.97) return 'as sensitive as it gets';
  if (value >= 0.75) return 'very sensitive';
  if (value >= 0.55) return 'sensitive';
  if (value >= 0.45) return 'balanced';
  if (value >= 0.25) return 'firm';
  if (value > 0.03) return 'stiff';
  return 'as stiff as it gets';
}

/** Sound coming in, for audio-reactive animations: on/off, which input, how sensitive, and a meter. */
function SoundInputSetup() {
  const settings = useSettings((s) => s.audioInput);
  const status = useAudioInputStore((s) => s.status);
  const [devices, setDevices] = useState<AudioDevice[]>([]);
  // The slider moves at once; the setting itself is saved a moment later.
  const [sensitivity, setSensitivity] = useState(settings.sensitivity);
  useEffect(() => setSensitivity(settings.sensitivity), [settings.sensitivity]);

  // Device names are only readable once the input is open.
  useEffect(() => {
    let cancelled = false;
    const refresh = (): void => {
      void listAudioInputs().then((list) => {
        if (!cancelled) setDevices(list);
      });
    };
    refresh();
    const media = navigator.mediaDevices as MediaDevices | undefined;
    media?.addEventListener('devicechange', refresh);
    return () => {
      cancelled = true;
      media?.removeEventListener('devicechange', refresh);
    };
  }, [status]);

  const known = devices.some((d) => d.id === settings.deviceId);
  return (
    <Section
      title="Sound input"
      actions={
        <label className="switch big" data-testid="audio-input-toggle">
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(e) => updateSettings({ audioInput: { enabled: e.target.checked } })}
          />
          <span>{settings.enabled ? 'On' : 'Off'}</span>
        </label>
      }
    >
      <p className="hint">
        Lets animations react to sound: your voice, the room, music. It is only measured, never
        recorded. Toggle it with ⇧⌘L, or L during a show.
      </p>
      <AudioMeter read={readAudio} />
      <p
        className={status === 'blocked' || status === 'no-input' ? 'hint warn' : 'hint'}
        data-testid="audio-input-status"
      >
        {AUDIO_STATUS_TEXT[status]}
      </p>
      <label className="field wide">
        <span>
          Sensitivity:{' '}
          <strong data-testid="audio-sensitivity-word">{sensitivityWord(sensitivity)}</strong>
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={sensitivity}
          data-testid="audio-sensitivity"
          aria-label="Sound sensitivity, from stiffest to most sensitive"
          onChange={(e) => {
            const value = Number(e.target.value);
            setSensitivity(value);
            setAudioSensitivity(value);
          }}
        />
        <span className="range-ends">
          <span>stiff</span>
          <span>sensitive</span>
        </span>
      </label>
      <SelectField
        label="Input"
        wide
        value={known ? settings.deviceId : ''}
        options={[
          { value: '', label: 'System default' },
          ...devices.map((d) => ({ value: d.id, label: d.label })),
        ]}
        onChange={(deviceId) => updateSettings({ audioInput: { deviceId } })}
      />
      <p className="hint">
        Map a knob to “Set sound sensitivity” in Controls to ride it live. Any animation setting can
        follow the sound too: select the animation and open Keys &amp; sound.
      </p>
    </Section>
  );
}

/**
 * Everything the room hears: this slide's music, the piano, and the sound
 * coming in for animations to follow. Tracks and loops will join it here.
 */
export function SoundPanel({ desk = false }: { desk?: boolean }) {
  const slide = useDeckStore((s) => getCurrentSlide(s));
  return (
    <div className={desk ? 'desk-flow' : 'panel-scroll'} data-testid="sound-panel">
      {slide && <MusicSection slide={slide} />}
      <PianoSetup />
      <SoundInputSetup />
    </div>
  );
}
