import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const chrome = await chromium.launch({
  channel: "chrome",
  args: [
    "--enable-gpu",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
  ],
});
const wk = process.env.MIXED ? await webkit.launch() : null;
const errors = [],
  pages = [];
try {
  let code;
  for (const [i, role] of ["tv", "red", "blue"].entries()) {
    const width = i ? 1920 : 3840;
    const p = await (wk && i === 2 ? wk : chrome).newPage({
      viewport: { width, height: (width * 9) / 16 },
    });
    pages.push(p);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    p.on("websocket", (ws) => {
      if (ws.url().includes("/room/"))
        errors.push("Unexpected live room connection");
    });
    await p.addInitScript(() => {
      localStorage.feudTV = "ABCDEFGH";
      localStorage["feud-red"] = localStorage["feud-blue"] = "ABCDEFGH";
      window.cues = [];
      document.addEventListener("feud-playback", (e) =>
        window.cues.push([e.detail.key, Date.now()]),
      );
    });
    await p.goto(base + "check");
    await p.locator(".pick").nth(i).click();
    await p.locator("#rehearsal").waitFor();
    if (!i) {
      await p.waitForFunction(
        () =>
          document.querySelector("#rehearsal strong").textContent.length === 6,
      );
      code = await p.innerText("#rehearsal strong");
      if (process.env.VIDEO) {
        await p.selectOption("#effects", process.env.VIDEO);
        await p.waitForFunction(() =>
          document
            .querySelector("#effects-status")
            .textContent.includes("6/6 ready"),
        );
      }
    } else {
      if (process.env.SCORE_VIDEO) {
        await p.selectOption("#effects", "hd");
        await p.waitForFunction(() =>
          document
            .querySelector("#effects-status")
            .textContent.includes("6/6 ready"),
        );
      }
      await p.fill("#rehearsal input", code);
      await p.click("#rehearsal form button");
    }
  }
  const tv = pages[0];
  for (let i = 0; i < Number(process.env.RUNS || 1); i++) {
    await tv.click("#begin-check");
    await tv.waitForSelector(".rotor", { timeout: 12000 });
    await tv.waitForSelector("#strikes:not([hidden])");
    await Promise.all(
      pages.map((p) =>
        p.waitForFunction(
          () =>
            !document.querySelector("#takeover").hidden &&
            document.querySelector("#victory .call").textContent ===
              "Fast Money",
          null,
          { timeout: 40000 },
        ),
      ),
    );
    await tv.waitForSelector("#check-results article:nth-child(3)", {
      timeout: 52000,
    });
    if (process.env.SHOTS)
      await tv.screenshot({ path: process.env.SHOTS + "/results.jpg" });
    console.log(await tv.innerText("#check-results"));
    for (const p of pages) {
      await p.locator("#check-results article").nth(2).waitFor();
      assert(await p.isHidden("#takeover"));
      assert(
        await p.evaluate(() =>
          ["feudTV", "feud-red", "feud-blue"].every(
            (k) => localStorage[k] === "ABCDEFGH",
          ),
        ),
      );
    }
  }
  await tv.click("#begin-check");
  await tv.waitForSelector("#strikes:not([hidden])");
  await pages[2].click("#leave-check");
  for (const p of pages) {
    await p.locator("#rehearsal").waitFor();
    assert(await p.isHidden("#takeover"));
  }
  await pages[1].close();
  await tv.waitForFunction(
    () => document.querySelector("#begin-check").disabled,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Pairing, playback, reports, cancellation, disconnection and saved room isolation passed",
  );
} finally {
  await Promise.all([chrome.close(), wk?.close()]);
}
