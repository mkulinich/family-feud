import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { traceAudio } from "./audio-trace.js";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: "chrome" });
try {
  const t = await browser.newPage();
  await t.addInitScript(traceAudio);
  await t.goto(base);
  // Use a real user gesture to unlock Web Audio on WebKit.
  await t.evaluate(() => {
    window.loaded = import("./sound.js").then((m) => {
      window.sound = m;
    });
    document.addEventListener(
      "click",
      () => {
        window.ready = sound.enable();
      },
      { once: true },
    );
  });
  await t.evaluate(() => window.loaded);
  await t.locator("#code").click();
  await t.evaluate(() => window.ready);
  const result = await t.evaluate(() => {
    const { music, cue } = sound;
    const s = { phase: "intro", music: "auto", volume: 65 };
    music(s);
    music({ ...s, phase: "face" });
    music({ ...s, phase: "steal" });
    cue("strike", { strikes: 3 });
    music({ ...s, phase: "won" });
    cue("clear", { top: true });
    const normal = audio.slice();
    audio.length = 0;
    music({ ...s, phase: "play", music: "off" });
    cue("round");
    cue("arm");
    cue("hit");
    cue("ding");
    cue("strike", { strikes: 2 });
    cue("clear");
    const off = audio.splice(0);
    const fast = { ...s, phase: "fast" };
    music({ ...fast, fast: { until: Date.now() + 20000 } });
    music({ ...fast, fast: { until: Date.now() + 4800 } });
    music({ ...fast, fast: { until: Date.now() + 4800 } });
    music({ ...fast, fast: { until: Date.now() - 10 } });
    music({ ...fast, fast: { until: Date.now() - 10 } });
    cue("turn");
    cue("duplicate");
    cue("zero");
    const timer = audio.splice(0);
    music({ ...s, phase: "won" });
    cue("win");
    cue("ding");
    cue("ding", { top: true });
    const remaining = audio.splice(0);
    const stillPlaying = !remaining[0].stopped;
    music({ ...s, phase: "final" }, "final");
    cue("final");
    music({ ...s, phase: "final" });
    return {
      normal,
      off,
      timer,
      remaining,
      stillPlaying,
      final: audio,
      decoded,
    };
  });
  const keys = (events) => events.map((e) => e.key);
  assert.equal(new Set(result.decoded).size, 18);
  assert.deepEqual(keys(result.normal), [
    "theme",
    "play",
    "strike3",
    "steal",
    "top",
    "victory",
  ]);
  assert(
    result.normal.find((e) => e.key === "steal").stopped,
    "early steal should cancel the pending music",
  );
  assert.deepEqual(keys(result.off), [
    "arm",
    "buzz",
    "correct",
    "strike2",
    "correct",
  ]);
  assert.deepEqual(keys(result.timer), [
    "clock",
    "tick",
    "end",
    "turn",
    "duplicate",
    "zero",
  ]);
  assert.deepEqual(keys(result.remaining), ["victory", "correct", "top"]);
  assert(
    result.stillPlaying,
    "remaining reveals should keep the win music playing",
  );
  assert(result.remaining[0].stopped, "crowning should fade the win music");
  assert.deepEqual(keys(result.final), ["theme"]);
  assert(result.final[0].loop);
  console.log(
    "All 18 files decoded. Automatic music, effects-only mode, quick steal, timer, Fast Money and final passed.",
  );
  const preview = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await preview.goto(base + "listen");
  const clips = preview.getByRole("button");
  assert.equal(await clips.count(), 18);
  assert(
    await preview.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const range = await preview.request.get(base + "listen/show.mp4", {
    headers: { Range: "bytes=0-1" },
  });
  assert.equal(range.status(), 206);
  assert.equal((await range.body()).length, 2);
  await clips.first().click();
  assert.equal(await clips.first().getAttribute("aria-pressed"), "true");
  const seek = preview.getByRole("slider", { name: "Song position" });
  await preview.waitForFunction(
    () => !document.querySelector("#seek").disabled,
  );
  await seek.fill("33");
  await preview.waitForFunction(() =>
    document.querySelector("#lyric").textContent.includes("buzzer"),
  );
  await seek.fill("57");
  await preview.waitForFunction(
    () => document.querySelector("#lyric").textContent === "Show me!",
  );
  const video = preview.locator("video");
  await video.evaluate((v) => v.play());
  await preview.waitForFunction(
    () => document.querySelector("video").currentTime > 0.1,
  );
  assert.equal(await clips.first().getAttribute("aria-pressed"), "false");
  assert(await seek.isDisabled());
  assert.equal(await seek.inputValue(), "0");
  await video.evaluate((v) => {
    v.textTracks[0].mode = "hidden";
  });
  await preview.waitForFunction(
    () => document.querySelector("video").textTracks[0].cues?.length > 0,
  );
  assert(Math.abs((await video.evaluate((v) => v.duration)) - 42) < 0.1);
  await video.evaluate((v) => (v.currentTime = 25));
  await preview.waitForFunction(
    () => document.querySelector("video").currentTime > 25.1,
  );
  await clips.last().click();
  assert(await video.evaluate((v) => v.paused));
  console.log(
    "Phone sound check, switching and rehearsal video seeking passed.",
  );
} finally {
  await browser.close();
}
