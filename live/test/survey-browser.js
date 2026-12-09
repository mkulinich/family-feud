import { chromium, webkit, devices } from "playwright";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import { PNG } from "pngjs";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const c = await chromium.launch(
    process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {},
  ),
  w = await webkit.launch();
const errors = [];
try {
  const h = await w.newPage(devices["iPad Pro 11 landscape"]),
    t = await c.newPage({ viewport: { width: 1440, height: 810 } }),
    r = await c.newPage({ viewport: { width: 1920, height: 1080 } }),
    b = await c.newPage({ viewport: { width: 1920, height: 1080 } }),
    phones = await Promise.all(
      [w, c, c].map((x) => x.newPage(devices["iPhone 13"])),
    );
  for (const page of [h, t, r, b, ...phones]) {
    page.setDefaultTimeout(12000);
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 140));
    });
  }
  const button = (page, name) =>
      page.getByRole("button", { name, exact: true }),
    click = (name) => button(h, name).click(),
    wait = (page, text) =>
      page.getByText(text, { exact: true }).first().waitFor();
  await h.goto(base + "host/");
  await click("Create a game");
  await h.locator("#console").waitFor();
  const id = await h.locator("#big").innerText();
  await click("Done");
  await Promise.all([
    t.goto(base),
    r.goto(base + "red/"),
    b.goto(base + "blue/"),
  ]);
  for (const page of [t, r, b]) {
    await page.fill("#code", id);
    await page.locator("#join button").first().click();
  }
  await r.locator("#screen").waitFor();
  await b.locator("#screen").waitFor();
  await t.locator("#audio-gate").waitFor({ state: "hidden" });
  await click("Audience");
  await click("Show audience QR on TV");
  await t.locator("#qr svg").waitFor();
  const png = PNG.sync.read(await t.locator("#qr").screenshot()),
    url = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
  assert(url?.startsWith(base + "vote/?code="));
  assert(!url.includes(id));
  await Promise.all(
    phones.map(async (p) => {
      await p.goto(url);
      await wait(p, "You’re in!");
    }),
  );
  console.log(
    "Both monitors paired. QR decoded and three independent phones joined.",
  );
  await h.fill('[data-q="0"]', "Name a pet");
  await click("+ Add question");
  await h.fill('[data-q="1"]', "Pick a color");
  await h.locator(".prompt summary").last().click();
  await h.fill('[data-options="1"]', "Red\nBlue");
  await click("Send to audience");
  await t.locator("#deadline").getByText(/1:|2:/).waitFor();
  assert(!(await t.locator("#survey").innerText()).includes("Name a pet"));
  await t.screenshot({ path: "/tmp/feud-survey.png" });
  await phones[0].screenshot({ path: "/tmp/feud-phone.png" });
  await Promise.all(
    phones.map(async (p, i) => {
      await p.fill(
        "[name=answer][type=text],input[name=answer]:not([type])",
        ["Dog", "DOG!", "Puppy"][i],
      );
      await button(p, "Submit answer").click();
      await p.getByLabel(i ? "Blue" : "Red", { exact: true }).check();
      await button(p, "Submit vote").click();
      await wait(p, "Thanks for playing!");
    }),
  );
  await phones[0].reload();
  await wait(phones[0], "Thanks for playing!");
  await wait(h, "3 participants · 6 answers");
  await click("Close voting now");
  await wait(h, "Review the top answers");
  assert.equal(await h.locator("#preview0 strong").first().innerText(), "2");
  await h.getByLabel("Board label for Puppy").fill("Dog");
  assert.equal(await h.locator("#preview0 strong").innerText(), "3");
  await h.screenshot({ path: "/tmp/feud-review.png", fullPage: true });
  await click("Save and play first board");
  await h
    .locator("#spoken")
    .filter({ hasText: "3 people at Woodmark" })
    .waitFor();
  assert.match(await h.innerText("#spoken"), /3 people at Woodmark/);
  assert.match(await h.innerText("#spoken"), /One answer.*Name a pet/s);
  await h.click("#script-toggle");
  assert(await h.isHidden("#spoken"));
  await h.click("#script-toggle");
  await h.click("[data-tab=sound]");
  await h.fill("#venue", "Woodmark Church");
  await click("Save location");
  await wait(h, "Host location saved");
  await click("Live show");
  assert.match(await h.innerText("#spoken"), /at Woodmark Church/);
  await click("Show question on TV");
  await click("Arm buzzers");
  await wait(r, "Buzzers live");
  await t.keyboard.press("1");
  await wait(r, "Your answer");
  await h.locator("#intro-toggle").waitFor();
  assert.match(await h.innerText("#spoken"), /Red.*Name a pet/s);
  await click("Round intro");
  assert.match(await h.innerText("#spoken"), /3 people at Woodmark Church/);
  await click("Live cue");
  await r.screenshot({ path: "/tmp/feud-red.png" });
  await h.locator("[data-act=pick]").first().click();
  await h.locator("[data-act=reveal]").click();
  await wait(r, "Round winner");
  assert.equal(await r.locator("#score").innerText(), "3");
  assert.equal(await b.locator("#score").innerText(), "0");
  await r.reload();
  await wait(r, "Round winner");
  await r.screenshot({ path: "/tmp/feud-score.png" });
  assert(
    (await h.locator("#next option:checked").innerText()).includes(
      "Pick a color",
    ),
  );
  console.log(
    "Batch free text and choices, private grouping, browser resume, face-off and score monitors passed.",
  );
  await click("Audience");
  await h.fill('[data-q="0"]', "Name a fruit");
  await h.fill("#duration", "7");
  await h.check("#showPrompt");
  await click("Send to audience");
  await wait(t, "Name a fruit");
  await phones[0].fill("input[name=answer]", "Mango");
  await button(phones[0], "Submit answer").click();
  await wait(phones[0], "Thanks for playing!");
  await wait(h, "Review the top answers");
  await wait(phones[1], "Time’s up!");
  await wait(t, "Answers are in!");
  await click("Save boards for later");
  await h.locator("#next").waitFor();
  assert((await h.locator("#next").innerText()).includes("Name a fruit"));
  console.log(
    "Automatic server cutoff, repeat survey and saving for later passed.",
  );
  assert.deepEqual(errors, []);
} finally {
  await c.close();
  await w.close();
}
