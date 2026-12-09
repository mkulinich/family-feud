import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const browser = await chromium.launch(
  process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {},
);
try {
  const pages = await Promise.all(
      [0, 1, 2, 3].map(() =>
        browser.newPage({ viewport: { width: 960, height: 540 } }),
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
  await compare(true);
  await h.click("[data-tab=sound]");
  for (const v of ["soft", "off", "full"]) {
    await h.click("[data-act=motion][data-v=" + v + "]");
    await Promise.all(
      displays.map((p) =>
        p.locator("body[data-motion=" + v + "]").waitFor({ state: "attached" }),
      ),
    );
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
  await h.click('[data-act=pick][data-v="0"]');
  await h.click("[data-act=reveal]");
  await h.click('[data-act=play][data-v="1"]');
  await t.locator("body[data-look=play]").waitFor({ state: "attached" });
  assert.deepEqual(errors, []);
  console.log(
    "Three moving views, motion presets, static frames, reduced motion, buzz and reveal passed",
  );
} finally {
  await browser.close();
}
