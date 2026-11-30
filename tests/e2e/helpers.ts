import { expect, type Page } from '@playwright/test';

/** Adds an animation the way a person does: open the browser, click it. */
export async function addAnimation(win: Page, id: string): Promise<void> {
  await win.getByTestId('add-animation').click();
  await win.getByTestId(`animation-option-${id}`).click();
}

/** Save, from the File menu in the editor's top bar. */
export async function saveFromMenu(win: Page): Promise<void> {
  await win.getByTestId('file-menu').click();
  await win.getByTestId('save').click();
}

/** Switches the editor to a layout (studio is the default) and waits for it. */
export async function chooseLayout(win: Page, layout: 'studio' | 'classic'): Promise<void> {
  const editor = win.getByTestId('editor');
  await expect(editor).toBeVisible();
  if ((await editor.getAttribute('data-layout')) !== layout) {
    await win.getByTestId('layout-toggle').click();
  }
  await expect(win.getByTestId('editor')).toHaveAttribute('data-layout', layout);
}
