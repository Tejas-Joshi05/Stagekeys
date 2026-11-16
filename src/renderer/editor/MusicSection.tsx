import { useEffect, useState } from 'react';
import { formatTrackTime, type MusicStatus } from '../audio';
import { setSlideMusic, updateSlideMusic, useDeckStore, type Asset, type Slide } from '../deck';
import { api } from '../shared/api';
import { notify } from '../shared/notify';
import { newId } from '../shared/util';
import { CheckField, NumField, Section } from './fields';
import { musicPreviewStatus, previewSlideMusic } from './musicPreview';

/** How long a music file is, in seconds; 0 if it cannot be read. */
async function trackLength(bytes: Uint8Array, mime: string): Promise<number> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  try {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.src = url;
    return await new Promise<number>((resolve) => {
      const timer = setTimeout(() => resolve(0), 5000);
      audio.addEventListener('loadedmetadata', () => {
        clearTimeout(timer);
        resolve(Number.isFinite(audio.duration) ? audio.duration : 0);
      });
      audio.addEventListener('error', () => {
        clearTimeout(timer);
        resolve(-1);
      });
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Asks for a music file, copies it into the deck and puts it on the slide. */
async function chooseMusic(slide: Slide): Promise<void> {
  const { deck, path } = useDeckStore.getState();
  if (!deck || !path) return;
  const imported = await api().importAudio(path);
  if (!imported.ok) {
    notify('error', `Could not add the music: ${imported.error}`);
    return;
  }
  const item = imported.value;
  if (!item) return;
  let asset = Object.values(deck.assets).find((a) => a.file === item.file);
  let added: Asset | undefined;
  if (!asset) {
    const bytes = await api().readAsset(path, item.file);
    if (!bytes.ok) {
      notify('error', `Could not read ${item.originalName}: ${bytes.error}`);
      return;
    }
    if ((await trackLength(bytes.value, item.mime)) < 0) {
      notify('error', `${item.originalName} is not a music file Stagekeys can play.`);
      return;
    }
    // Music is stored like a picture with no size.
    added = {
      id: newId('asset'),
      file: item.file,
      mime: item.mime,
      name: item.originalName,
      width: 1,
      height: 1,
    };
    asset = added;
  }
  const keep = slide.music;
  setSlideMusic(
    slide.id,
    {
      assetId: asset.id,
      volume: keep?.volume ?? 0.8,
      start: 0,
      fadeIn: keep?.fadeIn ?? 0,
      fadeOut: keep?.fadeOut ?? 1500,
      keepPlaying: keep?.keepPlaying ?? false,
    },
    added,
  );
}

/** Polls the preview player a few times a second; never per audio frame. */
function usePreviewStatus(): MusicStatus | null {
  const [status, setStatus] = useState<MusicStatus | null>(() => musicPreviewStatus());
  useEffect(() => {
    const timer = setInterval(() => {
      const next = musicPreviewStatus();
      setStatus((prev) =>
        prev?.file === next?.file &&
        prev?.playing === next?.playing &&
        Math.floor(prev?.time ?? 0) === Math.floor(next?.time ?? 0)
          ? prev
          : next,
      );
    }, 250);
    return () => clearInterval(timer);
  }, []);
  return status;
}

/** The slide's music: which song, how loud, where it starts and how it ends. */
export function MusicSection({ slide }: { slide: Slide }) {
  const asset = useDeckStore((s) =>
    slide.music ? (s.deck?.assets[slide.music.assetId] ?? null) : null,
  );
  const status = usePreviewStatus();
  const music = slide.music;
  const playingHere = !!asset && status?.playing === true && status.file === asset.file;

  return (
    <Section title="Music" collapsible id="slide-music">
      {!music ? (
        <>
          <p className="hint">
            A song that starts when this slide arrives on stage. Every animation that follows sound
            reacts to it, with or without a microphone.
          </p>
          <button
            className="music-add"
            data-testid="music-add"
            onClick={() => void chooseMusic(slide)}
          >
            ♪ Add music…
          </button>
        </>
      ) : (
        <>
          <div className="music-track" data-testid="music-track">
            <span className="music-note">♪</span>
            <span className="music-name">{asset?.name ?? 'Missing file'}</span>
          </div>
          {!asset && (
            <p className="hint warn">The music file is missing from this deck. Choose it again.</p>
          )}
          <div className="music-buttons">
            <button
              className={playingHere ? 'on' : ''}
              data-testid="music-preview"
              disabled={!asset}
              onClick={() => previewSlideMusic(slide)}
            >
              {playingHere ? `■ Stop  ${formatTrackTime(status.time)}` : '▶ Listen'}
            </button>
            <button onClick={() => void chooseMusic(slide)}>Replace…</button>
            <button data-testid="music-remove" onClick={() => setSlideMusic(slide.id, null)}>
              Remove
            </button>
          </div>
          <NumField
            label="Volume %"
            value={Math.round(music.volume * 100)}
            min={0}
            max={100}
            slider
            testId="music-volume"
            onChange={(v) => updateSlideMusic(slide.id, { volume: v / 100 })}
          />
          <div className="grid2">
            <NumField
              label="Start at (s)"
              value={music.start}
              min={0}
              max={36000}
              step={0.5}
              onChange={(v) => updateSlideMusic(slide.id, { start: v })}
            />
            <NumField
              label="Fade in (s)"
              value={music.fadeIn / 1000}
              min={0}
              max={20}
              step={0.1}
              onChange={(v) => updateSlideMusic(slide.id, { fadeIn: Math.round(v * 1000) })}
            />
            <NumField
              label="Fade out (s)"
              value={music.fadeOut / 1000}
              min={0}
              max={20}
              step={0.1}
              onChange={(v) => updateSlideMusic(slide.id, { fadeOut: Math.round(v * 1000) })}
            />
          </div>
          <CheckField
            label="Keep playing on the next slides"
            value={music.keepPlaying}
            onChange={(v) => updateSlideMusic(slide.id, { keepPlaying: v })}
          />
          <p className="hint">
            On stage: starts when this slide arrives
            {music.keepPlaying
              ? ' and carries on until a slide with other music, or X.'
              : ' and fades out when you leave it.'}{' '}
            M pauses and resumes, X fades it out. Both can be mapped to a key.
          </p>
        </>
      )}
    </Section>
  );
}
