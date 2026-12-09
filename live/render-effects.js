// Render the real layer choreography at exact frame times, without live text.
// Run with the local display server up. Supply an empty scratch directory.
import { chromium } from "playwright";
import { mkdir, writeFile, access } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
const temp = resolve(process.argv[2]),
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-gpu"],
  });
try {
  const page = await browser.newPage({
    viewport: { width: 3840, height: 2160 },
  });
  const cdp = await page.context().newCDPSession(page);
  await page.goto(
    (process.env.BASE || "http://localhost:8797/familyfeud/") +
      "listen/display.html?effects=layers",
  );
  await page.addStyleTag({
    content:
      "body > :not(.show-plate,#takeover),#takeover :is(.call,.champ,.prize){visibility:hidden!important}",
  });
  await page.evaluate(async () => {
    document.body.dataset.motion = "full";
    window.fx = await import("../impact.js");
    await fx.ready;
    window.setTimeout = () => 0;
  });
  for (const [key, ms] of Object.entries({
    strike1: 1630,
    strike2: 1630,
    strike3: 1630,
    failed: 1050,
    win: 3100,
    final: 4800,
  })) {
    const dir = temp + "/" + key;
    await mkdir(dir, { recursive: true });
    await page.evaluate((key) => {
      fx.impact(
        {
          phase: "play",
          strikes: Number(key.at(-1)),
          winner: 0,
          names: ["Team"],
          scores: [220],
          pot: 80,
        },
        key.startsWith("strike") ? "strike" : key,
        null,
      );
      window.moves = document.getAnimations().filter((a) => {
        if (a.effect.target.matches(".show-plate")) {
          a.cancel();
          return false;
        }
        a.pause();
        return true;
      });
    }, key);
    for (let i = 0; i < Math.ceil(ms * 0.06); i++) {
      const file = dir + "/" + String(i).padStart(4, "0") + ".jpg";
      if (
        await access(file).then(
          () => true,
          () => false,
        )
      )
        continue;
      await page.evaluate(
        (t) => {
          for (const a of moves) a.currentTime = t;
          document.body.offsetWidth;
        },
        (i * 1000) / 60,
      );
      const { data } = await cdp.send("Page.captureScreenshot", {
        format: "jpeg",
        quality: 97,
        fromSurface: true,
        optimizeForSpeed: true,
      });
      await writeFile(file, Buffer.from(data, "base64"));
    }
    for (const [h, rate, level] of [
      [1080, "10M", "4.2"],
      [2160, "32M", "5.2"],
    ]) {
      console.log(key, h);
      execFileSync(
        "ffmpeg",
        [
          "-loglevel",
          "error",
          "-y",
          "-framerate",
          "60",
          "-i",
          dir + "/%04d.jpg",
          "-vf",
          "scale=-2:" +
            h +
            ":flags=lanczos:out_color_matrix=bt709,format=yuv420p",
          "-c:v",
          "libx264",
          "-preset",
          "fast",
          "-crf",
          "18",
          "-maxrate",
          rate,
          "-bufsize",
          rate,
          "-profile:v",
          "high",
          "-level:v",
          level,
          "-colorspace",
          "bt709",
          "-color_primaries",
          "bt709",
          "-color_trc",
          "bt709",
          "-g",
          "60",
          "-an",
          "-movflags",
          "+faststart",
          temp + "/" + key + "-" + h + ".mp4",
        ],
        { stdio: "inherit" },
      );
    }
  }
} finally {
  await browser.close();
}
