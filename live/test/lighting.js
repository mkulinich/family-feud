import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch(
      process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {},
    );
try {
  const pages = await Promise.all(
      [0, 1, 2, 3].map((i) =>
        browser.newPage({
          deviceScaleFactor: i === 1 ? 2 : 1,
          viewport: { width: 960, height: 540 },
        }),
      ),
    ),
    [h, t, r, b] = pages,
    displays = [t, r, b],
    errors = [];
  for (const p of pages) p.on("pageerror", (e) => errors.push(e.message));
  await h.goto(base + "host/");
  await h.click("#create");
  await h
    .locator("#big")
    .filter({ hasText: /[A-Z2-9]{8}/ })
    .waitFor();
  const id = await h.innerText("#big");
  await h.click("#close");
  await Promise.all(
    displays.map(async (p, i) => {
      await p.goto(base + ["", "red/", "blue/"][i] + "?room=" + id);
      if (!i) await p.locator("#join button").first().click();
      await p.locator(i ? "#screen" : "#title").waitFor();
    }),
  );
  async function compare(changed) {
    const shots = () => Promise.all(displays.map((p) => p.screenshot()));
    const a = await shots();
    await t.waitForTimeout(950);
    const b = await shots();
    a.forEach((x, i) => assert.equal(!x.equals(b[i]), changed, "screen " + i));
  }
  // A high-density TV should render at device resolution, including after
  // moving to a larger display. Resizing must keep the same animation timeline.
  const tvSize = async (width, height) =>
    t.waitForFunction(
      ([w, h]) => {
        const canvas = document.querySelector("#lights canvas");
        return canvas?.width === w && canvas.height === h;
      },
      [width, height],
    );
  await tvSize(1920, 1080);
  const beam = await t.evaluateHandle(
    () => document.querySelector(".beam").getAnimations()[0],
  );
  await t.setViewportSize({ width: 1920, height: 1080 });
  await tvSize(3840, 2160);
  await t.setViewportSize({ width: 960, height: 540 });
  await tvSize(1920, 1080);
  assert.ok(
    await beam.evaluate((a) =>
      document.querySelector(".beam").getAnimations().includes(a),
    ),
  );
  // A moving canvas can still be blank. Check that every cone has a
  // luminous core and fades towards the floor after sizing the display.
  for (const p of displays) {
    const beams = await p.locator(".beam canvas").evaluateAll((nodes) =>
      nodes.map((c) => {
        const g = c.getContext("2d");
        const alpha = (y) =>
          g.getImageData(c.width / 2, Math.floor(c.height * y), 1, 1).data[3];
        return [alpha(0.22), alpha(0.9)];
      }),
    );
    assert(beams.length > 0);
    for (const [core, tail] of beams)
      assert(core > 45 && tail < core / 2, JSON.stringify([core, tail]));
  }
  await compare(true);
  await h.click("[data-tab=sound]");
  for (const v of ["soft", "off", "full"]) {
    await h.click("[data-act=motion][data-v=" + v + "]");
    await Promise.all(
      displays.map((p) =>
        p.locator("body[data-motion=" + v + "]").waitFor({ state: "attached" }),
      ),
    );
    await t.waitForFunction((v) => {
      const a = document.querySelector(".beam").getAnimations()[0];
      return (
        !a.pending &&
        a.playState === (v === "off" ? "paused" : "running") &&
        (v === "off" || a.playbackRate === (v === "soft" ? 0.34 : 1))
      );
    }, v);
    if (v === "off") await compare(false);
  }
  await b.emulateMedia({ reducedMotion: "reduce" });
  await b.locator("body[data-motion=off]").waitFor({ state: "attached" });
  await b.emulateMedia({ reducedMotion: "no-preference" });
  await h.click("[data-tab=show]");
  await h.click("[data-act=start]");
  await h.click("[data-act=question]");
  await h.click("[data-act=arm]");
  await t.locator("body[data-look=armed]").waitFor({ state: "attached" });
  await t.keyboard.press("2");
  await b.locator("body.active").waitFor({ state: "attached" });
  await t.locator('#lights[data-focus="1"]').waitFor({ state: "attached" });
  await h.click('[data-act=pick][data-v="0"]');
  await h.click("[data-act=reveal]");
  await h.click('[data-act=play][data-v="1"]');
  await t.locator("body[data-look=play]").waitFor({ state: "attached" });
  assert.deepEqual(errors, []);
  console.log(
    "High-DPI and 4K resize, three moving views, motion presets, static frames, reduced motion, buzz and reveal passed",
  );
} finally {
  await browser.close();
}
