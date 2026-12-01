import { _electron as electron, expect, test, type Locator } from '@playwright/test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { addAnimation } from './helpers';

/**
 * The studio layout, against the built app: it opens by default, each
 * workspace does its job (Design with the selection bar and the desk,
 * Controls with the controller, Sound with the music lane), choices are chips
 * rather than menus, and the layout switches to classic and back.
 */

let work = '';
test.beforeAll(async () => {
  work = await mkdtemp(path.join(tmpdir(), 'stagekeys-studio-'));
});
test.afterAll(async () => {
  await rm(work, { recursive: true, force: true });
});

/** One second of silence as a 16-bit WAV: enough to be a song on a slide. */
function silence(rate = 8000): Buffer {
  const data = Buffer.alloc(rate * 2);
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

/** Clicks a white key of the keys picture (0 = its lowest C), low on the key like a firm press. */
async function clickWhiteKey(picture: Locator, whiteIndex: number): Promise<void> {
  const box = await picture.boundingBox();
  if (!box) throw new Error('the keys picture is not on screen');
  const keyWidth = (300 - 16) / 15;
  await picture
    .page()
    .mouse.click(
      box.x + (box.width * (8 + (whiteIndex + 0.5) * keyWidth)) / 300,
      box.y + (box.height * 100) / 118,
    );
}

test('the studio layout: design, controls, sound, and switching layouts', async () => {
  const song = path.join(work, 'Opening theme.wav');
  await writeFile(song, silence());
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
  const editor = win.getByTestId('editor');
  await expect(editor).toHaveAttribute('data-layout', 'studio');

  // ── Design ────────────────────────────────────────────────────────────────
  // Nothing selected: the desk holds the slide's notes, name, song and layers.
  await expect(win.getByTestId('selection-bar')).toContainText('Slide 1');
  await win.getByTestId('notes').fill('Opening notes');

  // Text: position in the bar above the desk, the look in a card.
  await win.getByTestId('add-text').click();
  await win.getByTestId('prop-x').fill('120');
  await win.getByTestId('prop-x').press('Tab');
  await expect(win.getByTestId('prop-x')).toHaveValue('120');
  // Weight and alignment are chips, not menus.
  const weight = win.getByRole('radiogroup', { name: 'Weight' });
  await weight.getByRole('radio', { name: 'Bold', exact: true }).click();
  await expect(weight.getByRole('radio', { name: 'Bold', exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );

  // An animation: its settings, what drives it and its bindings, all on the desk.
  await win.getByTestId('add-slide').click();
  await addAnimation(win, 'ascii-garden');
  const desk = win.getByTestId('animation-desk');
  await expect(desk).toBeVisible();
  const plant = win.getByRole('radiogroup', { name: 'Plant', exact: true });
  await plant.getByRole('radio', { name: 'maple' }).click();
  await expect(plant.getByRole('radio', { name: 'maple' })).toHaveAttribute('aria-checked', 'true');
  await win.getByTestId('anim-test').click();
  await win.getByTestId('add-binding').click();
  await win
    .getByTestId('binding')
    .getByRole('radiogroup', { name: 'Driven by' })
    .getByRole('radio', { name: 'Sound: loudness' })
    .click();
  await expect(win.getByTestId('bound-note')).toContainText('sound: loudness');

  // ── Controls ─────────────────────────────────────────────────────────────
  await win.getByTestId('tab-controls').click();
  await expect(win.getByTestId('controller-map')).toBeVisible();
  await win.evaluate(() => window.__stagekeysMidi?.([0x90, 60, 100]));
  await expect(win.getByTestId('control-name')).toContainText('C4');
  await win.getByTestId('action-nav.next').click();
  await expect(win.getByTestId('mapping-input')).toHaveText('C4');
  await win.getByTestId('controls-keyboard').click();
  await expect(win.getByTestId('midi-monitor')).toContainText('Note on');

  // ── Sound ────────────────────────────────────────────────────────────────
  await win.getByTestId('tab-sound').click();
  await win.getByTestId('music-add').click();
  await expect(win.getByTestId('music-track')).toContainText('Opening theme.wav');
  await expect(win.getByTestId('lane-bar')).toContainText('Opening theme.wav');

  // ── Switching layouts keeps everything ──────────────────────────────────
  await win.getByTestId('layout-toggle').click();
  await expect(editor).toHaveAttribute('data-layout', 'classic');
  await expect(win.getByTestId('slide-thumb')).toHaveCount(2);
  await win.getByTestId('layout-toggle').click();
  await expect(editor).toHaveAttribute('data-layout', 'studio');

  // The keys picture plays like the real keys: C4 (mapped above to Next slide) moves on.
  await win.getByTestId('tab-design').click();
  await win.getByTestId('slide-thumb').first().click();
  await clickWhiteKey(win.getByTestId('keys-overlay'), 7);
  await expect(win.getByTestId('slide-thumb').nth(1)).toHaveClass(/selected/);

  // Rehearse from the studio; the presenter view's picture plays on the stage.
  await win.getByTestId('slide-thumb').first().click();
  const stagePromise = app.waitForEvent('window');
  await win.getByTestId('rehearse').click();
  const stage = await stagePromise;
  await stage.waitForFunction(() => window.__stagekeysStage !== undefined);
  await expect(win.getByTestId('presenter-view')).toBeVisible();
  expect(await stage.evaluate(() => window.__stagekeysStage?.slideIndex())).toBe(0);
  await clickWhiteKey(win.getByTestId('keys-overlay'), 7);
  await expect.poll(() => stage.evaluate(() => window.__stagekeysStage?.slideIndex())).toBe(1);
  await stage.keyboard.press('Escape').catch(() => undefined);
  await expect(win.getByTestId('editor')).toHaveAttribute('data-layout', 'studio');
  await app.close();
});
