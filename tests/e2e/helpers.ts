import type { Page } from '@playwright/test';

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
