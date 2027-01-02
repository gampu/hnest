import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

const addition = " *No new tab needed.*";

// Model HN's edit form and the redirect that returns the saved comment.
export function localEdit(original) {
  const edited = original + addition;
  let saved = false;
  return (req, url, send) => {
    if (url.pathname === "/edit" && url.searchParams.get("id") === "112") {
      const text = saved ? edited : original;
      return send(`<div id="112"><div class="commtext">${text.replace(/\*([^*]+)\*/, "<i>$1</i>")}</div></div>
        <form action="/xedit" method="post">
          <input type="hidden" name="id" value="112">
          <input type="hidden" name="hmac" value="local-sample">
          <textarea name="text">${text}</textarea>
        </form>`);
    }
    if (url.pathname === "/xedit" && req.method() === "POST") {
      const fields = new URLSearchParams(req.postData());
      if (saved || fields.get("id") !== "112" || fields.get("text") !== edited) return req.abort();
      saved = true;
      return req.respond({status: 303, headers: {location: "/edit?id=112"}});
    }
    return req.abort();
  };
}

export async function captureEdit(page, output) {
  const row = 'tr[id="112"]';
  const edit = row + ' .hnt-actions a[href^="edit"]';
  const box = row + " .hnt-reply textarea";
  const save = row + ' .hnt-reply [type="submit"]';
  const coords = {length: addition.length};
  const capture = name => page.screenshot({path: join(output, "edit-" + name + ".png")});
  const state = () => page.evaluate(() => ({
    url: location.href, scroll: scrollY,
    top: document.getElementById("112").getBoundingClientRect().top,
    others: [...document.querySelectorAll('.comtr:not([id="112"]) .commtext')].map(el => el.innerHTML),
  }));
  async function hover(name, selector) {
    const el = await page.$(selector);
    const {x, y, width, height} = await el.boundingBox();
    coords[name] = [2*x + width, 2*y + height];
    await el.hover();
    await capture(name);
  }
  const before = await state();
  const original = await page.$eval(row + " .commtext", node => node.innerText);
  await hover("link", edit);
  await page.click(edit);
  await page.waitForSelector(box, {visible: true, timeout: 3000});
  assert.equal(await page.$eval(box, node => node.value), original);
  assert.ok(await page.$(save + ":disabled"));
  await page.mouse.move(580, 250);
  await page.keyboard.press("End");
  await capture("0");
  for (const [i, char] of Array.from(addition).entries()) {
    await page.keyboard.type(char);
    await capture(i + 1);
  }
  await hover("save", save);
  await page.click(save);
  await page.waitForSelector(row + " .commtext i", {visible: true, timeout: 3000});
  assert.equal(await page.$eval(row + " .commtext i", node => node.innerText), "No new tab needed.");
  assert.equal(await page.$(box), null);
  assert.deepEqual(await state(), before);
  coords.emphasis = await page.$eval(row + " .commtext i", node => {
    const {x, y, width, height} = node.getBoundingClientRect();
    return [2*x, 2*(y + height), 2*width];
  });
  console.log("Edit kept the URL, scroll position and other comments unchanged.", before.top);
  await capture("saved");
  await writeFile(join(output, "edit.json"), JSON.stringify(coords));
}
