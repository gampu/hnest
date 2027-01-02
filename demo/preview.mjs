// Run from the repo root with node demo/preview.mjs <output-directory>.
import { launch } from "puppeteer-core";
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { captureFolds } from "./folds.mjs";
import { captureDelete } from "./delete.mjs";
import { captureKeyboard } from "./keyboard.mjs";
import { captureEdit } from "./edit.mjs";
import { captureReply, localDiscussion } from "./reply.mjs";
import { captureVotes } from "./votes.mjs";
import { captureIdentity } from "./identity.mjs";

const output = process.argv[2];
await mkdir(output, { recursive: true });
const html = await readFile("demo/discussion.html", "utf8");
const dir = await mkdtemp(join(tmpdir(), "hnest-demo-"));
const browser = await launch({
  executablePath: process.env.BROWSER || "/usr/bin/google-chrome",
  pipe: true, enableExtensions: true,
  args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-background-networking"],
});
try {
  // Keep the discussion offline and exclude the install counter.
  const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
  delete manifest.background;
  delete manifest.host_permissions;
  await writeFile(join(dir, "manifest.json"), JSON.stringify(manifest));
  for (const folder of ["src", "icons"]) await cp(folder, join(dir, folder), { recursive: true });

  for (const view of ["before", "after"]) {
    if (view === "after") await browser.installExtension(dir);
    const page = await browser.newPage();
    await page.setViewport({ width: 960, height: 540, deviceScaleFactor: 2 });
    await page.setRequestInterception(true);
    const postCount = localDiscussion(page, html);
    await page.goto("https://news.ycombinator.com/item?id=99");
    if (view === "after") await page.waitForSelector(".hnt-toggle", {timeout:3000});
    const points = await page.evaluate(() => {
      function center(selector) {
        const {x, y, width, height} = document.querySelector(selector).getBoundingClientRect();
        return [2*x + width, 2*y + height];
      }
      return {
        parent: center('tr[id="101"] .comhead > a'),
        reply: center('tr[id="105"] .comhead > a'),
      };
    });
    if (view === "after") {
      const guide = await page.$('tr[id="101"] .hnt-guide');
      const {x, y, width, height} = await guide.boundingBox();
      points.guide = [2*x + width, 2*y, 2*(y + height)];
      await page.screenshot({path: join(output, "idle.png")});
      await page.mouse.move(x + width / 2, y + height - 6);
      assert.ok(await guide.evaluate(node => node.matches(":hover")));
      assert.ok(Math.abs(points.reply[1] - points.guide[2]) < 3);
      assert.equal(await page.$$eval(".hnt-op + .hnt-you", nodes => nodes.length), 2);
    }
    await writeFile(join(output, view + ".json"), JSON.stringify(points));
    await page.screenshot({ path: join(output, view + ".png") });
    if (view === "after") {
      await captureFolds(page, output);
      await captureIdentity(page, output);
      await captureVotes(page, output);
      await captureReply(page, output, postCount);
      await captureEdit(page, output);
      await captureDelete(page, output);
      await captureKeyboard(page, output);
    }
    await page.close();
  }
} finally {
  await browser.close();
  await rm(dir, {recursive:true, force:true});
}

await writeFile(join(output, "index.html"), `<!doctype html>
<meta charset="utf-8">
<title>HNest · Opening preview</title>
<style>
  body { background:#20201e; color:white; font:16px system-ui; margin:0; }
  main { width:min(96vw, 154vh, 1440px); margin:3vh auto; }
  header { display:flex; align-items:center; gap:8px; margin-bottom:16px; }
  strong { margin-right:auto; }
  button { font:inherit; color:white; border:0; border-radius:8px; padding:8px 16px; background:#393936; cursor:pointer; }
  [aria-pressed=true] { background:#ff7519; color:#161611; }
  img { width:100%; display:block; }
</style>
<main>
  <header><strong>HNest · Opening preview</strong>
    <button aria-pressed="true" data-view="before">Original</button>
    <button aria-pressed="false" data-view="after">With HNest</button>
  </header>
  <img src="before.png" alt="Sample Hacker News discussion">
</main>
<script>
  const buttons = document.querySelectorAll("button");
  function show(button) {
    document.querySelector("img").src = button.dataset.view + ".png";
    for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
  }
  for (const b of buttons) b.onclick = () => show(b);
  document.onkeydown = e => {
    if (e.key === "ArrowLeft") show(buttons[0]);
    if (e.key === "ArrowRight") show(buttons[1]);
  };
</script>`);
