// Offline artwork for the TV. Bake light, reflections, bevels and fine detail
// once. The live show only moves these plates and the actual team typography.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
const out = new URL("./assets/show/", import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  const art = await page.evaluate(() => {
    const images = {},
      c = document.createElement("canvas"),
      g = c.getContext("2d");
    let seed = 731;
    const rand = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    function start(w, h, k = 2) {
      c.width = w * k;
      c.height = h * k;
      g.scale(k, k);
    }
    function save(name) {
      images[name] = c.toDataURL("image/webp", 0.94).split(",")[1];
    }
    function grad(x, y, a, b, colors) {
      const v = g.createLinearGradient(x, y, a, b);
      colors.forEach((s, i) => v.addColorStop(i / (colors.length - 1), s));
      return v;
    }
    function fill(color, x = 0, y = 0, w = 1920, h = 1080) {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    }
    function glow(x, y, w, h, color) {
      g.save();
      g.translate(x, y);
      g.scale(w, h);
      const v = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      v.addColorStop(0, color);
      v.addColorStop(
        0.27,
        color.slice(0, 7) +
          Math.round(parseInt(color.slice(7) || "ff", 16) * 0.46)
            .toString(16)
            .padStart(2, "0"),
      );
      v.addColorStop(1, color.slice(0, 7) + "00");
      fill(v, -1, -1, 2, 2);
      g.restore();
    }
    function star(x, y, r, tint) {
      glow(x, y, r * 1.6, r * 0.5, tint + "95");
      glow(x, y, r * 2, r * 0.026, "#fff8d2");
      glow(x, y, r * 0.03, r * 0.47, "#ffffff");
      glow(x, y, r * 0.17, r * 0.13, "#ffffff");
    }
    function path(d, color, stroke, width) {
      const p = new Path2D(d);
      if (color) {
        g.fillStyle = color;
        g.fill(p);
      }
      if (stroke) {
        g.strokeStyle = stroke;
        g.lineWidth = width;
        g.stroke(p);
      }
    }
    const gold = [
        "#fffde1",
        "#ffdc68",
        "#a05109",
        "#fffbc2",
        "#ffbc32",
        "#8a4005",
        "#ffe68b",
      ],
      chrome = [
        "#ffede3",
        "#c47876",
        "#46152b",
        "#fff8ee",
        "#f98a75",
        "#6c0b1d",
        "#ffb391",
      ];
    for (const win of [false, true]) {
      start(1920, 1080);
      const hot = win ? "#ffb42f" : "#ff162f",
        light = win ? "#fff2ac" : "#ff8f69",
        cool = win ? "#175aff" : "#dc0025";
      fill(
        grad(
          0,
          0,
          0,
          1080,
          win
            ? ["#071039", "#092562", "#030a28", "#02041a"]
            : ["#1e0018", "#670417", "#240016", "#080114"],
        ),
      );
      glow(960, 410, 960, 710, win ? "#166bff83" : "#ff162676");
      for (const side of [-1, 1]) {
        g.save();
        g.translate(960, 0);
        g.scale(side, 1);
        glow(815, 560, 470, 730, cool + "c0");
        // Receding illuminated ribs and the reflection below the stage lip.
        for (let i = 0; i < 8; i++) {
          const x = 285 + i * 116;
          const d = win
            ? "M" + x + " -60 L" + (x + 310) + " 813"
            : "M" + (x + 250) + " -60 L" + x + " 485 L" + (x + 205) + " 813";
          path(d, null, "#02041c60", 78);
          path(d, null, cool + "38", 27);
          path(d, null, hot + "85", 7);
          path(d, null, light, 1.6);
        }
        for (let i = 0; i < 135; i++) {
          const x = rand() * 1050,
            y = rand() * 815,
            a = Math.atan2(y - 480, x + 20);
          g.save();
          g.translate(x, y);
          g.rotate(a);
          fill(
            grad(0, 0, 200, 0, [hot + "00", light + "60", hot + "00"]),
            0,
            0,
            200,
            rand() * 2,
          );
          g.restore();
        }
        if (win) {
          for (let j = 0; j < 3; j++) {
            const x = 470 + j * 208;
            path(
              "M" + x + " 53 L" + (x - 530) + " 820 L" + (x - 140) + " 820 Z",
              grad(x, 55, x - 310, 755, ["#fffad877", "#4c89ff00"]),
            );
            star(x, 53, 82, light);
          }
        }
        // Curved LED banks climb toward the edges of the arena.
        for (let i = 0; i < 118; i++) {
          const x = i * 8.25,
            y = 786 - 153 * (x / 960) ** 2;
          for (let row = 0; row < 6; row++) {
            g.globalAlpha =
              (0.09 + 0.87 * (x / 960) ** 2) * (0.48 + 0.52 * rand());
            fill(
              row === 0 || row === 5 ? light : hot,
              x,
              y + row * 7,
              4.1,
              3.5,
            );
          }
        }
        g.globalAlpha = 1;
        fill(grad(0, 818, 0, 1080, ["#05051c", "#03031600"]), 0, 818, 960, 262);
        for (let i = 0; i < 31; i++)
          path("M0 818 L" + i * 110 + " 1080", null, hot + "45", 1.5);
        for (let i = 0; i < 8; i++)
          fill(hot + "39", 0, 818 + 4 * i * i, 960, 1.5);
        for (let i = 0; i < 4; i++) {
          const x = 510 + i * 142;
          glow(x, 818, 190, 85, hot + "b5");
          star(x, 818, 56 + i * 14, light);
          glow(x, 934, 42, 135, hot + "51");
          glow(x, 880, 9, 64, light + "60");
        }
        glow(810, 520, 340, 98, hot + "7a");
        star(816, 521, 103, light);
        g.restore();
      }
      glow(960, 566, 838, 427, win ? "#020622ef" : "#120015d9");
      glow(960, 939, 530, 92, hot + "44");
      for (let i = 0; i < 1100; i++) {
        const x = rand() * 1920,
          y = rand() * 1040,
          r = rand() ** 4 * 2.5 + 0.42;
        fill(light + "b0", x, y, r, r);
        if (r > 2.7) glow(x, y, 12, 12, hot + "97");
      }
      save(win ? "arena" : "impact");
    }
    // Enamel and machined metal, with separate faces for the bevels.
    start(800, 800);
    function box(m, r, color, dy = 0) {
      g.beginPath();
      g.roundRect(m, m + dy, 800 - 2 * m, 800 - 2 * m, r);
      g.fillStyle = color;
      g.fill();
    }
    box(24, 87, "#120014", 15);
    box(23, 87, grad(0, 0, 120, 800, chrome));
    box(28, 82, "#5d0010");
    box(
      34,
      77,
      grad(100, 0, 660, 800, [
        "#fff69c",
        "#ff3115",
        "#98001b",
        "#ff6052",
        "#ff0a19",
      ]),
    );
    box(47, 68, "#ffccc1");
    box(50, 65, "#500012");
    box(
      60,
      57,
      grad(60, 60, 670, 740, ["#5a0a28", "#17041a", "#040416", "#270015"]),
    );
    for (let j = 0; j < 48; j++)
      for (let i = 0; i < 48; i++)
        fill("#ff677422", 85 + i * 13, 85 + j * 13, 3, 3);
    const cross =
      "M108 120 H300 L400 279 L500 120 H692 L506 390 L700 680 H500 L400 517 L300 680 H100 L294 390 Z";
    g.lineJoin = "round";
    g.shadowColor = "#ff001d";
    g.shadowBlur = 72;
    path(cross, "#dd0020");
    g.shadowBlur = 0;
    for (let i = 17; i >= 0; i--) {
      g.save();
      g.translate(0, i);
      path(cross, "#660011", i ? "#610018" : "#ffddd1", i ? 9 : 8);
      g.restore();
    }
    path(
      cross,
      grad(0, 120, 0, 682, [
        "#ffba66",
        "#ff351f",
        "#f8000f",
        "#ff1021",
        "#a80011",
      ]),
      grad(0, 119, 170, 680, [
        "#ffffff",
        "#ffb192",
        "#b50016",
        "#ff6050",
        "#7a000e",
      ]),
      5,
    );
    const facets = [
      ["M108 120 H300 L288 144 H153 Z", "#ffe6ba"],
      ["M500 120 H692 L647 144 H512 Z", "#ffe6ba"],
      ["M108 120 L294 390 L322 390 L153 144 Z", "#ff7c4a"],
      ["M692 120 L506 390 L478 390 L647 144 Z", "#980012"],
      ["M300 120 L400 279 L400 324 L288 144 Z", "#a40012"],
      ["M500 120 L400 279 L400 324 L512 144 Z", "#ff854e"],
      ["M294 390 L100 680 L145 656 L322 390 Z", "#ff895b"],
      ["M506 390 L700 680 L655 656 L478 390 Z", "#9d0016"],
      ["M100 680 H300 L288 656 H145 Z", "#83000f"],
      ["M700 680 H500 L512 656 H655 Z", "#83000f"],
      ["M400 517 L300 680 L288 656 L400 470 Z", "#a60013"],
      ["M400 517 L500 680 L512 656 L400 470 Z", "#ff5331"],
    ];
    for (const [d, color] of facets) path(d, color);
    g.save();
    g.clip(new Path2D(cross));
    path(
      "M0 0H800V223Q390 410 0 343Z",
      grad(0, 80, 0, 355, ["#ffffff05", "#ffffff34"]),
    );
    g.restore();
    star(233, 121, 79, "#ff9452");
    star(604, 676, 55, "#ff5330");
    star(707, 38, 57, "#ffab7e");
    save("cross");
    start(600, 320);
    const crown = "M75 68 L200 158 L300 23 L400 158 L525 68 L478 235 H122 Z";
    const metal = grad(65, 0, 535, 220, gold);
    path(crown, metal, "#ffefae", 5);
    path("M75 68 L244 212 L122 235 Z", "#b56410");
    path("M525 68 L356 212 L478 235 Z", "#ffdf6a");
    path("M300 23 L300 217 L200 158 Z", "#fff0a3");
    path("M300 23 L300 217 L400 158 Z", "#d78516");
    path("M122 235 L200 158 L300 217 L400 158 L478 235 Z", metal);
    path("M124 253 H476 L468 287 H132 Z", metal, "#ffe999", 4);
    path("M300 114 L325 151 L300 188 L275 151 Z", "#15244b", "#fff1b3", 4);
    star(302, 26, 57, "#ffd45f");
    star(459, 254, 64, "#ffe668");
    save("crown");
    start(480, 840);
    for (let i = 0; i < 128; i++) {
      g.save();
      g.translate(18 + rand() * 444, 18 + rand() * 804);
      g.rotate(rand() * 6);
      const w = 2 + rand() ** 3 * 10;
      fill(
        grad(0, 0, w, w * 2, i % 6 ? gold : ["#83caff", "#fff", "#5085ff"]),
        0,
        0,
        w,
        w * (0.3 + rand() * 2),
      );
      g.restore();
    }
    save("foil");
    return images;
  });
  for (const [key, data] of Object.entries(art))
    writeFileSync(new URL(key + ".webp", out), Buffer.from(data, "base64"));
} finally {
  await browser.close();
}
