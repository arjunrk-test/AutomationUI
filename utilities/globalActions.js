// @ts-check

// Reusable steps shared by the UI tests, so each test doesn't repeat them:
//   await loginAs(page, 'USER');

import path from 'path';
import { URLS } from './globalUrl';
import { ELEMENTS } from './globalElements';

/** Folder (at the project root) holding the files the tests upload. */
const UPLOADS_DIR = path.resolve(__dirname, '..', 'File Uploads');

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('@playwright/test').Locator} Locator */

/**
 * Logs in with the credentials from .env.local: <ROLE>_USERNAME and <ROLE>_PASSWORD.
 * @param {Page} page
 * @param {string} role e.g. 'USER' or 'ADMIN': any role with a pair of variables
 */
export async function loginAs(page, role) {
  const username = process.env[`${role}_USERNAME`];
  const password = process.env[`${role}_PASSWORD`];
  if (!username || !password) {
    throw new Error(`Set ${role}_USERNAME and ${role}_PASSWORD in .env.local (copy .env.example to start)`);
  }

  await page.goto(URLS.login);
  await ELEMENTS.usernameInput(page).fill(username);
  await fillSecret(ELEMENTS.passwordInput(page), password);
  await ELEMENTS.loginButton(page).click();
}

/**
 * Fills a password field without writing the password into the reports. Playwright puts
 * the text given to fill() in the step title (Fill "my-password"), and the reports are
 * emailed and archived. Use this for every secret.
 * Traces still record the page's network requests, so treat trace files as confidential.
 * @param {Locator} input
 * @param {string} secret
 */
export async function fillSecret(input, secret) {
  await input.evaluate((element, value) => {
    const field = /** @type {HTMLInputElement} */ (element);
    field.focus();
    // The native setter, so React and similar frameworks notice the change too.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }, secret);
}

/**
 * Types a date into a date field and tabs out so the app commits it.
 * @param {Locator} dateInput
 * @param {string} date in the format the field expects, e.g. dd/mm/yyyy
 */
export async function fillDate(dateInput, date) {
  await dateInput.fill(date);
  await dateInput.press('Tab');
}

/**
 * Picks an option from a custom (non-<select>) dropdown.
 * For a native <select>, use Playwright's locator.selectOption() instead.
 * @param {Page} page
 * @param {Locator} dropdown
 * @param {string} option
 */
export async function chooseOption(page, dropdown, option) {
  await dropdown.click();
  await ELEMENTS.dropdownOption(page, option).click();
}

/**
 * Draws a short stroke on a signature canvas (a plain click leaves it empty).
 * @param {Page} page
 * @param {Locator} [canvas]
 */
export async function drawSignature(page, canvas = ELEMENTS.signatureCanvas(page)) {
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Signature canvas is not visible');
  const at = (/** @type {number} */ x, /** @type {number} */ y) => /** @type {const} */ ([box.x + box.width * x, box.y + box.height * y]);
  await page.mouse.move(...at(0.2, 0.3));
  await page.mouse.down();
  await page.mouse.move(...at(0.5, 0.7), { steps: 10 });
  await page.mouse.move(...at(0.8, 0.3), { steps: 10 });
  await page.mouse.up();
}

/**
 * Uploads a file from the "File Uploads" folder through a button that opens the
 * system file picker. Add your application's own steps (save, wait for a message) after it.
 * @param {Page} page
 * @param {Locator} browseButton the button that opens the file picker
 * @param {string} fileName file name inside "File Uploads"
 */
export async function uploadFile(page, browseButton, fileName) {
  const fileChooser = page.waitForEvent('filechooser');
  await browseButton.click();
  await (await fileChooser).setFiles(path.join(UPLOADS_DIR, fileName));
}

/** A value that is different every time, for unique names and emails. */
export const uniqueText = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
