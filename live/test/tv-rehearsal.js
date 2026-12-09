// Exercise the same remote-accessible check a venue operator can run.
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: "chrome", args: ["--enable-gpu"] });
try {
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  for (const role of ["red", "blue", "board"]) {
    await p.goto(base + (role === "board" ? "" : role + "/"));
    if (role === "board") await p.goto(base + "listen/display.html");
    else await p.locator("#test-effects").click();
    await p.waitForFunction(
      () =>
        document.querySelector("#effects-status")?.textContent ===
        "Browser layers",
    );
    assert.equal(await p.inputValue("#effects"), "auto");
    await p.selectOption("#effects", "hd");
    await p
      .waitForFunction(
        () =>
          document
            .querySelector("#effects-status")
            .textContent.includes("6/6 ready"),
        null,
        { timeout: 45000 },
      )
      .catch(async (error) => {
        console.error(
          role,
          errors,
          await p.evaluate(() => [
            document.querySelector("#effects-status").textContent,
            ...Array.from(document.querySelectorAll("video"), (v) => [
              v.readyState,
              v.error?.message,
            ]),
          ]),
        );
        throw error;
      });
    if (role === "board") {
      await p.click("#run");
      await p.waitForFunction(
        () =>
          document.querySelector("#result").textContent.includes("Champions"),
        null,
        { timeout: 25000 },
      );
      const result = await p.innerText("#result");
      console.log(result);
      assert.equal(result.match(/1080p/g)?.length >= 4, true);
      assert.equal(result.match(/longest video sample gap/g)?.length, 4);
    }
    await p.goto(base + (role === "board" ? "" : role + "/"));
    assert.equal(await p.inputValue("#effects"), "hd");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
