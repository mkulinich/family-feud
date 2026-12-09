import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const browser = await chromium.launch(
  process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {},
);
try {
  const [h, t, waiting] = await Promise.all(
    [0, 1, 2].map(() =>
      browser.newPage({ viewport: { width: 1280, height: 720 } }),
    ),
  );
  const errors = [];
  for (const page of [h, t, waiting])
    page.on("pageerror", (e) => errors.push(e.message));
  async function expect(page, selector, title) {
    await page.waitForFunction(
      ([s, t]) => document.querySelector(s)?.textContent === t,
      [selector, title],
      { timeout: 10000 },
    );
    assert(await page.locator(selector).isVisible());
  }
  const save = async (value) => {
    await h.fill("#board-title", value);
    await h.click("#title-form button.gold");
  };
  const original = "THE BIG BOARD";
  await h.goto(base + "host/");
  await h.click("#create");
  await h
    .locator("#big")
    .filter({ hasText: /[A-Z2-9]{8}/ })
    .waitFor();
  const id = await h.innerText("#big");
  await h.click("#close");
  await h.click("[data-tab=sound]");
  await t.goto(base);
  await expect(t, "#join-title", original);
  await t.fill("#code", id);
  await save("Woodmark Church");
  await expect(t, "#join-title", "WOODMARK CHURCH");
  await waiting.goto(base + "?room=" + id);
  await expect(waiting, "#join-title", "WOODMARK CHURCH");
  assert.match(await h.innerText("#count"), /^0 TV/);
  if (process.env.PREVIEW)
    await t.screenshot({ path: process.env.PREVIEW + "/join.png" });
  await t.locator("#join button").first().click();
  await t.locator("#audio-gate").waitFor({ state: "hidden" });
  await expect(t, "#question-text", "WOODMARK CHURCH");
  if (process.env.PREVIEW)
    await t.screenshot({ path: process.env.PREVIEW + "/welcome.png" });
  await save("New Year 2027");
  await expect(t, "#question-text", "NEW YEAR 2027");
  await expect(waiting, "#join-title", "NEW YEAR 2027");
  await h.click("[data-tab=show]");
  await h.click("[data-act=start]");
  await h.click("[data-tab=sound]");
  await save("A & B <SHOW>");
  await expect(waiting, "#join-title", "A & B <SHOW>");
  await expect(t, "#question-text", "Face-off");
  await h.click("#undo");
  await expect(t, "#question-text", "A & B <SHOW>");
  await waiting.reload();
  await expect(waiting, "#join-title", "A & B <SHOW>");
  await waiting.fill("#code", "");
  await expect(waiting, "#join-title", original);
  await h.click("#default-title");
  await expect(t, "#question-text", original);
  assert.deepEqual(errors, []);
  console.log(
    "TV join, direct link, live opening title, game undo, reload and default reset passed.",
  );
} finally {
  await browser.close();
}
