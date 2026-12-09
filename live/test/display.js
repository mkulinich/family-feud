import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: "chrome", args: ["--enable-gpu"] });
try {
  const page = await browser.newPage({
    viewport: { width: 3840, height: 2160 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(16000);
  await page.goto(base + "listen/display.html");
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".show-plate")].filter(
        (i) => i.naturalWidth === 3840 && i.naturalHeight === 2160,
      ).length === 2,
  );
  await page.click("#run");
  for (let n = 1; n <= 3; n++) {
    await page.locator('#strikes[data-count="' + n + '"]').waitFor();
    assert.equal(await page.locator("#strikes .x:visible").count(), n);
    assert.equal(
      await page
        .locator(".show-plate")
        .first()
        .evaluate((el) => getComputedStyle(el).opacity),
      "1",
    );
  }
  await page.locator("#victory").waitFor();
  assert.equal(await page.innerText(".champ"), "WOODMARK");
  assert.equal(await page.innerText(".prize"), "374 TOTAL");
  await page.waitForFunction(() =>
    document.querySelector("#result").textContent.includes("browser fps"),
  );
  console.log(await page.innerText("#result"));
  assert(await page.isHidden("#takeover"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.click("#run");
  await page.locator("#strikes").waitFor();
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  await page.click("#stop");
  assert(await page.isHidden("#takeover"));
  assert(await page.isHidden("#display-meter"));
  // Sample the actual label tracks. The first frame must conceal the
  // winner, the hold must be readable and the exit must fade smoothly.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const samples = await page.evaluate(async () => {
    const { impact } = await import("../impact.js");
    document.body.dataset.motion = "full";
    impact(
      { phase: "final", winner: 0, names: ["Woodmark"], scores: [374] },
      "final",
      null,
    );
    const labels = document.querySelectorAll(
      "#victory :is(.call,.champ,.prize)",
    );
    const frames = [0, 1200, 4695].map((time) => {
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = time;
      }
      return Array.from(labels, (el) => Number(getComputedStyle(el).opacity));
    });
    impact({}, "", null);
    return frames;
  });
  assert.deepEqual(samples[0], [0, 0, 0]);
  assert.deepEqual(samples[1], [1, 1, 1]);
  assert(samples[2].every((x) => Math.abs(x - 0.5) < 0.02));
  // Undo can arrive while the side display is waiting for its first draw.
  await page.evaluate(async () => {
    const { impact } = await import("../impact.js");
    impact(
      { phase: "final", winner: true, name: "Blue", score: 374 },
      "final",
      1,
    );
    impact({ phase: "play", winner: false }, "undo", 1);
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
  assert(await page.isHidden("#takeover"));
  assert.deepEqual(errors, []);
  console.log(
    "4K artwork, three strikes, champions, timing report, replay, reduced motion and early exit passed.",
  );
} finally {
  await browser.close();
}
