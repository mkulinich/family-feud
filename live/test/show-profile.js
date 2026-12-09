// Replay real game transitions at the display socket boundary. Timing and
// screenshots run separately so PNG capture never stalls a measured frame.
import { chromium, webkit } from "playwright";
import { act, initial, audience } from "../game.js";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/",
  shots = process.env.SHOTS;
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({
      channel: "chrome",
      args: [
        "--enable-gpu",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
        "--disable-backgrounding-occluded-windows",
      ],
    });
const sleep = (n) => new Promise((r) => setTimeout(r, n)),
  errors = [],
  s = initial(),
  allRoles = ["tv", "red", "blue"],
  roles = process.env.DISPLAY_ROLE ? [process.env.DISPLAY_ROLE] : allRoles,
  sockets = {},
  marks = new Map(),
  draws = new Map();
let survey = {
  display: false,
  phase: "waiting",
  code: "2027",
  totals: { people: 23, answers: 23 },
  size: 1,
};
try {
  assert(
    roles.every((role) => allRoles.includes(role)),
    "DISPLAY_ROLE must be tv, red or blue",
  );
  const board = roles.includes("tv");
  assert(!shots || board, "Screenshots require the board");
  const pages = await Promise.all(
    roles.map(async (role) => {
      const i = allRoles.indexOf(role),
        width = i ? 1920 : 3840,
        p = await browser.newPage({
          viewport: { width, height: (width * 9) / 16 },
        });
      p.on("pageerror", (e) => errors.push(e.message));
      await p.routeWebSocket(/\/room\//, (ws) => {
        if (new URL(ws.url()).searchParams.get("role") === role)
          sockets[role] = ws;
      });
      const mode =
        process.env[role.toUpperCase() + "_EFFECTS"] || process.env.EFFECTS;
      if (mode) {
        await p.addInitScript(() => {
          window.playbacks = [];
          // Decoded video can advance without a page DrawFrame. Track both
          // timelines, including the first moving frame after the cue starts.
          let sample = null;
          document.addEventListener(
            "play",
            ({ target: v }) => {
              if (!v.dataset?.clip || !v.requestVideoFrameCallback) return;
              const current = (sample = {
                firstMediaMs: null,
                peakMediaMs: 0,
                peakExpectedMs: 0,
                peakAtMs: 0,
              });
              let previous;
              function frame(_, f) {
                if (current !== sample || v.hidden) return;
                if (!previous)
                  current.firstMediaMs = Math.round(f.mediaTime * 1000);
                else {
                  const gap = Math.round(
                    (f.mediaTime - previous.mediaTime) * 1000,
                  );
                  if (gap > current.peakMediaMs) {
                    current.peakMediaMs = gap;
                    current.peakAtMs = Math.round(f.mediaTime * 1000);
                  }
                  current.peakExpectedMs = Math.max(
                    current.peakExpectedMs,
                    Math.round(
                      f.expectedDisplayTime - previous.expectedDisplayTime,
                    ),
                  );
                }
                previous = f;
                v.requestVideoFrameCallback(frame);
              }
              v.requestVideoFrameCallback(frame);
            },
            true,
          );
          document.addEventListener("feud-playback", (e) => {
            window.playbacks.push({ ...e.detail, ...sample });
            sample = null;
          });
        });
      }
      await p.goto(
        base +
          (i ? role + "/" : "") +
          "?room=ABCDEFGH" +
          (mode ? "&effects=" + mode : ""),
      );
      if (mode && mode !== "layers" && mode !== "auto")
        await p.waitForFunction(
          () =>
            document.querySelectorAll("video").length === 6 &&
            Array.from(document.querySelectorAll("video")).every(
              (v) => v.readyState >= 2,
            ),
        );
      if (!i) await p.locator("#join button").first().click();
      return p;
    }),
  );
  for (let i = 0; i < 60 && Object.keys(sockets).length !== roles.length; i++)
    await sleep(50);
  const send = (cue) =>
    roles.forEach((role) => {
      const n = allRoles.indexOf(role),
        i = n - 1;
      sockets[role].send(
        JSON.stringify({
          s: n
            ? {
                name: s.names[i],
                motion: s.motion,
                score: s.scores[i],
                phase: s.phase,
                n: s.n,
                active: s.side === i,
                winner: s.winner === i,
                strikes: s.strikes,
                poll: survey.display ? survey.phase : null,
              }
            : audience(s),
          survey,
          cue,
          now: Date.now(),
        }),
      );
    });
  send("");
  await pages[0].locator(board ? "#title" : "#screen").waitFor();
  await sleep(950);
  let cdp;
  // WebKit has no Chrome tracing protocol. Keep its callback samples
  // explicitly separate from compositor draws in the output.
  const callbacks = !!process.env.WEBKIT;
  if (!shots && callbacks) {
    console.log(
      "WebKit requestAnimationFrame callbacks (not compositor draws)",
    );
    await Promise.all(
      pages.map((page) =>
        page.evaluate(() => {
          window.sampleTimes = [];
          function sample(t) {
            window.sampleTimes.push(t * 1000);
            requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample);
        }),
      ),
    );
  } else if (!shots) {
    cdp = await browser.newBrowserCDPSession();
    const gpu = (await cdp.send("SystemInfo.getInfo")).gpu;
    console.log(
      gpu.auxAttributes.glRenderer,
      gpu.featureStatus.gpu_compositing,
    );
    cdp.on("Tracing.dataCollected", ({ value }) => {
      for (const { name, ts, pid } of value) {
        if (name.startsWith("show/")) marks.set(name, { ts, pid });
        if (name === "DrawFrame") {
          if (!draws.has(pid)) draws.set(pid, []);
          draws.get(pid).push(ts);
        }
      }
    });
    await cdp.send("Tracing.start", {
      categories:
        "blink.user_timing,disabled-by-default-devtools.timeline.frame",
      transferMode: "ReportEvents",
    });
  }
  const windows = [];
  async function scene(label, ms, type, v, at = 300) {
    if (!shots)
      await Promise.all(
        pages.map((p, i) =>
          p.evaluate(
            (name) => performance.mark(name),
            "show/" + label + "/" + i,
          ),
        ),
      );
    const cue = type ? act(s, { type, v }) : "";
    send(cue);
    windows.push([label, ms]);
    if (!shots) return sleep(ms + 40);
    const t = pages[0];
    if (label === "flip") {
      await t.locator(".rotor").waitFor({ state: "attached" });
      for (const time of [0, 150, 245, 295, 355, 455, 600, 705]) {
        await t.evaluate((time) => {
          for (const a of document.getAnimations())
            if (a.effect.target.closest(".rotor")) {
              a.pause();
              a.currentTime = time;
            }
        }, time);
        await t
          .locator("#board .socket")
          .first()
          .screenshot({ path: shots + "/turn-" + time + ".png" });
      }
      await t.evaluate(() =>
        document
          .getAnimations()
          .filter((a) => a.effect.target.closest(".rotor"))
          .forEach((a) => a.play()),
      );
    }
    await sleep(Math.min(at, ms));
    await t.screenshot({ path: shots + "/" + label + ".jpg", quality: 91 });
    if (["buzz", "strike3", "steal", "champions", "fastWin"].includes(label))
      await Promise.all(
        pages.slice(1).map((p, i) =>
          p.screenshot({
            path: shots + "/" + label + "-" + roles[i + 1] + ".jpg",
          }),
        ),
      );
    await sleep(Math.max(0, ms - at - 180));
  }
  await scene("opening", 2200);
  for (let i = 0; i < 4; i++) await scene("rules" + (i + 1), 600, "rules", i);
  await scene("return", 500, "rules", -1);
  survey.display = true;
  await scene("invite", 850);
  survey.phase = "open";
  survey.until = Date.now() + 50000;
  await scene("voting", 1200);
  survey.phase = "review";
  await scene("results", 650);
  survey.display = false;
  await scene("round", 800, "start", 0);
  await scene("question", 620, "question");
  await scene("armed", 750, "arm");
  await scene("buzz", 1600, "hit", 0);
  await scene("flip", 1150, "reveal", 0, 790);
  await scene("pass", 650, "play", 1);
  // Exercise repeated handoffs to the steal banner, including interruption
  // by the next round. Leave the standard rehearsal and its timings intact.
  if (process.env.REPEAT_STRIKES && !shots) {
    const count = Number(process.env.REPEAT_STRIKES);
    assert(Number.isSafeInteger(count) && count > 0);
    const before = structuredClone(s);
    for (let n = 1; n <= count; n++) {
      for (let i = 1; i <= 3; i++)
        await scene(
          "repeatStrike" + n + "-" + i,
          i === 3 ? 2000 : 1750,
          "miss",
          0,
        );
      if (board) assert(await pages[0].isVisible("#toast"));
      Object.assign(s, structuredClone(before));
      send("undo");
      await sleep(400);
      if (board) assert(await pages[0].isHidden("#toast"));
      for (const p of pages) assert(await p.isHidden("#takeover"));
    }
  }
  for (let i = 1; i <= 3; i++)
    await scene("strike" + i, i === 3 ? 3300 : 1750, "miss", 0, 490);
  await scene("steal", 4200, "reveal", 1, 1510);
  await scene("remaining", 3800, "rest", 0, 1150);
  await scene("sudden", 700, "sudden", 1);
  await scene("rearm", 500, "arm");
  await scene("blueBuzz", 1550, "hit", 1);
  await scene("faceMiss", 1680, "miss");
  await scene("clear", 4100, "reveal", 0, 1590);
  await scene("nextRound", 600, "start", 2);
  await scene("control", 550, "play", 0);
  for (let i = 1; i <= 3; i++)
    await scene("redStrike" + i, 1730, "miss", 0, 480);
  await scene("denied", 4300, "miss", 0, 560);
  await scene("fast", 650, "fast");
  for (let k = 0; k < 2; k++) {
    await scene("clock" + k, 1200, "timer");
    await scene("ask" + k, 500, "nextAsk");
    await scene("stop" + k, 550, "finishQuestions");
    await scene(
      "answers" + k,
      450,
      "save",
      Array.from({ length: 5 }, (_, i) => [
        "Answer " + (k + 1) + " · " + (i + 1),
        20,
      ]),
    );
    for (let j = 0; j < 10; j++) {
      // Optional stress pass. All three pages must show the winner before
      // we interrupt, restore the last hidden score and repeat the cue.
      // Keep the normal benchmark identical for before/after comparisons.
      if (k && j === 9 && process.env.REPEAT_WINS && !shots) {
        const count = Number(process.env.REPEAT_WINS);
        assert(Number.isSafeInteger(count) && count > 0);
        const before = structuredClone(s);
        for (let n = 1; n <= count; n++) {
          await scene("repeatWin" + n, 1540, "flip", 0);
          for (const page of pages) assert(await page.isVisible("#victory"));
          Object.assign(s, structuredClone(before));
          send("undo");
          await sleep(400);
          for (const page of pages) assert(await page.isHidden("#takeover"));
        }
      }
      await scene(
        k && j === 9
          ? "fastWin"
          : "player" +
              (k + 1) +
              (j % 2 ? "Points" : "Answer") +
              (1 + Math.floor(j / 2)),
        k && j === 9 ? 5800 : 780,
        "flip",
        0,
        k && j === 9 ? 1660 : 475,
      );
    }
    if (!k) await scene("handoff", 650, "second");
  }
  await scene("champions", 5100, "finish", 0, 1200);
  if (board) assert(await pages[0].isVisible("#title"));
  if (board) assert.match(await pages[0].innerText("#title"), /champions/i);
  for (const p of pages) assert(await p.isHidden("#takeover"));
  for (const [i, page] of pages.entries()) {
    const stats = await page.evaluate(() => window.playbacks);
    if (stats) console.error(JSON.stringify({ role: roles[i], stats }));
  }
  assert.deepEqual(errors, []);
  if (cdp) {
    const done = new Promise((resolve) =>
      cdp.once("Tracing.tracingComplete", resolve),
    );
    await cdp.send("Tracing.end");
    await done;
  } else if (!shots) {
    for (const [pid, page] of pages.entries()) {
      const data = await page.evaluate(() => ({
        times: window.sampleTimes,
        marks: performance
          .getEntriesByType("mark")
          .filter((m) => m.name.startsWith("show/"))
          .map((m) => [m.name, m.startTime * 1000]),
      }));
      draws.set(pid, data.times);
      for (const [name, ts] of data.marks) marks.set(name, { ts, pid });
    }
  }
  if (!shots) {
    assert.equal(
      new Set([...marks.values()].map((m) => m.pid)).size,
      roles.length,
    );
    console.log(
      "scene,screen," +
        (callbacks ? "callbacksPerSecond" : "drawsPerSecond") +
        ",p95ms,maxMs,over25ms",
    );
    for (const [label, ms] of windows)
      for (const [i, role] of roles.entries()) {
        const { ts, pid } = marks.get("show/" + label + "/" + i);
        const times = draws.get(pid).sort((a, b) => a - b);
        // Report long frames relative to the cue only after tracing ends.
        // This separates an expensive entrance from a hitch mid-animation.
        if (process.env.LOG_GAPS) {
          for (let j = 1; j < times.length; j++) {
            const t = times[j],
              gap = (t - times[j - 1]) / 1000;
            if (t >= ts && t <= ts + ms * 1000 && gap > 25)
              console.error(
                [
                  label,
                  role,
                  ((t - ts) / 1000).toFixed(2),
                  gap.toFixed(2),
                ].join(","),
              );
          }
        }
        const gaps = times
          .slice(1)
          .flatMap((t, j) =>
            t >= ts && t <= ts + ms * 1000 ? [(t - times[j]) / 1000] : [],
          )
          .sort((a, b) => a - b);
        assert(gaps.length, label);
        console.log(
          [
            label,
            role,
            ((1000 * gaps.length) / ms).toFixed(1),
            gaps[Math.floor(0.95 * gaps.length)].toFixed(2),
            gaps.at(-1).toFixed(2),
            gaps.filter((x) => x > 25).length,
          ].join(","),
        );
      }
  }
} finally {
  await browser.close();
}
