// Repeatable three-display rehearsal. Browser frame callbacks measure scheduling,
// which can differ from physical TV refresh and presented frames.
import { chromium } from "playwright";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const browser = await chromium.launch({
  channel: "chrome",
  args: [
    "--enable-gpu",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
  ],
});
try {
  const cdp = await browser.newBrowserCDPSession();
  const system = await cdp.send("SystemInfo.getInfo");
  console.log(
    system.gpu.auxAttributes.glRenderer,
    system.gpu.featureStatus.gpu_compositing,
  );
  const h = await browser.newPage();
  await h.goto(base + "host/");
  await h.click("#create");
  await h
    .locator("#big")
    .filter({ hasText: /[A-Z2-9]{8}/ })
    .waitFor();
  const id = await h.innerText("#big");
  await h.click("#close");
  const screens = await Promise.all(
    ["", "red/", "blue/"].map(async (path, i) => {
      const width = i ? 1920 : Number(process.env.WIDTH || 1920);
      const p = await browser.newPage({
        viewport: { width, height: (width * 9) / 16 },
      });
      p.on("pageerror", (e) => console.error(e.message));
      await p.goto(base + path + "?room=" + id);
      if (!i) await p.locator("#join button").first().click();
      await p.locator(i ? "#screen" : "#title").waitFor();
      return {
        p,
        async sample() {
          return p.evaluate(
            async ([i, duration]) => {
              performance.mark("feud-screen-" + i);
              const times = [];
              await new Promise((resolve) =>
                requestAnimationFrame(function frame(t) {
                  times.push(t);
                  if (t - times[0] < duration) requestAnimationFrame(frame);
                  else resolve();
                }),
              );
              const delta = times
                .slice(1)
                .map((t, i) => t - times[i])
                .sort((a, b) => a - b);
              return {
                size: [innerWidth, innerHeight],
                canvas: [
                  ...document.querySelectorAll("#lights, #lights canvas"),
                ]
                  .filter((e) => e.tagName === "CANVAS")
                  .map((e) => [e.width, e.height]),
                callbacksPerSecond: +(
                  (1000 * delta.length) /
                  (times.at(-1) - times[0])
                ).toFixed(1),
                p95ms: +delta[Math.floor(delta.length * 0.95)].toFixed(1),
                over25ms: delta.filter((t) => t > 25).length,
                animations: document.getAnimations().length,
              };
            },
            [i, process.env.IMPACTS ? 12500 : 5000],
          );
        },
      };
    }),
  );
  await h.click("[data-act=start]");
  await h.click("[data-act=question]");
  await screens[0].p.waitForTimeout(1800);
  // Attribute Chromium compositor draws to the renderer for each isolated
  // display. This measures a different part of the pipeline from callbacks.
  const marks = new Map();
  const renderers = new Map(),
    draws = new Map();
  cdp.on("Tracing.dataCollected", ({ value }) => {
    for (const { name, pid, ts } of value) {
      if (name.startsWith("feud-screen-")) renderers.set(name, pid);
      if (name.startsWith("impact-")) marks.set(name, ts);
      if (name === "DrawFrame") {
        if (!draws.has(pid)) draws.set(pid, []);
        draws.get(pid).push(ts);
      }
    }
  });
  await cdp.send("Tracing.start", {
    categories: "blink.user_timing,disabled-by-default-devtools.timeline.frame",
    transferMode: "ReportEvents",
  });
  async function cues() {
    const t = screens[0].p;
    await h.click("[data-act=arm]");
    await t.locator("body[data-look=armed]").waitFor({ state: "attached" });
    await t.keyboard.press("2");
    await h.click('[data-act=pick][data-v="0"]');
    await h.click("[data-act=reveal]");
    await h.click('[data-act=play][data-v="1"]');
    if (process.env.IMPACTS) {
      // Measure from the actual TV scene change, excluding host and network delay.
      await t.evaluate(() => {
        const root = document.querySelector("#takeover"),
          strikes = document.querySelector("#strikes");
        new MutationObserver(() => {
          if (!root.hidden)
            performance.mark(
              "impact-" +
                (strikes.hidden ? "win" : "strike" + strikes.dataset.count),
            );
        }).observe(root, { attributes: true, attributeFilter: ["hidden"] });
      });
      for (let i = 1; i <= 3; i++) {
        await h.click("[data-act=miss]");
        await t.locator("#strikes").waitFor();
        await t.locator("#strikes").waitFor({ state: "hidden" });
      }
      await h.click('[data-act=pick][data-v="1"]');
      await h.click("[data-act=reveal]");
      await t.locator("#victory").waitFor();
      await t.locator("#victory").waitFor({ state: "hidden" });
      return;
    }
    await t.waitForTimeout(850);
    h.once("dialog", (d) => d.accept());
    await h.locator('[data-act=award][data-v="1"]').evaluate((e) => e.click());
    await t.locator("body[data-look=won]").waitFor({ state: "attached" });
  }
  const [metrics] = await Promise.all([
    Promise.all(screens.map((s) => s.sample())),
    process.env.CUES || process.env.IMPACTS ? cues() : null,
  ]);
  const done = new Promise((resolve) =>
    cdp.once("Tracing.tracingComplete", resolve),
  );
  await cdp.send("Tracing.end");
  await done;
  for (const [i, m] of metrics.entries()) {
    const times = draws
      .get(renderers.get("feud-screen-" + i))
      ?.sort((a, b) => a - b);
    if (
      !times ||
      times.length < 2 ||
      new Set(renderers.values()).size !== screens.length
    )
      continue;
    m.compositorDrawsPerSecond = +(
      (1e6 * (times.length - 1)) /
      (times.at(-1) - times[0])
    ).toFixed(1);
    const gaps = times
      .slice(1)
      .map((t, j) => (t - times[j]) / 1000)
      .sort((a, b) => a - b);
    if (!i && process.env.IMPACTS) {
      if (marks.size !== 4) throw Error("Missing impact timing markers");
      m.impacts = {};
      for (const [key, start] of marks) {
        const end = start + (key.endsWith("win") ? 3200000 : 1700000);
        const gaps = times
          .slice(1)
          .flatMap((t, j) =>
            t >= start && t <= end ? [(t - times[j]) / 1000] : [],
          )
          .sort((a, b) => a - b);
        if (!gaps.length) throw Error("No frames for " + key);
        m.impacts[key] = {
          draws: gaps.length,
          p95ms: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1),
          maxMs: +gaps.at(-1).toFixed(1),
          over25ms: gaps.filter((g) => g > 25).length,
        };
      }
    }
    m.drawP95ms = +gaps[Math.floor(gaps.length * 0.95)].toFixed(1);
    m.drawMaxMs = +gaps.at(-1).toFixed(1);
  }
  console.log(JSON.stringify(metrics));
  if (process.env.SHOTS)
    await Promise.all(
      screens.map(({ p }, i) =>
        p.screenshot({ path: process.env.SHOTS + i + ".png" }),
      ),
    );
} finally {
  await browser.close();
}
