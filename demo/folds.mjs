import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

// Record the actual toggle states, including HN's nested collapse behavior.
export async function captureFolds(page, output) {
  const points = {};
  const row = id => `tr[id="${id}"]`;
  async function capture(name) {
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.screenshot({ path: join(output, name + ".png") });
  }
  async function target(id, selector, name) {
    const node = await page.$(row(id) + " " + selector);
    const { x, y, width, height } = await node.boundingBox();
    points[name] = [2*x + width, 2*y + height];
    await page.mouse.move(x + width / 2, y + height / 2);
    assert.ok(await node.evaluate(el => el.matches(":hover")));
  }
  async function toggle(name, id, expanded) {
    const [x, y] = points[name];
    await page.mouse.click(x/2, y/2);
    await page.waitForSelector(row(id) + ` .hnt-toggle[aria-expanded="${expanded}"]`, {timeout: 2000});
  }
  async function count(id, expected) {
    const badge = await page.$(row(id) + " .hnt-count");
    assert.ok(await badge.isVisible());
    assert.equal(await badge.evaluate(el => el.innerText), expected);
    const { x, y, width, height } = await badge.boundingBox();
    points["count" + id] = [2*x, 2*y, 2*width, 2*height];
  }

  await target(102, ".hnt-guide", "line");
  await capture("inner-hover");
  await toggle("line", 102, false);
  await count(102, "2 replies");
  await capture("inner-fold");
  await target(101, ".hnt-toggle", "outer");
  await capture("outer-hover");
  await toggle("outer", 101, false);
  await count(101, "5 replies");
  await capture("outer-fold");
  await toggle("outer", 101, true);
  await count(102, "2 replies");
  assert.ok(await page.$eval(row(103), el => el.hidden));
  await capture("outer-open");
  await page.mouse.move(400, 80);
  await capture("inner-still");
  await target(102, ".hnt-toggle", "inner");
  await capture("plus-hover");
  await toggle("inner", 102, true);
  assert.ok(await page.$eval(row(103), el => !el.hidden));
  await capture("inner-open");
  await writeFile(join(output, "folds.json"), JSON.stringify(points));
}
