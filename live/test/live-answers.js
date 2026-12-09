import { chromium, webkit, devices } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const c = await chromium.launch(
    process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {},
  ),
  w = await webkit.launch();
const errors = [];
try {
  const h = await w.newPage(devices["iPad Pro 11 landscape"]),
    tv = await c.newPage(),
    a = await c.newPage(devices["iPhone 13"]),
    b = await w.newPage(devices["iPhone 13"]),
    late = await c.newPage(devices["iPhone 13"]),
    d = await c.newPage(devices["iPhone 13"]);
  for (const p of [h, tv, a, b, late, d]) {
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => errors.push(e.message));
  }
  const button = (p, name) => p.getByRole("button", { name, exact: true }),
    click = (p, name) => button(p, name).click(),
    wait = (p, text) => p.getByText(text, { exact: true }).first().waitFor();
  await h.goto(base + "host/");
  await click(h, "Create a game");
  await h
    .locator("#big")
    .filter({ hasText: /[A-Z2-9]{8}/ })
    .waitFor();
  const id = await h.innerText("#big");
  await click(h, "Done");
  await click(h, "Audience");
  await tv.goto(base + "?room=" + id);
  await tv.locator("#join button").first().click();
  await h.fill('[data-q="0"]', "Name a fruit you would put in a smoothie.");
  await click(h, "+ Add question");
  await h.fill('[data-q="1"]', "Name a city.");
  await click(h, "Send to audience");
  await tv.locator("#publicCode").waitFor();
  const url = base + "vote/?code=" + (await tv.innerText("#publicCode"));
  await Promise.all([a, b, d].map((p) => p.goto(url)));
  const field = (p) => p.locator('[data-i="0"] input[name=answer]');
  async function type(p, answer) {
    await field(p).fill(answer);
    await button(p, "Submit answer").first().click();
  }
  await field(b).fill("My draft");
  await type(a, "Strawberry");
  await button(b, "Vote for Strawberry").waitFor();
  assert.equal(await field(b).inputValue(), "My draft");
  assert(await field(b).evaluate((el) => el === document.activeElement));
  assert.equal(await b.locator("#choices-1 button").count(), 0);
  await type(d, "Banana");
  await button(b, "Vote for Banana").waitFor();
  await late.goto(url);
  await button(late, "Vote for Strawberry").waitFor();
  await late.screenshot({ path: "/tmp/feud-live-answers.png" });
  await h.getByRole("button", { name: "Hide from phones" }).first().click();
  await button(b, "Vote for Strawberry").waitFor({ state: "detached" });
  assert.equal(await field(b).inputValue(), "My draft");
  await click(h, "Show on phones");
  await button(b, "Vote for Strawberry").waitFor();
  await click(b, "Vote for Strawberry");
  await wait(b, "✓ Submitted");
  assert.equal(await b.locator("#choices-0 button").count(), 0);
  await type(late, "STRAWBERRY!");
  await wait(h, "Strawberry · 3");
  assert.equal(await a.locator("#choices-0 .suggestion").count(), 2);
  assert(!(await tv.locator("body").innerText()).includes("Strawberry"));
  await b.reload();
  await wait(b, "✓ Submitted");
  await a.locator('[data-i="1"] input[name=answer]').fill("Seattle");
  await a
    .locator('[data-i="1"] button')
    .filter({ hasText: "Submit answer" })
    .click();
  await wait(h, "Seattle · 1");
  await click(h, "Close voting now");
  await wait(h, "Review the top answers");
  await wait(a, "Time’s up!");
  assert.equal(await a.locator(".suggestion").count(), 0);
  assert.equal(await h.locator("#preview0 strong").first().innerText(), "3");
  await click(h, "Save and play first board");
  await h.locator("#spoken").waitFor();
  assert.match(
    await h.innerText("#spoken"),
    /4 people at Woodmark.*2 answers/s,
  );
  assert.doesNotMatch(
    await tv.locator("body").innerText(),
    /We asked|Woodmark/,
  );
  h.once("dialog", (d) => d.accept());
  await h.locator('[data-act=award][data-v="0"]').evaluate((el) => el.click());
  await click(h, "Start round 2");
  await h.locator("#spoken").filter({ hasText: "Name a city." }).waitFor();
  assert.match(await h.innerText("#spoken"), /one person at Woodmark/);
  assert.match(await h.innerText("#spoken"), /two points/);
  console.log(
    "Four voters on the first question, one on the second, correct double points.",
  );
  await click(h, "Audience");
  await h.fill('[data-q="0"]', "Name a private answer");
  await h.uncheck("#shareAnswers");
  await click(h, "Send to audience");
  await wait(a, "Name a private answer");
  await type(a, "Peach");
  await wait(h, "Peach · 1");
  await b.reload();
  await wait(b, "Name a private answer");
  assert.equal(await b.locator(".ideas").count(), 0);
  assert(!(await b.locator("body").innerText()).includes("Peach"));
  await click(h, "Close voting now");
  assert.deepEqual(errors, []);
  console.log(
    "Live choices, typing focus, late join, moderation, deduplication, one vote, score, closure and private mode passed.",
  );
} finally {
  await c.close();
  await w.close();
}
