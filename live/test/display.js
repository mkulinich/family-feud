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
  assert.deepEqual(errors, []);
  console.log(
    "4K artwork, three strikes, champions, timing report, replay, reduced motion and early exit passed.",
  );
} finally {
  await browser.close();
}
