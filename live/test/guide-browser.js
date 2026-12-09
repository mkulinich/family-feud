import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const b = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: "chrome" });
try {
  const h = await b.newPage({ viewport: { width: 1194, height: 834 } }),
    p = await b.newPage(),
    errors = [];
  h.setDefaultTimeout(10000);
  for (const page of [h, p])
    page.on("pageerror", (e) => errors.push(e.message));
  const next = h.locator("#prompt-next"),
    step = async (name) => {
      await next.getByText(name, { exact: true }).waitFor();
      await next.click();
    },
    choose = (name) =>
      h
        .locator("#step-dialog")
        .getByRole("button", { name, exact: true })
        .click();
  await h.goto(base + "host/");
  await h.click("#create");
  await h.click("#close");
  await step("Choose how to start");
  await choose("Explain rules on TV");
  for (const title of [
    "Explain the face-off",
    "Explain strikes and steals",
    "Explain how to win",
    "Return TV to board",
  ])
    await step(title);
  await step("Choose how to start");
  await choose("Ask the audience");
  await step("Show audience QR on TV");
  await step("Enter question 1");
  assert(
    await h.locator("[data-q]").evaluate((e) => e === document.activeElement),
  );
  await h.fill("[data-q]", "Name a fruit");
  await step("Open voting");
  await h.locator("#surveyTime").waitFor();
  await p.goto(await h.getByText("the audience page").evaluate((e) => e.href));
  await p.fill("input[name=answer]", "Apple");
  await p.getByText("Submit answer", { exact: true }).click();
  await h
    .locator("#guide-hint")
    .filter({ hasText: "1 participating" })
    .waitFor();
  h.once("dialog", (d) => d.accept());
  await step("Close voting early");
  await step("Choose how to use results");
  await choose("Save and play first board");
  await step("Show question on TV");
  await step("Arm buzzers");
  await step("Wait for buzz or pick team");
  await choose("Red");
  await step("Judge Red’s answer");
  await h.locator("#step-dialog .answer").first().click();
  await step("Reveal Apple");
  await step("Next round or finish");
  await choose("Go to Fast Money");
  for (let k = 0; k < 2; k++) {
    await step("Start " + (k ? 25 : 20) + "s and ask question 1");
    await step("Ask question 2");
    await h.fill('[data-answer="0"]', "Player " + k);
    await h.fill('[data-points="0"]', "99");
    for (let i = 3; i <= 5; i++) await step("Ask question " + i);
    await step("Finish questions");
    await step("Save five answers");
    await next.getByText("Reveal answer 1").waitFor();
    await h.fill('[data-points="1"]', "1");
    await h.fill('[data-answer="1"]', "Extra " + k);
    await h.fill('[data-points="1"]', "1");
    await step("Save corrections");
    for (let i = 1; i <= 5; i++) {
      await step("Reveal answer " + i);
      await step("Reveal points " + i);
    }
    if (!k) await step("Hide board for player 2");
  }
  await h.locator("#spoken").filter({ hasText: "200 points" }).waitFor();
  await step("Show champions");
  await step("Wrap up or keep playing");
  await choose("Leave champions on TV");
  assert(await h.isHidden("#spoken"));
  assert.deepEqual(errors, []);
  console.log(
    "Opening through champions passed, including real audience submission, private judging and both timed players.",
  );
} finally {
  await b.close();
}
