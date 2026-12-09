import { playbackReport, measurePlayback } from "./effects-video.js";
// Browser scheduling only. HDMI negotiation and panel presentation are
// outside the browser. Leave the frame callback entirely off during play
// unless the operator explicitly opens the meter.
const box = document.createElement("output");
box.id = "display-meter";
box.hidden = true;
box.setAttribute("aria-live", "off");
document.body.append(box);
const playbackLog = [];
document.addEventListener(
  "feud-playback",
  ({ detail: { key, height, total, dropped, sampleGap } }) => {
    if (box.hidden) return;
    playbackLog.push(
      ({
        strike1: "Strike one",
        strike2: "Strike two",
        strike3: "Strike three",
        win: "Round win",
        final: "Champions",
        failed: "Denied steal",
      }[key] || key) +
        " · " +
        (height ? height + "p" : "browser animation") +
        (total
          ? " · " + dropped + "/" + total + " video frames dropped"
          : height
            ? " · drop count unavailable"
            : "") +
        (sampleGap ? " · longest video sample gap " + sampleGap + " ms" : ""),
    );
    if (playbackLog.length > 12) playbackLog.shift();
  },
);
let frame,
  last,
  start,
  gaps = [],
  samples = [];
function size() {
  return (
    Math.round(innerWidth * devicePixelRatio) +
    " × " +
    Math.round(innerHeight * devicePixelRatio)
  );
}
function describe(times) {
  if (!times.length) return size();
  const sorted = [...times].sort((a, b) => a - b);
  const fps = Math.round(
    (1000 * times.length) / times.reduce((a, b) => a + b, 0),
  );
  return (
    size() +
    "   ·   " +
    fps +
    " browser fps\n95% within " +
    sorted[Math.ceil(0.95 * sorted.length) - 1].toFixed(1) +
    " ms   ·   longest " +
    sorted.at(-1).toFixed(1) +
    " ms"
  );
}
// Keep cue peaks on screen for the operator to compare after the show.
// The meter is strictly opt-in. No samples are sent to the room.
const peaks = new Map();
let measuring = null;
export function measureCue(cue) {
  if (box.hidden || !cue || cue === "boardTitle" || cue === "audienceCode")
    return;
  const groups = {
    ding: ["Reveal", 1200],
    turn: ["Reveal", 1200],
    rest: ["Reveal", 7200],
    strike: ["Strike", 3000],
    failed: ["Denied steal", 4300],
    clear: ["Win", 4000],
    win: ["Win", 4000],
    final: ["Win", 5700],
  };
  const group = groups[cue];
  measuring = group
    ? { name: group[0], until: performance.now() + group[1] }
    : null;
}
function sample(t) {
  if (last && t > last) {
    if (measuring && last <= measuring.until) {
      const name = measuring.name;
      peaks.set(name, Math.max(peaks.get(name) || 0, t - last));
    }
    gaps.push(t - last);
    samples.push(t - last);
    if (samples.length > 7200) samples.splice(0, 3600);
  }
  last = t;
  if (!start) start = t;
  if (t - start >= 1000) {
    const detail = Array.from(
      peaks,
      ([name, ms]) => name + "   " + ms.toFixed(1) + " ms",
    );
    box.textContent =
      describe(gaps) +
      "\n" +
      playbackReport +
      (detail.length
        ? "\nLongest gaps since opening meter\n" + detail.join("\n")
        : "");
    gaps = [];
    start = t;
  }
  frame = requestAnimationFrame(sample);
}
document.addEventListener("visibilitychange", () => {
  last = start = 0;
  gaps = [];
  measuring = null;
});
export function meter(on) {
  cancelAnimationFrame(frame);
  box.hidden = !on;
  measurePlayback(on);
  const result =
    describe(samples) + "\n" + (playbackLog.join("\n") || playbackReport);
  measuring = null;
  peaks.clear();
  playbackLog.length = 0;
  if (on) {
    last = start = 0;
    gaps = [];
    samples = [];
    box.textContent = size() + "   ·   Measuring…";
    frame = requestAnimationFrame(sample);
  }
  return result;
}
export function enableMeterKey() {
  document.addEventListener("keydown", (e) => {
    if (
      e.code !== "KeyD" ||
      e.repeat ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.target.closest("input,textarea,select")
    )
      return;
    meter(box.hidden);
  });
}
