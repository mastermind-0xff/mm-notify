/**
 * The Adobe UXP options in a browser: UXP itself can't run here. What a browser can
 * show is that `compat: 'uxp'` draws the same look as the default (its sides, margins,
 * width and fill are another way to the same boxes), and that `env: 'uxp'` works in a
 * modal dialog as its container, by keyboard too. What UXP draws of it is known only
 * from the measurements in AE (the AE Sweets repo, docs/uxp-toasts.md).
 */
import { expect } from '@playwright/test';
import { open, POSITIONS, test } from './helpers.js';

/** Where each part of the newest message is, the bar's fill included, at rest. */
async function parts(page, options) {
  return page.evaluate(async (opts) => {
    if (opts) await window.t.configure(opts);
    await window.t.job('work', 'Copying the files of the project.', 'success', {
      timeoutMs: 0,
    });
    window.t.jobs.work.progress(0.4).log('one.txt');
    await new Promise((done) => {
      requestAnimationFrame(() => requestAnimationFrame(done));
    });
    window.t.settle();
    const item = window.t.item('Copying the files of the project.');
    const rect = (element) => {
      const { top, left, width, height } = element.getBoundingClientRect();
      return [top, left, width, height].map(Math.round);
    };
    const bar = item.querySelector('.mm-notify-bar');
    return {
      region: rect(document.querySelector('.mm-notify-region')),
      item: rect(item),
      icon: rect(item.querySelector(':scope > svg')),
      text: rect(item.querySelector('p')),
      cross: rect(item.querySelector('.mm-notify-close')),
      bar: rect(bar),
      log: rect(item.querySelector('.mm-notify-log')),
      // The fill's drawn width: its box times its scale.
      fill: Math.round(
        parseFloat(getComputedStyle(bar, '::after').width) *
          (new DOMMatrix(getComputedStyle(bar, '::after').transform).a || 1)
      ),
    };
  }, options);
}

for (const { name, attribute } of POSITIONS) {
  test(`compat uxp draws the default look, ${name}`, async ({ page }) => {
    await open(page, { position: attribute });
    const before = await parts(page);
    await open(page, { position: attribute });
    const after = await parts(page, { compat: 'uxp' });
    expect(after).toEqual(before);
    expect(before.fill).toBe(Math.round(before.bar[2] * 0.4));
  });
}

test('env uxp: a stack in a modal dialog, closed by keyboard, gone at once', async ({
  page,
}) => {
  await open(page);
  const seen = await page.evaluate(async () => {
    const dialog = document.createElement('dialog');
    dialog.textContent = 'A dialog';
    document.body.append(dialog);
    dialog.showModal();
    await window.t.configure({ env: 'uxp' });
    await window.t.toast('In the dialog', 'neutral', {
      timeoutMs: 0,
      container: dialog,
    });
    await new Promise((done) => {
      requestAnimationFrame(() => requestAnimationFrame(done));
    });
    const region = dialog.querySelector('.mm-notify-region');
    const item = window.t.item('In the dialog');
    const { left, top, width, height } = item.getBoundingClientRect();
    return {
      popover: region.hasAttribute('popover'),
      hit: window.t.hits(item, left + width / 2, top + height / 2),
      animations: document.getAnimations().length,
    };
  });
  expect(seen).toEqual({ popover: false, hit: true, animations: 0 });
  const cross = page.locator('dialog .mm-notify-close');
  await expect(cross).toHaveAttribute('role', 'button');
  await cross.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.mm-notify')).toHaveCount(0);
});
