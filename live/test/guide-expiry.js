import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const h = await browser.newPage();
  const next = h.locator("#prompt-next"),
    step = async (label) => {
      await next.getByText(label, { exact: true }).waitFor();
      await next.click();
    },
    option = (label) =>
      h
        .locator("#step-dialog")
        .getByRole("button", { name: label, exact: true })
        .click();
  await h.goto(base + "host/");
  await h.click("#create");
  await h.click("#close");
  await step("Choose how to start");
  await option("Ask the audience");
  await step("Show audience QR on TV");
  await h.fill("[data-q]", "Empty survey");
  await h.fill("#duration", "2");
  await step("Open voting");
  await step("Review empty survey");
  h.once("dialog", (d) => d.accept());
  await option("Discard this survey");
  await next.getByText("Show audience QR on TV").waitFor();
  await h.click("[data-tab=show]");
  await step("Choose how to start");
  await option("Go to Fast Money");
  await step("Start 20s and ask question 1");
  await step("Ask question 2");
  await next.getByText("Ask question 3").waitFor();
  const question = await h.innerText("#spoken");
  await h.click("[data-act=timer]");
  await step("Resume clock");
  await next.getByText("Ask question 3").waitFor();
  assert.equal(await h.innerText("#spoken"), question);
  await h.fill("#a0", "Apple");
  await next.getByText("Save five answers").waitFor({ timeout: 26000 });
  assert(await h.isHidden("[data-act=timer]"));
  await step("Save five answers");
  await next.getByText("Reveal answer 1").waitFor();
  await h.click("#undo");
  await next.getByText("Save five answers").waitFor();
  console.log(
    "Empty survey expiry and discard, pause, resume, Fast Money timeout, save and undo passed.",
  );
} finally {
  await browser.close();
}
