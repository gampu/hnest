import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function captureIdentity(page, output) {
  const url = page.url();
  const header = await page.$('tr[id="102"] .comhead');
  const data = await header.evaluate(head => {
    const rect = selector => {
      const {x, y, width, height} = head.querySelector(selector).getBoundingClientRect();
      return [x, y, width, height].map(n => n * devicePixelRatio);
    };
    return {
      op: rect(".hnt-op"),
      you: rect(".hnt-you"),
      age: rect(".age a"),
      title: head.querySelector(".age a").title,
    };
  });
  assert.ok(data.title.startsWith("Comment permalink\n"));
  await page.hover('tr[id="102"] .age a');
  await page.screenshot({path: join(output, "timestamp.png")});
  assert.equal(page.url(), url);
  await writeFile(join(output, "identity.json"), JSON.stringify(data));
}
