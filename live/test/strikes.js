import { chromium, webkit } from "playwright";
import { traceAudio } from "./audio-trace.js";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: "chrome" });
try {
  const h = await browser.newPage({ viewport: { width: 1194, height: 834 } }),
    t = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  for (const p of [h, t]) {
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => errors.push(e.message));
  }
  await t.addInitScript(traceAudio);
  await h.goto(base + "host/");
  await h.click("#create");
  const code = h.locator("#big").filter({ hasText: /[A-Z2-9]{8}/ });
  await code.waitFor();
  await t.goto(base + "?room=" + (await code.innerText()));
  const monitors = await Promise.all(
    ["red", "blue"].map(async (side) => {
      const page = await browser.newPage();
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(base + side + "/?room=" + (await code.innerText()));
      return page.locator("#turn");
    }),
  );
  const [red, blue] = monitors.map((m) => m.page());
  await h.click("#close");
  await t.locator("#join button").first().click();
  await t.waitForFunction(
    () =>
      window.decoded.length === 18 &&
      window.audio.some((e) => e.key === "theme"),
  );
  await t.keyboard.press("d");
  await t.locator("#display-meter").waitFor();
  await t.keyboard.press("d");
  assert(await t.isHidden("#display-meter"));
  const act = (k, v) =>
    h
      .locator(
        '[data-act="' +
          k +
          '"]' +
          (v === undefined ? "" : '[data-v="' + v + '"]'),
      )
      .first()
      .click();
  const phase = (p) =>
    t.locator('body[data-look="' + p + '"]').waitFor({ state: "attached" });
  const shot = async (n) => {
    if (process.env.SHOTS)
      await t.screenshot({ path: process.env.SHOTS + "/" + n + ".png" });
  };
  await act("start");
  await act("question");
  await act("arm");
  await act("hit", 0);
  await act("pick", 1);
  assert(await h.isDisabled('[data-act="miss"]'));
  assert(await h.isDisabled('[data-act="firstStrike"]'));
  await h.getByRole("button", { name: "Clear selection" }).click();
  await act("miss");
  await phase("face");
  await t.locator("#strikes").waitFor();
  assert.equal(await t.locator("#strikes .x:visible").count(), 1);
  await h.getByText("Blue answers next", { exact: true }).waitFor();
  await t.keyboard.press("d");
  await act("firstStrike");
  for (let i = 1; i <= 3; i++) {
    if (i === 2) {
      await act("pick", 0);
      assert(await h.isDisabled('[data-act="miss"]'));
      await act("reveal");
      await t
        .locator("#board .slot.revealed")
        .filter({ hasText: "Refrigerator" })
        .waitFor();
      assert(await t.isHidden("#strikes"));
      assert.equal(await t.innerText("#pot"), "38");
      assert.equal(await h.locator(".strike-meter .lit").count(), 1);
    }
    if (i > 1) await act("miss");
    await phase(i === 3 ? "steal" : "play");
    await t
      .locator('#tally-right[aria-label="' + i + ' of 3 strikes"]')
      .waitFor({ state: "attached" });
    await t.waitForTimeout(320);
    assert.equal(await t.locator("#strikes .x:visible").count(), i);
    assert.equal(await t.locator("#tally-right svg:not(.unused)").count(), i);
    assert.equal(await h.locator(".strike-meter .lit").count(), i);
    assert.equal(await blue.locator("#strikes .x:visible").count(), i);
    assert(await red.isHidden("#strikes"));
    await shot("strike" + i);
    await t.locator("#strikes").waitFor({ state: "hidden" });
    assert(await t.isVisible("#tally-right"));
    await monitors[1]
      .filter({
        hasText: i === 3 ? "Struck out ×××" : "In play " + "×".repeat(i),
      })
      .waitFor();
    if (i === 3)
      await monitors[0].filter({ hasText: "Chance to steal" }).waitFor();
  }
  await h.getByText("Red can steal", { exact: true }).waitFor();
  await t.locator("#toast").filter({ hasText: "Red can steal" }).waitFor();
  assert(
    await t
      .locator("#toast")
      .evaluate((el) =>
        el.getAnimations().some((a) => a.animationName === "banner"),
      ),
    "The steal banner must have a working entrance",
  );
  await t
    .locator("#display-meter")
    .filter({ hasText: /Strike\s+[0-9.]+ ms/ })
    .waitFor();
  await t.keyboard.press("d");
  await shot("steal");
  await act("miss");
  await phase("won");
  assert.equal(await t.innerText("#num-right"), "38");
  await t
    .locator("#strikes .call")
    .filter({ hasText: "Steal denied" })
    .waitFor();
  await t.locator("#victory").waitFor();
  await blue.locator("#victory").waitFor();
  assert(await red.isHidden("#victory"));
  await act("undo");
  await phase("steal");
  // An interrupted win must release the artwork on all displays before
  // a different team wins. In particular, a delayed fade must never
  // conceal the next celebration.
  for (const page of [t, red, blue]) {
    await page.locator("#takeover").waitFor({ state: "hidden" });
    assert(
      await page
        .locator(".show-plate")
        .evaluateAll(
          (plates) =>
            plates.length === 2 &&
            plates.every(
              (el) =>
                getComputedStyle(el).opacity === "0" &&
                !el.getAnimations().length,
            ),
        ),
    );
  }
  await act("pick", 1);
  assert(await h.isDisabled('[data-act="miss"]'));
  await act("reveal");
  await phase("won");
  assert.equal(await t.innerText("#num-left"), "60");
  assert.equal(await t.innerText("#num-right"), "0");
  await t.locator("#victory").waitFor();
  await red.locator("#victory").waitFor();
  assert(await blue.isHidden("#victory"));
  assert.equal(await t.innerText("#victory .prize"), "+60 POINTS");
  assert.equal(await red.innerText("#victory .prize"), "60 TOTAL");
  await t.waitForTimeout(450);
  await shot("won");
  // A regular face-off accepts any listed answer. The face-off miss,
  // three counted strikes and failed steal are the only buzzer events.
  await h.selectOption("#next", "0");
  await act("start", 0);
  await t.locator("#takeover").waitFor({ state: "hidden" });
  await act("arm");
  await act("hit", 0);
  await act("pick", 1);
  await h.locator('[data-act="reveal"]').dblclick();
  await t
    .locator("#board .slot.revealed")
    .filter({ hasText: "Stove" })
    .waitFor();
  assert(await t.isHidden("#strikes"));
  // Round two doubles the 22-point answer exactly once.
  assert.equal(await t.innerText("#pot"), "44");
  await act("pick", 0);
  await act("reveal");
  await phase("choice");
  assert(await t.isHidden("#strikes"));
  assert.equal(await t.innerText("#pot"), "120");
  const sounds = await t.evaluate(() => window.audio);
  const events = (key) => sounds.filter((e) => e.key === key);
  assert.deepEqual(
    sounds.filter((e) => e.key.startsWith("strike")).map((e) => e.key),
    ["strike", "strike", "strike2", "strike3", "strike"],
  );
  assert.deepEqual(
    sounds.filter((e) => ["top", "correct"].includes(e.key)).map((e) => e.key),
    ["top", "correct", "correct", "top"],
  );
  assert.ok(events("victory").some((e) => e.delay > 1));
  assert.ok(events("victory").some((e) => e.delay > 0.25 && e.delay < 0.4));
  assert.ok(events("steal").some((e) => e.delay > 1.55 && e.delay < 1.7));
  assert.ok(events("play").some((e) => e.loop));
  for (const key of ["round", "arm", "buzz"]) assert.ok(events(key).length);
  assert.deepEqual(errors, []);
  console.log(
    "Face-off miss, 1/2/3 visible Xs, persistent tally, failed steal, Undo, successful steal, buzzer and delayed fanfares passed.",
  );
} finally {
  await browser.close();
}
