import { chromium, webkit } from "playwright";
import { PNG } from "pngjs";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/",
  shots = process.env.SHOTS;
const b = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: "chrome", args: ["--enable-gpu"] });
try {
  const h = await b.newPage(),
    t = await b.newPage({ viewport: { width: 3840, height: 2160 } });
  h.setDefaultTimeout(9000);
  t.setDefaultTimeout(9000);
  await h.goto(base + "host/");
  await h.click("#create");
  await h
    .locator("#big")
    .filter({ hasText: /^[A-Z2-9]{8}$/ })
    .waitFor();
  await t.goto(base + "?room=" + (await h.innerText("#big")));
  await t.locator("#join button").first().click();
  await t.locator("#title").waitFor();
  await h.click("#close");
  const act = (a) =>
    h
      .locator("[data-act=" + a + "]")
      .first()
      .click();
  await act("start");
  await act("question");
  await act("arm");
  await act("hit");
  await act("pick");
  const cell = t.locator("#board .socket").first();
  // Hold the real animation at the pivot to catch a missing or reversed edge.
  await t.evaluate(() => {
    new MutationObserver(() => {
      for (const a of document.getAnimations())
        if (a.effect.target.closest(".rotor") && a.playState !== "paused")
          a.pause();
    }).observe(document.querySelector("#board"), {
      subtree: true,
      childList: true,
    });
  });
  await act("reveal");
  await t.locator("#board .socket.rotor").waitFor({ state: "attached" });
  const times = [0, 150, 245, 295, 355, 455, 600, 705];
  if (process.env.FRAMES)
    for (let i = 0; i <= 42; i++) times.push(Math.round((i * 1000) / 60));
  for (const time of [...new Set(times)].sort((a, b) => a - b)) {
    await t.evaluate((time) => {
      for (const a of document.getAnimations())
        if (a.effect.target.closest(".rotor")) a.currentTime = time;
    }, time);
    const pic = PNG.sync.read(
      await cell.screenshot(
        shots ? { path: shots + "/turn-" + time + ".png" } : {},
      ),
    );
    let gold = 0,
      blue = 0;
    for (let i = 0; i < pic.data.length; i += 4) {
      const r = pic.data[i],
        g = pic.data[i + 1],
        b = pic.data[i + 2];
      if (r > 130 && r > b * 1.4 && g > b) gold++;
      if (b > 95 && b > r * 1.5) blue++;
    }
    if (time === 0) assert(blue > pic.width * pic.height * 0.6);
    if (time === 295)
      assert(gold > pic.width * 3, "Brass edge must stay visible at the pivot");
    if (time === 705) assert(gold > pic.width * pic.height * 0.45);
  }
  await t.setViewportSize({ width: 1920, height: 1080 });
  await h.click("#undo");
  await t
    .locator("#board .socket:not(.rotor):first-child .slot__num")
    .waitFor();
  assert.equal(await t.locator("#board .rotor").count(), 0);
  await t.emulateMedia({ reducedMotion: "reduce" });
  await t.locator("body[data-motion=off]").waitFor({ state: "attached" });
  await act("pick");
  await act("reveal");
  await cell.locator(".revealed").waitFor();
  assert.equal(await t.locator("#board .rotor").count(), 0);
  console.log(
    "4K front, brass edge and answer face, interrupted undo, resize and reduced motion passed.",
  );
} finally {
  await b.close();
}
