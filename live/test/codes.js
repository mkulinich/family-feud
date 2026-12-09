import { chromium, webkit, devices } from "playwright";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import { PNG } from "pngjs";
const base = process.env.BASE || "http://localhost:8797/familyfeud/";
const local = new URL(base).hostname === "localhost";
const first = local
  ? "JESUS"
  : "QA" + crypto.randomUUID().slice(0, 7).toUpperCase();
const second = local ? "2027" : "0" + String(Date.now()).slice(-8);
const c = await chromium.launch(
    process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {},
  ),
  w = await webkit.launch();
const errors = [];
const hosts = [];
try {
  const h = await w.newPage(devices["iPad Pro 11 landscape"]),
    other = await c.newPage(),
    tv = await c.newPage({ viewport: { width: 1280, height: 720 } }),
    phone = await w.newPage(devices["iPhone 13"]),
    scan = await c.newPage(devices["iPhone 13"]);
  for (const p of [h, other, tv, phone, scan]) {
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => errors.push(e.message));
  }
  const click = (p, name) =>
    p.getByRole("button", { name, exact: true }).click();
  const wait = (p, text) =>
    p.getByText(text, { exact: true }).first().waitFor();
  async function create(p) {
    await p.goto(base + "host/");
    await click(p, "Create a game");
    await p
      .locator("#big")
      .filter({ hasText: /[A-Z2-9]{8}/ })
      .waitFor();
    const id = await p.innerText("#big");
    await click(p, "Done");
    await click(p, "Audience");
    await p.locator("#custom-code").waitFor();
    hosts.push(p);
    return id;
  }
  async function set(p, code) {
    await p.fill("#custom-code", code);
    await click(p, "Save audience code");
  }
  const id = await create(h);
  await create(other);
  await tv.goto(base + "?room=" + id);
  await tv.locator("#join button").first().click();
  await click(h, "Show audience QR on TV");
  await tv.locator("#publicCode").waitFor();
  const original = await tv.innerText("#publicCode");
  assert.match(original, /^[A-Z2-9]{6}$/);
  await set(h, first.toLowerCase());
  await wait(tv, first);
  const png = PNG.sync.read(await tv.locator("#qr").screenshot());
  const link = jsQR(
    new Uint8ClampedArray(png.data),
    png.width,
    png.height,
  )?.data;
  assert.equal(link, base + "vote/" + first);
  if (local) await tv.screenshot({ path: "/tmp/feud-easy-code.png" });
  await scan.goto(link.toLowerCase());
  await wait(scan, "You’re in!");
  await set(other, first);
  await other.getByText(/already in use|code is taken/).waitFor();
  await set(other, original);
  await other.getByText(/already in use|code is taken/).waitFor();
  await h.fill('[data-q="0"]', "Name a fruit");
  await click(h, "Send to audience");
  await scan.fill("[name=answer]", "Apple");
  await click(scan, "Submit answer");
  await wait(scan, "Thanks for playing!");
  await set(h, second);
  await wait(tv, second);
  await set(other, first);
  await wait(other, first);
  await scan.reload();
  await wait(scan, "Thanks for playing!");
  await phone.goto(base + "vote/");
  await phone.fill("#code", second);
  await click(phone, "Join survey");
  await phone.fill("[name=answer]", "Apple");
  await click(phone, "Submit answer");
  await wait(phone, "Thanks for playing!");
  await wait(h, "2 participants · 2 answers");
  await click(h, "Use original code");
  await wait(tv, original);
  await click(h, "Close voting now");
  await wait(h, "Review the top answers");
  assert.equal(await h.innerText("#preview0 strong"), "2");
  await click(other, "Use original code");
  await other
    .locator("[data-survey=releaseCode]")
    .waitFor({ state: "detached" });
  assert.deepEqual(errors, []);
  console.log(
    "Custom word and numeric codes, QR, collision handling, release and reuse, reconnect and scoring passed.",
  );
} finally {
  for (const p of hosts) {
    const release = p.locator("[data-survey=releaseCode]");
    if (await release.isVisible()) {
      await release.click();
      await release.waitFor({ state: "detached" });
    }
  }
  await w.close();
  await c.close();
}
