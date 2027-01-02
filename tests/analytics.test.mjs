import assert from "node:assert/strict";
import { once } from "node:events";
import { appendFile, cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { launch } from "puppeteer-core";
import { uninstallPage } from "../worker/src/uninstall.mjs";

async function setup(t, { dropPostResponses = false } = {}) {
  const requests = [];
  const server = createServer(async (req, res) => {
    if (req.url.startsWith("/lifecycle/")) {
      res.writeHead(204).end();
      server.emit("lifecycle", req.url);
      return;
    }
    let bytes = 0;
    for await (const chunk of req) bytes += chunk.length;
    requests.push({ method: req.method, path: req.url, bytes });
    if (req.method === "GET" && req.url === "/uninstall") {
      const page = uninstallPage();
      res.writeHead(page.status, Object.fromEntries(page.headers));
      res.end(await page.text());
      return;
    }
    // Simulate losing the response after the counter received the entire POST.
    if (dropPostResponses && req.method === "POST") res.destroy();
    else res.writeHead(204).end();
    if (req.method === "POST") server.emit("POST " + req.url);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;

  // Redirect the real background worker before the browser can install it.
  const extension = await mkdtemp(join(tmpdir(), "hnest-analytics-"));
  t.after(() => rm(extension, { recursive: true, force: true }));
  for (const dir of ["src", "icons"]) {
    await cp(dir, join(extension, dir), { recursive: true });
  }
  const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
  const worker = join(extension, manifest.background.service_worker);
  const source = await readFile(worker, "utf8");
  const production = new URL(manifest.host_permissions[0]).origin;
  const local = source.replace(production, origin);
  assert.notEqual(local, source);
  assert.ok(!local.includes(production));
  await writeFile(worker, local);
  manifest.host_permissions = ["http://127.0.0.1/*"];
  await writeFile(join(extension, "manifest.json"), JSON.stringify(manifest));

  const browser = await launch({
    executablePath: process.env.BROWSER || "/usr/bin/google-chrome",
    headless: true,
    pipe: true,
    enableExtensions: true,
    args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--no-proxy-server"],
  });
  t.after(() => browser.close());

  return { browser, extension, manifest, worker, origin, requests, server };
}

test("a fresh install sends exactly one empty POST to /install", async (t) => {
  const { browser, extension, requests, server } = await setup(t);
  await Promise.all([
    once(server, "request", { signal: AbortSignal.timeout(10000) }),
    browser.installExtension(extension),
  ]);
  // Allow duplicate requests from the same installation event to arrive.
  await delay(500);
  assert.deepEqual(requests, [{ method: "POST", path: "/install", bytes: 0 }]);
});

test("reloading and updating HNest do not count as new installs", async (t) => {
  const { browser, extension, manifest, worker, origin, requests, server } = await setup(t);

  // Observe each browser event independently of the analytics handler.
  await appendFile(worker, `
    chrome.runtime.onInstalled.addListener(({ reason }) => {
      fetch("${origin}/lifecycle/" + reason + "/" + chrome.runtime.getManifest().version);
    });
  `);

  async function load(version, reason) {
    manifest.version = version;
    await writeFile(join(extension, "manifest.json"), JSON.stringify(manifest));
    const [[event], installed] = await Promise.all([
      once(server, "lifecycle", { signal: AbortSignal.timeout(10000) }),
      browser.installExtension(extension),
    ]);
    assert.equal(event, `/lifecycle/${reason}/${version}`);
    // Give the worker time to finish any POST before the next reload stops it.
    await delay(500);
    assert.deepEqual(requests, [{ method: "POST", path: "/install", bytes: 0 }]);
    return installed.id;
  }

  const id = await load("1.0.0", "install");
  // Chromium reports a same-version reload as an update too.
  assert.equal(await load("1.0.0", "update"), id);
  assert.equal(await load("1.0.1", "update"), id);
});

test("removing HNest opens the thank-you page and sends one empty POST to /uninstall", async (t) => {
  const { browser, extension, origin, requests, server } = await setup(t);
  const [, installed] = await Promise.all([
    once(server, "POST /install", { signal: AbortSignal.timeout(10000) }),
    browser.installExtension(extension),
  ]);

  await Promise.all([
    browser.waitForTarget(
      (target) => target.type() === "page" && target.url() === origin + "/uninstall#removed",
      { timeout: 10000 },
    ),
    once(server, "POST /uninstall", { signal: AbortSignal.timeout(10000) }),
    browser.uninstallExtension(installed.id),
  ]);
  await delay(500);
  assert.deepEqual(requests.filter((req) => req.path === "/uninstall"), [
    { method: "GET", path: "/uninstall", bytes: 0 },
    { method: "POST", path: "/uninstall", bytes: 0 },
  ]);
});

test("refreshing the thank-you page does not count another uninstall", async (t) => {
  const { browser, origin, requests, server } = await setup(t);
  const page = await browser.newPage();
  const url = origin + "/uninstall#removed";
  await Promise.all([
    once(server, "POST /uninstall", { signal: AbortSignal.timeout(10000) }),
    page.goto(url),
  ]);

  await page.reload();
  assert.equal(page.url(), url);
  await delay(500);
  const visits = requests.filter((req) => req.path === "/uninstall");
  assert.deepEqual(visits.map((req) => req.method), ["GET", "POST", "GET"]);
});

test("visiting /uninstall directly does not count an uninstall", async (t) => {
  const { browser, origin, requests } = await setup(t);
  const page = await browser.newPage();
  const response = await page.goto(origin + "/uninstall", { waitUntil: "networkidle0" });

  assert.equal(response.status(), 200);
  const visits = requests.filter((req) => req.path === "/uninstall");
  assert.deepEqual(visits.map((req) => req.method), ["GET"]);
});

test("lost responses do not trigger install or uninstall retries", async (t) => {
  const { browser, extension, requests, server } = await setup(t, { dropPostResponses: true });
  const [, installed] = await Promise.all([
    once(server, "POST /install", { signal: AbortSignal.timeout(10000) }),
    browser.installExtension(extension),
  ]);
  // Keep the worker alive long enough to observe a retry before removing HNest.
  await delay(1500);

  await Promise.all([
    once(server, "POST /uninstall", { signal: AbortSignal.timeout(10000) }),
    browser.uninstallExtension(installed.id),
  ]);
  await delay(1500);

  const posts = requests.filter((req) => req.method === "POST");
  assert.deepEqual(posts.map((req) => req.path), ["/install", "/uninstall"]);
});
