import { paint, W, H, palette } from "./scenery.js";

const role = location.pathname.split("/")[2];
const team = role === "red" ? 0 : role === "blue" ? 1 : null;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const rig = document.createElement("div");
rig.id = "lights";
rig.setAttribute("aria-hidden", "true");
document.body.prepend(rig);
const scenery = document.createElement("canvas");
rig.append(scenery);
document.body.classList.add("lit");
let state = { phase: "intro" },
  mode = "full",
  celebration;
const fixtures = [],
  loops = [],
  flashes = [];
const vx = (x) => (100 * x) / W + "vw",
  vy = (y) => (100 * y) / H + "vh";
function layer(name, x, y, w, h, color) {
  const el = document.createElement("div");
  el.className = name;
  Object.assign(el.style, {
    left: vx(x - w / 2),
    top: vy(y),
    width: vx(w),
    height: vy(h),
  });
  if (color) el.style.setProperty("--gel", palette[color]);
  rig.append(el);
  return el;
}
// Only transforms and opacity change during playback. The browser can run
// the entire sweep on its compositor, including while game messages arrive.
function cycle(el, frames, period, phase) {
  const animation = el.animate(frames, {
    duration: period,
    iterations: Infinity,
  });
  animation.currentTime =
    (performance.timeOrigin + performance.now() + phase * period) % period;
  loops.push(animation);
  return animation;
}
function fixture(x, y, up, color, spread, center, travel, period, phase) {
  const height = up ? y + 55 : 790 - y;
  const beam = layer(
    "beam" + (up ? " up" : ""),
    x,
    up ? y - height : y,
    spread,
    height,
    color,
  );
  const pool = up ? null : layer("pool", x, 755, 390, 158, color);
  const samples = Array.from(
    { length: 97 },
    (_, i) => center + travel * Math.sin((2 * Math.PI * i) / 96),
  );
  // The floor pool follows the same optical axis, including on non-16:9 TVs.
  const angles = () =>
    samples.map((dx) => ({
      transform:
        "skewX(" +
        Math.atan(
          ((up ? -1 : 1) * dx * innerWidth * H) / (height * innerHeight * W),
        ) +
        "rad)",
    }));
  const motion = cycle(beam, angles(), period, phase);
  if (pool)
    cycle(
      pool,
      samples.map((dx) => ({ transform: "translate3d(" + vx(dx) + ",0,0)" })),
      period,
      phase,
    );
  fixtures.push({
    x,
    y,
    up,
    color,
    resize: () => motion.effect.setKeyframes(angles()),
  });
}
for (const sign of [-1, 1]) {
  const side = sign === 1 ? 1 : 0;
  const base =
    team === 0 ? "red" : team === 1 ? "blue" : side ? "blue" : "violet";
  const light = team === 0 ? "rose" : "ice";
  const ceiling = team === null ? 123 : 93;
  fixture(
    800 + sign * 727,
    ceiling,
    false,
    light,
    310,
    -sign * 420,
    sign * 320,
    15700,
    0.12 * side,
  );
  fixture(
    800 + sign * 384,
    ceiling,
    false,
    base,
    385,
    sign * 258,
    sign * 283,
    21900,
    0.24 + 0.1 * side,
  );
  for (let j = 0; j < 3; j++) {
    const x = 800 + sign * (753 - j * 140),
      y = 722 - 40 * ((x - 800) / 800) ** 2;
    fixture(
      x,
      y,
      true,
      [base, light, "gold"][j],
      168 + j * 30,
      sign * ((j - 1) * 202 - 200),
      sign * 235,
      17300 + 1300 * j,
      0.075 * side + 0.1 * j,
    );
  }
  const wash = layer(
    "focus-wash",
    800 + sign * 634,
    75,
    640,
    765,
    (team ?? side) ? "blue" : "red",
  );
  wash.dataset.team = team ?? side;
  layer("winner-wash", 800 + sign * 634, 75, 640, 765, "gold");
  const flash = layer("cue-wash", 800 + sign * 634, 75, 520, 765, base);
  flashes.push(flash);
  // Small independent veils of haze and flecks give depth without a full-screen filter.
  const mist = layer("mist", 800 + sign * 595, 205, 482, 460, light);
  cycle(
    mist,
    [
      { transform: "translate3d(-4vw,1vh,0)", opacity: 0.24 },
      { transform: "translate3d(4vw,-5vh,0)", opacity: 0.54 },
      { transform: "translate3d(-4vw,1vh,0)", opacity: 0.24 },
    ],
    27000,
    0.5 * side,
  );
  for (let j = 0; j < 5; j++) {
    const motes = layer(
      "motes",
      800 + sign * (490 + 58 * j),
      200 + ((j * 149) % 425),
      142,
      119,
    );
    cycle(
      motes,
      [
        { transform: "translate3d(0,3vh,0)", opacity: 0 },
        { opacity: 0.65, offset: 0.32 },
        { opacity: 0.43, offset: 0.7 },
        { transform: "translate3d(" + sign * 2 + "vw,-13vh,0)", opacity: 0 },
      ],
      9800 + j * 1650,
      0.23 * j + 0.1 * side,
    );
  }
}
function resize() {
  paint(scenery, team, fixtures);
  for (const f of fixtures) f.resize();
}
let resizeTimer;
function resized() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(resize, 100);
}
function watchDensity() {
  matchMedia("(resolution: " + devicePixelRatio + "dppx)").addEventListener(
    "change",
    () => {
      resized();
      watchDensity();
    },
    { once: true },
  );
}
watchDensity();
window.addEventListener("resize", resized);
resize();

function sparks() {
  for (let i = 0; i < 64; i++) {
    const sign = i % 2 ? 1 : -1,
      x = 800 + sign * 690;
    const spark = layer("spark", x, 800, 6, 10, i % 3 ? "gold" : "cream");
    const dx = -sign * (145 + Math.random() * 550),
      rise = 370 + Math.random() * 455;
    const frames = Array.from({ length: 25 }, (_, j) => {
      const t = j / 24;
      return {
        transform:
          "translate3d(" +
          vx(dx * t) +
          "," +
          vy(4 * rise * t * (t - 1) + 130 * t) +
          ",0) rotate(" +
          t * 840 +
          "deg) rotateY(" +
          t * 1350 +
          "deg)",
        opacity: Math.min(1, (1 - t) * 5),
      };
    });
    const flight = spark.animate(frames, {
      duration: 2100 + Math.random() * 750,
      delay: Math.random() * 420,
      fill: "both",
    });
    flight.onfinish = flight.oncancel = () => spark.remove();
  }
}
function configure() {
  mode = reduced.matches ? "off" : state.motion || "full";
  document.body.dataset.motion = mode;
  const paused = mode === "off" || document.hidden;
  for (const a of loops) {
    const rate = mode === "soft" ? 0.34 : 1;
    if (a.playbackRate !== rate) {
      if (a.updatePlaybackRate) a.updatePlaybackRate(rate);
      else a.playbackRate = rate;
    }
    if (paused && a.playState !== "paused") a.pause();
    if (!paused && a.playState !== "running") a.play();
  }
  if (paused || mode === "soft") {
    for (const el of rig.querySelectorAll(".spark"))
      el.getAnimations().forEach((a) => a.cancel());
    for (const el of flashes) el.getAnimations().forEach((a) => a.cancel());
  }
}
export function lighting(s, cue = "") {
  state = s;
  document.body.dataset.look = s.phase;
  configure();
  const win = ["win", "clear", "final", "failed"].includes(cue);
  const success = win && (team === null || s.winner || s.phase === "fast");
  const focus = team === null ? s.side : s.active ? team : null;
  rig.dataset.focus = focus ?? "";
  if (success || (s.phase === "final" && (team === null || s.winner))) {
    clearTimeout(celebration);
    rig.classList.add("gold");
    celebration = setTimeout(() => {
      if (state.phase !== "final") rig.classList.remove("gold");
    }, 4800);
  } else if (["ready", "intro", "fast"].includes(s.phase))
    rig.classList.remove("gold");
  if (!moving() || document.hidden || !cue) return;
  if (success) sparks();
  const color =
    success || cue === "ding"
      ? "gold"
      : cue === "strike" || cue === "failed"
        ? "red"
        : cue === "hit"
          ? focus
            ? "blue"
            : "red"
          : null;
  if (!color || (cue === "hit" && focus == null)) return;
  flashes.forEach((el, i) => {
    el.getAnimations().forEach((a) => a.cancel());
    el.style.setProperty("--gel", palette[color]);
    const peak = cue === "hit" && team === null && i !== focus ? 0.08 : 0.7;
    el.animate(
      [{ opacity: 0 }, { opacity: peak, offset: 0.08 }, { opacity: 0 }],
      { duration: success ? 2600 : 1100, easing: "ease-out" },
    );
  });
}
export function moving() {
  return mode === "full";
}
reduced.addEventListener("change", configure);
document.addEventListener("visibilitychange", configure);
configure();
