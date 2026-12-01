import type { Locator, Page } from '@playwright/test';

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

/**
 * Picks an option of a choice field by its value. A short choice is drawn as
 * chips (radio buttons carrying `data-value`), a long one as a menu.
 */
export async function choose(field: Locator, value: string): Promise<void> {
  if (await field.evaluate((el) => el.tagName === 'SELECT')) await field.selectOption(value);
  else await field.locator(`[data-value="${value}"]`).click();
}
