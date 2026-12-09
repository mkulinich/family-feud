import { settle } from "./motion.js";
import { enableMeterKey } from "./display-meter.js";
import { impact, stopMotion } from "./impact.js";
import { paint, paintBeam, W, H, palette } from "./scenery.js";

enableMeterKey();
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
// A wash is a smooth radial falloff. Share a small alpha texture per
// color across fixtures, instead of painting multi-megapixel gradients
// whenever a buzzer or answer changes the gel on all three screens.
const gels = new Map();
function gel(color) {
  if (!gels.has(color)) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d"),
      gradient = g.createRadialGradient(128, 128, 0, 128, 128, 127);
    gradient.addColorStop(0, "rgba(" + palette[color] + ",.66)");
    gradient.addColorStop(1, "rgba(" + palette[color] + ",0)");
    g.fillStyle = gradient;
    g.fillRect(0, 0, 256, 256);
    gels.set(color, c);
  }
  return gels.get(color);
}
function layer(name, x, y, w, h, color) {
  const wash = name.endsWith("-wash");
  const el = document.createElement(wash ? "canvas" : "div");
  if (wash) {
    const texture = gel(color);
    el.width = texture.width;
    el.height = texture.height;
    el.getContext("2d").drawImage(texture, 0, 0);
  }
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
  const cone = document.createElement("canvas");
  beam.append(cone);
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
          ((up ? -1 : 1) * dx * Math.max(1, innerWidth) * H) /
            (height * Math.max(1, innerHeight) * W),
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
    resize: () => {
      motion.effect.setKeyframes(angles());
      // Floor fixtures have a narrower fan from the same lens.
      paintBeam(
        cone,
        color,
        ((up ? 2 : 1) * spread * Math.max(1, innerWidth) * H) /
          (height * Math.max(1, innerHeight) * W),
      );
    },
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
  for (const color of ["gold", "red", "blue"]) {
    if (team !== null && color !== "gold" && color !== base) continue;
    const el = layer("cue-wash", 800 + sign * 634, 75, 520, 765, color);
    flashes.push({ el, color, side });
  }
  // Small independent veils of haze and flecks give depth without a full-screen filter.
  const mist = layer("mist", 800 + sign * 595, 205, 482, 460, light);
  cycle(
    mist,
    [
      {
        transform: "translate3d(-4vw,1vh,0)",
        opacity: 0.24,
        easing: "ease-in-out",
      },
      {
        transform: "translate3d(4vw,-5vh,0)",
        opacity: 0.54,
        easing: "ease-in-out",
      },
      {
        transform: "translate3d(-4vw,1vh,0)",
        opacity: 0.24,
        easing: "ease-in-out",
      },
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
    settle();
    stopMotion();
    for (const { el } of flashes) el.getAnimations().forEach((a) => a.cancel());
  }
}
export function lighting(s, cue = "") {
  const previous = state;
  state = s;
  document.body.dataset.look = s.phase;
  if (previous.motion !== s.motion) configure();
  impact(s, cue, team, previous);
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
  if (success || cue === "strike" || cue === "failed") return;
  const color =
    cue === "ding" ? "gold" : cue === "hit" ? (focus ? "blue" : "red") : null;
  if (!color || (cue === "hit" && focus == null)) return;
  flashes.forEach(({ el, color: gelColor, side: i }) => {
    el.getAnimations().forEach((a) => a.cancel());
    if (gelColor !== color) return;
    const peak = cue === "hit" && team === null && i !== focus ? 0.08 : 0.7;
    el.animate(
      [{ opacity: 0 }, { opacity: peak, offset: 0.08 }, { opacity: 0 }],
      { duration: 1100, easing: "ease-out" },
    );
  });
}
export function moving() {
  return mode === "full";
}
reduced.addEventListener("change", configure);
document.addEventListener("visibilitychange", configure);
configure();
