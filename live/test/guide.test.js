import test from "node:test";
import assert from "node:assert/strict";
import { act, initial, audience } from "../game.js";
import { guide } from "../guide.js";
const poll = { phase: "waiting", code: "2027" };
test("opening, TV pages, audience invitation and empty review", () => {
  const s = initial(),
    g = (p = poll) => guide(s, p, "Woodmark");
  assert.match(g().show.line, /Woodmark.*Red.*Blue/);
  for (let i = 0; i < 4; i++) {
    act(s, { type: "rules", v: i });
    assert.equal(g().show.value, i === 3 ? -1 : i + 1);
  }
  act(s, { type: "rules", v: -1 });
  assert.match(g().show.line, /know the rules/);
  assert.equal(g().survey.action, "showQR");
  assert.match(g({ ...poll, display: true }).survey.line, /2027/);
  assert.match(g({ phase: "review", rows: [[]] }).survey.hint, /No votes/);
});
test("both private clocks, pause, expiry, answers, flips, tie and champions", () => {
  const s = initial(),
    g = () => guide(s, poll, ""),
    cmd = (type, v, now = 100) => act(s, { type, v }, now);
  cmd("fast");
  for (let k = 0; k < 2; k++) {
    assert.equal(g().show.action, "timer");
    cmd("timer");
    assert.equal(s.fast.until, k ? 25100 : 20100);
    assert.equal(g().expired.action, "saveFast");
    assert.throws(() => cmd("nextAsk", 0, s.fast.until));
    cmd("nextAsk");
    cmd("timer", 0, 1000);
    assert.equal(g().show.label, "Resume clock");
    cmd("timer", 0, 1100);
    assert.equal(g().show.line, s.fast.bank[1].q);
    assert(!("ask" in audience(s).fast));
    assert(!("guide" in audience(s)));
    for (let i = 1; i < 5; i++) cmd("nextAsk");
    assert.equal(g().show.action, "saveFast");
    assert.throws(() => cmd("nextAsk"));
    const rows = Array.from({ length: 5 }, () => ["Private " + k, 20]);
    if (k) assert.throws(() => cmd("save", s.fast.rows[0]), /Duplicate/);
    cmd("save", rows);
    assert(!JSON.stringify(audience(s)).includes("Private"));
    for (let i = 0; i < 10; i++) {
      assert.equal(g().show.action, "flip");
      cmd("flip");
    }
    if (!k) {
      assert.equal(g().show.action, "second");
      cmd("second");
    }
  }
  assert.match(g().show.line, /200 points/);
  assert.equal(g().show.action, "roundMenu");
  s.scores[1] = 200;
  assert.equal(g().show.action, "finish");
  cmd("finish");
  assert.match(g().show.line, /champions.*Blue/);
});
