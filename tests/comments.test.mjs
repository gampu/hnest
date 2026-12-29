import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { launch } from "puppeteer-core";
import { intercept, origin, original } from "./fixtures.mjs";

let browser;
before(async () => {
  browser = await launch({
    executablePath: process.env.BROWSER || "/usr/bin/google-chrome",
    headless: true,
    pipe: true,
    enableExtensions: true,
    args: ["--host-resolver-rules=MAP news.ycombinator.com ~NOTFOUND", "--disable-background-networking"],
  });
  await browser.installExtension(process.cwd());
});
after(() => browser?.close());

const story = origin + "/item?id=1";
const reply = 'tr[id="12"] .hnt-actions a[href^="reply"]';
const edit = '.hnt-actions a[href^="edit"]';
const del = '.hnt-actions a[href^="delete"]';
const box = ".hnt-reply textarea";
const submit = '.hnt-reply button[type="submit"]';
const cancel = '.hnt-reply button[type="button"]';

async function setup(t) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(5000);
  await page.setViewport({ width: 1000, height: 700 });
  const state = await intercept(page);
  const wait = selector => page.waitForSelector(selector, { visible: true });
  const open = async link => {
    await page.click(link);
    await wait(link === del ? submit : box);
  };
  await page.goto(story);
  await wait(reply);
  return { page, state, open, wait };
}

async function post(page, state, double) {
  await Promise.all([
    page.waitForNavigation(),
    page.click(submit, { count: double ? 2 : 1, delay: 60 }),
  ]);
  await page.waitForSelector(".hnt-toggle");
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert.equal(await page.evaluate(() => sessionStorage.getItem("hnt-comment-position")), null);
}

const parentTop = page => page.evaluate(() => document.getElementById("12").getBoundingClientRect().top);
async function position(page) {
  await page.evaluate(() => scrollBy(0, document.getElementById("12").getBoundingClientRect().top - 260));
  return parentTop(page);
}

for (const scenario of ["double click", "tall editor", "long sibling", "long reply"]) {
  test("reply with " + scenario, async t => {
    const { page, state, open } = await setup(t);
    if (scenario === "long sibling") state.siblingHeight = 800;
    if (scenario === "long reply") state.replyHeight = 1200;
    await open(reply);
    const body = "Hello & <world> + café\n第二行";
    await page.keyboard.sendCharacter(body);
    const before = await position(page);
    if (scenario === "tall editor") {
      await page.$eval(box, field => {
        field.style.height = "1100px";
        field.form.querySelector('[type="submit"]').scrollIntoView({ block: "end" });
      });
    }
    await post(page, state, scenario === "double click");
    assert.deepEqual(state.posts, [{ path: "/comment", data: {
      parent: "12", goto: "item?id=1#12", hmac: "fake", text: body.replace("\n", "\r\n"),
    } }]);
    assert.equal(page.url(), story + "#12");
    if (scenario === "double click") assert.ok(Math.abs(before - await parentTop(page)) < 2);
    const bounds = await page.evaluate(() => {
      const rect = document.getElementById("14").getBoundingClientRect();
      return [rect.top, rect.bottom, innerHeight];
    });
    const [top, bottom, height] = bounds;
    assert.ok(top >= 0 && top < height, "reply starts in view: " + bounds);
    if (scenario !== "long reply") assert.ok(bottom <= height);
    await page.reload();
    assert.equal(await page.$$eval(".hnt-toggle", nodes => nodes.length), 4);
  });
}

test("delete defaults to Cancel, posts once and keeps the previous row steady", async t => {
  const { page, state, open } = await setup(t);
  await open(del);
  assert.ok(await page.$eval(cancel, button => button === document.activeElement));
  await page.keyboard.press("Enter");
  assert.equal(await page.$(submit), null);
  assert.equal(state.posts.length, 0);
  await open(del);
  const before = await position(page);
  await post(page, state, true);
  assert.deepEqual(state.posts, [{ path: "/xdelete", data: { id: "13", hmac: "fake", d: "Yes", goto: "item?id=1" } }]);
  assert.equal(await page.$('tr[id="13"]'), null);
  assert.ok(Math.abs(before - await parentTop(page)) < 2);
});

test("edit preserves a failed draft and renders only safe formatting after retry", async t => {
  const { page, state, open, wait } = await setup(t);
  await wait(".hnt-you");
  assert.ok(await page.$(".hnt-op"));
  assert.ok(await page.$(".age + .score"));
  await open(edit);
  assert.equal(await page.$eval(box, field => field.value), original);
  assert.ok(await page.$(submit + ":disabled"));
  await page.keyboard.press("End");
  await page.keyboard.type("!!");
  const draft = await page.$eval(box, field => field.value);
  for (const mode of ["offline", "stale"]) {
    state.mode = mode;
    await page.click(submit);
    await wait('[role="alert"]:not([hidden])');
    assert.equal(await page.$eval(box, field => !field.readOnly && field.value), draft);
    assert.equal(await page.$eval('tr[id="13"] .commtext', node => node.textContent), "Rendered text");
  }
  state.mode = "ok";
  state.posts.length = 0;
  await page.$eval(submit, button => {
    button.click();
    button.form.requestSubmit();
    document.querySelector('.hnt-actions a[href^="delete"]').click();
  });
  await wait(edit);
  assert.equal(state.posts.length, 1);
  assert.equal(state.posts[0].data.text, draft.replaceAll("\n", "\r\n"));
  assert.equal(page.url(), story);
  assert.ok(await page.$(".commtext pre code"));
  assert.ok(await page.$(".commtext i"));
  assert.ok(await page.$('.commtext a[href="https://example.org/"]'));
  assert.equal(await page.$('.commtext [onclick], .commtext a[href^="javascript:"]'), null);
});

test("draft survives collapse and declined discard, and Cancel returns focus", async t => {
  const { page, open, wait } = await setup(t);
  await page.type("#story", "Top draft");
  await open(reply);
  assert.ok(await page.$eval(box, field => field === document.activeElement));
  await page.type(box, "   ");
  assert.ok(await page.$(submit + ":disabled"));
  await page.type(box, "Draft");
  const toggle = 'tr[id="12"] .hnt-toggle';
  await page.click(toggle);
  await page.waitForSelector(box, { hidden: true });
  await page.click(toggle);
  await wait(box);
  page.once("dialog", dialog => dialog.dismiss());
  await page.click(edit);
  assert.equal(await page.$eval(box, field => field.value), "   Draft");
  page.once("dialog", dialog => dialog.accept());
  await page.click(cancel);
  assert.ok(await page.$eval(reply, link => link === document.activeElement));
  assert.equal(await page.$eval("#story", field => field.value), "Top draft");
});

test("reply and edit fit small screens", async t => {
  const { page, open } = await setup(t);
  for (const width of [320, 375, 720, 1100]) {
    await page.setViewport({ width, height: 700 });
    for (const link of [reply, edit]) {
      await open(link);
      assert.ok(await page.$eval(box, field =>
        field.offsetWidth > 0 && document.documentElement.scrollWidth <= innerWidth), String(width));
      await page.click(cancel);
    }
  }
});

test("invalid or unavailable forms fall back to the original HN link", async t => {
  const { page, state, wait } = await setup(t);
  for (const [link, modes] of [
    [reply, ["offline", "error", "login", "wrongAction", "wrongId", "missing"]],
    [edit, ["wrongId"]],
    [del, ["wrongId", "missingYes"]],
  ]) {
    for (const mode of modes) {
      state.mode = mode;
      await page.click(link);
      await wait(".hnt-reply > a");
      assert.equal(await page.$eval(".hnt-reply > a", a => a.href), await page.$eval(link, a => a.href));
      assert.equal(await page.$(submit), null);
      await page.click(cancel);
    }
  }
  assert.equal(state.posts.length, 0);
});

test("a late response cannot replace a newer editor", { timeout: 10000 }, async t => {
  const { page, state, open, wait } = await setup(t);
  const pending = Promise.withResolvers();
  const started = Promise.withResolvers();
  state.holdForm = { started, pending };
  await page.click(reply);
  await started.promise;
  await wait(cancel);
  await page.click(cancel);
  state.holdForm = null;
  await open(edit);
  pending.resolve();
  assert.equal(await page.$eval(box, field => field.value), original);
  assert.equal(await page.$$eval(".hnt-reply", panels => panels.length), 1);
});

test("modified clicks and signed-out replies use native navigation", async t => {
  const { page, state } = await setup(t);
  for (const modifier of ["ctrlKey", "metaKey", "altKey", "shiftKey"]) {
    assert.ok(await page.$eval(reply, (link, key) => {
      let native;
      window.addEventListener("click", event => {
        native = !event.defaultPrevented;
        event.preventDefault();
      }, { once: true });
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, [key]: true }));
      return native;
    }, modifier));
  }
  state.signedIn = false;
  await page.reload();
  await Promise.all([page.waitForNavigation(), page.click(reply)]);
  assert.equal(page.url(), origin + "/reply?id=12");
});

test("voting delegates to native controls and requires undo before switching", async t => {
  const { page } = await setup(t);
  await page.waitForSelector(".hnt-up");
  for (const [dir, other] of [["up", "down"], ["down", "up"]]) {
    const button = ".hnt-" + dir;
    const alt = ".hnt-" + other;
    await page.click(button);
    await page.waitForSelector(button + '[aria-pressed="true"]');
    assert.ok(await page.$(alt + ":disabled"));
    await page.click(alt);
    await page.click(button);
    await page.waitForSelector(button + '[aria-pressed="false"]');
    assert.ok(await page.$(alt + ":enabled"));
  }
  assert.deepEqual(await page.evaluate(() => window.votes), ["up", "un", "down", "un"]);
});

test("timestamp links explain the permalink and preserve HN's exact time", async t => {
  const { page } = await setup(t);
  const links = await page.$$eval(".comhead .age a", anchors =>
    anchors.map(a => [a.getAttribute("href"), a.title]));
  assert.deepEqual(links[0], ["item?id=11", "Comment permalink\n2026-12-28T23:45:50"]);
  assert.deepEqual(links[1], ["item?id=12", "Comment permalink"]);
});
