// Draw light through haze in a shared 16:9 stage space. Cache all textures;
// only the moving fixtures, reflections and motes are composited each frame.
import { now } from "./link.js";
const W = 1600,
  H = 900,
  pi = Math.PI,
  sin = Math.sin,
  cos = Math.cos;
const role = location.pathname.split("/")[2],
  team = role === "red" ? 0 : role === "blue" ? 1 : null;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const colors = {
  ice: [127, 197, 255],
  blue: [47, 104, 255],
  violet: [133, 74, 255],
  red: [255, 38, 70],
  rose: [255, 118, 128],
  gold: [255, 175, 50],
  cream: [255, 232, 158],
};
const rgb = (c, a = 1) => "rgba(" + colors[c].join(",") + "," + a + ")";
function surface(w, h) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  return el.getContext("2d");
}
const ctx = surface(1280, 720);
ctx.canvas.id = "lights";
ctx.canvas.setAttribute("aria-hidden", "true");
document.body.prepend(ctx.canvas);
ctx.scale(ctx.canvas.width / W, ctx.canvas.height / H);
document.body.classList.add("lit");
const cache = new Map();
function sprite(c, beam = false) {
  const k = c + beam;
  if (cache.has(k)) return cache.get(k);
  const w = beam ? 192 : 128,
    h = beam ? 512 : 128,
    g = surface(w, h),
    pixels = g.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = ((x + 0.5) / w) * 2 - 1,
        v = (y + 0.5) / h;
      let a;
      if (beam) {
        const d = u / (0.04 + v),
          edge = Math.max(0, 1 - Math.abs(d));
        // Narrow central shaft, feathered penumbra and faint lens striations.
        a =
          (0.28 * Math.exp(-d * d * 4) +
            0.52 * Math.min(1, edge * 3.7) +
            0.16 * Math.exp(-d * d * 36)) *
          (1 + 0.045 * sin(d * 45) + 0.026 * cos(d * 81)) *
          Math.pow(1 - v, 1.28);
      } else {
        const r = Math.hypot(u, v * 2 - 1);
        a = Math.max(0, 1 - r) ** 3;
      }
      const i = 4 * (y * w + x);
      pixels.data.set(colors[c], i);
      pixels.data[i + 3] = Math.min(255, 255 * a);
    }
  g.putImageData(pixels, 0, 0);
  cache.set(k, g.canvas);
  return g.canvas;
}
function glow(g, c, x, y, rx, ry, a) {
  g.globalAlpha = Math.min(1, Math.max(0, a));
  g.drawImage(sprite(c), x - rx, y - ry, 2 * rx, 2 * ry);
}
function dot(g, x, y, r, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, pi * 2);
  g.fill();
}
function line(g, x, y, X, Y, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(X, Y);
  g.stroke();
}
let seed = 481;
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const accent = team === 0 ? "red" : "blue",
  tint = team === 0 ? "rose" : "ice";
const set = surface(W, H);
function scenery() {
  const grad = set.createLinearGradient(0, 0, 0, H);
  const stops =
    team === 0
      ? ["#24051b", "#93142f", "#54091e", "#130616"]
      : team === 1
        ? ["#050e35", "#104aa9", "#092671", "#04071e"]
        : ["#03061d", "#101854", "#121d62", "#030617"];
  [0, 0.43, 0.76, 1].forEach((y, i) => grad.addColorStop(y, stops[i]));
  set.fillStyle = grad;
  set.fillRect(0, 0, W, H);
  // Curved banks of pin lights behind the contestants.
  for (let x = 6; x < W; x += 12) {
    const curve = 72 * ((x - 800) / 800) ** 2;
    for (let y = 145; y < 684; y += 12) {
      const power = (0.5 + 0.5 * sin(x * 0.013 + y * 0.017)) * 0.22 + 0.055;
      dot(set, x, y - curve, 1.7, rgb(tint, power));
    }
  }
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = 800 + sign * (745 - 74 * j),
        top = 167 + j * 19,
        bot = 629 + j * 8;
      line(set, x, top, x, bot, rgb(accent, 0.24), 19);
      line(set, x, top, x, bot, rgb(tint, 0.26), 2);
      for (let y = top; y < bot; y += 19) dot(set, x, y, 2.2, rgb(tint, 0.54));
    }
  }
  // Three concentric risers and their warm practical bulbs.
  for (const [y, bend] of [
    [655, 65],
    [697, 55],
    [739, 40],
  ]) {
    for (const [off, width, col] of [
      [0, 33, "#03061c"],
      [-15, 4, rgb(tint, 0.85)],
      [-10, 2, rgb(accent)],
      [14, 2, "#ac651e"],
    ]) {
      set.beginPath();
      set.moveTo(0, y - bend + off);
      set.quadraticCurveTo(800, y + bend + off, W, y - bend + off);
      set.lineWidth = width;
      set.strokeStyle = col;
      set.stroke();
    }
    for (let x = 8; x < W; x += 18) {
      const yy = y - bend * ((x - 800) / 800) ** 2 + 3;
      glow(set, "gold", x, yy, 19, 16, 0.63);
      set.globalAlpha = 1;
      dot(set, x, yy, 2.8, "#ffe2a0");
    }
  }
  // Glossy floor, with perspective seams and fine horizontal reflections.
  set.globalAlpha = 1;
  for (let i = -14; i <= 14; i++)
    line(set, 800 + i * 84, 752, 800 + i * 142, 900, rgb(tint, 0.12), 1);
  for (let i = 0; i < 1400; i++) {
    const x = rand() * W,
      y = 760 + rand() * 140;
    line(set, x, y, x + rand() * 58, y, rgb(tint, 0.016 + rand() * 0.06), 1);
  }
  for (const x of [68, 260, 1340, 1532]) {
    glow(set, accent, x, 789, 290, 170, 0.64);
    glow(set, "gold", x, 779, 95, 9, 0.5);
  }
}
scenery();
const dust = Array.from({ length: 145 }, () => [
  rand(),
  rand(),
  rand(),
  rand(),
]);
const haze = surface(530, 240);
for (let i = 0; i < 630; i++)
  glow(
    haze,
    tint,
    rand() * 530,
    rand() * 240,
    20 + rand() * 80,
    8 + rand() * 40,
    0.012 + rand() * 0.026,
  );
function shaft(x, y, dx, dy, width, c, a) {
  const length = Math.hypot(dx, dy);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(-dx, dy));
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(sprite(c, true), -width, 0, width * 2, length);
  ctx.restore();
}
function lamp(x, y, c, power) {
  glow(ctx, c, x, y, 132, 113, power * 0.8);
  glow(ctx, c, x, y, 102, 5, power * 0.85);
  glow(ctx, "cream", x, y, 31, 25, power);
  ctx.globalAlpha = Math.min(1, power);
  dot(ctx, x, y, 6, "#fffcea");
}
let state = { phase: "intro" },
  event = "",
  start = -1e6,
  mode = "full",
  frame = 0,
  last = -1e6;
function draw() {
  const seconds = now() / 1000,
    still = mode === "off",
    gentle = mode === "soft";
  const t = still ? 3.7 : seconds * (gentle ? 0.32 : 1),
    age = still ? 100 : Math.max(0, seconds - start);
  const win = ["win", "clear", "final", "failed"].includes(event),
    success = win && (team === null || state.winner || state.phase === "fast");
  const hit = event === "hit",
    miss = event === "strike" || (event === "failed" && age < 0.65);
  const pulse = Math.max(0, 1 - age / (success ? 4.8 : hit ? 2.2 : 1.25)) ** 2;
  const focus = team === null ? state.side : state.active ? team : null;
  const gold =
    (state.phase === "final" && (team === null || state.winner)) ||
    (success && age < 4.8);
  const mood =
    state.phase === "armed"
      ? 1.17
      : state.phase === "survey"
        ? 0.63
        : state.phase === "fast"
          ? 0.84
          : 1;
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(set.canvas, 0, 0);
  ctx.globalCompositeOperation = "lighter";
  const power = (gentle ? 0.52 : 1) * mood;
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 0 : 1,
      own = focus === (team ?? side),
      boost = own ? 1.17 : 1;
    const base = team === null ? (side ? "blue" : "violet") : accent;
    const wash = gold ? "gold" : own ? (focus ? "blue" : "red") : base;
    const light = gold ? "cream" : team === 0 ? "rose" : "ice";
    const pan = sin(t * 0.47 + side * 0.67),
      swing = cos(t * 0.32 + side * 0.65);
    glow(ctx, wash, 800 + sign * (560 + 95 * pan), 500, 720, 690, 0.42 * boost);
    // Ceiling spots travel in opposing arcs. Track their moving pools on the floor.
    for (let j = 0; j < 2; j++) {
      const x = 800 + sign * (727 - 343 * j),
        y = team === null ? 117 : 89;
      const target =
        800 + sign * ((j ? 640 : 300) + (j ? 310 * swing : 345 * pan));
      const dx = target - x,
        dy = 770 - y,
        c = j ? base : light;
      shaft(
        x,
        y,
        dx * 1.36,
        dy * 1.36,
        j ? 166 : 133,
        c,
        power * boost * (j ? 0.68 : 0.54),
      );
      glow(ctx, c, target, 783, 224, 23, power * 0.51);
      glow(ctx, c, target, 831, 110, 150, power * 0.32);
      lamp(x, y, c, 0.94);
    }
    // Moving heads on the stage apron fan upward, leaving the middle clear for text.
    for (let j = 0; j < 3; j++) {
      const x = 800 + sign * (753 - j * 140),
        y = 741 - 40 * ((x - 800) / 800) ** 2 - 19;
      const aim =
        sign *
        ((j - 1) * 235 -
          232 +
          285 * sin(t * 0.39 + j * 0.58 + side * 0.47) +
          pulse * (j - 1) * 160);
      const c = gold
        ? j === 1
          ? "gold"
          : "cream"
        : j === 1
          ? light
          : j === 2
            ? "gold"
            : base;
      shaft(
        x,
        y,
        aim,
        -825,
        70 + j * 17,
        c,
        power * boost * (j === 2 ? 0.37 : 0.71),
      );
      lamp(x, y, c, 1);
      glow(ctx, c, x, 812, 46, 146, power * 0.52);
    }
    for (let j = 0; j < 3; j++) {
      const x = 800 + sign * (400 + 370 * sin(t * 0.61 + j * 1.75)),
        y = [655, 697, 739][j] - [65, 55, 40][j] * ((x - 800) / 800) ** 2;
      glow(ctx, "gold", x, y, 128, 25, 0.76 * power);
    }
    if (pulse > 0) {
      const cueColor = miss ? "red" : hit ? (focus ? "blue" : "red") : "gold";
      const strength = (hit && !own) || (win && !success) ? 0.16 : 1;
      glow(
        ctx,
        cueColor,
        800 + sign * 650,
        475,
        700,
        770,
        pulse * strength * power,
      );
      if (!miss)
        shaft(
          800 + sign * 575,
          740,
          sign * (-900 + age * 460),
          -1070,
          170,
          success ? "cream" : cueColor,
          pulse * strength * power,
        );
    }
  }
  ctx.globalAlpha = 0.38 * power;
  ctx.drawImage(
    haze.canvas,
    -210 + 135 * sin(t * 0.12),
    155 + 55 * sin(t * 0.21),
    2020,
    560,
  );
  for (const [a, b, c, d] of dust) {
    const x = (a * W + t * (4 + c * 7)) % W,
      y = 740 - ((b * 650 + t * (6 + d * 9)) % 650);
    ctx.globalAlpha =
      power *
      0.56 *
      (0.5 + 0.5 * sin(t * (1 + c) + a * 31)) *
      sin((pi * (740 - y)) / 650);
    dot(ctx, x, y, 0.6 + d * 1.6, c > 0.45 ? "#ffe4a7" : "#c9e6ff");
  }
  if (success && !gentle && age < 4.8) {
    for (const [a, b, c, d] of dust) {
      const f = age - b * 0.65;
      if (f < 0) continue;
      const x =
          (a < 0.5 ? 100 : 1500) + (a < 0.5 ? 1 : -1) * (90 + 480 * c) * f,
        y = 820 - (530 + 490 * d) * f + 285 * f * f;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - age / 4.8);
      ctx.translate(x, y);
      ctx.rotate(f * 5 + a * 4);
      ctx.fillStyle = c > 0.5 ? "#fff3a8" : "#ffb94c";
      ctx.fillRect(-4, -6, 8, 12 * cos(f * 6 + d));
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}
function loop(ms) {
  if (ms - last >= 32) {
    draw();
    last = ms;
  }
  frame = requestAnimationFrame(loop);
}
function configure() {
  mode = reduced.matches ? "off" : state.motion || "full";
  document.body.dataset.motion = mode;
  cancelAnimationFrame(frame);
  draw();
  if (mode !== "off" && !document.hidden) frame = requestAnimationFrame(loop);
}
export function lighting(s, cue = "") {
  state = s;
  if (cue) {
    event = cue;
    start = now() / 1000;
  }
  document.body.dataset.look = s.phase;
  configure();
}
export function moving() {
  return mode === "full";
}
reduced.addEventListener("change", configure);
document.addEventListener("visibilitychange", configure);
configure();
