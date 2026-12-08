import { chromium, webkit, devices } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const a = await webkit.launch(),
  b = await chromium.launch(
    process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {},
  );
try {
  const h = await a.newPage(devices["iPad Pro 11"]),
    t = await b.newPage();
  const click = async (name) =>
    h.getByRole("button", { name, exact: true }).click();
  await h.goto(base + "host/");
  await click("Create a game");
  await h.locator("#console").waitFor();
  const code = await h.locator("#big").innerText();
  await click("Done");
  await t.goto(base);
  await t.click("summary");
  await t.click("#test");
  for (const [key, team] of [
    ["1", "Red"],
    ["2", "Blue"],
  ]) {
    await t.keyboard.press(key);
    assert((await t.locator("#tested").innerText()).includes(team));
  }
  await t.fill("#code", code);
  await t.locator("#join button").first().click();
  await t.locator("#audio-gate").waitFor({ state: "hidden" });
  await click("Game setup");
  await h.fill("#name0", "North");
  await h.fill("#name1", "South");
  await click("Save teams and scores");
  await t.getByText("NORTH", { exact: true }).waitFor();
  await click("Game setup");
  await h.fill(
    "#csv",
    "question,answer,points\nName a pet,Cat,35\nName a pet,Dog,65",
  );
  h.once("dialog", (d) => d.accept());
  await click("Replace deck and restart");
  await click("Start round 1");
  await click("Show question on TV");
  await t.getByText("Name a pet", { exact: true }).waitFor();
  assert(
    await h.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await click("Music & rules");
  await click("Mute TV");
  await h.getByText("Unmute TV", { exact: true }).waitFor();
  await click("Unmute TV");
  await click("The game");
  await t.getByText("HOW TO PLAY").waitFor();
  await h.getByText("Return to board", { exact: true }).click();
  await t.locator("#instructions").waitFor({ state: "hidden" });
  console.log(
    "Portrait iPad, team setup, CSV import, button tester, mute controls and rules passed",
  );
} finally {
  await a.close();
  await b.close();
}
