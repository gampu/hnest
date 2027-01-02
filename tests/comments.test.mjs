import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { launch } from "puppeteer-core";
import { intercept, origin, original } from "./fixtures.mjs";

let browser;
let extension;
before(async () => {
  // Install only the content scripts. A fresh test profile must never count as an install.
  extension = await mkdtemp(join(tmpdir(), "hnest-test-"));
  const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
  delete manifest.background;
  delete manifest.host_permissions;
  await writeFile(join(extension, "manifest.json"), JSON.stringify(manifest));
  for (const dir of ["src", "icons"]) {
    await cp(dir, join(extension, dir), { recursive: true });
  }

  browser = await launch({
    executablePath: process.env.BROWSER || "/usr/bin/google-chrome",
    headless: true,
    pipe: true,
    enableExtensions: true,
    args: ["--host-resolver-rules=MAP news.ycombinator.com ~NOTFOUND", "--disable-background-networking"],
  });
  await browser.installExtension(extension);
});
after(async () => {
  await browser?.close();
  if (extension) await rm(extension, { recursive: true, force: true });
});

const story = origin + "/item?id=1";
const reply = 'tr[id="12"] .hnt-actions a[href^="reply"]';
const edit = '.hnt-actions a[href^="edit"]';
const del = '.hnt-actions a[href^="delete"]';
const box = ".hnt-reply textarea";
const submit = '.hnt-reply button[type="submit"]';
const cancel = '.hnt-reply button[type="button"]';

async function setup(t, { withSibling = false, depth = 0 } = {}) {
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
  state.withSibling = withSibling;
  state.depth = depth;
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

test("canceling an edit discards changes without posting or changing the comment", async t => {
  const { page, state, open } = await setup(t);
  await open(edit);
  assert.equal(await page.$eval(box, field => field.value), original);
  await page.type(box, "unsaved");
  page.once("dialog", dialog => dialog.accept());
  await page.click(cancel);

  assert.equal(await page.$(box), null);
  assert.ok(await page.$eval(edit, link => link === document.activeElement));
  assert.equal(await page.$eval('tr[id="13"] .commtext', node => node.innerText), "Rendered text");
  assert.deepEqual(state.posts, []);
  await open(edit);
  assert.equal(await page.$eval(box, field => field.value), original);
});

test("an older comment of yours keeps Reply when HN omits Edit and Delete", async t => {
  const { page, state, open, wait } = await setup(t);
  state.editExpired = true;
  await page.reload();

  const row = 'tr[id="13"]';
  await wait(row + " .hnt-you");
  const actions = await page.$$eval(row + " .hnt-actions :is(a, button)",
    controls => controls.map(control => control.getAttribute("href")));
  assert.deepEqual(actions, ["reply?id=13"]);

  await open(row + ' .hnt-actions a[href="reply?id=13"]');
  assert.equal(await page.$eval(box, field => field.closest(".comtr").id), "13");
});

test("an expired session on save keeps the edit draft and original comment intact", async t => {
  const { page, state, open, wait } = await setup(t);
  await open(edit);
  await page.type(box, "unsaved changes");
  const draft = await page.$eval(box, field => field.value);

  state.signedIn = false;
  await Promise.all([
    page.waitForResponse(origin + "/login"),
    page.click(submit),
  ]);
  await wait('.hnt-reply [role="alert"]');
  assert.equal(page.url(), story);
  assert.deepEqual(state.posts.map(post => post.path), ["/xedit"]);
  assert.equal(await page.$eval('tr[id="13"] .commtext', node => node.innerText), "Rendered text");
  assert.equal(await page.$eval(box, field => field.value), draft);
  assert.equal(await page.$('input[name="acct"]'), null);
  await page.type(box, "!");
  assert.notEqual(await page.$eval(box, field => field.value), draft);
  assert.ok(await page.$(submit + ":enabled"));
});

test("edit preserves a failed draft and renders only safe formatting after retry", async t => {
  const { page, state, open, wait } = await setup(t, { depth: 1 });
  const branch = 'tr[id="100"] .hnt-toggle';
  await page.click(branch);
  await page.waitForSelector(branch + '[aria-expanded="false"]');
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
  assert.ok(await page.$(branch + '[aria-expanded="false"]'));
  assert.ok(await page.$eval('tr[id="101"]', row => !row.getClientRects().length));
  assert.ok(await page.$(".commtext pre code"));
  assert.ok(await page.$(".commtext i"));
  assert.ok(await page.$('.commtext a[href="https://example.org/"]'));
  assert.equal(await page.$('.commtext [onclick], .commtext a[href^="javascript:"]'), null);
});

test("draft survives collapse and declined discard, and Cancel returns focus", async t => {
  const { page, open, wait } = await setup(t);
  await page.type("#story", "Top draft");
  await open(reply);
  assert.equal(await page.$eval(box, field => field.closest(".comtr").id), "12");
  assert.ok(await page.$eval(reply, link => link.hidden));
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

test("a thread collapsed by HN on page load reopens with its replies and guides", async t => {
  const { page, state, wait } = await setup(t, { withSibling: true });
  state.collapsedRoot = true;
  await page.reload();

  const root = 'tr[id="11"]';
  const toggle = root + " .hnt-toggle";
  await wait(toggle + '[aria-expanded="false"]');
  await wait(root + " .hnt-count");
  assert.equal(await page.$eval(root + " .hnt-count", badge => badge.innerText), "3 replies");
  const visibleRows = () => page.$$eval(".comtr", rows =>
    rows.filter(row => row.getClientRects().length).map(row => row.id));
  assert.deepEqual(await visibleRows(), ["11"]);

  await page.click(toggle);
  await wait(toggle + '[aria-expanded="true"]');
  assert.deepEqual(await visibleRows(), ["11", "12", "13", "15"]);
  await checkGuide(page, 11, [12, 15]);
  await checkGuide(page, 12, [13]);
});

test("toggle buttons announce the next action, thread or comment, and author", async t => {
  const { page } = await setup(t);
  for (const [id, subject] of [["12", "thread by alex"], ["13", "comment by sam"]]) {
    const toggle = await page.$(`tr[id="${id}"] .hnt-toggle`);
    const checkName = async action => {
      const node = await page.accessibility.snapshot({ root: toggle });
      assert.equal(node.role, "button");
      assert.equal(node.name, action + " " + subject);
    };

    await checkName("Collapse");
    await toggle.click();
    await checkName("Expand");
    await toggle.click();
    await checkName("Collapse");
  }
});

test("collapsing a focused reply moves focus to the parent toggle and keeps it on reopen", async t => {
  const { page, wait } = await setup(t);
  const toggle = 'tr[id="12"] .hnt-toggle';
  const child = 'tr[id="13"] .age a';
  const focused = selector => page.$eval(selector, node => node === document.activeElement);

  await page.focus(child);
  assert.ok(await focused(child));
  // Activate without a mouse press, which would focus the button before the handler runs.
  await page.$eval(toggle, button => button.click());
  await page.waitForSelector(child, { hidden: true });
  assert.ok(await focused(toggle));

  await page.keyboard.press("Enter");
  await wait(child);
  assert.ok(await focused(toggle));
});

test("the accessibility tree tracks expanded state and hides collapsed replies", async t => {
  const { page } = await setup(t);
  const toggle = await page.$('tr[id="12"] .hnt-toggle');
  const replyLink = await page.$('tr[id="13"] .age a');

  async function checkState(expanded) {
    const button = await page.accessibility.snapshot({ root: toggle });
    assert.equal(button.expanded, expanded);
    const link = await page.accessibility.snapshot({ root: replyLink });
    if (expanded) assert.equal(link.role, "link");
    else assert.equal(link, null);
  }

  await checkState(true);
  await toggle.click();
  await checkState(false);
  await toggle.click();
  await checkState(true);
});

test("reopening a parent keeps its nested branch collapsed", async t => {
  const { page } = await setup(t);
  const parent = 'tr[id="11"] .hnt-toggle';
  const child = 'tr[id="12"] .hnt-toggle';
  const grandchild = 'tr[id="13"]';

  await page.click(child);
  assert.ok(await page.$eval(grandchild, row => row.hidden));
  await page.click(parent);
  assert.ok(await page.$eval(child, button => !button.getClientRects().length));

  await page.click(parent);
  assert.ok(await page.$eval(child, button => button.getClientRects().length > 0));
  assert.equal(await page.$eval(child, button => button.getAttribute("aria-expanded")), "false");
  assert.ok(await page.$eval(grandchild, row => row.hidden));

  await page.click(child);
  assert.ok(await page.$eval(grandchild, row => row.getClientRects().length > 0));
});

test("collapsing a branch leaves its next sibling visible", async t => {
  const { page } = await setup(t, { withSibling: true });
  const visibleComments = () => page.$$eval(".comtr", rows =>
    rows.filter(row => row.querySelector(".comment").getClientRects().length).map(row => row.id));

  assert.deepEqual(await visibleComments(), ["11", "12", "13", "15"]);
  await page.click('tr[id="12"] .hnt-toggle');
  assert.deepEqual(await visibleComments(), ["11", "15"]);
});

test("reply counts include descendants inside collapsed branches", async t => {
  const { page } = await setup(t, { withSibling: true });
  const visibleCounts = () => page.$$eval(".hnt-count", badges =>
    badges.filter(badge => badge.getClientRects().length)
      .map(badge => [badge.closest(".comtr").id, badge.textContent]));

  assert.deepEqual(await visibleCounts(), []);
  await page.click('tr[id="12"] .hnt-toggle');
  assert.deepEqual(await visibleCounts(), [["12", "1 reply"]]);

  // The root has two direct replies (12 and 15) and one hidden grandchild (13).
  await page.click('tr[id="11"] .hnt-toggle');
  assert.deepEqual(await visibleCounts(), [["11", "3 replies"]]);
  await page.click('tr[id="11"] .hnt-toggle');
  assert.deepEqual(await visibleCounts(), [["12", "1 reply"]]);
});

async function checkGuide(page, parent, children) {
  const { guide, arms, targets } = await page.evaluate(async (parent, children) => {
    // Allow ResizeObserver to update guides after initial layout, toggles or resizing.
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    const row = id => document.getElementById(id);
    const guide = row(parent).querySelector(".hnt-guide");
    return {
      guide: guide.getBoundingClientRect().toJSON(),
      arms: Array.from(guide.children, arm => arm.getBoundingClientRect().toJSON()),
      targets: children.map(id => row(id).querySelector(".hnt-toggle").getBoundingClientRect().toJSON()),
    };
  }, parent, children);

  assert.equal(arms.length, targets.length);
  for (const [i, target] of targets.entries()) {
    const label = `Guide from ${parent} to ${children[i]}`;
    assert.ok(Math.abs(arms[i].bottom - (target.top + target.height / 2)) <= 1, label + " vertical alignment");
    assert.ok(Math.abs(arms[i].right - target.left) <= 1, label + " horizontal alignment");
  }
  assert.ok(Math.abs(guide.bottom - arms.at(-1).bottom) <= 1, "Guide ends at the last reply");
  return guide.height;
}

test("thread guides stay aligned when a nested branch folds and reopens", async t => {
  const { page } = await setup(t, { withSibling: true });
  const branch = 'tr[id="12"] .hnt-toggle';

  const expanded = await checkGuide(page, 11, [12, 15]);
  await checkGuide(page, 12, [13]);
  await page.click(branch);
  assert.ok(await checkGuide(page, 11, [12, 15]) < expanded);
  assert.ok(await page.$eval(branch + " .hnt-guide", guide => !guide.getClientRects().length));

  await page.click(branch);
  assert.equal(await checkGuide(page, 11, [12, 15]), expanded);
  await checkGuide(page, 12, [13]);
});

test("thread guides follow wrapped comments as the viewport shrinks and grows", async t => {
  const { page } = await setup(t, { withSibling: true });
  // Make the first branch wrap on narrow screens and push its sibling down.
  await page.$eval('tr[id="12"] .commtext', comment => {
    comment.textContent = "A longer reply that wraps across several lines on a phone. ".repeat(3);
  });

  async function resize(width) {
    await page.setViewport({ width, height: 700 });
    await checkGuide(page, 12, [13]);
    return checkGuide(page, 11, [12, 15]);
  }

  const desktop = await resize(1000);
  await resize(720);
  const phone = await resize(375);
  assert.ok(phone > desktop, "The guide grows as the first branch wraps");
  assert.equal(await resize(1000), desktop);
});

test("a 12-level reply chain stays navigable on a phone", async t => {
  const { page } = await setup(t, { depth: 12 });
  await page.setViewport({ width: 375, height: 700 });

  // The extra thread starts at 100, with each reply nested one level deeper.
  for (let id = 100; id < 112; id++) {
    await checkGuide(page, id, [id + 1]);
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "The deepest reply fits without horizontal scrolling");

  const branch = 'tr[id="110"] .hnt-toggle';
  const leaf = 'tr[id="112"] .comment';
  await page.click(branch);
  assert.equal(await page.$eval('tr[id="110"] .hnt-count', badge => badge.innerText), "2 replies");
  assert.ok(await page.$eval(leaf, comment => !comment.getClientRects().length));

  await page.click(branch);
  await checkGuide(page, 111, [112]);
  assert.ok(await page.$eval(leaf, comment => comment.getClientRects().length > 0));
});

test("clicking a vertical guide collapses only its own branch", async t => {
  const { page } = await setup(t, { withSibling: true });

  // Click the middle of the line below the toggle, beside the parent's guide.
  await page.click('tr[id="12"] .hnt-guide');

  const collapsed = await page.$$eval('.hnt-toggle[aria-expanded="false"]',
    buttons => buttons.map(button => button.closest(".comtr").id));
  assert.deepEqual(collapsed, ["12"]);
  const visible = await page.$$eval(".comtr", rows =>
    rows.filter(row => row.getClientRects().length).map(row => row.id));
  assert.deepEqual(visible, ["11", "12", "15"]);
});

test("hovering a guide highlights only its branch and author until the pointer leaves", async t => {
  const { page } = await setup(t, { withSibling: true });
  const styles = () => page.$$eval(".comtr", rows => Object.fromEntries(rows.map(row => {
    const guide = row.querySelector(".hnt-guide");
    const author = getComputedStyle(row.querySelector('.comhead > a[href^="user"]'));
    return [row.id, {
      line: guide && getComputedStyle(guide, "::before").borderLeftColor,
      author: author.color,
      decoration: author.textDecorationLine,
    }];
  })));

  const before = await styles();
  await page.hover('tr[id="12"] .hnt-guide');
  const hovered = await styles();
  assert.notEqual(hovered[12].line, before[12].line);
  assert.notEqual(hovered[12].author, before[12].author);
  assert.equal(hovered[12].decoration, "underline");
  for (const id of [11, 13, 15]) assert.deepEqual(hovered[id], before[id]);

  await page.mouse.move(0, 0);
  assert.deepEqual(await styles(), before);
});

test("thread navigation hides only redundant links and their separators", async t => {
  const { page } = await setup(t);
  const nav = 'tr[id="12"] .navs';
  const hidden = await page.$$eval(nav + " a[hidden]", links => links.map(a => a.textContent));
  assert.deepEqual(hidden, ["root", "parent", "prev", "next"]);
  assert.equal(await page.$eval(nav, node => node.innerText.trim()), "| flag");
  assert.equal(await page.$eval(nav + ' a[href^="flag"]', link => link.href), origin + "/flag?id=12");
  assert.equal(await page.$eval('tr[id="13"] .navs', node => node.innerText.trim()), "");
});

test("OP and You follow the story submitter and signed-in account independently", async t => {
  const { page, state, wait } = await setup(t);
  const badges = () => page.$$eval(".hnt-op, .hnt-you", nodes =>
    nodes.map(node => [node.closest(".comtr").id, node.textContent]));
  assert.deepEqual(await badges(), [["13", "OP"], ["13", "You"]]);
  assert.equal(await page.$eval('tr[id="13"] .age + .score', score => score.innerText), "1 point");

  state.submitter = "alex";
  await page.reload();
  await wait(reply);
  assert.deepEqual(await badges(), [["11", "OP"], ["12", "OP"], ["13", "You"]]);

  state.signedIn = false;
  await page.reload();
  await wait(reply);
  assert.deepEqual(await badges(), [["11", "OP"], ["12", "OP"]]);
});

test("an upvote still works when HN offers neither reply nor downvote", async t => {
  const { page, state, wait } = await setup(t);
  state.limited = true;
  await page.reload();
  const actions = 'tr[id="11"] .hnt-actions';
  await wait(actions + " .hnt-up");
  assert.equal(await page.$(actions + " .hnt-down"), null);
  assert.equal(await page.$(actions + ' a[href^="reply"]'), null);
  await page.click(actions + " .hnt-up");
  await wait(actions + ' .hnt-up[aria-pressed="true"]');
  await page.click(actions + " .hnt-up");
  assert.deepEqual(await page.evaluate(() => window.votes), ["up", "un"]);
});

test("a deleted parent keeps its replies reachable without gaining comment actions", async t => {
  const { page, state, wait } = await setup(t);
  state.parentStatus = "deleted";
  await page.reload();

  const parent = 'tr[id="12"]';
  const child = 'tr[id="13"] .hnt-actions a[href^="reply"]';
  await wait(child);
  assert.equal(await page.$eval(parent + " .comment", node => node.innerText), "[deleted]");
  assert.equal(await page.$(parent + " .hnt-actions"), null);

  await page.click(parent + " .hnt-toggle");
  await page.waitForSelector(child, { hidden: true });
  await page.click(parent + " .hnt-toggle");
  await wait(child);
  await page.click(child);
  await wait(box);
  assert.equal(await page.$eval(box, field => field.closest(".comtr").id), "13");
});

test("a visible dead comment retains its label and text without gaining actions", async t => {
  const { page, state, wait } = await setup(t);
  state.parentStatus = "dead";
  await page.reload();

  const parent = 'tr[id="12"]';
  const toggle = parent + " .hnt-toggle";
  const text = parent + " .commtext";
  await wait(toggle);
  await page.click(toggle);
  await page.waitForSelector(text, { hidden: true });
  await page.click(toggle);
  await wait(text);

  assert.match(await page.$eval(parent + " .comhead", head => head.innerText), /\[dead\]/);
  assert.equal(await page.$eval(text, node => node.innerText), "Visible dead comment");
  assert.equal(await page.$(parent + " .hnt-actions"), null);
});

test("a comment permalink keeps You without treating the parent author as OP", async t => {
  const { page, wait } = await setup(t);
  await Promise.all([
    page.waitForNavigation(),
    page.click('tr[id="11"] .age a'),
  ]);
  assert.equal(page.url(), origin + "/item?id=11");
  await wait('tr[id="13"] .hnt-you');
  assert.equal(await page.$(".hnt-op"), null);
});
