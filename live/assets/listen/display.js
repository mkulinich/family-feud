import { impact, ready } from "../impact.js";
import { meter } from "../display-meter.js";
const run = document.querySelector("#run"),
  stop = document.querySelector("#stop"),
  result = document.querySelector("#result");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let ctx,
  clips,
  active = false,
  generation = 0;
const timers = [],
  sources = [];
let results = [];
document.addEventListener("feud-playback", (e) => {
  if (active) results.push(e.detail);
});
function advice() {
  if (reduced.matches)
    return "Reduced motion is on. This run used still artwork.";
  if (
    results.some(
      (r) =>
        r.sampleGap > 42 ||
        r.dropped >= 3 ||
        (r.total && r.dropped / r.total > 0.02),
    )
  )
    return results.some((r) => r.height === 2160)
      ? "Try 1080p60 on this screen and play again. The board and lettering keep their display resolution."
      : "Try Browser animation and compare the strikes and win.";
  return "Keep the setting that looks smoothest here. Reload this screen’s game page to use your selection.";
}
function finish(message) {
  if (!active) return;
  generation++;
  timers.splice(0).forEach(clearTimeout);
  sources.splice(0).forEach((s) => s.stop());
  impact({}, "", null);
  const stats = meter(false);
  active = false;
  result.textContent = message || stats + "\n" + advice();
  document.body.classList.remove("running");
  stop.hidden = true;
  run.disabled = false;
  run.textContent = "Play again";
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
stop.onclick = () => finish();
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") finish();
});
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) finish();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) finish();
});
window.addEventListener("pagehide", () => finish());
run.onclick = async () => {
  if (active) return;
  results = [];
  active = true;
  const id = ++generation;
  run.disabled = true;
  run.textContent = "Loading effects…";
  result.textContent = "";
  try {
    ctx ??= new AudioContext();
    // WebKit consumes the tap when entering full screen. Unlock audio first.
    await ctx.resume();
    document.documentElement.requestFullscreen?.().catch(() => {});
    clips ??= await Promise.all(
      ["strike", "strike2", "strike3", "victory"].map(async (key) => {
        const response = await fetch("../" + key + ".mp3");
        return ctx.decodeAudioData(await response.arrayBuffer());
      }),
    );
    await ready;
    if (id !== generation) return;
    document.body.dataset.motion = reduced.matches ? "off" : "full";
    document.body.classList.add("running");
    stop.hidden = false;
    stop.focus();
    meter(true);
    // Use the live cue renderer, including its early interruption behavior.
    for (let i = 0; i < 4; i++) {
      timers.push(
        setTimeout(() => {
          const src = ctx.createBufferSource(),
            gain = ctx.createGain();
          src.buffer = clips[i];
          src.connect(gain).connect(ctx.destination);
          gain.gain.value = 0.65;
          if (i === 3) {
            gain.gain.setValueAtTime(0.65, ctx.currentTime + 4.25);
            gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 4.77);
          }
          src.start();
          sources.push(src);
          impact(
            {
              phase: i === 3 ? "final" : "play",
              strikes: i + 1,
              winner: 0,
              names: ["Woodmark"],
              scores: [374],
            },
            i === 3 ? "final" : "strike",
            null,
          );
        }, i * 1450),
      );
    }
    timers.push(setTimeout(() => finish(), 3 * 1450 + 4800));
  } catch {
    if (id === generation)
      finish(
        "Couldn’t load the test. Reload this page and check browser audio.",
      );
  }
};
