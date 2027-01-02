import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function captureVotes(page, output) {
  const row = 'tr[id="103"]';
  const points = {};
  const url = page.url();
  // Capture extra detail for the close-up of the action row.
  await page.setViewport({ ...page.viewport(), deviceScaleFactor: 4 });
  const capture = name => page.screenshot({
    path: join(output, "vote-" + name + ".png"),
    clip: {x: 0, y: 0, width: 960, height: 540},
  });
  await page.mouse.move(800, 330);
  await capture("idle");
  for (const direction of ["up", "down"]) {
    const selector = row + " .hnt-" + direction;
    const other = row + " .hnt-" + (direction === "up" ? "down" : "up");
    const button = await page.$(selector);
    const {x, y, width, height} = await button.boundingBox();
    points[direction] = [2*x + width, 2*y + height];
    await button.hover();
    await capture(direction + "-hover");
    for (const pressed of [true, false]) {
      await button.click();
      await page.waitForSelector(selector + `[aria-pressed="${pressed}"]`, {timeout: 2000});
      assert.equal(await page.$eval(other, b => b.disabled), pressed);
      assert.equal(page.url(), url);
      if (pressed) await capture(direction);
    }
  }
  assert.equal(await page.$(row + " .hnt-vote[aria-pressed=true]"), null);
  await writeFile(join(output, "votes.json"), JSON.stringify(points));
  await page.setViewport({ ...page.viewport(), deviceScaleFactor: 2 });
}
