// The set is drawn once per display size. All measurements are in stage units.
export const W = 1600,
  H = 900;
export const palette = {
  ice: "171,218,255",
  blue: "47,115,255",
  violet: "125,83,255",
  red: "255,43,69",
  rose: "255,157,175",
  gold: "255,177,51",
  cream: "255,241,186",
};
export const rgba = (c, a = 1) => "rgba(" + palette[c] + "," + a + ")";
export function paint(canvas, team, fixtures) {
  const w = innerWidth || 1,
    h = innerHeight || 1;
  const scale = Math.min(
    devicePixelRatio || 1,
    4096 / w,
    4096 / h,
    Math.sqrt(9437184 / (w * h)),
  );
  const width = Math.max(1, Math.round(w * scale)),
    height = Math.max(1, Math.round(h * scale));
  if (
    canvas.width === width &&
    canvas.height === height &&
    canvas.dataset.ready
  )
    return;
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d", { alpha: false });
  g.setTransform(width / W, 0, 0, height / H, 0, 0);
  const red = team === 0,
    accent = red ? "red" : "blue",
    tint = red ? "rose" : "ice";
  let seed = 481;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function gradient(y, end, stops) {
    const fill = g.createLinearGradient(0, y, 0, end);
    for (const [at, color] of stops) fill.addColorStop(at, color);
    return fill;
  }
  function dot(x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, 2 * Math.PI);
    g.fill();
  }
  function line(x, y, x2, y2, color, size = 1) {
    g.strokeStyle = color;
    g.lineWidth = size;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.stroke();
  }
  function glow(x, y, rx, ry, c, power) {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const light = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [r, a] of [
      [0, 1],
      [0.09, 0.82],
      [0.24, 0.46],
      [0.48, 0.16],
      [0.74, 0.04],
      [1, 0],
    ])
      light.addColorStop(r, rgba(c, power * a));
    g.fillStyle = light;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  g.fillStyle = gradient(0, H, [
    [0, red ? "#170515" : "#02051a"],
    [0.4, red ? "#610d28" : team === 1 ? "#092e87" : "#0b1552"],
    [0.72, red ? "#320619" : "#0a1347"],
    [1, "#020515"],
  ]);
  g.fillRect(0, 0, W, H);
  for (const side of [-1, 1]) {
    const x = 800 + side * 590;
    glow(x, 430, 590, 625, accent, 0.53);
    glow(x, 614, 470, 310, team === null ? "violet" : accent, 0.47);
  }
  // Recessed LED wall and narrow metallic lighting columns.
  for (let x = 6; x < W; x += 12) {
    const curve = 72 * ((x - 800) / 800) ** 2;
    for (let y = 153; y < 672; y += 12) {
      const power = 0.09 + 0.19 * (0.5 + 0.5 * Math.sin(x * 0.012 + y * 0.016));
      dot(x, y - curve, 2.9, "#03061752");
      dot(x, y - curve, 1.48, rgba(tint, power));
      dot(x - 0.35, y - curve - 0.4, 0.66, rgba(tint, power));
    }
  }
  for (const side of [-1, 1])
    for (let j = 0; j < 4; j++) {
      const x = 800 + side * (746 - 78 * j),
        top = 163 + j * 21;
      glow(x, 432, 57, 370, accent, 0.53);
      line(x, top, x, 653, "#030721bb", 16);
      line(x - 7, top, x - 7, 653, rgba(tint, 0.36), 1);
      line(x + 7, top, x + 7, 653, rgba(accent, 0.65), 1.3);
      line(x, top, x, 653, rgba(accent, 0.34), 7);
      for (let y = top + 6; y < 650; y += 16) {
        dot(x, y, 2.7, rgba(accent, 0.9));
        dot(x, y, 1.45, rgba(tint, 0.95));
      }
    }
  // A lacquered floor catches broken reflections of the curved light banks.
  g.fillStyle = gradient(651, 900, [
    [0, "#030517"],
    [0.48, red ? "#360e25" : "#101e53"],
    [1, "#020517"],
  ]);
  g.fillRect(0, 651, W, 249);
  for (let i = -16; i <= 16; i++)
    line(800 + i * 60, 683, 800 + i * 135, 900, rgba(tint, 0.1), 0.9);
  for (const y of [771, 807, 864]) line(0, y, W, y, rgba(tint, 0.095), 0.8);
  for (let x = 8; x < W; x += 18) {
    const y = 739 - 40 * ((x - 800) / 800) ** 2;
    glow(x, y + 31, 22, 100, "gold", 0.125);
    glow(x, y + 12, 47, 30, accent, 0.28);
  }
  for (let i = 0; i < 3600; i++) {
    const x = random() * W,
      y = 744 + random() * 156;
    line(x, y, x + random() * 52, y, rgba(tint, 0.012 + random() * 0.052), 0.6);
  }
  for (const [y, bend] of [
    [655, 65],
    [697, 55],
    [739, 40],
  ]) {
    const rail = (off, size, color) => {
      g.beginPath();
      g.moveTo(0, y - bend + off);
      g.quadraticCurveTo(800, y + bend + off, W, y - bend + off);
      g.strokeStyle = color;
      g.lineWidth = size;
      g.stroke();
    };
    rail(0, 38, "#020414");
    rail(-16, 7, rgba(accent, 0.65));
    rail(-16, 3, rgba(tint, 0.96));
    rail(-16, 1, "#ffffff");
    rail(-10, 1.4, rgba(accent, 0.85));
    rail(12, 3, "#844616");
    rail(11, 1, "#ffe09a");
    rail(16, 1.5, rgba(tint, 0.52));
    for (let x = 8; x < W; x += 18) {
      const yy = y - bend * ((x - 800) / 800) ** 2 + 1;
      glow(x, yy, 19, 16, "gold", 0.61);
      dot(x, yy, 3.5, "#9c591d");
      dot(x, yy, 2.65, "#ffd572");
      dot(x, yy - 0.36, 1.82, "#fffef2");
    }
  }
  for (const { x, y, color, up } of fixtures) {
    const dir = up ? 1 : -1;
    if (up) {
      glow(x, 811, 54, 152, color, 0.38);
      glow(x, 778, 96, 7, color, 0.4);
    }
    // Dark housing, luminous glass, horizontal lens flare and a tight white core.
    line(x, y + dir * 4, x, y + dir * 16, "#030518", 31);
    line(x, y + dir * 13, x, y + dir * 16, rgba(tint, 0.37), 26);
    dot(x, y, 14, "#040619");
    dot(x, y, 11, rgba(color, 0.77));
    dot(x, y, 9, "#233157");
    glow(x, y, 165, 119, color, 0.64);
    glow(x, y, 124, 4, color, 0.85);
    glow(x, y, 42, 36, color, 1);
    glow(x, y, 20, 19, "cream", 0.95);
    dot(x, y, 6.1, "#fffefa");
    glow(x, y, 85, 1.3, "cream", 0.95);
  }
  canvas.dataset.ready = "true";
}

// Bake the translucent light and its falloff into one texture. The old
// masked conic gradient could need a separate render surface per beam.
// Only the soft light is sampled here. The set, lettering and cards keep
// the display's native pixel density.
export function paintBeam(canvas, color, aspect) {
  if (canvas.dataset.aspect === String(aspect)) return;
  canvas.dataset.aspect = String(aspect);
  canvas.width = 384;
  canvas.height = 768;
  const g = canvas.getContext("2d");
  g.scale(canvas.width / aspect, canvas.height);
  const cone = g.createConicGradient((70 * Math.PI) / 180, aspect / 2, -0.02);
  for (const [angle, alpha] of [
    [9, 0],
    [11, 0.018],
    [13, 0.07],
    [14, 0.14],
    [15.2, 0.2],
    [16, 0.29],
    [16.6, 0.26],
    [17.8, 0.34],
    [18.2, 0.33],
    [19.7, 0.42],
    [20, 0.46],
    [21.2, 0.35],
    [22.5, 0.31],
    [23.1, 0.32],
    [24, 0.26],
    [25.3, 0.12],
    [27.4, 0.045],
    [31, 0],
  ])
    cone.addColorStop(angle / 360, rgba(color, alpha));
  g.fillStyle = cone;
  g.fillRect(0, 0, aspect, 1);
  const falloff = g.createLinearGradient(0, 0, 0, 1);
  for (const [position, alpha] of [
    [0, 1],
    [0.22, 0.7],
    [0.56, 0.41],
    [0.82, 0.14],
    [1, 0],
  ])
    falloff.addColorStop(position, "rgba(0,0,0," + alpha + ")");
  g.globalCompositeOperation = "destination-in";
  g.fillStyle = falloff;
  g.fillRect(0, 0, aspect, 1);
}

// These soft pools and haze drift continuously. Bake the elliptical
// gradients and floor mask together so the moving layer is a single texture.
export function paintGlow(canvas, color, floor) {
  canvas.width = 512;
  canvas.height = floor ? 208 : 488;
  const g = canvas.getContext("2d");
  function spot(x, y, rx, ry, alpha) {
    g.save();
    g.translate(canvas.width * x, canvas.height * y);
    g.scale(canvas.width * rx, canvas.height * ry);
    const light = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    light.addColorStop(0, rgba(color, alpha));
    light.addColorStop(1, rgba(color, 0));
    g.fillStyle = light;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  if (floor) {
    spot(0.5, 0.22, 0.28, 0.9, 0.36);
    spot(0.5, 0.23, 0.47, 0.1, 0.66);
    const mask = g.createLinearGradient(0, 0, 0, canvas.height);
    for (const [pos, c] of [
      [0, "transparent"],
      [0.14, "black"],
      [0.8, "black"],
      [1, "transparent"],
    ])
      mask.addColorStop(pos, c);
    g.globalCompositeOperation = "destination-in";
    g.fillStyle = mask;
    g.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    // CSS farthest-corner ellipses, with the original fade stops.
    spot(0.3, 0.35, 0.7 * Math.SQRT2 * 0.37, 0.65 * Math.SQRT2 * 0.37, 0.14);
    spot(0.55, 0.55, 0.55 * Math.SQRT2 * 0.62, 0.55 * Math.SQRT2 * 0.62, 0.23);
  }
}
