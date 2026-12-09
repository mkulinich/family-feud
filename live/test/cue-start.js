import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: "chrome" });
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
try {
  const p = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    userAgent: "Mozilla/5.0 (SMART-TV; Tizen 7.0)",
  });
  await p.goto(base + "listen/display.html");
  await p.waitForFunction(() =>
    document.querySelector("#effects-status").textContent.includes("6/6 ready"),
  );
  await p.evaluate(async () => {
    window.fx = await import("../impact.js");
    await fx.ready;
    window.team = {
      names: ["THE VERY LONG WOODMARK CHURCH FAMILY", "Blue"],
      winner: 0,
      phase: "play",
      pot: 123,
      scores: [234, 0],
    };
    fx.impact(team, "", null);
    window.reads = 0;
    const width = Object.getOwnPropertyDescriptor(
      Element.prototype,
      "scrollWidth",
    ).get;
    Object.defineProperty(Element.prototype, "scrollWidth", {
      configurable: true,
      get() {
        reads++;
        return width.call(this);
      },
    });
    fx.impact(team, "final", null);
  });
  await p.waitForTimeout(420);
  assert.equal(
    await p.evaluate(() => reads),
    0,
    "winner launch forced a width measurement",
  );
  const fits = () =>
    p.evaluate(() => {
      const span = document.querySelector(".champ span");
      return span.scrollWidth <= span.parentElement.clientWidth + 1;
    });
  assert(await fits());
  await p.setViewportSize({ width: 900, height: 900 });
  await p.waitForTimeout(180);
  assert(await fits());
  await p.evaluate(() => {
    fx.impact(team, "undo", null);
    window.calls = 0;
    HTMLMediaElement.prototype.play = () => {
      calls++;
      return Promise.reject(new Error("blocked on this television"));
    };
    fx.impact({ ...team, strikes: 2 }, "strike", null);
  });
  await p.waitForSelector(".x:visible");
  await p.evaluate(() => fx.impact({ ...team, strikes: 2 }, "strike", null));
  assert.equal(
    await p.evaluate(() => calls),
    1,
    "automatic retried a failed clip",
  );
  assert.equal(await p.locator(".x:visible").count(), 2);
  await p.evaluate(() => fx.impact({ ...team, strikes: 3 }, "strike", null));
  assert.equal(
    await p.evaluate(() => calls),
    2,
    "failure disabled unrelated clips",
  );
  assert.equal(await p.locator(".x:visible").count(), 3);
  console.log(
    "Pre-sized long team name, resize, automatic fallback and per-clip retry isolation passed.",
  );
} finally {
  await browser.close();
}
