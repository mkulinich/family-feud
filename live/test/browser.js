import { chromium, webkit, devices } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const tvBrowser = await chromium.launch(
    process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {},
  ),
  ipad = await webkit.launch();
const errors = [];
try {
  const h = await ipad.newPage({ ...devices["iPad Pro 11 landscape"] }),
    tv = await tvBrowser.newPage({ viewport: { width: 1440, height: 810 } });
  for (const p of [h, tv]) {
    p.setDefaultTimeout(9500);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 140));
    });
  }
  await tv.addInitScript(() => {
    window.sounds = 0;
    const old = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      window.sounds++;
      return old.apply(this, a);
    };
  });
  const click = async (name) =>
      h.getByRole("button", { name, exact: true }).click(),
    action = async (t, v) =>
      h
        .locator(
          '[data-act="' +
            t +
            '"]' +
            (v === undefined ? "" : '[data-v="' + v + '"]'),
        )
        .first()
        .click();
  await h.goto(base + "host/");
  await click("Create a game");
  await h.locator("#console").waitFor({ state: "visible" });
  const id = await h.locator("#big").textContent();
  await click("Done");
  await tv.goto(base);
  await tv.fill("#code", id);
  await tv.click("#join button");
  await tv.locator("#audio-gate").waitFor({ state: "hidden" });
  await tv.waitForFunction(() => window.sounds > 0);
  console.log("Paired, theme started");
  await tv.screenshot({ path: "/tmp/feud-intro.png" });
  await click("Start round 1");
  await click("Show question on TV");
  await click("Arm buzzers");
  await tv.waitForFunction(() =>
    document.querySelector("#brand").textContent.includes("Buzzers live"),
  );
  await tv.keyboard.press("2");
  await tv.keyboard.press("1");
  await h.getByText("Blue answers first").waitFor();
  await action("pick", 1);
  assert(!(await tv.locator("#board").innerText()).includes("Stove"));
  await action("reveal");
  await h.getByText("Red answers next").waitFor();
  await action("pick", 0);
  await action("reveal");
  await action("play", 0);
  await tv.waitForFunction(() =>
    document.querySelector("#brand").textContent.includes("Red plays"),
  );
  await tv.waitForTimeout(600);
  await tv.screenshot({ path: "/tmp/feud-tv.png" });
  await h.screenshot({ path: "/tmp/feud-host.png" });
  for (let i = 1; i <= 3; i++) {
    await action("miss");
    await h
      .getByText(i === 3 ? "Blue can steal" : i + " of 3 strikes", {
        exact: true,
      })
      .waitFor();
  }
  const steal = await h.innerText("#spoken");
  assert.match(steal, /Blue/);
  assert.match(steal, /60 points/);
  await action("miss");
  await h.getByText("Red wins 60 points").waitFor();
  assert.match(await h.innerText("#spoken"), /Red/);
  await action("undo");
  await h.getByText("Blue can steal", { exact: true }).waitFor();
  assert.equal(await h.innerText("#spoken"), steal);
  await action("pick", 2);
  await action("reveal");
  await h.getByText("Blue wins 74 points").waitFor();
  assert.match(await h.innerText("#spoken"), /74 points/);
  await action("rest");
  await tv.waitForFunction(
    () => document.querySelectorAll(".revealed").length === 6,
  );
  await tv.reload();
  await tv.click("#join button");
  await tv.waitForFunction(
    () => document.querySelector("#num-right").textContent === "74",
  );
  console.log("Face-off, lockout, steals, undo, reveals and reload passed");
  await h.reload();
  await click("Resume " + id);
  await action("finish");
  await action("fast");
  await action("timer");
  await h.getByText("Pause clock").waitFor();
  await action("timer");
  await h.getByText("Start clock").waitFor();
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 5; i++) {
      await h.fill("#a" + i, "Answer " + k + i);
      await h.fill("#p" + i, "20");
    }
    await action("save");
    for (let i = 0; i < 10; i++) {
      await click(
        "Reveal " +
          (i % 2 ? "points" : "answer") +
          " " +
          (1 + Math.floor(i / 2)),
      );
    }
    if (!k) {
      await action("second");
      await tv.waitForFunction(
        () =>
          !document.querySelector("#grid").textContent.includes("Answer 00"),
      );
    }
  }
  await tv.waitForFunction(
    () =>
      document.querySelector("#total").textContent.includes("200") &&
      document.querySelector("#total").textContent.includes("DID"),
  );
  await tv.screenshot({ path: "/tmp/feud-fast.png" });
  console.log("Host resume and both Fast Money runs passed");
  assert.deepEqual(errors, []);
} finally {
  await ipad.close();
  await tvBrowser.close();
}
