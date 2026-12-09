// Browser scheduling only. HDMI negotiation and panel presentation are
// outside the browser. Leave the frame callback entirely off during play
// unless the operator explicitly opens the meter.
const box = document.createElement("output");
box.id = "display-meter";
box.hidden = true;
box.setAttribute("aria-live", "off");
document.body.append(box);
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
function sample(t) {
  if (last && t > last) {
    gaps.push(t - last);
    samples.push(t - last);
    if (samples.length > 7200) samples.splice(0, 3600);
  }
  last = t;
  if (!start) start = t;
  if (t - start >= 1000) {
    box.textContent = describe(gaps);
    gaps = [];
    start = t;
  }
  frame = requestAnimationFrame(sample);
}
export function meter(on) {
  cancelAnimationFrame(frame);
  box.hidden = !on;
  const result = describe(samples);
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
