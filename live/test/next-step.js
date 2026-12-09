import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: "chrome" });
try {
  const h = await browser.newPage({ viewport: { width: 1194, height: 834 } });
  const errors = [];
  h.on("pageerror", (e) => errors.push(e.message));
  h.setDefaultTimeout(10000);
  await h.goto(base + "host/");
  await h.click("#create");
  await h
    .locator("#big")
    .filter({ hasText: /^[A-Z2-9]{8}$/ })
    .waitFor();
  const tv = await browser.newPage();
  tv.on("pageerror", (e) => errors.push(e.message));
  await tv.goto(base + "?room=" + (await h.innerText("#big")));
  await tv.locator("#join button").first().click();
  await tv.locator("#title").waitFor();
  await h.click("#close");
  const act = (key, v) =>
    h
      .locator(
        '[data-act="' +
          key +
          '"]' +
          (v === undefined ? "" : '[data-v="' + v + '"]'),
      )
      .first()
      .click();
  const next = h.locator("#prompt-next"),
    dialog = h.locator("#step-dialog");
  const option = (label) =>
    dialog.getByRole("button", { name: label, exact: true }).click();
  const step = async (label, double = false) => {
    await next.getByText(label, { exact: true }).waitFor();
    if (double) await next.dblclick();
    else await next.click();
  };
  await act("start");
  await next.waitFor();
  if (process.env.SHOTS)
    await h.screenshot({ path: process.env.SHOTS + "/host.png" });
  await step("Show question on TV", true);
  await step("Arm buzzers");
  await step("Wait for buzz or pick team");
  await option("Red");
  await step("Judge Red’s answer");
  await dialog.locator(".answer").filter({ hasText: "Refrigerator" }).click();
  assert(await h.isDisabled('[data-act="miss"]'));
  assert.equal(await tv.locator("#board .slot.revealed").count(), 0);
  await step("Reveal Refrigerator", true);
  await tv
    .locator("#board .slot.revealed")
    .filter({ hasText: "Refrigerator" })
    .waitFor();
  assert(await tv.isHidden("#strikes"));
  await step("Choose play or pass");
  await option("Pass to Blue");
  await h.click("#intro-toggle");
  await step("Return to live cue");
  await h.click("#script-toggle");
  await step("Judge Blue’s answer");
  await option("Strike 1");
  await step("Judge Blue’s answer");
  await option("Strike 2");
  await step("Judge Blue’s answer");
  await option("Strike 3 · Red can steal");
  await step("Judge Red’s steal");
  await dialog.locator(".answer").filter({ hasText: "Stove" }).click();
  await step("Reveal Stove");
  await tv.locator("#num-left").filter({ hasText: "60" }).waitFor();
  await step("Reveal remaining answers");
  await step("Next round or finish");
  await dialog.locator("select").selectOption("2");
  await option("Start round 2");
  await next.getByText("Show question on TV").waitFor();
  assert.equal(
    await h.locator("#body .layout section h2").first().textContent(),
    "Name something people do at the beach",
  );
  await h.click("#script-toggle");
  await h.setViewportSize({ width: 390, height: 844 });
  await h.evaluate(() => scrollTo(0, document.body.scrollHeight));
  assert(await next.isVisible());
  assert(
    await h.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  if (process.env.SHOTS)
    await h.screenshot({ path: process.env.SHOTS + "/phone.png" });
  await act("arm");
  await step("Wait for buzz or pick team");
  await tv.locator('body[data-look="armed"]').waitFor({ state: "attached" });
  await tv.keyboard.press("1");
  await dialog.waitFor({ state: "hidden" });
  await next.getByText("Judge Red’s answer").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Prompt steps passed through question, buzz, private pick, double tap, pass, strikes, steal, remaining answers, next round, narrow display and interrupted picker.",
  );
} finally {
  await browser.close();
}
