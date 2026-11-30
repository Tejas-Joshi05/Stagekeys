import { _electron as electron, expect, test } from '@playwright/test';
import { addAnimation, chooseLayout } from './helpers';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * Slide music through the real playback path: the file is copied into the
 * deck, played from an audio element through Web Audio, measured, and moves
 * the levels with sound input switched off. On the stage it starts with its
 * slide, pauses with M and fades out when the slide is left.
 */

let work = '';
test.beforeAll(async () => {
  work = await mkdtemp(path.join(tmpdir(), 'stagekeys-music-'));
});
test.afterAll(async () => {
  await rm(work, { recursive: true, force: true });
});

/** A few seconds of a pulsing low tone with a higher one over it, as a 16-bit WAV. */
function testSong(seconds = 8, rate = 22050): Buffer {
  const samples = seconds * rate;
  const data = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) {
    const t = i / rate;
    const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * 2 * t);
    const v =
      0.5 * pulse * Math.sin(2 * Math.PI * 110 * t) + 0.25 * Math.sin(2 * Math.PI * 880 * t);
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const WATCH = { timeout: 15_000, polling: 50 };

test('a slide plays its music on stage, M pauses it and leaving fades it', async () => {
  const song = path.join(work, 'Test song.wav');
  await writeFile(song, testSong());
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== 'ELECTRON_RUN_AS_NODE') env[key] = value;
  }
  const app = await electron.launch({
    args: ['.'],
    env: {
      ...env,
      STAGEKEYS_E2E: '1',
      STAGEKEYS_USER_DATA: path.join(work, 'profile'),
      STAGEKEYS_E2E_AUDIO_PATH: song,
    },
  });
  const win = await app.firstWindow();
  await win.getByTestId('new-deck').click();
  await expect(win.getByTestId('editor')).toBeVisible();
  // This file tests the classic layout; studio.spec.ts tests the studio.
  await chooseLayout(win, 'classic');
  await addAnimation(win, 'sound-spectrum');
  await win.keyboard.press('Escape');

  // Add the song to slide 1, in Sound.
  await win.getByTestId('tab-sound').click();
  await win.getByTestId('music-add').click();
  await expect(win.getByTestId('music-track')).toContainText('Test song.wav');
  await expect(win.getByTestId('thumb-music')).toHaveCount(1);
  // The music lane under the slide shows where it plays.
  await win.getByTestId('dock-music').click();
  await expect(win.getByTestId('lane-bar')).toHaveText(/Test song\.wav/);

  // Listening in the editor moves the levels, with sound input off.
  await win.getByTestId('music-preview').click();
  await expect(win.getByTestId('music-preview')).toContainText('Stop');
  await win.waitForFunction(() => (window.__stagekeysSound?.() ?? 0) > 0.05, null, WATCH);
  await win.getByTestId('music-preview').click();
  await expect(win.getByTestId('music-preview')).toContainText('Listen');

  // A second, silent slide to move to.
  await win.getByTestId('add-slide').click();
  await expect(win.getByTestId('slide-thumb')).toHaveCount(2);
  await win.getByTestId('slide-thumb').first().click();

  const stagePromise = app.waitForEvent('window');
  await win.getByTestId('rehearse').click();
  const stage = await stagePromise;
  await stage.waitForFunction(() => window.__stagekeysStage !== undefined);
  // The editor let go of its preview; the stage plays the slide's song.
  await stage.waitForFunction(
    () => window.__stagekeysStage?.music()?.playing === true,
    null,
    WATCH,
  );
  await stage.waitForFunction(() => (window.__stagekeysStage?.sound() ?? 0) > 0.05, null, WATCH);
  await expect(win.getByTestId('presenter-music')).toContainText('Test song.wav');

  // M pauses and resumes.
  await stage.keyboard.press('m');
  await stage.waitForFunction(() => window.__stagekeysStage?.music()?.playing === false);
  await stage.keyboard.press('m');
  await stage.waitForFunction(() => window.__stagekeysStage?.music()?.playing === true);

  // Leaving the slide fades the song out.
  await stage.keyboard.press('ArrowRight');
  await stage.waitForFunction(() => window.__stagekeysStage?.slideIndex() === 1);
  await stage.waitForFunction(() => window.__stagekeysStage?.music() === null, null, WATCH);

  // Back again: it starts over.
  await stage.keyboard.press('ArrowLeft');
  await stage.waitForFunction(
    () => window.__stagekeysStage?.music()?.playing === true,
    null,
    WATCH,
  );

  const closed = stage.waitForEvent('close');
  await stage.keyboard.press('Escape').catch(() => undefined);
  await closed;
  await app.close();
});
