import assert from "node:assert/strict";
import { join } from "node:path";

export async function captureKeyboard(page, output) {
  const root = 'tr[id="108"]';
  const branch = 'tr[id="109"]';
  const toggle = branch + " .hnt-toggle";
  const leaf = 'tr[id="111"]';
  const settle = () => page.evaluate(() => new Promise(done =>
    requestAnimationFrame(() => requestAnimationFrame(done))));
  const capture = async name => {
    await settle();
    await page.screenshot({path: join(output, "window-" + name + ".png")});
  };
  await page.mouse.move(0, 0);
  const rootTop = () => page.$eval(root, el => el.getBoundingClientRect().top);
  // Keep the same comment at the top as the browser lays out each width.
  for (let i = 0; i <= 48; i++) {
    const p = i/48;
    const width = Math.round(600 - 242*p*p*(3-2*p));
    await page.setViewport({width, height: 456, deviceScaleFactor: 2});
    await page.$eval(root, el => scrollBy(0, el.getBoundingClientRect().top - 24));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width));
    await capture(i);
  }

  const assertToggle = async expanded => {
    const button = await page.$(toggle);
    assert.ok(await button.evaluate(el => el.matches(":focus-visible")));
    const node = await page.accessibility.snapshot({root: button});
    assert.equal(node.expanded, expanded);
    assert.equal(node.name, (expanded ? "Collapse" : "Expand") + " thread by fernpath");
    assert.equal(await page.$eval(leaf, el => !el.hidden), expanded);
    assert.equal(await rootTop(), 24);
    console.log(node.name, "expanded", node.expanded);
  };
  await page.focus(root + ' .hnt-actions a[href^="reply"]');
  await page.keyboard.press("Tab");
  await assertToggle(true);
  await capture("focus");
  await page.keyboard.press("Enter");
  await assertToggle(false);
  await capture("fold");
  await page.keyboard.press("Space");
  await assertToggle(true);
  await capture("open");
}
