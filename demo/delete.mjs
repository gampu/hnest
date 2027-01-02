import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function captureDelete(page, output) {
  const row = 'tr[id="112"]';
  const link = row + ' .hnt-actions a[href^="delete-confirm"]';
  const cancel = row + ' .hnt-reply button[type="button"]';
  const remove = row + ' .hnt-reply button[type="submit"]';
  const coords = {};
  const capture = name => page.screenshot({path: join(output, "delete-" + name + ".png")});
  const top = () => page.$eval('tr[id="107"]', el => el.getBoundingClientRect().top);
  const before = await top();
  let posts = 0;
  page.on("request", req => {
    if (req.method() === "POST" && new URL(req.url()).pathname === "/xdelete") posts++;
  });
  async function hover(key, selector) {
    const el = await page.$(selector);
    const {x, y, width, height} = await el.boundingBox();
    coords[key] = [2*x + width, 2*y + height];
    await el.hover();
    await capture(key);
  }
  async function open() {
    await hover("link", link);
    await page.click(link);
    await page.waitForSelector(remove, {visible: true, timeout: 3000});
    assert.ok(await page.$eval(cancel, el => el === document.activeElement));
    await capture("prompt");
  }

  await open();
  await hover("cancel", cancel);
  await page.click(cancel);
  assert.equal(posts, 0);
  assert.equal(await page.$(remove), null);
  assert.equal(await page.$eval(row + " .commtext i", el => el.innerText), "No new tab needed.");
  await capture("kept");

  await open();
  await hover("remove", remove);
  await Promise.all([page.waitForNavigation(), page.click(remove)]);
  await page.waitForSelector('tr[id="107"] .hnt-toggle', {visible: true, timeout: 3000});
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert.equal(posts, 1);
  assert.equal(await page.$(row), null);
  const after = await top();
  assert.ok(Math.abs(before-after) < 2);
  console.log("Parent top before and after delete", before, after);
  await capture("done");
  await writeFile(join(output, "delete.json"), JSON.stringify(coords));
}
