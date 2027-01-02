import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Miniflare } from "miniflare";

async function setup(t) {
  const worker = new Miniflare({
    cf: false,
    workers: [{
      config: {
        name: "hnest-analytics",
        compatibilityDate: "2026-12-31",
        manifest: {
          mainModule: "index.mjs",
          modules: {
            "index.mjs": { type: "esm", contents: await readFile("src/index.mjs", "utf8") },
            "uninstall.mjs": { type: "esm", contents: await readFile("src/uninstall.mjs", "utf8") },
          },
        },
        env: { DB: { type: "d1", id: "test" } },
      },
    }],
  });
  t.after(() => worker.dispose());

  const db = await worker.getD1Database("DB");
  await db.prepare(`
    CREATE TABLE daily_stats (
      date TEXT PRIMARY KEY NOT NULL,
      installs INTEGER NOT NULL DEFAULT 0 CHECK (installs >= 0),
      uninstalls INTEGER NOT NULL DEFAULT 0 CHECK (uninstalls >= 0)
    )
  `).run();

  async function post(path) {
    const response = await worker.dispatchFetch("https://hnest.test" + path, { method: "POST" });
    assert.equal(response.status, 204, path);
  }

  return { db, post, worker };
}

test("each POST increments only its own counter", async (t) => {
  const { db, post } = await setup(t);
  // The two requests can land on different UTC dates.
  const totals = db.prepare(`
    SELECT SUM(installs) AS installs, SUM(uninstalls) AS uninstalls
    FROM daily_stats
  `);
  for (const [path, expected] of [
    ["/install", { installs: 1, uninstalls: 0 }],
    ["/uninstall", { installs: 1, uninstalls: 1 }],
  ]) {
    await post(path);
    assert.deepEqual(await totals.first(), expected, path);
  }
});

test("concurrent requests on the same UTC day accumulate in one row", async (t) => {
  const { db, post } = await setup(t);
  const today = db.prepare("SELECT date('now') AS day");
  const paths = ["/install", "/uninstall", "/install", "/install", "/uninstall"];

  // Repeat the batch only if it happened to span UTC midnight.
  const date = await today.first("day");
  await Promise.all(paths.map(post));
  const endDate = await today.first("day");
  if (date !== endDate) {
    await db.prepare("DELETE FROM daily_stats").run();
    await Promise.all(paths.map(post));
  }

  const { results } = await db.prepare("SELECT date, installs, uninstalls FROM daily_stats").all();
  assert.deepEqual(results, [{ date: endDate, installs: 3, uninstalls: 2 }]);
});

test("a new UTC day starts a separate row and preserves earlier counts", async (t) => {
  const { db, post } = await setup(t);
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  now.setUTCDate(now.getUTCDate() - 1);
  const yesterday = now.toISOString().slice(0, 10);
  await db.prepare("INSERT INTO daily_stats (date, installs, uninstalls) VALUES (?, 7, 3)")
    .bind(yesterday).run();

  await post("/install");
  const endDate = new Date().toISOString().slice(0, 10);

  const { results } = await db.prepare(
    "SELECT date, installs, uninstalls FROM daily_stats ORDER BY date"
  ).all();
  assert.equal(results.length, 2);
  assert.deepEqual(results[0], { date: yesterday, installs: 7, uninstalls: 3 });
  // The request may have crossed UTC midnight.
  assert.ok([today, endDate].includes(results[1].date));
  assert.equal(results[1].installs, 1);
  assert.equal(results[1].uninstalls, 0);
});

test("unknown routes and unsupported methods leave counters unchanged", async (t) => {
  const { db, post, worker } = await setup(t);
  await post("/install");
  const stats = db.prepare("SELECT date, installs, uninstalls FROM daily_stats ORDER BY date");
  const { results: before } = await stats.all();

  for (const [method, path, status, allow] of [
    ["POST", "/unknown", 404, null],
    ["GET", "/install", 405, "POST"],
    ["DELETE", "/uninstall", 405, "GET, POST"],
  ]) {
    const label = method + " " + path;
    const response = await worker.dispatchFetch("https://hnest.test" + path, { method });
    assert.equal(response.status, status, label);
    assert.equal(response.headers.get("Allow"), allow, label);
    assert.deepEqual((await stats.all()).results, before, label);
  }
});

test("failed database writes return 503 and preserve existing counts", async (t) => {
  const { db, post, worker } = await setup(t);
  await post("/install");
  const stats = db.prepare("SELECT date, installs, uninstalls FROM daily_stats ORDER BY date");
  const { results: before } = await stats.all();

  // Reject the Worker's upsert while keeping the test database readable.
  await db.prepare(`
    CREATE TRIGGER reject_event BEFORE INSERT ON daily_stats
    BEGIN
      SELECT RAISE(ABORT, 'simulated write failure');
    END
  `).run();

  for (const path of ["/install", "/uninstall"]) {
    const response = await worker.dispatchFetch("https://hnest.test" + path, { method: "POST" });
    assert.equal(response.status, 503, path);
    assert.deepEqual((await stats.all()).results, before, path);
  }
});
