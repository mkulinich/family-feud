import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: "chrome", args: ["--enable-gpu"] });
const h = process.env.UHD ? 2160 : 1080;
try {
  const p = await browser.newPage({
    userAgent: "Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0) AppleWebKit/537.36",
    viewport: { width: (h * 16) / 9, height: h },
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + "listen/display.html");
  await p.evaluate(async () => {
    window.fx = await import("../impact.js");
    await fx.ready;
    window.results = [];
    document.addEventListener("feud-playback", (e) => results.push(e.detail));
  });
  const ready = () =>
    p.waitForFunction(
      () =>
        document.querySelectorAll("video").length === 6 &&
        [...document.querySelectorAll("video")].every((v) => v.readyState >= 2),
      null,
      { timeout: 35000 },
    );
  await ready();
  await p.selectOption("#effects", h === 2160 ? "uhd" : "hd");
  await ready();
  assert(
    await p.evaluate(() =>
      Array.from(document.querySelectorAll("video")).every((v) =>
        v.src.startsWith("blob:"),
      ),
    ),
  );
  // Once ready, even the first championship must survive loss of network.
  await p.context().setOffline(true);
  const cue = (n) =>
    p.evaluate(
      (n) =>
        fx.impact(
          {
            phase: "play",
            strikes: n,
            winner: 0,
            names: ["Woodmark"],
            scores: [347],
            pot: 91,
          },
          typeof n === "number" ? "strike" : n,
          null,
        ),
      n,
    );
  const root = p.locator("#takeover");
  const check = async (key) => {
    await p.waitForFunction(
      (k) =>
        document.querySelector("#takeover").dataset.video === k &&
        document.querySelector("video:not([hidden])")?.currentTime > 0.32,
      key,
      { timeout: 2500 },
    );
    assert.equal(
      await p.locator("video:not([hidden])").evaluate((v) => v.videoHeight),
      h,
    );
    assert.equal(await p.locator(".x:visible,.foil:visible").count(), 0);
    if (process.env.SHOTS)
      await p.screenshot({
        path: process.env.SHOTS + "/" + key + "-" + h + ".jpg",
      });
  };
  for (let n = 1; n <= 3; n++) {
    await cue(n);
    await check("strike" + n);
    assert.match(await p.innerText("#strikes .call"), /Strike/i);
  }
  await cue("failed");
  await check("failed");
  await check("win");
  assert.match(await root.innerText(), /WOODMARK[\s\S]*91 POINTS/i);
  await cue("final");
  await check("final");
  assert.match(await root.innerText(), /347 TOTAL/);
  await cue("undo");
  assert(await root.isHidden());
  assert(
    await p.evaluate(() =>
      [...document.querySelectorAll("video")].every(
        (v) => v.paused && v.hidden,
      ),
    ),
  );
  await cue(3);
  await check("strike3");
  await p.evaluate(() =>
    document
      .querySelector("video:not([hidden])")
      .dispatchEvent(new Event("error")),
  );
  assert.equal(await p.locator(".x:visible").count(), 3);
  // A delayed denial from a previous cue must not interrupt a new one.
  await p.evaluate(() => {
    window.originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = () =>
      new Promise((_, reject) => (window.rejectOld = reject));
  });
  await cue(1);
  await p.evaluate(() => {
    HTMLMediaElement.prototype.play = originalPlay;
  });
  await cue(2);
  await p.evaluate(() => rejectOld(new Error("late denial")));
  await check("strike2");
  // A decoder that accepts play but never advances must hand off mid-cue.
  await p.evaluate(() => {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
  });
  await cue(3);
  await p.waitForSelector(".x:visible", { timeout: 1200 });
  assert.equal(await p.locator(".x:visible").count(), 3);
  await p.evaluate(() => {
    HTMLMediaElement.prototype.play = () => Promise.reject(new Error("denied"));
  });
  await cue("win");
  await p.waitForSelector(".foil:visible");
  assert.match(await root.innerText(), /WOODMARK/i);
  await p.evaluate(() => (document.body.dataset.motion = "off"));
  await cue(2);
  assert.equal(await p.locator(".x:visible").count(), 2);
  assert.equal(await p.locator("video:visible").count(), 0);
  console.log(await p.evaluate(() => results));
  await p.selectOption("#effects", "layers");
  await p.context().setOffline(false);
  await p.reload();
  assert.equal(await p.locator("#effects").inputValue(), "layers");
  assert.equal(await p.locator("video").count(), 0);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
