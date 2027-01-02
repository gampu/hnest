import { localEdit } from "./edit.mjs";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

const draft = "Yes! I wrote this right under your comment.";
const parent = 'tr[id="107"]';
const child = 'tr[id="112"]';

// Respond to every page request locally, including the redirect after a form POST.
export function localDiscussion(page, html) {
  let posts = 0;
  let deleted = false;
  const edit = localEdit(draft);
  page.on("request", req => {
    const url = new URL(req.url());
    if (url.origin !== "https://news.ycombinator.com") return req.abort();
    const send = body => req.respond({contentType: "text/html;charset=utf-8", body,
      headers: {"cache-control": "no-store"}});
    if (url.pathname === "/item") {
      const posted = posts && !deleted ? `comments.splice(7, 0, [112, 107, "avrgamp", 0, ${JSON.stringify(draft)}]);` : "";
      return send(html.replace("// Posted reply", posted));
    }
    if (url.pathname === "/reply" && url.searchParams.get("id") === "107") {
      return send(`<form action="/comment" method="post">
        <input type="hidden" name="parent" value="107">
        <input type="hidden" name="goto" value="item?id=99#107">
        <input type="hidden" name="hmac" value="local-sample">
        <textarea name="text"></textarea></form>`);
    }
    if (url.pathname === "/comment" && req.method() === "POST") {
      const fields = new URLSearchParams(req.postData());
      if (fields.get("parent") !== "107" || fields.get("text") !== draft) return req.abort();
      posts++;
      return req.respond({status: 303, headers: {location: "/item?id=99#107"}});
    }
    if (url.pathname === "/delete-confirm" && url.searchParams.get("id") === "112") {
      return send(`<form action="/xdelete" method="post">
        <input type="hidden" name="id" value="112">
        <input type="hidden" name="goto" value="item?id=99">
        <input type="hidden" name="hmac" value="local-sample">
        <input type="submit" name="d" value="Yes">
        <input type="submit" name="d" value="No"></form>`);
    }
    if (url.pathname === "/xdelete" && req.method() === "POST") {
      const fields = new URLSearchParams(req.postData());
      if (deleted || fields.get("id") !== "112" || fields.get("d") !== "Yes") return req.abort();
      deleted = true;
      return req.respond({status: 303, headers: {location: "/item?id=99"}});
    }
    return edit(req, url, send);
  });
  return () => posts;
}

export async function captureReply(page, output, postCount) {
  const coords = { length: draft.length };
  const box = parent + " .hnt-reply textarea";
  const toggle = parent + " .hnt-toggle";
  const reply = parent + ' .hnt-actions a[href^="reply"]';
  const submit = parent + ' .hnt-reply [type="submit"]';
  const top = () => page.$eval(parent, row => row.getBoundingClientRect().top);
  const capture = name => page.screenshot({path: join(output, "reply-" + name + ".png")});
  async function hover(name, selector) {
    const el = await page.$(selector);
    const {x, y, width, height} = await el.boundingBox();
    coords[name] = [2*x + width, 2*y + height];
    await el.hover();
    await capture(name);
  }
  await page.setViewport({width: 600, height: 540, deviceScaleFactor: 2});
  await page.mouse.move(590, 140);
  await page.evaluate(y => scrollBy(0, y - 122), await top());
  await capture("start");
  await hover("link", reply);
  await page.click(reply);
  await page.waitForSelector(box, {visible: true, timeout: 3000});
  await page.mouse.move(590, 140);
  await capture("0");
  for (const [i, char] of Array.from(draft).entries()) {
    await page.keyboard.type(char);
    await capture(i+1);
  }
  await hover("toggle", toggle);
  await page.click(toggle);
  await page.waitForSelector(box, {hidden: true, timeout: 2000});
  await capture("folded");
  await page.click(toggle);
  await page.waitForSelector(box, {visible: true, timeout: 2000});
  assert.equal(await page.$eval(box, field => field.value), draft);
  await capture("expanded");
  await page.mouse.move(590, 140);
  await capture("draft");
  await hover("send", submit);
  const before = await top();
  await Promise.all([page.waitForNavigation(), page.click(submit)]);
  await page.waitForSelector(child + " .hnt-you", {visible: true, timeout: 3000});
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const after = await top();
  assert.equal(postCount(), 1);
  assert.equal(await page.$eval(child + " .commtext", el => el.innerText), draft);
  assert.ok(await page.$eval(child, el => el.getBoundingClientRect().bottom <= innerHeight));
  assert.equal(await page.evaluate(() => sessionStorage.getItem("hnt-comment-position")), null);
  console.log("Parent top before and after submission", before, after);
  assert.ok(Math.abs(before - after) < 2);
  coords.bounds = await page.$eval(child, el => {
    const {top, bottom} = el.getBoundingClientRect();
    return [2*top, 2*bottom];
  });
  await capture("posted");
  await writeFile(join(output, "reply.json"), JSON.stringify(coords));
}
