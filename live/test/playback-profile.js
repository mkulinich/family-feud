// Run the same takes on three independent pages. Sample submitted video
// frames as well as decode counters. Neither measures physical scan-out.
import { chromium, webkit } from "playwright";
import { initial, audience } from "../game.js";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const chrome = await chromium.launch({
  channel: "chrome",
  args: [
    "--enable-gpu",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
  ],
});
const errors = [];
const safari = process.env.MIXED ? await webkit.launch() : null;
try {
  const roles = ["tv", "red", "blue"];
  const selected = process.env.DISPLAY_ROLE
    ? [process.env.DISPLAY_ROLE]
    : roles;
  assert(selected.every((role) => roles.includes(role)));
  const pages = await Promise.all(
    selected.map(async (role) => {
      const i = roles.indexOf(role);
      const width = i || process.env.HD_BOARD ? 1920 : 3840,
        mode = i ? "hd" : process.env.TV_EFFECTS || "uhd";
      const p = await (
        safari && (process.env.SWAP ? i : !i) ? safari : chrome
      ).newPage({ viewport: { width, height: (width * 9) / 16 } });
      p.on("pageerror", (e) => errors.push([role, e.message]));
      let socket;
      await p.routeWebSocket(/\/room\//, (ws) => {
        if (new URL(ws.url()).searchParams.get("role") === role) socket = ws;
      });
      await p.goto(
        base + (i ? role + "/" : "") + "?room=ABCDEFGH&effects=" + mode,
      );
      if (!i) await p.locator("#join button").first().click();
      for (let n = 0; !socket && n < 100; n++) await p.waitForTimeout(30);
      socket.send(
        JSON.stringify({
          now: Date.now(),
          s: !i
            ? { ...audience(initial()), muted: true, motion: "full" }
            : {
                phase: "intro",
                motion: "full",
                name: role,
                score: 70,
                n: 0,
                names: ["Woodmark", "Seattle"],
                scores: [70, 80],
                music: false,
                muted: true,
                strikes: 0,
                fast: {},
                rules: -1,
              },
          survey: { display: false },
          cue: "",
        }),
      );
      await p.waitForFunction(
        () =>
          document.querySelectorAll("video").length === 6 &&
          [...document.querySelectorAll("video")].every(
            (v) => v.readyState >= 2,
          ),
      );
      await p.evaluate(
        async ({ role, i }) => {
          window.fx = await import("/familyfeud/impact.js");
          await fx.ready;
          window.rows = [];
          let submitted = [],
            times = [],
            start;
          document.addEventListener("feud-playback", ({ detail }) => {
            const gaps = times
              .slice(1)
              .map((x, j) => Math.round((x - times[j]) * 1000));
            rows.push({
              role,
              ...detail,
              firstMs: Math.round((times[0] || 0) * 1000),
              missingSubmissions: times
                .slice(1)
                .reduce(
                  (sum, t, j) =>
                    sum +
                    Math.max(
                      0,
                      Math.round((t - times[j]) * 60) -
                        (submitted[j + 1] - submitted[j]),
                    ),
                  0,
                ),
              maxMediaGap: Math.max(0, ...gaps),
              skips: gaps.filter((x) => x > 25).length,
              firstCallback: Math.round(window.first - start),
            });
          });
          window.take = (n) => {
            times = [];
            submitted = [];
            start = performance.now();
            window.first = start;
            fx.impact(
              {
                phase: "play",
                strikes: n,
                winner: i ? true : 0,
                name: role,
                names: ["Woodmark"],
                score: 380,
                scores: [380],
                pot: 90,
              },
              typeof n === "number" ? "strike" : n,
              i ? i - 1 : null,
              { active: true },
            );
            const key = typeof n === "number" ? "strike" + n : n;
            const v = document.querySelector('video[data-clip="' + key + '"]');
            const takeStart = start;
            function sample(t, frame) {
              if (start !== takeStart || v.hidden) return;
              if (!times.length) window.first = t;
              times.push(frame.mediaTime);
              submitted.push(frame.presentedFrames);
              v.requestVideoFrameCallback(sample);
            }
            v?.requestVideoFrameCallback?.(sample);
          };
        },
        { role, i },
      );
      return p;
    }),
  );
  await new Promise((r) => setTimeout(r, 900));
  for (let j = 0; j < Number(process.env.RUNS || 2); j++) {
    for (const n of [1, 2, 3, "win", "final"]) {
      await Promise.all(pages.map((p) => p.evaluate((n) => take(n), n)));
      await new Promise((r) =>
        setTimeout(r, (n === "win" ? 3100 : n === "final" ? 4800 : 1630) + 170),
      );
    }
  }
  assert.deepEqual(errors, []);
  const all = await Promise.all(pages.map((p) => p.evaluate(() => rows)));
  // Keep all screens in the evidence even when a decoder falls back mid-cue.
  for (const rows of all) console.log(JSON.stringify(rows));
  for (const rows of all) {
    assert.equal(rows.length, 5 * Number(process.env.RUNS || 2));
    assert(rows.every((r) => r.height && r.maxMediaGap > 0));
  }
} finally {
  await Promise.all([chrome.close(), safari?.close()]);
}
